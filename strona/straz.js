// Zgoda w trakcie używania: strona pyta serwer przy starcie i co 15 minut, czy konto nadal działa.
// Brak sieci albo awaria serwera nie przerywa gry; przerywa ją tylko wyraźna odmowa. Wklejane do aplikacji przy budowaniu.
(() => {
  /*KLUCZ*/
  /*JEZYK*/
  const ZNAK = 'okoznak000000000', CO = 15 * 60e3;
  let ostatnio = 0, trwa = false;
  function zamknij(tekst) {
    document.querySelectorAll('video').forEach(v => { try { v.srcObject.getTracks().forEach(t => t.stop()); } catch (e) { /* bez kamery */ } });
    document.body.innerHTML = '<div style="font:17px/1.5 Barlow,sans-serif;max-width:460px;margin:0 auto;padding:18vh 24px;color:#fff"><h1 style="font:700 2rem/1.1 Barlow Condensed,sans-serif;margin:0 0 12px">' + po('Dostęp wyłączony') + '</h1><p id="z-t"></p><p><a href="" style="color:#f2b441">' + po('Zaloguj się') + '</a></p></div>';
    document.getElementById('z-t').textContent = po(tekst) + po(' Rozpoczęta gra jest zapisana na tym urządzeniu.');
    document.querySelector('a[href=""]').addEventListener('click', (e) => { e.preventDefault(); location.reload(); });
  }
  async function pytaj() {
    if (trwa || Date.now() - ostatnio < CO) return;
    trwa = true;
    try {
      let r = await Wejscie.polecenie('stan', { k: ZNAK });
      if (r.kod === 401 || (r.kod === 200 && r.zostalo < 12 * 3600e3)) {
        const n = await Wejscie.odnow();
        if (!n) { if (r.kod === 401) return zamknij('Zaloguj się ponownie.'); }
        else if (n.kod === 401 || n.kod === 403) return zamknij(n.blad === 'urzadzenie' ? 'To urządzenie zostało usunięte z konta.' : n.tekst);
        else if (n.kod !== 200 && r.kod === 401) return;   // chwilowy kłopot: spytamy jeszcze raz
      } else if (r.kod !== 200) return;
      ostatnio = Date.now();
    } catch (e) { /* brak sieci: gramy dalej */ } finally { trwa = false; }
  }
  setInterval(pytaj, 60e3);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pytaj(); });
  pytaj();
  const stopka = document.querySelector('.home-foot');
  if (stopka) {
    const a = document.createElement('a');
    a.className = 'btn ghost'; a.href = '/konto'; a.textContent = 'Moje konto';
    a.style.cssText = 'display:grid;place-items:center;text-decoration:none;color:inherit';
    stopka.insertBefore(a, stopka.lastElementChild);
  }
})();
