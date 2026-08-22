/**
 * EFFORT METRICS — üç skor rayının ORTAK SÖZLÜĞÜ (tek kaynak).
 *
 * ═══ KUSUR NEYDİ ═════════════════════════════════════════════════════════
 * "Gerçek oyun eylemi" üç AYRI raya ödeme yaptırıyordu ve üçü birbirinden
 * habersiz, ÜÇ AYRI yerden besleniyordu:
 *
 *   (1) SEZON  — `season.service.ts` → `XP_CONFIG`     (5 anahtar, HXP + günlük cap)
 *   (2) ORDER  — `orders.service.ts` → `ORDER_POINTS`  (4 anahtar, haftalık katkı puanı)
 *   (3) ETKİNLİK — `events.service.ts` → `tickEventScore`
 *
 * Üçüncüsünde KOD TABLOSU HİÇ YOKTU. `tickEventScore` sorgusunu doğrudan
 * `where: { status: 'ACTIVE', active: true, scoreMetric: metric }` ile atıyor,
 * `prisma/schema.prisma` ise `scoreMetric String?` — SERBEST STRING: enum yok,
 * allowlist yok. Yani "hangi eylem skor sayılır" sorusunun cevabı kısmen
 * VERİTABANINDA duruyordu ve kodda onu sınırlayan tek satır bile yoktu.
 *
 * ═══ NASIL GÖRÜNÜYORDU ═══════════════════════════════════════════════════
 * Hiçbir şey kırılmıyordu — kusurun tamamı buydu. Yeni bir çağrı noktası
 * uydurma bir metrik adıyla `tickEventScore(userId, 'X')` çağırsa, ya da
 * DB'ye `scoreMetric` alanına elle bir satır yazılsa, sistem itiraz etmez;
 * o metrik SESSİZCE bir skor kaynağına dönüşür. Aynı biçimde bir rayda
 * yapılan yazım hatası (`TRADE_COMPLETED` gibi) diğer iki rayda fark
 * edilmeden ödemeyi sıfırlar: `Record<string, …>` her anahtarı kabul eder.
 *
 * ═══ NEDEN BU ÇÖZÜM ══════════════════════════════════════════════════════
 * Aynı depoda DOĞRU DESEN zaten CANLI: `src/features/tme/tme.service.ts`
 * → `export const TME_MOVEMENT_METRICS = [...] as const` + `tickTme` içinde
 * `if (!TME_MOVEMENT_METRICS.includes(metric)) return` kapısı. İkiz bir
 * mekanizma icat etmek yerine O DESEN birebir alındı: `as const` tuple →
 * literal union tipi → hem DERLEME zamanı (yanlış anahtar TS hatası) hem
 * ÇALIŞMA zamanı (dış/DB kaynaklı string için `isEffortMetric` kapısı)
 * savunması. "Dört kopya kaçınılmaz olarak dört farklı gerçeğe ayrışır."
 *
 * ═══ ⚠ BU DOSYA EKONOMİYİ DEĞİŞTİRMEZ ════════════════════════════════════
 * Liste BUGÜNÜN GERÇEĞİDİR: `XP_CONFIG` (5) ∪ `ORDER_POINTS` (4) anahtar
 * birleşimi — ölçüldü, birebir bu beş isim. Hiçbir ödeme oranı, cap, puan
 * değeri değişmedi. Özellikle: **LFA_DROP ÜÇ RAYIN DA İÇİNDEDİR ve İÇİNDE
 * KALIYOR** (sezonda 30 HXP/gün · Order'da 2 puan · etkinlikte skor).
 * "LFA_DROP efor sayılmasın" AYRI BİR İŞTİR ve bir ekonomi kararıdır —
 * bu dosya yalnız SÖZLÜĞÜ tekleştirir, ödemeyi değiştirmez.
 *
 * Yerleşim notu: dosya `season/` altında duruyor çünkü sözlüğün en geniş
 * tablosu (`XP_CONFIG`, 5/5 anahtar) burada; `orders` ve `events` bunu
 * import eder. Ters yön (events → orders) zaten canlı bir emsaldir
 * (`events.service.ts` → `utcWeekKey` from `../orders/orders.service`).
 * Bu dosya HİÇBİR ŞEY import etmez — döngü riski yoktur.
 */

/**
 * Skor rayı ödeyen "gerçek oyun eylemi" birimleri. Liste KESİNDİR: buraya
 * bir isim eklemek üç rayı birden ilgilendirir ve `tests/season/
 * effort-metrics.test.ts` içindeki isim-isim çivilenmiş kapıyı kırar.
 * Kırılan kapı bir kaza değil, KASITLI bir onay noktasıdır.
 */
export const EFFORT_METRICS = [
  'LOGIN',
  'OMEGATSU_COMPLETE',
  'LFA_DROP',
  'TRADE_COMPLETE',
  'FIGHTARENA_BOUT',
] as const;

export type EffortMetric = (typeof EFFORT_METRICS)[number];

/**
 * ÇALIŞMA ZAMANI KAPISI — dış/DB kaynaklı `string` için.
 *
 * Neden `as` cast değil type-guard: `metric as EffortMetric` DENETLEMEZ,
 * yalnız SUSTURUR. Buradaki tek genişletme `readonly string[]` yönünde —
 * daraltma değil, o yüzden bir iddia taşımaz; daraltmayı `includes`
 * sonucunun kendisi yapar.
 */
export function isEffortMetric(metric: string): metric is EffortMetric {
  return (EFFORT_METRICS as readonly string[]).includes(metric);
}
