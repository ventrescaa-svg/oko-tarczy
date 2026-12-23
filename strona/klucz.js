// Klucz urządzenia: para ECDSA w IndexedDB, której przeglądarka nie pozwala odczytać ani skopiować (extractable: false).
// Serwer zna tylko część publiczną. Wklejane przy budowaniu do logowania, konta i aplikacji (narzedzia/zbuduj.mjs).
const Wejscie = (() => {
  const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b)));
  const baza = (tryb, co) => new Promise((ok, zle) => {
    const o = indexedDB.open('oko-klucz', 1);
    o.onupgradeneeded = () => o.result.createObjectStore('k');
    o.onerror = () => zle(o.error);
    o.onsuccess = () => {
      const db = o.result, t = db.transaction('k', tryb), r = co(t.objectStore('k'));
      t.oncomplete = () => { db.close(); ok(r.result); };
      t.onerror = t.onabort = () => { db.close(); zle(t.error); };
    };
  });
  const mam = () => baza('readonly', s => s.get('para'));
  async function klucz() {
    let p = await mam();
    if (!p) {
      p = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
      await baza('readwrite', s => s.add(p, 'para')).catch(() => {});   // druga karta mogła zdążyć pierwsza
      p = await mam();
      if (!p) throw new Error('przeglądarka nie zapisuje klucza');
      try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* tylko prośba */ }
    }
    return p;
  }
  // Odpowiedź serwera: { kod, ...dane }. Brak sieci = wyjątek.
  async function polecenie(nazwa, d) {
    const r = await fetch('/api/' + nazwa, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d || {}), cache: 'no-store', credentials: 'same-origin' });
    let x = {}; try { x = await r.json(); } catch (e) { /* zostaje sam kod */ }
    return Object.assign({ tekst: 'Serwer nie odpowiada. Spróbuj za chwilę.' }, x, { kod: r.status });
  }
  async function podpis() {
    const p = await klucz(), w = await polecenie('wyzwanie');
    if (w.kod !== 200) return w;
    const s = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, p.privateKey, new TextEncoder().encode('oko-tarczy:' + w.w));
    return { kod: 200, w: w.w, klucz: b64(await crypto.subtle.exportKey('raw', p.publicKey)), podpis: b64(s) };
  }
  async function nazwa() {
    const u = navigator.userAgent;
    let model = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? 'iPad' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac OS/.test(u) ? 'Mac' : /Linux/.test(u) ? 'Linux' : 'Urządzenie';
    try { const h = await navigator.userAgentData.getHighEntropyValues(['model']); if (h.model) model = h.model; } catch (e) { /* tylko Chrome podaje model */ }
    const prz = navigator.brave ? 'Brave' : /SamsungBrowser/.test(u) ? 'Samsung Internet' : /Edg/.test(u) ? 'Edge' : /OPR/.test(u) ? 'Opera' : /Firefox|FxiOS/.test(u) ? 'Firefox' : /Chrome|CriOS/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : '';
    const ikona = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone;
    return [model, prz, ikona ? 'ikona' : ''].filter(Boolean).join(', ');
  }
  const zPodpisem = async (co, d) => { const p = await podpis(); return p.kod === 200 ? polecenie(co, Object.assign({}, d, { w: p.w, klucz: p.klucz, podpis: p.podpis })) : p; };
  return {
    polecenie,
    haslo: async (login, haslo) => zPodpisem('haslo', { login, haslo, nazwa: await nazwa() }),
    start: async (kod, login, haslo) => zPodpisem('start', { kod, login, haslo, nazwa: await nazwa() }),
    // Bez hasła, samym kluczem. null = to urządzenie nigdy się tu nie logowało.
    odnow: async () => (await mam()) ? zPodpisem('klucz', {}) : null
  };
})();
