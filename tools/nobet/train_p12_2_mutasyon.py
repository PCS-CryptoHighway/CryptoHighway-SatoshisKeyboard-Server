#!/usr/bin/env python3
"""S-P12-2 · P12 kalıbı (`kalip/tp-sl-tur.ts` P12 dalı · `kalip.kayit.ts` tpSlEki P12 · `sonuc.cumlesi.ts` p12Cumleleri · `ilerleme.service.ts`
ayna bağı) — elle mutasyon: her mutant tek tek uygulanır, `tests/sk/sk-train-kalip-p12.test.ts` + `sk-train-p12-db.test.ts` koşar, dosya geri yazılır.
Kullanım: python3 tools/nobet/train_p12_2_mutasyon.py <Server kökü> [mutant-adı ...]   (env: SK_ENV_TEST = .env.test yolu, yoksa <kök>/.env.test)
Öldü = hedef test kırmızı (tsc derleme hatası ayrıca: 'DERLENMEDİ', öldü sayılmaz).
⚠ Paylaşılan test DB'sinde koşar (sıfırlama YOK; tablo `migrate deploy` ile var): çağıran Server tam süit kilidini
(`~/sk-data/log/server-tam-suit.lock`) önce ALIR; orkestra SESSİZLİĞİ sırasında KOŞMA. Koşarken hedef dosyaları düzenleme (geri yazım ezer)."""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
ENV = os.environ.get('SK_ENV_TEST', '.env.test')
TT = 'src/features/sk-train/kalip/tp-sl-tur.ts'
KK = 'src/features/sk-train/kalip.kayit.ts'
SC = 'src/features/sk-train/sonuc.cumlesi.ts'
IL = 'src/features/sk-train/ilerleme.service.ts'
T = ['tests/sk/sk-train-kalip-p12.test.ts', 'tests/sk/sk-train-p12-db.test.ts']

