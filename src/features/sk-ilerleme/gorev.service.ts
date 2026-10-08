/**
 * SK görevleri — `/quests/home` tek listesinde, ömürde bir (M2 · S2-d)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * `M2-MIMARI-NOTU.md` §2.4 · §3.4 · §9 D8. Tanımlar `QuestDefinition`
 * (`cadence: 'ONCE'`, kod `sk.<id>`, seed `src/seed/sk-gorevler.seed.ts`);
 * atama/claim CH'nin `UserQuestAssignment`ı, gün anahtarı SABİT (1970-01-01)
 * — tekil `(userId, questId, dayKeyUtc)` ömürde bir claim'i verir.
 *
 * ═══ İLERLEME GERÇEK SAYAÇLARDAN ════════════════════════════════════════
 *  · closedTrades — kapanmış `ActiveMission` (tek defter: her piyasa, her mod)
 *  · profitableDayRun — kapanışların UTC günü başına net PnL toplamı
 *    (`craftedP1x` kapanış PnL'i + `settledP1x` önceden hasat edilen kâr;
 *    ücret gold'dur, P1X PnL'ine girmez) → `growth.rules.profitableDayRun`
 *  · forges — `SkForgeLog` satırı · packs — `SkPackOpening` satırı
 *  · streakDays — CH serisi (okunan, kırık 0)
 *  · craftTrades — Ranked sayacı bu sunucuda YOK → görev GÖSTERİLMEZ (D8)
 *
 * ═══ GÖRÜNÜRLÜK (D8: yapılmamış şey gösterilmez) ═════════════════════════
 * Şemsiye + `SK_STREAK_ENABLED` açık olmalı; `first-forge` ayrıca
 * `SK_FORGE_ENABLED`, `first-pack` `SK_PACKS_ENABLED` ister; `craft-taste`
 * sayacı doğana dek görünmez. Görünmeyen görev claim de edilemez (404).
 */
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { evaluateFlagsForUser } from '../configuration/feature-flag.service';
import { applyMutationTx } from '../memoryCore/economy.service';
import { SK_GOREV_KATALOGU, SK_GOREV_ONEKI, type SkGorevTanimi } from '../quest/quest.katalogu';
import type { QuestClaimResult, QuestHomeEntry } from '../quest/quest.service';
import { skCuzdanDurt } from '../sk-cuzdan/cuzdan.socket';
import { skAcikMi } from '../sk/sk.service';
import { bagliMi, hesapGerekli } from './hesap';
import { profitableDayRun, QUESTS, type QuestSnapshot } from './growth.rules';
import { GOREV_TR, metin, type Dil } from './ilerleme.metin.tr';
import { etkinSeri } from './seri.service';

export { SK_GOREV_ONEKI };

/** ONCE görevlerinin sabit gün anahtarı. */
export const ONCE_GUNU = new Date(0);
export const GOREV_ANAHTARI = (uid: string, code: string) => `sk-quest:${uid}:${code}`;

/** Görevin görünmesi için gereken modül bayrağı; `false` = sayacı yok, görünmez. */
const GOREV_BAYRAGI: Record<string, string | null | false> = {
  'close-10': null,
  'three-green-days': null,
  'first-forge': 'SK_FORGE_ENABLED',
  'first-pack': 'SK_PACKS_ENABLED',
  'craft-taste': false,
  'streak-3': null,
};

export type SkGorevSatiri = QuestHomeEntry & { cadence: 'ONCE'; route: string | null };

async function gorunurGorevler(uid: string): Promise<SkGorevTanimi[]> {
  if (!(await skAcikMi())) return [];
  const flags = await evaluateFlagsForUser(uid);
  if (flags.SK_STREAK_ENABLED?.enabled !== true) return [];
  return SK_GOREV_KATALOGU.filter((q) => {
    const b = GOREV_BAYRAGI[q.questId];
    return b === null || (typeof b === 'string' && flags[b]?.enabled === true);
  });
}

/**
 * Bu sunucuda SAYACI OLMAYAN alanlar (`GOREV_BAYRAGI` `false` satırlarıyla aynı
 * gerçek): `craftTrades` — Ranked sayacı yok (D8). `skAnlik` bunları 0 yazar;
 * okuyan (`/sk/path` `week`, sk-streak-gunler) 0'ı "yok" diye değil "bilinmiyor"
 * diye çizer (`haftaDurumu` → `done: null`).
 */
export const SAYACI_OLMAYAN: ReadonlySet<keyof QuestSnapshot> = new Set<keyof QuestSnapshot>(['craftTrades']);

