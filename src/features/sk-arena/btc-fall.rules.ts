/**
 * btc-fall — CH 1.3 BTC Fall (Unity MergeFall) kuralları, AYNEN (M4 · S5-0, 2026-09-29).
 *
 * Kaynak: kilitli Unity deposu `ch-repos/CryptoHighwayMergeFall` (salt okundu)
 * + bu repodaki 1.3 sunucu tablosu `photon/mergefall/mergefall.config.ts`.
 * M4-MIMARI-NOTU §1.1 Unity satırı · §1.2 G3/G4 · §4.4. Sayılar KARAR 10
 * gereği değişmez (oyuncunun oynadığı değer kalır; kolaylaştırma yok). Her
 * sayı KAYNAK İZİ kodu taşır (`src/content/sk/kaynak-izi/kayit.json`):
 *   EOK5SZ3D kademe + birleşme puanı · EO8HTRNH düşüş/açılış ağırlıkları ·
 *   SZ8VNN6W yeni top aralığı · SZJR136R taşma süresi · SZ6R7HA6 güç bekleme.
 *
 * Fizik belirlenimci DEĞİL (Unity 2D fizik; iOS'ta SpriteKit) → sunucu tahtayı
 * yeniden oynamaz; olay defterini TUTARLILIK denetiminden geçirir (§4.4, S5-d
 * `photon/mergefall/v2.*`). Bu dosya denetimin ve iOS `SKBtcFallKurali`nın
 * ORTAK tablosudur: kademe, ağırlık, puan, süre, tohumlu zar. Unity'de zar
 * tohumsuzdu (`UnityEngine.Random`); SK_2'de aynı ağırlıklar SUNUCU tohumundan.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Uç yok, veritabanı yok, yan etki yok.
 */

import { seedHash, unitHash } from '../sk-cekirdek/hash.rules'

/** Kademe numarası 1…9 (Unity `Tier.TIER_1…TIER_9`, `Data/Enums/Tier.cs:4`). */
export type BtcFallTier = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9

/**
 * Kademe tablosu (EOK5SZ3D). `art` = kademenin logo varlığının adı (iOS
 * `Assets.xcassets/BtcFall/`); oyuncu METNİNDE marka adı geçmez, yalnız sanat.
 * Sıra Unity prefab ölçeğiyle ölçüldü (M4 §1.2 G3: plan "PIX→BTC" yazıyordu,
 * gerçek sıra budur; T9 tepe, birleşmez).
 */
export const BTC_FALL_TIERS: ReadonlyArray<{ tier: BtcFallTier; art: string }> = [
  { tier: 1, art: 'DOGE' },
  { tier: 2, art: 'MATIC' },
  { tier: 3, art: 'USDT' },
  { tier: 4, art: 'XRP' },
  { tier: 5, art: 'NEO' },
  { tier: 6, art: 'SOL' },
  { tier: 7, art: 'ETH' },
  { tier: 8, art: 'BTC' },
  { tier: 9, art: 'PIX' },
]

export const BTC_FALL = {
  /** Tepe kademe: birleşmez; Burn/Pump etkisiz (`MergeResolver.cs:30`, `BurnPowerUpSO.cs:17`). */
  maxTier: 9 as BtcFallTier,
  /** Düşürülebilir toplar T1/T2/T3, ağırlık 5/3/2 (EO8HTRNH · `EvolutionItem.asset:25-31`). */
  dropWeights: [5, 3, 2] as const,
  /** Açılış dökümü: 12 top, T1–T4 ağırlık 4/3/2/1, 0,02 s arayla (EO8HTRNH · `MergeFall.unity:14050-14061`). */
  opening: { count: 12, weights: [4, 3, 2, 1] as const, stepMs: 20 },
  /** İki düşürme arası (SZ8VNN6W · `MergeFall.unity:12438`; kod varsayılanı 1,5 s sahnede ezilmiş). */
  dropIntervalMs: 650,
  /** Tehlike çizgisi: 0,2 s bekleme + 2 s sayaç (SZJR136R · `CapacitySensor.cs:11,63`). Kutu dışı → anında. */
  dangerGraceMs: 200,
  dangerMs: 2_000,
  /** Her güç kullanımdan sonra 5 s bekler (SZ6R7HA6 · `*PowerUpSO.asset` `cooldownTime: 5`). */
  powerCooldownMs: 5_000,
} as const

