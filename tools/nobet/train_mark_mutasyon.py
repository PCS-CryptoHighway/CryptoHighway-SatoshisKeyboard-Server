#!/usr/bin/env python3
"""S-P08 mark · `markAraligi` açık dakika kuralı (kapanmış dakikalar boşluksuz şart, açık dakikanın mumu isteğe bağlı) — elle mutasyon:
her mutant tek tek uygulanır, hedef testler izole DB'de (`scripts/test-izole.sh`) koşar, dosya geri yazılır.
Kullanım: python3 tools/nobet/train_mark_mutasyon.py <Server kökü> [mutant-adı ...]"""
import os, subprocess, sys

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
P = 'src/features/sk-train/perp.kaynak.ts'
U = 'tests/sk/sk-train-p08-perp.test.ts'
K = 'tests/sk/sk-train-k.test.ts'
DONGU = '  for (let i = 0; i < n - 1; i++) if (m[i]?.openTime !== basMs + i * DK) return null; // kapanmış dakika eksik\n'
ACIK = 'm[n - 1]?.openTime === basMs + (n - 1) * DK ? [m[n - 1]!] : []'
BOS = '  if (v.length === 0) return { basMs, high: -Infinity, low: Infinity, mumlar: [] };'

MUTANTLAR = [
    ('m01-acik-mum-zorunlu', P, BOS, '  if (v.length === 0) return null;', [U, K]),
    ('m02-bosluk-denetimi-yok', P, DONGU, '', [U, K]),
    ('m03-dongu-siniri-dar', P, 'for (let i = 0; i < n - 1; i++)', 'for (let i = 0; i < n - 2; i++)', [U]),
    ('m04-acik-mum-katilmaz', P, ACIK, '[]', [U]),
    ('m05-eksikte-kirp', P, 'return null; // kapanmış dakika eksik', 'break; // kapanmış dakika eksik', [U, K]),
]
# Eşdeğer, koşulmaz: açık mum seçiminde `m.slice(n - 1, n)` — kapanmışlar boşluksuz doğrulandıktan sonra m[n-1] ya açık dakikadır ya yoktur.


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
