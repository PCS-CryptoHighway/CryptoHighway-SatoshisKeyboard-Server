/**
 * SPOT IP AĞIRLIK BÜTÇESİ — ortak, atomik sayaç (X43 + X51 N1, orkestra 2026-11-07; emsal `fapi.butce.ts` X26)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Binance spot REQUEST_WEIGHT sınırı 6000 / dk, IP başına (`exchangeInfo.rateLimits`; `derinlik.ts` ölçümü).
 * ÖLÇÜLDÜ (bu makine, 2026-11-07 15:14Z): `data-api.binance.vision` ile `api.binance.com` AYNI sayacı paylaşır —
 * sırayla data · data · api · data · api · api `klines?limit=2` istekleri `x-mbx-used-weight-1m` 2 · 4 · 6 · 8 · 10 · 12
 * döndü (her istek +2, host'tan bağımsız). Ayrı bir data-api sınırı GÖZLENMEDİ; host'a göre doğru sayaç = bu tek IP
 * sayacı (`market:spot:agirlik:<dk>`), bekleme de tek (`market:spot:bekle`).
 *
 * Kusur (X43 N1): P16 sunucu işinin yeniden deneme kapısı `api.binance.com` sayacına bakıyor, iş `data-api`dan okuyordu
 * (sayaçlar aynı olsa da iş okuması sayaca hiç YAZMIYORDU). (N2): ilk okuma kapıdan geçmiyordu. (X51 N1): P18
 * `binanceFarkKaynagi` ve spot `binanceMumKaynagi` beklemeye ve 429/418 `Retry-After`a uymuyordu.
 *
 * Tavanlar (öncelik sırası; sayaç yükseldikçe önce P16, sonra P18 durur; açık turların puan hattı en son):
 *   · P16 itki okumaları (`p16.okuma` · sunucu işi)        `P16_SPOT_TAVANI` 3000
 *   · P18 fark mumları (`binanceFarkKaynagi`)              `P18_SPOT_TAVANI` 4500
 *   · train mum hattı / tur kayıt okuması (`binanceMumKaynagi`) `SPOT_TRAIN_TAVANI` 5500
 * Kapsam dışı (izlenir): `derinlik.ts` · `hacim24.ts` kendi süreç içi başlık durumuyla (tavan 6000) çalışır, bu sayaca
 * yazmaz; `aggTrades` (`binanceIslemKaydi`) bütçesiz.
 *
 * Algoritma `fapi.butce.ts` ile aynı: AYIRMA istekten önce atomik `INCRBY` (tavanı geçerse `DECRBY`, kaynağa gidilmez);
 * DÜZELTME cevaptan sonra borsa başlığı sayaçtan büyükse FARK `INCRBY` (sayaç `set` ile ezilmez); BEKLEME 429/418 →
 * `Retry-After` (yoksa 60 sn). Redis yumuşak bağımlılık: okunamazsa istek borsanın kendi sınırına kalır.
 */
import type { RedisClientType } from 'redis';

import logger from '../../core/config/logger';

/** Spot IP sınırı (ağırlık/dk). */
export const SPOT_IP_SINIRI = 6000;
export const SPOT_TRAIN_TAVANI = 5500;
export const P18_SPOT_TAVANI = 4500;
export const P16_SPOT_TAVANI = 3000;
/** Spot `klines` ağırlığı (limit 1–1000: 2; ölçüldü, yukarıdaki dizi). */
export const SPOT_KLINES_AGIRLIGI = 2;
export const SPOT_BEKLEME_VARSAYILAN_SN = 60;
export const SPOT_BEKLE_ANAHTARI = 'market:spot:bekle';
const DK = 60_000;
export const SPOT_SAYAC_OMRU_MS = DK + 1000;
export const spotAgirlikAnahtari = (simdiMs: number) => `market:spot:agirlik:${Math.floor(simdiMs / DK)}`;

export type SpotRedisi = Pick<RedisClientType, 'get' | 'set' | 'incrBy' | 'decrBy' | 'pExpire'>;

export type SpotAyirma = { tamam: true } | { tamam: false; neden: 'bekleme' | 'butce'; bekleMs: number };

