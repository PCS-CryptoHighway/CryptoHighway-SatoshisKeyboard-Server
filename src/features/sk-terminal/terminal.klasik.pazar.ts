/**
 * Classic sembolü → SK pazarı (S1-h30, 2026-10-01; plan §0.4 h.30) — SAF
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Classic sembolü (`BTCUSDT`/`BTCUSD`/`BTCP1X`) → SK pazar kimliği (`BTC`).
 * Yalnız iki şart birlikte tutarsa açılış SK_1'dir: Pro listesinde
 * (`coin-kapsami.PRO_COINLER`) VE SK kural tablosunda (`sk.config.MARKETS`).
 * Tabloda olmayan Pro coini (bugün yalnız PAXG) CH_13 kalır — DAR İSTİSNA,
 * kendiliğinden kapanır: PAXG kaynaklı parametrelerle tabloya girdiği gün
 * buradaki fonksiyon onu SK_1'e çevirir (kod değişmez). Uydurma etki/ödünç/
 * kayma parametresi YAZILMAZ (Server DURUM › S1-h30 › KARAR 16, AI L241).
 *
 * Neden `*.rules.ts` değil: Pro listesi `sk-*` çemberinin dışındadır ve saf
 * kural dosyaları yalnız o çemberden ithal eder (`sk_saf_kural_guard` K1).
 * Bu dosya da saftır: `prisma`/`express` yok, yan etki yok.
 */
import { MARKET_BY_ID, type Market } from '../sk-cekirdek/sk.config'
import { PRO_COINLER, proKapsamda } from '../market/coin-kapsami'

const KOTASYON_SONEKLERI = ['USDT', 'USD', 'P1X'] as const

/** Classic sembolünün tabanı (`BTCUSDT` → `BTC`); sonek yoksa sembolün kendisi. */
export function klasikTaban(symbol: string): string {
  const s = String(symbol).trim().toUpperCase()
  for (const q of KOTASYON_SONEKLERI) {
    if (s.length > q.length && s.endsWith(q)) return s.slice(0, -q.length)
  }
  return s
}

/** Classic sembolü SK_1 ile açılır mı: Pro listesinde VE SK tablosunda. */
export function klasikPazari(symbol: string): Market | null {
  const taban = klasikTaban(symbol)
  if (!proKapsamda(taban)) return null
  return (MARKET_BY_ID as Record<string, Market | undefined>)[taban] ?? null
}

/**
 * CH_13 dar istisnası: Pro'da açılabilen ama SK kural tablosunda parametresi
 * olmayan coinler. Nöbet bu listenin TAM içeriğini tutar (sessiz büyüme yok).
 */
export const KLASIK_CH13_ISTISNASI: readonly string[] = PRO_COINLER.filter(
  (c) => !(MARKET_BY_ID as Record<string, Market | undefined>)[c],
)
