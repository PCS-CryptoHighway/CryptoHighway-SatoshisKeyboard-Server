/**
 * TRAIN · ATR — Wilder ATR(14), Train'in TEK ATR'si (TS-0, 2026-10-02).
 *
 * DERSLER KARAR 34: pilot sayfaları (`icerik/pilotlar/_canli.js:75`) son 14
 * true range'in BASİT ortalamasını alıyordu; standart ATR(14) Wilder
 * yumuşatmasıdır (kaynak izi `AT5HM347`, UYUŞMUYOR). Train içeriğinin
 * doğruluğunu dersin kendi kampüsü verir ve kampüs ATR 14'ü standart gösterge
 * olarak kullanır → SMA ile hesap gerçeği bozan kusurdur, KARAR 10'un tek
 * istisnası: ders kuralı, eşikler, oranlar DEĞİŞMEZ; yalnız tanım düzelir.
 *
 *   TR_i  = max(h_i − l_i, |h_i − c_{i−1}|, |l_i − c_{i−1}|)   (önceki kapanış şart)
 *   ATR_1 = ilk n TR'nin ortalaması
 *   ATR_k = (ATR_{k−1} × (n − 1) + TR_k) / n
 *
 * Girdi YALNIZ KAPANMIŞ mumlardır (kapanmamış mum karar vermez, §3.6); eskiden
 * yeniye ve ardışık olmalı (Binance: sonraki açılış = önceki kapanış + 1 ms) —
 * değilse hata (sessiz yanlış ATR yok). Mum yetmezse null (uydurma değer yok).
 * Kalıplar ATR'yi yalnız buradan alır (TS-2x kuralı).
 *
 * Vektör: `tests/sk/train/vektorler/atr.json` = `AT5HM347` canlı ölçüm
 * penceresinin gerçek mumları (Binance geçmiş klines) → SMA14 469,0179 ·
 * Wilder 368,0883 birebir.
 *
 * ⚠ SAF: DB/Redis/saat yok (`Mum` yalnız tip olarak alınır).
 */
import type { Mum } from '../market/klines.service'

/** Kaynak izi: Wilder tanımı ve ölçüm penceresi (`kaynak-izi/kayit.json` › AT5HM347). */
export const ATR_KAYNAK_IZI = 'AT5HM347'
export const ATR_VARSAYILAN_N = 14
/**
 * Wilder ATR'nin tohum etkisi geçmiş uzunluğuna bağlıdır → 15m kalıpları
 * (P01 · P02 · P05) aynı uzunlukta kapanmış mum alır: TEK sabit (TS-K; TS-2a
 * önerisi; = `KLINE_LIMIT_VARSAYILAN` 500). Dersin kendi geçmiş sabiti varsa
 * (P04 `NK`, P08 `ATR_LIMIT`) o ders sabitidir, bu değil.
 */
export const ATR_GECMISI = 500

export function trueRange(onceki: Mum, mum: Mum): number {
  return Math.max(mum.high - mum.low, Math.abs(mum.high - onceki.close), Math.abs(mum.low - onceki.close))
}

/** Sıra, ardışıklık ve değer denetimi; bozuksa RangeError. */
export function mumDizisiniDenetle(mumlar: readonly Mum[]): void {
  for (let i = 0; i < mumlar.length; i++) {
    const m = mumlar[i]!
    for (const v of [m.openTime, m.open, m.high, m.low, m.close, m.closeTime]) {
      if (!Number.isFinite(v)) throw new RangeError(`atr: sonlu olmayan değer (mum ${i})`)
    }
    if (m.high < m.low || m.high < Math.max(m.open, m.close) || m.low > Math.min(m.open, m.close)) {
      throw new RangeError(`atr: OHLC tutarsız (mum ${i})`)
    }
    if (m.closeTime <= m.openTime) throw new RangeError(`atr: kapanış açılıştan önce (mum ${i})`)
    if (i > 0 && m.openTime !== mumlar[i - 1]!.closeTime + 1) {
      throw new RangeError(`atr: mumlar ardışık değil (mum ${i - 1} → ${i})`)
    }
  }
}

/**
 * Wilder ATR(n). `mumlar` eskiden yeniye, yalnız kapanmış; en az n + 1 mum
 * (ilk mumun önceki kapanışı yok, TR'si sayılmaz). Yetmezse null.
 */
export function wilderAtr(mumlar: readonly Mum[], n: number = ATR_VARSAYILAN_N): number | null {
  if (!Number.isInteger(n) || n < 1) throw new RangeError(`atr: geçersiz periyot ${n}`)
  mumDizisiniDenetle(mumlar)
  if (mumlar.length < n + 1) return null
  let toplam = 0
  for (let i = 1; i <= n; i++) toplam += trueRange(mumlar[i - 1]!, mumlar[i]!)
  let atr = toplam / n
  for (let i = n + 1; i < mumlar.length; i++) atr = (atr * (n - 1) + trueRange(mumlar[i - 1]!, mumlar[i]!)) / n
  return atr
}
