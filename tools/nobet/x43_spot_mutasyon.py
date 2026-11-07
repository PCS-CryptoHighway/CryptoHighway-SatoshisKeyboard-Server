#!/usr/bin/env python3
"""X43 + X51 N1 + X52 elle mutasyon: ortak spot IP ağırlık kapısı (`market/spot.butce.ts`) + okuyucular (spot mum, P18 fark,
P16 API okuyucusu, P16 sunucu işi). Her mutant tek tek uygulanır, `tsc` ile derlenir (derlenmeyen ÖLDÜ sayılmaz), hedef
testler koşar, dosya geri yazılır.
Kullanım: python3 x43_spot_mutasyon.py <Server kökü (.env.test olan)> [mutant-adı ...]"""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
SB = 'src/features/market/spot.butce.ts'
MS = 'src/features/sk-train/mum.service.ts'
OK = 'src/features/sk-train/p16.okuma.ts'
SI = 'src/features/sk-train/sunucu.isleri.ts'
DR = 'src/features/sk-train/derinlik.ts'
HC = 'src/features/sk-train/hacim24.ts'
TEST = ['tests/sk/sk-train-spot-butce.test.ts', 'tests/sk/sk-train-p16-db.test.ts', 'tests/sk/sk-train-kalip-p16.test.ts', 'tests/sk/sk-train-fark-okuyucu.test.ts', 'tests/sk/sk-train-kalip-p07.test.ts', 'tests/sk/sk-train-p07-gorunur.test.ts']

