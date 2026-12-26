// Serwer Oko Tarczy: konta, urządzenia i sesje (Konta, tam też wyniki meczów online i rankingi), dane graczy (Dane),
// wspólne nagrania lektora (Nagrania) i przekazywanie wiadomości drugiego telefonu i meczu online (Przekaz).
// Cloudflare Worker bez własnego adresu; wywołuje go tylko strażnik strony (functions/_middleware.js).
import { DurableObject } from 'cloudflare:workers';

const DOBA = 86400e3, SESJA = DOBA, WYZWANIE = 5 * 60e3;
const PROBY = { okno: 15 * 60e3, adres: 10, login: 40 };
const LIMIT = 3, LIMIT_MAX = 20;
// SHA-256 jednorazowego kodu, którym zakłada się pierwsze konto (administratora). Potem nic już nie daje.
// Test na komputerze podaje własny skrót w zmiennej START (narzedzia/test_logowania/); na Cloudflare tej zmiennej nie ma.
const START = 'aa491f3e23585d5caf58ece6e13b0d31c04fff2d64b15d8eb2203c2ae968953e';
const ABC = 'abcdefghjkmnpqrstuvwxyz23456789';   // bez i, l, o, 0, 1

const enc = new TextEncoder();
const hex = (b) => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
const unhex = (s) => new Uint8Array((String(s).match(/../g) || []).map(x => parseInt(x, 16)));
const unb64 = (s) => Uint8Array.from(atob(String(s)), c => c.charCodeAt(0));
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', typeof s === 'string' ? enc.encode(s) : s));
const los = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
// Losowe znaki bez przewagi któregokolwiek (odrzucamy bajty spoza wielokrotności długości alfabetu).
function znaki(n) {
  let s = ''; const max = 256 - 256 % ABC.length;
  while (s.length < n) for (const b of crypto.getRandomValues(new Uint8Array(n))) if (b < max && s.length < n) s += ABC[b % ABC.length];
  return s;
}
const noweHaslo = () => [znaki(4), znaki(4), znaki(4)].join('-');
function rowne(a, b) {
  if (a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
// PBKDF2-SHA256, 3 × 100 000 (Workers pozwala najwyżej na 100 000 naraz).
async function skrotHasla(haslo, sol) {
  let mat = enc.encode(haslo);
  for (let i = 0; i < 3; i++) {
    const k = await crypto.subtle.importKey('raw', mat, 'PBKDF2', false, ['deriveBits']);
    mat = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(sol), iterations: 100000 }, k, 256));
  }
  return hex(mat);
}
const blad = (kod, powod, tekst) => ({ kod, dane: { blad: powod, tekst } });
const ok = (dane, wiecej) => Object.assign({ kod: 200, dane: dane || { ok: true } }, wiecej);
const czysty = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);

