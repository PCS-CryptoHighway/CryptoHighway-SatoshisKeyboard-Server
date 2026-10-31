#!/usr/bin/env python3
"""Blok 541 · R3-PLAN (c)+(g) elle mutasyon (536 kalıbı): her mutant tek tek uygulanır, hedef test koşar, dosya geri yazılır.
Blok 541-b (zil dili) mutantları `b`-önekli; yalnız onlar: `... b01-dil-push-cihazindan b02 ...`.
Kullanım: python3 tools/nobet/train_541_mutasyon.py <Server-541 kökü> [mutant-adı ...]
Öldü = hedef test kırmızı (tsc derleme hatası ayrıca sayılır: 'DERLENMEDİ', öldü sayılmaz).
Koşarken ağaç düzenlenmez (betik okuduğu hâli geri yazar)."""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
B = 'src/features/sk-train/kalip/bolge.ts'
TS = 'src/features/sk-train/tur.service.ts'
KY = 'src/features/sk-train/kalip.kayit.ts'
ZM = 'src/features/sk-train/zil.metni.ts'
BL = 'src/features/sk-train/bildirim.ts'
KS = 'src/features/market/klines.schema.ts'
KV = 'src/features/market/klines.service.ts'
T = ['tests/sk/sk-train-541-zil-klines.test.ts']

MUTANTLAR = [
    # (ad, dosya, çapa, mutant, hedef testler)
    # tekillik: (turId, bölge id, yeni durum)
    ('m01-tekillik-durumsuz', KY, "olay: `bolge:${z.id}:${st}`", "olay: `bolge:${z.id}`", T),
    ('m02-tekillik-tursuz', TS, "olay: `tur:${tur.id}:${o.olay}`,", "olay: `tur:${tur.id}:${o.olay}:${Math.random()}`,", T),
    ('m03-ayni-durum-gecis-verir', B, "    if (z.st === oSt) continue\n", "", T),
    ('m04-degdi-atlanir', B, "if (oSt === 'wait' && z.touchT !== undefined) out.push", "if (oSt === 'eval' && z.touchT !== undefined) out.push", T),
    # push kapısı: aksiyon yok → push yok
    ('m05-aksiyon-true', TS, "    aksiyon: false, // olay eylem istemez", "    aksiyon: true, // olay eylem istemez", T),
    ('m06-yalniz-terminalde', TS, "    // R3-PLAN (c): olay zilleri (terminal olmayan", "    if (!s.terminal) return;\n    // R3-PLAN (c): olay zilleri (terminal olmayan", T),
    ('m07-olay-ani-yok', TS, "await this.o.bildir(b, new Date(Math.min(o.anMs ?? simdi, simdi)));", "await this.o.bildir(b, an);", T),
    ('m08-eksik-metin-yazilir', ZM, "  return eksik ? null : metin;", "  return metin;", T),
    # d1 · K1: gelen kutusu yazım sırası = olay anı sırası (bölge sırası değil)
    ('m13-sira-bolge-sirasi', KY, "    }).sort((a, b) => (a.anMs ?? 0) - (b.anMs ?? 0));", "    });", T),
    # 541-b: zil dili = en son görülen cihazın dili (aksiyonsuz satır da); push kapısı aynen
    ('b01-dil-push-cihazindan', BL, "      const dil = dilOf(dilCihazi?.locale);", "      const dil = dilOf(cihaz?.locale);", T),
    ('b02-dil-hep-en', BL, "const dilOf = (locale: string | null | undefined): TrainDil => (locale?.toLowerCase().startsWith('tr') ? 'tr' : 'en');", "const dilOf = (_locale: string | null | undefined): TrainDil => 'en';", T),
    ('b03-dil-ilk-yerine-son-cihaz', BL, "then((c) => c[0] ?? null,", "then((c) => c[c.length - 1] ?? null,", T),
    ('b04-okuma-hatasi-satiri-duser', BL, "    const dilCihazi = await d.cihazlar(b.userId).then((c) => c[0] ?? null, (error) => {", "    const dilCihazi = await d.cihazlar(b.userId).then((c) => c[0] ?? null, (error) => {\n      throw error;", T),
    # b05/b06 ilk koşuda SAĞ KALDI (b05 eşdeğer; b06 eşdeğer DEĞİLDİ — d1 K1, b07): `cihaz = dilCihazi` push'u açmaz (karar zinciri `!b.aksiyon`/`!tercihVar` ile keser);
    # `locale: cihaz?.locale ?? …` TR cihazda yedekle aynı `tr-TR`yi verir. Gerçek davranışı vuran ikame:
    ('b05-aksiyonsuz-push', BL, "      if (!b.aksiyon) neden = 'aksiyon-degil';\n      else if", "      if", T),
    ('b06-saat-dilimi-push-cihazindan', BL, "          timezone: dilCihazi?.timezone ?? 'Etc/UTC',", "          timezone: cihaz?.timezone ?? 'Etc/UTC',", T),
    # d1 K1 (denetim): b06'nın özgün hâli eşdeğer DEĞİLDİ — fikstür tr-TR olduğundan yedek (`tr-TR`) aynı çıkıyordu; en-GB cihaz testi eklendi, geri kondu:
    ('b07-locale-push-cihazindan', BL, "          locale: dilCihazi?.locale ?? (dil === 'tr' ? 'tr-TR' : 'en-US'),", "          locale: cihaz?.locale ?? (dil === 'tr' ? 'tr-TR' : 'en-US'),", T),
    # startTime
    ('m09-anahtar-startsiz', KV, "${q.startTime === undefined ? '' : `:s${q.startTime}`}", "", T),
    ('m10-param-gitmez', KV, "...(q.startTime === undefined ? {} : { startTime: q.startTime }) }", "}", T),
    ('m11-coerce-bos-0', KS, "startTime: z\n    .string()\n    .regex(/^\\d{1,16}$/)\n    .transform(Number)\n    .pipe(z.number().int().min(0).max(Number.MAX_SAFE_INTEGER))", "startTime: z.coerce.number().int().min(0)", T),
    # m12 ilk koşuda SAĞ KALDI = eşdeğer mutant (yalnız regex gevşetildi; `.min(0)` -1'i yine reddetti). İki koruma birden:
    ('m12-negatif-kabul', KS, ".regex(/^\\d{1,16}$/)\n    .transform(Number)\n    .pipe(z.number().int().min(0)", ".regex(/^-?\\d{1,16}$/)\n    .transform(Number)\n    .pipe(z.number().int()", T),
]


def kos(testler):
    env = dict(os.environ)
    cmd = ['bash', 'scripts/test-izole.sh'] + testler  # hedef süit DB ister (gerçek bildir)
    r = subprocess.run(cmd, cwd=KOK, capture_output=True, text=True, env=env)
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
