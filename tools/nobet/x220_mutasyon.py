#!/usr/bin/env python3
"""X220 · P18 akış ara karnesi sefer açıkken tur `kazandi` null — mutasyon (X209 kalıbı). Her mutant tek çapa; ÖLDÜ yalnız
«Tests: n failed» ile (derlenmeyen mutant KOŞU HATASI). Hedef: tests/sk/sk-x220-p18-ara-karne.test.ts (saf).
Kullanım: python3 tools/nobet/x220_mutasyon.py <Server kökü> [ön ek ...]"""
import os, re, subprocess, sys, time

KOK = sys.argv[1]
SEC = sys.argv[2:]
KK = 'src/features/sk-train/kalip.kayit.ts'
TESTLER = ['tests/sk/sk-x220-p18-ara-karne.test.ts']
MUTANTLAR = [
    ('a01-acikta-dolu', KK, "        ? { ...tk, kazandi: null, cumle: p18TurBitmedi(c.tur), puan: null }", "        ? { ...tk, cumle: p18TurBitmedi(c.tur), puan: null }"),
    ('a02-bitende-null', KK, "          : { ...tk, cumle: cumleOf(tk), puan: null };", "          : { ...tk, kazandi: null, cumle: cumleOf(tk), puan: null };"),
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
