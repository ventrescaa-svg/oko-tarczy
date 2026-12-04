#!/usr/bin/env python3
"""Wersja dla znajomych: zamrożona kopia obecnej aplikacji.

    python3 narzedzia/wydaj_znajomym.py

Robi z oko-tarczy.html plik znajomi.html (adres https://ventrescaa-svg.github.io/oko-tarczy/znajomi.html)
i z model/grot.onnx plik model/znajomi.onnx. W kopii zmienia tylko trzy rzeczy:
  const EDITION = '';            ->  const EDITION = 'znajomi';
  'model/grot.onnx?v=N'          ->  'model/znajomi.onnx?v=N'
  href="manifest.webmanifest"    ->  href="znajomi.webmanifest"   (ikona na ekranie głównym otwiera wersję dla znajomych)
Uruchamiać tylko wtedy, gdy Piotr chce dać znajomym nową wersję (sprawdzoną u siebie).
"""
import os
import re
import shutil
import sys

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = os.path.join(root, 'oko-tarczy.html')
dst = os.path.join(root, 'znajomi.html')

s = open(src, encoding='utf-8').read()


def one(pattern, repl, text):
    out, n = re.subn(pattern, repl, text)
    if n != 1:
        sys.exit('nie znalazłem dokładnie jednego miejsca: ' + pattern + ' (' + str(n) + ')')
    return out


s = one(r"const EDITION = '';", "const EDITION = 'znajomi';", s)
s = one(r"'model/grot\.onnx\?v=(\d+)'", r"'model/znajomi.onnx?v=\1'", s)
s = one(r'href="manifest\.webmanifest"', 'href="znajomi.webmanifest"', s)
ver = re.search(r"const APP_VERSION = '([^']+)'", s).group(1)

open(dst, 'w', encoding='utf-8').write(s)
shutil.copyfile(os.path.join(root, 'model', 'grot.onnx'), os.path.join(root, 'model', 'znajomi.onnx'))
print('znajomi.html = wersja', ver, '(model/znajomi.onnx skopiowany)')
