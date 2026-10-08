/**
 * packs — prototipten AYNEN taşındı (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/src/sim/packs.ts` (dondurulmuş klon `SatoshisKeyboardApp/`;
 * `v1.0-prototype-frozen`). Matematik ve sayılar DEĞİŞTİRİLMEDİ; değişen
 * yalnız ithal yolları.
 *
 * ⚠ OYUNCU METNİ (M2 · S2-c, 2026-09-28): mekaniğin adı **Quantum Reforge**
 *   (T18 mühürlü, M2 §9 D1) — prototipin "Forge materials" cümlesi bu ada
 *   çekildi. Sayılar ve kimlikler aynen.
 *
 * OYUNCU METNİ DİLİ (Blok 113, DERSLER KARAR 82): `name`, `blurb` ve oran
 *   `label` EN kod metnidir; istemci seçili dilde i18n `paket:ad.<id>`,
 *   `paket:blurb.<id>`, `paket:oran.<paket>.<oran>` okur. EN değerleri bu
 *   dosyayla bayt bayt aynı (`tests/sk/sk-tr-paket-forge.test.ts` O1/A1).
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Uç yok, veritabanı yok, yan etki yok.
 */

import { cosmeticsOfRarity, type CosmeticDef, type Rarity } from './cosmetics.rules'

// Scroll and cosmetic packs with public odds. An item from a pack can be sold back to the game for 85% of the
// pack price, only at the moment of opening. Drops can't be cashed. Bad luck costs at most 15%.

export type PackCurrency = 'gold' | 'h2o' | 'keys'
export type PackPrice = Record<PackCurrency, number>

export type PackReward = { type: 'scrolls'; copy: number; boost: number } | { type: 'cosmetic'; rarity: Rarity }

export type OddsRow = { id: string; label: string; weightBps: number; rarity: Rarity; reward: PackReward }

export type PackDef = { id: 'scroll' | 'cosmetic'; name: string; blurb: string; price: PackPrice; chainFee: PackPrice; odds: OddsRow[] }

export const BUYBACK_RATE = 0.85

export const PACKS: readonly PackDef[] = [
  {
    id: 'scroll',
    name: 'Scroll Pack',
    blurb: 'Quantum Reforge materials: Copy Scrolls and Boost Scrolls.',
    price: { gold: 120, h2o: 30, keys: 1.5 },
    chainFee: { gold: 1, h2o: 0.2, keys: 0.01 },
    odds: [
      { id: 'copy-1', label: '1 Copy Scroll', weightBps: 5_500, rarity: 'common', reward: { type: 'scrolls', copy: 1, boost: 0 } },
      { id: 'copy-3', label: '3 Copy Scrolls', weightBps: 2_200, rarity: 'rare', reward: { type: 'scrolls', copy: 3, boost: 0 } },
      { id: 'boost-1', label: '1 Boost Scroll', weightBps: 1_800, rarity: 'rare', reward: { type: 'scrolls', copy: 0, boost: 1 } },
      { id: 'boost-2', label: '2 Boost Scrolls', weightBps: 450, rarity: 'epic', reward: { type: 'scrolls', copy: 0, boost: 2 } },
      { id: 'boost-5', label: '5 Boost Scrolls', weightBps: 50, rarity: 'relic', reward: { type: 'scrolls', copy: 0, boost: 5 } },
    ],
  },
  {
    id: 'cosmetic',
    name: 'Cosmetic Pack',
    blurb: 'Keycaps, animations, badges, frames and profile pictures.',
    price: { gold: 200, h2o: 45, keys: 2.5 },
    chainFee: { gold: 1, h2o: 0.2, keys: 0.01 },
    odds: [
      { id: 'common', label: 'Common cosmetic', weightBps: 6_200, rarity: 'common', reward: { type: 'cosmetic', rarity: 'common' } },
      { id: 'rare', label: 'Rare cosmetic', weightBps: 2_800, rarity: 'rare', reward: { type: 'cosmetic', rarity: 'rare' } },
      { id: 'epic', label: 'Epic cosmetic', weightBps: 850, rarity: 'epic', reward: { type: 'cosmetic', rarity: 'epic' } },
      { id: 'relic', label: 'Relic cosmetic', weightBps: 150, rarity: 'relic', reward: { type: 'cosmetic', rarity: 'relic' } },
    ],
  },
]

export const PACK_BY_ID = Object.fromEntries(PACKS.map((p) => [p.id, p])) as Record<PackDef['id'], PackDef>

// Walks the odds table with a roll in basis points.
export function pickOdds(pack: PackDef, bps: number): OddsRow {
  let acc = 0
  for (const row of pack.odds) {
    acc += row.weightBps
    if (bps < acc) return row
  }
  return pack.odds[pack.odds.length - 1]
}

// A second roll picks the exact cosmetic within the rarity.
export function pickCosmetic(rarity: Rarity, bps: number): CosmeticDef {
  const pool = cosmeticsOfRarity(rarity)
  return pool[Math.min(pool.length - 1, Math.floor((bps / 10_000) * pool.length))]
}

export function buybackAmount(pack: PackDef, currency: PackCurrency): number {
  return Math.round(pack.price[currency] * BUYBACK_RATE * 100) / 100
}