MUTANTLAR = [
    # (ad, dosya, çapa, mutant)
    ('m01-hand-kurali-yok', TT, "      if (d.kapatIstegiMs != null && t >= d.kapatIstegiMs) return bitti('HAND', p, k, 'ornek', t)\n", ''),
    ('m02-hand-T-buyuk', TT, "t >= d.kapatIstegiMs) return bitti('HAND'", "t > d.kapatIstegiMs) return bitti('HAND'"),
    ('m03-hand-seviyeden-once', TT, "      if (slOtesi(p)) return bitti('SL', p, k, 'ornek', t)\n", "      if (d.kapatIstegiMs != null && t >= d.kapatIstegiMs) return bitti('HAND', p, k, 'ornek', t)\n      if (slOtesi(p)) return bitti('SL', p, k, 'ornek', t)\n"),
    ('m04-hand-fiyati-giris', TT, "return bitti('HAND', p, k, 'ornek', t)", "return bitti('HAND', d.giris, k, 'ornek', t)"),
    ('m05-istek-mumu-void-yok', TT, "    if (d.kapatIstegiMs != null && m.closeTime >= d.kapatIstegiMs) return bos('istek-anini-kapsayan-mum', m)\n", ''),
    ('m06-islem-kaydi-sorusu-yok', TT, "  if (d.kapatIstegiMs != null && m.closeTime >= d.kapatIstegiMs && m.closeTime > d.girisMs) return true\n", ''),
    ('m07-izlemeAc-yok', TT, "      ...(elle ? { izlemeAc: { tp: d.tp, sl: d.sl, t1Ms: c.zamanMs } } : {}),\n", ''),
    ('m08-izlemeAc-her-kapanista', TT, "      ...(elle ? { izlemeAc:", "      ...(true ? { izlemeAc:"),
    ('m09-sonuc-izleme-yok', TT, "...(elle ? { kapatIstegiMs: d.kapatIstegiMs!, izleme: { tp: d.tp, sl: d.sl } } : {}),", "...(elle ? { kapatIstegiMs: d.kapatIstegiMs! } : {}),"),
    ('m10-ikinci-istek-yazar', TT, "  if (d.kapatIstegiMs != null) return { durum: 'ACIK', dolumlar: [], durumVerisi: d }\n", ''),
    ('m11-ic-karar-strict-yok', TT, "  if (!P12KapatKarariSemasi.safeParse(karar).success) gecersiz('P12 decision: { islem: \"kapat\" } only')\n", ''),
    ('m12-gorunur-istek-null', TT, "(d.kapatIstegiMs ?? null) : null,", "null : null,"),
    ('m13-dogrula-sabit-yok', TT, "      if (Math.abs(k.slAtr - kat.slAtr) > 1e-9 || Math.abs(k.tpAtr - kat.tpAtr) > 1e-9) gecersiz('P12 stop and TP are lesson constants', { tpAtr: k.tpAtr, slAtr: k.slAtr })\n", ''),
    ('m14-govde-strict-yok', TT, "export const P12OyuncuGovdesiSemasi = z.object({}).strict()", "export const P12OyuncuGovdesiSemasi = z.object({}).passthrough()"),
    ('m15-kazanc-sifir-dahil', TT, "  const W = satirlar.filter((y) => y.x.pnl > 0)", "  const W = satirlar.filter((y) => y.x.pnl >= 0)"),
    ('m16-oran-hw-sifir', TT, "oran: hw !== null && hw > 0 && hl !== null ? hl / hw : null", "oran: hw !== null && hl !== null ? hl / hw : null"),
    ('m17-bitti-void-dahil', TT, "  const bitti = (y: S) => sonra(y) === 'TP' || sonra(y) === 'SL'", "  const bitti = (y: S) => sonra(y) !== null"),
    ('m18-izleniyor-void-dahil', TT, "hwIzleniyor: say(HW, (y) => sonra(y) === null)", "hwIzleniyor: say(HW, (y) => sonra(y) !== 'TP' && sonra(y) !== 'SL')"),
    ('m19-kalan-sabit', TT, "kalan: Math.max(0, sayiSabiti(s, 'N') - n),", "kalan: sayiSabiti(s, 'N'),"),
    ('m20-izleme-eslesmesi-yok', TT, "    const z = izlemeler.find((y) => y.t1Ms === x.t1)", "    const z = izlemeler.find((y) => y.t1Ms === -1) ?? { t1Ms: 0, sonra: null, sonraMs: null }"),
    ('m21-plan-kat', TT, "  return { tpAtr: sayiSabiti(s, 'TP_KAT') * slAtr, slAtr }", "  return { tpAtr: sayiSabiti(s, 'TP_KAT') + slAtr, slAtr }"),
    ('m22-onizleme-plan-null', TT, "  const pl = c && olcum ? p12Plani(s, c.fiyat, olcum.atr) : null", "  const pl = c ? p12Plani(s, c.fiyat, olcum?.atr ?? 1) : null"),
    ('m23-kilitte-kapali', KK, "  kararAniKilitte: (dersId) => dersId === 'P12',", "  kararAniKilitte: (dersId) => dersId === 'P99',"),
    ('m24-izleme-dersi-kapali', KK, "  izlemeDersi: (dersId) => dersId === 'P12',", "  izlemeDersi: (dersId) => dersId === 'P99',"),
    ('m25-tek-acik-tur-p12-yok', KK, "dersId === 'P01' || dersId === 'P11' || dersId === 'P12' ? 'A round is already open' : null", "dersId === 'P01' || dersId === 'P11' ? 'A round is already open' : null"),
    ('m26-karar-gorunur-ic', KK, "k.ders === 'P12' ? {} : k),", "k.ders === 'P12' ? k : k),"),
    ('m27-cumle-bitti-disi', KK, "      return { ...k, cumle: g.durum === 'BITTI' && k.n > 0 ? p12Cumleleri(k) : null };", "      return { ...k, cumle: k.n > 0 ? p12Cumleleri(k) : null };"),
    ('m28-cumle-hepsi-kazanc-dali', SC, "  else if (s.w === s.n) out.push(satir('hepsiKazanc'", "  else if (s.w >= 0) out.push(satir('hepsiKazanc'"),
    ('m29-cumle-izleniyor-yok', SC, "    if (s.izleniyor) out.push(satir('train:p12.cumle.izleniyor', { p1: sayi(s.izleniyor) }));\n", ''),
    ('m30-cumle-oran-carpan', SC, "satir('oran', { k: d('kat', s.oran, 1) })", "satir('oran', { k: d('carpan', s.oran, 1) })"),
    ('m31-cumle-elle-kazanc-hep', SC, "    if (s.hwN) out.push(satir('elleKazancTp'", "    if (s.h) out.push(satir('elleKazancTp'"),
    ('m32-ayna-null', IL, "    kayipAynasi: kayipAynasi(seferler),", "    kayipAynasi: null,"),
    ('m33-ayna-ilk-biten', IL, "(b.bitti!.getTime() > a.bitti!.getTime() ? b : a)", "(b.bitti!.getTime() < a.bitti!.getTime() ? b : a)"),
    ('m35-kapi5-mumdan-sonra', KK, "      p12GovdeDogrula(b.karar);\n", ''),
    ('m34-ayna-suren-sefer', IL, "s.dersId === 'P12' && s.durum === 'BITTI' && s.bitti !== null", "s.dersId === 'P12' && s.karneJson !== null && (s.bitti !== null || s.durum === 'ACIK')"),
]


def kos():
    r = subprocess.run(['./node_modules/.bin/dotenv', '-e', ENV, '--', 'node', './node_modules/jest/bin/jest.js', '--verbose=false'] + T,
                       cwd=KOK, capture_output=True, text=True)
    return r.returncode, (r.stdout + r.stderr)[-1500:]


sonuc = []
for ad, dosya, capa, mutant in MUTANTLAR:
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
            rc, cikti = kos()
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
