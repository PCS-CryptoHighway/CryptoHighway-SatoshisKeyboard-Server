/**
 * S-P12-0 · elle kapanan turun SONRASI (P12-PLAN-2026-11-06.md d1 E1 · §6 S1-a · §3 «İzleme»).
 *
 * Tur HAND ile kapandıktan sonra hat, o turun TP ve SL seviyelerini gerçek işlem kaydında izler:
 * `t1Ms`ten SONRAKİ (`T > t1`) ilk işlem `p ≥ tp` → TP, `p ≤ sl` → SL. Kanıt yalnız işlem kaydı
 * (KARAR 42 b: Binance aggTrades; canlı 1s örneği kanıt değildir). Süre tavanı yok (D5-c); kayıt
 * alınamazsa kalıbın kopuş kuralı hattan VOID eder (S6). Tur ve sefer bu adımla DEĞİŞMEZ.
 *
 * Saf: DB yok, saat yok. Motor (`tur.service.ts › izlemeIsle`) ve bellek ikizi (`kalip.arayuz.ts`) aynı fonksiyonu sorar.
 */
import type { Mum } from '../market/klines.service';

export type IzlemeSonrasi = 'TP' | 'SL' | 'VOID';

/** İzlemenin saf görünümü (DB satırının sayısal alanları). */
export interface IzlemeKaydi {
  tp: number;
  sl: number;
  /** Turun kapanış işleminin anı; `T ≤ t1Ms` işlemler sayılmaz. */
  t1Ms: number;
}

export type IzlemeAdimi = { sonra: 'TP' | 'SL'; sonraMs: number } | 'devam';

/** aggTrades örneği (`mum.service.ts › aggTradeOrnegi`); bu modül saf kalsın diye yalnız alan okunur (axios/logger çekilmez). */
type Islem = Mum & { ornek: 'gecmis-aggTrades'; sira: number };
const islemMi = (m: Mum): m is Islem => (m as Partial<Islem>).ornek === 'gecmis-aggTrades' && Number.isSafeInteger((m as Partial<Islem>).sira);

/** İşlem sırasıyla (zaman, aynı ms'de aggTrade kimliği `a`) ilk değen seviye; değen yoksa `devam`. Yalnız aggTrades kanıttır. */
export function izlemeAdimi(kayit: IzlemeKaydi, islemler: readonly Mum[]): IzlemeAdimi {
  const sirali = islemler.filter(islemMi).sort((a, b) => a.openTime - b.openTime || a.sira - b.sira);
  for (const x of sirali) {
    if (x.openTime <= kayit.t1Ms) continue;
    if (x.close >= kayit.tp) return { sonra: 'TP', sonraMs: x.openTime };
    if (x.close <= kayit.sl) return { sonra: 'SL', sonraMs: x.openTime };
  }
  return 'devam';
}
