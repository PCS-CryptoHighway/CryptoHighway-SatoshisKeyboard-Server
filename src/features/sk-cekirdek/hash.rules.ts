/**
 * hash — prototipten AYNEN taşındı (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/src/sim/hash.ts` (dondurulmuş klon `SatoshisKeyboardApp/`;
 * `v1.0-prototype-frozen`). Matematik ve sayılar DEĞİŞTİRİLMEDİ; değişen
 * yalnız ithal yolları.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Uç yok, veritabanı yok, yan etki yok.
 */

// Cheap deterministic numbers for simulations that are evaluated many times a second.

export function seedHash(seed: string): number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

// A uniform number in [0, 1) for (seed, index).
export function unitHash(seed: number, index: number): number {
  let x = (seed ^ Math.imul(index | 0, 0x9e3779b1)) >>> 0
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296
}

// Smooth noise in [-1, 1] along one axis.
export function valueNoise(seed: number, x: number): number {
  const i = Math.floor(x)
  const f = x - i
  const a = unitHash(seed, i) * 2 - 1
  const b = unitHash(seed, i + 1) * 2 - 1
  const t = f * f * (3 - 2 * f)
  return a + (b - a) * t
}
