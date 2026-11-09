#!/usr/bin/env python3
"""X104 elle mutasyon: P18 ayrı bütçe payı. Kullanım: train_x104_mutasyon.py <Server kökü> [mutant ...]
ÖLDÜ yalnız gerçek kırmızı test sayısıyla; test-izole.sh ile koşar."""
import os, re, subprocess, sys

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
KK = 'src/features/sk-train/kalip.kayit.ts'
TS = 'src/features/sk-train/tur.service.ts'
T = ['tests/sk/sk-train-x104-pay.test.ts']
MUTANTLAR = [
    ('p01-pay-ortaktan-yer', TS, 'sayac.denenen += 1;\n          return true;', 'sayac.denenen += 1; ortakKullanilan += 1;\n          return true;'),
    ('p02-pay-ortaga-tasar', TS, 'if (kullanilan >= pay) return false;', 'if (kullanilan >= pay) return ortakButce.al();'),
    ('p03-pay-yok-sayilir', TS, 'if (pay === undefined) return ortakButce;', 'if (pay !== -1) return ortakButce;'),
    ('p04-pay-sinir-bir-eksik', TS, 'if (kullanilan >= pay) return false;', 'if (kullanilan >= pay - 1) return false;'),
    ('p05-pay-sinir-bir-fazla', TS, 'if (kullanilan >= pay) return false;', 'if (kullanilan > pay) return false;'),
    ('p06-pay-sayilmaz', TS, 'payKullanilan.set(k.id, kullanilan + 1);\n          sayac', 'sayac'),
    ('p07-denenen-sayilmaz', TS, 'payKullanilan.set(k.id, kullanilan + 1);\n          sayac.denenen += 1;', 'payKullanilan.set(k.id, kullanilan + 1);'),
    ('p08-kayit-pay-yok', KK, '    bekleyenPayi: AKIS_BEKLEYEN_PAYI,\n', ''),
    ('p09-pay-degeri', KK, 'export const AKIS_BEKLEYEN_PAYI = 3;', 'export const AKIS_BEKLEYEN_PAYI = 2;'),
    ('p11-butce-ortak-kalir', TS, 'butce: butceOf(kalip),', 'butce: ortakButce,'),
]
sonuc = []
for ad, dosya, capa, mutant in MUTANTLAR:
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
            print(ad, hk, tsc.stdout[-500:], flush=True)
        else:
            r = subprocess.run(['bash', 'scripts/test-izole.sh'] + T, cwd=KOK, capture_output=True, text=True)
            c = r.stdout + r.stderr
            hk = 'SAĞ KALDI' if r.returncode == 0 else ('ÖLDÜ' if re.search(r'^Tests:\s+\d+ failed', c, re.M) else 'KOŞU HATASI')
            print(ad, hk, flush=True)
            if hk != 'ÖLDÜ':
                print(c[-800:], flush=True)
        sonuc.append((ad, hk))
    finally:
        open(yol, 'w', encoding='utf-8').write(asil)
print('---')
for ad, hk in sonuc:
    print(f'{ad}\t{hk}')
print('öldü', sum(1 for _, h in sonuc if h == 'ÖLDÜ'), '/', len(sonuc))
