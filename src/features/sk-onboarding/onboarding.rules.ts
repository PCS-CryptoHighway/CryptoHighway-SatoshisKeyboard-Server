/**
 * Uyanışın beat sırası ve ilerleme kuralı (M1-C · S1, 2026-09-24).
 *
 * Kaynak: `sk-prototype/src/config/onboarding-beats.ts` (12 beat) + `BeatId`
 * tipindeki `waking` ara hâli = **13 beat**. Sıra iOS
 * `CryptoHighway/SK/Cekirdek/SKUyanisVuruslari.swift` ile BİREBİR;
 * `tests/sk/sk-onboarding.test.ts` iki listeyi karşılaştırır (sözleşme yasası).
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Saat yok, yan etki yok.
 */

export const SK_BEATS = [
  'intro',
  'prompt',
  'waking',
  'awake',
  'strike-offer',
  'strike-live',
  'strike-result',
  'leaderboard',
  'connect',
  'identity',
  'arcade-call',
  'arcade-locked',
  'arcade-result',
] as const

export type SkBeat = (typeof SK_BEATS)[number]

export function isSkBeat(value: unknown): value is SkBeat {
  return typeof value === 'string' && (SK_BEATS as readonly string[]).includes(value)
}

export function beatIndex(beat: SkBeat): number {
  return SK_BEATS.indexOf(beat)
}

/**
 * MONOTON İLERLEME: yeni beat yalnız mevcut beat'ten İLERİDEYSE kayda geçer.
 * Geri ya da aynı beat kaydı düşürmez (oyuncu uyanışı tekrar izleyebilir,
 * sunum paneli beat'e atlayabilir — ulaşılan en ileri nokta değişmez).
 * İleri atlama serbesttir ve GERÇEK bir yoldur: cüzdan sheet'inde "Not now"
 * `connect`ten doğrudan `arcade-call`a geçer, `identity` hiç görülmez
 * (`sk-prototype/src/screens/onboarding/ConnectStage.tsx`).
 */
export function advanceBeat(current: SkBeat | null, next: SkBeat): { beat: SkBeat; advanced: boolean } {
  if (current == null) return { beat: next, advanced: true }
  if (beatIndex(next) > beatIndex(current)) return { beat: next, advanced: true }
  return { beat: current, advanced: false }
}
