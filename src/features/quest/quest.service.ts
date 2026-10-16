/**
 * Quest Engine v1 — Dalga 11 (FAZ-2): günlük deterministik görevler.
 *
 * Kurallar:
 *  - QUESTS_ENABLED kapalıyken HERKESE available:false (dark-launch);
 *    tanımlar ayrıca active:false doğar — çifte karanlık.
 *  - Günün seti DETERMİNİSTİK ve HERKESE AYNI (dayNumber rotasyonu) —
 *    kişiye özel zorluk/baskı yok; takvim şeffaf.
 *  - Gün sınırı YALNIZ server UTC (toUtcMidnight) — tz-shopping imkânsız.
 *  - Ödül YALNIZ Gold + item; economy fasadı üzerinden idempotent
 *    (idempotencyKey `quest:<userId>:<code>:<dayKey>`).
 *  - tick FIRE-AND-FORGET: oyun yollarına sıfır etki — hata asla yukarı
 *    taşmaz (identity-mastery tick emsali).
 */

import { Prisma } from '@prisma/client';
import { classicOdulKapisi, classicOdulUygunMu } from '../sk-ilerleme/hesap';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { evaluateFlagsForUser } from '../configuration/feature-flag.service';
import { applyMutationTx, EconomyItemGrant } from '../memoryCore/economy.service';
import { toUtcMidnight, DAY_MS } from '../../utils/time';
import { skGorevleri, skGorevOdulu, skGoreviMi } from '../sk-ilerleme/gorev.service';
import type { Dil } from '../sk-ilerleme/ilerleme.metin.tr';

// Liste artık ÇALIŞMA ZAMANINDA yaşıyor (`quest.metrics.ts`): bir tip
// birleşimi derlemede silinir ve hiçbir nöbet onu sayamaz. Ölçüm bu körlüğün
// bedelini gösterdi — beş sayaç tetikleniyor, üçünün karşılığı vardı.
import type { QuestMetric } from './quest.metrics';
export type { QuestMetric };

const DAILY_SET_SIZE = 3;

const dateKeyOf = (dayKeyUtc: Date): string => dayKeyUtc.toISOString().slice(0, 10);

const rewardItems = (itemsJson: Prisma.JsonValue | null): EconomyItemGrant[] =>
  Array.isArray(itemsJson) ? (itemsJson as unknown as EconomyItemGrant[]) : [];

export interface QuestHomeEntry {
  code: string;
  title: string;
  line: string | null;
  metric: string;
  target: number;
  progress: number;
  completed: boolean;
  claimed: boolean;
  rewardGold: number;
  rewardItems: EconomyItemGrant[];
  /** DAILY = CH günün seti · ONCE = SK görevi (M2 S2-d, ömürde bir). */
  cadence?: 'DAILY' | 'ONCE';
  /** Yalnız SK satırında: varış sunucudan (metric'ten türemez). */
  route?: string | null;
}

export interface QuestHomeResult {
  available: boolean;
  serverNow: string;
  dayKey?: string;
  quests?: QuestHomeEntry[];
  /**
   * KARAR 53 (d) — günün CH (`DAILY`) görevleri bu hesapta TOPLANABİLİR mi
   * (Classic ödül yüklemi, `claimQuest` kapısıyla aynı kaynak). `false` →
   * istemci "Topla" yerine bağlama yolunu çizer; ilerleme yine akar.
   */
  rewardEligible?: boolean;
}

/** Günün deterministik seti: aktif DAILY havuzu code-sıralı, dayNumber
 *  offset'iyle DAILY_SET_SIZE görev (havuz küçükse hepsi). */
async function todaysDefinitions(now: Date) {
  const pool = await prisma.questDefinition.findMany({
    where: { active: true, cadence: 'DAILY' },
    orderBy: { code: 'asc' },
  });
  if (pool.length <= DAILY_SET_SIZE) return pool;
  const dayNumber = Math.floor(toUtcMidnight(now).getTime() / DAY_MS);
  const offset = dayNumber % pool.length;
  return Array.from({ length: DAILY_SET_SIZE }, (_, i) => pool[(offset + i) % pool.length]);
}

