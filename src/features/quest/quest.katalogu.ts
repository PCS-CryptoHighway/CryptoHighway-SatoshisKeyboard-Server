/**
 * GÜNLÜK GÖREV KATALOĞU — içerik, koddan AYRI.
 *
 * ═══ NİYE `scripts/seed-quests.ts` İÇİNDE DEĞİL ═══════════════════════════
 * Katalog seed betiğinin içindeydi ve betik `import` edilir edilmez prisma'ya
 * bağlanıyordu. Yani içeriği SINAYAN bir test yazmak için veritabanı açmak
 * gerekiyordu — ve bu yüzden hiç yazılmadı. İçerik burada, betik yalnız yazar.
 *
 * ═══ ULAŞILABİLİRLİK YASASI (ölçüldü 2026-09-09) ═════════════════════════
 * `todaysDefinitions` günün setini HAVUZDAN GLOBAL seçer: aynı üç görev o gün
 * HERKESE düşer. Kişiye özel uygunluk kontrolü YOKTUR. Dolayısıyla bir görev
 * ancak şu koşulda katalogda yer alabilir:
 *
 *     "sayacı, o gün oyunu açan HER oyuncu tetikleyebiliyor mu?"
 *
 * Cevap hayırsa görev yazılmaz — yoksa üç günlük görevin biri, o oyuncu için
 * daha doğduğu an ÖLÜDÜR. Karanlık bir özelliğe (Fight Arena) ya da kişiye
 * verilmiş bir hakka (Reforge trial) bağlı sayaçlar bu yüzden
 * `GOREVSIZ_METRIK` altında GEREKÇESİYLE bekler.
 *
 * ═══ ÖDÜL ═════════════════════════════════════════════════════════════════
 * Yalnız Gold + refinement scroll'ları. **P1X ASLA** — o para oyunun kendi
 * içinden kazanılır, görevden dağıtılmaz.
 */

import { QUESTS } from '../sk-ilerleme/growth.rules';
import { QuestMetric } from './quest.metrics';

export interface QuestOdulItem {
  itemCode: string;
  quantity: number;
  level: number;
}

export interface QuestTanimi {
  code: string;
  title: string;
  line: string;
  metric: QuestMetric;
  target: number;
  rewardGold: number;
  rewardItems: QuestOdulItem[] | null;
}

/**
 * Gold eğrisi ÖLÇÜMDEN: mevcut üç omegatsu görevi 150 / 400 / 800 taşıyordu —
 * yani hedef büyüdükçe birim başına ödül DÜŞÜYOR (150 → 133 → 160... ≈ sabit
 * altı). Yeni kalemler o eğriyi sürdürür, kırmaz; hiçbir görev "uzun oyna,
 * orantısız kazan" demez.
 */
export const QUEST_KATALOGU: QuestTanimi[] = [
  // ─── OMEGATSU_COMPLETE — LFA'nın kalbi, her oyuncuya açık ────────────────
  {
    code: 'daily_omegatsu_1',
    title: 'FIRST CHAIN',
    line: 'Complete 1 Omegatsu',
    metric: 'OMEGATSU_COMPLETE',
    target: 1,
    rewardGold: 150,
    rewardItems: null,
  },
  {
    code: 'daily_omegatsu_3',
    title: 'CHAIN DISCIPLINE',
    line: 'Complete 3 Omegatsu',
    metric: 'OMEGATSU_COMPLETE',
    target: 3,
    rewardGold: 400,
    rewardItems: [{ itemCode: 'REFINEMENT_BOOST_SCROLL', quantity: 1, level: 0 }],
  },
  {
    code: 'daily_omegatsu_5',
    title: 'IT WILL HURT MORE.', // kanonik kısa form (üçüncü varyant yasak)
    line: 'Complete 5 Omegatsu — attack again',
    metric: 'OMEGATSU_COMPLETE',
    target: 5,
    rewardGold: 800,
    rewardItems: [{ itemCode: 'REFINEMENT_COPY_SCROLL', quantity: 1, level: 0 }],
  },
  {
    code: 'daily_omegatsu_10',
    title: 'STOP COUNTING',
    line: 'Complete 10 Omegatsu',
    metric: 'OMEGATSU_COMPLETE',
    target: 10,
    rewardGold: 1400,
    rewardItems: [{ itemCode: 'REFINEMENT_BOOST_SCROLL', quantity: 2, level: 0 }],
  },

  // ─── LFA_DROP — vuruşun karşılığı ───────────────────────────────────────
  {
    code: 'daily_drop_1',
    title: 'THE DROP',
    line: 'Earn 1 Omegatsu drop',
    metric: 'LFA_DROP',
    target: 1,
    rewardGold: 200,
    rewardItems: null,
  },
  {
    code: 'daily_drop_3',
    title: 'THE PATIENT HAND',
    line: 'Earn 3 Omegatsu drops',
    metric: 'LFA_DROP',
    target: 3,
    rewardGold: 500,
    rewardItems: [{ itemCode: 'REFINEMENT_BOOST_SCROLL', quantity: 1, level: 0 }],
  },

  // ─── TRADE_COMPLETE — Terminal ──────────────────────────────────────────
  {
    code: 'daily_trade_1',
    title: 'MARKET PULSE',
    line: 'Complete 1 Terminal trade',
    metric: 'TRADE_COMPLETE',
    target: 1,
    rewardGold: 150,
    rewardItems: null,
  },
  {
    code: 'daily_trade_3',
    title: 'CARAVAN HANDS',
    line: 'Complete 3 Terminal trades',
    metric: 'TRADE_COMPLETE',
    target: 3,
    rewardGold: 350,
    rewardItems: null,
  },
  {
    code: 'daily_trade_5',
    title: 'MIDDLE OF THE CYCLE',
    line: 'Complete 5 Terminal trades',
    metric: 'TRADE_COMPLETE',
    target: 5,
    rewardGold: 550,
    rewardItems: [{ itemCode: 'REFINEMENT_COPY_SCROLL', quantity: 1, level: 0 }],
  },
];

