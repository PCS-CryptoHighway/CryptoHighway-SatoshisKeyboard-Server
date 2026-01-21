/**
 * LFA3 Game Configuration (Combo-based system backup)
 * Combo to USD conversion rate ve diğer oyun ayarları
 */

// Combo -> USD dönüşüm oranı
// Örnek: 1000 combo = 1 USD demek için COMBO_PER_USD = 1000
export const COMBO_PER_USD = 1000;

// Minimum claim edilebilir combo sayısı
export const MIN_CLAIM_COMBO = 100;

// Overload süresi (milisaniye) - şu an validation için kullanılmıyor ama ileride
export const OVERLOAD_DURATION_MS = 10000;

/**
 * Combo sayısını USD'ye çevirir.
 * @param combo - Toplam combo sayısı
 * @returns USD miktarı (Decimal uyumlu string)
 */
export function comboToUsd(combo: number): string {
  const usd = combo / COMBO_PER_USD;
  return usd.toFixed(2);
}

/**
 * Combo sayısını USD number olarak döner.
 */
export function comboToUsdNumber(combo: number): number {
  return combo / COMBO_PER_USD;
}
