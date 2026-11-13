#!/usr/bin/env python3
"""X209 · P16 ara karnesi sefer açıkken `kazandi` null — mutasyon. X80 deseni: her mutant tek çapayı değiştirir, hedef testler
izole DB'de koşar; ÖLDÜ yalnız «Tests: n failed» ile (derlenmeyen mutant KOŞU HATASI).
Hedef: tests/sk/sk-train-kalip-p16.test.ts (saf; tam süit değil).
Kullanım: python3 tools/nobet/x209_mutasyon.py <Server kökü> [ön ek ...]"""
import os, re, subprocess, sys, time

KOK = sys.argv[1]
SEC = sys.argv[2:]
KK = 'src/features/sk-train/kalip.kayit.ts'
TESTLER = ['tests/sk/sk-train-kalip-p16.test.ts']
MUTANTLAR = [
    ('k01-acikta-dolu', KK, "kazandi: g.durum === 'ACIK' ? null : k.kazandi, cumle,", "kazandi: k.kazandi, cumle,"),
    ('k02-hep-null', KK, "kazandi: g.durum === 'ACIK' ? null : k.kazandi, cumle,", "kazandi: null, cumle,"),
    ('k03-yanlis-durum', KK, "kazandi: g.durum === 'ACIK' ? null : k.kazandi, cumle,", "kazandi: g.durum === 'SURESI_DOLDU' ? null : k.kazandi, cumle,"),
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
