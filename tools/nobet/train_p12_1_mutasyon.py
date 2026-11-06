#!/usr/bin/env python3
"""S-P12-1 · P12 şema (gorunurDurum `kapatIstegiMs` · İlerleme `kayipAynasi`) + üretici null alanları + i18n elle mutasyon
(541 S-P11-1 kalıbı). Koşucu `migrate reset` YAPMAZ (Prisma AI onay kapısı geçilmez): çağıran tam süit kilidini alır,
test DB'si `migrate deploy` ile günceldir, testler `resetDatabase` ile boşaltır; jest doğrudan `.env.test` ile koşar.
Kullanım: python3 tools/nobet/train_p12_1_mutasyon.py <kök> [mutant-adı ...]"""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
SC = 'src/features/sk-train/train.schema.ts'
IL = 'src/features/sk-train/ilerleme.service.ts'
TP = 'src/features/sk-train/kalip/tp-sl-tur.ts'
ENJ = 'src/content/sk/i18n/en/train.json'
TRJ = 'src/content/sk/i18n/tr/train.json'
MAN = 'src/content/sk/index.json'
T = ['tests/sk/sk-train-k.test.ts', '-t', 'S-P12-1']
TG = ['tests/sk/sk-train-tpsl-gorunur.test.ts']
TI = ['tests/sk/sk-train-ilerleme.test.ts']

MUTANTLAR = [
    ('s1-ders-p12-yok', SC, "ders: z.enum(['P01', 'P05', 'P11', 'P12']),", "ders: z.enum(['P01', 'P05', 'P11']),", T),
    ('s2-kapat-istege-bagli', SC, '    kapatIstegiMs: ms.nullable(),\n', '    kapatIstegiMs: ms.nullable().optional(),\n', T),
    ('s3-kapat-ms-degil', SC, '    kapatIstegiMs: ms.nullable(),\n', '    kapatIstegiMs: z.number().nullable(),\n', T),
    ('s4-ayna-katı-degil', SC, "    seferId: z.string().min(1),\n  })\n  .strict();", "    seferId: z.string().min(1),\n  })\n  .passthrough();", T),
    ('s5-oran-eksi-gecer', SC, 'oran: z.number().finite().nonnegative().nullable(),', 'oran: z.number().finite().nullable(),', T),
    ('s6-ilerleme-ayna-istege-bagli', SC, '    kayipAynasi: KayipAynasiDtoSemasi.nullable(),\n', '    kayipAynasi: KayipAynasiDtoSemasi.nullable().optional(),\n', T),
    ('s7-seferId-yok', SC, '    seferId: z.string().min(1),\n', '    seferId: z.string().optional(),\n', T),
    ('s8-sayac-kesirli', SC, 'const sayac = z.number().int().nonnegative();', 'const sayac = z.number().nonnegative();', T),
    ('s9-sure-eksi-gecer', SC, 'const tutmaMs = z.number().finite().nonnegative();', 'const tutmaMs = z.number().finite();', T),
    ('p1-uretici-kapat-yok', TP, '    kapatIstegiMs: null,\n  }', '  }', TG),
    ('p2-ilerleme-ayna-yok', IL, '    kayipAynasi: null,\n  });', '  });', TI),
    ('i1-tr-eksik', TRJ, ' "p12.tut": "TUT",\n', '', T),
    ('i2-ara-hal-5-sayili', TRJ, '"p12.kayitOkunuyor": "Kaçan işlemler kayıttan okunuyor."', '"p12.kayitOkunuyor": "Kaçan işlemler kayıttan okunuyor. Deneme {{p1}}."', T),
    ('i3-ucret-gomulu', ENJ, '"p12.ucretYuzde": "FEE · {{p1}}"', '"p12.ucretYuzde": "FEE · 0.1%"', T),
    ('i4-rol-sozu-kaydi', TRJ, '"p12.tut": "TUT"', '"p12.tut": "BEKLE"', T),
    ('i5-tr-cogul-ekli', TRJ, '"p12.kalan_other": "{{p1}} tur kaldı.', '"p12.kalan_other": "{{p1}} turlar kaldı.', T),
    ('i6-defterde-degil', MAN, '    "train:p12.ayna",\n', '', T),
]


def kos(testler):
    r = subprocess.run(['./node_modules/.bin/dotenv', '-e', '.env.test', '--', 'node', '--max-old-space-size=4096', './node_modules/jest/bin/jest.js', '--verbose=false'] + testler,
                       cwd=KOK, capture_output=True, text=True, env=dict(os.environ))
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
