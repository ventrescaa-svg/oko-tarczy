const B = 'http://localhost:8788', enc = new TextEncoder(), b64 = b => Buffer.from(b).toString('base64');
let zle = 0; const t = (n, ok, x) => { if (!ok) zle++; console.log((ok ? 'ok   ' : 'ZLE  ') + n + (ok ? '' : ' ' + JSON.stringify(x))); };
class U { constructor(ip) { this.ip = ip; this.c = ''; }
  async p(n, d, h = {}) { const r = await fetch(B + '/api/' + n, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: B, Cookie: this.c, 'CF-Connecting-IP': this.ip, ...h }, body: JSON.stringify(d || {}) }); const s = r.headers.get('set-cookie'); if (s) { this.ust = s; this.c = s.split(';')[0]; } return { kod: r.status, ...(await r.json().catch(() => ({}))) }; }
  async k() { this.para ||= await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']); const w = (await this.p('wyzwanie')).w; return this.zw(w); }
  async zw(w) { return { w, klucz: b64(await crypto.subtle.exportKey('raw', this.para.publicKey)), podpis: b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, this.para.privateKey, enc.encode('oko-tarczy:' + w))) }; }
  async l(login, haslo) { return this.p('haslo', { login, haslo, nazwa: 'test', ...(await this.k()) }); }
  async g(p, h = {}) { return fetch(B + p, { headers: { Cookie: this.c, ...h }, redirect: 'manual' }); } }
