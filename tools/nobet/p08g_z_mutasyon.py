#!/usr/bin/env python3
"""S-P08g-z · OpenAPI tırnaksız virgüllü açıklama (denetim Z1) + son mum cümlesi (Z2) elle mutasyon (p08g kalıbı).
Kullanım: python3 tools/nobet/p08g_z_mutasyon.py <kök> [mutant-adı ...]"""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
BR = 'src/features/barter/barter.route.ts'
KR = 'src/features/market/klines.route.ts'
SK = 'src/features/sk/sk.kimlikli.route.ts'
T = ['tests/ops/openapi-yaz.test.ts']

MUTANTLAR = [
    ('z1-barter-tirnaksiz', BR, '200: { description: "Masa güncellendi, iki kilit düştü" }', '200: { description: Masa güncellendi, iki kilit düştü }', T),
    ('z2-mark-400-tirnaksiz', KR, '400: { description: "Geçersiz sorgu (perp kapsamı dışı sembol, bilinmeyen aralık, limit)" }', '400: { description: Geçersiz sorgu (perp kapsamı dışı sembol, bilinmeyen aralık, limit) }', T),
    ('z3-sk-sayfa-tirnaksiz', SK, '200: { description: "Çıplak dizi, 20\'lik sayfa" }', '200: { description: Çıplak dizi, 20\'lik sayfa }', T),
    ('z4-son-mum-cumlesi-yok', KR, " Son mum süren saattir (closeTime gelecekte): kapanmış değildir, close'u canlı fiyat sayılmaz — canlı nokta gorunurDurum.markFiyat'tan; önbellek isabetinde ≤ aralık/2 eski olabilir.", '', T),
]


def kos(testler):
    env = dict(os.environ)
    cmd = ['bash', 'scripts/test-izole.sh'] + testler  # hedef süit DB ister (gerçek bildir)
    r = subprocess.run(cmd, cwd=KOK, capture_output=True, text=True, env=env)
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
