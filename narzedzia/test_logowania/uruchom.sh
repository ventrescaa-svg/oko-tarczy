#!/bin/bash
# Test logowania na komputerze: strona i serwer kont lokalnie (wrangler), puste konta, kod startowy TEST-TEST.
#   npm ci; bash narzedzia/test_logowania/uruchom.sh serwer     polecenia i dostęp (także próby obejścia)
#   bash narzedzia/test_logowania/uruchom.sh dane [katalog]     dane gracza na koncie i lektor z serwera (udawany ElevenLabs), dwie przeglądarki
#   bash narzedzia/test_logowania/uruchom.sh strona [katalog]   przeglądarka (Playwright): logowanie, panel, tablica, blokada; zrzuty do katalogu
#   bash narzedzia/test_logowania/uruchom.sh mecz [katalog]     mecz online dwóch kont (przekaźnik, tury, cofanie, legi), też z wersją dla znajomych, i rankingi
cd "$(dirname "$0")/../.." || exit 1
export WRANGLER_SEND_METRICS=false CI=1
W="npx --yes wrangler@4.177.0"; D=$(mktemp -d)
CF_PAGES_URL=https://test.oko-tarczy.pages.dev OKO_HOSTS=localhost npm run build | tail -1
(cd serwer && exec setsid $W dev --port 8790 --persist-to "$D/a" --var START:984751f9767837e64aaa45b53bc1cfe950a7e494971600edd60c8cf0edb22796 --var ELEVEN:http://localhost:9911/ --show-interactive-dev-session=false > "$D/serwer.log" 2>&1) & P1=$!
sleep 6
setsid $W pages dev dist --port 8788 --persist-to "$D/b" --show-interactive-dev-session=false > "$D/strona.log" 2>&1 & P2=$!
trap 'kill -- -$P1 -$P2 2>/dev/null; rm -rf "$D"' EXIT
for i in $(seq 1 40); do sleep 1; [ "$(curl -s -o /dev/null -w '%{http_code}' -H 'Accept: text/html' http://localhost:8788/)" = 401 ] && break; done
if [ "$1" = strona ] || [ "$1" = dane ] || [ "$1" = mecz ]; then NODE_PATH="${NODE_PATH:-$(npm root -g)}" node "narzedzia/test_logowania/$1.cjs" "$2"; else node narzedzia/test_logowania/serwer.mjs; fi
