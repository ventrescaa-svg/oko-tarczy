// Strażnik strony (Cloudflare Pages Functions): bez zalogowania wydaje tylko stronę logowania.
// Kod aplikacji i modele AI dostaje dopiero ważna sesja; konta i sesje trzyma Worker „oko-serwer” (serwer/serwer.js).
// Wszystko, czego nie ma na liście JAWNE, jest domyślnie zamknięte.
const JAWNE = new Set(['/robots.txt', '/wersja.txt', '/wersja-znajomi.txt', '/logowanie', '/manifest.webmanifest', '/znajomi.webmanifest', '/grafika/oko.jpg', '/grafika/ikona-192.png', '/grafika/ikona-512.png']);
const DLA_ZNAJOMYCH = new Set(['/znajomi', '/znajomi.html', '/konto', '/konto.html', '/model/znajomi.onnx']);
const CIASTKO = '__Host-oko';
// Miejsca na znak konta, wstawione przy budowaniu (narzedzia/zbuduj.mjs): wprost i od tyłu.
const ZNAK = 'okoznak000000000', ZNAK_TYL = '000000000kanzoko';

const naglowki = { 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin' };
const json = (kod, dane, wiecej) => new Response(JSON.stringify(dane), { status: kod, headers: { ...naglowki, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...wiecej } });
const ciastko = (r) => { const m = new RegExp('(?:^|;\\s*)' + CIASTKO + '=([0-9a-f]{64})(?:;|$)').exec(r.headers.get('Cookie') || ''); return m ? m[1] : ''; };

export async function onRequest({ request, env }) {
  const url = new URL(request.url), p = url.pathname;
  try {
    if (p.startsWith('/api/')) return await api(request, env, url);
    if (JAWNE.has(p)) return zNaglowkami(await env.ASSETS.fetch(request), 'public, max-age=300');
    const wejscie = request.method === 'GET' && (request.headers.get('Sec-Fetch-Mode') === 'navigate' || (request.headers.get('Accept') || '').includes('text/html'));
    const s = await konta(env).sprawdz(ciastko(request));
    if (!s) return wejscie ? logowanie(env, url) : json(401, { blad: 'sesja', tekst: 'Zaloguj się.' });
    if (s.wersja !== 'glowna' && s.rola !== 'admin' && !DLA_ZNAJOMYCH.has(p)) {
      return wejscie ? new Response(null, { status: 302, headers: { ...naglowki, Location: '/znajomi', 'Cache-Control': 'no-store' } }) : json(403, { blad: 'wersja', tekst: 'Brak dostępu.' });
    }
    const h = new Headers(request.headers);
    h.delete('If-None-Match'); h.delete('If-Modified-Since');
    const a = await env.ASSETS.fetch(new Request(request, { headers: h }));
    if (!(a.headers.get('Content-Type') || '').includes('text/html')) return zNaglowkami(a, p.startsWith('/model/') ? 'private, max-age=86400' : 'private, no-cache');
    const strona = (await a.text()).replaceAll(ZNAK, s.znak).replaceAll(ZNAK_TYL, [...s.znak].reverse().join(''));
    const w = zNaglowkami(new Response(strona, a), 'private, no-store');
    w.headers.delete('ETag'); w.headers.delete('Content-Length');
    return w;
  } catch (e) {
    console.error('straznik', e && e.message || e);
    return p.startsWith('/api/') ? json(503, { blad: 'serwer', tekst: 'Serwer kont chwilowo nie odpowiada. Spróbuj za chwilę.' })
      : new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="font:17px/1.5 sans-serif;background:#060907;color:#f4eedc;padding:28px"><p>Serwer kont chwilowo nie odpowiada. Odśwież stronę za minutę.</p><p>The account server is not responding right now. Refresh the page in a minute.</p>', { status: 503, headers: { ...naglowki, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
}
const konta = (env) => env.KONTA.get(env.KONTA.idFromName('konta'));

function zNaglowkami(r, pamiec) {
  const w = new Response(r.body, r);
  for (const k in naglowki) w.headers.set(k, naglowki[k]);
  w.headers.delete('Access-Control-Allow-Origin');
  if (r.status === 200) w.headers.set('Cache-Control', pamiec);
  return w;
}
// Strona logowania pod tym samym adresem, więc kod tablicy po „#” zostaje i działa po zalogowaniu.
async function logowanie(env, url) {
  const a = await env.ASSETS.fetch(new URL('/logowanie', url));
  const w = zNaglowkami(new Response(a.body, { status: 401, headers: a.headers }), '');
  w.headers.set('Cache-Control', 'no-store');
  return w;
}

async function api(request, env, url) {
  const nazwa = url.pathname.slice(5), obcy = (o) => o !== null && o !== url.origin;
  if (nazwa.startsWith('przekaz/')) {
    if ((request.headers.get('Upgrade') || '').toLowerCase() !== 'websocket') return json(426, { blad: 'websocket' });
    const temat = nazwa.slice(8);
    if (!/^[0-9a-f]{32}$/.test(temat) || obcy(request.headers.get('Origin'))) return json(400, { blad: 'temat' });
    if (!await konta(env).sprawdz(ciastko(request))) return json(401, { blad: 'sesja' });
    return env.PRZEKAZ.get(env.PRZEKAZ.idFromName(temat)).fetch(request);
  }
  // Dane gracza i nagrania lektora: treść idzie prosto do serwera, tu tylko sprawdzenie, czyja to sesja.
  if (nazwa === 'dane' || nazwa === 'nagrania' || nazwa.startsWith('nagrania/')) {
    const zapis = request.method === 'POST';
    if (!zapis && (request.method !== 'GET' || nazwa === 'dane')) return json(405, { blad: 'metoda' });
    if (zapis && request.headers.get('Origin') !== url.origin) return json(403, { blad: 'obca strona' });
    if (+(request.headers.get('Content-Length') || 0) > 8e6) return json(413, { blad: 'za duże' });
    const s = await konta(env).sprawdz(ciastko(request));
    if (!s) return json(401, { blad: 'sesja', tekst: 'Zaloguj się.' });
    const h = new Headers({ 'X-Konto': s.konto, 'X-Rola': s.rola }), dokad = nazwa === 'dane' ? env.DANE.get(env.DANE.idFromName(s.konto)) : env.NAGRANIA.get(env.NAGRANIA.idFromName('wspolne'));
    const w = zNaglowkami(await dokad.fetch(new Request(url, { method: request.method, headers: h, body: zapis ? request.body : undefined })), 'no-store');
    w.headers.set('Cache-Control', 'no-store');
    return w;
  }
  // Polecenia tylko z naszej strony: POST z JSON-em i zgodnym Origin.
  if (request.method !== 'POST') return json(405, { blad: 'metoda' });
  if (request.headers.get('Origin') !== url.origin || !(request.headers.get('Content-Type') || '').startsWith('application/json')) return json(403, { blad: 'obca strona' });
  const tresc = await request.text();
  if (tresc.length > 8192) return json(413, { blad: 'za duże' });
  let d; try { d = JSON.parse(tresc || '{}'); } catch (e) { return json(400, { blad: 'json' }); }
  const b = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('oko:' + (request.headers.get('CF-Connecting-IP') || ''))));
  const adres = Array.from(b.slice(0, 12), x => x.toString(16).padStart(2, '0')).join('');
  const w = await konta(env).polecenie(nazwa, d, ciastko(request), adres);
  const c = w.sesja === undefined ? {} : { 'Set-Cookie': `${CIASTKO}=${w.sesja}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${w.sesja ? 86400 : 0}` };
  return json(w.kod, w.dane, c);
}