const kod = 'TEST-TEST';
const a = new U('1');
let r = await a.p('start', { kod: 'ZLY', login: 'piotr', haslo: 'tajne1234', ...(await a.k()) }); t('zły kod startowy', r.kod === 401, r);
r = await a.p('start', { kod: kod.toLowerCase(), login: 'Piotr', haslo: 'krotkie', ...(await a.k()) }); t('za krótkie hasło', r.kod === 400, r);
r = await a.p('start', { kod, login: 'Piotr', haslo: 'tajne1234', ...(await a.k()) }); t('konto właściciela', r.kod === 200 && r.rola === 'admin' && !('sesja' in r), r);
t('ciasteczko', /HttpOnly/.test(a.ust) && /Secure/.test(a.ust) && /SameSite=Lax/.test(a.ust), a.ust);
r = await new U('2').p('start', { kod, login: 'x1', haslo: 'tajne1234' }); t('kod działa raz', r.kod === 403, r);
const k = (await a.p('moje')).konto; let h = await a.g('/'); let html = await h.text();
t('właściciel dostaje aplikację ze znakiem', h.status === 200 && html.includes(k.znak) && html.includes([...k.znak].reverse().join('')) && !html.includes('okoznak000') && h.headers.get('cache-control') === 'private, no-store', h.status);
h = await a.g('/model/grot.onnx'); t('model', h.status === 200 && (await h.arrayBuffer()).byteLength === 2778904 && /private/.test(h.headers.get('cache-control')), h.status);
t('stan', (await a.p('stan', { k: k.znak })).znak === true); t('stan, obcy znak', (await a.p('stan', { k: 'x' })).znak === false);
const m = await a.p('dodaj', { login: 'Marek', wersja: 'znajomi', limit: 2 }); t('dodaj', m.kod === 200 && /^\w{4}-\w{4}-\w{4}$/.test(m.haslo), m);
t('zajęty login', (await a.p('dodaj', { login: 'marek' })).kod === 409); t('zły login', (await a.p('dodaj', { login: '<b>' })).kod === 400);
const m1 = new U('3'), m2 = new U('4'), m3 = new U('5');
t('złe hasło', (await m1.l('marek', 'zle')).kod === 401); t('nieznany login', (await m1.l('nikt', 'zle')).blad === 'haslo');
t('marek 1', (await m1.l('MAREK ', m.haslo)).kod === 200);
const z = await Promise.all([m2.l('marek', m.haslo), m3.l('marek', m.haslo)]); t('limit przy dwóch naraz', z.map(x => x.kod).sort().join() === '200,409', z);
const w = z[0].kod === 200 ? m2 : m3, poza = w === m2 ? m3 : m2; t('poza limitem bez sesji', (await poza.g('/znajomi')).status === 401);
h = await m1.g('/', { Accept: 'text/html' }); t('znajomy idzie na /znajomi', h.status === 302 && h.headers.get('location') === '/znajomi');
t('znajomy bez głównej wersji', (await m1.g('/index')).status === 403 && (await m1.g('/oko-tarczy.html')).status === 403 && (await m1.g('/model/grot.onnx')).status === 403 && (await m1.g('/%6fko-tarczy')).status === 403);
t('znajomy: jego wersja', (await m1.g('/znajomi')).status === 200 && (await m1.g('/model/znajomi.onnx')).status === 200);
for (const n of ['lista', 'dodaj', 'ustaw', 'usun', 'nowe-haslo', 'usun-urzadzenie']) t('znajomy nie może: ' + n, (await m1.p(n, { id: k.id, limit: 9, login: 'zly' })).kod === 403);
const p1 = await m1.k(); t('klucz bez hasła', (await m1.p('klucz', p1)).kod === 200); t('ten sam podpis drugi raz', (await m1.p('klucz', p1)).kod === 400);
const cudzy = new U('6'); const pc = await cudzy.k(); pc.klucz = p1.klucz; t('cudzy klucz z własnym podpisem', (await cudzy.p('klucz', pc)).kod === 400);
t('nieznany klucz', (await cudzy.p('klucz', await cudzy.k())).blad === 'urzadzenie');
t('obca strona', (await m1.p('stan', {}, { Origin: 'https://zla.pl' })).kod === 403); t('bez origin', (await fetch(B + '/api/stan', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: m1.c }, body: '{}' })).status === 403);
let L = (await a.p('lista')).konta.find(x => x.login === 'marek'); t('lista', L.urzadzenia.length === 2 && !('haslo' in L) && !('sol' in L) && !L.urzadzenia[0].klucz, L);
await a.p('usun-urzadzenie', { urz: L.urzadzenia.find(x => true).id }); const ile = (await Promise.all([m1.p('stan'), w.p('stan')])).filter(x => x.kod === 200).length; t('usunięte urządzenie traci sesję', ile === 1, ile);
t('miejsce wolne', (await poza.l('marek', m.haslo)).kod === 200);
const n = await a.p('nowe-haslo', { id: L.id }); t('stare hasło nie działa', (await new U('7').l('marek', m.haslo)).kod === 401);
await a.p('ustaw', { id: L.id, aktywne: false }); t('blokada: sesja', (await poza.p('stan')).kod === 401); t('blokada: klucz', (await poza.p('klucz', await poza.k())).blad === 'blokada'); t('blokada: hasło', (await poza.l('marek', n.haslo)).blad === 'blokada'); t('blokada: strona', (await poza.g('/znajomi')).status === 401);
await a.p('ustaw', { id: L.id, aktywne: true }); t('odblokowanie', (await poza.p('klucz', await poza.k())).kod === 200);
t('siebie nie zablokuje', (await a.p('ustaw', { id: k.id, aktywne: false })).kod === 400 && (await a.p('usun', { id: k.id })).kod === 400);
t('zmiana hasła: złe', (await a.p('zmien-haslo', { stare: 'x', nowe: 'nowehaslo1' })).kod === 403); t('zmiana hasła: brak nowego', (await a.p('zmien-haslo', { stare: 'tajne1234' })).kod === 400); t('zmiana hasła', (await a.p('zmien-haslo', { stare: 'tajne1234', nowe: 'nowehaslo1' })).kod === 200); await a.p('zmien-haslo', { stare: 'nowehaslo1', nowe: 'tajne1234' });
const zlo = new U('99'); let kody = []; for (let i = 0; i < 12; i++) kody.push((await zlo.l('piotr', 'zle' + i)).kod); t('blokada po 10 próbach', kody.slice(0, 10).every(x => x === 401) && kody[10] === 429, kody);
t('właściciel wchodzi mimo to', (await a.p('klucz', await a.k())).kod === 200); t('dobre hasło z innego adresu', (await new U('100').l('piotr', 'tajne1234')).kod === 200);
const ws = (c, s, o = B) => new Promise(res => { const x = new WebSocket(B.replace('http', 'ws') + '/api/przekaz/' + 'ab'.repeat(16) + '?s=' + s, { headers: { Cookie: c, Origin: o } }); x.binaryType = 'arraybuffer'; x.got = []; x.onmessage = e => x.got.push(typeof e.data === 'string' ? e.data : Buffer.from(e.data).toString()); x.onopen = () => res(x); x.onerror = () => res(null); });
t('przekaz bez logowania', await ws('', 'h') === null); t('przekaz z obcej strony', await ws(a.c, 'h', 'https://zla.pl') === null);
const H = await ws(a.c, 'h'), V = await ws(a.c, 'v'), V2 = await ws(poza.c, 'v'); H.send(enc.encode('do tablic')); V.send(enc.encode('do telefonu')); H.send('p'); await new Promise(r => setTimeout(r, 500));
t('przekaz', H.got.sort().join() === 'do telefonu,o' && V.got.join() === 'do tablic' && V2.got.join() === 'do tablic', [H.got, V.got, V2.got]); [H, V, V2].forEach(x => x.close());
t('wyloguj', (await poza.p('wyloguj')).kod === 200 && (await poza.p('stan')).kod === 401); await a.p('usun', { id: L.id }); t('usunięte konto', (await new U('8').l('marek', n.haslo)).blad === 'haslo' && (await m1.g('/znajomi')).status === 401);
console.log(zle ? 'BŁĘDY: ' + zle : 'wszystko dobrze'); process.exit(0);
