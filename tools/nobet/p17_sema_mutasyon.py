#!/usr/bin/env python3
"""S-P17-1 · P17 şema + i18n nöbeti (`tests/sk/sk-train-k.test.ts` › «S-P17-1» + `sk-train-etiket` › «onay 248», S-P17-1m) — elle mutasyon: her mutant tek tek uygulanır,
nöbet `npm run test:file` ile koşar (yalnız S-P17-1 testleri, `-t`), dosya geri yazılır. Derlenmeyen mutant sayılmaz (önce tsc).
Karne: `tools/nobet/p17-sema-mutasyon-karnesi.txt`.
Kullanım: python3 tools/nobet/p17_sema_mutasyon.py <Server kökü> [mutant-adı ...]
⚠ Server tam süit kilidi (`~/sk-data/log/server-tam-suit.lock`) çağıranın elinde olmalı; koşarken bu dosyalarda düzenleme yapma."""
import os, subprocess, sys

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
SEMA = 'src/features/sk-train/train.schema.ts'
EN = 'src/content/sk/i18n/en/train.json'
TR = 'src/content/sk/i18n/tr/train.json'
MAN = 'src/content/sk/index.json'
NOBET = ['tests/sk/sk-train-k.test.ts', 'tests/sk/sk-train-etiket.test.ts', '-t', 'S-P17-1|onay 248']

# (ad, dosya, çapa, mutant)
MUTANTLAR = [
    ('m01-ziyaret-yok-nedeni-dusar', SEMA, "[...BOLGE_RET_NEDENLERI, 'ZIYARET_YOK'] as const", '[...BOLGE_RET_NEDENLERI] as const'),
    ('m02-okuma-istege-bagli', SEMA, 'okuma: z.enum(KABUL_RET_OKUMALARI) })\n  .strict();', 'okuma: z.enum(KABUL_RET_OKUMALARI).optional() })\n  .strict();'),
    ('m03-karar-strict-degil', SEMA, "okuma: z.enum(KABUL_RET_OKUMALARI) })\n  .strict();\nexport type KabulRetKarari", "okuma: z.enum(KABUL_RET_OKUMALARI) })\n  .passthrough();\nexport type KabulRetKarari"),
    ('m04-fitil-ust-siniri-yok', SEMA, 'fitil: z.number().finite().min(0).max(1).nullable(),\n    govde1', 'fitil: z.number().finite().min(0).nullable(),\n    govde1'),
    ('m05-ziyaret-sifir-kabul', SEMA, 'ziyaret: z.number().int().min(1),', 'ziyaret: z.number().int().min(0),'),
    ('m06-gorunur-okuma-null', SEMA, "okuma: z.enum(KABUL_RET_OKUMALARI),\n          ol: KabulRetOlcuSemasi,", "okuma: z.enum(KABUL_RET_OKUMALARI).nullable(),\n          ol: KabulRetOlcuSemasi,"),
    ('m07-kayit-bekleniyor-istege-bagli', SEMA, 'kayitBekleniyor: z.boolean(),\n    /**\n     * Orkestra 11-07 Q3', 'kayitBekleniyor: z.boolean().optional(),\n    /**\n     * Orkestra 11-07 Q3'),
    ('m08-tur-karnesi-puan-sayi', SEMA, '    cumle: z.array(CumleSatiriSemasi).nullable(),\n    puan: z.null(),\n  })\n  .strict();\nexport type KabulRetTurKarnesi',
     '    cumle: z.array(CumleSatiriSemasi).nullable(),\n    puan: z.number().nullable(),\n  })\n  .strict();\nexport type KabulRetTurKarnesi'),
    ('m09-ders-karnesi-n-alti-uc', SEMA, 'n: z.number().int().min(3) }).strict().nullable(),', 'n: z.number().int().min(0) }).strict().nullable(),'),
    ('m10-tr-yer-tutucu-kaybi', TR, '"p17.olay.flat": "{{p1}}: {{p2}} mumda tepki yok."', '"p17.olay.flat": "{{p1}}: 6 mumda tepki yok."'),
    ('m11-onayli-satir-deftere-doner', MAN, '"onaysiz": {\n   "tr": []', '"onaysiz": {\n   "tr": [\n    "train:p17.yuva"\n   ]'),
    ('m12-ret-anahtari-eksik', EN, ',\n "p17.ret.ZIYARET_YOK": "Price has not been here in 5 days. Mark a level it visited."', ''),
    ('m13-ortak-soz-kopyasi', EN, '"p17.kart.acik": "OPEN ZONES"', '"p17.kart.acik": "SCORED"'),
    ('m14-durum-sozu-p04', EN, '"p17.durum.held": "TURNED"', '"p17.durum.held": "HELD"'),
    ('m16-onizleme-sorgu-birlikte-degil', SEMA, "  .refine((q) => (q.a === undefined) === (q.b === undefined) && (q.a === undefined) === (q.dokunus === undefined), { message: 'a, b ve dokunus birlikte' });", "  .refine(() => true, { message: 'a, b ve dokunus birlikte' });"),
    ('m17-taslak-ret-kilit-nedeni-kabul', SEMA, "        ret: z.enum(KABUL_RET_RET_NEDENLERI).nullable(),", "        ret: z.enum([...KABUL_RET_RET_NEDENLERI, 'OFFLINE']).nullable(),"),
    ('m18-onizleme-serbest-istege-bagli', SEMA, "    serbest: z.number().int().min(0),\n    taslak: z", "    serbest: z.number().int().min(0).optional(),\n    taslak: z"),
    ('m19-gorunur-atr-istege-bagli', SEMA, "    atr: fiyat.nullable(),\n    turYeri: TurYeriSemasi.nullable(),\n    canli: z.object({ fiyat, zamanMs: ms }).strict().nullable(),\n  })\n  .strict();\nexport type KabulRetGorunurDurum", "    atr: fiyat.nullable().optional(),\n    turYeri: TurYeriSemasi.nullable(),\n    canli: z.object({ fiyat, zamanMs: ms }).strict().nullable(),\n  })\n  .strict();\nexport type KabulRetGorunurDurum"),
    ('m20-sayac-serbest-yok', SEMA, "dogru: z.number().int().min(0), serbest: z.number().int().min(0) }).strict(),\n    /** Orkestra 11-07 Q2", "dogru: z.number().int().min(0) }).strict(),\n    /** Orkestra 11-07 Q2"),
    ('m21-kilit-sozu-eksik', EN, '"p17.kilit.HAZIR_DEGIL": "Waiting for {{p1}} closed candles and ATR.",\n', ''),
    ('m22-onayli-bayt-degisir', TR, '"p17.ret.FIYATA_YAKIN": "Canlı fiyata çok yakın. En az {{p1}} ATR boşluk bırak."', '"p17.ret.FIYATA_YAKIN": "Fiyata çok yakın. {{p1}} ATR boşluk bırak."'),
    ('m15-void-no-score', EN, 'no trade record for its touch. VOID, no points."', 'no trade record for its touch. VOID, no score."'),
]