export class Konta extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    ctx.blockConcurrencyWhile(async () => {
      this.sql.exec(`
        CREATE TABLE IF NOT EXISTS konta(id TEXT PRIMARY KEY, login TEXT UNIQUE NOT NULL, rola TEXT NOT NULL, wersja TEXT NOT NULL,
          limit_urz INTEGER NOT NULL, aktywne INTEGER NOT NULL, sol TEXT NOT NULL, haslo TEXT NOT NULL, znak TEXT UNIQUE NOT NULL, utworzone INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS urzadzenia(id TEXT PRIMARY KEY, konto TEXT NOT NULL, klucz TEXT NOT NULL, nazwa TEXT NOT NULL, dodane INTEGER NOT NULL, ostatnio INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS sesje(skrot TEXT PRIMARY KEY, konto TEXT NOT NULL, urz TEXT NOT NULL, wygasa INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS wyzwania(w TEXT PRIMARY KEY, wygasa INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS proby(k TEXT PRIMARY KEY, ile INTEGER NOT NULL, koniec INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS wyniki(mid TEXT NOT NULL, login TEXT NOT NULL, t INTEGER NOT NULL, v TEXT NOT NULL, PRIMARY KEY(mid, login));
        CREATE INDEX IF NOT EXISTS urz_konto ON urzadzenia(konto);
        CREATE INDEX IF NOT EXISTS ses_konto ON sesje(konto);`);
    });
  }
  jeden(q, ...a) { return this.sql.exec(q, ...a).toArray()[0] || null; }
  sprzatnij() {
    const t = Date.now();
    this.sql.exec('DELETE FROM sesje WHERE wygasa < ?', t);
    this.sql.exec('DELETE FROM wyzwania WHERE wygasa < ?', t);
    this.sql.exec('DELETE FROM proby WHERE koniec < ?', t);
  }

  // Czyja to sesja? null = nikogo (brak, wygasła, konto zablokowane albo urządzenie usunięte).
  sprawdz(token) {
    return this.#sesja(token, typeof token === 'string' && /^[0-9a-f]{64}$/.test(token));
  }
  async #sesja(token, dobry) {
    if (!dobry) return null;
    const s = this.jeden(`SELECT s.skrot, s.konto, s.urz, s.wygasa, k.login, k.rola, k.wersja, k.znak FROM sesje s
      JOIN konta k ON k.id = s.konto JOIN urzadzenia u ON u.id = s.urz WHERE s.skrot = ? AND s.wygasa > ? AND k.aktywne = 1`, await sha(token), Date.now());
    return s && { konto: s.konto, urz: s.urz, wygasa: s.wygasa, login: s.login, rola: s.rola, wersja: s.wersja, znak: s.znak, skrot: s.skrot };
  }

  // Wszystkie polecenia strony. adres = skrót adresu sieciowego pytającego, tylko do liczenia nieudanych prób.
  async polecenie(nazwa, d, token, adres) {
    d = d && typeof d === 'object' ? d : {};
    switch (nazwa) {
      case 'wyzwanie': return this.wyzwanie(adres);
      case 'haslo': return this.haslo(d, adres);
      case 'klucz': return this.klucz(d);
      case 'start': return this.start(d, adres);
    }
    const s = await this.sprawdz(token);
    if (!s) return blad(401, 'sesja', 'Zaloguj się.');
    if (nazwa === 'stan') return ok({ login: s.login, rola: s.rola, wersja: s.wersja, zostalo: s.wygasa - Date.now(), znak: d.k === undefined || d.k === s.znak });
    if (nazwa === 'wyloguj') { this.usunUrz(s.urz); return ok(null, { sesja: '' }); }
    if (nazwa === 'moje') return ok({ konto: this.opis(this.jeden('SELECT * FROM konta WHERE id = ?', s.konto), s.urz) });
    if (nazwa === 'zmien-haslo') return this.zmienHaslo(s, d, adres);
    if (nazwa === 'wynik') return this.wynik(s, d);
    if (nazwa === 'ranking') return ok(Object.assign(this.ranking(s), await this.wszyscy(s, d)));
    if (s.rola !== 'admin') return blad(403, 'rola', 'To może zrobić tylko właściciel.');
    switch (nazwa) {
      case 'lista': return ok({ konta: this.sql.exec("SELECT * FROM konta ORDER BY rola = 'admin' DESC, login").toArray().map(k => this.opis(k, s.urz)) });
      case 'dodaj': return this.dodaj(d);
      case 'ustaw': return this.ustaw(d, s);
      case 'nowe-haslo': return this.noweHaslo(d, s);
      case 'usun-urzadzenie': this.usunUrz(String(d.urz)); return ok();
      case 'usun': return this.usun(d, s);
    }
    return blad(404, 'polecenie', 'Nieznane polecenie.');
  }

  wyzwanie(adres) {
    this.sprzatnij();
    if (this.zaduzo('w:' + adres, 120)) return blad(429, 'proby', 'Za dużo prób. Spróbuj za 15 minut.');
    this.nieudana('w:' + adres);
    const w = los(32);
    this.sql.exec('INSERT INTO wyzwania VALUES(?, ?)', w, Date.now() + WYZWANIE);
    return ok({ w });
  }
  // Urządzenie podpisuje jednorazowe wyzwanie swoim ukrytym kluczem. Każde wyzwanie działa raz.
  async podpisOk(w, klucz, podpis) {
    const jest = this.jeden('DELETE FROM wyzwania WHERE w = ? AND wygasa > ? RETURNING w', String(w), Date.now());
    if (!jest) return false;
    try {
      const k = await crypto.subtle.importKey('raw', unb64(klucz), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      return await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, unb64(podpis), enc.encode('oko-tarczy:' + w));
    } catch (e) { return false; }
  }
  zaduzo(k, ile) { const p = this.jeden('SELECT ile FROM proby WHERE k = ? AND koniec > ?', k, Date.now()); return !!p && p.ile >= ile; }
  nieudana(k) {
    const t = Date.now();
    this.sql.exec(`INSERT INTO proby VALUES(?, 1, ?) ON CONFLICT(k) DO UPDATE SET ile = CASE WHEN koniec > ? THEN ile + 1 ELSE 1 END, koniec = CASE WHEN koniec > ? THEN koniec ELSE excluded.koniec END`, k, t + PROBY.okno, t, t);
  }
  async sprawdzHaslo(k, haslo) {
    // Nieznany login liczy się tak samo długo, żeby po czasie odpowiedzi nie było widać, czy konto istnieje.
    const h = await skrotHasla(haslo, k ? k.sol : '00'.repeat(16));
    return !!k && rowne(h, k.haslo);
  }

  async haslo(d, adres) {
    const login = czysty(d.login, 40).toLowerCase(), haslo = String(d.haslo || '').slice(0, 200);
    if (this.zaduzo('a:' + adres, PROBY.adres) || this.zaduzo('l:' + login, PROBY.login)) return blad(429, 'proby', 'Za dużo nieudanych prób. Spróbuj za 15 minut.');
    this.nieudana('a:' + adres); this.nieudana('l:' + login);   // liczone przed sprawdzeniem, więc wiele prób naraz nic nie daje
    const k = this.jeden('SELECT * FROM konta WHERE login = ?', login);
    if (!await this.sprawdzHaslo(k, haslo)) return blad(401, 'haslo', 'Zły login albo hasło.');
    if (!k.aktywne) return blad(403, 'blokada', 'To konto jest zablokowane. Napisz do osoby, od której masz dostęp.');
    if (!await this.podpisOk(d.w, d.klucz, d.podpis)) return blad(400, 'podpis', 'Nie udało się rozpoznać urządzenia. Spróbuj jeszcze raz.');
    this.sql.exec('DELETE FROM proby WHERE k = ? OR k = ?', 'a:' + adres, 'l:' + login);
    return this.wpusc(k.id, d);
  }
  // Dopisuje urządzenie (jeśli nowe i jest miejsce) i otwiera sesję.
  async wpusc(konto, d) {
    const urz = (await sha(unb64(d.klucz))).slice(0, 32), token = los(32), skrot = await sha(token), t = Date.now();
    // Od tego miejsca bez czekania: dwa logowania naraz nie przekroczą limitu.
    const k = this.jeden('SELECT * FROM konta WHERE id = ? AND aktywne = 1', konto);
    if (!k) return blad(403, 'blokada', 'To konto jest zablokowane.');
    const stare = this.jeden('SELECT konto FROM urzadzenia WHERE id = ?', urz);
    if (stare && stare.konto !== konto) this.usunUrz(urz);   // ten telefon przechodzi na inne konto
    if (!stare || stare.konto !== konto) {
      const ile = this.jeden('SELECT COUNT(*) AS n FROM urzadzenia WHERE konto = ?', konto).n;
      if (ile >= k.limit_urz) {
        // Właściciel nie może się sam zamknąć na zewnątrz: wypada jego najdłużej nieużywane urządzenie.
        if (k.rola === 'admin') this.usunUrz(this.jeden('SELECT id FROM urzadzenia WHERE konto = ? ORDER BY ostatnio LIMIT 1', konto).id);
        else return blad(409, 'limit', `To konto działa już na ${ile} ${ile === 1 ? 'urządzeniu' : 'urządzeniach'} i więcej nie można dodać. Napisz do osoby, od której masz dostęp, żeby zwolniła miejsce.`);
      }
      this.sql.exec('INSERT INTO urzadzenia VALUES(?, ?, ?, ?, ?, ?)', urz, konto, String(d.klucz), czysty(d.nazwa, 60) || 'Urządzenie', t, t);
    }
    return this.sesja(konto, urz, token, skrot);
  }
  sesja(konto, urz, token, skrot) {
    const t = Date.now();
    this.sql.exec('UPDATE urzadzenia SET ostatnio = ? WHERE id = ?', t, urz);
    this.sql.exec('INSERT INTO sesje VALUES(?, ?, ?, ?)', skrot, konto, urz, t + SESJA);
    const k = this.jeden('SELECT login, rola, wersja FROM konta WHERE id = ?', konto);
    return ok(k, { sesja: token });
  }
  // Znane urządzenie wchodzi bez hasła: wystarczy podpis jego klucza.
  async klucz(d) {
    let urz; try { urz = (await sha(unb64(d.klucz))).slice(0, 32); } catch (e) { return blad(400, 'podpis', 'Zły klucz.'); }
    if (!await this.podpisOk(d.w, d.klucz, d.podpis)) return blad(400, 'podpis', 'Nie udało się rozpoznać urządzenia.');
    const token = los(32), skrot = await sha(token);
    const u = this.jeden('SELECT u.konto, k.aktywne FROM urzadzenia u JOIN konta k ON k.id = u.konto WHERE u.id = ?', urz);
    if (!u) return blad(401, 'urzadzenie', 'Zaloguj się, żeby dodać to urządzenie.');
    if (!u.aktywne) return blad(403, 'blokada', 'To konto jest zablokowane. Napisz do osoby, od której masz dostęp.');
    return this.sesja(u.konto, urz, token, skrot);
  }
  async start(d, adres) {
    if (this.jeden("SELECT 1 FROM konta WHERE rola = 'admin'")) return blad(403, 'start', 'Konto właściciela już istnieje.');
    if (this.zaduzo('a:' + adres, PROBY.adres)) return blad(429, 'proby', 'Za dużo prób. Spróbuj za 15 minut.');
    this.nieudana('a:' + adres);
    if (!rowne(await sha(String(d.kod || '').toUpperCase().replace(/[^A-Z0-9]/g, '')), this.env.START || START)) return blad(401, 'kod', 'Zły kod startowy.');
    const zle = this.zleDane(d.login, d.haslo); if (zle) return zle;
    if (!await this.podpisOk(d.w, d.klucz, d.podpis)) return blad(400, 'podpis', 'Nie udało się rozpoznać urządzenia. Spróbuj jeszcze raz.');
    const sol = los(16), h = await skrotHasla(String(d.haslo), sol), id = los(8);
    if (this.jeden("SELECT 1 FROM konta WHERE rola = 'admin'")) return blad(403, 'start', 'Konto właściciela już istnieje.');
    this.sql.exec('INSERT INTO konta VALUES(?, ?, ?, ?, ?, 1, ?, ?, ?, ?)', id, czysty(d.login, 40).toLowerCase(), 'admin', 'glowna', 10, sol, h, znaki(16), Date.now());
    return this.wpusc(id, d);
  }
  zleDane(login, haslo) {
    if (!/^[\p{L}\p{N}._@+-]{2,40}$/u.test(String(login || '').trim())) return blad(400, 'login', 'Login: od 2 do 40 znaków, same litery, cyfry i . _ - @ +');
    if (haslo !== undefined && String(haslo).length < 8) return blad(400, 'slabe', 'Hasło musi mieć co najmniej 8 znaków.');
    if (haslo !== undefined && String(haslo).length > 200) return blad(400, 'slabe', 'Hasło jest za długie.');
    return null;
  }

  async zmienHaslo(s, d, adres) {
    if (this.zaduzo('a:' + adres, PROBY.adres)) return blad(429, 'proby', 'Za dużo nieudanych prób. Spróbuj za 15 minut.');
    this.nieudana('a:' + adres);
    const k = this.jeden('SELECT * FROM konta WHERE id = ?', s.konto);
    if (!await this.sprawdzHaslo(k, String(d.stare || '').slice(0, 200))) return blad(403, 'haslo', 'Obecne hasło jest inne.');
    const zle = this.zleDane(k.login, d.nowe === undefined ? '' : d.nowe); if (zle) return zle;
    const sol = los(16), h = await skrotHasla(String(d.nowe), sol);
    this.sql.exec('UPDATE konta SET sol = ?, haslo = ? WHERE id = ?', sol, h, s.konto);
    this.sql.exec('DELETE FROM proby WHERE k = ?', 'a:' + adres);
    return ok();
  }

  /* ---- tylko właściciel ---- */
  opis(k, to) {
    const u = this.sql.exec('SELECT id, nazwa, dodane, ostatnio FROM urzadzenia WHERE konto = ? ORDER BY ostatnio DESC', k.id).toArray();
    return { id: k.id, login: k.login, rola: k.rola, wersja: k.wersja, limit: k.limit_urz, aktywne: !!k.aktywne, znak: k.znak, utworzone: k.utworzone, urzadzenia: u.map(x => Object.assign(x, { to: x.id === to })) };
  }
  async dodaj(d) {
    const zle = this.zleDane(d.login); if (zle) return zle;
    const login = czysty(d.login, 40).toLowerCase(), haslo = noweHaslo(), sol = los(16), h = await skrotHasla(haslo, sol), id = los(8);
    if (this.jeden('SELECT 1 FROM konta WHERE login = ?', login)) return blad(409, 'zajety', 'Taki login już istnieje.');
    this.sql.exec('INSERT INTO konta VALUES(?, ?, ?, ?, ?, 1, ?, ?, ?, ?)', id, login, 'gracz', d.wersja === 'glowna' ? 'glowna' : 'znajomi', this.limit(d.limit), sol, h, znaki(16), Date.now());
    return ok({ login, haslo });
  }
  // Mecz online (2026.12.26a): telefon każdego z dwóch graczy zgłasza wynik legu (w = 0 albo 1, null = cofnięty).
  // Do rankingu idzie tylko leg zgłoszony z obu kont z tym samym zwycięzcą, więc nikt nie dopisze sobie wygranej z kimś, kto nie grał.
  wynik(s, d) {
    const mid = String(d.mid || ''), gracze = Array.isArray(d.gracze) ? d.gracze.map(x => czysty(x, 40).toLowerCase()) : [];
    if (!/^[A-Z2-9]{6,24}$/.test(mid) || gracze.length !== 2 || gracze[0] === gracze[1] || !gracze.includes(s.login)) return blad(400, 'wynik', 'Zły wynik.');
    if (!(d.w === null || d.w === 0 || d.w === 1) || !(d.tryb === 'x01' || d.tryb === 'cricket')) return blad(400, 'wynik', 'Zły wynik.');
    if (!gracze.every(l => this.jeden('SELECT 1 FROM konta WHERE login = ?', l))) return blad(400, 'gracz', 'Nie ma takiego gracza.');
    if (this.jeden('SELECT COUNT(*) AS n FROM wyniki WHERE login = ? AND t > ?', s.login, Date.now() - DOBA).n >= 500) return blad(429, 'proby', 'Za dużo wyników jednego dnia.');
    const para = (a, f) => Array.isArray(a) && a.length === 2 && a.every(x => Number.isFinite(x) && x >= 0 && x < 1000) ? a.map(f) : null;
    const v = JSON.stringify({ gracze, w: d.w, tryb: d.tryb, start: [301, 501, 701].includes(d.start) ? d.start : null,
      s: para(d.s, x => Math.round(x * 100) / 100), lotki: para(d.lotki, Math.round) });
    this.sql.exec('INSERT INTO wyniki VALUES(?, ?, ?, ?) ON CONFLICT(mid, login) DO UPDATE SET t = excluded.t, v = excluded.v', mid, s.login, Date.now(), v);
    return ok();
  }
  // Ranking liczony za każdym razem od nowa ze wszystkich potwierdzonych legów, po kolei: Elo (start 1000, K = 32),
  // legi wygrane i rozegrane, średnia trzech lotek w X01 i MPR w Crickecie (ważone liczbą lotek).
  ranking(s) {
    const zgl = new Map();
    for (const r of this.sql.exec('SELECT mid, login, t, v FROM wyniki').toArray()) { if (!zgl.has(r.mid)) zgl.set(r.mid, []); zgl.get(r.mid).push(r); }
    const legi = []; let czeka = 0;
    for (const z of zgl.values()) {
      const v = z.map(r => JSON.parse(r.v)), a = v[0];
      const zgodne = z.length === 2 && a.w !== null && v.every(x => x.w === a.w && x.tryb === a.tryb && x.gracze.join() === a.gracze.join()) && z.every(r => a.gracze.includes(r.login));
      if (zgodne) legi.push(Object.assign({}, a, { t: Math.max(z[0].t, z[1].t) }));
      else if (z.length === 1 && z[0].login === s.login && a.w !== null) czeka++;
    }
    legi.sort((x, y) => x.t - y.t);
    const aktywni = new Set(this.sql.exec('SELECT login FROM konta WHERE aktywne = 1').toArray().map(k => k.login));
    const G = new Map(), gracz = (l) => { if (!G.has(l)) G.set(l, { login: l, pkt: 1000, legi: 0, wygrane: 0, x01: [0, 0], cr: [0, 0] }); return G.get(l); };
    for (const L of legi) {
      const A = gracz(L.gracze[0]), B = gracz(L.gracze[1]), oczek = 1 / (1 + Math.pow(10, (B.pkt - A.pkt) / 400)), zmiana = 32 * ((L.w === 0 ? 1 : 0) - oczek);
      A.pkt += zmiana; B.pkt -= zmiana;
      [A, B].forEach((p, i) => {
        p.legi++; if (L.w === i) p.wygrane++;
        if (L.s && L.lotki && L.lotki[i] > 0) { const sum = L.tryb === 'x01' ? p.x01 : p.cr; sum[0] += L.s[i] * L.lotki[i]; sum[1] += L.lotki[i]; }
      });
    }
    const gracze = [...G.values()].filter(p => aktywni.has(p.login)).map(p => ({ login: p.login, pkt: Math.round(p.pkt), legi: p.legi, wygrane: p.wygrane,
      sr: p.x01[1] ? Math.round(p.x01[0] / p.x01[1] * 10) / 10 : null, mpr: p.cr[1] ? Math.round(p.cr[0] / p.cr[1] * 100) / 100 : null, ja: p.login === s.login }))
      .sort((a, b) => b.pkt - a.pkt || b.wygrane - a.wygrane || a.login.localeCompare(b.login));
    const ostatnie = legi.filter(L => L.gracze.every(l => aktywni.has(l))).slice(-10).reverse().map(L => ({ t: L.t, gracze: L.gracze, w: L.w, tryb: L.tryb, start: L.start }));
    return { gracze, ostatnie, czeka, ja: s.login };
  }
  // Ranking wszystkich graczy (2026.12.26b): każde czynne konto, liczone ze zwykłych skończonych gier zapisanych na koncie (Dane).
  // Imiona, które ktoś wpisał w swoich grach, widzi tylko on sam; reszta widzi login i liczby.
  async wszyscy(s, d) {
    const moje = this.env.DANE.get(this.env.DANE.idFromName(s.konto));
    if (typeof d.gracz === 'string') await moje.ustawGracza(czysty(d.gracz, 40));
    const konta = this.sql.exec('SELECT id, login FROM konta WHERE aktywne = 1').toArray(); let moj = null;
    const wszyscy = await Promise.all(konta.map(async (k) => {
      let x = null; try { x = await this.env.DANE.get(this.env.DANE.idFromName(k.id)).skrot(k.login); } catch (e) { console.error('ranking', k.login, e && e.message || e); }
      if (k.id === s.konto && x) moj = { gracz: x.gracz, imiona: x.imiona };
      return { login: k.login, ja: k.id === s.konto, all: x && x.all, d30: x && x.d30 };
    }));
    return { wszyscy, moj };
  }
  limit(n) { return Math.max(1, Math.min(LIMIT_MAX, Math.round(+n) || LIMIT)); }
  ustaw(d, s) {
    const k = this.jeden('SELECT * FROM konta WHERE id = ?', String(d.id));
    if (!k) return blad(404, 'konto', 'Nie ma takiego konta.');
    if (d.aktywne !== undefined) {
      if (k.id === s.konto) return blad(400, 'siebie', 'Nie możesz zablokować własnego konta.');
      this.sql.exec('UPDATE konta SET aktywne = ? WHERE id = ?', d.aktywne ? 1 : 0, k.id);
      if (!d.aktywne) this.sql.exec('DELETE FROM sesje WHERE konto = ?', k.id);
    }
    if (d.limit !== undefined) this.sql.exec('UPDATE konta SET limit_urz = ? WHERE id = ?', this.limit(d.limit), k.id);
    if (d.wersja === 'glowna' || d.wersja === 'znajomi') this.sql.exec('UPDATE konta SET wersja = ? WHERE id = ?', d.wersja, k.id);
    return ok();
  }
  async noweHaslo(d, s) {
    const k = this.jeden('SELECT id, login FROM konta WHERE id = ?', String(d.id));
    if (!k) return blad(404, 'konto', 'Nie ma takiego konta.');
    if (k.id === s.konto) return blad(400, 'siebie', 'Swoje hasło zmień w „Moje konto”.');
    const haslo = noweHaslo(), sol = los(16);
    this.sql.exec('UPDATE konta SET sol = ?, haslo = ? WHERE id = ?', sol, await skrotHasla(haslo, sol), k.id);
    return ok({ login: k.login, haslo });
  }
  usunUrz(id) {
    this.sql.exec('DELETE FROM sesje WHERE urz = ?', id);
    this.sql.exec('DELETE FROM urzadzenia WHERE id = ?', id);
  }
  async usun(d, s) {
    const id = String(d.id);
    if (id === s.konto) return blad(400, 'siebie', 'Nie możesz usunąć własnego konta.');
    this.ctx.storage.transactionSync(() => {
      this.sql.exec('DELETE FROM sesje WHERE konto = ?', id);
      this.sql.exec('DELETE FROM urzadzenia WHERE konto = ?', id);
      const k = this.jeden('SELECT login FROM konta WHERE id = ?', id);
      if (k) this.sql.exec('DELETE FROM wyniki WHERE login = ?', k.login);
      this.sql.exec('DELETE FROM konta WHERE id = ?', id);
    });
    await this.env.DANE.get(this.env.DANE.idFromName(id)).skasuj();
    return ok();
  }
}

