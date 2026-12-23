// Serwer Oko Tarczy: konta, urządzenia i sesje (Konta) oraz przekazywanie wiadomości drugiego telefonu (Przekaz).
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
  usun(d, s) {
    const id = String(d.id);
    if (id === s.konto) return blad(400, 'siebie', 'Nie możesz usunąć własnego konta.');
    this.ctx.storage.transactionSync(() => {
      this.sql.exec('DELETE FROM sesje WHERE konto = ?', id);
      this.sql.exec('DELETE FROM urzadzenia WHERE konto = ?', id);
      this.sql.exec('DELETE FROM konta WHERE id = ?', id);
    });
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

export default { fetch() { return new Response('Oko Tarczy', { status: 404 }); } };
