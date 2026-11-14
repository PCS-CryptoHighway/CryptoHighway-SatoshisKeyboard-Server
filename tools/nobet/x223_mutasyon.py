#!/usr/bin/env python3
"""X223 · P18 nöbeti oluşan pencere ölçüsü (`p18Izleme[].pencere`) — mutasyon. X80 deseni: her mutant tek çapayı değiştirir,
hedef testler izole DB'de koşar; ÖLDÜ yalnız «Tests: n failed» ile (derlenmeyen mutant KOŞU HATASI).
Hedef: sk-x223-p18-pencere + sk-train-p18-olusan + sk-train-k (saf; tam süit değil → kilit alınmaz).
Kullanım: python3 tools/nobet/x223_mutasyon.py <Server kökü> [ön ek ...]"""
import os, re, subprocess, sys, time

KOK = sys.argv[1]
SEC = sys.argv[2:]
OK = 'src/features/sk-train/p18.okuma.ts'
SC = 'src/features/sk-train/train.schema.ts'
KK = 'src/features/sk-train/kalip.kayit.ts'
TESTLER = ['tests/sk/sk-x223-p18-pencere.test.ts', 'tests/sk/sk-train-p18-olusan.test.ts', 'tests/sk/sk-train-k.test.ts']
MUTANTLAR = [
    ('p01-olusan-dahil-degil', OK, '  dakikalar.push(olusan)\n', ''),
    ('p02-delik-atlanir', OK, '    if (!m) return null\n    dakikalar.push(m)\n', '    if (!m) continue\n    dakikalar.push(m)\n'),
    ('p03-olusan-yokken-sifir', OK, '  if (!olusan) return null\n  const W = olusan.acilisMs - (olusan.acilisMs % c.winMs)\n  const bul = new Map(kapanmis.map((m) => [m.acilisMs, m]))\n  const dakikalar', '  if (!olusan) return { W: 0, dX: 0, pX: null, alinan: 0, satilan: 0 }\n  const W = olusan.acilisMs - (olusan.acilisMs % c.winMs)\n  const bul = new Map(kapanmis.map((m) => [m.acilisMs, m]))\n  const dakikalar'),
    ('p04-hacim-sifir-nan', OK, '  const dX = v > 0 ? (alinan - satilan) / v : 0\n', '  const dX = (alinan - satilan) / v\n'),
    ('p05-dX-ters', OK, '  const dX = v > 0 ? (alinan - satilan) / v : 0\n', '  const dX = v > 0 ? (satilan - alinan) / v : 0\n'),
    ('p06-pX-olusan-acilisi', OK, '  const ilkO = Number(dakikalar[0]!.o)\n', '  const ilkO = Number(olusan.o)\n'),
    ('p07-pX-atrsiz-sifir', OK, '  const pX = atr != null && atr > 0 ? (sonC - ilkO) / atr : null\n', '  const pX = atr != null && atr > 0 ? (sonC - ilkO) / atr : 0\n'),
    ('p08-negatif-kapisi-yok', OK, '    if (!(a >= 0) || !(s >= 0)) return null\n', ''),
    ('p09-satilan-hacim', OK, '    const s = Number(m.hacim) - a\n', '    const s = Number(m.hacim)\n'),
    ('p10-W-kayar', OK, '  const W = olusan.acilisMs - (olusan.acilisMs % c.winMs)\n  const bul = new Map(kapanmis.map((m) => [m.acilisMs, m]))\n  const dakikalar', '  const W = olusan.acilisMs - (olusan.acilisMs % c.winMs) + c.iv1Ms\n  const bul = new Map(kapanmis.map((m) => [m.acilisMs, m]))\n  const dakikalar'),
    ('p11-hacim-alinan', OK, '  return { W, dX, pX, alinan, satilan, hacim: v }\n', '  return { W, dX, pX, alinan, satilan, hacim: alinan }\n'),
    ('s04-hacim-istege-bagli', SC, '    hacim: z.number().finite().nonnegative(),\n  })\n  .strict();\n\n/**\n * S-P18-1', '    hacim: z.number().finite().nonnegative().optional(),\n  })\n  .strict();\n\n/**\n * S-P18-1'),
    ('k01-nobet-hep-null', KK, '          pencere: akisOlusanPenceresi(c, m1 ?? [], ol, p?.atr ?? null),\n', '          pencere: null,\n'),
    ('k02-nobet-atrsiz', KK, '          pencere: akisOlusanPenceresi(c, m1 ?? [], ol, p?.atr ?? null),\n', '          pencere: akisOlusanPenceresi(c, m1 ?? [], ol, null),\n'),
    ('s01-sema-strict-degil', SC, "    satilan: z.number().finite().nonnegative(),\n  })\n  .strict();\n\n/**\n * S-P18-1", "    satilan: z.number().finite().nonnegative(),\n  })\n  .passthrough();\n\n/**\n * S-P18-1"),
    ('s02-pencere-istege-bagli', SC, '    pencere: AkisOlusanPenceresiSemasi.nullable(),\n', '    pencere: AkisOlusanPenceresiSemasi.nullable().optional(),\n'),
    ('s03-dX-sinirsiz', SC, "  .object({\n    W: akisMs,\n    dX: z.number().finite().min(-1).max(1),\n    pX: z.number().finite().nullable(),", "  .object({\n    W: akisMs,\n    dX: z.number().finite(),\n    pX: z.number().finite().nullable(),"),
]


def kos():
    r = subprocess.run(['bash', 'scripts/test-izole.sh'] + TESTLER, cwd=KOK, capture_output=True, text=True, env=dict(os.environ))
    cikti = r.stdout + r.stderr
    if r.returncode != 0 and not re.search(r'^Tests:\s+\d+ failed', cikti, re.M):
        return None, cikti[-1500:]
    return r.returncode, cikti[-1500:]


sonuc = []
for ad, dosya, capa, mutant in MUTANTLAR:
    if SEC and not any(ad.startswith(x) for x in SEC):
        continue
    yol = os.path.join(KOK, dosya)
    asil = open(yol, encoding='utf-8').read()
    if asil.count(capa) != 1:
        sonuc.append((ad, f'ÇAPA {asil.count(capa)}'))
        print(ad, 'ÇAPA', asil.count(capa), flush=True)
        continue
    bas = time.time()
    try:
        open(yol, 'w', encoding='utf-8').write(asil.replace(capa, mutant))
        rc, cikti = kos()
        hk = 'KOŞU HATASI' if rc is None else ('ÖLDÜ' if rc != 0 else 'SAĞ KALDI')
        print(ad, hk, f'{time.time() - bas:.0f}s', flush=True)
        if rc is None:
            print(cikti, flush=True)
        sonuc.append((ad, hk))
    finally:
        open(yol, 'w', encoding='utf-8').write(asil)
print('---')
for ad, hk in sonuc:
    print(f'{ad}\t{hk}')
print('öldü', sum(1 for _, h in sonuc if h == 'ÖLDÜ'), '/', len(sonuc))