// Przekazywanie wiadomości między telefonem, który liczy (h), i drugim urządzeniem (v). Treść jest zaszyfrowana kodem tablicy,
// serwer jej nie zna i niczego nie zapisuje. Jeden obiekt na jeden kod.
const MAX_POLACZEN = 8, MAX_BAJTOW = 262144;
export class Przekaz extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('p', 'o'));   // sprawdzanie, czy linia żyje, bez budzenia obiektu
  }
  async fetch(req) {
    const strona = new URL(req.url).searchParams.get('s') === 'h' ? 'h' : 'v';
    if (this.ctx.getWebSockets().length >= MAX_POLACZEN) return new Response('pełno', { status: 429 });
    const { 0: klient, 1: serwer } = new WebSocketPair();
    this.ctx.acceptWebSocket(serwer, [strona]);
    return new Response(null, { status: 101, webSocket: klient });
  }
  webSocketMessage(ws, m) {
    if (typeof m === 'string' || m.byteLength > MAX_BAJTOW) return;
    const doKogo = this.ctx.getTags(ws)[0] === 'h' ? 'v' : 'h';
    for (const x of this.ctx.getWebSockets(doKogo)) try { x.send(m); } catch (e) { /* właśnie się rozłącza */ }
  }
  webSocketClose(ws, kod) { try { ws.close(kod === 1005 || kod === 1006 ? 1000 : kod); } catch (e) { /* już zamknięte */ } }
  webSocketError(ws) { try { ws.close(1011); } catch (e) { /* już zamknięte */ } }
}

