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
TK = ['tests/sk/sk-train-k.test.ts']
TT = ['tests/sk/sk-train-tur.test.ts']
TE = ['tests/sk/sk-train-etiket.test.ts']

MUTANTLAR = [
    # (ad, dosya, çapa, mutant, hedef testler) — cümle (pilot cumle P06:605-635)
    # m01 ilk koşuda DERLENMEDİ (`'now'` dalı tür daralmasıyla ölü kod) → önde kuralı fark işaretine indirilir (berabere farkı > 0).
    ('m01-onde-yonu', SC, "if (onde === 'spread') {", "if (farkP1x > 0) {", T),
    ('m02-duz-yukselis-yok', SC, "satir('piyasaVerdi'), satir('duzYukseliste'));", "satir('piyasaVerdi'));", T),
    ('m03-hepsi-yumusatma-ters', SC, "satir(r.yumusatti ? 'yineYumusatti' : 'yumusatmadiDa')", "satir(r.yumusatti ? 'yumusatmadiDa' : 'yineYumusatti')", T),
    ('m04-berabere-yumusatma-ters', SC, "satir(r.yumusatti ? 'yumusatti' : 'yumusatmadi')", "satir(r.yumusatti ? 'yumusatmadi' : 'yumusatti')", T),
    ('m05-fark-isaretli', SC, "d('tutar', Math.abs(farkP1x), 2)", "d('tutar', farkP1x, 2)", T),
    ('m06-tutar-dolar', SC, "d('tutar', r.plan.tutar * 100, 0)", "d('tutar', r.plan.tutar, 0)", T),
    ('m07-ort-plan-karisik', SC, "{ aS: d('fiyat', B.ort, 2) }", "{ aS: d('fiyat', A.ort, 2) }", T),
    ('m08-enkotu-plan-karisik', SC, '{ wS: para(usdP1x(B.enKotu)) }', '{ wS: para(usdP1x(A.enKotu)) }', T),
    ('m09-ucret-isaret', SC, 'fA: para(-A.ucretP1x)', 'fA: para(A.ucretP1x)', T),
    ('m10-ucret-esik', SC, 'if (A.ucretP1x === B.ucretP1x)', 'if (Math.abs(A.ucretP1x - B.ucretP1x) <= 1)', T),
    ('m11-ucret-mutlak-yok', SC, 'if (A.ucretP1x === B.ucretP1x)', 'if (A.ucretP1x - B.ucretP1x <= 0)', T),
    ('m12-dolum-sayisi', SC, 'n: sayi(B.dolumSayisi)', 'n: sayi(A.dolumSayisi)', T),
    ('m13-secim-dali-ters', SC, 'else if (r.plan.secim === onde)', 'else if (r.plan.secim !== onde)', T),
    ('m14-fav-secim', SC, 'fav: planDegeri(onde)', 'fav: planDegeri(r.plan.secim)', T),
    ('m15-ders-yol-yok', SC, "out.push(satir('netOndeYok'), satir('dersYol'));", "out.push(satir('netOndeYok'));", T),
    ('m16-ucret-sonrasi-yok', SC, "out.push(satir('ucretSonrasi'));", 'out.push();', T),
    ('m17-hepsi-enkotu-yok', SC, "out.push(satir(r.yumusatti ? 'yineYumusatti' : 'yumusatmadiDa'), ...enKotuler);", "out.push(satir(r.yumusatti ? 'yineYumusatti' : 'yumusatmadiDa'));", T),
    ('m18-cent-kesme', SC, 'const usdP1x = (v: number) => Math.round(v * 100);', 'const usdP1x = (v: number) => Math.trunc(v * 100);', T),
    ('m19-not-eksik', SC, "return [satir('piyasaninVerdigi'), satir('genelHukumYok')];", "return [satir('piyasaninVerdigi')];", T),
    ('m20-plan-turu-metin', SC, "({ tur: 'plan', deger: p, ondalik: 0 })", "({ tur: 'metin', deger: p, ondalik: 0 })", T),
    # S-P06 d1: cümle/başlık farkı ve ücretleri defterden (DENETIM-INIS-P06b D1)
    ('m21-defter-fark-tek-net', SC, 'const farkP1x = r.planlar.spread.netP1x - r.planlar.now.netP1x;', 'const farkP1x = r.planlar.spread.netP1x;', T),
    ('m22-defter-esik-dahil-degil', SC, 'Math.abs(farkP1x) <= Math.round(r.berabereEsigi * 100)', 'Math.abs(farkP1x) < Math.round(r.berabereEsigi * 100)', T),
    ('m23-defter-esik-dolar', SC, 'Math.abs(farkP1x) <= Math.round(r.berabereEsigi * 100)', 'Math.abs(farkP1x) <= r.berabereEsigi', T),
    ('m24-defter-onde-ters', SC, "farkP1x > 0 ? 'spread' : 'now';", "farkP1x > 0 ? 'now' : 'spread';", T),
    ('m25-parcali-ucret-hepsi', SC, 'fS: para(-B.ucretP1x)', 'fS: para(-A.ucretP1x)', T),
    ('k18-baslik-pilot-float', KY, 'defterFarki: zamanaYaymaDefterFarki(sonuc),', 'defterFarki: { farkP1x: Math.round(sonuc.fark * 100), onde: sonuc.onde },', T + TD),
    ('k19-baslik-yok', KY, 'defterFarki: zamanaYaymaDefterFarki(sonuc), ', '', T + TD),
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
    ('k11-kayit-hep-acik', KY, "canli, tur.durum === 'ACIK', tur.kapandiMs ?? null),", 'canli, true, tur.kapandiMs ?? null),', T),
    ('k12-canli-gorunur-yok', KY, "tur.kapandiMs ?? null),\n  canliGorunur: true,", "tur.kapandiMs ?? null),", T + TD),
    ('k13-karne-cumle-yok', KY, 'cumle: zamanaYaymaCumleleri(sonuc)', 'cumle: null', T + TD),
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
    ('z06-kanca-yok', KY, ' : zamanaYaymaOlayZilleri(onceki, sonraki)),', ' : []),', T + TD),
    ('z07-hepsi-yeniden', KY, 's.B.fills.slice(once).map', 's.B.fills.slice(0).map', T),
    ('z08-veri-yok', KY, "veri: { parca: String(k), toplamParca: String(s.n) },", "veri: { parca: String(k) },", T),
    # kurulum önizlemesi
    ('o01-varsayilan-ezer', KY, 'const plan = { ...varsayilan, ...q.data };', 'const plan = { ...q.data, ...varsayilan };', T),
    ('o02-dogrulama-yok', KY, "zamanaYaymaKalibi.dogrula(s, { ...plan, secim: 'spread' });", 'void 0;', T),
    # o03 (son parça kalanı → slice) S-P06 d1'den beri EŞDEĞER: ücret dolum başına sente yuvarlı; ders seçeneklerinin
    # 12 bileşiminin hepsinde kalan ile slice aynı cent'e düşer → parça sayısı mutantıyla ikame.
    ('o03b-bir-parca-eksik', KY, 'for (let k = 0; k < plan.parca; k += 1) {\n    const usd = k === plan.parca - 1', 'for (let k = 0; k < plan.parca - 1; k += 1) {\n    const usd = k === plan.parca - 1', T),
    ('o04-hepsi-ucret', KY, 'ucret: { now: ucretP1x(plan.tutar) / 100, spread: spreadUcretP1x / 100 }', 'ucret: { now: spreadUcretP1x / 100, spread: spreadUcretP1x / 100 }', T),
    ('o13-ucret-kayan-nokta', KY, 'spreadUcretP1x += ucretP1x(usd);', 'spreadUcretP1x += usd * fee * 100;', T + TD),
    ('o14-ucret-kesme', KY, 'const ucretP1x = (usd: number) => Math.round(usd * fee * 100);', 'const ucretP1x = (usd: number) => Math.trunc(usd * fee * 100);', T),
    # S-P06 d2: turun gerçek kapanış anı (turBitisMs)
    ('d01-tur-bitis-plan', KY, '    turBitisMs: acik ? null : kapandiMs,\n', '    turBitisMs: acik ? null : d.endAt,\n', T + TD),
    ('d02-tur-bitis-acikta', KY, '    turBitisMs: acik ? null : kapandiMs,\n', '    turBitisMs: kapandiMs,\n', T),
    ('d03-kayit-kapanis-vermez', KY, "tur.durum === 'ACIK', tur.kapandiMs ?? null),", "tur.durum === 'ACIK', null),", T + TD),
    ('d04-db-kapandi-yok', 'src/features/sk-train/tur.service.ts', 'kapandiMs: t.kapandi === null ? null : t.kapandi.getTime(),', 'kapandiMs: null,', TD),
    ('d05-bellek-kapandi-yok', 'src/features/sk-train/kalip.arayuz.ts', '    tur.kapandiMs = this.ayar.saat()\n', '', T),
    ('d06-sema-gevsek', SCH, '    turBitisMs: ms.nullable(),', '    turBitisMs: ms.nullable().optional(),', T),
    # P06 kapanış Z1: kart süresi `yayma` (CFG_N × CFG_IV), `sure` null — iki kart yolu (dersler · Home)
    ('z01-sure-yaymada-da', 'src/features/sk-train/tur.service.ts', 'tanim.hedefTur === null || yayma !== null || turSuresi', 'tanim.hedefTur === null || turSuresi', TK),
    ('z02-yayma-gitmez', 'src/features/sk-train/tur.service.ts', '      yayma,\n', '      yayma: null,\n', TK + TT),
    ('z03-parca-sabiti', KY, "      return { parca: tamsayi(s, 'CFG_N'), aralik: metin(s, 'CFG_IV') };", "      return { parca: tamsayi(s, 'CFG_N') - 1, aralik: metin(s, 'CFG_IV') };", TK),
    ('z04-aralik-sabiti', KY, "      return { parca: tamsayi(s, 'CFG_N'), aralik: metin(s, 'CFG_IV') };", "      return { parca: tamsayi(s, 'CFG_N'), aralik: metin(s, 'KUR_MUM_IV') };", TK),
    ('z05-kayit-kancasiz', KY, "  kartYayma(s) {\n    try {\n      return { parca: tamsayi(s, 'CFG_N'), aralik: metin(s, 'CFG_IV') };\n    } catch {\n      return null;\n    }\n  },\n", '', TK),
    ('z06-anahtarsiz-aralik-gecer', KY, "  if (!(YAYMA_ARALIKLARI as readonly string[]).includes(y.aralik)) throw new RangeError(`train: kart yayma aralığı ${y.aralik}`);\n", '', TT),
    ('z07-home-sure-sizar', 'src/features/sk-train/ilerleme.service.ts', 't.hedefTur === null || k.kartYayma || k.kartTurSuresi', 't.hedefTur === null || k.kartTurSuresi', TK),
    ('z08-home-yayma-yok', 'src/features/sk-train/ilerleme.service.ts', '    yayma: kartYaymasi(trainKalipKaydi().find((k) => k.id === d.kalip), d.sabitler),\n', '    yayma: null,\n', TK),
    ('z09-anahtar-kumesi-eksik', SCH, "export const YAYMA_ARALIKLARI = ['1m', '1h', '4h', '1d'] as const;", "export const YAYMA_ARALIKLARI = ['1m', '1h', '1d'] as const;", TE),
    ('z10-sema-alansiz', SCH, '    yayma: z.object({ parca: z.number().int().min(1), aralik: z.enum(YAYMA_ARALIKLARI) }).strict().nullable(),\n', '', TT),
    ('o05-bitis-bir-eksik', KY, 'bitisMs: b.simdiMs + plan.parca * aralikMs', 'bitisMs: b.simdiMs + (plan.parca - 1) * aralikMs', T),
    ('o06-canli-sembolsuz', KY, 'c && c.sembol === x && c.fiyat > 0', 'c && c.fiyat > 0', T),
    ('o07-sorgu-gevsek', SCH, "    aralik: z.string().min(1).optional(),\n  })\n  .strict();", "    aralik: z.string().min(1).optional(),\n  })\n  .strip();", T),
    ('o08-tutar-kesirli', SCH, '    tutar: z.coerce.number().int().positive().optional(),\n    parca:', '    tutar: z.coerce.number().positive().optional(),\n    parca:', T),
    ('o09-p01-sorgu-dogrulanmaz', KY, 'return p01Onizleme(b.sabitler, q.data, mumlar, canli, b.simdiMs);', 'return p01Onizleme(b.sabitler, b.sorgu as { tpAtr?: number; slAtr?: number }, mumlar, canli, b.simdiMs);', TR),
    ('o10-ucret-orani', KY, 'ucretOrani: fee,', 'ucretOrani: 0,', T),
    ('o11-parca-secenekleri', KY, "parcalar: liste('PARCALAR').map(Number)", "parcalar: liste('TUTARLAR').map(Number)", T),
    ('o12-kayit-onizleme-yok', KY, ' : zamanaYaymaOnizlemesi(b)),', ' : (null as never)),', T + TD),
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
