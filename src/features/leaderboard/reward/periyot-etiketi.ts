/**
 * Dönem adı — bildirim başlığındaki `{{period}}` yuvası için, YERELE GÖRE.
 *
 * 🔴 NEDEN VAR — ÖLÇÜLDÜ (F25.13, 2026-09-04): ilk gerçek "🏆" bildirimi
 * *"🏆 DAILY · RANK 1"* diye çıktı; Türkçe cihazda da başlık *"🏆 Daily ·
 * 1. SIRA"* olacaktı. İki gönderici de yuvaya TEK dilde ham değer basıyordu:
 * ortak servis `periodType` enum'unu (`DAILY`), LFA worker'ı `'Daily'`
 * literalini. Şablon EN+TR taşıyor, değişken tek dilde — çeviri var, teslim
 * ıskalıyor (Y-09'un ikizi).
 *
 * ⚠ ÇÖZÜM ŞABLONDA DEĞİL DEĞİŞKENDE: `{{period}}` yuvası KORUNUR (prod
 * şablonuna yeni yazım gerekmez — o yazım Reader onayı isteyen tek prod
 * işlemiydi). Değer artık yerel haritasıdır; `renderString` cihazın diline
 * göre çözer ([[render-string.ts]]).
 *
 * ⚠ SAF DOSYA — Prisma/Redis/kuyruk YOK (`odul-ozeti.ts` deseni): testi canlı
 * bağlantıya bağlamak süiti asılı bırakır ([[feedback_vakum_basari]]).
 *
 * ⚠ BİLİNMEYEN DÖNEM SESSİZCE BOŞ KALMAZ: tanınmayan bir `periodType` gelirse
 * ham değer her dilde yazılır — boş başlık, düzelttiğimiz kusurun kendisidir.
 *
 * Copy (SKILL — mono, büyük harf başlık dili; TR/EN lock-step):
 *   DAILY → GÜNLÜK / DAILY · WEEKLY → HAFTALIK / WEEKLY · MONTHLY → AYLIK / MONTHLY
 */
import type { LeaderboardPeriodType } from '@prisma/client';

/** Yerel koduna göre metin: `{ 'tr-TR': '…', 'en-US': '…' }`. */
export type YerelMetin = Readonly<Record<string, string>>;

const ETIKET: Readonly<Record<'DAILY' | 'WEEKLY' | 'MONTHLY', YerelMetin>> = {
  DAILY: { 'tr-TR': 'GÜNLÜK', 'en-US': 'DAILY' },
  WEEKLY: { 'tr-TR': 'HAFTALIK', 'en-US': 'WEEKLY' },
  MONTHLY: { 'tr-TR': 'AYLIK', 'en-US': 'MONTHLY' },
};

export function periyotEtiketi(periodType: LeaderboardPeriodType | string): YerelMetin {
  const etiket = ETIKET[periodType as keyof typeof ETIKET];
  if (etiket) return etiket;
  const ham = String(periodType);
  return { 'tr-TR': ham, 'en-US': ham };
}
