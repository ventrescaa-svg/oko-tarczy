// Strona do wystawienia (Cloudflare Pages): tylko pliki aplikacji, kod ściśnięty i nieczytelny, działający tylko pod swoim adresem.
//
//   npm ci && npm run build          (to samo robi Cloudflare przy każdym pushu na main)
//
// Wynik w dist/: index.html i oko-tarczy.html (wersja Piotra), znajomi.html, model/*.onnx, grafika (oko, ikony), *.webmanifest, _headers, robots.txt.
// Do tego strona logowania i konta (strona/), a w aplikacji strażnik zgody (strona/straz.js) i puste miejsca na ukryty znak konta,
// które wypełnia functions/_middleware.js. Bez zalogowania Cloudflare wydaje tylko logowanie.
// Nie trafiają tam notatki (CLAUDE.md), narzędzia, druk 3D ani historia repozytorium.
//
// Adres: Cloudflare podaje w czasie budowania CF_PAGES_URL (https://<hash>.<projekt>.pages.dev), z niego bierzemy <projekt>.pages.dev.
// Własne adresy można dopisać w OKO_HOSTS (oddzielone przecinkami, np. „oko-tarczy.pl,127.0.0.1”). Bez obu: bez blokady adresu.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { minify } from 'terser';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');

const hosts = [];
if (process.env.CF_PAGES_URL) hosts.push(new URL(process.env.CF_PAGES_URL).hostname.split('.').slice(-3).join('.'));
for (const h of (process.env.OKO_HOSTS || '').split(',')) if (h.trim()) hosts.push(h.trim());
const home = hosts.length ? 'https://' + hosts[0] + '/' : '';
const esc = (h) => h.replace(/[.]/g, '\\.');
const hostRe = hosts.length ? '/(^|\\.)(' + hosts.map(esc).join('|') + ')$/' : '';
// Lock: stops the app (before anything starts) when the page is served from any other address.
const lock = hostRe ? `if (!${hostRe}.test(location.hostname)) { document.body.innerHTML = '<p style="font:17px/1.5 sans-serif;padding:28px;color:#eee">Oko Tarczy działa tylko pod adresem <a style="color:#f2b441" href="${home}">${home}</a>.</p>'; return; }\n` : '';
// The guard asks the server during play whether the account still works; it carries the hidden mark of the account.
const part = (f) => readFileSync(join(root, 'strona', f), 'utf8');
const key = part('klucz.js'), lang = part('jezyk.js'), fill = (s, what, by) => { if (!s.includes(what)) throw new Error('brak ' + what); return s.replace(what, () => by); };
const guard = fill(fill(part('straz.js'), '/*KLUCZ*/', key), '/*JEZYK*/', lang);
const ZNAK_TYL = '000000000kanzoko';   // the same mark backwards, see functions/_middleware.js
const banner = 'Oko Tarczy (c) 2026. Wszelkie prawa zastrzeżone. Kopiowanie i rozpowszechnianie bez zgody autora zabronione.';

async function build(src, outs) {
  let html = readFileSync(join(root, src), 'utf8');
  const parts = html.split(/(<script>[\s\S]*?<\/script>)/);
  const scripts = parts.filter(p => p.startsWith('<script>'));
  if (scripts.length !== 2) throw new Error(src + ': oczekiwane 2 skrypty, jest ' + scripts.length);
  let k = 0;
  for (let i = 0; i < parts.length; i++) {
    if (!parts[i].startsWith('<script>')) {
      // markup: no HTML comments, no CSS comments
      parts[i] = parts[i].replace(/<!--[\s\S]*?-->/g, '').replace(/(<style>)([\s\S]*?)(<\/style>)/g, (m, a, css, b) => a + css.replace(/\/\*[\s\S]*?\*\//g, '') + b);
      continue;
    }
    let code = parts[i].slice('<script>'.length, -'</script>'.length);
    if (k === 1) {
      const at = code.indexOf("'use strict';");
      if (at < 0) throw new Error(src + ': brak use strict w drugim skrypcie');
      code = code.slice(0, at + 13) + '\n' + lock + guard + '\n' + code.slice(at + 13);
    }
    const r = await minify(code, { ecma: 2020, compress: { passes: 2 }, mangle: true, format: { comments: false, preamble: k === 0 ? '/* ' + banner + ' [' + ZNAK_TYL + '] */' : '' } });
    parts[i] = '<script>' + r.code + '</script>';
    k++;
  }
  html = parts.join('').replace(/\n\s*\n+/g, '\n');
  if (!html.includes('okoznak000000000') || !html.includes(ZNAK_TYL)) throw new Error(src + ': brak miejsca na znak konta');
  for (const o of outs) writeFileSync(join(dist, o), html);
  return html.length;
}
// Login and account pages: style and key code pasted in, script minified.
async function page(name) {
  const html = fill(fill(fill(part(name), '/*STYL*/', part('styl.css')), '/*KLUCZ*/', key), '/*JEZYK*/', lang);
  const m = /<script>([\s\S]*?)<\/script>/.exec(html), r = await minify(m[1], { ecma: 2020, format: { comments: false } });
  writeFileSync(join(dist, name), html.slice(0, m.index) + '<script>' + r.code + '</script>' + html.slice(m.index + m[0].length));
}

rmSync(dist, { recursive: true, force: true });
mkdirSync(join(dist, 'model'), { recursive: true });
mkdirSync(join(dist, 'grafika'), { recursive: true });
const a = await build('oko-tarczy.html', ['index.html', 'oko-tarczy.html']);
const b = await build('znajomi.html', ['znajomi.html']);
await page('logowanie.html');
await page('konto.html');
// The installed app compares its own version with these and refreshes itself.
for (const [txt, html] of [['wersja.txt', 'oko-tarczy.html'], ['wersja-znajomi.txt', 'znajomi.html']]) writeFileSync(join(dist, txt), /const APP_VERSION = '([^']+)'/.exec(readFileSync(join(root, html), 'utf8'))[1] + '\n');
for (const f of ['model/grot.onnx', 'model/znajomi.onnx', 'grafika/oko.jpg', 'grafika/ikona-192.png', 'grafika/ikona-512.png', 'manifest.webmanifest', 'znajomi.webmanifest']) copyFileSync(join(root, f), join(dist, f));
writeFileSync(join(dist, '_headers'), '/*\n  X-Robots-Tag: noindex, nofollow\n/model/*\n  Cache-Control: public, max-age=86400\n');
writeFileSync(join(dist, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
console.log('dist: oko-tarczy ' + Math.round(a / 1024) + ' kB, znajomi ' + Math.round(b / 1024) + ' kB, blokada adresu: ' + (hosts.join(', ') || 'brak'));