/**
 * Sunucu tutarlılık denetiminin toleransları (M4 §4.4 — denetim tablosu;
 * Unity değeri DEĞİL, ölçüm gürültüsü payı): ardışık düşürme aralığı
 * `dropIntervalMs × 0,9`'dan kısa olamaz; toplam süre sunucu saatini en çok
 * 2 s aşabilir; olay sayısı süre / 580 ms'yi geçemez.
 */
export const BTC_FALL_DENETIM = {
  dropIntervalTolerance: 0.9,
  finishSlackMs: 2_000,
  minMsPerEvent: 580,
} as const

/** Dört güç (Unity `PowerUps/*PowerUpSO.cs`); stok sunucuda (`UserItem`). */
export type BtcFallPower = 'TOKEN_BURN' | 'PUMP_IT' | 'P2P_SWAP' | 'DUST_SWEEP'
export const BTC_FALL_POWERS: readonly BtcFallPower[] = ['TOKEN_BURN', 'PUMP_IT', 'P2P_SWAP', 'DUST_SWEEP']

/**
 * Bir kademe DOĞDUĞUNDA yazılan puan (EOK5SZ3D): 2^(k−1), k = 2…9 → 2 … 256.
 * Unity her birleşmede yeni kademeyi yollar (`GameManager.cs:125-127`), sunucu
 * `MERGEFALL_TIER_SCORES[TIER_k]` ekler. T1 birleşmeyle doğmaz → 0. T10 (512)
 * 1.3 tablosunda var ama T9 birleşmediği için oyunda ULAŞILMAZ → burada 0.
 */
export function tierPoints(tier: number): number {
  if (!Number.isInteger(tier) || tier < 2 || tier > BTC_FALL.maxTier) return 0
  return 2 ** (tier - 1)
}

/** İki `tier` topu birleşince yazılan puan (yeni kademe `tier + 1`); tepe birleşmez → 0. */
export function mergePoints(tier: number): number {
  return tier >= BTC_FALL.maxTier ? 0 : tierPoints(tier + 1)
}

/**
 * Güç olayının puanı (Unity güçleri `TriggerMergeSuccess(tier + 1)` yazar):
 * TOKEN_BURN seçilen topu siler ve (k+1)'in puanını yazar · PUMP_IT topu bir
 * kademe yükseltir, (k+1)'in puanı · DUST_SWEEP en düşük kademedeki `count`
 * topu siler, her biri (k+1)'in puanı · P2P_SWAP puan yazmaz. Tepe kademede
 * Burn/Pump/Sweep etkisiz → 0.
 */
export function powerPoints(power: BtcFallPower, tier: number, count = 1): number {
  if (power === 'P2P_SWAP') return 0
  if (tier >= BTC_FALL.maxTier) return 0
  const n = power === 'DUST_SWEEP' ? Math.max(0, Math.floor(count)) : 1
  return n * tierPoints(tier + 1)
}

function agirlikliSec(weights: readonly number[], u: number): number {
  const toplam = weights.reduce((a, b) => a + b, 0)
  let r = u * toplam
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i]!
    if (r < 0) return i + 1
  }
  return weights.length
}

/** `index`. düşürülecek topun kademesi (1…3), sunucu tohumundan; iki tarafta aynı. */
export function dropTier(seed: string, index: number): BtcFallTier {
  return agirlikliSec(BTC_FALL.dropWeights, unitHash(seedHash(`${seed}:btc-fall:drop`), index)) as BtcFallTier
}

/** Açılış dökümünün `index`. topu (0…11) için kademe (1…4). */
export function openingTier(seed: string, index: number): BtcFallTier {
  return agirlikliSec(BTC_FALL.opening.weights, unitHash(seedHash(`${seed}:btc-fall:opening`), index)) as BtcFallTier
}
