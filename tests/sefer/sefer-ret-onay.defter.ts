/**
 * Sefer ret metinleri · ONAYLI DEFTER (Blok 410 · 410c; DERSLER KARAR 81 c — yazan onaylamaz).
 *
 * Onay 96 (`DENETIM-TR-ONAY-96-SEFER-2026-10-23.md`, başka göz): 3 ONAY + 1 DÜZELT. DÜZELT baytı
 * (`tuketilirRetTr` «Harcanan …») Python ile okuyanın baytına eşit yazıldı → orkestra kuralı 10-22, satır defterde.
 * Mühür = sha256(UTF-8)[:12]. Bayt değişirse mühür tutmaz (`sefer-ret-onay-96.test.ts`); yeni ret anahtarı
 * defterde değilse de kırmızı — yeni bayt onaysız doğar ve okumaya gider.
 */
export const SEFER_RET_ONAYLI: Readonly<Record<string, { muhur: string; onay: number }>> = {
  tuketilirRetEn: { muhur: 'a1c8e64ab29f', onay: 96 },
  tuketilirRetTr: { muhur: '0acbec56fbb5', onay: 96 },
  techizatDegilRetEn: { muhur: 'ccd4baab015b', onay: 96 },
  techizatDegilRetTr: { muhur: '6a32465ed1a5', onay: 96 },
};
