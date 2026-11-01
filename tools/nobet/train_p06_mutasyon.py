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
TR = ['tests/sk/sk-train-tpsl-gorunur.test.ts']
SCH = SM

MUTANTLAR = [
    # (ad, dosya, çapa, mutant, hedef testler) — cümle (pilot cumle P06:605-635)
    # m01 ilk koşuda DERLENMEDİ (`'now'` dalı tür daralmasıyla ölü kod) → önde kuralı fark işaretine indirilir (berabere farkı > 0).
    ('m01-onde-yonu', SC, "if (r.onde === 'spread') {", "if (r.fark > 0) {", T),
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
    # S4 parça zili (olayZilleri)
    ('z01-parca-no-kayar', KY, 'const k = once + i + 1;', 'const k = once + i;', T),
    ('z02-an-yok', KY, "olay: `parca:${k}`,\n      anMs: f.t,", "olay: `parca:${k}`,", T),
    ('z03-fiyat-hanesi', KY, "p3: { tur: 'fiyat', deger: f.p, ondalik: 2 }", "p3: { tur: 'fiyat', deger: f.p, ondalik: 0 }", T),
    # z04 ilk koşuda sağ kaldı (test yalnız tam planı sınıyordu: dolum sayısı = toplam) → plan ortası beklentisi eklendi.
    ('z04-toplam-yanlis', KY, 'p2: sayi(s.n)', 'p2: sayi(s.B.fills.length)', T),
    ('z05-onceki-yok-1', KY, '?.B?.fills.length ?? 0;', '?.B?.fills.length ?? 1;', T),
    ('z06-kanca-yok', KY, '  olayZilleri: (_s, onceki, sonraki) => zamanaYaymaOlayZilleri(onceki, sonraki),\n', '', T + TD),
    ('z07-hepsi-yeniden', KY, 's.B.fills.slice(once).map', 's.B.fills.slice(0).map', T),
    ('z08-veri-yok', KY, "veri: { parca: String(k), toplamParca: String(s.n) },", "veri: { parca: String(k) },", T),
    # kurulum önizlemesi
    ('o01-varsayilan-ezer', KY, 'const plan = { ...varsayilan, ...q.data };', 'const plan = { ...q.data, ...varsayilan };', T),
    ('o02-dogrulama-yok', KY, "zamanaYaymaKalibi.dogrula(s, { ...plan, secim: 'spread' });", 'void 0;', T),
    ('o03-son-parca-kalan-yok', KY, 'const usd = k === plan.parca - 1 ? plan.tutar - spent : slice;', 'const usd = slice;', T),
    ('o04-hepsi-ucret', KY, 'ucret: { now: plan.tutar * fee, spread: spreadUcret }', 'ucret: { now: spreadUcret, spread: spreadUcret }', T),
    ('o05-bitis-bir-eksik', KY, 'bitisMs: b.simdiMs + plan.parca * aralikMs', 'bitisMs: b.simdiMs + (plan.parca - 1) * aralikMs', T),
    ('o06-canli-sembolsuz', KY, 'c && c.sembol === x && c.fiyat > 0', 'c && c.fiyat > 0', T),
    ('o07-sorgu-gevsek', SCH, "    aralik: z.string().min(1).optional(),\n  })\n  .strict();", "    aralik: z.string().min(1).optional(),\n  })\n  .strip();", T),
    ('o08-tutar-kesirli', SCH, '    tutar: z.coerce.number().int().positive().optional(),', '    tutar: z.coerce.number().positive().optional(),', T),
    ('o09-p01-sorgu-dogrulanmaz', KY, 'return p01Onizleme(b.sabitler, q.data, mumlar, canli, b.simdiMs);', 'return p01Onizleme(b.sabitler, b.sorgu as { tpAtr?: number; slAtr?: number }, mumlar, canli, b.simdiMs);', TR),
    ('o10-ucret-orani', KY, 'ucretOrani: fee,', 'ucretOrani: 0,', T),
    ('o11-parca-secenekleri', KY, "parcalar: liste('PARCALAR').map(Number)", "parcalar: liste('TUTARLAR').map(Number)", T),
    ('o12-kayit-onizleme-yok', KY, '  onizleme: zamanaYaymaOnizlemesi,\n', '', T + TD),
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
