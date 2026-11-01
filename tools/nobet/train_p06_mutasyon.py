#!/usr/bin/env python3
"""S-P06 · zamana-yayma görünür durum + sonuç cümlesi (KARAR 146 · KARAR 10) elle mutasyon: her mutant tek tek uygulanır,
hedef test koşar, dosya geri yazılır.
Kullanım: python3 tools/nobet/train_p06_mutasyon.py <Server kökü> [mutant-adı ...]
Öldü = hedef test kırmızı (tsc derleme hatası ayrıca sayılır: 'DERLENMEDİ', öldü sayılmaz)."""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
SC = 'src/features/sk-train/sonuc.cumlesi.ts'
KY = 'src/features/sk-train/kalip.kayit.ts'
SM = 'src/features/sk-train/train.schema.ts'
T = ['tests/sk/sk-train-p06-gorunur.test.ts']
TD = ['tests/sk/sk-train-p06-db.test.ts']

MUTANTLAR = [
    # (ad, dosya, çapa, mutant, hedef testler) — cümle (pilot cumle P06:605-635)
    ('m01-onde-yonu', SC, "if (r.onde === 'spread') {", "if (r.onde === 'now') {", T),
    ('m02-duz-yukselis-yok', SC, "satir('piyasaVerdi'), satir('duzYukseliste'));", "satir('piyasaVerdi'));", T),
    ('m03-hepsi-yumusatma-ters', SC, "satir(r.yumusatti ? 'yineYumusatti' : 'yumusatmadiDa')", "satir(r.yumusatti ? 'yumusatmadiDa' : 'yineYumusatti')", T),
    ('m04-berabere-yumusatma-ters', SC, "satir(r.yumusatti ? 'yumusatti' : 'yumusatmadi')", "satir(r.yumusatti ? 'yumusatmadi' : 'yumusatti')", T),
    ('m05-fark-isaretli', SC, 'usdP1x(Math.abs(r.fark))', 'usdP1x(r.fark)', T),
    ('m06-tutar-dolar', SC, "d('tutar', r.plan.tutar * 100, 0)", "d('tutar', r.plan.tutar, 0)", T),
    ('m07-ort-plan-karisik', SC, "{ aS: d('fiyat', B.ort, 2) }", "{ aS: d('fiyat', A.ort, 2) }", T),
    ('m08-enkotu-plan-karisik', SC, '{ wS: para(usdP1x(B.enKotu)) }', '{ wS: para(usdP1x(A.enKotu)) }', T),
    ('m09-ucret-isaret', SC, 'fA: para(-usdP1x(A.ucret))', 'fA: para(usdP1x(A.ucret))', T),
    ('m10-ucret-esik', SC, 'Math.abs(A.ucret - B.ucret) < 0.005', 'Math.abs(A.ucret - B.ucret) < 0.006', T),
    ('m11-ucret-mutlak-yok', SC, 'Math.abs(A.ucret - B.ucret) < 0.005', '(A.ucret - B.ucret) < 0.005', T),
    ('m12-dolum-sayisi', SC, 'n: sayi(B.dolumSayisi)', 'n: sayi(A.dolumSayisi)', T),
    ('m13-secim-dali-ters', SC, 'else if (r.plan.secim === r.onde)', 'else if (r.plan.secim !== r.onde)', T),
    ('m14-fav-secim', SC, 'fav: planDegeri(r.onde)', 'fav: planDegeri(r.plan.secim)', T),
    ('m15-ders-yol-yok', SC, "out.push(satir('netOndeYok'), satir('dersYol'));", "out.push(satir('netOndeYok'));", T),
    ('m16-ucret-sonrasi-yok', SC, "out.push(satir('ucretSonrasi'));", 'out.push();', T),
    ('m17-hepsi-enkotu-yok', SC, "out.push(satir(r.yumusatti ? 'yineYumusatti' : 'yumusatmadiDa'), ...enKotuler);", "out.push(satir(r.yumusatti ? 'yineYumusatti' : 'yumusatmadiDa'));", T),
    ('m18-cent-kesme', SC, 'const usdP1x = (v: number) => Math.round(v * 100);', 'const usdP1x = (v: number) => Math.trunc(v * 100);', T),
    ('m19-not-eksik', SC, "return [satir('piyasaninVerdigi'), satir('genelHukumYok')];", "return [satir('piyasaninVerdigi')];", T),
    ('m20-plan-turu-metin', SC, "({ tur: 'plan', deger: p, ondalik: 0 })", "({ tur: 'metin', deger: p, ondalik: 0 })", T),
    # görünür durum (pilot kare 3; kalip.kayit)
    ('k01-canli-sembolsuz', KY, 'canli && canli.sembol === d.sym && canli.fiyat > 0', 'canli && canli.fiyat > 0', T),
    ('k02-bitmis-turda-canli', KY, 'const c = acik && canli &&', 'const c = canli &&', T),
    ('k03-deger-null-olmaz', KY, 'deger: c ? p.deger : null', 'deger: p.deger', T),
    ('k04-net-null-olmaz', KY, 'net: c ? p.net : null', 'net: p.net', T),
    ('k05-fark-null-olmaz', KY, 'fark: c ? a.fark : null', 'fark: a.fark', T),
    ('k06-dip-canlisiz', KY, 'dip: c ? Math.min(d.low, c.fiyat) : d.low', 'dip: d.low', T),
    ('k07-tepe-canlisiz', KY, 'tepe: c ? Math.max(d.high, c.fiyat) : d.high', 'tepe: d.high', T),
    ('k08-grafik-araligi', KY, "'1h': '5m'", "'1h': '15m'", T),
    ('k09-grafik-baslangic', KY, 'grafik: { aralik: grafik, baslangicMs: d.startAt }', 'grafik: { aralik: grafik, baslangicMs: a.planBitisMs }', T),
    ('k10-hepsi-dolum-yok', KY, 'now: [parcaAni(d.A.fill)]', 'now: []', T),
    ('k11-kayit-hep-acik', KY, "canli, tur.durum === 'ACIK'),", 'canli, true),', T),
    ('k12-canli-gorunur-yok', KY, "canli, tur.durum === 'ACIK'),\n  canliGorunur: true,", "canli, tur.durum === 'ACIK'),", T + TD),
    ('k13-karne-cumle-yok', KY, 'cumle: zamanaYaymaCumleleri(plan.sonuc as unknown as ZamanaYaymaSonucu)', 'cumle: null', T + TD),
    ('k14-karne-not-yok', KY, 'not: zamanaYaymaKarneNotu(), ', '', T + TD),
    ('k15-canli-alani-yok', KY, 'baslangicMs: d.startAt },\n    canli: c ? { fiyat: c.fiyat, zamanMs: c.zamanMs } : null', 'baslangicMs: d.startAt },\n    canli: null', T),
    ('k16-sira-parca-ms', KY, 'siradakiParcaMs: a.siradakiParcaMs,', 'siradakiParcaMs: a.planBitisMs,', T),
    ('k17-parca-sayisi', KY, 'parca: a.parca, toplamParca', 'parca: a.toplamParca, toplamParca', T),
    # şema (KARAR 146 sözleşmesi)
    ('s01-secim-serbest', SM, 'secim: z.enum(IKI_PLAN) })', 'secim: z.string() })', T),
    ('s02-fark-istege-bagli', SM, 'fark: dolar.nullable(),', 'fark: dolar.nullable().optional(),', T),
    ('s03-grafik-serbest', SM, 'aralik: z.enum(KOSU_GRAFIGI_ARALIKLARI), baslangicMs: ms', 'aralik: z.string(), baslangicMs: ms', T),
    ('s04-sema-gevsek', SM, '  .strict();\nexport type ZamanaYaymaGorunurDurum ', '  .passthrough();\nexport type ZamanaYaymaGorunurDurum ', T),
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
