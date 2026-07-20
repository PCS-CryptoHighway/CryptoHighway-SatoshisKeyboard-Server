/**
 * Faz A (FightArena v2 "DŌJŌ") — kata kataloğu.
 *
 * Kata'lar KOD SABİTİ (DB değil): chart sunucunun tek otoritesidir,
 * chartVersion ile versiyonlanır. iOS aynı chart'ı /run/start cevabından
 * alır ve yerelde AYNI kurallarla simüle eder (görsel geri bildirim);
 * kanonik skor HER ZAMAN sunucu re-sim'idir.
 *
 * Ritim dili: bir bout ≤ 60sn; olaylar beat-grid üzerinde (BPM kata'ya
 * göre). Üç fiil:
 *   STRIKE — sağ tap (saldırı penceresi)
 *   PARRY  — sol tap (telegraf edilen saldırıyı savuşturma)
 *   ART    — yukarı swipe (doktrin sanatı; kata 3+)
 *
 * DI Challenge Rift dersi: merdiven NUMARALI ve şeffaf — sürpriz zorluk
 * yok, her kata'nın olay sayısı/sırası herkese aynı ve değişmez.
 */

export type FightVerb = 'STRIKE' | 'PARRY' | 'ART';

export interface KataEvent {
  /** Bout başlangıcından itibaren ms. */
  atMs: number;
  verb: FightVerb;
}

export interface KataDefinition {
  id: string;
  index: number;
  title: string;
  /** Kata felsefesi — DOJO GATE'te tek satır (The Reader doktrini). */
  line: string;
  chartVersion: number;
  bpm: number;
  durationMs: number;
  events: KataEvent[];
}

/** Beat-grid'den chart üretimi: pattern = beat başına fiil ya da null (es). */
function buildChart(bpm: number, startMs: number, pattern: (FightVerb | null)[]): KataEvent[] {
  const beatMs = Math.round(60_000 / bpm);
  const events: KataEvent[] = [];
  pattern.forEach((verb, i) => {
    if (verb) events.push({ atMs: startMs + i * beatMs, verb });
  });
  return events;
}

const S = 'STRIKE' as const;
const P = 'PARRY' as const;
const A = 'ART' as const;
const _ = null;

/**
 * Kata I — "FIRST BREATH" (80 BPM, 12 olay, ~18sn)
 * Yalnız STRIKE + tek PARRY tanıtımı; nefes aralıkları geniş.
 */
const KATA_01: KataDefinition = {
  id: 'kata_01',
  index: 1,
  title: 'FIRST BREATH',
  line: 'The first strike is aimed at hesitation.',
  chartVersion: 1,
  bpm: 80,
  durationMs: 20_000,
  events: buildChart(80, 2_000, [S, _, S, _, S, _, _, P, _, S, _, S, _, _, S, _, P, _, S, _, S, _, S]),
};

/**
 * Kata II — "TWIN GATES" (88 BPM, 16 olay, ~24sn)
 * STRIKE/PARRY dönüşümlü; çift vuruş blokları başlar.
 */
const KATA_02: KataDefinition = {
  id: 'kata_02',
  index: 2,
  title: 'TWIN GATES',
  line: 'Attack and defence are one gate, seen from two sides.',
  chartVersion: 1,
  bpm: 88,
  durationMs: 26_000,
  events: buildChart(88, 2_000, [
    S, S, _, P, _, S, S, _, P, _, S, _, P, P, _, S, _, S, S, _, P, _, S, _, P, _, S, S, _, P,
  ]),
};

/**
 * Kata III — "RISING ART" (92 BPM, 22 olay, ~32sn)
 * ART tanıtımı: uzun kombinasyonların mühürü yukarı swipe.
 */
const KATA_03: KataDefinition = {
  id: 'kata_03',
  index: 3,
  title: 'RISING ART',
  line: 'Technique is patience, compressed into a single motion.',
  chartVersion: 1,
  bpm: 92,
  durationMs: 36_000,
  events: buildChart(92, 2_000, [
    S, _, S, P, _, S, S, _, A, _, _, P, S, _, S, P, _, S, S, _, A, _, _, S, P, _, S, S, _, P, _, S, _, A, _, S, S, _, P, _, S, A,
  ]),
};

/**
 * Kata IV — "STORM COUNT" (100 BPM, 30 olay, ~42sn)
 * Tempo yükselir; PARRY zincirleri (fırtına sayımı) + çift ART.
 */
const KATA_04: KataDefinition = {
  id: 'kata_04',
  index: 4,
  title: 'STORM COUNT',
  line: 'Count the storm. It has fewer strikes than your fear says.',
  chartVersion: 1,
  bpm: 100,
  durationMs: 46_000,
  events: buildChart(100, 2_000, [
    S, S, _, P, P, _, S, _, A, _, S, S, P, _, S, _, P, P, _, S, S, _, A, _, S, P, S, _, P, _,
    S, S, _, P, P, _, S, A, _, S, _, S, P, _, S, S, _, P, _, S, _, A, S, _, P, S, _, S, P, S,
  ]),
};

/**
 * Kata V — "EMPTY MIRROR" (108 BPM, 40 olay, ~52sn)
 * Merdivenin tepesi: tam sözlük, en yoğun grid, üçlü ART mühürü.
 */
const KATA_05: KataDefinition = {
  id: 'kata_05',
  index: 5,
  title: 'EMPTY MIRROR',
  line: 'When the mirror is empty, the opponent disappears too.',
  chartVersion: 1,
  bpm: 108,
  durationMs: 56_000,
  events: buildChart(108, 2_000, [
    S, S, P, _, S, A, _, S, P, P, _, S, S, _, A, _, S, P, S, _, S, S, P, _, A, _, S, S, _, P,
    S, _, P, S, S, _, A, _, P, S, _, S, S, P, _, S, A, _, S, P, _, S, S, _, P, S, _, A, S, P,
    _, S, S, P, _, S, _, A, P, S, _, S, P, _, S, S, _, P, A, S,
  ]),
};

export const KATA_CATALOG: KataDefinition[] = [KATA_01, KATA_02, KATA_03, KATA_04, KATA_05];

export const kataById = (id: string): KataDefinition | undefined =>
  KATA_CATALOG.find(k => k.id === id);