/** İstekten önce `agirlik` kadar ayır; bekleme sürüyorsa ya da ayırma tavanı geçiyorsa `tamam: false` (geri alınır). */
export async function spotAyir(r: SpotRedisi, simdiMs: number, agirlik: number, tavan: number, ne: string): Promise<SpotAyirma> {
  const anahtar = spotAgirlikAnahtari(simdiMs);
  let yeni: number;
  try {
    const bekle = Number(await r.get(SPOT_BEKLE_ANAHTARI));
    if (Number.isFinite(bekle) && bekle > simdiMs) {
      logger.warn('market.spot.backoff', { ne, bekleMs: bekle - simdiMs });
      return { tamam: false, neden: 'bekleme', bekleMs: bekle - simdiMs };
    }
    yeni = await r.incrBy(anahtar, agirlik);
  } catch (err) {
    logger.warn('market.spot.budget_read_failed', { ne, err: String(err) });
    return { tamam: true };
  }
  if (yeni > tavan) {
    try {
      await r.decrBy(anahtar, agirlik);
    } catch (err) {
      logger.warn('market.spot.budget_rollback_failed', { ne, err: String(err) });
    }
    logger.warn('market.spot.budget', { ne, kullanilan: yeni - agirlik, agirlik, tavan });
    return { tamam: false, neden: 'butce', bekleMs: (Math.floor(simdiMs / DK) + 1) * DK - simdiMs };
  }
  try {
    await r.pExpire(anahtar, SPOT_SAYAC_OMRU_MS);
  } catch (err) {
    logger.warn('market.spot.budget_ttl_failed', { ne, err: String(err) });
  }
  return { tamam: true };
}

/**
 * Salt okuma kapısı (ayırmaz): bekleme yok ve sayaç + `agirlik` ≤ tavan mı. P16 sunucu işinin X37 yeniden denemesi
 * (kapanış yakılmasın diye bütçe kapalıyken denemeyi ertelemek için) bunu sorar; asıl ayırma okumanın kendisinde.
 */
export async function spotKapisiAcikMi(r: Pick<SpotRedisi, 'get'>, simdiMs: number, agirlik: number, tavan: number): Promise<boolean> {
  return (await spotKapiBekleMs(r, simdiMs, agirlik, tavan)) === 0;
}

/**
 * X52 (DENETIM-INIS-X43 N1): kapı kapalıysa açılmasına kalan süre (ms) — bekleme sürüyorsa beklemenin sonuna, sayaç doluysa
 * dakika sonuna; açıksa 0. Salt okuma (ayırmaz); sayaç okunamazsa 0 (yumuşak bağımlılık).
 */
export async function spotKapiBekleMs(r: Pick<SpotRedisi, 'get'>, simdiMs: number, agirlik: number, tavan: number): Promise<number> {
  try {
    const bekle = Number(await r.get(SPOT_BEKLE_ANAHTARI));
    if (Number.isFinite(bekle) && bekle > simdiMs) return bekle - simdiMs;
    const kullanilan = Number((await r.get(spotAgirlikAnahtari(simdiMs))) ?? 0);
    if (Number.isFinite(kullanilan) && kullanilan + agirlik > tavan) return (Math.floor(simdiMs / DK) + 1) * DK - simdiMs;
  } catch (err) {
    logger.warn('market.spot.budget_read_failed', { ne: 'kapi', err: String(err) });
  }
  return 0;
}

const baslik = (h: unknown, ad: string): number => {
  const k = h as { get?: (a: string) => unknown } & Record<string, unknown> | undefined;
  return Number(typeof k?.get === 'function' ? k.get(ad) : k?.[ad]);
};

/**
 * Cevaptan sonra: borsa başlığı sayaçtan büyükse fark eklenir; 429/418 → bekleme. Dönen: yazılan bekleme (sn) ya da null.
 * `varsayilanBekleMs`: `Retry-After` yoksa bekleme (verilmezse 60 sn; derinlik/hacim24 kendi kuralıyla dakika sonunu verir).
 */
export async function spotCevapYaz(r: SpotRedisi, simdiMs: number, cevap: { status?: number; headers?: unknown }, ne: string, varsayilanBekleMs?: number): Promise<number | null> {
  let bekleSn: number | null = null;
  if (cevap.status === 429 || cevap.status === 418) {
    const ra = baslik(cevap.headers, 'retry-after');
    bekleSn = Number.isFinite(ra) && ra > 0 ? ra : varsayilanBekleMs !== undefined && varsayilanBekleMs > 0 ? varsayilanBekleMs / 1000 : SPOT_BEKLEME_VARSAYILAN_SN;
  }
  try {
    const borsa = baslik(cevap.headers, 'x-mbx-used-weight-1m');
    if (Number.isFinite(borsa) && borsa > 0) {
      const anahtar = spotAgirlikAnahtari(simdiMs);
      const simdiki = Number((await r.get(anahtar)) ?? 0);
      const fark = borsa - (Number.isFinite(simdiki) ? simdiki : 0);
      if (fark > 0) {
        await r.incrBy(anahtar, fark);
        await r.pExpire(anahtar, SPOT_SAYAC_OMRU_MS);
      }
    }
    if (bekleSn !== null) {
      await r.set(SPOT_BEKLE_ANAHTARI, String(simdiMs + bekleSn * 1000), { PX: bekleSn * 1000 });
      logger.warn('market.spot.rate_limited', { ne, durum: cevap.status, sn: bekleSn });
    }
  } catch (err) {
    logger.warn('market.spot.budget_write_failed', { ne, err: String(err) });
  }
  return bekleSn;
}