/** Günün atamalarını garanti eder (idempotent — unique'e dayanır). */
async function ensureAssignments(userId: string, now: Date) {
  const defs = await todaysDefinitions(now);
  if (defs.length === 0) return { defs, dayKey: toUtcMidnight(now) };
  const dayKey = toUtcMidnight(now);
  await prisma.userQuestAssignment.createMany({
    data: defs.map(d => ({
      userId,
      questId: d.id,
      dayKeyUtc: dayKey,
      target: d.target,
    })),
    skipDuplicates: true,
  });
  return { defs, dayKey };
}

export async function getQuestHome(
  userId: string,
  now: Date = new Date(),
  dil: Dil = 'en',
): Promise<QuestHomeResult> {
  const serverNow = now.toISOString();
  // M2 · S2-d: SK görevleri aynı listede, kendi bayrağıyla (CH günlük setinden bağımsız).
  const sk = await skGorevleri(userId, now, dil);
  const yalnizSk = (): QuestHomeResult =>
    sk.length > 0 ? { available: true, serverNow, quests: sk } : { available: false, serverNow };
  const flags = await evaluateFlagsForUser(userId);
  if (!flags.QUESTS_ENABLED?.enabled) return yalnizSk();

  const { defs, dayKey } = await ensureAssignments(userId, now);
  if (defs.length === 0) return yalnizSk();

  const assignments = await prisma.userQuestAssignment.findMany({
    where: { userId, dayKeyUtc: dayKey, questId: { in: defs.map(d => d.id) } },
  });
  const byQuest = new Map(assignments.map(a => [a.questId, a]));
  const rewardEligible = await classicOdulUygunMu(userId);

  return {
    available: true,
    serverNow,
    dayKey: dateKeyOf(dayKey),
    rewardEligible,
    quests: defs.map((d): QuestHomeEntry => {
      const a = byQuest.get(d.id);
      return {
        code: d.code,
        title: d.title,
        line: d.line,
        metric: d.metric,
        target: d.target,
        progress: Math.min(a?.progress ?? 0, d.target),
        completed: Boolean(a?.completedAt) || (a?.progress ?? 0) >= d.target,
        claimed: Boolean(a?.claimedAt),
        rewardGold: d.rewardGold,
        rewardItems: rewardItems(d.rewardItemsJson),
        cadence: 'DAILY' as const,
      };
    }).concat(sk),
  };
}

/**
 * Oyun olayı tick'i — FIRE-AND-FORGET. Oyun yoluna sıfır etki: hata
 * yutulur, yalnız loglanır. Atama yoksa (kullanıcı bugün hiç açmadıysa)
 * önce atamayı garanti eder — olay boşa gitmez.
 *
 * ═══ SORGU BÜTÇESİ — ÖLÇÜLDÜ, TAHMİN EDİLMEDİ (2026-08-23) ═══════════════
 * Bu fonksiyon oyunun BEŞ sıcak yolundan çağrılır (lfa.socket ×2,
 * market.deployment, leverage.deployment, fightarena, deployment.worker).
 * Yani "kaç sorgu" bir mikro-optimizasyon değil, olay başına sabit bir
 * vergidir.
 *
 * ESKİ SIRA her olayda DÖRT ifade harcıyordu:
 *   1. questDefinition.findMany      — GÜNE bağlı, KULLANICIYA değil.
 *                                      Herkes için, 24 saat boyunca AYNI
 *                                      sonucu döndüren global bir okuma.
 *   2. userQuestAssignment.createMany — günün İLK olayından sonra hep no-op
 *                                      (INSERT … ON CONFLICT DO NOTHING).
 *   3. updateMany                     — asıl iş.
 *   4. $executeRaw                    — 3 hiçbir satır artırmamışken bile.
 * (feature-flag okuması Redis'te 60 sn cache'li — DB'ye inmiyor.)
 *
 * YENİ SIRA — CACHE EKLENMEDİ, GEREKSİZ SORGU KALDIRILDI:
 *   · İYİMSER VURUŞ: önce updateMany. Atama zaten varsa (günün ilk
 *     olayından sonraki HER olay) 1. ve 2. adıma hiç ihtiyaç yok.
 *   · Sıfır satır arttıysa iki ihtimal var ve BİRBİRİNDEN AYRILIR:
 *       (a) kullanıcının bugünkü ataması hiç yok  → ensure + BİR tekrar
 *       (b) bugünün setinde bu metrik yok         → yapacak iş yok, dön
 *     Ayrımı TEK ucuz varlık sorgusu yapar (@@index([userId, dayKeyUtc])).
 *     (b) sık bir durumdur: 5 metrik var, günün seti 3 görev.
 *   · $executeRaw yalnız GERÇEKTEN bir satır arttıysa koşar — hiçbir
 *     progress değişmediyse hiçbir satır hedefi YENİ aşamaz.
 *
 * Ölçülen sonuç (tests/faz2/quest-tick-query-budget.test.ts):
 *   atama var + metrik eşleşiyor → 2 ifade (eski 4)
 *   atama var + metrik yok       → 2 ifade (eski 4)
 *   günün İLK olayı              → 6 ifade, kullanıcı başına GÜNDE BİR KEZ
 *
 * BİLİNÇLİ TAVİZ: bir QuestDefinition gün ORTASINDA aktifleşirse, ataması
 * zaten olan kullanıcı yeni görevi bir sonraki `getQuestHome`da (her uygulama
 * açılışı) alır — tick'te değil. Günün seti zaten DETERMİNİSTİK olmak üzere
 * tasarlandı; gün ortasında havuzu değiştirmek rotasyonu herkes için zaten
 * kaydırır. Bu yolu her olayda ödemek, olmayan bir senaryo için gerçek bir
 * vergidir.
 */
