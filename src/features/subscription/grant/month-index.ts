/**
 * AYLIK GRANT SAYACI — tek matematik, üç çağrı yeri.
 *
 * Neden ayrı dosya: aynı formül üç yerde ayrı ayrı yazılmıştı (webhook,
 * cron, satın alma). Birinde değişip diğerinde değişmemesi = ya çift grant
 * ya sıfır grant. Formül tektir; çağrı yerleri onu ithal eder.
 *
 * ÇAPA KURALI (2026-08-10): sayaç `startsAt`ten değil ÇAPADAN sayar.
 * Çapa normalde startsAt'tir. Yalnız LAPSE SONRASI YENİDEN ABONELİKTE
 * geri kaydırılır — çünkü abonelik bitip oyuncu aynı takvim ayında geri
 * döndüğünde eski monthIndex yeniden üretiliyor, SubscriptionGrantLog
 * "zaten verildi" deyip atlıyor ve oyuncu ÖDEYİP HİÇBİR ŞEY ALMIYORDU.
 */

export interface GrantAnchored {
  startsAt: Date;
  grantAnchorAt?: Date | null;
}

/** Sayacın başlangıç noktası — çapa yoksa startsAt. */
export function grantAnchorOf(sub: GrantAnchored): Date {
  return sub.grantAnchorAt ?? sub.startsAt;
}

/**
 * monthIndex = çapadan bu yana tam takvim ayı sayısı (taban 1).
 * Deterministik: Apple webhook replay edilirse aynı değer döner →
 * SubscriptionGrantLog(subscriptionId, MONTHLY_RENEWAL, monthIndex) idempotency hit.
 */
export function computeMonthIndex(anchor: Date, now: Date): number {
  const months =
    (now.getFullYear() - anchor.getFullYear()) * 12 + (now.getMonth() - anchor.getMonth());
  return Math.max(1, months);
}

/**
 * `now` anında tam olarak `index` üretecek çapayı verir (now - index ay).
 * Yeniden abonelikte kullanılır: verilen index'i o an grant ederiz, çapa da
 * bir sonraki ay index+1 üretecek şekilde kurulur — sayaç monoton devam eder,
 * eski hayatın log'larıyla çakışmaz.
 */
export function anchorForIndex(now: Date, index: number): Date {
  const anchor = new Date(now.getTime());
  anchor.setMonth(anchor.getMonth() - index);
  return anchor;
}