/** Oyuncunun SK sayaçları — yalnız gerçek satırlardan. */
export async function skAnlik(uid: string, now: Date = new Date()): Promise<QuestSnapshot> {
  const [closedTrades, gunler, forges, packs, ilerleme, rewards] = await Promise.all([
    prisma.activeMission.count({ where: { userId: uid, status: 'CLOSED' } }),
    prisma.$queryRaw<Array<{ gun: Date; pnl: string }>>`
      SELECT date_trunc('day', "closedAt") AS gun, SUM("craftedP1x" + "settledP1x")::text AS pnl
      FROM "ActiveMission"
      WHERE "userId" = ${uid} AND status = 'CLOSED' AND "closedAt" IS NOT NULL
      GROUP BY 1`,
    prisma.skForgeLog.count({ where: { userId: uid } }),
    prisma.skPackOpening.count({ where: { userId: uid } }),
    prisma.userMissionProgress.findUnique({
      where: { userId: uid },
      select: { currentStreak: true, lastActiveDate: true, skGoldClaimedDay: true, skMilestone7At: true, skMilestone30At: true, skMilestone100At: true },
    }),
    // rewards — ÖDEMELİ kesim kaydı (sk-streak-gunler; web `serverCounts` ile aynı tanım:
    // KEYS ya da H2O ya da gold inmiş `SkCutoff`). Hiçbir görev okumuyor; ilk hafta gün 4 okur.
    prisma.skCutoff.count({ where: { userId: uid, OR: [{ totalKey: { gt: 0 } }, { h2oCenti: { gt: 0 } }, { goldPaid: { gt: 0 } }] } }),
  ]);
  return {
    closedTrades,
    profitableDayRun: profitableDayRun(gunler.map((g) => ({ closedAt: g.gun.getTime(), pnlNet: Number(g.pnl), waived: false }))),
    forges,
    packs,
    craftTrades: 0, // sayacı yok → `SAYACI_OLMAYAN`
    streakDays: etkinSeri(ilerleme, now).currentStreak,
    rewards,
  };
}

/** `/quests/home`a eklenecek SK satırları; SK kapalıysa boş. */
export async function skGorevleri(uid: string, now: Date = new Date(), dil: Dil = 'en'): Promise<SkGorevSatiri[]> {
  const gorunur = await gorunurGorevler(uid);
  if (gorunur.length === 0) return [];
  const [defs, anlik] = await Promise.all([
    prisma.questDefinition.findMany({ where: { code: { in: gorunur.map((q) => q.code) }, cadence: 'ONCE', active: true } }),
    skAnlik(uid, now),
  ]);
  const byCode = new Map(defs.map((d) => [d.code, d]));
  const atamalar = await prisma.userQuestAssignment.findMany({
    where: { userId: uid, dayKeyUtc: ONCE_GUNU, questId: { in: defs.map((d) => d.id) } },
  });
  const byQuest = new Map(atamalar.map((a) => [a.questId, a]));
  return gorunur.flatMap((q) => {
    const d = byCode.get(q.code);
    if (!d) return []; // tanım tohumlanmamış ya da kapatılmış: uydurma satır yok
    const kural = QUESTS.find((x) => x.id === q.questId)!;
    const m = metin(dil, GOREV_TR, q.questId, { title: kural.title, body: kural.body });
    const deger = kural.value(anlik);
    const a = byQuest.get(d.id);
    return [{
      code: d.code,
      title: m.title,
      line: m.body,
      metric: d.metric,
      target: d.target,
      progress: Math.min(deger, d.target),
      completed: deger >= d.target || Boolean(a?.completedAt),
      claimed: Boolean(a?.claimedAt),
      rewardGold: d.rewardGold,
      rewardItems: [],
      cadence: 'ONCE' as const,
      route: q.route,
    }];
  });
}

/** SK görev ödülü — ömürde bir, yalnız bağlı hesap, yalnız görünür görev. */
export async function skGorevOdulu(uid: string, code: string, now: Date = new Date()): Promise<QuestClaimResult> {
  const q = (await gorunurGorevler(uid)).find((x) => x.code === code);
  const def = q ? await prisma.questDefinition.findUnique({ where: { code } }) : null;
  if (!q || !def || !def.active || def.cadence !== 'ONCE') throw new HttpError(404, 'Quest not found');
  if (!(await bagliMi(uid))) throw hesapGerekli();

  const kural = QUESTS.find((x) => x.id === q.questId)!;
  const deger = kural.value(await skAnlik(uid, now));
  const odul = { gold: def.rewardGold, items: [] };

  const sonuc = await prisma.$transaction(async (tx) => {
    const a = await tx.userQuestAssignment.upsert({
      where: { userId_questId_dayKeyUtc: { userId: uid, questId: def.id, dayKeyUtc: ONCE_GUNU } },
      create: { userId: uid, questId: def.id, dayKeyUtc: ONCE_GUNU, target: def.target, progress: Math.min(deger, def.target) },
      update: { progress: Math.min(deger, def.target) },
    });
    if (a.claimedAt) return { claimed: false, alreadyClaimed: true, reward: odul };
    if (deger < def.target) throw new HttpError(400, 'Quest not completed yet');
    const isaret = await tx.userQuestAssignment.updateMany({
      where: { id: a.id, claimedAt: null },
      data: { claimedAt: now, completedAt: a.completedAt ?? now },
    });
    if (isaret.count === 0) return { claimed: false, alreadyClaimed: true, reward: odul };
    const { mutationId, replayed } = await applyMutationTx(tx, {
      userId: uid,
      kind: 'SK_QUEST_REWARD',
      source: 'GAMEPLAY',
      acquisition: 'EARNED_QUEST',
      acquisitionLabel: 'Quest',
      deltaGold: def.rewardGold,
      idempotencyKey: GOREV_ANAHTARI(uid, code),
      refId: a.id,
      description: `SK quest ${code}`,
    });
    if (replayed) return { claimed: false, alreadyClaimed: true, reward: odul };
    await tx.userQuestAssignment.update({ where: { id: a.id }, data: { mutationId } });
    return { claimed: true, reward: odul };
  });
  if (sonuc.claimed) {
    logger.info('sk.quest.claimed', { userId: uid, quest: code, gold: def.rewardGold });
    skCuzdanDurt(uid, 'quest');
  }
  return sonuc;
}

export function skGoreviMi(code: string): boolean {
  return code.startsWith(SK_GOREV_ONEKI);
}
