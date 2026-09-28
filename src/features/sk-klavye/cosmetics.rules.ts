/**
 * cosmetics — prototipten AYNEN taşındı (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/src/sim/cosmetics.ts` (dondurulmuş klon `SatoshisKeyboardApp/`;
 * `v1.0-prototype-frozen`). Matematik ve sayılar DEĞİŞTİRİLMEDİ; değişen
 * yalnız ithal yolları.
 *
 * ⚠ OYUNCU METNİ (M2 · S2-c, 2026-09-28): oyuncuya "Forge" denmez (T18,
 *   M2 §9 D1) — `frame-forge-iron`un adı "Forge Iron" → "Anvil Iron" (kendi
 *   cümlesi "Hammered at the anvil."). Kimlik İÇ ANAHTARDIR, değişmez.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Uç yok, veritabanı yok, yan etki yok.
 */

export type Rarity = 'common' | 'rare' | 'epic' | 'relic'
export type CosmeticKind = 'keycaps' | 'animation' | 'badge' | 'frame' | 'pfp'

export type CosmeticDef = { id: string; kind: CosmeticKind; name: string; rarity: Rarity; blurb: string }

export const RARITY_LABEL: Record<Rarity, string> = { common: 'Common', rare: 'Rare', epic: 'Epic', relic: 'Relic' }
export const KIND_LABEL: Record<CosmeticKind, string> = { keycaps: 'Keycaps', animation: 'Animation', badge: 'Badge', frame: 'Frame', pfp: 'Profile picture' }

export const COSMETICS: readonly CosmeticDef[] = [
  { id: 'caps-phosphor', kind: 'keycaps', name: 'Amber Phosphor', rarity: 'common', blurb: 'Keycaps with a faint phosphor afterglow.' },
  { id: 'caps-cold-wallet', kind: 'keycaps', name: 'Cold Wallet', rarity: 'rare', blurb: 'Frosted caps that never touch the internet.' },
  { id: 'caps-whitepaper', kind: 'keycaps', name: 'Whitepaper Ivory', rarity: 'epic', blurb: 'Nine pages of ivory, typeset in amber.' },
  { id: 'caps-genesis', kind: 'keycaps', name: 'Genesis Block', rarity: 'relic', blurb: 'Block zero, one cap at a time.' },
  { id: 'anim-cursor', kind: 'animation', name: 'Blinking Cursor', rarity: 'common', blurb: 'A cursor that waits with you.' },
  { id: 'anim-hash-rain', kind: 'animation', name: 'Hash Rain', rarity: 'rare', blurb: 'Hex drizzle on every keystroke.' },
  { id: 'anim-ember-trail', kind: 'animation', name: 'Ember Trail', rarity: 'epic', blurb: 'Embers follow your fingers.' },
  { id: 'anim-block-reward', kind: 'animation', name: 'Block Reward Burst', rarity: 'relic', blurb: 'A burst of light when a winning trade closes.' },
  { id: 'badge-night-shift', kind: 'badge', name: 'Night Shift', rarity: 'common', blurb: 'Traded while the city slept.' },
  { id: 'badge-diamond-keys', kind: 'badge', name: 'Diamond Keys', rarity: 'rare', blurb: 'Held through the shake.' },
  { id: 'badge-nonce-hunter', kind: 'badge', name: 'Nonce Hunter', rarity: 'epic', blurb: 'Kept trying until the hash fit.' },
  { id: 'badge-first-light', kind: 'badge', name: 'First Light', rarity: 'relic', blurb: 'Woke a keyboard that slept since 2009.' },
  { id: 'frame-scanline', kind: 'frame', name: 'Scanline', rarity: 'common', blurb: 'A thin CRT border.' },
  { id: 'frame-forge-iron', kind: 'frame', name: 'Anvil Iron', rarity: 'rare', blurb: 'Hammered at the anvil.' },
  { id: 'frame-merkle', kind: 'frame', name: 'Merkle Root', rarity: 'epic', blurb: 'Every branch leads back to you.' },
  { id: 'frame-sealed-vault', kind: 'frame', name: 'Sealed Vault', rarity: 'relic', blurb: 'Locked, audited, unchangeable.' },
  { id: 'pfp-keycap-skull', kind: 'pfp', name: 'Keycap Skull', rarity: 'common', blurb: 'Printed on a spare cap.' },
  { id: 'pfp-amber-owl', kind: 'pfp', name: 'Amber Owl', rarity: 'rare', blurb: 'Watches the tape all night.' },
  { id: 'pfp-cipher-mask', kind: 'pfp', name: 'Cipher Mask', rarity: 'epic', blurb: 'No name, only a key.' },
  { id: 'pfp-lost-keyboard', kind: 'pfp', name: 'The Lost Keyboard', rarity: 'relic', blurb: 'The one that went dark.' },
]

// Earned only at Daily Streak milestones, never from packs.
export const STREAK_COSMETICS: readonly CosmeticDef[] = [
  { id: 'caps-pilot-light', kind: 'keycaps', name: 'Pilot Light', rarity: 'rare', blurb: 'Seven days lit. A small flame under every cap.' },
  { id: 'badge-streak-7', kind: 'badge', name: 'Seven Sunrises', rarity: 'rare', blurb: 'A week without a missed day.' },
  { id: 'anim-steady-flame', kind: 'animation', name: 'Steady Flame', rarity: 'epic', blurb: 'Thirty days in, the flame stops flickering.' },
  { id: 'badge-streak-30', kind: 'badge', name: 'Thirty Candles', rarity: 'epic', blurb: 'A month of opening the terminal.' },
  { id: 'frame-eternal-flame', kind: 'frame', name: 'Hundred-Day Flame', rarity: 'relic', blurb: 'A frame that has burned for a hundred days.' },
  { id: 'badge-streak-100', kind: 'badge', name: 'Hundred Days', rarity: 'relic', blurb: 'Every single day for a hundred days.' },
]

export const COSMETIC_BY_ID = Object.fromEntries([...COSMETICS, ...STREAK_COSMETICS].map((c) => [c.id, c])) as Record<string, CosmeticDef>

export function cosmeticsOfRarity(rarity: Rarity): CosmeticDef[] {
  return COSMETICS.filter((c) => c.rarity === rarity)
}