export async function tickQuest(
  userId: string,
  metric: QuestMetric,
  amount = 1,
  now: Date = new Date(),
): Promise<void> {
  try {
    const flags = await evaluateFlagsForUser(userId);
    if (!flags.QUESTS_ENABLED?.enabled) return;

    // ensureAssignments'ın döndürdüğü dayKey ile BİREBİR aynı saf türetme
    // (bkz. ensureAssignments: `toUtcMidnight(now)`) — sorgu gerektirmez.
    const dayKey = toUtcMidnight(now);

    const bump = () =>
      prisma.userQuestAssignment.updateMany({
        where: {
          userId,
          dayKeyUtc: dayKey,
          claimedAt: null,
          quest: { metric, active: true },
        },
        data: { progress: { increment: amount } },
      });

    let bumped = await bump();

    if (bumped.count === 0) {
      // Atama gerçekten yok mu, yoksa bugünün setinde bu metrik mi yok?
      const materialized = await prisma.userQuestAssignment.findFirst({
        where: { userId, dayKeyUtc: dayKey },
        select: { id: true },
      });
      if (!materialized) {
        // "Olay boşa gitmez": kullanıcı bugün uygulamayı hiç açmamış olabilir.
        await ensureAssignments(userId, now);
        bumped = await bump();
      }
    }

    // Hiçbir satır artmadıysa hiçbir satır hedefi YENİ aşamaz.
    if (bumped.count === 0) return;

    // Hedefi yeni aşanları tamamlandı işaretle (idempotent — null guard).
    //
    // ⚠ BURASI ÖLÜ BİR YAZMAYDI (ölçüldü 2026-08-23, sorgu bütçesi nöbeti
    // sırasında yakalandı). Aynı iş elle yazılmış `$executeRaw` ile
    // yapılıyordu ve `"dayKeyUtc" = ${dayKey}` HİÇBİR SATIRLA EŞLEŞMİYORDU:
    //   · kolon tipi `timestamp without time zone` (schema `DateTime`)
    //   · Prisma ham sorguda JS `Date` parametresini `timestamptz` gönderir
    //   · karşılaştırma oturumun TIME ZONE'una göre kayar
    // Ölçüm (yerel DB, `SHOW TIME ZONE` = Europe/Istanbul): saklanan değer
    // `2026-07-21 00:00:00`, aynı Date ile UPDATE → **0 satır**. Aynı UPDATE
    // `dayKeyUtc` koşulu olmadan → 1 satır. `::timestamp` cast'i de kurtarmaz
    // (parametre yine TZ'den geçer). Yani `completedAt` tick tarafından HİÇ
    // damgalanmıyordu; sunucu TZ'i UTC olsaydı çalışırdı — sessiz, ortama
    // bağlı bir kırık. [[feedback-cast-iddiadir]]: cast denetlemez, susturur.
    //
    // Kusur oyuncuya yansımıyordu çünkü iki yer de completedAt'a GÜVENMİYOR:
    // `getQuestHome` `completed`i `progress >= target` ile de türetiyor,
    // `claimQuest` damgayı `assignment.completedAt ?? now` ile telafi ediyor.
    // Yani her oyun olayında hiçbir şey yapmayan bir YAZMA koşuyordu.
    //
    // Artık tipli Prisma alan-referansı (`fields.target`) kullanılıyor:
    // DateTime bağlaması Prisma'nın kendi kodlamasıyla yapılır (aynı bağlama
    // yukarıdaki `bump()` içinde zaten doğru çalışıyor), elle SQL yok.
    await prisma.userQuestAssignment.updateMany({
      where: {
        userId,
        dayKeyUtc: dayKey,
        completedAt: null,
        progress: { gte: prisma.userQuestAssignment.fields.target },
      },
      data: { completedAt: now },
    });
  } catch (err) {
    logger.warn('quest.tick_failed', { userId, metric, err: String(err) });
  }
}

