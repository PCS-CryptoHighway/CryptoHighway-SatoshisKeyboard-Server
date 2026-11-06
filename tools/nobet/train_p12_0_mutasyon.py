#!/usr/bin/env python3
"""S-P12-0 · izleme kaydı + motor (`izleme.ts` · `kalip.arayuz.ts` bellek ikizi · `tur.service.ts` izleme yolu · `mum.service.ts` ayrı grup)
— elle mutasyon: her mutant tek tek uygulanır, `tests/sk/sk-train-izleme.test.ts` koşar, dosya geri yazılır.
Kullanım: python3 tools/nobet/train_p12_0_mutasyon.py <Server kökü> [mutant-adı ...]
Öldü = hedef test kırmızı (tsc derleme hatası ayrıca: 'DERLENMEDİ', öldü sayılmaz).
⚠ Paylaşılan test DB'sinde koşar (sıfırlama YOK; tablo `migrate deploy` ile var): çağıran Server tam süit kilidini
(`~/sk-data/log/server-tam-suit.lock`) önce ALIR; orkestra SESSİZLİĞİ sırasında KOŞMA."""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
TS = 'src/features/sk-train/tur.service.ts'
MS = 'src/features/sk-train/mum.service.ts'
KA = 'src/features/sk-train/kalip.arayuz.ts'
IZ = 'src/features/sk-train/izleme.ts'
T = ['tests/sk/sk-train-izleme.test.ts']

MUTANTLAR = [
    # (ad, dosya, çapa, mutant)
    ('m01-yaz-izleme-yok', TS, "    if (b.terminal && b.durum === 'KAPANDI' && b.izlemeAc) {", "    if (b.terminal && b.durum === 'KAPANDI' && b.izlemeAc && b.netP1x === null) {"),
    ('m02-coz-kosulsuz', TS, "        where: { id: z.id, durum: 'IZLENIYOR' },\n        data: { durum: sonra,", "        where: { id: z.id },\n        data: { durum: sonra,"),
    ('m03-coz-karne-yok', TS, "        await this.karneYaz(tx, t, sefer, sefer.durum);\n      }\n      return true;", "        void t;\n      }\n      return true;"),
    ('m04-karne-izlemesiz', TS, "      const izlemeler = kalip.izlemeDersi?.(sefer.dersId) ? await this.karneIzlemeleri(db, sefer.id) : null;", "      const izlemeler = null as KarneIzlemesi[] | null;"),
    ('m05-grup-ortak', MS, " + (tur.izleme ? '|izleme' : '')", ''),
    ('m06-saat-kilit-disi', TS, "        if (kalip.kararAniKilitte(dersId)) simdi = this.o.saat();", "        if (kalip.kararAniKilitte(dersId)) void dersId;"),
    ('m07-t1-dahil', IZ, "    if (x.openTime <= kayit.t1Ms) continue;", "    if (x.openTime < kayit.t1Ms) continue;"),
    ('m08-canli-kanit', IZ, "const islemMi = (m: Mum): m is Islem => (m as Partial<Islem>).ornek === 'gecmis-aggTrades' && Number.isSafeInteger((m as Partial<Islem>).sira);", "const islemMi = (m: Mum): m is Islem => (m as Partial<Islem>).ornek !== undefined;"),
    ('m09-ayni-ms-sirasiz', IZ, 'a.openTime - b.openTime || a.sira - b.sira', 'a.openTime - b.openTime'),
    ('m10-void-yolu-yok', MS, "        await this.servis.izlemeVoidEt(turId, VOID_NEDENI, ayrinti, simdi);", "        return;"),
    ('m11-imlec-ilerlemez', TS, "      if (son > imlec) {", "      if (son < imlec) {"),
    ('m12-bellek-izleme-yok', KA, "      if (adim.izlemeAc) {\n        const z = adim.izlemeAc", "      if (adim.izlemeAc && adim.netP1x === null) {\n        const z = adim.izlemeAc"),
    ('m13-bellek-tek-gecis-yok', KA, "    if (z.durum !== 'IZLENIYOR') return z\n    const simdi", "    const simdi"),
    ('m14-db-adim-dogrulama-yok', TS, "  if (adim.izlemeAc && (adim.durum !== 'KAPANDI' || adim.durum === b.durum)) throw new RangeError('train: izleme yalnız KAPANDI geçişinde açılır');\n", ''),
    ('m15-bellek-adim-dogrulama-yok', KA, "    if (adim.izlemeAc && (adim.durum !== 'KAPANDI' || adim.durum === onceki)) throw new RangeError('train: izleme yalnız KAPANDI geçişinde açılır')\n", ''),
    # m16: kilitsiz çözüm — c18a99b8 tabanında yarışa bağlı test onu ıskaladı (16/17) → yarışsız kilit testi eklendi (D «çözüm sefer kilidini bekler»)
    ('m16-coz-kilitsiz', TS, "      await this.kilitle(tx, z.seferId);\n      const r = await tx.skTrainIzleme.updateMany", "      const r = await tx.skTrainIzleme.updateMany"),
    # m17 ilk biçimi (koşula `|| ACIK`) DERLENMEDİ (karneYaz durum tipi) → derlenen eşdeğeri: açık seferde de karne yazımı
    ('m17-coz-sefer-acikta-karne', TS, "        await this.karneYaz(tx, t, sefer, sefer.durum);\n      }\n      return true;", "        await this.karneYaz(tx, t, sefer, sefer.durum);\n      } else await this.karneYaz(tx, await tx.skTrainTur.findUniqueOrThrow({ where: { id: z.turId } }), sefer, 'BITTI');\n      return true;"),
]


def kos():
    r = subprocess.run(['./node_modules/.bin/dotenv', '-e', '.env.test', '--', 'node', './node_modules/jest/bin/jest.js', '--verbose=false'] + T,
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
