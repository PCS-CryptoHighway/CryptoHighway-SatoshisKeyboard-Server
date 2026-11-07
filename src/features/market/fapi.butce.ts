/**
 * USDⓈ-M (fapi) IP AĞIRLIK BÜTÇESİ — ortak, atomik sayaç (X26 · DENETIM-INIS-SP15-M2 N3 + N4, orkestra 2026-11-07)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Binance USDⓈ-M IP sınırı 2400 ağırlık/dk; bu IP'yi üç yol paylaşır:
 *   · `GET /market/mark-klines` (istemciye açık uç)        tavan `FAPI_AGIRLIK_TAVANI` 1200
 *   · P15 perp okuması (`sk-train/p15.perp.ts`)             tavan `P15_FAPI_TAVANI` 2000
 *   · P08 perp hattı (`sk-train/perp.kaynak.ts`: dolum, tetik, funding) tavan `P08_FAPI_TAVANI` 2300
 * Tavanlar öncelik sırasıdır: sayaç yükseldikçe önce istemci ucu, sonra P15 durur; oyuncunun açık P08
 * pozisyonunun dolum/tetik okuması en son durur.
 *
 * Kusur (N3): sayaç `get` + `set` ile yazılıyordu. İki süreç (API + worker) aynı anda okuyup ikisi de tavanın
 * altında görüyor, sonra biri ötekinin yazdığının üstüne yazıyordu — ağırlık kayboluyor, tavan delinebiliyordu.
 * Kusur (N4): P08 yolu sayacı hiç okumuyor ve yazmıyordu; P15'in ya da mark-klines'ın yazdığı 429/418 beklemesi
 * P08'i durdurmuyordu.
 *
 * Çözüm:
 *   · AYIRMA (istekten ÖNCE): `INCRBY` atomiktir → dönen değer tavanı geçiyorsa `DECRBY` ile geri alınır ve
 *     kaynağa gidilmez. Aynı anda gelen iki istekten yalnız tavana sığan geçer.
 *   · DÜZELTME (cevaptan sonra): borsanın `x-mbx-used-weight-1m` başlığı sayaçtan büyükse FARK `INCRBY` ile
 *     eklenir (sayaç hiçbir zaman `set` ile ezilmez → başka sürecin ayırması kaybolmaz; hata yönü temkinli).
 *   · BEKLEME: 429/418 → `Retry-After` (yoksa 60 sn) süresince üç yol da kaynağa gitmez.
 * Redis yumuşak bağımlılıktır: okunamazsa istek borsanın kendi sınırına kalır (önceki davranışla aynı).
 */
import type { RedisClientType } from 'redis';

import logger from '../../core/config/logger';

/** Tavanlar (ağırlık/dk, IP sınırı 2400) tek yerde — öncelik sırası yukarıda. */
export const FAPI_AGIRLIK_TAVANI = 1200;
export const P15_FAPI_TAVANI = 2000;
export const P08_FAPI_TAVANI = 2300;
/** 429/418 cevabı `Retry-After` taşımazsa bekleme (sn). */
export const FAPI_BEKLEME_VARSAYILAN_SN = 60;
export const FAPI_BEKLE_ANAHTARI = 'market:fapi:bekle';
const DK = 60_000;
/** Dakika sayacının ömrü (ms): dakika + 1 sn pay (önceki `setEx 61` ile aynı). */
export const FAPI_SAYAC_OMRU_MS = DK + 1000;
export const fapiAgirlikAnahtari = (simdiMs: number) => `market:fapi:agirlik:${Math.floor(simdiMs / DK)}`;

export type FapiRedisi = Pick<RedisClientType, 'get' | 'set' | 'incrBy' | 'decrBy' | 'pExpire'>;

export type FapiAyirma = { tamam: true } | { tamam: false; neden: 'bekleme' | 'butce'; bekleMs: number };

