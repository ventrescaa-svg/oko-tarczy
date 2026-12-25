// Czy angielski jest kompletny: każdy polski napis z ekranu ma wiersz w słowniku EN w oko-tarczy.html.
//
//   node narzedzia/test_jezyka.js [plik.html]
//
// Sprawdza: 1) teksty w znacznikach strony, 2) klucze TR('…') w kodzie, 3) polskie napisy w kodzie bez TR
// (poza dziennikiem, mową po polsku i nagraniami lektora), 4) nieużywane wiersze słownika. Kod wyjścia 1 = czegoś brakuje.
'use strict';
const fs = require('fs'), path = require('path'), acorn = require('acorn');
const html = fs.readFileSync(process.argv[2] || path.join(__dirname, '..', 'oko-tarczy.html'), 'utf8');
const scripts = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g));
const src = scripts[1][1], line0 = html.slice(0, scripts[1].index).split('\n').length - 1;
const a = src.indexOf('const EN = {'), EN = eval('(' + src.slice(a + 11, src.indexOf('\n};', a) + 2) + ')');
const PL = /[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/, bad = [], used = new Set();
const norm = (t) => t.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

// 1. markup; the same in both languages:
const SAME = new Set(['Oko', 'Tarczy', 'https://', 'Cricket', 'Menu', 'Zoom', "Bob's 27", 'Shanghai', 'Start', 'ABC234', '14 mm', 'sk_…', 'github_pat_…', 'Polski', 'English', 'PL', 'EN', 'Bull']);
const body = html.slice(html.indexOf('<body>') + 6, scripts[0].index).replace(/<!--[\s\S]*?-->/g, '');
const nodes = body.split(/<[^>]*>/).concat(Array.from(body.matchAll(/\b(?:aria-label|title|placeholder)="([^"]*)"/g), m => m[1])).map(norm);
for (const t of new Set(nodes)) if (/[A-Za-zÀ-ž]{2}/.test(t)) { if (EN[t] !== undefined) used.add(t); else if (!SAME.has(t) && !/^[A-Z]?\d+$|^\d+ mm$/.test(t)) bad.push('znaczniki: ' + t); }

// 2–4. code
const ast = acorn.parse(src, { ecmaVersion: 2023, locations: true });
const SKIP = new Set(['EN', 'NUM_PL', 'MODE_PL', 'FUN', 'elTypical', 'labelPl', 'elCut', 'logHead', 'perfFlush', 'plRecord', 'plShow']);   // Polish on purpose
const LOG = /^(logNote|perfAdd|gridShot|glFail|restoreCam)$/;
// the owner's recording panel and the server's recordings exist only in Polish:
const PLAIN = /(^|[^\w\/-])(nie|brak|wersja|wczytano|z|w|na|do|jest|gry|gra|rzut|lotka|telefon|kamera|tura|runda|Gracz|Kod|Leg w)([^\w\/-]|$)/;   // Polish words without Polish letters
const PLONLY = /^(Klucz działa|Klucz usunięty z serwera|Gracze widzą ten głos|Głos widzisz tylko Ty|Nie wyszło \(|serwer nie nagrał|miesięczny limit konta|nieznane słowa|Gracz (\$1|1)$|brak IndexedDB|hi px)/;   // and stored names, the log, a note in the export
(function walk(n, p) {
  if (!n || typeof n.type !== 'string') return;
  const name = n.id && n.id.name;
  if (name && SKIP.has(name)) { if (name !== 'EN') (function use(x) { if (!x || typeof x !== 'object') return; if (x.type === 'Literal') used.add(x.value); for (const k in x) if (k !== 'loc') [].concat(x[k]).forEach(use); })(n); return; }
  if (n.type === 'CallExpression') {
    const f = src.slice(n.callee.start, n.callee.end);
    if (LOG.test(f)) return;
    if (f === 'TR') {
      const lits = []; (function find(x) { if (!x || typeof x.type !== 'string') return; if (x.type === 'Literal') lits.push(x); if (x.type === 'ConditionalExpression') { find(x.consequent); find(x.alternate); } })(n.arguments[0]);
      lits.forEach(l => { used.add(l.value); if (EN[l.value] === undefined) bad.push((l.loc.start.line + line0) + ': TR bez tłumaczenia: ' + l.value); });
      return;
    }
    if (f === 'plural') n.arguments.slice(1).forEach(l => { if (l.type === 'Literal') { used.add(l.value); if (EN[l.value] === undefined) bad.push((l.loc.start.line + line0) + ': plural bez tłumaczenia: ' + l.value); } });
    if (f === 'plural') return;
  }
  const v = n.type === 'Literal' ? n.value : n.type === 'TemplateElement' ? n.value.cooked : null;
  if (typeof v === 'string' && (PL.test(v) || (PLAIN.test(v) && !/^\S*$/.test(v.trim()))) && !PLONLY.test(v)) bad.push((n.loc.start.line + line0) + ': polski napis bez TR: ' + v.slice(0, 90));
  for (const k in n) if (k !== 'loc') [].concat(n[k]).forEach(x => x && walk(x, n));
})(ast, null);
const FROM = /serwer|Serwer|Moje konto|potrójne|bez bulla|z przeskokiem|Zaloguj się|Brak dostępu|właściciel|Nie ma takiego głosu|płatnym planie|klucz API|Wybierz głos|Na koncie nie ma/;   // answers of the server, the guard's link, parts of labels
const idle = Object.keys(EN).filter(k => !used.has(k) && !FROM.test(k));
console.log('Słownik: ' + Object.keys(EN).length + ' wierszy.');
if (idle.length) console.log('Nieużywane wiersze: ' + JSON.stringify(idle));
if (bad.length) { console.log('Do poprawienia (' + bad.length + '):\n  ' + bad.join('\n  ')); process.exit(1); }
console.log('Wszystko przetłumaczone.');
