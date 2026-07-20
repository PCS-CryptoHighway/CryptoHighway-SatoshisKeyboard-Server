/**
 * Faz A (FightArena v2 "DŌJŌ") — deterministik bout simülasyonu.
 *
 * SÖZLEŞME (iOS bire bir aynısını uygular; kanonik sonuç sunucununki):
 *  - Girdi: input-tape [(tMs, verb)] — istemci ham dokunuşları kaydeder.
 *  - Her chart olayı için AYNI fiilden, ±HIT_WINDOW içinde, tüketilmemiş
 *    EN YAKIN girdi eşlenir (eşitlikte erken girdi). |dt| ≤ PERFECT_WINDOW
 *    ise PERFECT, değilse HIT; eşleşme yoksa MISS.
 *  - Eşlenmeyen her girdi UNMATCHED_PENALTY düşer — spam-tape (her kareye
 *    dokunuş basıp tüm pencereleri yakalama) sınıfını ekonomik olarak
 *    değersizleştirir. Skor tabanı 0.
 *  - Band eşikleri sabit ve HERKESE AÇIK (S/A/B/C; altı D = yenilgi).
 *    RNG YOK — aynı tape her zaman aynı skoru üretir.
 */

import { FightVerb, KataDefinition } from './kata.catalog';

export const HIT_WINDOW_MS = 150;
export const PERFECT_WINDOW_MS = 60;
export const PERFECT_SCORE = 100;
export const HIT_SCORE = 60;
export const UNMATCHED_PENALTY = 15;

/** Tape üst sınırı — en yoğun kata olay sayısının katları üstü reddedilir. */
export const TAPE_MAX_INPUTS = 400;
/** Bout süresi sonrası kabul edilen kuyruk payı (son olayın geç vuruşu). */
export const TAPE_TAIL_GRACE_MS = 2_000;

export const BAND_THRESHOLDS: ReadonlyArray<{ band: 'S' | 'A' | 'B' | 'C'; minPercent: number }> = [
  { band: 'S', minPercent: 90 },
  { band: 'A', minPercent: 75 },
  { band: 'B', minPercent: 55 },
  { band: 'C', minPercent: 25 },
];

export type FightBand = 'S' | 'A' | 'B' | 'C' | 'D';

export interface TapeInput {
  tMs: number;
  verb: FightVerb;
}

export interface SimResult {
  score: number;
  scorePercent: number;
  band: FightBand;
  perfects: number;
  hits: number;
  misses: number;
  unmatched: number;
}

const VALID_VERBS: ReadonlySet<string> = new Set(['STRIKE', 'PARRY', 'ART']);

/** Tape şekil doğrulaması — bozuksa neden metni döner (route 400 basar). */
export function validateTape(raw: unknown, kata: KataDefinition): string | null {
  if (!Array.isArray(raw)) return 'tape must be an array';
  if (raw.length > TAPE_MAX_INPUTS) return `tape exceeds ${TAPE_MAX_INPUTS} inputs`;
  const maxT = kata.durationMs + TAPE_TAIL_GRACE_MS;
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) return 'tape entry must be an object';
    const { tMs, verb } = entry as { tMs?: unknown; verb?: unknown };
    if (typeof tMs !== 'number' || !Number.isFinite(tMs)) return 'tMs must be a finite number';
    if (tMs < 0 || tMs > maxT) return 'tMs out of bout range';
    if (typeof verb !== 'string' || !VALID_VERBS.has(verb)) return 'invalid verb';
  }
  return null;
}

export function simulateBout(kata: KataDefinition, tape: TapeInput[]): SimResult {
  // Deterministik sıra: tMs artan, eşitlikte orijinal sıra (stable sort).
  const inputs = tape
    .map((input, order) => ({ ...input, order }))
    .sort((a, b) => a.tMs - b.tMs || a.order - b.order);

  const consumed = new Array<boolean>(inputs.length).fill(false);
  let perfects = 0;
  let hits = 0;
  let misses = 0;

  for (const event of kata.events) {
    let bestIdx = -1;
    let bestDt = Number.POSITIVE_INFINITY;
    for (let i = 0; i < inputs.length; i += 1) {
      if (consumed[i] || inputs[i].verb !== event.verb) continue;
      const dt = Math.abs(inputs[i].tMs - event.atMs);
      if (dt <= HIT_WINDOW_MS && dt < bestDt) {
        bestIdx = i;
        bestDt = dt;
      }
    }
    if (bestIdx >= 0) {
      consumed[bestIdx] = true;
      if (bestDt <= PERFECT_WINDOW_MS) perfects += 1;
      else hits += 1;
    } else {
      misses += 1;
    }
  }

  const unmatched = consumed.filter(c => !c).length;
  const raw = perfects * PERFECT_SCORE + hits * HIT_SCORE - unmatched * UNMATCHED_PENALTY;
  const score = Math.max(0, raw);
  const maxScore = kata.events.length * PERFECT_SCORE;
  const scorePercent = maxScore > 0 ? Math.floor((score / maxScore) * 100) : 0;

  let band: FightBand = 'D';
  for (const t of BAND_THRESHOLDS) {
    if (scorePercent >= t.minPercent) {
      band = t.band;
      break;
    }
  }

  return { score, scorePercent, band, perfects, hits, misses, unmatched };
}