MUTANTLAR = [
    ('s01-ayirma-beklemeyi-gormez', SB, "    if (Number.isFinite(bekle) && bekle > simdiMs) {\n      logger.warn('market.spot.backoff'", "    if (Number.isFinite(bekle) && bekle < 0) {\n      logger.warn('market.spot.backoff'"),
    ('s02-tavan-esit-disarida', SB, "  if (yeni > tavan) {", "  if (yeni >= tavan) {"),
    ('s03-geri-alma-yok', SB, "      await r.decrBy(anahtar, agirlik);", "      void agirlik;"),
    ('s04-baslik-set-ile-ezer', SB, "        await r.incrBy(anahtar, fark);", "        await r.set(anahtar, String(borsa));"),
    ('s05-retry-after-yok', SB, "    bekleSn = Number.isFinite(ra) && ra > 0 ? ra : varsayilanBekleMs", "    bekleSn = Number.isFinite(ra) && ra < 0 ? ra : varsayilanBekleMs"),
    ('s06-418-sayilmaz', SB, "  if (cevap.status === 429 || cevap.status === 418) {", "  if (cevap.status === 429) {"),
    ('s07-kapi-beklemeyi-gormez', SB, "    if (Number.isFinite(bekle) && bekle > simdiMs) return bekle - simdiMs;", "    if (Number.isFinite(bekle) && bekle < 0) return bekle - simdiMs;"),
    ('s08-kapi-agirliksiz', SB, "if (Number.isFinite(kullanilan) && kullanilan + agirlik > tavan) return (Math.floor", "if (Number.isFinite(kullanilan) && kullanilan > tavan) return (Math.floor"),
    ('m01-spot-fapi-sayacina', MS, "  b.kapi === 'spot' ? spotAyir(", "  b.kapi === undefined ? spotAyir("),
    ('m02-mum-varsayilan-butcesiz', MS, "butce: MumButcesi | null = spotMumButcesi(SPOT_TRAIN_TAVANI, 'train-klines')", "butce: MumButcesi | null = null"),
    ('m03-fark-varsayilan-butcesiz', MS, "butce: MumButcesi | null = spotMumButcesi(P18_SPOT_TAVANI, 'p18-fark')", "butce: MumButcesi | null = null"),
    ('m04-fark-429-yazilmaz', MS, "        if (butce && cevap) await cevapFn(butce, simdiMs, cevap);\n        logger.warn('sk.train.fark_klines_failed'", "        logger.warn('sk.train.fark_klines_failed'"),
    ('m05-mum-429-yazilmaz', MS, "        if (butce && cevap) await cevapFn(butce, simdiMs, cevap);\n        logger.warn('sk.train.klines_failed'", "        logger.warn('sk.train.klines_failed'"),
    ('m06-fark-ayirma-yok-sayilir', MS, "        if (!ayir.tamam) {\n          logger.warn('sk.train.fark_klines_budget'", "        if (!ayir.tamam && simdiMs < 0) {\n          logger.warn('sk.train.fark_klines_budget'"),
    ('m07-fark-baslik-yazilmaz', MS, "        if (butce) await cevapFn(butce, simdiMs, { status, headers });\n        if (!Array.isArray(data)) return null;\n        const mumlar = data.map((s) => farkSatiri", "        if (!Array.isArray(data)) return null;\n        const mumlar = data.map((s) => farkSatiri"),
    ('p01-p16-isi-ortak-kaynaga', SI, "(this.o.p16Mumlar ?? this.o.mumlar).getir(", "this.o.mumlar.getir("),
    ('p02-p16-api-ayirmaz', OK, "  if (!ayir.tamam) return null;", "  if (!ayir.tamam && simdi < 0) return null;"),
    ('p03-p16-api-tavan-kayik', OK, "spotAyir(o.redis, simdi, SPOT_KLINES_AGIRLIGI, P16_SPOT_TAVANI, 'p16-api')", "spotAyir(o.redis, simdi, SPOT_KLINES_AGIRLIGI, P16_SPOT_TAVANI * 2, 'p16-api')"),
    ('p04-p16-api-429-yazilmaz', OK, "  await spotCevapYaz(o.redis, simdi, cevap, 'p16-api');", "  void cevap;"),
    # X52 (DENETIM-INIS-X43 N1/N2)
    ('x01-derinlik-ayirmaz', DR, "    if (!(await spotAyir(spotRedisi, once, agirlik, DERINLIK_SPOT_TAVANI, 'derinlik')).tamam) {", "    if (!(await spotAyir(spotRedisi, once, agirlik, DERINLIK_SPOT_TAVANI, 'derinlik')).tamam && once < 0) {"),
    ('x02-derinlik-cevap-yazilmaz', DR, "    await spotCevapYaz(spotRedisi, alindiMs, cevap, 'derinlik', (dakika + 1) * DAKIKA_MS - alindiMs)", "    void spotCevapYaz"),
    ('x15-derinlik-basliksiz-60sn', DR, "spotCevapYaz(spotRedisi, alindiMs, cevap, 'derinlik', (dakika + 1) * DAKIKA_MS - alindiMs)", "spotCevapYaz(spotRedisi, alindiMs, cevap, 'derinlik')"),
    ('x03-derinlik-agirlik-sabit', DR, "spotAyir(spotRedisi, once, agirlik, DERINLIK_SPOT_TAVANI", "spotAyir(spotRedisi, once, 1, DERINLIK_SPOT_TAVANI"),
    ('x04-hacim-ayirmaz', HC, "    if (!(await spotAyir(spotRedisi, once, HACIM24_AGIRLIGI, HACIM24_SPOT_TAVANI, 'hacim24')).tamam) {", "    if (!(await spotAyir(spotRedisi, once, HACIM24_AGIRLIGI, HACIM24_SPOT_TAVANI, 'hacim24')).tamam && once < 0) {"),
    ('x05-hacim-cevap-yazilmaz', HC, "    await spotCevapYaz(spotRedisi, alindiMs, cevap, 'hacim24', (dakika + 1) * DAKIKA_MS - alindiMs)", "    void spotCevapYaz"),
    ('x06-agg-ayirmaz', MS, "      if (!ayir.tamam) throw new Error(`spot budget: ${ayir.neden}`);", "      if (!ayir.tamam && simdiMs < 0) throw new Error(`spot budget: ${ayir.neden}`);"),
    ('x07-agg-429-yazilmaz', MS, "      if (butce && cevap) await spotCevapYaz(butce.redis, simdiMs, cevap, butce.ne);\n      throw error;", "      throw error;"),
    ('x08-agg-agirlik-2', MS, "spotAyir(butce.redis, simdiMs, AGG_TRADES_AGIRLIGI, butce.tavan, butce.ne)", "spotAyir(butce.redis, simdiMs, 2, butce.tavan, butce.ne)"),
    ('x09-agg-varsayilan-butcesiz', MS, "butce: MumButcesi | null = spotMumButcesi(SPOT_TRAIN_TAVANI, 'aggTrades')", "butce: MumButcesi | null = null"),
    ('x10-yaris-yakar', SI, "          if (!yeniden || bekleMs > 0) {", "          if (!yeniden) {"),
    ('x11-erteleme-bekleme-yok', SI, "sonrakiMs: t + Math.max(yeniden ? 0 : P16_YENIDEN_DENEME_MS, bekleMs) }", "sonrakiMs: t + (yeniden ? 0 : P16_YENIDEN_DENEME_MS) }"),
    ('x12-kapi-bekle-dakika-sonu-yok', SB, "    if (Number.isFinite(kullanilan) && kullanilan + agirlik > tavan) return (Math.floor(simdiMs / DK) + 1) * DK - simdiMs;", "    if (Number.isFinite(kullanilan) && kullanilan + agirlik > tavan) return 1;"),
    ('x13-worker-p16-bekle-yok', 'src/workers/sk-train.worker.ts', "    p16BekleMs: (simdiMs) => p16SpotBekleMs(redisClient, simdiMs),", "    p16BekleMs: undefined,"),
    ('x14-worker-p16-mumlar-yok', 'src/workers/sk-train.worker.ts', "    p16Mumlar: binanceMumKaynagi(KLINES_KAYNAK_URL, spotMumButcesi(P16_SPOT_TAVANI, 'p16-klines')),", "    p16Mumlar: undefined,"),
]


def kos():
    r = subprocess.run(['bash', 'scripts/test-izole.sh'] + TEST, cwd=KOK, capture_output=True, text=True, env=dict(os.environ))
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
        sonuc.append((ad, hk))
    finally:
        open(yol, 'w', encoding='utf-8').write(asil)
print('---')
for ad, hk in sonuc:
    print(f'{ad}\t{hk}')
print('öldü', sum(1 for _, h in sonuc if h == 'ÖLDÜ'), '/', len(sonuc))
