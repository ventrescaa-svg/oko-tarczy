const { chromium, devices } = require('playwright'), fs = require('fs');
const B = 'http://localhost:8788', out = (process.argv[2] || '/tmp/zrzuty') + '/'; fs.mkdirSync(out, { recursive: true });
const kod = 'TEST-TEST';
let zle = 0; const t = (n, ok, x) => { if (!ok) zle++; console.log((ok ? 'ok   ' : 'ZLE  ') + n + (ok ? '' : ' ' + JSON.stringify(x))); };
(async () => {
  const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const nowy = async (n) => { const c = await br.newContext({ ...devices['Pixel 7'], locale: 'pl-PL', permissions: ['camera'] }); const p = await c.newPage(); p.bledy = []; p.on('pageerror', e => p.bledy.push(e.message)); await p.route(/fonts\.|jsdelivr/, r => r.abort()); return p; };
  const a = await nowy();
  await a.goto(B + '/#start'); await a.waitForSelector('#f:not([hidden])'); await a.screenshot({ path: out + '1-start.png' });
  await a.fill('#kod', kod); await a.fill('#login', 'Piotr'); await a.fill('#haslo', 'tajne1234'); await a.click('#wejdz');
  await a.waitForURL('**/konto'); await a.waitForSelector('#wlasciciel:not([hidden])'); t('panel po założeniu', true);
  await a.fill('#d-login', 'marek'); await a.click('#f-dodaj .glowny'); await a.waitForSelector('#nowe-dane:not([hidden])');
  const dane = await a.textContent('#nd-tekst'); const haslo = /Hasło: (\S+)/.exec(dane)[1]; await a.screenshot({ path: out + '2-panel.png', fullPage: true });
  const m = await nowy(); await m.goto(B + '/'); await m.waitForSelector('#f:not([hidden])'); await m.screenshot({ path: out + '3-logowanie.png' });
  await m.fill('#login', 'marek'); await m.fill('#haslo', 'zle'); await m.click('#wejdz'); await m.waitForSelector('#blad:not([hidden])'); t('zły login: napis', (await m.textContent('#blad')) === 'Zły login albo hasło.');
  await m.fill('#haslo', haslo); await m.click('#wejdz'); await m.waitForURL('**/znajomi'); await m.waitForSelector('#scr-home:not([hidden])'); t('znajomy w aplikacji', (await m.textContent('#home-ver')).includes('znajomych'));
  // wygasła sesja: samo wraca, bez hasła
  await m.context().clearCookies(); await m.goto(B + '/znajomi'); await m.waitForSelector('#scr-home:not([hidden])', { timeout: 15000 }); t('powrót samym kluczem', true);
  // właściciel: aplikacja, tablica na drugim urządzeniu
  await a.click('#wroc'); await a.waitForSelector('#scr-home:not([hidden])'); await a.screenshot({ path: out + '4-menu.png', fullPage: true });
  t('przycisk Moje konto', await a.locator('.home-foot a[href="/konto"]').count() === 1);
  await a.evaluate(() => { document.querySelector('#home-tb').click(); }); await a.locator('#tb-share').check({ force: true });
  const code = await a.textContent('#tb-code');
  const v = await nowy(); await v.goto(B + '/#tablica=' + code); await v.waitForSelector('#f:not([hidden])'); await v.fill('#login', 'piotr'); await v.fill('#haslo', 'tajne1234'); await v.click('#wejdz');
  await v.waitForSelector('#tb-conn[data-s="ok"]', { timeout: 20000 }); t('tablica połączona po zalogowaniu, kod przetrwał', true);
  await a.waitForFunction(() => /Połączone tablice: 1/.test(document.querySelector('#tb-info').textContent), null, { timeout: 8000 }); await a.screenshot({ path: out + '5-drugi.png' });
  await a.evaluate(() => { document.querySelector('#tb-close').click(); document.querySelector('#home-manual').click(); }); await a.waitForTimeout(800);
  await v.waitForSelector('#tb-main:not([hidden])', { timeout: 8000 }); await v.waitForTimeout(500);
  const przed = await v.textContent('#tb-players'); 
  await v.click('#tb-key'); await v.waitForTimeout(500); await v.screenshot({ path: out + '6-tablica.png' });
  t('tablica pokazuje grę', /501/.test(przed), przed);
  // blokada w trakcie używania
  await a.goto(B + '/konto'); await a.waitForSelector('.osoba'); await a.click('.osoba summary'); await a.waitForTimeout(200); await a.screenshot({ path: out + '7-konto-osoby.png', fullPage: true });
  await a.click('text=Zablokuj'); await a.click('text=Zablokować?'); await a.waitForSelector('.osoba.wyl'); t('zablokowane w panelu', true);
  await m.reload(); await m.waitForSelector('#blad:not([hidden])'); t('zablokowany po odświeżeniu', /zablokowane/.test(await m.textContent('#blad')));
  await a.click('text=Odblokuj'); await a.waitForSelector('.osoba:not(.wyl)'); await m.reload(); await m.waitForSelector('#scr-home:not([hidden])');
  await a.click('text=Zablokuj'); await a.click('text=Zablokować?'); await a.waitForSelector('.osoba.wyl');
  await m.evaluate(() => { const o = Date.now; Date.now = () => o() + 16 * 60e3; document.dispatchEvent(new Event('visibilitychange')); }); await m.waitForSelector('text=Dostęp wyłączony', { timeout: 8000 }); t('blokada w trakcie gry', true); await m.screenshot({ path: out + '8-blokada.png' });
  // brak sieci nie przerywa
  await a.click('#wroc'); await a.waitForSelector('#scr-home:not([hidden])'); await a.context().setOffline(true); await a.evaluate(() => { const o = Date.now; Date.now = () => o() + 16 * 60e3; document.dispatchEvent(new Event('visibilitychange')); }); await a.waitForTimeout(1500); t('bez sieci gra zostaje', await a.locator('#scr-home:not([hidden])').count() === 1); await a.context().setOffline(false);
  t('bez błędów na stronach', [a, m, v].every(p => !p.bledy.length), [a.bledy, m.bledy, v.bledy]);
  console.log(zle ? 'BŁĘDY: ' + zle : 'wszystko dobrze'); await br.close();
})().catch(e => { console.log('PADŁO', e.message.slice(0, 600)); process.exit(1); });
