#!/usr/bin/env python3
"""Blok 541-c · P04 `bolge` POST /tur/:id/karar istemci bağlamı süzgeci elle mutasyon (p08g kalıbı).
Kullanım: python3 tools/nobet/train_541c_mutasyon.py <kök> [mutant-adı ...]"""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
KK = 'src/features/sk-train/kalip.kayit.ts'
TS = 'src/features/sk-train/tur.service.ts'
T = ['tests/sk/sk-train-k.test.ts', '-t', 'P04: sunucu turu seçer']
SUZGEC = """  istemciKarari: () => {
    throw gecersiz('Zones are drawn via POST /sefer/:id/tur; this round takes no client decision');
  },
"""

MUTANTLAR = [
    ('c1-suzgec-yok', KK, SUZGEC, '', T),
    ('c2-suzgec-gecirir', KK, SUZGEC, '  istemciKarari: (k) => k,\n', T),
    ('c3-ic-karar-suzulur', TS, 'ayar.oyuncu && !ayar.icKarar && kalip.istemciKarari', 'ayar.oyuncu && kalip.istemciKarari', T),
    ('c4-tur-ac-ic-karar-demez', TS, 'e.karar, { oyuncu: true, icKarar: true }', 'e.karar, { oyuncu: true }', T),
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