// Dane gracza: skończone gry (gra/<id>), mapa trafień (mapa/<id>), ustawienia (ust) i ostatnia gra (teraz). Jeden obiekt na konto.
// Każdy wpis ma czas zmiany t (z telefonu) i numer n (kolejność na serwerze): telefon pyta tylko o wpisy nowsze niż ostatnio widziane.
// v = null oznacza skasowany; taki wpis zostaje, żeby drugi telefon też go skasował.
const WPIS = /^(gra|mapa)\/[a-z0-9]{1,40}$|^ust$|^teraz$/, WPIS_MAX = 300e3, PORCJA = 1.5e6, KONTO_MAX = 30e6;
// Skrót gier jednego konta do rankingu, od początku i z ostatnich 30 dni. Na jednym telefonie grają też inni, więc liczy się tylko właściciel konta:
// w meczu online wiadomo, który to gracz (me); w innych grach ten, którego wybrał, a bez wyboru imię takie jak login albo najczęstsze.
const imieKlucz = (x) => czysty(x, 40).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
const BEZ_IMIENIA = /^(gracz|player) ?\d*$/;
function skrotGier(gry, login, wybrany, od30) {
  const ile = new Map(), dobre = gry.filter(g => g && Array.isArray(g.players) && g.players.length && g.players.every(p => p && typeof p === 'object'));
  for (const g of dobre) for (const p of g.players) { const k = imieKlucz(p.name); if (k) { const x = ile.get(k) || { n: czysty(p.name, 40), gry: 0 }; x.gry++; ile.set(k, x); } }
  const kolejno = [...ile.entries()].sort((a, b) => (BEZ_IMIENIA.test(a[0]) - BEZ_IMIENIA.test(b[0])) || b[1].gry - a[1].gry);   // przy równej liczbie: wcześniejszy
  const ja = ile.has(imieKlucz(wybrany)) ? imieKlucz(wybrany) : ile.has(imieKlucz(login)) ? imieKlucz(login) : kolejno.length ? kolejno[0][0] : '';
  const licz = (x, max) => Number.isFinite(x) && x > 0 ? Math.min(x, max) : 0;
  const pusty = () => ({ gry: 0, legi: 0, pkt: 0, lotki: 0, n180: 0, zam: 0, znaki: 0, lotkiCr: 0 }), all = pusty(), d30 = pusty();
  for (const g of dobre) {
    let i = Number.isInteger(g.me) && g.players[g.me] ? g.me : g.players.findIndex(p => imieKlucz(p.name) === ja);
    if (i < 0 && g.players.length === 1 && BEZ_IMIENIA.test(imieKlucz(g.players[0].name))) i = 0;   // sam, bez wpisanego imienia
    if (i < 0) continue;
    const p = g.players[i], lotki = Math.floor(licz(p.darts, 3000));
    if (!lotki) continue;
    for (const s of g.t > od30 ? [all, d30] : [all]) {
      s.gry++;
      if (g.mode === 'x01') { s.legi++; s.lotki += lotki; s.pkt += licz(p.pts, 60 * lotki); s.n180 += Math.floor(licz(p.n180, lotki / 3)); s.zam = Math.max(s.zam, Math.floor(licz(p.co, 170))); }
      else if (g.mode === 'cricket') { s.lotkiCr += lotki; s.znaki += licz(p.marks, 3 * lotki); }
    }
  }
  const gotowe = (s) => ({ gry: s.gry, legi: s.legi, sr: s.lotki ? Math.round(s.pkt / s.lotki * 30) / 10 : null, n180: s.n180, zam: s.zam, mpr: s.lotkiCr ? Math.round(s.znaki / s.lotkiCr * 300) / 100 : null });
  return { all: gotowe(all), d30: gotowe(d30), gracz: ja ? ile.get(ja).n : '', imiona: kolejno.map(x => x[1]).slice(0, 30) };
}
const odp = (kod, dane) => new Response(JSON.stringify(dane), { status: kod, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
export class Dane extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.tabele();
  }
  tabele() {
    this.sql.exec(`CREATE TABLE IF NOT EXISTS wpisy(k TEXT PRIMARY KEY, t INTEGER NOT NULL, n INTEGER NOT NULL, v TEXT);
      CREATE UNIQUE INDEX IF NOT EXISTS wpisy_n ON wpisy(n);
      CREATE TABLE IF NOT EXISTS ja(id INTEGER PRIMARY KEY CHECK(id = 1), gracz TEXT NOT NULL);`);
  }
  async skasuj() { await this.ctx.storage.deleteAll(); this.tabele(); }
  // Do rankingu: który gracz z gier na tym koncie to właściciel konta (wybiera go sam w oknie rankingu).
  ustawGracza(gracz) { this.sql.exec('INSERT INTO ja VALUES(1, ?) ON CONFLICT(id) DO UPDATE SET gracz = excluded.gracz', gracz); }
  skrot(login) {
    const gry = [];
    for (const w of this.sql.exec("SELECT v FROM wpisy WHERE k > 'gra/' AND k < 'gra/~' AND v IS NOT NULL")) try { gry.push(JSON.parse(w.v)); } catch (e) { /* uszkodzony wpis */ }
    const j = this.sql.exec('SELECT gracz FROM ja').toArray()[0];
    return skrotGier(gry, login, j ? j.gracz : '', Date.now() - 30 * DOBA);
  }
  // Jedna wymiana w obie strony: { od, czysc: [początki nazw], wpisy: [{ k, t, v }] } -> { n, wpisy: [{ k, t, v }], odrzucone: [k], wiecej }.
  async fetch(req) {
    let d; try { d = await req.json(); } catch (e) { return odp(400, { blad: 'json' }); }
    const od = Math.max(0, Math.floor(+d.od) || 0), czysc = (Array.isArray(d.czysc) ? d.czysc : []).filter(x => x === 'gra/' || x === 'mapa/');
    const nowe = (Array.isArray(d.wpisy) ? d.wpisy : []).slice(0, 3000);
    if (nowe.some(w => !w || !WPIS.test(w.k) || !Number.isFinite(w.t) || !(w.v === null || (typeof w.v === 'string' && w.v.length <= WPIS_MAX)))) return odp(400, { blad: 'wpis' });
    if (this.sql.databaseSize > KONTO_MAX && nowe.some(w => w.v !== null)) return odp(413, { blad: 'pelne', tekst: 'Na koncie nie ma już miejsca.' });
    return odp(200, this.ctx.storage.transactionSync(() => {
      const zmiany = []; let bajty = 0, wiecej = false, n = od;
      for (const w of this.sql.exec('SELECT k, t, n, v FROM wpisy WHERE n > ? ORDER BY n', od)) {
        if (bajty > PORCJA) { wiecej = true; break; }
        n = w.n;
        if (w.v === null && !od) continue;   // nowy telefon nie musi wiedzieć, co skasowano wcześniej
        zmiany.push(w); bajty += w.k.length + 30 + (w.v ? w.v.length : 0);
      }
      let max = this.sql.exec('SELECT MAX(n) AS n FROM wpisy').one().n || 0;
      const moje = new Set(), odrzucone = [], teraz = Date.now();
      for (const p of czysc) for (const w of this.sql.exec('SELECT k FROM wpisy WHERE k > ? AND k < ? AND v IS NOT NULL', p, p + '~').toArray()) {
        this.sql.exec('UPDATE wpisy SET v = NULL, t = ?, n = ? WHERE k = ?', teraz, ++max, w.k); moje.add(w.k);
      }
      for (const w of nowe) {
        const t = Math.min(Math.floor(w.t), teraz + 60e3), jest = this.sql.exec('SELECT t, n, v FROM wpisy WHERE k = ?', w.k).toArray()[0];
        // Starsze nie nadpisuje nowszego, o którym ten telefon jeszcze nie wiedział.
        if (jest && !moje.has(w.k) && jest.v !== w.v && (jest.n > od ? jest.t >= t : w.k === 'teraz' && jest.t > t)) {
          odrzucone.push(w.k);
          if (!zmiany.some(z => z.k === w.k)) zmiany.push({ k: w.k, t: jest.t, v: jest.v });
          continue;
        }
        moje.add(w.k);
        if (jest && jest.v === w.v) continue;
        if (!jest && w.v === null) continue;
        this.sql.exec('INSERT INTO wpisy VALUES(?, ?, ?, ?) ON CONFLICT(k) DO UPDATE SET t = excluded.t, n = excluded.n, v = excluded.v', w.k, t, ++max, w.v);
      }
      return { n: wiecej ? n : max, wpisy: zmiany.filter(z => !moje.has(z.k)).map(z => ({ k: z.k, t: z.t, v: z.v })), odrzucone, wiecej };
    }));
  }
}

