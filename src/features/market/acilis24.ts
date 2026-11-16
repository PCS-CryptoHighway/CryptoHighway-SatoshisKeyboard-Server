/**
 * K163 (c) + (d) · `/market/tickers` EKLEME alanları `open24h` + `open24hAt` (DERSLER KARAR 163, 2026-11-16).
 *
 * ═══ NE ═══════════════════════════════════════════════════════════════════
 * Coin başına Binance spot `GET /api/v3/ticker/24hr` → `openPrice` (kayan 24 saat penceresinin açılışı, USDT) ve
 * `openTime` (pencerenin başı, ms). Canlı fiyat zaten Binance `@trade` akışından gelir (`binance.service.ts`);
 * referans da aynı borsadan ve kayan pencereyle gelir → istemci yüzdeyi `canlı ÷ open24h − 1`'den türetir.
 *
 * ═══ OKUYUCU = TRAIN'İN OKUYUCUSU ═══════════════════════════════════════
 * `sk-train/hacim24.ts › ticker24Al`: aynı istek, aynı önbellek anahtarı (`market:ticker24:<PARİTE>`), aynı hız
 * kapısı (süreç içi başlık + ortak spot IP sayacı `spot.butce.ts`). Ağırlık tek sembol 2 (2026-11-16 ölçüldü);
 * önbellek ömrü `ACILIS24_OMRU_MS` → parite başına dakikada en çok bir istek: 4 parite × 2 = en çok 8 / dk
 * (Train aynı pariteyi okuyorsa ortak; tavan 6000 / dk).
 *
 * ═══ YOKLUK KURALI (uydurma yok) ═══════════════════════════════════════
 *  · Coin canlı akışta yoksa (`binanceSpotParitesi` undefined) → alan YOK, Binance'e gidilmez (d).
 *  · Binance OFFLINE / SEMBOL_YOK / bozuk gövde / `openPrice`·`openTime` yok → alan YOK.
 *  · Cevap `ACILIS24_BEKLEME_MS` içinde gelmezse → bu cevapta alan YOK; istek arka planda biter ve önbelleği
 *    doldurur (sonraki okuma alır). `/market/tickers`'ın geri kalanı bugünkü gibi (CoinGecko).
 *  · Hata sonrası parite `ACILIS24_HATA_ARASI_MS` boyunca yeniden denenmez (kesintide istek seli yok); aynı anda
 *    gelen okumalar tek isteği paylaşır.
 * Var olan alanların anlamı değişmez; iki alan birlikte var ya da birlikte yok.
 */
import logger from '../../core/config/logger';
import { ticker24Al, type Ticker24Sonucu } from '../sk-train/hacim24';
import { binanceSpotParitesi } from './binance.service';

/** Ortak önbellek ömrü (ms) — Train P07 `HACIM_YENILEME_MS` ile aynı dakika. */
export const ACILIS24_OMRU_MS = 60_000;
/** `/market/tickers` açılışı en çok bu kadar bekler (ms); geç kalan cevapta alan yok. */
export const ACILIS24_BEKLEME_MS = 1_500;
/** Hata sonrası aynı pariteye yeniden gitmeden önce (ms). */
export const ACILIS24_HATA_ARASI_MS = 30_000;

export interface Acilis24 {
  /** Binance `openPrice` (USD ≈ USDT). */
  open24h: number;
  /** Binance `openTime` (ms, epoch). */
  open24hAt: number;
}

export type Acilis24Okuyucu = (parite: string, omurMs: number) => Promise<Ticker24Sonucu>;

export interface Acilis24Secenek {
  okuyucu?: Acilis24Okuyucu;
  saat?: () => number;
  beklemeMs?: number;
}

const ucan = new Map<string, Promise<Acilis24 | null>>();
const sonHata = new Map<string, number>();

/** Test: tek uçuş + hata arası durumunu sıfırla. */
export function acilis24DurumunuSifirla(): void {
  ucan.clear();
  sonHata.clear();
}

function paritedenAcilis(parite: string, okuyucu: Acilis24Okuyucu, saat: () => number): Promise<Acilis24 | null> {
  const hataMs = sonHata.get(parite);
  if (hataMs !== undefined && saat() - hataMs < ACILIS24_HATA_ARASI_MS) return Promise.resolve(null);
  const var_ = ucan.get(parite);
  if (var_) return var_;
  const p = okuyucu(parite, ACILIS24_OMRU_MS)
    .then(
      (r): Acilis24 | null => {
        if (r.durum !== 'VAR') {
          sonHata.set(parite, saat());
          return null;
        }
        sonHata.delete(parite);
        const { acilis, acilisMs } = r.ozet;
        return typeof acilis === 'number' && typeof acilisMs === 'number' ? { open24h: acilis, open24hAt: acilisMs } : null;
      },
      (err: unknown): null => {
        sonHata.set(parite, saat());
        logger.warn('market.acilis24.read_failed', { parite, error: String((err as Error)?.message ?? err) });
        return null;
      },
    )
    .finally(() => ucan.delete(parite));
  ucan.set(parite, p);
  return p;
}

function bekle<T>(p: Promise<T | null>, ms: number): Promise<T | null> {
  return new Promise((coz) => {
    const z = setTimeout(() => coz(null), ms);
    z.unref?.();
    p.then((v) => {
      clearTimeout(z);
      coz(v);
    });
  });
}

/** Ticker dizisine (CoinGecko kaydı) Binance 24 saat açılışını EKLER; giriş nesneleri değişmez. */
export async function acilis24Ekle<T extends { symbol?: unknown }>(tickers: T[], secenek: Acilis24Secenek = {}): Promise<Array<T & Partial<Acilis24>>> {
  const okuyucu = secenek.okuyucu ?? ((parite, omurMs) => ticker24Al(parite, omurMs));
  const saat = secenek.saat ?? Date.now;
  const beklemeMs = secenek.beklemeMs ?? ACILIS24_BEKLEME_MS;
  return Promise.all(
    tickers.map(async (t) => {
      const parite = typeof t.symbol === 'string' ? binanceSpotParitesi(t.symbol) : undefined;
      if (!parite) return t;
      const a = await bekle(paritedenAcilis(parite, okuyucu, saat), beklemeMs);
      return a ? { ...t, open24h: a.open24h, open24hAt: a.open24hAt } : t;
    }),
  );
}