export interface QuestClaimResult {
  claimed: boolean;
  alreadyClaimed?: boolean;
  reward?: { gold: number; items: EconomyItemGrant[] };
}

export async function claimQuest(
  userId: string,
  questCode: string,
  now: Date = new Date(),
): Promise<QuestClaimResult> {
  // M2 · S2-d: SK görevi (`sk.` önekli, ömürde bir) kendi kapısından geçer.
  if (skGoreviMi(questCode)) return skGorevOdulu(userId, questCode, now);
  const flags = await evaluateFlagsForUser(userId);
  if (!flags.QUESTS_ENABLED?.enabled) throw new HttpError(404, 'Quests not available');
  // MİSAFİR S2 — ÇEKEN ödül kapısı; KARAR 53: Apple/Google bağlaması (`hesap.ts`).
  await classicOdulKapisi(userId);

  const def = await prisma.questDefinition.findUnique({ where: { code: questCode } });
  if (!def || !def.active) throw new HttpError(404, 'Quest not found');

  const dayKey = toUtcMidnight(now);
  const dayKeyStr = dateKeyOf(dayKey);

  return prisma.$transaction(async tx => {
    const assignment = await tx.userQuestAssignment.findUnique({
      where: {
        userId_questId_dayKeyUtc: { userId, questId: def.id, dayKeyUtc: dayKey },
      },
    });
    if (!assignment) throw new HttpError(400, 'Quest not assigned today');
    if (assignment.claimedAt) {
      return {
        claimed: false,
        alreadyClaimed: true,
        reward: { gold: def.rewardGold, items: rewardItems(def.rewardItemsJson) },
      };
    }
    if (assignment.progress < assignment.target) {
      throw new HttpError(400, 'Quest not completed yet');
    }

    // Çifte-claim yarışının serileştiği nokta: claimedAt-null koşullu update.
    const marked = await tx.userQuestAssignment.updateMany({
      where: { id: assignment.id, claimedAt: null },
      data: { claimedAt: now, completedAt: assignment.completedAt ?? now },
    });
    if (marked.count === 0) {
      return { claimed: false, alreadyClaimed: true };
    }

    const items = rewardItems(def.rewardItemsJson);
    const { mutationId, replayed } = await applyMutationTx(tx, {
      userId,
      kind: 'QUEST_REWARD',
      source: 'GAMEPLAY',
      // KAZANIM İZİ — Günlük Görevler'in her biri OYNANARAK kapanır. Merdivenin en zayıf
      // kazanılmış basamağı (günlük ve tekrarlanabilir) ama yine de
      // KAZANILMIŞ: her `EARNED_*` her satın alınmış izden güçlüdür.
      acquisition: 'EARNED_QUEST',
      // Oyuncunun okuduğu etiket — mühür defterinin `bugunkuEtiket`i.
      // KARAR 65 c: şeridin adı (Daily Op'un eski «Günlük Görev»i değil; Blok 366).
      acquisitionLabel: 'Günlük Görevler',
      deltaGold: def.rewardGold,
      items,
      idempotencyKey: `quest:${userId}:${def.code}:${dayKeyStr}`,
      refId: assignment.id,
      description: `Daily quest ${def.code} (${dayKeyStr})`,
    });
    if (replayed) {
      logger.warn('quest.claim.replayed_anomaly', { userId, quest: def.code, dayKeyStr, mutationId });
    }

    await tx.userQuestAssignment.update({
      where: { id: assignment.id },
      data: { mutationId },
    });

    logger.info('quest.claimed', { userId, quest: def.code, gold: def.rewardGold });
    return { claimed: true, reward: { gold: def.rewardGold, items } };
  });
}
