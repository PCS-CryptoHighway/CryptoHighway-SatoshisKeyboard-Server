"""Blok 332 bayt kanıtı (taban = kırmızı nöbet commit'i ba01283d; koşum: python3 tools/nobet/kesme_engel_332_bayt.py [taban] [hedef|""] [dosya …]; Blok 337: taban 98e3c2ad, dosyalar künye + kavşak). Değişen her satır için:
  (1) kod iskeleti (dizeler dışı) bayt bayt aynı;
  (2) her dize DEĞERİ = eski değer, yalnız ’ → ';
  (3) ’ → ' eşlemesinden sonra kalan tek bayt farkı, içinde ' taşıyan dizenin DIŞ tırnağı ' → " (TS kaçışsız yazım);
  (4) yeni satırda U+2018/2019 0."""
import re, subprocess, sys
dosyalar = sys.argv[3:] or ['src/features/sk-forge/engel.rules.ts', 'src/features/sk-paket/paket.service.ts']
TS = re.compile(r"'(?:[^'\\\n]|\\.)*'|\"(?:[^\"\\\n]|\\.)*\"|`(?:[^`\\]|\\.)*`")
TABAN = sys.argv[1] if len(sys.argv) > 1 else 'ba01283d'
HEDEF = (sys.argv[2] or None) if len(sys.argv) > 2 else None  # None = çalışma ağacı
toplam = kotu = 0
for f in dosyalar:
    once = subprocess.run(['git', 'show', f'{TABAN}:{f}'], capture_output=True, text=True, check=True).stdout.split('\n')
    sonra = (subprocess.run(['git', 'show', f'{HEDEF}:{f}'], capture_output=True, text=True, check=True).stdout
             if HEDEF else open(f, encoding='utf-8').read()).split('\n')
    assert len(once) == len(sonra), f
    for i, (a, b) in enumerate(zip(once, sonra), 1):
        if a == b: continue
        n = a.count('’'); toplam += n
        k1 = TS.sub('S', a) == TS.sub('S', b)
        k2 = [m.group(0)[1:-1].replace('’', "'") for m in TS.finditer(a)] == [m.group(0)[1:-1] for m in TS.finditer(b)]
        am = a.replace('’', "'")
        uclar = {p for m in TS.finditer(b) for p in (m.start(), m.end() - 1)}
        fark = [j for j, (x, y) in enumerate(zip(am, b)) if x != y]
        k3 = len(am) == len(b) and all(j in uclar and am[j] == "'" and b[j] == '"' for j in fark)
        k4 = not re.search('[‘’]', b)
        ok = k1 and k2 and k3 and k4; kotu += not ok
        print(f"{'✅' if ok else '🔴'} {f}:{i} · ’ {n} · dış tırnak ' → \" {len(fark)} bayt · iskelet {k1} · değer {k2} · {k3} · {k4}")
print(f"toplam ’ → ' {toplam} · kırmızı satır {kotu}")
sys.exit(1 if kotu else 0)