// Lektor ElevenLabs dla wszystkich kont. Klucz API właściciela leży tylko tutaj i nigdy nie wychodzi do przeglądarki.
// Każdy kawałek zdania danego głosu powstaje raz i zostaje: k = głos/jakość/tekst. Imiona graczy (dla = konto) dostaje tylko ich konto.
// Nowe nagrania powstają wyłącznie na płatnym planie ElevenLabs: z darmowego nie wolno ich swobodnie udostępniać,
// a darmowe konto używane z serwera może zostać na stałe zablokowane.
const EL = 'https://api.elevenlabs.io/v1/', TEMPO = '1.05', NAGRANIA_MAX = 900e6, NARAZ = 3;
const GLOS = /^[A-Za-z0-9]{1,40}$/, JAKOSC = new Set(['eleven_flash_v2_5', 'eleven_multilingual_v2']), IMIE = /^[\p{L}\p{M}\p{N} .'’-]{1,24}$/u;
// Znaki na miesiąc, które gracze mogą dołożyć ponad to, co nagrał właściciel: jedno konto i wszystkie konta razem.
const ZNAKI_KONTO = 1500, ZNAKI_RAZEM = 10000;
const slowa = (t) => t.toLowerCase().split(/[^\p{L}\p{M}]+/u).filter(Boolean);
// Paczka nagrań: 4 bajty długości nagłówka, nagłówek JSON { n: [{ t, len }], tempo, … }, potem dźwięki po kolei.
function paczka(naglowek, dzwieki) {
  const h = enc.encode(JSON.stringify(naglowek)), out = new Uint8Array(4 + h.length + dzwieki.reduce((a, b) => a + b.byteLength, 0));
  new DataView(out.buffer).setUint32(0, h.length, true); out.set(h, 4);
  let p = 4 + h.length; for (const b of dzwieki) { out.set(new Uint8Array(b), p); p += b.byteLength; }
  return new Response(out, { headers: { 'Content-Type': 'application/octet-stream' } });
}
export class Nagrania extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql; this.trwa = new Map(); this.przerwa = 0;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS nagrania(id INTEGER PRIMARY KEY, glos TEXT NOT NULL, t TEXT NOT NULL, dla TEXT NOT NULL, dodane INTEGER NOT NULL);
      CREATE UNIQUE INDEX IF NOT EXISTS nag_t ON nagrania(glos, t, dla);
      CREATE TABLE IF NOT EXISTS dzwieki(id INTEGER PRIMARY KEY, b BLOB NOT NULL);
      CREATE TABLE IF NOT EXISTS glosy(glos TEXT PRIMARY KEY, nazwa TEXT NOT NULL, jawny INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS slowa(s TEXT PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS ust(k TEXT PRIMARY KEY, v TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS zuzycie(konto TEXT, miesiac TEXT, znaki INTEGER NOT NULL, PRIMARY KEY(konto, miesiac));`);
  }
  jeden(q, ...a) { return this.sql.exec(q, ...a).toArray()[0] || null; }
  ust(k) { const r = this.jeden('SELECT v FROM ust WHERE k = ?', k); return r ? r.v : ''; }
  zapisz(k, v) { this.sql.exec('INSERT INTO ust VALUES(?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', k, String(v)); }
  // Kto pyta, wpisuje strażnik strony (nagłówki X-Konto i X-Rola), nie przeglądarka.
  async fetch(req) {
    const url = new URL(req.url), co = req.method + ' ' + url.pathname.replace(/^\/api\/nagrania\/?/, ''), konto = req.headers.get('X-Konto') || '?', admin = req.headers.get('X-Rola') === 'admin';
    let d = {};
    if (req.method === 'POST') { try { d = await req.json(); } catch (e) { d = null; } if (!d || typeof d !== 'object') return odp(400, { blad: 'json' }); }
    if (co === 'GET ') return this.stan(admin);
    if (co === 'POST klucz' || co === 'GET glosy' || co === 'POST glos' || co === 'POST nagraj') {
      if (!admin) return odp(403, { blad: 'rola', tekst: 'To może zrobić tylko właściciel.' });
      try { return co === 'POST klucz' ? await this.klucz(d) : co === 'GET glosy' ? await this.glosy() : co === 'POST glos' ? this.glos(d) : await this.nagraj(d); }
      catch (e) { return odp(502, { blad: 'elevenlabs', tekst: String(e && e.message || e) }); }
    }
    const glos = this.nazwaGlosu(d.g === undefined ? { g: url.searchParams.get('g'), m: url.searchParams.get('m') } : d);
    const g = glos && this.jeden('SELECT * FROM glosy WHERE glos = ?', glos);
    if (!g || !(g.jawny || admin)) return odp(404, { blad: 'glos', tekst: 'Nie ma takiego głosu.' });
    if (co === 'GET lista') return odp(200, { lista: this.sql.exec("SELECT t FROM nagrania WHERE glos = ? AND (dla = '' OR dla = ?)", glos, konto).toArray().map(x => x.t) });
    if (co === 'POST mow') return this.mow(glos, d, konto, admin);
    return odp(404, { blad: 'polecenie' });
  }
  nazwaGlosu(d) { return GLOS.test(String(d.g)) && JAKOSC.has(d.m) ? d.g + '/' + d.m : ''; }
  stan(admin) {
    const ile = new Map(this.sql.exec("SELECT glos, COUNT(*) AS n FROM nagrania WHERE dla = '' GROUP BY glos").toArray().map(x => [x.glos, x.n]));
    const glosy = this.sql.exec('SELECT * FROM glosy ORDER BY nazwa').toArray().filter(x => admin || (x.jawny && ile.get(x.glos)))
      .map(x => ({ g: x.glos.split('/')[0], m: x.glos.split('/')[1], nazwa: x.nazwa, jawny: !!x.jawny, ile: ile.get(x.glos) || 0 }));
    return odp(200, Object.assign({ admin, tempo: TEMPO, glosy }, admin ? { klucz: !!this.ust('klucz'), plan: JSON.parse(this.ust('plan') || 'null') } : {}));
  }
  nagranie(glos, t, konto) {
    const r = this.jeden("SELECT d.b FROM nagrania n JOIN dzwieki d ON d.id = n.id WHERE n.glos = ? AND n.t = ? AND (n.dla = '' OR n.dla = ?) LIMIT 1", glos, t, konto);
    return r && r.b;
  }

  // Gotowe kawałki od ręki; brakujące, jeśli wolno, nagrywa i oddaje w tej samej odpowiedzi.
  async mow(glos, d, konto, admin) {
    const n = [], b = []; let bajty = 0, nowe = 0;
    const wez = (t, dane) => { n.push({ t, len: dane.byteLength }); b.push(dane); bajty += dane.byteLength; };
    const brak = [];
    for (const x of (Array.isArray(d.n) ? d.n : []).slice(0, 60)) {
      const t = String(x && x.t || '').slice(0, 300), jest = t && this.nagranie(glos, t, konto);
      if (jest) { wez(t, jest); if (bajty > 3e6) break; } else if (t && !d.gotowe) brak.push({ t, imie: !!x.imie });
    }
    let blad = '';
    await Promise.all(brak.slice(0, 8).map(async (x) => {
      if (nowe >= 8) return;
      if (x.imie ? !IMIE.test(x.t) : !this.znane(x.t)) { blad = blad || 'tekst'; return; }
      if (!admin && !this.miesci(konto, x.t.length)) { blad = 'limit'; return; }
      nowe++;
      try { wez(x.t, await this.nowe(glos, x.t, x.imie ? konto : '', x.imie, admin ? '' : konto)); } catch (e) { blad = String(e && e.message || e).slice(0, 200); }
    }));
    return paczka({ tempo: TEMPO, n, blad }, b);
  }
  // Gracz nie zamówi dowolnego tekstu: tylko słowa, które właściciel już nagrał w typowych zdaniach.
  znane(t) { const s = slowa(t); return s.length > 0 && s.length <= 14 && !/\d/.test(t) && s.every(x => this.jeden('SELECT 1 FROM slowa WHERE s = ?', x)); }
  miesiac() { return new Date().toISOString().slice(0, 7); }
  miesci(konto, ile) {
    const z = (k) => { const r = this.jeden('SELECT znaki FROM zuzycie WHERE konto = ? AND miesiac = ?', k, this.miesiac()); return r ? r.znaki : 0; };
    return z(konto) + ile <= ZNAKI_KONTO && z('') + ile <= ZNAKI_RAZEM;
  }
  policz(konto, ile) { for (const k of [konto, '']) this.sql.exec('INSERT INTO zuzycie VALUES(?, ?, ?) ON CONFLICT(konto, miesiac) DO UPDATE SET znaki = znaki + excluded.znaki', k, this.miesiac(), ile); }

  async el(sciezka, opcje, klucz) {
    const r = await fetch((this.env.ELEVEN || EL) + sciezka, Object.assign({}, opcje, { headers: Object.assign({ 'xi-api-key': klucz || this.ust('klucz') }, opcje && opcje.headers) }));
    if (r.ok) return r;
    let m = ''; try { const j = await r.json(), x = j.detail || j; m = typeof x === 'string' ? x : (x.message || x.status || ''); } catch (e) { /* zostaje sam kod */ }
    const e = new Error('ElevenLabs: błąd ' + r.status + (m ? ', ' + String(m).slice(0, 160) : '')); e.kod = r.status; throw e;
  }
  async plan(klucz) {
    const j = await (await this.el('user/subscription', null, klucz)).json();
    const p = { plan: String(j.tier || 'free'), platny: !!j.tier && j.tier !== 'free', uzyte: j.character_count || 0, limit: j.character_limit || 0, kiedy: Date.now() };
    this.zapisz('plan', JSON.stringify(p));
    return p;
  }
  async wolno() {
    if (!this.ust('klucz')) throw new Error('Brak klucza ElevenLabs na serwerze.');
    if (Date.now() < this.przerwa) throw new Error('ElevenLabs chwilowo nie odpowiada.');
    if (this.sql.databaseSize > NAGRANIA_MAX) throw new Error('Na serwerze nie ma już miejsca na nagrania.');
    let p = JSON.parse(this.ust('plan') || 'null');
    if (!p || Date.now() - p.kiedy > (p.platny ? 12 : 1) * 3600e3) p = await this.plan();
    if (!p.platny) throw new Error('Nowe nagrania powstają dopiero na płatnym planie ElevenLabs.');
  }
  // Jedno nowe nagranie. Dwa pytania naraz o to samo płacą raz.
  nowe(glos, t, dla, imie, placi) {
    const id = glos + '\n' + t + '\n' + dla;
    let p = this.trwa.get(id);
    if (!p) { p = this.nagrajJedno(glos, t, dla, imie, placi).finally(() => this.trwa.delete(id)); this.trwa.set(id, p); }
    return p;
  }
  async nagrajJedno(glos, t, dla, imie, placi) {
    await this.wolno();
    const [g, m] = glos.split('/'), tresc = { text: /[!?.…]$/.test(t) ? t : t + (imie ? ',' : '.'), model_id: m, voice_settings: { stability: 0.5, similarity_boost: 0.75, speed: +TEMPO } };
    if (/flash/.test(m)) tresc.language_code = 'pl';
    if (placi) this.policz(placi, t.length);   // przed pobraniem, więc wiele pytań naraz nie przekroczy limitu
    let r;
    for (let proba = 0; ; proba++) {
      try { r = await this.el('text-to-speech/' + g + '?output_format=mp3_44100_64', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'audio/mpeg' }, body: JSON.stringify(tresc) }); break; }
      catch (e) {
        if (e.kod === 429 && proba < 3) { await new Promise(ok => setTimeout(ok, 700 * (proba + 1))); continue; }
        if (e.kod !== 429) this.przerwa = Date.now() + 60e3;
        throw e;
      }
    }
    const b = await r.arrayBuffer();
    if (b.byteLength < 200) throw new Error('ElevenLabs: puste nagranie');
    if (!this.nagranie(glos, t, dla || '?')) this.ctx.storage.transactionSync(() => {
      const id = this.sql.exec('INSERT INTO nagrania(glos, t, dla, dodane) VALUES(?, ?, ?, ?) RETURNING id', glos, t, dla, Date.now()).one().id;
      this.sql.exec('INSERT INTO dzwieki VALUES(?, ?)', id, b);
    });
    return b;
  }

  /* ---- tylko właściciel ---- */
  async klucz(d) {
    const k = String(d.klucz || '').trim();
    if (!k) { this.sql.exec("DELETE FROM ust WHERE k IN ('klucz', 'plan')"); return odp(200, { klucz: false, plan: null }); }
    if (!/^[\x21-\x7e]{10,200}$/.test(k)) return odp(400, { blad: 'klucz', tekst: 'To nie wygląda na klucz API.' });
    const plan = await this.plan(k);   // zły klucz: wyjątek, nic się nie zapisuje
    this.zapisz('klucz', k); this.przerwa = 0;
    return odp(200, { klucz: true, plan });
  }
  async glosy() {
    const j = await (await this.el('voices')).json();
    return odp(200, { glosy: (j.voices || []).filter(v => GLOS.test(v.voice_id)).map(v => ({ g: v.voice_id, nazwa: czysty(v.name, 60) })).sort((a, b) => a.nazwa.localeCompare(b.nazwa)), plan: await this.plan() });
  }
  glos(d) {
    const glos = this.nazwaGlosu(d);
    if (!glos) return odp(400, { blad: 'glos', tekst: 'Wybierz głos.' });
    this.sql.exec('INSERT INTO glosy VALUES(?, ?, ?) ON CONFLICT(glos) DO UPDATE SET nazwa = excluded.nazwa, jawny = excluded.jawny', glos, czysty(d.nazwa, 60) || 'Lektor', d.jawny ? 1 : 0);
    return this.stan(true);
  }
  // Typowe zdania po kawałku: strona woła to po kilkanaście tekstów, aż skończy; można przerwać i wrócić.
  async nagraj(d) {
    const glos = this.nazwaGlosu(d), t = (Array.isArray(d.t) ? d.t : []).map(x => String(x).slice(0, 300)).filter(Boolean).slice(0, 15);
    if (!glos || !this.jeden('SELECT 1 FROM glosy WHERE glos = ?', glos)) return odp(400, { blad: 'glos', tekst: 'Wybierz głos.' });
    this.przerwa = 0; await this.wolno();
    let nowe = 0, blad = ''; const kolejka = t.slice();
    await Promise.all(Array.from({ length: NARAZ }, async () => {
      while (kolejka.length && !blad) {
        const x = kolejka.shift();
        if (!this.nagranie(glos, x, '')) { try { await this.nowe(glos, x, '', false, ''); nowe++; } catch (e) { blad = String(e && e.message || e); return; } }
        for (const s of slowa(x)) this.sql.exec('INSERT OR IGNORE INTO slowa VALUES(?)', s);
      }
    }));
    return odp(200, { nowe, blad, plan: await this.plan().catch(() => null) });
  }
}

export default { fetch() { return new Response('Oko Tarczy', { status: 404 }); } };