/**
 * ═══ SK (2.0) GÖREVLERİ — M2 · S2-d, 2026-09-28 ════════════════════════════
 * `M2-MIMARI-NOTU.md` §2.4 · §3.4: SK'nin 6 görevi aynı `QuestDefinition`
 * tablosuna yazılır (ayrı `SkQuestClaim` DOĞMAZ), `/quests/home` TEK liste.
 * Ama CH günlük havuzundan AYRI durur, çünkü üç şeyi farklıdır:
 *  · `cadence: 'ONCE'` — ömürde bir; `todaysDefinitions` yalnız DAILY çeker,
 *    günün herkese-aynı rotasyonuna GİRMEZ (ulaşılabilirlik yasası korunur).
 *  · İlerleme `tickQuest` ile SAYILMAZ; SK sayaçlarından OKUNUR
 *    (`sk-ilerleme/gorev.service.ts`). Bu yüzden metric'leri `QUEST_METRICS`e
 *    girmez (G5 "her sayaç tetiklenir" onları beklemez).
 *  · Varış metric'ten türemez: satır sunucudan `route` ile iner. CH
 *    `QuestStripView#hedef` bilinmeyen metric'e GO çizmez (uydurma rota
 *    yok); SK rotası iOS'ta I3-d/I3-k'nın işi — `quest-rota-kapsami` nöbeti
 *    bu yüzden yalnız CH literal metric'lerini sayar, SK satırları sabit
 *    adla (`SK_GOREV_OLCUSU`) yazılır.
 * Metin ve sayılar tek kaynaktan: `sk-ilerleme/growth.rules.ts` `QUESTS`
 * (TR `ilerleme.metin.tr.ts`). Ödül yalnız gold (P1X ASLA).
 */
export const SK_GOREV_ONEKI = 'sk.';

/** Görev kimliği → okunan SK sayacı (bilgi amaçlı `metric`). */
export const SK_GOREV_OLCUSU: Record<string, string> = {
  'close-10': 'SK_CLOSED_TRADES',
  'three-green-days': 'SK_PROFITABLE_DAY_RUN',
  'first-forge': 'SK_REFORGES',
  'first-pack': 'SK_PACKS_OPENED',
  'craft-taste': 'SK_RANKED_TRADES',
  'streak-3': 'SK_STREAK_DAYS',
};

/** Görev kimliği → oyuncunun gideceği yer (`trial.rules` `PathRoute`); null = gidilecek ekran yok. */
export const SK_GOREV_ROTASI: Record<string, string | null> = {
  'close-10': '/terminal',
  'three-green-days': '/terminal',
  'first-forge': '/forge',
  'first-pack': '/packs',
  'craft-taste': '/terminal',
  'streak-3': null,
};

export interface SkGorevTanimi {
  code: string;
  questId: string;
  title: string;
  line: string;
  metric: string;
  target: number;
  rewardGold: number;
  route: string | null;
}

export const SK_GOREV_KATALOGU: SkGorevTanimi[] = QUESTS.map(q => ({
  code: `${SK_GOREV_ONEKI}${q.id}`,
  questId: q.id,
  title: q.title,
  line: q.body,
  metric: SK_GOREV_OLCUSU[q.id]!,
  target: q.goal,
  rewardGold: q.gold,
  route: SK_GOREV_ROTASI[q.id] ?? null,
}));
