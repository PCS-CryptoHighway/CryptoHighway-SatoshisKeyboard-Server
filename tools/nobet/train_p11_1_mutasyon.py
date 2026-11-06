#!/usr/bin/env python3
"""S-P11-1 · P11 şema (gorunurDurum · önizleme · kart) + kart kancası + i18n elle mutasyon (541-c kalıbı).
Kullanım: python3 tools/nobet/train_p11_1_mutasyon.py <kök> [mutant-adı ...]"""
import subprocess, sys, os, json

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
SC = 'src/features/sk-train/train.schema.ts'
KK = 'src/features/sk-train/kalip.kayit.ts'
TS = 'src/features/sk-train/tur.service.ts'
IL = 'src/features/sk-train/ilerleme.service.ts'
TP = 'src/features/sk-train/kalip/tp-sl-tur.ts'
TRJ = 'src/content/sk/i18n/tr/train.json'
T = ['tests/sk/sk-train-k.test.ts', '-t', 'S-P11-1']
TK = ['tests/sk/sk-train-k.test.ts', 'tests/sk/sk-train-tur.test.ts']

MUTANTLAR = [
    ('s1-ders-p11-yok', SC, "ders: z.enum(['P01', 'P05', 'P11']),", "ders: z.enum(['P01', 'P05']),", T),
    ('s2-iv-istege-bagli', SC, '    iv: TrainAralikSemasi.nullable(),\n', '    iv: TrainAralikSemasi.nullable().optional(),\n', T),
    ('s3-ucret-orani-eksi', SC, '    ucretOrani: z.number().finite().min(0).nullable(),\n', '    ucretOrani: z.number().finite().nullable(),\n', T),
    ('s4-sorgu-tpAtr-gecer', SC, '  .object({ iv: TrainAralikSemasi.optional(), slAtr: z.coerce.number().finite().optional() })\n  .strict();', '  .object({ iv: TrainAralikSemasi.optional(), slAtr: z.coerce.number().finite().optional() })\n  .passthrough();', T),
    ('s5-plan-ucretOrani-yok', SC, '        ucretOrani: z.number().finite().min(0),\n      })', '        ucretOrani: z.number().finite().min(0).optional(),\n      })', T),
    ('s6-ayniUcret-bos-gecer', SC, '      .min(1)\n      .nullable(),\n    /** Kaydırıcının', '      .nullable(),\n    /** Kaydırıcının', T),
    ('s7-esik-sifir-gecer', SC, 'esik: z.object({ d: z.number().finite().positive(), p: z.number().finite().positive(), x: z.number().finite().positive().nullable() })', 'esik: z.object({ d: z.number().finite(), p: z.number().finite(), x: z.number().finite().nullable() })', T),
    ('s8-kart-tek-aralik', SC, 'araliklar: z.array(TrainAralikSemasi).length(2)', 'araliklar: z.array(TrainAralikSemasi).min(1)', T),
    ('k1-kanca-yok', KK, "  kartMumSecimi: (s) => (s.IVLER ? { tur: tamsayi(s, 'N'), araliklar: metin(s, 'IVLER').split(',') } : null),\n", '', T),
    ('k2-kanca-hep-dolu', KK, "(s.IVLER ? { tur: tamsayi(s, 'N'), araliklar: metin(s, 'IVLER').split(',') } : null)", "({ tur: tamsayi(s, 'N'), araliklar: ['1m', '15m'] })", T),
    ('k3-denetim-yok', KK, "  if (!Number.isInteger(m.tur) || m.tur < 1 || m.araliklar.length !== 2 || m.araliklar.some((a) => aralikMs(a) === null)) {", '  if (m.tur < 0) {', T),
    ('k4-servis-sure-dolu', TS, ' || tahmin !== null || mumSecimi !== null ? null', ' || tahmin !== null ? null', T),
    ('k5-servis-alan-yok', TS, '      mumSecimi, // P11 §4 S5: tur sayısı · oyuncunun seçtiği iki mum\n', '      mumSecimi: null,\n', T),
    ('k6-ilerleme-sure-dolu', IL, ' || kartMumSecimi(k, d.sabitler) ? null', ' ? null', T),
    ('k7-ilerleme-alan-yok', IL, '    mumSecimi: kartMumSecimi(trainKalipKaydi().find((k) => k.id === d.kalip), d.sabitler),\n', '    mumSecimi: null,\n', T),
    ('k8-p01-null-alan-yok', TP, '    iv: null, ucretOrani: null, // S-P11-1', '    // S-P11-1', TK),
    ('g1-p11-kapisi-yok', KK, "dersId === 'P01' || dersId === 'P11' ? 'A round", "dersId === 'P01' ? 'A round", ['tests/sk/sk-train-k.test.ts', '-t', 'Y3']),
    ('i1-tr-eksik', TRJ, '"p11.esik": "NET TP İÇİN STOP ≥",\n', '', T),
    ('i2-ara-hal-5-sayili', TRJ, '"p11.kayitOkunuyor": "Kaçan işlemler kayıttan okunuyor."', '"p11.kayitOkunuyor": "Kaçan işlemler kayıttan okunuyor. Deneme {{p1}}."', T),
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
