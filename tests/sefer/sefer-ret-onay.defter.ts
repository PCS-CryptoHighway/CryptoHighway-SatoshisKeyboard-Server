/**
 * Sefer ret metinleri · ONAYLI DEFTER (Blok 410 · 410c; DERSLER KARAR 81 c — yazan onaylamaz).
 *
 * Onay 96 (`DENETIM-TR-ONAY-96-SEFER-2026-10-23.md`, başka göz): 3 ONAY + 1 DÜZELT. DÜZELT baytı
 * (`tuketilirRetTr` «Harcanan …») Python ile okuyanın baytına eşit yazıldı → orkestra kuralı 10-22, satır defterde.
 * Mühür = sha256(UTF-8)[:12]. Bayt değişirse mühür tutmaz (`sefer-ret-onay-96.test.ts`); yeni ret anahtarı
 * defterde değilse de kırmızı — yeni bayt onaysız doğar ve okumaya gider.
 */
export const SEFER_RET_ONAYLI: Readonly<Record<string, { muhur: string; onay: number }>> = {
  // KARAR 131 (c) baytı «Spent items …»; onay 102 (`DENETIM-TR-ONAY-102-SEFER-EN-2026-10-23.md`) ONAY.
  tuketilirRetEn: { muhur: 'a9a3aebf7075', onay: 102 },
  tuketilirRetTr: { muhur: '4cdcb2126c77', onay: 293 },
  techizatDegilRetEn: { muhur: 'ccd4baab015b', onay: 96 },
  techizatDegilRetTr: { muhur: '6a32465ed1a5', onay: 96 },
};

/**
 * Onaysız (yazan onaylamaz, KARAR 81 c). Yeni ret baytı buraya doğar; okuma onaylı deftere taşır.
 * Tarihçe: `tuketilirRetEn` onay 96'da «Consumables …» (a1c8e64ab29f) ile ONAY aldı; KARAR 131 (c) «Spent items …»
 * yazdırdı, satır burada bekledi ve onay 102 ile onaylı deftere geçti.
 */
export const SEFER_RET_ONAYSIZ: readonly string[] = [];
