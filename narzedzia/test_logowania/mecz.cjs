// Mecz online i rankingi (2026.12.26a–b): dwa telefony (właściciel i znajomy) liczą ręcznie, przekaźnik i serwer kont lokalnie.
//   bash narzedzia/test_logowania/uruchom.sh mecz [katalog na zrzuty]     (CZESC=2 na początku: tylko druga z czterech części)
const { chromium, devices } = require('playwright'), fs = require('fs'), os = require('os'), { execFileSync } = require('child_process');
const B = 'http://localhost:8788', out = (process.argv[2] || '/tmp/zrzuty') + '/'; fs.mkdirSync(out, { recursive: true });
let zle = 0; const t = (n, ok, x) => { if (!ok) zle++; console.log((ok ? 'ok   ' : 'ZLE  ') + n + (ok ? '' : ' ' + JSON.stringify(x))); };
const init = () => { window.mowa = []; speechSynthesis.speak = (u) => { window.mowa.push(u.text); if (u.onend) u.onend(); }; window.czuwa = 0; if (navigator.wakeLock) navigator.wakeLock.request = async () => { window.czuwa++; return { release() {}, addEventListener() {} }; }; };
// Kamera: nieruchome zdjęcie (grafika/oko.jpg) jako obraz z aparatu, żeby sprawdzić, że kamera czeka w turze rywala.
let film = '';
try { film = os.tmpdir() + '/oko-mecz.y4m'; execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', __dirname + '/../../grafika/oko.jpg', '-vf', 'scale=1280:720,format=yuv420p', '-frames:v', '1', film]); } catch (e) { film = ''; }
(async () => {
  const br = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'].concat(film ? ['--use-file-for-fake-video-capture=' + film] : []) });
  const strony = [];
  const nowy = async () => {
    const c = await br.newContext({ ...devices['Pixel 7'], locale: 'pl-PL', permissions: ['camera', 'clipboard-read', 'clipboard-write'] });
    await c.addInitScript(init); const p = await c.newPage(); strony.push(p);
    p.bledy = []; p.on('pageerror', e => p.bledy.push(e.message)); await p.route(/fonts\.|jsdelivr/, r => r.abort()); return p;
  };
  const klik = (p, s) => p.evaluate(s => document.querySelector(s).click(), s);
  const tekst = (p, s) => p.evaluate(s => document.querySelector(s).textContent, s);
  const api = (p, n, d) => p.evaluate(async ([n, d]) => { const r = await fetch('/api/' + n, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d || {}) }); return { kod: r.status, d: await r.json() }; }, [n, d]);
  const stan = (p) => p.evaluate(() => { const g = window.OkoTarczy.S.game; return { p: g.cur.p, darts: g.cur.darts.map(d => d.label), turns: g.turns.length, winner: g.winner, mid: g.mz && g.mz.mid, st: window.OkoTarczy.S.status, txt: document.querySelector('#status-t').textContent, rem: document.querySelector('#cur-rem').textContent }; });
  const gra = (p) => p.evaluate(() => { const g = window.OkoTarczy.S.game, d = (x) => [x.label, x.pts, x.rid, !!x.bounce].join(); return JSON.stringify([g.cur.p, g.cur.darts.map(d), g.turns.map(t => [t.p, t.after, t.total, t.darts.map(d)]), g.winner, g.mz]); });
  // keypad: mult 1/2/3 and a number (25 = bull ring, 0 = miss)
  const lotka = async (p, n, m) => {
    await p.evaluate(([n, m]) => {
      const pad = document.querySelector('#pad-inline');
      if (n === 0) { [...pad.querySelectorAll('.nums button')].find(b => b.textContent === 'Pudło').click(); return; }
      if (n === 25) { [...pad.querySelectorAll('.nums button')].find(b => b.textContent === (m === 2 ? 'BULL' : '25')).click(); return; }
      pad.querySelector('.mods button[data-m="' + (m || 1) + '"]').click(); pad.querySelector('.nums button[data-n="' + n + '"]').click();
    }, [n, m]);
    await p.waitForTimeout(150);
  };
  const czekaj = (p, f, arg, ms) => p.waitForFunction(f, arg, { timeout: ms || 8000 });

  // konta: właściciel i znajomy z wersją główną
  const a = await nowy();
  await a.goto(B + '/#start'); await a.waitForSelector('#f:not([hidden])');
  await a.fill('#kod', 'TEST-TEST'); await a.fill('#login', 'Piotr'); await a.fill('#haslo', 'tajne1234'); await a.click('#wejdz'); await a.waitForURL('**/konto');
  const nm = await api(a, 'dodaj', { login: 'marek', wersja: 'glowna' }); t('konto znajomego', nm.kod === 200, nm);
  const hasla = {}; for (const l of ['zosia', 'kasia', 'ola', 'adam', 'jan', 'ewa']) hasla[l] = (await api(a, 'dodaj', { login: l, wersja: l === 'ola' || l === 'ewa' ? 'znajomi' : 'glowna' })).d.haslo;   // ola i ewa: wersja dla znajomych
  const zaloguj = async (l, hash, przed) => { const p = await nowy(); await p.goto(B + '/' + (hash || '')); await p.waitForSelector('#f:not([hidden])'); if (przed) await p.evaluate(przed[0], przed[1]); await p.fill('#login', l); await p.fill('#haslo', hasla[l]); await p.click('#wejdz'); return p; };
  const menu = async (p) => { await p.evaluate(() => { document.querySelectorAll('.backdrop').forEach(x => { x.hidden = true; }); if (window.OkoTarczy.S.mode !== 'home') document.querySelector('#btn-menu').click(); }); if (await p.evaluate(() => window.OkoTarczy.S.mode !== 'home')) await klik(p, '#sh-menu [data-act="home"]'); await p.waitForSelector('#scr-home:not([hidden])'); };

  // Trzy części naraz, każda na swojej parze kont.
  const czesc1 = async () => {   // tury, cofanie, odświeżenie, brak internetu, legi, ranking
  await a.goto(B + '/'); await a.waitForSelector('#scr-home:not([hidden])');
  t('kafelek meczu w menu', await a.locator('#home-online').isVisible());
  await a.screenshot({ path: out + 'm1-menu.png' });

  // Piotr zakłada mecz (301, ręcznie)
  await klik(a, '#home-online'); await a.waitForSelector('#sh-mz:not([hidden])');
  await a.fill('#mz-name', 'Piotr'); await a.locator('#mz-manual').check({ force: true }); await klik(a, '#mz-mode [data-v="301"]');
  await a.screenshot({ path: out + 'm2-arkusz.png' });
  await klik(a, '#mz-create'); await a.waitForSelector('#mz-invite:not([hidden])');
  const code = (await tekst(a, '#mz-code')).trim(); t('kod meczu', /^[A-Z2-9]{6}$/.test(code), code);
  await czekaj(a, () => /Podaj rywalowi kod/.test(document.querySelector('#mz-info').textContent), null, 15000); t('połączony z przekaźnikiem', true);
  await a.screenshot({ path: out + 'm3-kod.png' });

  // Marek otwiera link z zaproszenia, loguje się, dołącza
  const m = await nowy();
  await m.goto(B + '/#mecz=' + code); await m.waitForSelector('#f:not([hidden])');
  await m.fill('#login', 'marek'); await m.fill('#haslo', nm.d.haslo); await m.click('#wejdz');
  await m.waitForSelector('#sh-mz:not([hidden])', { timeout: 15000 });
  t('link otwiera mecz z kodem', (await m.inputValue('#mz-in')) === code);
  await m.fill('#mz-name', 'Marek'); await m.locator('#mz-manual').check({ force: true });
  await klik(m, '#mz-join');
  await m.waitForSelector('#scr-stage:not([hidden])', { timeout: 15000 }); await a.waitForSelector('#scr-stage:not([hidden])', { timeout: 15000 });
  await a.waitForTimeout(800);
  let sa = await stan(a), sm = await stan(m);
  t('obaj w grze, rzuca Piotr', sa.p === 0 && sm.p === 0 && sa.st === 'manual' && sm.st === 'opp' && sm.txt === 'Rzuca Piotr', [sa, sm]);
  t('nazwy graczy', (await tekst(m, '#cur-name')) === 'Piotr' && /Marek/.test(await tekst(a, '#others')), [await tekst(m, '#cur-name'), await tekst(a, '#others')]);
  t('mowa na starcie', (await m.evaluate(() => mowa.join(' | '))).includes('Piotr zaczyna'), await m.evaluate(() => mowa));
  await m.screenshot({ path: out + 'm4-marek-czeka.png' });

  // tura Piotra: T20 T20 T20, Marek widzi na żywo, jego klawiatura nic nie dodaje
  await m.evaluate(() => { mowa = []; });
  await lotka(a, 20, 3); await czekaj(m, () => window.OkoTarczy.S.game.cur.darts.length === 1);
  await lotka(m, 5, 1); sm = await stan(m);
  t('klawiatura rywala zablokowana', sm.darts.length === 1 && /Rzuca Piotr/.test(await tekst(m, '#toast')), [sm, await tekst(m, '#toast')]);
  await lotka(a, 20, 3); await lotka(a, 20, 3);
  await czekaj(m, () => window.OkoTarczy.S.game.cur.darts.length === 3);
  sm = await stan(m); t('Marek widzi 180 Piotra', sm.rem === '121' && sm.darts.join() === 'T20,T20,T20', sm);
  t('Dalej zablokowane u rywala', await m.evaluate(() => document.querySelector('#btn-next').disabled));
  await klik(a, '#btn-next');
  await czekaj(m, () => window.OkoTarczy.S.status === 'manual');
  sa = await stan(a); sm = await stan(m);
  t('tura przechodzi na Marka', sa.p === 1 && sm.p === 1 && sa.st === 'opp' && sa.txt === 'Rzuca Marek', [sa, sm]);
  const mm = await m.evaluate(() => mowa.join(' | '));
  t('Marek słyszy lotki i wynik Piotra, potem swoją kolej', /potrójne dwadzieścia/.test(mm) && /Piotr: sto osiemdziesiąt/.test(mm) && /Marek, zostało trzysta jeden/.test(mm), mm);
  t('Piotr słyszy, kto rzuca', /Rzuca Marek/.test(await a.evaluate(() => mowa.join(' | '))), await a.evaluate(() => mowa));
  t('gra taka sama na obu', (await gra(a)) === (await gra(m)), [await gra(a), await gra(m)]);

  // Marek: 20, 20, Dalej (trzecia lotka = pudło), potem prosi o cofnięcie swojej tury
  await lotka(m, 20); await lotka(m, 20); await klik(m, '#btn-next');
  await czekaj(a, () => window.OkoTarczy.S.game.cur.p === 0 && window.OkoTarczy.S.status === 'manual');
  sa = await stan(a); t('Piotr ma swoją turę, Marek 261', sa.p === 0 && /261/.test(await tekst(a, '#others')), [sa, await tekst(a, '#others')]);
  await klik(a, '#btn-undo'); await a.waitForTimeout(300);
  t('Piotr nie cofnie tury Marka', /Cofnąć może tylko Marek/.test(await tekst(a, '#toast')) && (await stan(a)).p === 0, await tekst(a, '#toast'));
  await klik(m, '#btn-undo');
  await czekaj(m, () => window.OkoTarczy.S.game.cur.p === 1 && window.OkoTarczy.S.status === 'manual');
  sa = await stan(a); sm = await stan(m);
  t('Marek cofnął swoją turę przez telefon Piotra', sm.p === 1 && sm.darts.join() === '20,20' && sa.p === 1 && sa.st === 'opp', [sa, sm]);
  await lotka(m, 0); await klik(m, '#btn-next');
  await czekaj(a, () => window.OkoTarczy.S.game.cur.p === 0 && window.OkoTarczy.S.status === 'manual');

  // Marek odświeża stronę w trakcie tury Piotra
  await lotka(a, 20, 3);
  await m.reload(); await m.waitForSelector('#scr-home:not([hidden])'); await klik(m, '#home-continue');
  await m.waitForSelector('#scr-stage:not([hidden])'); await m.waitForTimeout(1500);
  sm = await stan(m); t('po odświeżeniu u Marka ta sama gra', sm.p === 0 && sm.darts.join() === 'T20' && sm.st === 'opp', sm);
  await lotka(a, 15, 3);
  await czekaj(m, () => window.OkoTarczy.S.game.cur.darts.length === 2, null, 12000); t('po odświeżeniu lotki dochodzą', true);
  await m.evaluate(() => { mowa = []; });
  await lotka(a, 8, 2);   // 121 = T20 T15 D8
  await czekaj(m, () => window.OkoTarczy.S.game.winner === 0);
  t('wygrana Piotra na obu', (await stan(a)).winner === 0 && /Wygrywa Piotr/.test(await tekst(m, '#win-t')), await tekst(m, '#win-t'));
  t('Marek słyszy wygraną', /Leg wygrywa Piotr/.test(await m.evaluate(() => mowa.join(' | '))), await m.evaluate(() => mowa));
  await m.screenshot({ path: out + 'm5-wygrana.png' });
  t('Marek nie cofnie lotki Piotra', await (async () => { await klik(m, '#btn-undo-win'); await m.waitForTimeout(300); return /Cofnąć może tylko Piotr/.test(await tekst(m, '#toast')) && (await stan(m)).winner === 0; })());

  // ranking: oba telefony zgłosiły leg
  await a.waitForTimeout(1500);
  let r = await api(a, 'ranking');
  const ja = (x, l) => x.d.gracze.find(g => g.login === l) || {};
  t('ranking po pierwszym legu', r.kod === 200 && ja(r, 'piotr').pkt === 1016 && ja(r, 'marek').pkt === 984 && ja(r, 'piotr').wygrane === 1 && ja(r, 'marek').legi === 1, r.d);
  t('średnia w rankingu', ja(r, 'piotr').sr > 0, ja(r, 'piotr'));
  await klik(a, '#home-online').catch(() => {});
  await a.evaluate(() => { document.querySelectorAll('.backdrop').forEach(x => { x.hidden = true; }); });
  await a.evaluate(() => document.querySelector('#btn-menu').click()); await a.waitForSelector('#sh-menu:not([hidden])');
  t('Menu gry ma „Mecz online”', await a.locator('#sh-menu [data-act="online"]').isVisible());
  await klik(a, '#sh-menu [data-act="online"]'); await a.waitForSelector('#sh-mz:not([hidden])');
  t('okno meczu w trakcie', /Grasz z: Marek/.test(await tekst(a, '#mz-run-h')) && /Połączono/.test(await tekst(a, '#mz-info')), [await tekst(a, '#mz-run-h'), await tekst(a, '#mz-info')]);
  const hist = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('okotarczy:history')).map(r => r.me));
  t('w historii wiadomo, kim się grało', (await hist(a)).join() === '0' && (await hist(m)).join() === '1', [await hist(a), await hist(m)]);
  await klik(a, '#mz-rank'); await a.waitForSelector('#rank-body table', { timeout: 8000 });
  t('ranking w aplikacji', /Piotr.*1016/.test((await tekst(a, '#rank-body')).replace(/\s+/g, ' ')), await tekst(a, '#rank-body'));
  r = await api(a, 'ranking'); const pw = r.d.wszyscy.find(x => x.login === 'piotr'); t('leg online liczy się też w rankingu wszystkich', pw.all.legi === 1 && pw.all.sr === 150.5 && pw.all.zam === 121, pw);
  await a.screenshot({ path: out + 'm6-ranking.png' });
  await a.evaluate(() => { document.querySelectorAll('.backdrop').forEach(x => { x.hidden = true; }); });

  // Marek (przegrany) prosi o następny leg: zaczyna Marek
  const mid1 = (await stan(a)).mid;
  await klik(m, '#btn-newleg');
  await czekaj(a, (x) => window.OkoTarczy.S.game.mz.mid !== x && window.OkoTarczy.S.game.winner == null, mid1);
  await czekaj(m, (x) => window.OkoTarczy.S.game.mz.mid !== x, mid1);
  sa = await stan(a); sm = await stan(m);
  t('następny leg, zaczyna Marek', sa.p === 1 && sm.p === 1 && sm.st === 'manual' && sa.st === 'opp' && sm.mid === sa.mid && /Leg 2/.test(await tekst(m, '#hud-round')), [sa, sm, await tekst(m, '#hud-round')]);
  t('historia: leg zapisany u obu', await a.evaluate(() => JSON.parse(localStorage.getItem('okotarczy:history')).length) === 1 && await m.evaluate(() => JSON.parse(localStorage.getItem('okotarczy:history')).length) === 1);

  // rywal znika: Piotr bez internetu, Marek widzi brak połączenia, potem powrót
  await a.context().setOffline(true);
  await lotka(m, 19, 3);
  await czekaj(m, () => !window.OkoTarczy.MZ.alive, null, 40000);
  t('Marek widzi, że Piotr nie odpowiada', /Piotr nie odpowiada/.test(await tekst(m, '#toast')), await tekst(m, '#toast'));
  await a.context().setOffline(false); await a.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await czekaj(a, () => window.OkoTarczy.S.game.cur.darts.length === 1, null, 40000);
  t('po powrocie Piotr dostaje lotkę Marka', (await stan(a)).darts.join() === 'T19', await stan(a));
  t('gra taka sama na obu po przerwie', (await gra(a)) === (await gra(m)), [await gra(a), await gra(m)]);
  await czekaj(m, () => window.OkoTarczy.MZ.alive, null, 20000); t('Marek widzi Piotra z powrotem', true);

  // zgłoszenia wyników: nikt nie dopisze wygranej bez rywala, cofnięta wygrana znika
  const w = (mid, gr, wn) => ({ mid, gracze: gr, w: wn, tryb: 'x01', start: 501, s: [50, 40], lotki: [18, 18] });
  t('zgłoszenie z cudzymi graczami odrzucone', (await api(a, 'wynik', w('ZZZZZZ', ['marek', 'zosia'], 0))).kod === 400);
  t('zgłoszenie z samym sobą odrzucone', (await api(a, 'wynik', w('ZZZZZZ', ['piotr', 'piotr'], 0))).kod === 400);
  t('zgłoszenie z nieznanym graczem odrzucone', (await api(a, 'wynik', w('ZZZZZZ', ['piotr', 'nikt'], 0))).kod === 400);
  await api(a, 'wynik', w('QQQQQQ', ['piotr', 'marek'], 0));
  r = await api(a, 'ranking'); t('jedno zgłoszenie nie liczy się', ja(r, 'piotr').legi === 1 && r.d.czeka === 1, r.d);
  await api(m, 'wynik', w('QQQQQQ', ['piotr', 'marek'], 1));
  r = await api(a, 'ranking'); t('sprzeczne zgłoszenia nie liczą się', ja(r, 'piotr').legi === 1, r.d);
  await api(m, 'wynik', w('QQQQQQ', ['piotr', 'marek'], 0));
  r = await api(a, 'ranking'); t('zgodne zgłoszenia liczą się', ja(r, 'piotr').legi === 2 && ja(r, 'piotr').wygrane === 2, r.d);
  await api(a, 'wynik', w('QQQQQQ', ['piotr', 'marek'], null));
  r = await api(a, 'ranking'); t('cofnięta wygrana znika', ja(r, 'piotr').legi === 1, r.d);
  const z = await nowy(); await z.goto(B + '/'); r = await api(z, 'ranking'); t('ranking bez logowania zamknięty', r.kod === 401, r);

  // koniec meczu: Marek dostaje wiadomość, gra zostaje zwykłą grą
  await a.evaluate(() => document.querySelector('#btn-menu').click()); await klik(a, '#sh-menu [data-act="online"]'); await a.waitForSelector('#sh-mz:not([hidden])');
  await klik(a, '#mz-end');
  await czekaj(m, () => !window.OkoTarczy.S.game.mz, null, 12000);
  t('Marek wie, że mecz się skończył', /zakończył mecz/.test(await tekst(m, '#toast')), await tekst(m, '#toast'));
  t('po meczu obaj mogą liczyć dalej sami', (await stan(a)).st !== 'opp' && (await stan(m)).st !== 'opp', [await stan(a), await stan(m)]);

  };
  const czesc2 = async () => {   // Cricket i 301 z przerzutem; złe wiadomości i drugie zaproszenie w trakcie meczu
  const [a, m] = await Promise.all([zaloguj('kasia'), zaloguj('ola')]);   // ola gra w wersji dla znajomych
  for (const p of [a, m]) await p.waitForSelector('#scr-home:not([hidden])', { timeout: 15000 });
  const otworz = async (p, n) => { await klik(p, '#home-online'); await p.waitForSelector('#mz-start:not([hidden])'); await p.fill('#mz-name', n); await p.locator('#mz-manual').check({ force: true }); };
  const mecz = async (tryb) => {
    await menu(a); await menu(m);
    await otworz(a, 'Piotr'); await klik(a, '#mz-mode [data-v="' + tryb + '"]'); await klik(a, '#mz-create'); await a.waitForSelector('#mz-invite:not([hidden])');
    await otworz(m, 'Marek'); await m.fill('#mz-in', (await tekst(a, '#mz-code')).trim()); await klik(m, '#mz-join');
    for (const p of [a, m]) await p.waitForSelector('#scr-stage:not([hidden])', { timeout: 15000 });
    await a.waitForTimeout(500);
  };
  const tura = async (p, q, l) => { for (const x of l) await lotka(p, x[0], x[1]); await klik(p, '#btn-next'); await czekaj(q, () => window.OkoTarczy.S.status === 'manual'); };
  const tabela = (p) => p.evaluate(() => { return [...document.querySelectorAll('#scr-stage table.cr tr')].map(r => [...r.children].map(c => { const v = c.querySelector('[aria-label]'); return v ? v.getAttribute('aria-label') : c.textContent.trim(); }).join(' ')).join(' / '); });
  await mecz('cricket');
  t('Cricket: ten sam tryb na obu', await m.evaluate(() => window.OkoTarczy.S.game.mode) === 'cricket' && await a.evaluate(() => window.OkoTarczy.S.game.mode) === 'cricket');
  await tura(a, m, [[20, 3], [20, 1], [19, 2]]); await tura(m, a, [[19, 3], [18, 3], [19, 1]]); await tura(a, m, [[25, 2], [25, 1], [20, 1]]);
  const [ta, tm] = [await tabela(a), await tabela(m)];
  t('Cricket: ta sama gra i tabela', (await gra(a)) === (await gra(m)) && ta === tm && /40/.test(ta) && /19/.test(ta), [ta, tm]);
  await m.screenshot({ path: out + 'm8-cricket.png' });

  // wiadomości, których prawdziwa aplikacja nie wysyła: z obcym kodem w nazwie, ze złym trybem, z niemożliwymi punktami
  await m.evaluate(() => {
    const O = window.OkoTarczy, dev = JSON.parse(localStorage.getItem('okotarczy-z:mzdev')), g = JSON.parse(O.MZ.last), send = (s, x) => O.MZ.line.send({ d: dev, to: O.MZ.cfg.peer.dev, t: 'g', s, g: Object.assign(JSON.parse(JSON.stringify(g)), x) });
    send(O.MZ.seq + 5, { mode: 'shanghai' }); send(O.MZ.seq + 6, { players: [{ name: 'x' }] }); send(O.MZ.seq + 7, { cur: null }); send('9', {});
    send(O.MZ.seq + 8, { players: [{ name: '<img src=x onerror="window.zlo=1">' }, { name: 'Marek' }], start: 501, winner: 1, turns: g.turns.map(x => Object.assign({}, x, { before: '<b class="zlo">', after: 1, total: 999 })) });
  });
  await a.waitForTimeout(1500);
  const zl = await a.evaluate(() => { const g = window.OkoTarczy.S.game; return { mode: g.mode, w: g.winner, zlo: !!window.zlo || !!document.querySelector('.zlo, #scr-stage img[src="x"]'), tot: g.turns.map(t => t.total), n: g.players[0].name }; });
  t('złe wiadomości: gra policzona u siebie, bez cudzego kodu na stronie', zl.mode === 'cricket' && zl.w == null && !zl.zlo && !zl.tot.includes(999) && zl.n.length <= 24, zl);

  // zaproszenie na inny mecz w trakcie tego
  await m.evaluate(() => { location.hash = '#mecz=ABCDEF'; }); await m.waitForSelector('#sh-mz:not([hidden])');
  t('zaproszenie w trakcie innego meczu', /Masz otwarty inny mecz/.test(await tekst(m, '#toast')) && (await m.inputValue('#mz-in')) === 'ABCDEF' && await m.evaluate(() => !!window.OkoTarczy.MZ.cfg.peer), await tekst(m, '#toast'));
  await m.goto(B + '/?x=1#mecz=ABCDEF'); await m.waitForSelector('#sh-mz:not([hidden])');
  await czekaj(m, () => window.OkoTarczy.MZ.alive, null, 20000); t('po otwarciu linku stary mecz dalej połączony', true);
  await klik(m, '#mz-end'); await czekaj(a, () => !window.OkoTarczy.S.game.mz, null, 12000);

  await mecz('301');
  const s180 = [[20, 3], [20, 3], [20, 3]];
  await tura(a, m, s180); await tura(m, a, s180);
  await m.evaluate(() => { mowa = []; });
  await lotka(a, 20, 3); await lotka(a, 20, 3); await czekaj(m, () => window.OkoTarczy.S.game.cur.darts.length === 2);
  t('przerzut widać u rywala', (await tekst(m, '#cur-rem')) === (await tekst(a, '#cur-rem')) && /121/.test(await tekst(m, '#cur-rem')) && /Przerzut|przerzut/i.test(await tekst(m, '#scr-stage')), [await tekst(m, '#cur-rem'), await tekst(a, '#cur-rem')]);
  await m.screenshot({ path: out + 'm9-przerzut.png' });
  await klik(a, '#btn-next'); await czekaj(m, () => window.OkoTarczy.S.status === 'manual');
  t('po przerzucie kolej rywala, wynik bez zmian', (await gra(a)) === (await gra(m)) && /121/.test(await tekst(m, '#others')) && /przerzut/i.test(await m.evaluate(() => mowa.join(' | '))), [await tekst(m, '#others'), await m.evaluate(() => mowa)]);
  t('ekran nie gaśnie przy liczeniu ręcznym', await m.evaluate(() => window.czuwa > 0) && await a.evaluate(() => window.czuwa > 0));
  await menu(a); await klik(a, '#home-online'); await a.waitForSelector('#sh-mz:not([hidden])'); await klik(a, '#mz-end'); await czekaj(m, () => !window.OkoTarczy.S.game.mz, null, 12000);

  };
  const czesc3 = async () => {   // Zosia gra kamerą: w turze rywala jej wykrywanie stoi, w swojej działa
  if (film) {
    const a = await zaloguj('adam'); await a.waitForSelector('#scr-home:not([hidden])', { timeout: 15000 });
    await klik(a, '#home-online'); await a.waitForSelector('#mz-start:not([hidden])'); await a.fill('#mz-name', 'Piotr'); await a.locator('#mz-manual').check({ force: true }); await klik(a, '#mz-mode [data-v="501"]'); await klik(a, '#mz-create'); await a.waitForSelector('#mz-invite:not([hidden])');
    const code2 = (await tekst(a, '#mz-code')).trim();
    const k = await zaloguj('zosia', '#mecz=' + code2); await k.waitForSelector('#sh-mz:not([hidden])', { timeout: 15000 });
    await k.fill('#mz-name', 'Zosia'); await klik(k, '#mz-join');
    await k.waitForSelector('#scr-stage:not([hidden])', { timeout: 20000 }); await k.waitForTimeout(1500);
    await k.evaluate(() => window.OkoTarczy.finishCalibration()); await k.waitForTimeout(500);
    t('Zosia w grze z kamerą', await k.evaluate(() => window.OkoTarczy.S.mode === 'game' && !window.OkoTarczy.S.manual && !!window.OkoTarczy.S.det), await stan(k));
    await k.evaluate(() => { const P = Object.getPrototypeOf(window.OkoTarczy.S.det), f = P.step; window.kroki = 0; window.resety = 0; P.step = function () { window.kroki++; return f.apply(this, arguments); }; const r = P.reset; P.reset = function () { window.resety++; return r.apply(this, arguments); }; });
    await k.waitForTimeout(3000);
    let sk = await stan(k), n = await k.evaluate(() => [kroki, resety]);
    t('w turze Piotra kamera Zosi czeka', sk.p === 0 && sk.st === 'opp' && n[0] === 0, [sk, n]);
    await lotka(a, 20); await lotka(a, 20); await lotka(a, 20); await klik(a, '#btn-next');
    await czekaj(k, () => window.OkoTarczy.S.game.cur.p === 1); await k.waitForTimeout(3000);
    sk = await stan(k); n = await k.evaluate(() => [kroki, resety]);
    t('w turze Zosi kamera wykrywa, pusta tarcza nauczona od nowa', sk.st !== 'opp' && n[0] > 3 && n[1] >= 1, [sk, n]);
    await klik(k, '#btn-next'); await czekaj(a, () => window.OkoTarczy.S.game.cur.p === 0); await k.waitForTimeout(800);
    n = await k.evaluate(() => kroki); await k.waitForTimeout(2500);
    t('Dalej Zosi: tura Piotra, kamera znowu czeka', (await k.evaluate(() => kroki)) === n && (await stan(k)).st === 'opp', [n, await stan(k)]);
    await k.screenshot({ path: out + 'm7-kamera-czeka.png' });
  } else console.log('(bez ffmpeg: część z kamerą pominięta)');
  };
  const czesc4 = async () => {   // ranking wszystkich graczy ze zwykłych gier: jan (najnowsza wersja, gra też z Kubą), ewa (wersja dla znajomych)
  const X = (id, dni, gracze, w) => ({ id, t: Date.now() - dni * 86400e3, mode: 'x01', label: '501', start: 501, opts: {}, winner: w || 0, cam: false, players: gracze.map(([name, pts, darts, n180, co]) => ({ name, pts, darts, n180, co, turns: Math.ceil(darts / 3), avg: pts / darts * 3 })) });
  const CR = { id: 'c1', t: Date.now(), mode: 'cricket', label: 'Cricket', start: 501, opts: {}, winner: 0, cam: false, players: [{ name: 'Jan', darts: 30, marks: 25, mpr: 2.5 }, { name: 'Kuba', darts: 30, marks: 10, mpr: 1 }] };
  const janGry = [X('s1', 60, [['Jan', 501, 15, 1, 121]]), X('s2', 50, [['jan ', 501, 21, 0, 40]]), X('d1', 2, [['Kuba', 501, 30, 0, 20], ['Jan', 400, 30, 0]]), X('d2', 1, [['Kuba', 501, 24, 0, 32], ['Jan', 300, 24, 0]]), CR];
  const ewaGry = [X('e1', 1, [['Gracz 1', 501, 30, 0, 20]]), X('e2', 1, [['Gracz 1', 1e9, 30, 5000, 9999]])];   // druga gra: zmyślone liczby
  const zapisz = (k, g) => [([k, g]) => localStorage.setItem(k, JSON.stringify(g)), [k, g]];
  const [j, e] = await Promise.all([zaloguj('jan', '', zapisz('okotarczy:history', janGry)), zaloguj('ewa', '', zapisz('okotarczy-z:history', ewaGry))]);
  for (const p of [j, e]) await p.waitForSelector('#scr-home:not([hidden])', { timeout: 15000 });
  t('wersja dla znajomych ma ranking i mecz', /\/znajomi$/.test(new URL(e.url()).pathname) && await e.locator('#home-rank').isVisible() && await e.locator('#home-online').isVisible() && /dla znajomych/.test(await tekst(e, '#home-ver')), e.url());
  const otworz = async (p) => { await klik(p, '#home-rank'); await p.waitForSelector('#rank-body table', { timeout: 12000 }); };
  const wiersz = (p, n) => p.evaluate(n => { const r = [...document.querySelectorAll('#rank-body tbody tr')].find(x => x.children[1].firstChild.textContent === n); return r && { ja: r.classList.contains('me'), c: [...r.children].map(c => c.textContent) }; }, n);
  await otworz(e); await otworz(j);
  let w = await wiersz(j, 'Jan');   // (501 + 501 + 400 + 300) / (15 + 21 + 30 + 24) * 3 = 56,7
  t('Jan: tylko jego gry, z miejscem', w.ja && /^\d+$/.test(w.c[0]) && w.c.slice(2).join() === '56,7,4,1,2,50' && /zamknięcie 121/.test(w.c[1]), w);
  w = await wiersz(j, 'Ewa'); t('Ewa: za mało legów na miejsce, zmyślone liczby przycięte', w && !w.ja && w.c[0] === '–' && w.c[2] === '115,1' && w.c[3] === '2' && w.c[4] === '10', w);
  t('konto bez gier też jest na liście', (await wiersz(j, 'Zosia') || { c: [] }).c[2] === '–', await wiersz(j, 'Zosia'));
  const miejsca = await j.evaluate(() => [...document.querySelectorAll('#rank-body tbody tr')].map(r => r.children[0].textContent)); t('najpierw gracze z miejscem', miejsca.findIndex(x => x === '–') === miejsca.filter(x => x !== '–').length, miejsca);
  await j.waitForTimeout(400); await j.screenshot({ path: out + 'r1-ranking.png' });
  await klik(j, '#rank-span [data-v="d30"]'); w = await wiersz(j, 'Jan'); t('30 dni', w.c[2] === '38,9' && w.c[3] === '2' && w.c[0] === '–', w);
  t('wybór imienia widzi tylko Jan', /Kuba/.test(await tekst(j, '#rank-me')) && !/Kuba/.test(JSON.stringify((await api(e, 'ranking')).d)) && !(await e.locator('#rank-me').count()));
  await j.selectOption('#rank-me', 'Kuba'); await j.waitForFunction(() => [...document.querySelectorAll('#rank-body tr.me b')].some(b => b.textContent === '55,7'), null, { timeout: 8000 });
  await klik(j, '#rank-span [data-v="all"]'); w = await wiersz(j, 'Jan'); t('po wyborze Kuby liczą się jego gry', w.c.slice(2).join() === '55,7,2,0,1,00', w);
  await j.selectOption('#rank-me', 'Jan'); await j.waitForFunction(() => [...document.querySelectorAll('#rank-body tr.me b')].some(b => b.textContent === '56,7'), null, { timeout: 8000 }); t('i z powrotem', true);
  await klik(j, '#rank-kind [data-v="net"]'); t('druga zakładka: mecze online', /meczów online/.test(await tekst(j, '#rank-body')));
  // skończona gra od razu w rankingu; po „Usuń historię” znika
  await j.evaluate(() => { document.querySelectorAll('.backdrop').forEach(x => { x.hidden = true; }); });
  await e.evaluate(() => { document.querySelectorAll('.backdrop').forEach(x => { x.hidden = true; }); const h = JSON.parse(localStorage.getItem('okotarczy-z:history')); h.pop(); h.push(Object.assign({}, h[0], { id: 'e3', t: Date.now() }), Object.assign({}, h[0], { id: 'e4', t: Date.now() })); localStorage.setItem('okotarczy-z:history', JSON.stringify(h)); });
  await otworz(e); w = await wiersz(e, 'Ewa'); t('nowe gry są w rankingu od razu po otwarciu', w.ja && w.c[3] === '4', w);
  for (const [n, sz] of [['320', 320], ['412', 412]]) { await e.setViewportSize({ width: sz, height: 760 }); await e.waitForTimeout(200); t('ranking mieści się na ' + n, await e.evaluate(() => { const s = document.querySelector('#sh-rank .sheet'), T = s.querySelector('table'); return T.getBoundingClientRect().right <= s.getBoundingClientRect().right && s.scrollWidth <= s.clientWidth; })); await e.screenshot({ path: out + 'r2-ranking-' + n + '.png' }); }
  await e.evaluate(() => { document.querySelectorAll('.backdrop').forEach(x => { x.hidden = true; }); }); await e.waitForTimeout(300); await e.locator('#home-rank').scrollIntoViewIfNeeded(); await e.screenshot({ path: out + 'r3-menu.png' });
  };
  const pada = (await Promise.allSettled([czesc1, czesc2, czesc3, czesc4].map((f, i) => !process.env.CZESC || process.env.CZESC.includes(i + 1) ? f() : null))).map((r, i) => r.reason && 'część ' + (i + 1) + ': ' + r.reason.message.slice(0, 800)).filter(Boolean);
  t('wszystkie części do końca', !pada.length, pada);
  t('bez błędów na stronach', strony.every(p => !p.bledy.length), strony.map(p => p.bledy));
  console.log(zle ? 'BŁĘDY: ' + zle : 'wszystko dobrze'); await br.close();
})().catch(e => { console.log('PADŁO', e.message.slice(0, 800)); process.exit(1); });
