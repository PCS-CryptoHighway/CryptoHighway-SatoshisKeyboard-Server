#!/usr/bin/env python3
"""X226 · `/market/prices` add-only `olcum` — mutasyon (X80 deseni; ÖLDÜ yalnız «Tests: n failed»).
Hedef: tests/market/x226-fiyat-olcumu + jup-fiyat-ucu (saf). Kullanım: python3 tools/nobet/x226_mutasyon.py <Server kökü> [ön ek ...]"""
import os, re, subprocess, sys, time

KOK = sys.argv[1]
SEC = sys.argv[2:]
MS = 'src/features/market/market.service.ts'
MC = 'src/features/market/market.controller.ts'
TESTLER = ['tests/market/x226-fiyat-olcumu.test.ts', 'tests/market/jup-fiyat-ucu.test.ts']
MUTANTLAR = [
    ('f01-asOf-simdi', MS, '    if (olculen) olcum[symbol] = { price: olculen.price, asOf: olculen.at, tazeMs: coinTazeMs(symbol) };\n', '    if (olculen) olcum[symbol] = { price: olculen.price, asOf: simdi, tazeMs: coinTazeMs(symbol) };\n'),
    ('f02-tazeMs-sabit', MS, '    if (olculen) olcum[symbol] = { price: olculen.price, asOf: olculen.at, tazeMs: coinTazeMs(symbol) };\n', '    if (olculen) olcum[symbol] = { price: olculen.price, asOf: olculen.at, tazeMs: 5_000 };\n'),
    ('f03-yalniz-tik-kaynakli', MS, '  for (const symbol of ILAN_EDILEN_COINLER) {\n    const olculen = await tikKaynagi.olc(symbol, simdi);\n    if (olculen) olcum', '  for (const symbol of TIK_KAYNAKLI_COINLER) {\n    const olculen = await tikKaynagi.olc(symbol, simdi);\n    if (olculen) olcum'),
    ('f04-tek-okuma-yok', MC, '    const kaynak = istekBasinaTekOkuma(coinFiyatKaynagi());\n', '    const kaynak = coinFiyatKaynagi();\n'),
    ('f05-olcum-yanitta-yok', MC, '    res.json({ data: prices, olcum });\n', '    res.json({ data: prices });\n'),
    ('f06-data-tikten', MC, '    res.json({ data: prices, olcum });\n', '    res.json({ data: { ...prices, ...Object.fromEntries(Object.entries(olcum).map(([k, v]) => [k, v!.price])) }, olcum });\n'),
]


def kos():
    r = subprocess.run(['bash', 'scripts/test-izole.sh'] + TESTLER, cwd=KOK, capture_output=True, text=True, env=dict(os.environ))
    cikti = r.stdout + r.stderr
    if r.returncode != 0 and not re.search(r'^Tests:\s+\d+ failed', cikti, re.M):
        return None, cikti[-1500:]
    return r.returncode, cikti[-1500:]


sonuc = []
for ad, dosya, capa, mutant in MUTANTLAR:
    if SEC and not any(ad.startswith(x) for x in SEC):
        continue
    yol = os.path.join(KOK, dosya)
    asil = open(yol, encoding='utf-8').read()
    if asil.count(capa) != 1:
        sonuc.append((ad, f'ÇAPA {asil.count(capa)}'))
        print(ad, 'ÇAPA', asil.count(capa), flush=True)
        continue
    bas = time.time()
    try:
        open(yol, 'w', encoding='utf-8').write(asil.replace(capa, mutant))
        rc, cikti = kos()
        hk = 'KOŞU HATASI' if rc is None else ('ÖLDÜ' if rc != 0 else 'SAĞ KALDI')
        print(ad, hk, f'{time.time() - bas:.0f}s', flush=True)
        if rc is None:
            print(cikti, flush=True)
        sonuc.append((ad, hk))
    finally:
        open(yol, 'w', encoding='utf-8').write(asil)
print('---')
for ad, hk in sonuc:
    print(f'{ad}\t{hk}')
print('öldü', sum(1 for _, h in sonuc if h == 'ÖLDÜ'), '/', len(sonuc))