def kos() -> bool:
    r = subprocess.run(['npm', 'run', '-s', 'test:file', '--', *NOBET], capture_output=True, text=True)
    return r.returncode != 0


def derlenir() -> bool:
    return subprocess.run(['npx', 'tsc', '--noEmit', '-p', '.'], capture_output=True).returncode == 0


def main() -> int:
    os.chdir(KOK)
    if kos():
        print('TABAN KIRMIZI — mutasyon koşulmadı')
        return 1
    sonuc = []
    for ad, dosya, capa, mutant in MUTANTLAR:
        if SEC and ad not in SEC:
            continue
        asil = open(dosya, encoding='utf-8').read()
        if asil.count(capa) != 1:
            print(f'{ad}\tÇAPA {asil.count(capa)}', flush=True)
            sonuc.append(False)
            continue
        try:
            open(dosya, 'w', encoding='utf-8').write(asil.replace(capa, mutant, 1))
            if dosya.endswith('.ts') and not derlenir():
                print(f'{ad}\tDERLENMEDİ (sayılmaz)', flush=True)
                continue
            olu = kos()
        finally:
            open(dosya, 'w', encoding='utf-8').write(asil)
        print(f"{ad}\t{'ÖLDÜ' if olu else 'YAŞADI'}", flush=True)
        sonuc.append(olu)
    print(f'öldü {sum(sonuc)} / {len(sonuc)}')
    return 0 if sonuc and all(sonuc) else 1


if __name__ == '__main__':
    sys.exit(main())
