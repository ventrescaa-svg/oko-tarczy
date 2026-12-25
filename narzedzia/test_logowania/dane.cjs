// Dane gracza na koncie i lektor z serwera: dwie przeglądarki właściciela, telefon znajomego, udawany ElevenLabs na porcie 9911.
const { chromium, devices } = require('playwright'), fs = require('fs'), http = require('http');
const B = 'http://localhost:8788', out = (process.argv[2] || '/tmp/zrzuty') + '/'; fs.mkdirSync(out, { recursive: true });
let zle = 0; const t = (n, ok, x) => { if (!ok) zle++; console.log((ok ? 'ok   ' : 'ZLE  ') + n + (ok ? '' : ' ' + JSON.stringify(x))); };
const el = { plan: 'free', teksty: [], znaki: 0 };
http.createServer((q, r) => {
  let b = ''; q.on('data', x => { b += x; }); q.on('end', () => {
    const js = (k, d) => { r.writeHead(k, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(d)); };
    if (q.headers['xi-api-key'] !== 'sk_dobry_klucz') return js(401, { detail: { message: 'Invalid API key' } });
    if (q.url === '/user/subscription') return js(200, { tier: el.plan, character_count: el.znaki, character_limit: 30000 });
    if (q.url === '/voices') return js(200, { voices: [{ voice_id: 'GlosA', name: 'Anna' }, { voice_id: 'GlosB', name: 'Borys <b>' }] });
    if (q.url.startsWith('/text-to-speech/')) { const d = JSON.parse(b); el.teksty.push(d.text); el.znaki += Math.ceil(d.text.length / 2); r.writeHead(200, { 'Content-Type': 'audio/mpeg' }); return r.end(Buffer.alloc(4000 + d.text.length, 7)); }
    js(404, {});
  });
}).listen(9911);
const init = () => {
  window.zagrane = []; window.telefon = [];
  HTMLMediaElement.prototype.play = function () { if (this.src.startsWith('blob:')) { const a = this; fetch(this.src).then(r => r.arrayBuffer()).then(b => { window.zagrane.push([b.byteLength, Math.round(a.playbackRate * 100)]); a.onended && a.onended(); }); } return Promise.resolve(); };
  speechSynthesis.speak = (u) => { window.telefon.push(u.text); u.onend && u.onend(); };
};
const strony = [];
(async () => {
  const br = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const nowy = async () => { const c = await br.newContext({ ...devices['Pixel 7'], locale: 'pl-PL', permissions: ['camera'] }); await c.addInitScript(init); const p = await c.newPage(); strony.push(p); p.bledy = []; p.on('pageerror', e => p.bledy.push(e.message)); p.on('dialog', d => d.accept()); await p.route(/fonts\.|jsdelivr/, r => r.abort()); return p; };
  const L = (p, k) => p.evaluate(k => JSON.parse(localStorage.getItem('okotarczy:' + k)), k);
  const klik = (p, s) => p.evaluate(s => document.querySelector(s).click(), s);
  const gotowe = (p) => p.waitForSelector('#scr-home:not([hidden])');
  const wymiana = async (p, f) => { const w = p.waitForResponse(r => r.url().endsWith('/api/dane') && r.status() === 200, { timeout: 25000 }); await f(); await w; await p.waitForTimeout(300); };
  const zamknij = (p) => p.evaluate(() => document.querySelectorAll('.backdrop').forEach(x => { x.hidden = true; }));
  const powiedz = async (p) => { await p.evaluate(() => { zagrane = []; telefon = []; }); await klik(p, '#opt-voice-test'); await p.waitForTimeout(900); return p.evaluate(() => ({ zagrane, telefon })); };
  const gra = (id, czas, etykieta) => ({ id, t: czas, mode: 'x01', label: etykieta, start: 501, opts: {}, winner: 0, cam: false, players: [{ name: 'Piotr', darts: 15, pts: 501, turns: 5, avg: 100.2, first9: 100, best: 180, n180: 1, n140: 0, n100: 2, out: 40, win: true }] });

  // telefon A: ma gry i ustawienia sprzed zmiany
  const a = await nowy(); await a.goto(B + '/#start'); await a.waitForSelector('#f:not([hidden])');
  await a.evaluate(([g1, g2]) => { const S = (k, v) => localStorage.setItem('okotarczy:' + k, JSON.stringify(v)); S('history', [g1, g2]); S('settings', { thr: 71, rate: 1.05, fun: true, cam4k: true, voice: true }); S('ghsync', { token: 'TAJNY' }); S('heat', [{ id: 'h1', t: 5, m: 'x01', n: ['Piotr'], d: [[0, 1, 2]], u: [0] }]); }, [gra('g1', 1000, '501'), gra('g2', 2000, '501')]);
  await a.fill('#kod', 'TEST-TEST'); await a.fill('#login', 'Piotr'); await a.fill('#haslo', 'tajne1234'); await a.click('#wejdz'); await a.waitForURL('**/konto', { timeout: 8000 }).catch(async e => { throw new Error('zakładanie konta: ' + await a.innerText('body')); }); await a.waitForSelector('#wlasciciel:not([hidden])');
  await a.fill('#d-login', 'marek'); await a.selectOption('#d-wersja', 'glowna').catch(() => {}); await a.click('#f-dodaj .glowny'); await a.waitForSelector('#nowe-dane:not([hidden])'); const hasloM = /Hasło: (\S+)/.exec(await a.textContent('#nd-tekst'))[1];
  const tresc = []; a.on('request', r => { if (r.url().endsWith('/api/dane')) tresc.push(r.postData()); });
  await wymiana(a, async () => { await a.goto(B + '/'); await gotowe(a); });
  t('kalibracja i tokeny nie wychodzą', tresc.length && !/TAJNY|cam4k|"thr"/.test(tresc.join('')), tresc.join('').slice(0, 300));
  // telefon A zaczyna grę
  await klik(a, '#home-manual'); await a.waitForTimeout(500);
  // telefon B: pusta przeglądarka
  const b = await nowy(); await b.goto(B + '/'); await b.waitForSelector('#f:not([hidden])'); await b.fill('#login', 'piotr'); await b.fill('#haslo', 'tajne1234');
  await wymiana(b, async () => { await b.click('#wejdz'); await gotowe(b); });
  t('B: gry i mapa z konta', (await L(b, 'history')).map(r => r.id).join() === 'g1,g2' && (await L(b, 'heat')).length === 1, await L(b, 'history'));
  let s = await L(b, 'settings'); t('B: upodobania tak, ustawienia kamery nie', s.fun === true && s.cam4k === undefined && s.thr === 60, s);
  await b.reload(); await gotowe(b); await b.waitForTimeout(1500); t('B: nic niepotrzebnie nie wraca', (await L(b, 'sync')).n - (await L(a, 'sync')).n <= 1, [await L(b, 'sync'), await L(a, 'sync')]);
  // gra w toku przechodzi na drugi telefon
  const graj = async (p) => { const g = await L(p, 'game'); return g && g.cur.darts.length; };
  await a.click('#scr-stage .slot >> nth=0'); await a.waitForSelector('#sh-fix:not([hidden])', { timeout: 3000 }).catch(() => {});
  await a.screenshot({ path: out + 'd0-gra.png' });
  await a.evaluate(() => { const k = Array.from(document.querySelectorAll('#sh-fix button, .pad button')).find(x => x.textContent.trim() === '20'); k && k.click(); }); await a.evaluate(() => { const k = document.querySelector('#fix-save'); k && k.click(); }); await a.waitForTimeout(300);
  t('A: lotka wpisana', (await graj(a)) === 1, await L(a, 'game'));
  await wymiana(a, () => a.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; }));
  await b.reload(); await gotowe(b); await b.waitForFunction(() => !document.querySelector('#home-continue').hidden, null, { timeout: 8000 }); t('B: „Kontynuuj grę” z telefonu A', (await graj(b)) === 1);
  await b.waitForTimeout(3500); const n1 = (await L(b, 'sync')).n; await b.reload(); await gotowe(b); await b.waitForTimeout(1500); await a.reload(); await gotowe(a); await a.waitForTimeout(1500); await b.reload(); await gotowe(b); await b.waitForTimeout(1500);
  t('telefony nie przerzucają się tą samą grą', (await L(b, 'sync')).n - n1 <= 1, [n1, (await L(b, 'sync')).n]);
  // starsze nie nadpisuje nowszego: B bez sieci zmienia ustawienie, C (stara przeglądarka z innymi danymi) loguje się pierwszy raz
  const c = await nowy(); await c.goto(B + '/'); await c.waitForSelector('#f:not([hidden])');
  await c.evaluate(([g]) => { const S = (k, v) => localStorage.setItem('okotarczy:' + k, JSON.stringify(v)); S('settings', { fun: false, rate: 1.4 }); S('history', [g]); S('game', { mode: 'x01', opts: {}, start: 301, doubleOut: true, hid: 'stara', ht: 500, players: [{ name: 'Dawny' }], turns: [], cur: { p: 0, darts: [{ num: 5, mult: 1, pts: 5, label: '5' }] }, winner: null }); }, [gra('gc', 500, '301')]);
  await c.fill('#login', 'piotr'); await c.fill('#haslo', 'tajne1234'); await wymiana(c, async () => { await c.click('#wejdz'); await gotowe(c); });
  s = await L(c, 'settings'); t('C: ustawienia z konta wygrywają, gry się łączą', s.fun === true && s.rate === 1.05 && (await L(c, 'history')).map(r => r.id).join() === 'gc,g1,g2', [s, await L(c, 'history')]);
  t('C: nowsza gra z konta zamiast dawnej', (await L(c, 'game')).start === 501);
  await a.reload(); await gotowe(a); await a.waitForTimeout(1500); t('A: dostaje dawną grę z C', (await L(a, 'history')).length === 3 && (await L(a, 'settings')).fun === true);

  /* lektor */
  await klik(a, '#home-settings'); await klik(a, '#set-adv > summary'); await a.waitForSelector('#pl-group:not([hidden])');
  await a.fill('#pl-key', 'sk_zly_klucz_000'); await klik(a, '#pl-key-save'); await a.waitForFunction(() => /Nie wyszło/.test(document.querySelector('#pl-info').textContent)); t('zły klucz: komunikat', /401/.test(await a.textContent('#pl-info')));
  await a.fill('#pl-key', 'sk_dobry_klucz'); await klik(a, '#pl-key-save'); await a.waitForFunction(() => /Klucz działa/.test(document.querySelector('#pl-info').textContent)); console.log('     ' + await a.textContent('#pl-info'));
  t('pole klucza wyczyszczone, klucza nie ma w telefonie', (await a.inputValue('#pl-key')) === '' && !(await a.evaluate(() => JSON.stringify(localStorage))).includes('sk_dobry'));
  await klik(a, '#pl-rec'); await a.waitForFunction(() => /kredytów\. Stuknij/.test(document.querySelector('#pl-info').textContent)); console.log('     ' + await a.textContent('#pl-info')); await a.locator('#pl-group').screenshot({ path: out + 'd1-wlasciciel.png' });
  await klik(a, '#pl-rec'); await a.waitForFunction(() => /Przerwane/.test(document.querySelector('#pl-info').textContent)); t('darmowy plan: nic nie nagrywa', el.teksty.length === 0 && /płatnym/.test(await a.textContent('#pl-info')), await a.textContent('#pl-info'));
  el.plan = 'starter'; await klik(a, '#pl-key-save').catch(() => {}); await a.fill('#pl-key', 'sk_dobry_klucz'); await klik(a, '#pl-key-save'); await a.waitForFunction(() => /starter/.test(document.querySelector('#pl-info').textContent));
  await klik(a, '#pl-rec'); await a.waitForFunction(() => /kredytów\. Stuknij/.test(document.querySelector('#pl-info').textContent)); await klik(a, '#pl-rec');
  await a.waitForFunction(() => /Gotowe|Przerwane/.test(document.querySelector('#pl-info').textContent), null, { timeout: 60000 }); console.log('     ' + await a.textContent('#pl-info'));
  const ile = el.teksty.length; t('typowe zdania nagrane, każde raz', ile > 1000 && new Set(el.teksty).size === ile, ile); fs.writeFileSync(out + 'typowe.txt', el.teksty.join('\n'));
  // znajomy: głos niewidoczny, potem udostępniony
  const m = await nowy(); await m.goto(B + '/'); await m.waitForSelector('#f:not([hidden])'); await m.fill('#login', 'marek'); await m.fill('#haslo', hasloM); await m.click('#wejdz'); await gotowe(m); await m.waitForTimeout(1200);
  const naM = m.url().includes('znajomi'); if (naM) console.log('     (konto znajomego jest w wersji dla znajomych)');
  const api = (p, sc, d) => p.evaluate(async ([sc, d]) => { const r = await fetch('/api/nagrania' + sc, d ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) } : {}); return { kod: r.status, txt: (await r.text()).slice(0, 400) }; }, [sc, d]);
  let w = await api(m, ''); t('znajomy: nieudostępnionego głosu nie widzi', JSON.parse(w.txt).glosy.length === 0 && !('klucz' in JSON.parse(w.txt)), w);
  t('znajomy: nie sięgnie do głosu ani klucza', (await api(m, '/lista?g=GlosA&m=eleven_flash_v2_5')).kod === 404 && (await api(m, '/klucz', { klucz: '' })).kod === 403 && (await api(m, '/nagraj', { g: 'GlosA', m: 'eleven_flash_v2_5', t: ['x'] })).kod === 403 && (await api(m, '/glos', { g: 'GlosA', m: 'eleven_flash_v2_5', jawny: true })).kod === 403 && (await api(m, '/glosy')).kod === 403);
  await klik(a, '#pl-share'); await a.waitForFunction(() => /Gracze widzą/.test(document.querySelector('#pl-info').textContent));
  w = await api(m, ''); t('znajomy: udostępniony głos widzi', JSON.parse(w.txt).glosy.length === 1 && !w.txt.includes('sk_'), w);
  // wybór lektora w menu, bez klucza
  const p = naM ? b : m; if (!naM) { await m.reload(); await gotowe(m); await m.waitForTimeout(1200); }
  await klik(p, '#home-lek'); await p.waitForFunction(() => document.querySelectorAll('#lek-list .lek').length === 2); await p.screenshot({ path: out + 'd2-lektor.png' });
  await p.click('#lek-list .lek >> nth=1'); await p.waitForFunction(() => /Mówi ElevenLabs/.test(document.querySelector('#lek-info').textContent)); await p.screenshot({ path: out + 'd3-lektor.png' });
  t('wybrany głos gra z kawałków', (await p.evaluate(() => zagrane.length)) === 2, await p.evaluate(() => [zagrane, telefon]));
  await p.waitForFunction((n) => caches.open('lektor-el').then(c => c.keys()).then(k => k.length >= n), ile, { timeout: 30000 }); t('reszta nagrań pobrana w tle', true);
  w = await powiedz(p); t('nic nowego nie nagrano', el.teksty.length === ile && w.zagrane.length >= 2 && !w.telefon.length, [el.teksty.slice(ile), w]);
  // imię gracza: nagrane raz, prywatnie; dowolny tekst odrzucony; limit
  const mow = (q, n) => api(q, '/mow', { g: 'GlosA', m: 'eleven_flash_v2_5', n });
  await mow(m, [{ t: 'Zbyszek', imie: true }]); await mow(m, [{ t: 'Zbyszek', imie: true }]); t('imię nagrane raz', el.teksty.filter(x => x === 'Zbyszek,').length === 1, el.teksty.slice(ile));
  w = await api(a, '/lista?g=GlosA&m=eleven_flash_v2_5'); t('cudzego imienia nikt nie widzi', !(await a.evaluate(async () => (await (await fetch('/api/nagrania/lista?g=GlosA&m=eleven_flash_v2_5')).text()))).includes('Zbyszek'));
  let ile2 = el.teksty.length; w = await mow(m, [{ t: 'kup bitcoiny u zbyszka' }, { t: 'to jest bardzo długie imię, które imieniem nie jest', imie: true }]); t('dowolny tekst odrzucony', el.teksty.length === ile2 && /"blad":"tekst"/.test(w.txt), w);
  await mow(m, [{ t: 'zostało sześćset dwanaście' }]); t('nietypowa liczba nagrana na życzenie', el.teksty.at(-1) === 'zostało sześćset dwanaście.', el.teksty.slice(ile2));
  ile2 = el.teksty.length; for (let i = 0; i < 40; i++) await mow(m, Array.from({ length: 8 }, (_, j) => ({ t: 'Imie' + String.fromCharCode(97 + i % 26, 97 + j) + 'abcdefghij' + (i > 25 ? 'x' : ''), imie: true }))); const nowe = el.teksty.slice(ile2).join('').length; t('miesięczny limit konta działa', nowe < 1700 && nowe > 1000, nowe);
  t('właściciela limit nie dotyczy', (ile2 = el.teksty.length, await mow(a, [{ t: 'Bogumiła', imie: true }]), el.teksty.length === ile2 + 1));

  /* kasowanie */
  await zamknij(b); await zamknij(a); await klik(b, '#home-stats'); await wymiana(b, () => klik(b, '#stats-clear')); await a.reload(); await gotowe(a); await a.waitForTimeout(1500); t('„Usuń historię” znika też na drugim telefonie', (await L(a, 'history')).length === 0 && (await L(a, 'heat')).length === 0, await L(a, 'history'));
  // brak sieci
  await a.context().setOffline(true); await klik(a, '#home-settings'); await klik(a, '#opt-fun'); await a.waitForTimeout(3600); console.log('     ' + await a.textContent('#acc-info')); await a.context().setOffline(false); await a.waitForTimeout(2500); await b.reload(); await gotowe(b); await b.waitForTimeout(1500); t('zmiana bez sieci dochodzi później', (await L(b, 'settings')).fun === false);
  await a.locator('#acc-group').screenshot({ path: out + 'd4-konto.png' }); await zamknij(a); await a.screenshot({ path: out + 'd5-menu.png', fullPage: true });
  t('bez błędów na stronach', [a, b, c, m].every(x => !x.bledy.length), [a.bledy, b.bledy, c.bledy, m.bledy]);
  console.log(zle ? 'BŁĘDY: ' + zle : 'wszystko dobrze'); await br.close(); process.exit(0);
})().catch(async e => {
  console.log('PADŁO', e.stack.slice(0, 900));
  for (const [i, p] of strony.entries()) { await p.screenshot({ path: out + 'pad' + i + '.png' }).catch(() => {}); console.log(i, p.url(), p.bledy); }
  process.exit(1);
});
