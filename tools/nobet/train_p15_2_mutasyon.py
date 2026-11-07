#!/usr/bin/env python3
"""S-P15-2 (P15-PLAN §3 kabul S-P15-2) elle mutasyon: `sikisma` kalıbı, kayıt eki, okumalar, sunucu işi.
Her mutant tek tek uygulanır, `tsc` ile derlenir (derlenmeyen ÖLDÜ sayılmaz), hedef testler koşar, dosya geri yazılır.
Kullanım: python3 train_p15_2_mutasyon.py <Server kökü (.env.test olan)> [mutant-adı ...]"""
import subprocess, sys, os

KOK = sys.argv[1]
SEC = set(sys.argv[2:])
KL = 'src/features/sk-train/kalip/sikisma.ts'
KY = 'src/features/sk-train/kalip.kayit.ts'
OK = 'src/features/sk-train/p15.okuma.ts'
SI = 'src/features/sk-train/sunucu.isleri.ts'
PP = 'src/features/sk-train/p15.perp.ts'
FB = 'src/features/market/fapi.butce.ts'
PK = 'src/features/sk-train/perp.kaynak.ts'
MS = 'src/features/sk-train/mum.service.ts'
TEST = ['tests/sk/sk-train-kalip-p15.test.ts', 'tests/sk/sk-train-p15-db.test.ts', 'tests/sk/sk-train-p15-perp-butce.test.ts', 'tests/sk/sk-train-p08-perp.test.ts', 'tests/market/mark-klines.test.ts']