/**
 * İstekten önce `agirlik` kadar ayır. Bekleme sürüyorsa ya da ayırma tavanı geçiyorsa `tamam: false`
 * (ayırma geri alınır). Redis okunamazsa `tamam: true` (yumuşak bağımlılık).
 */
export async function fapiAyir(r: FapiRedisi, simdiMs: number, agirlik: number, tavan: number, ne: string): Promise<FapiAyirma> {
  const anahtar = fapiAgirlikAnahtari(simdiMs);
  let yeni: number;
  try {
    const bekle = Number(await r.get(FAPI_BEKLE_ANAHTARI));
    if (Number.isFinite(bekle) && bekle > simdiMs) {
      logger.warn('market.fapi.backoff', { ne, bekleMs: bekle - simdiMs });
      return { tamam: false, neden: 'bekleme', bekleMs: bekle - simdiMs };
    }
    yeni = await r.incrBy(anahtar, agirlik);
  } catch (err) {
    // Sayaç hiç okunamadı/artırılamadı: yumuşak bağımlılık (istek borsanın kendi sınırına kalır).
    logger.warn('market.fapi.budget_read_failed', { ne, err: String(err) });
    return { tamam: true };
  }
  // X50 (DENETIM-INIS-X26 N3): tavan kararı Redis'in sonraki adımlarından ÖNCE ve onlardan bağımsız — geri alma
  // ya da ömür yazımı yarıda düşse de tavanı geçen ayırma kaynağa gitmez.
  if (yeni > tavan) {
    try {
      await r.decrBy(anahtar, agirlik);
    } catch (err) {
      logger.warn('market.fapi.budget_rollback_failed', { ne, err: String(err) }); // sayaç temkinli yönde fazla kalır
    }
    logger.warn('market.fapi.budget', { ne, kullanilan: yeni - agirlik, agirlik, tavan });
    return { tamam: false, neden: 'butce', bekleMs: (Math.floor(simdiMs / DK) + 1) * DK - simdiMs };
  }
  try {
    await r.pExpire(anahtar, FAPI_SAYAC_OMRU_MS);
  } catch (err) {
    logger.warn('market.fapi.budget_ttl_failed', { ne, err: String(err) });
  }
  return { tamam: true };
}

const baslik = (h: unknown, ad: string): number => Number((h as Record<string, unknown> | undefined)?.[ad]);

/**
 * Cevaptan sonra: borsa başlığı sayaçtan büyükse fark eklenir; 429/418 → bekleme yazılır.
 * Dönen değer: yazılan bekleme (sn) ya da null. Hata yutulur.
 */
export async function fapiCevapYaz(r: FapiRedisi, simdiMs: number, cevap: { status?: number; headers?: unknown }, ne: string): Promise<number | null> {
  let bekleSn: number | null = null;
  if (cevap.status === 429 || cevap.status === 418) {
    const ra = baslik(cevap.headers, 'retry-after');
    bekleSn = Number.isFinite(ra) && ra > 0 ? ra : FAPI_BEKLEME_VARSAYILAN_SN;
  }
  try {
    const borsa = baslik(cevap.headers, 'x-mbx-used-weight-1m');
    if (Number.isFinite(borsa) && borsa > 0) {
      const anahtar = fapiAgirlikAnahtari(simdiMs);
      const simdiki = Number((await r.get(anahtar)) ?? 0);
      const fark = borsa - (Number.isFinite(simdiki) ? simdiki : 0);
      if (fark > 0) {
        await r.incrBy(anahtar, fark);
        await r.pExpire(anahtar, FAPI_SAYAC_OMRU_MS);
      }
    }
    if (bekleSn !== null) {
      await r.set(FAPI_BEKLE_ANAHTARI, String(simdiMs + bekleSn * 1000), { PX: bekleSn * 1000 });
      logger.warn('market.fapi.rate_limited', { ne, durum: cevap.status, sn: bekleSn });
    }
  } catch (err) {
    logger.warn('market.fapi.budget_write_failed', { ne, err: String(err) });
  }
  return bekleSn;
}
