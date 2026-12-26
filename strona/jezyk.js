// Angielski na stronach logowania i konta oraz w strażniku. Wklejane przy budowaniu (narzedzia/zbuduj.mjs) w miejsce /*JEZYK*/.
// Język wybiera się w aplikacji albo na stronie logowania: localStorage „oko-lang” = en, bez wpisu polski; <html lang> ustawia mały skrypt w <head>.
const PO_ANG = document.documentElement.lang === 'en';
const ANG = {
  'Oko Tarczy: logowanie': 'Oko Tarczy: sign in', 'Sprawdzam to urządzenie…': 'Checking this device…', 'Zaloguj się': 'Sign in', 'Kod startowy': 'Start code', 'Login': 'Login', 'Hasło': 'Password', 'Zaloguj': 'Sign in',
  'Hasło podajesz raz. Potem to urządzenie wchodzi samo, dopóki nie wyczyścisz danych przeglądarki.': 'You enter the password once. After that this device signs in by itself until you clear the browser data.',
  'Jakie dane zapisujemy': 'What data we store', 'login i zaszyfrowany skrót hasła, samego hasła nie znamy': 'your login and an encrypted hash of the password, we never know the password itself',
  'nazwę urządzenia (np. „iPhone, Safari”), kiedy zostało dodane i kiedy ostatnio weszło': 'the device name (e.g. “iPhone, Safari”), when it was added and when it last signed in', 'po nieudanym logowaniu skrót adresu sieci, przez kwadrans': 'after a failed sign-in, a hash of the network address for 15 minutes',
  'skończone gry, statystyki, mapę trafień i ustawienia gry, żeby były te same na każdym Twoim urządzeniu (wyłączysz to w Ustawieniach, „Dane na koncie”)': 'finished games, statistics, the hit map and game settings, so they are the same on all your devices (you can turn this off in Settings, “Data on your account”)',
  'wyniki meczów online; w rankingu inni zalogowani widzą Twój login, średnie i liczbę legów': 'results of online matches; in the ranking, other signed-in players see your login, averages and number of legs',
  'Dane kont są na serwerach Cloudflare. Kalibracja, ustawienia kamery i klucze zostają na Twoim urządzeniu. Po usunięciu konta te dane znikają z serwera.': 'Account data is kept on Cloudflare servers. Calibration, camera settings and keys stay on your device. When the account is deleted, the data disappears from the server.',
  'Ta przeglądarka nie zapisuje ciasteczek, a bez nich logowanie nie działa. Włącz je i spróbuj jeszcze raz.': 'This browser does not save cookies, and signing in does not work without them. Turn them on and try again.',
  'Załóż konto właściciela': 'Create the owner account', 'Załóż konto': 'Create account', 'Wymyśl login i hasło (co najmniej 8 znaków). Kod startowy działa tylko raz.': 'Choose a login and a password (at least 8 characters). The start code works only once.',
  'Brak internetu.': 'No internet.', 'Nie udało się zalogować (': 'Signing in failed (', '). Tryb prywatny przeglądarki nie zadziała.': '). Private browsing mode will not work.',
  // account page
  'Oko Tarczy: konto': 'Oko Tarczy: account', 'Konto': 'Account', 'Wróć do gry': 'Back to the game', 'Gotowe': 'Done', 'Wyślij te dane. Hasła nie da się później odczytać, można tylko nadać nowe.': 'Send these details. The password cannot be read later, only replaced with a new one.', 'Wyślij': 'Send', 'Kopiuj': 'Copy', 'Skopiowane': 'Copied', 'Zamknij': 'Close',
  'Dodaj konto': 'Add an account', 'np. marek': 'e.g. marek', 'Wersja': 'Version', 'dla znajomych': 'for friends', 'najnowsza': 'latest', 'Ile urządzeń': 'Number of devices', 'Konta': 'Accounts', 'Moje urządzenia': 'My devices', 'Zmień hasło': 'Change password', 'Obecne hasło': 'Current password', 'Nowe hasło, co najmniej 8 znaków': 'New password, at least 8 characters', 'Wyloguj i zwolnij to miejsce': 'Sign out and free this slot',
  'Brak połączenia z serwerem.': 'No connection to the server.', ' (to urządzenie)': ' (this device)', 'dodane ': 'added ', ', ostatnio ': ', last used ', 'Usuń': 'Remove', 'Na pewno?': 'Are you sure?', 'Jeszcze nikt się nie zalogował.': 'Nobody has signed in yet.', 'Mniej': 'Fewer', 'Więcej': 'More', 'Zablokuj': 'Block', 'Zablokować?': 'Block it?', 'Odblokuj': 'Unblock', 'Nowe hasło': 'New password', 'Zmienić hasło?': 'Change it?', 'Usuń konto': 'Delete account', 'Usunąć na zawsze?': 'Delete for good?', 'Ukryty znak w kodzie: ': 'Hidden mark in the code: ',
  ' z ': ' of ', ' urządzenia': ' device', ' urządzeń': ' devices', 'zablokowane': 'blocked', 'Login: ': 'Login: ', 'Hasło: ': 'Password: ', 'Nie ma jeszcze innych kont.': 'There are no other accounts yet.', 'Konto dodane': 'Account added', 'Przytrzymaj tekst palcem i skopiuj go ręcznie.': 'Hold the text with your finger and copy it by hand.', 'Hasło zmienione.': 'Password changed.',
  // guard in the app
  'Dostęp wyłączony': 'Access is off', ' Rozpoczęta gra jest zapisana na tym urządzeniu.': ' The game in progress is saved on this device.', 'Zaloguj się ponownie.': 'Please sign in again.', 'To urządzenie zostało usunięte z konta.': 'This device was removed from the account.', 'Moje konto': 'My account',
  // answers of the server
  'Serwer nie odpowiada. Spróbuj za chwilę.': 'The server is not responding. Try again in a moment.', 'Serwer kont chwilowo nie odpowiada. Spróbuj za chwilę.': 'The account server is not responding right now. Try again in a moment.', 'Brak dostępu.': 'No access.', 'Zaloguj się.': 'Please sign in.', 'To może zrobić tylko właściciel.': 'Only the owner can do that.',
  'Za dużo prób. Spróbuj za 15 minut.': 'Too many attempts. Try again in 15 minutes.', 'Za dużo nieudanych prób. Spróbuj za 15 minut.': 'Too many failed attempts. Try again in 15 minutes.', 'Zły login albo hasło.': 'Wrong login or password.', 'To konto jest zablokowane. Napisz do osoby, od której masz dostęp.': 'This account is blocked. Write to the person who gave you access.',
  'Nie udało się rozpoznać urządzenia. Spróbuj jeszcze raz.': 'The device could not be recognised. Try again.', 'Nie udało się rozpoznać urządzenia.': 'The device could not be recognised.', 'Zły klucz.': 'Wrong key.', 'Zaloguj się, żeby dodać to urządzenie.': 'Sign in to add this device.', 'Konto właściciela już istnieje.': 'The owner account already exists.', 'Zły kod startowy.': 'Wrong start code.',
  'Login: od 2 do 40 znaków, same litery, cyfry i . _ - @ +': 'Login: 2 to 40 characters, only letters, digits and . _ - @ +', 'Hasło musi mieć co najmniej 8 znaków.': 'The password must have at least 8 characters.', 'Hasło jest za długie.': 'The password is too long.', 'Obecne hasło jest inne.': 'The current password is different.', 'Taki login już istnieje.': 'This login already exists.',
  'Nie możesz zablokować własnego konta.': 'You cannot block your own account.', 'Swoje hasło zmień w „Moje konto”.': 'Change your own password in “My account”.', 'Nie możesz usunąć własnego konta.': 'You cannot delete your own account.'
};
const po = (t) => {
  if (!PO_ANG || !t) return t;
  const m = /^To konto działa już na (\d+) /.exec(t);
  return m ? 'This account is already used on ' + m[1] + (m[1] === '1' ? ' device' : ' devices') + ' and no more can be added. Write to the person who gave you access and ask them to free a slot.' : ANG[t] !== undefined ? ANG[t] : t;
};
// Napisy w znacznikach (strony logowania i konta).
const przetlumacz = () => {
  document.querySelectorAll('[data-lang]').forEach(b => { b.setAttribute('aria-pressed', String((b.dataset.lang === 'en') === PO_ANG)); b.addEventListener('click', () => { try { if (b.dataset.lang === 'en') localStorage.setItem('oko-lang', 'en'); else localStorage.removeItem('oko-lang'); } catch (e) { return; } location.reload(); }); });
  if (!PO_ANG) return;
  document.title = po(document.title);
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) { const k = n.data.replace(/\s+/g, ' ').trim(); if (k && ANG[k] !== undefined && n.parentNode.nodeName !== 'SCRIPT') n.data = n.data.replace(n.data.trim(), () => ANG[k]); }
  document.querySelectorAll('[placeholder]').forEach(e => { e.placeholder = po(e.placeholder); });
};