MUTANTLAR = [
    ('m01-sinif-kismi-yok', KL, "  if (okuma.kismi) return 'part'", "  if (okuma.kismi && okuma.karsi$ < 0) return 'part'"),
    ('m02-sinif-esitlik-on', KL, "okuma.sikisan$ > 0 && okuma.sikisan$ > okuma.karsi$ ? 'on'", "okuma.sikisan$ > 0 && okuma.sikisan$ >= okuma.karsi$ ? 'on'"),
    ('m03-rozet-bekcisi-yok', KL, "      if (dv.akis !== null) return { durum: tur.durum, dolumlar: [], durumVerisi: dv }", "      if (dv.akis !== null && simdiMs < 0) return { durum: tur.durum, dolumlar: [], durumVerisi: dv }"),
    ('m04-ic-karar-erken', KL, "      if (dv.secim === null && simdiMs < dv.sonKararMs) {", "      if (dv.secim === null && simdiMs < 0) {"),
    ('m05-ters-ayni-yon', KL, "(secim === 'TERS' ? (-yon as CagriYonu) : yon)", "(secim === 'TERS' && yon < 0 ? (-yon as CagriYonu) : yon)"),
    ('m06-delik-void-yok', KL, "      if (m.openTime !== beklenen) {", "      if (m.openTime !== beklenen && beklenen < 0) {"),
    ('m07-kirilim-mumu-sayilir', KL, "      if (m.openTime === k.kirilimMumMs) continue", "      if (m.openTime === k.kirilimMumMs && m.openTime < 0) continue"),
    ('m08-yok-sayilir', KL, "  const sayilir = secim !== 'YOK'", "  const sayilir = secim !== 'YOK' || dv.sonraki > 0"),
    ('m09-pnl-kirilim-yonu', KL, "  const f = pilotDolumu(c, giris, cikis, pozYon)", "  const f = pilotDolumu(c, giris, cikis, k.yon)"),
    ('m10-gec-canli-ister', KL, "    if (secim !== 'GEC') {", "    if (secim !== 'GEC' || canli === null) {"),
    ('m11-karne-rozetsiz-off', KL, "?.sinif ?? 'part')", "?.sinif ?? 'off')"),
    ('m12-ic-karar-canli-ister', KY, "kararCanliFiyatGerekir: (k) => !sikismaIcKarariMi(k),", "kararCanliFiyatGerekir: (k) => !sikismaIcKarariMi(k) || k !== null,"),
    ('m13-istemci-karari-yok', KY, "    istemciKarari: sikismaIstemciKarari,\n", ""),
    ('m14-pencere-sonu-simdi', KY, "p15IcKarari(o, dv, c.aralik, dv.secimMs, Math.max(b.saat(), dv.secimMs))", "p15IcKarari(o, dv, c.aralik, Math.max(b.saat(), dv.secimMs), Math.max(b.saat(), dv.secimMs))"),
    ('m15-karar-sonrasi-atar', KY, "      } catch (error) {\n        logger.warn('sk.train.p15_karar_sonrasi_failed'", "      } catch (error) {\n        if (error) throw error\n        logger.warn('sk.train.p15_karar_sonrasi_failed'"),
    ('m16-K2-karar-oncesi-mum', KY, "    piyasa: 'usdm-perp-islem',\n    canliSembol", "    piyasa: 'usdm-perp-islem',\n    kararOncesiMumlar: true,\n    canliSembol"),
    ('m17-canli-rozet-pencere', OK, "  const p = p15IcKarari(o, c, aralik, simdi, simdi);", "  const p = p15IcKarari(o, c, aralik, c.kirilimMumMs + 1, simdi);"),
    ('m18-taker-alici', OK, "return { akis: akisRozeti(okuma), takerPayi: taker ? taker.pay : null }", "return { akis: akisRozeti(okuma), takerPayi: taker ? taker.alici : null }"),
    ('m19-is-pencere-sonu-t', SI, "await p15IcKarari(ok, dv, aralik, dv.secimMs ?? dv.sonKararMs, t)", "await p15IcKarari(ok, dv, aralik, t, t)"),
    ('m20-is-bir-kez-degil', SI, "      if (dv.akis !== null || t < dv.sonKararMs) continue;", "      if (t < dv.sonKararMs) continue;"),
    ('m21-push-p03-metni', SI, "await this.olayBildir(s.userId, d.id, 'sikisma', acilan.tur);", "await this.olayBildir(s.userId, d.id, 'cagri', acilan.tur);"),
    ('m22-push-baslik-p03', SI, "? { en: trainEn['push.baslik.p15'], tr: trainTr['push.baslik.p15'] }", "? { en: 'Train · range break', tr: 'Train · kırılım' }"),
    # S-P15-3a · DENETIM-INIS-SP15-M2 N1: `p15.perp.ts` bütçe/bellek kodu
    # X26 · DENETIM-INIS-SP15-M2 N3/N4: bütçe ortak atomik modülde (`market/fapi.butce.ts`); P15 süreçler arası kilit; P08 bütçeli
    ('p01-tavan-agirliksiz', FB, "  if (yeni > tavan) {", "  if (yeni - agirlik > tavan) {"),
    ('p02-bekleme-okunmaz', FB, "if (Number.isFinite(bekle) && bekle > simdiMs) {", "if (Number.isFinite(bekle) && bekle > simdiMs + 1e12) {"),
    ('p03-429-beklemesiz', FB, "  if (cevap.status === 429 || cevap.status === 418) {", "  if (cevap.status === 418) {"),
    ('p04-borsa-basligi-yok', FB, "    if (Number.isFinite(borsa) && borsa > 0) {", "    if (Number.isFinite(borsa) && borsa < 0) {"),
    ('p05-tek-ucus-yok', PP, "  if (s.ucus) return s.ucus;", "  if (s.ucus && simdiMs < 0) return s.ucus;"),
    ('p06-ortak-bellek-yasi', PP, "if (t && simdiMs - t.alindiMs < P15_FIYAT_MEMO_MS && t.alindiMs - simdiMs <= ileriPayMs) return t;", "if (t && simdiMs - t.alindiMs < 60_000 && t.alindiMs - simdiMs <= ileriPayMs) return t;"),
    ('p07-kilit-nx-yok', PP, "{ NX: true, PX: P15_KILIT_MS }", "{ PX: P15_KILIT_MS }"),
    ('p08-ayirma-geri-alinmaz', FB, "      await r.decrBy(anahtar, agirlik);\n", ""),
    ('p09-kilit-birakilmaz', PP, "{ keys: [P15_FIYAT_KILIDI], arguments: [jeton] }", "{ keys: [P15_FIYAT_KILIDI], arguments: ['yok'] }"),
    ('p10-bekleyen-kaynaga-gider', PP, "P15_KILIT_BEKLE_ADIM_MS });\n        return null;", "P15_KILIT_BEKLE_ADIM_MS });\n        return await kaynaktanTablo(o, simdiMs, s);"),
    ('p11-p08-butcesiz', PK, "  if (!ayir.tamam) throw new Error(", "  if (!ayir.tamam && simdiMs < 0) throw new Error("),
    ('p12-p08-429-yazmaz', PK, "    if (cevap) await fapiCevapYaz(b.redis, simdiMs, cevap, `perp-${uc}`);", "    void cevap;"),
    # X50 · DENETIM-INIS-X26 N1–N4
    ('p13-kilit-kosulsuz-silinir', PP, "\"if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end\"", "\"return redis.call('del', KEYS[1])\""),
    ('p14-bekleme-1-5-sn', PP, "export const P15_KILIT_BEKLE_DENEME = 25;", "export const P15_KILIT_BEKLE_DENEME = 15;"),
    ('p15-geri-alma-dusunce-gecer', FB, "      logger.warn('market.fapi.budget_rollback_failed', { ne, err: String(err) }); // sayaç temkinli yönde fazla kalır", "      return { tamam: true };"),
    ('p16-mark-mumlari-butcesiz', PK, "binanceMumKaynagi(`${PERP_REST}/markPriceKlines`, { ...b, tavan: P08_FAPI_TAVANI, ne: 'p08-markPriceKlines' })", "binanceMumKaynagi(`${PERP_REST}/markPriceKlines`)"),
    ('p17-p15-mumlari-butcesiz', PK, "binanceMumKaynagi(`${PERP_REST}/klines`, { ...b, tavan: P15_FAPI_TAVANI, ne: 'p15-klines' })", "binanceMumKaynagi(`${PERP_REST}/klines`)"),
    ('p18-mum-429-yazmaz', MS, "        if (butce && cevap) await fapiCevapYaz(", "        if (butce && cevap && simdiMs < 0) await fapiCevapYaz("),
    ('p19-mum-agirlik-kademesiz', MS, "markKlinesAgirligi(limit), butce.tavan", "1, butce.tavan"),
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
