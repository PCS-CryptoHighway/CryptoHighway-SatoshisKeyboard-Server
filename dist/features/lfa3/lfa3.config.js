"use strict";
/**
 * LFA3 Game Configuration (Combo-based system backup)
 * Combo to USD conversion rate ve diğer oyun ayarları
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.OVERLOAD_DURATION_MS = exports.MIN_CLAIM_COMBO = exports.COMBO_PER_USD = void 0;
exports.comboToUsd = comboToUsd;
exports.comboToUsdNumber = comboToUsdNumber;
// Combo -> USD dönüşüm oranı
// Örnek: 1000 combo = 1 USD demek için COMBO_PER_USD = 1000
exports.COMBO_PER_USD = 1000;
// Minimum claim edilebilir combo sayısı
exports.MIN_CLAIM_COMBO = 100;
// Overload süresi (milisaniye) - şu an validation için kullanılmıyor ama ileride
exports.OVERLOAD_DURATION_MS = 10000;
/**
 * Combo sayısını USD'ye çevirir.
 * @param combo - Toplam combo sayısı
 * @returns USD miktarı (Decimal uyumlu string)
 */
function comboToUsd(combo) {
    const usd = combo / exports.COMBO_PER_USD;
    return usd.toFixed(2);
}
/**
 * Combo sayısını USD number olarak döner.
 */
function comboToUsdNumber(combo) {
    return combo / exports.COMBO_PER_USD;
}
//# sourceMappingURL=lfa3.config.js.map