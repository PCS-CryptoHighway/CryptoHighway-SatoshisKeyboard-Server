#!/usr/bin/env python3
"""Blok 542 · R3 S2 (KARAR 146) elle mutasyon: her mutant tek tek uygulanır, hedef test koşar, dosya geri yazılır.
Kullanım: python3 tools/nobet/train_542_mutasyon.py <Server-542 kökü> [mutant-adı ...]
Öldü = hedef test kırmızı (tsc derleme hatası ayrıca sayılır: 'DERLENMEDİ', öldü sayılmaz)."""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
TP = 'src/features/sk-train/kalip/tp-sl-tur.ts'
CA = 'src/features/sk-train/kalip/cagri.ts'
SS = 'src/features/sk-train/kalip/sinyal-seferi.ts'
SC = 'src/features/sk-train/train.schema.ts'
T = ['tests/sk/sk-train-gorunur-durum-542.test.ts']
TS = 'src/features/sk-train/tur.service.ts'
KY = 'src/features/sk-train/kalip.kayit.ts'
KT = ['tests/sk/sk-train-k.test.ts', '-t', 'Blok 542']

MUTANTLAR = [
    # (ad, dosya, çapa, mutant, hedef testler)
    ('m01-oran-esiksiz', TP, 'oran: d.ratio / TH,', 'oran: d.ratio,', T),
    ('m02-esik-yarim', TP, 'esikteMi: d.ratio >= TH,', 'esikteMi: d.ratio >= TH / 2,', T),
    ('m03-ust-ters', TP, 'ust: d === ust }', 'ust: d !== ust }', T),
    ('m04-bayat-fiyat-gecer', TP, '  if (!g.canliTaze) return null\n', '  if (!g.canliTaze && Object.keys(g.mumlar).length < 0) return null\n', T),
    ('m05-olcum-yoksa-atla', TP, "    if (!d) return null\n    olcumler[sym] = d", "    if (!d) continue\n    olcumler[sym] = d", T),
    ('m06-yon-ters', TP, "yon: d.dir > 0 ? 'LONG' : 'SHORT', esikteMi", "yon: d.dir < 0 ? 'LONG' : 'SHORT', esikteMi", T),
    ('m07-kirilim-hali-yok', CA, "const hal: P03IzlemeHali = bekleyen ? 'kirilim'", "const hal: P03IzlemeHali = bekleyen && p < 0 ? 'kirilim'", T),
    ('m08-disarida-once', CA, "const hal: P03IzlemeHali = bekleyen ?", "const hal: P03IzlemeHali = disari !== null ? 'disarida' : bekleyen ?", T),
    ('m09-aralik-tazeligi-yok', CA, ' || !aralikTazeMi(sabitler, a, f.zamanMs)) return null', ') return null', T),
    ('m10-fiyat-tazeligi-yok', CA, " || !canliTazeMi(f, g.simdiMs, g.tazeMs) || !a", " || !a", T),
    ('m11-yuzde-paydasi', CA, 'yuzde: ((a.ust - p) / p) * 100', 'yuzde: ((a.ust - p) / a.ust) * 100', T),
    ('m12-olay-yalniz-kirilim', CA, 'olayMumuMs: olay ? olay.kirilimMumMs : null', 'olayMumuMs: bekleyen ? bekleyen.kirilimMumMs : null', T),
    ('m13-disari-yon-hep', CA, "disariYon: hal === 'disarida' ? disari : null", 'disariYon: disari', T),
    ('m14-puanlanan-sifir', CA, 'puanlanan: puanlanan ? puanlanan.durumVerisi.sonraki : null', 'puanlanan: puanlanan ? 0 : null', T),
    ('m15-degisim-sifira-bolum', SS, 'degisimYuzde: start > 0 ? (cur / start - 1) * 100 : null,', 'degisimYuzde: (cur / start - 1) * 100,', T),
    ('m16-olcer-alani-istege-bagli', SC, 'p05Olcer: z.array(P05OlcerSatiriSemasi).nullable(),', 'p05Olcer: z.array(P05OlcerSatiriSemasi).nullable().optional(),', T),
    ('m17-olcer-satiri-gevsek', SC, "    ust: z.boolean(),\n  })\n  .strict();", "    ust: z.boolean(),\n  })\n  .passthrough();", T),
    ('m18-biten-seferde-olcer', SC, "p05Olcer: s.durum === 'ACIK' ? bekleme.p05Olcer : null", 'p05Olcer: bekleme.p05Olcer', T),
    ('m19-izleme-satiri-gevsek', SC, "    olayMumuMs: z.number().int().nonnegative().nullable(),\n  })\n  .strict();", "    olayMumuMs: z.number().int().nonnegative().nullable(),\n  })\n  .strip();", T),
    ('m20-bekleme-hep-bos', TS, "const o = s.durum === 'ACIK' ? this.oynanabilir(s.dersId) : null;", "const o = s.durum === 'BITTI' ? this.oynanabilir(s.dersId) : null;", KT),
    ('m21-p05-tazelik-yok', KY, 'canliTaze: canli.every((c) => c !== null)', 'canliTaze: true', KT),
    ('m22-p03-turlar-yok', KY, "turlar: b.turlar.filter((t) => t.kalip === 'cagri').map(", "turlar: b.turlar.filter((t) => t.kalip !== 'cagri').map(", KT),
    ('m23-p03-aralik-n', KY, 'b.kapanmisMumlar(x, c.aralik, c.n)', 'b.kapanmisMumlar(x, c.aralik, c.n + 1)', KT),
]


def kos(testler):
    r = subprocess.run(['bash', 'scripts/test-izole.sh'] + testler, cwd=KOK, capture_output=True, text=True)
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
