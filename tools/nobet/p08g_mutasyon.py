#!/usr/bin/env python3
"""S-P08g · `/market/mark-klines` elle mutasyon (541 kalıbı): her mutant tek tek uygulanır, tsc, hedef test koşar, dosya geri yazılır.
Kullanım: python3 tools/nobet/p08g_mutasyon.py <Server-p08g kökü> [mutant-adı ...]
Öldü = hedef test kırmızı ('DERLENMEDİ' ayrıca sayılır, öldü sayılmaz). Koşarken ağaç düzenlenmez (betik okuduğu hâli geri yazar)."""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
SV = 'src/features/market/mark-klines.service.ts'
FB = 'src/features/market/fapi.butce.ts'
SC = 'src/features/market/mark-klines.schema.ts'
RT = 'src/features/market/klines.route.ts'
T = ['tests/market/mark-klines.test.ts']

MUTANTLAR = [
    # (ad, dosya, çapa, mutant, hedef testler)
    # ağırlık kademesi
    ('p01-kademe-100', SV, "  if (limit < 100) return 1;", "  if (limit <= 100) return 1;", T),
    ('p02-kademe-1000', SV, "  if (limit <= 1000) return 5;", "  if (limit < 1000) return 5;", T),
    # bütçe kapısı
    # X26 (DENETIM-INIS-SP15-M2 N3): bütçe kodu ortak atomik modülde (`fapi.butce.ts`); mutantlar oraya taşındı, hedef test aynı
    ('p03-tavan-sinirda-kapanir', FB, "    if (yeni > tavan) {", "    if (yeni >= tavan) {", T),
    ('p04-agirlik-sayilmaz', FB, "    if (yeni > tavan) {", "    if (yeni - agirlik > tavan) {", T),
    ('p05-bekleme-yok-sayilir', FB, "if (Number.isFinite(bekle) && bekle > simdiMs) {", "if (Number.isFinite(bekle) && bekle < simdiMs) {", T),
    ('p06-bekleme-varsayilan-30', FB, "export const FAPI_BEKLEME_VARSAYILAN_SN = 60;", "export const FAPI_BEKLEME_VARSAYILAN_SN = 30;", T),
    ('p07-borsa-basligi-yok-sayilir', FB, "      if (fark > 0) {", "      if (fark > 0 && borsa < 0) {", T),
    ('p08-429-yakalanmaz', FB, "  if (cevap.status === 429 || cevap.status === 418) {", "  if (cevap.status === 418) {", T),
    ('p09-sayac-ttl', FB, "export const FAPI_SAYAC_OMRU_MS = DK + 1000;", "export const FAPI_SAYAC_OMRU_MS = 3_600_000;", T),
    # önbellek + kaynak
    ('p10-anahtar-spotla-ayni', SV, "`market:mark-klines:${q.symbol}", "`market:klines:${q.symbol}", T),
    ('p11-ttl-sabit', SV, "klinesTtlSaniye(q.interval), JSON.stringify(s.data)", "60, JSON.stringify(s.data)", T),
    ('p12-kaynak-spot', SV, "export const MARK_KLINES_KAYNAK_URL = 'https://fapi.binance.com/fapi/v1/markPriceKlines';", "export const MARK_KLINES_KAYNAK_URL = 'https://data-api.binance.vision/api/v3/klines';", T),
    ('p13-hacim-sifirlanmaz', SV, ".map((m) => ({ ...m, volume: 0 }))", ".map((m) => ({ ...m }))", T),
    # şema
    ('p14-kapsam-eth', SC, "export const PERP_MARK_KAPSAMI = ['BTC'] as const;", "export const PERP_MARK_KAPSAMI = ['BTC', 'ETH'] as const;", T),
    ('p15-limit-varsayilan', SC, "export const MARK_KLINES_LIMIT_VARSAYILAN = 60;", "export const MARK_KLINES_LIMIT_VARSAYILAN = 500;", T),
    ('p16-aralik-varsayilan', SC, "export const MARK_KLINES_ARALIK_VARSAYILAN: KlineAraligi = '1h';", "export const MARK_KLINES_ARALIK_VARSAYILAN: KlineAraligi = '1m';", T),
    ('p17-fiyat-pozitif-degil', SC, "            open: z.number().positive(),\n            high: z.number().positive(),\n            low: z.number().positive(),", "            open: z.number(),\n            high: z.number(),\n            low: z.number(),", T),
    # uç
    ('p18-retry-after-yok', RT, "        if (sonuc.bekleSn !== undefined) res.set('Retry-After', String(sonuc.bekleSn));\n", "", T),
    ('p19-sk-kapisi-yok', RT, "  '/mark-klines',\n  skKapisi,\n", "  '/mark-klines',\n", T),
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
