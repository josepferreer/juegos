#!/usr/bin/env python3
"""Comprueba el banco de palabras: cuántas hay por categoría y nivel, y que no se repita ninguna."""
import re, sys, unicodedata
from collections import Counter
from pathlib import Path

src = (Path(__file__).resolve().parent.parent / 'js/games/mimica/words.js').read_text(encoding='utf-8')
cats = re.findall(r"id: '(\w+)'.*?easy: L\(`(.*?)`\),\s*hard: L\(`(.*?)`\)", src, re.S)
norm = lambda w: unicodedata.normalize('NFKD', w.lower()).encode('ascii', 'ignore').decode().strip()
allw = Counter()
ok = True
for cid, e, h in cats:
    E = [x.strip() for x in e.split('|') if x.strip()]
    H = [x.strip() for x in h.split('|') if x.strip()]
    print(f'{cid:12} fácil {len(E):4}  difícil {len(H):4}')
    if len(E) < 100 or len(H) < 100: ok = False
    for w in E + H: allw[norm(w)] += 1
dups = [w for w, n in allw.items() if n > 1]
print('total', sum(allw.values()), '| repetidas:', dups or 'ninguna')
sys.exit(0 if ok and not dups else 1)
