#!/usr/bin/env python3
"""S-P08 saat · `canliTazeMi` saat kayması toleransı (`SAAT_KAYMASI_MS`) — elle mutasyon:
her mutant tek tek uygulanır, hedef testler izole DB'de (`scripts/test-izole.sh`) koşar, dosya geri yazılır.
Kullanım: python3 tools/nobet/train_saat_mutasyon.py <Server kökü> [mutant-adı ...]"""
import os, subprocess, sys

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
A = 'src/features/sk-train/kalip.arayuz.ts'
SZ = 'tests/sk/sk-train-sozlesme.test.ts'
K = 'tests/sk/sk-train-k.test.ts'
KOSUL = 'canli.zamanMs <= simdiMs + SAAT_KAYMASI_MS && simdiMs - canli.zamanMs <= tazeMs'

MUTANTLAR = [
    ('s01-tolerans-yok', A, KOSUL, 'canli.zamanMs <= simdiMs && simdiMs - canli.zamanMs <= tazeMs', [SZ, K]),
    ('s02-ileri-sinir-yok', A, KOSUL, 'simdiMs - canli.zamanMs <= tazeMs', [SZ, K]),
    ('s03-ileri-sinir-dar', A, KOSUL, 'canli.zamanMs < simdiMs + SAAT_KAYMASI_MS && simdiMs - canli.zamanMs <= tazeMs', [SZ]),
    ('s04-ters-isaret', A, KOSUL, 'canli.zamanMs <= simdiMs - SAAT_KAYMASI_MS && simdiMs - canli.zamanMs <= tazeMs', [SZ, K]),
    ('s05-mutlak-yas', A, KOSUL, 'Math.abs(simdiMs - canli.zamanMs) <= tazeMs', [SZ, K]),
    ('s06-sabit-2sn', A, 'export const SAAT_KAYMASI_MS = 1_000', 'export const SAAT_KAYMASI_MS = 2_000', [SZ, K]),
    ('s07-sabit-0', A, 'export const SAAT_KAYMASI_MS = 1_000', 'export const SAAT_KAYMASI_MS = 0', [SZ, K]),
    ('s08-geri-sinir-gevsek', A, KOSUL, 'canli.zamanMs <= simdiMs + SAAT_KAYMASI_MS && simdiMs - canli.zamanMs <= tazeMs + 1', [SZ]),
]


def kos(testler):
    env = {k: v for k, v in os.environ.items() if not k.startswith('GIT_')}
    r = subprocess.run(['bash', 'scripts/test-izole.sh', '--silent'] + testler, cwd=KOK, env=env, capture_output=True, text=True)
    return r.returncode


sonuc = []
for ad, dosya, capa, mutant, hedef in MUTANTLAR:
    if SEC and ad not in SEC:
        continue
    yol = os.path.join(KOK, dosya)
    asil = open(yol, encoding='utf-8').read()
    if asil.count(capa) != 1:
        sonuc.append((ad, f'ÇAPA {asil.count(capa)}'))
        continue
    try:
        open(yol, 'w', encoding='utf-8').write(asil.replace(capa, mutant))
        hk = 'ÖLDÜ' if kos(hedef) != 0 else 'SAĞ KALDI'
        sonuc.append((ad, hk))
        print(ad, hk, flush=True)
    finally:
        open(yol, 'w', encoding='utf-8').write(asil)
print('---')
for ad, hk in sonuc:
    print(f'{ad}\t{hk}')
print('öldü', sum(1 for _, h in sonuc if h == 'ÖLDÜ'), '/', len(sonuc))
