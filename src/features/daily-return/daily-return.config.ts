/**
 * FAZ-2 — Daily Return 28-gün deterministik ödül takvimi.
 *
 * TEK KAYNAK: seed script (scripts/seed-daily-rewards.ts) ve CI ekonomi
 * invariant testi (tests/faz2/daily-return.abuse.test.ts) AYNI sabiti
 * import eder — DB'deki tablo bu sabitten türetilir, git+CI denetimi
 * burada korunur.
 *
 * Guardrail'ler:
 *  - P1X alanı YOK (tip seviyesinde temsil edilemez — asla eklenmez).
 *  - Tablo istemciye TAM görünür (loot box yok, sürpriz yok).
 *  - Konservatif kalibrasyon: 28 gün toplam 207 Gold (~7.4/gün) + 5 scroll.
 *    Flag-on ÖNCESİ zorunlu yeniden bakış: prod TopUp Gold tier'ları +
 *    LFA drop telemetrisiyle oranlanır (hedef: aylık ücretsiz toplam <
 *    en küçük ücretli tier). Ayar = bu tabloyu değiştir + seed rerun.
 */

export interface DailyReturnSlotDef {
  day: number;
  gold: number;
  items: { itemCode: string; quantity: number; level: number }[];
  milestone: boolean;
}

const BOOST = 'REFINEMENT_BOOST_SCROLL';
const COPY = 'REFINEMENT_COPY_SCROLL';

export const CYCLE_LENGTH = 28;

export const DAILY_RETURN_CALENDAR: DailyReturnSlotDef[] = [
  { day: 1, gold: 2, items: [], milestone: false },
  { day: 2, gold: 2, items: [], milestone: false },
  { day: 3, gold: 3, items: [], milestone: false },
  { day: 4, gold: 3, items: [], milestone: false },
  { day: 5, gold: 4, items: [], milestone: false },
  { day: 6, gold: 4, items: [], milestone: false },
  { day: 7, gold: 10, items: [{ itemCode: BOOST, quantity: 1, level: 0 }], milestone: true },
  { day: 8, gold: 4, items: [], milestone: false },
  { day: 9, gold: 4, items: [], milestone: false },
  { day: 10, gold: 5, items: [], milestone: false },
  { day: 11, gold: 5, items: [], milestone: false },
  { day: 12, gold: 5, items: [], milestone: false },
  { day: 13, gold: 6, items: [], milestone: false },
  { day: 14, gold: 15, items: [{ itemCode: COPY, quantity: 1, level: 0 }], milestone: true },
  { day: 15, gold: 6, items: [], milestone: false },
  { day: 16, gold: 6, items: [], milestone: false },
  { day: 17, gold: 6, items: [], milestone: false },
  { day: 18, gold: 7, items: [], milestone: false },
  { day: 19, gold: 7, items: [], milestone: false },
  { day: 20, gold: 7, items: [], milestone: false },
  { day: 21, gold: 20, items: [{ itemCode: BOOST, quantity: 2, level: 0 }], milestone: true },
  { day: 22, gold: 7, items: [], milestone: false },
  { day: 23, gold: 7, items: [], milestone: false },
  { day: 24, gold: 8, items: [], milestone: false },
  { day: 25, gold: 8, items: [], milestone: false },
  { day: 26, gold: 8, items: [], milestone: false },
  { day: 27, gold: 8, items: [], milestone: false },
  {
    day: 28,
    gold: 30,
    items: [
      { itemCode: BOOST, quantity: 1, level: 0 },
      { itemCode: COPY, quantity: 1, level: 0 },
    ],
    milestone: true,
  },
];

export const DAILY_RETURN_GOLD_TOTAL = 207;
