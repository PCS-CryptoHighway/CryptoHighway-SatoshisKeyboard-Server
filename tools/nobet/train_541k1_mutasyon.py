#!/usr/bin/env python3
"""541 K1 · `bildir` createdAt kesin artış elle mutasyon (541-c kalıbı).
Kullanım: python3 tools/nobet/train_541k1_mutasyon.py <kök> [mutant-adı ...]"""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
B = 'src/features/sk-train/bildirim.ts'
T = ['tests/sk/sk-train-541-zil-klines.test.ts', '-t', 'K1b']
ARTI = '(son?.createdAt.getTime() ?? 0) + 1));'

MUTANTLAR = [
    ('k1-createdAt-yazilmaz', B, '          createdAt: olusma,\n', '', T),
    ('k2-arti-bir-yok', B, ARTI, '(son?.createdAt.getTime() ?? 0)));', T),
    ('k3-son-satir-yok', B, ARTI, '0));', T),
    ('k4-yalniz-son-arti-bir', B, 'Math.max(Date.now(), ', 'Math.min(Date.now(), ', T),
]


def kos(testler):
    r = subprocess.run(['bash', 'scripts/test-izole.sh'] + testler, cwd=KOK, capture_output=True, text=True, env=dict(os.environ))
    return r.returncode, (r.stdout + r.stderr)[-1500:]


sonuc = []
for ad, dosya, capa, mutant, hedef in MUTANTLAR:
    if SEC and ad not in SEC:
        continue
    yol = os.path.join(KOK, dosya)
    asil = open(yol, encoding='utf-8').read()
    if asil.count(capa) != 1:
        sonuc.append((ad, f'ÇAPA {asil.count(capa)}'))
        print(ad, 'ÇAPA', asil.count(capa), flush=True)
        continue
    try:
        open(yol, 'w', encoding='utf-8').write(asil.replace(capa, mutant))
        tsc = subprocess.run(['npx', 'tsc', '--noEmit', '-p', '.'], cwd=KOK, capture_output=True, text=True)
        if tsc.returncode != 0:
            hk = 'DERLENMEDİ'
            print(ad, hk, tsc.stdout[-600:], flush=True)
        else:
            rc, cikti = kos(hedef)
            hk = 'ÖLDÜ' if rc != 0 else 'SAĞ KALDI'
            print(ad, hk, flush=True)
            if rc == 0:
                print(cikti, flush=True)
        sonuc.append((ad, hk))
    finally:
        open(yol, 'w', encoding='utf-8').write(asil)
print('---')
for ad, hk in sonuc:
    print(f'{ad}\t{hk}')
print('öldü', sum(1 for _, h in sonuc if h == 'ÖLDÜ'), '/', len(sonuc))
