#!/usr/bin/env python3
"""P08 KUYRUK #4 · `TasfiyeSonucSemasi` / `TasfiyeKarnesiSemasi` sözleşmesi ve kalıp bağı — elle mutasyon:
her mutant tek tek uygulanır, hedef testler izole DB'de (`scripts/test-izole.sh`) koşar, dosya geri yazılır.
Kullanım: python3 tools/nobet/train_p08_zod_mutasyon.py <Server kökü> [mutant-adı ...]"""
import os, subprocess, sys

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
S = 'src/features/sk-train/train.schema.ts'
T = 'src/features/sk-train/kalip/tasfiye.ts'
K = 'src/features/sk-train/kalip.kayit.ts'
Z = 'tests/sk/sk-train-kalip-p08.test.ts'
SV = 'tests/sk/sk-train-k.test.ts'

MUTANTLAR = [
    ('z01-kapanis-bagi-yok', T, 'sonuc: sozlesmeyle(TasfiyeSonucSemasi, { ...sonuc, seferSonu: seferSonu ?? null })', 'sonuc: { ...sonuc, seferSonu: seferSonu ?? null }', [Z]),
    ('z02-karne-bagi-yok', K, '  return sozlesmeyle(TasfiyeKarnesiSemasi, {\n    pozisyon:', '  return ({\n    pozisyon:', [Z]),
    ('z03-sonuc-gevsek', S, "    seferSonu: z.enum(['IFLAS', 'BITTI']).nullable(),\n  })\n  .strict();\nexport type TasfiyeSonucu", "    seferSonu: z.enum(['IFLAS', 'BITTI']).nullable(),\n  })\n  .passthrough();\nexport type TasfiyeSonucu", [Z]),
    ('z04-zod-ciktisi-doner', S, '  sema.parse(govde);\n  return govde;', '  return sema.parse(govde) as T;', [Z]),
    ('z05-puan-sayi', S, '    puan: z.null(),', '    puan: z.number().nullable(),', [Z]),
    ('z06-net-kesirli', S, '    ucretP1x: p1x.nonnegative(),\n    netP1x: p1x,', '    ucretP1x: p1x.nonnegative(),\n    netP1x: z.number(),', [Z]),
    ('z07-cumle-zorunlu', S, '    cumle: z.array(CumleSatiriSemasi).nullable(),\n    puan: z.null(),', '    cumle: z.array(CumleSatiriSemasi),\n    puan: z.null(),', [Z, SV]),
    ('z08-kapanis-serbest', S, "    kapanis: z.enum(['tasfiye', 'oyuncu']),", '    kapanis: z.string(),', [Z]),
    ('z09-izler-gevsek', S, "        tasfiyeFormulu: P08_KURAL_IZI, bakimOrani: P08_KURAL_IZI, tasfiyeDolumu: P08_KURAL_IZI, atr: P08_KURAL_IZI,\n      })\n      .strict(),", "        tasfiyeFormulu: P08_KURAL_IZI, bakimOrani: P08_KURAL_IZI, tasfiyeDolumu: P08_KURAL_IZI, atr: P08_KURAL_IZI,\n      })\n      .passthrough(),", [Z]),
    ('z10-karne-gevsek', S, "    puan: z.null(),\n  })\n  .strict();\nexport type TasfiyeKarnesi", "    puan: z.null(),\n  })\n  .passthrough();\nexport type TasfiyeKarnesi", [Z]),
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
