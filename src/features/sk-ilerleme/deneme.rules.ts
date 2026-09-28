/**
 * deneme — sunucunun trial kararları, SAF (M2 · S2-d, 2026-09-28)
 *
 * Prototipte bu kararlar mağazanın içindeydi (`store.ts` `replayTrial`,
 * `endTrialReplay`, rehberin `FirstSteps` listesi). Sunucuda veritabanından
 * AYRI dururlar ki testleri DB istemesin; servis (`deneme.service.ts`,
 * `yol.service.ts`) yalnız okur-yazar, kararı buradan alır.
 *
 * ═══ PROTOTİPTEN AYRILAN (M2-MIMARI-NOTU §2.9 · §4.4 KARARI) ══════════════
 *  · Replay GÜNDE BİR (bütün kademeler toplamı), prototipte kademe başına
 *    günde birdi. Şema tek gün + tek kademe taşır (`SkWallet.trialReplayDay`,
 *    `trialReplayTier`), sözleşme 409 `REPLAY_USED`.
 *  · Sunum panelinin "zorla replay"i yok (2.0'da sunum modu yok).
 *  · Rehber en çok ÜÇ adım gösterir, tek "sıradaki" (§9 D7).
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`).
 */

import { DEMO } from '../sk-cekirdek/sk.config'
import type { Tier } from '../sk-klavye/keyboard.rules'
import { TRIAL_UNLOCKS } from './trial.rules'

export const DAY_MS = 86_400_000

/** UTC gün numarası (1970'ten beri). `SkWallet.trialReplayDay`, `skGoldClaimedDay`. */
export function utcGun(ms: number): number {
  return Math.floor(ms / DAY_MS)
}

export function utcGunAnahtari(ms: number): string {
  return new Date(utcGun(ms) * DAY_MS).toISOString().slice(0, 10)
}

export type ReplayKarari = 'ok' | 'no-wallet' | 'not-started' | 'busy' | 'used' | 'unknown-tier'

export type ReplayDurumu = {
  bagli: boolean
  trialStartedAt: number | null
  /** Hâlâ canlı (bitişi ileride) bir deneme klavyesi var mı — ilk 30 dk dahil. */
  canliDenemeVar: boolean
  trialReplayDay: number | null
}

/** Rehberden replay: bağlı hesap, deneme bir kez başlamış, canlı deneme yok, bugün kullanılmamış. */
export function replayKarari(d: ReplayDurumu, tier: string, now: number): ReplayKarari {
  if (!TRIAL_UNLOCKS.some((u) => u.tier === tier)) return 'unknown-tier'
  if (!d.bagli) return 'no-wallet'
  if (d.trialStartedAt == null) return 'not-started'
  if (d.canliDenemeVar || now < d.trialStartedAt + DEMO.trial.durationMs) return 'busy'
  if (d.trialReplayDay != null && d.trialReplayDay === utcGun(now)) return 'used'
  return 'ok'
}

export function replayBitisi(now: number): number {
  return now + DEMO.trial.replayMs
}

/** Kademenin denemedeki kalıbı (Paragon +30 · Ancient +150 · Legendary +250). */
export function acilimOf(tier: Tier) {
  return TRIAL_UNLOCKS.find((u) => u.tier === tier) ?? null
}

/** İlk 30 dakikada bu ana dek açılmış olması gereken kademeler (bitişten önce). */
export function acilmasiGerekenler(startedAt: number, now: number) {
  const bitis = startedAt + DEMO.trial.durationMs
  if (now >= bitis) return []
  return TRIAL_UNLOCKS.filter((u) => u.atMs <= now - startedAt)
}

export const REHBER_GORUNUR_ADIM = 3

/**
 * Rehber penceresi (§9 D7): bitmemiş adımlardan en çok ÜÇÜ, sırayla; ilki
 * "sıradaki". Bitenler listede görünmez, sayılır (`GUIDE n/N`).
 */
export function rehberPenceresi<T extends { id: string }>(adimlar: readonly T[], bitti: (a: T) => boolean) {
  const kalan = adimlar.filter((a) => !bitti(a))
  const pencere = kalan.slice(0, REHBER_GORUNUR_ADIM).map((a, i) => ({ adim: a, current: i === 0 }))
  return { pencere, done: adimlar.length - kalan.length, total: adimlar.length }
}
