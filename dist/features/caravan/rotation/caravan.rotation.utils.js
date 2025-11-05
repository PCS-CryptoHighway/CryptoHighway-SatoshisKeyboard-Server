"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.setUtcHour = setUtcHour;
exports.addExactDaysUtc = addExactDaysUtc;
/**
 * Gelen bir ISO tarih/saat string'ini alır ve saatini
 * belirtilen UTC saatine ayarlar.
 * @param isoString - 'YYYY-MM-DDTHH:mm:ss.sssZ' formatında bir tarih.
 * @param hour - Ayarlanacak UTC saat.
 * @returns {Date} - Saati ayarlanmış yeni bir Date nesnesi.
 */
function setUtcHour(isoString, hour) {
    const dt = new Date(isoString);
    dt.setUTCHours(hour, 0, 0, 0); // Saati ayarla, dakika/saniye/ms sıfırla
    return dt;
}
/**
 * Verilen bir başlangıç tarihine belirtilen gün sayısını ekler.
 * @param startDate - Başlangıç tarihi Date nesnesi.
 * @param days - Eklenecek gün sayısı (1 veya 7).
 * @returns {Date} - Yeni bir Date nesnesi.
 */
function addExactDaysUtc(startDate, days) {
    const endDate = new Date(startDate.getTime());
    endDate.setUTCDate(endDate.getUTCDate() + days); // Bu yöntem DST gibi saat kaymalarından etkilenmez
    return endDate;
}
//# sourceMappingURL=caravan.rotation.utils.js.map