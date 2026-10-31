#!/usr/bin/env python3
"""Blok 542-c · P05 iz enIyiP (KARAR 146) elle mutasyon: her mutant tek tek uygulanır, hedef test koşar, dosya geri yazılır.
Kullanım: python3 tools/nobet/train_542c_mutasyon.py <Server-542 kökü> [mutant-adı ...]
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

T = ['tests/sk/sk-train-p05-eniyi-542c.test.ts']

MUTANTLAR = [
    # (ad, dosya, çapa, mutant, hedef testler)
    ('c01-baslangic-zirve', TP, 'isaret: i, zirve: i.zirve, izUc: i.flagP },', 'isaret: i, zirve: i.zirve, izUc: i.zirve },', T),
    ('c02-uc-yon-ters', TP, 'y > 0 ? Math.max(uc, f) : Math.min(uc, f))', 'y < 0 ? Math.max(uc, f) : Math.min(uc, f))', T),
    ('c03-uc-hep-max', TP, 'y > 0 ? Math.max(uc, f) : Math.min(uc, f))', 'Math.max(uc, f))', T),
    ('c04-isarette-izlenmez', TP, "    const zirveyeKat = (f: number) => { zirve = y > 0 ? Math.max(zirve, f) : Math.min(zirve, f); izUc = izUcuKat(y, izUc, f) }\n    // KARAR 42 d", "    const zirveyeKat = (f: number) => { zirve = y > 0 ? Math.max(zirve, f) : Math.min(zirve, f) }\n    // KARAR 42 d", T),
    ('c05-isaret-donusu-yazilmaz', TP, "durumVerisi: { ...d, zirve, izUc, yaklasik } }\n  },", "durumVerisi: { ...d, zirve, yaklasik } }\n  },", T),
    ('c06-pozisyonda-izlenmez', TP, 'const kat = (f: number) => { zirve = y > 0 ? Math.max(zirve, f) : Math.min(zirve, f); izUc = izUcuKat(y, izUc, f) }', 'const kat = (f: number) => { zirve = y > 0 ? Math.max(zirve, f) : Math.min(zirve, f) }', T),
    ('c07-pozisyon-donusu-yazilmaz', TP, 'durumVerisi: { ...d, zirve: r.zirve, izUc: r.izUc, yaklasik: r.yaklasik } }', 'durumVerisi: { ...d, zirve: r.zirve, yaklasik: r.yaklasik } }', T),
    ('c08-birakta-izlenmez', TP, "      const zirveyeKat = (f: number) => { zirve = y > 0 ? Math.max(zirve, f) : Math.min(zirve, f); izUc = izUcuKat(y, izUc, f) }", "      const zirveyeKat = (f: number) => { zirve = y > 0 ? Math.max(zirve, f) : Math.min(zirve, f) }", T),
    ('c09-birak-donusu-yazilmaz', TP, "durumVerisi: { ...d, enIyi, zirve, izUc, yaklasik } }", "durumVerisi: { ...d, enIyi, zirve, yaklasik } }", T),
    # c10 ilk koşuda sağ kaldı (vektörde karar fiyatı = aynı saniyenin işlenmiş örneği) → karar-fiyatı testi eklendi.
    ('c10-karar-fiyati-girmez', TP, 'const izUc = izUcuKat(i.dir, d.izUc, p)', 'const izUc = d.izUc', T),
    ('c11-gir-izUc-kaybolur', TP, 'adet: qty, bitisMs, zirve, izUc, p05: iz },', 'adet: qty, bitisMs, zirve, p05: iz },', T),
    ('c12-birak-izUc-kaybolur', TP, 'bitisMs, enIyi: p, zirve, izUc, p05: iz } }', 'bitisMs, enIyi: p, zirve, p05: iz } }', T),
    ('c13-bitmis-turda-dolu', TP, "const izUc = d.ders === 'P05' && acik && d.izUc !== undefined ? d.izUc : null", "const izUc = d.ders === 'P05' && d.izUc !== undefined ? d.izUc : null", T),
    ('c14-canli-yok-sayilir', TP, "const enIyiP = izUc === null ? null : canli && canli.sembol === d.sembol && canli.fiyat > 0 ? izUcuKat(d.yon, izUc, canli.fiyat)! : izUc", "const enIyiP = izUc", T),
    ('c15-canli-sembolsuz', TP, "canli && canli.sembol === d.sembol && canli.fiyat > 0 ?", "canli && canli.fiyat > 0 ?", T),
    ('c16-canli-ezer', TP, "? izUcuKat(d.yon, izUc, canli.fiyat)! : izUc", "? canli.fiyat : izUc", T),
    ('c17-sema-istege-bagli', SC, 'decP: fiyat.nullable(), enIyiP: fiyat.nullable() })', 'decP: fiyat.nullable(), enIyiP: fiyat.nullable().optional() })', T),
    ('c18-sema-negatif', SC, 'decP: fiyat.nullable(), enIyiP: fiyat.nullable() })', 'decP: fiyat.nullable(), enIyiP: z.number().nullable() })', T),
    ('c19-kayit-hep-acik', KY, "canli, tur.durum === 'BEKLIYOR' || tur.durum === 'ACIK'),", "canli, true),", T),
    ('c20-kayit-bekliyor-kapali', KY, "canli, tur.durum === 'BEKLIYOR' || tur.durum === 'ACIK'),", "canli, tur.durum === 'ACIK'),", T),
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
