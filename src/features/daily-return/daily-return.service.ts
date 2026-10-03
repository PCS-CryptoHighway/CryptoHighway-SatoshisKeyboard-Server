/**
 * FAZ-2 — Daily Return çekirdeği (login takvimi + kozmetik seri).
 *
 * Tasarım kararları (plan: continue-nifty-pnueli.md):
 *  - Ledger-tek-kaynak: DailyReturnClaim satırları; ayrı state tablosu yok.
 *    Current streak son satırdan, longest MAX(streak)'ten türetilir.
 *  - Gün sınırı YALNIZ server UTC 00:00 — hiçbir fonksiyon istemciden
 *    tarih/tz almaz (tz-shopping imkânsız). `now` yalnız TESTLER için
 *    injectable'dır; HTTP katmanı hiçbir zaman geçirmez.
 *  - Çifte-claim birincil savunması DB unique'i ([userId, dayKeyUtc]);
 *    claim insert'i transaction'ın İLK yazısıdır — yarışta kaybeden P2002
 *    ile düşer, Redis correctness'e girmez.
 *  - Flag gate SERVİSTE: DAILY_ENABLED kapalıyken home available:false,
 *    claim 403 NOT_AVAILABLE — route/controller thin kalır, ikinci giriş
 *    yolu unutulamaz.
 *  - cycleDay (1..28, yalnız claim ile ilerler, kaçırmada sıfırlanmaz,
 *    28'de sarar) ile streak (ardışık gün; kaçırmada 1'e döner) AYRI
 *    kavramlardır. Streak Taş 1'de tamamen kozmetiktir.
 */

import { Prisma } from '@prisma/client';
import { sendRewardEvent } from '../reward/reward.queue';
import { classicOdulKapisi, classicOdulUygunMu } from '../sk-ilerleme/hesap';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { toUtcMidnight, DAY_MS } from '../../utils/time';
import { evaluateFlagsForUser } from '../configuration/feature-flag.service';
import { applyMutationTx } from '../memoryCore/economy.service';
import { CYCLE_LENGTH } from './daily-return.config';
import {
  DailyClaimResultDto,
  DailyHomeDto,
  DailyReturnItemGrantDto,
  DailyTrackSlotDto,
} from './daily-return.types';

const dateKeyOf = (dayKeyUtc: Date): string => dayKeyUtc.toISOString().slice(0, 10);

const slotItems = (itemsJson: Prisma.JsonValue | null): DailyReturnItemGrantDto[] =>
  Array.isArray(itemsJson) ? (itemsJson as unknown as DailyReturnItemGrantDto[]) : [];

const isUniqueViolationOn = (e: unknown, targets: string[]): boolean => {
  if (!(e instanceof Prisma.PrismaClientKnownRequestError) || e.code !== 'P2002') return false;
  const target = e.meta?.target;
  const hit = Array.isArray(target) ? target.join(',') : String(target ?? '');
  return targets.some(t => hit.includes(t));
};

async function isDailyEnabled(userId: string): Promise<boolean> {
  const flags = await evaluateFlagsForUser(userId);
  return flags.DAILY_ENABLED?.enabled === true;
}

/**
 * GET /daily-return/home — salt-okur aggregate; hiçbir şey yaratmaz.
 * Flag kapalıyken { available:false, serverNow } döner (sıfır bilgi sızıntısı).
 */
export async function getDailyHome(userId: string, now: Date = new Date()): Promise<DailyHomeDto> {
  const serverNow = now.toISOString();
  if (!(await isDailyEnabled(userId))) {
    return { available: false, serverNow };
  }

  const todayKey = toUtcMidnight(now);

  const [prev, longestAgg, slots] = await Promise.all([
    prisma.dailyReturnClaim.findFirst({
      where: { userId },
      orderBy: { dayKeyUtc: 'desc' },
    }),
    prisma.dailyReturnClaim.aggregate({ where: { userId }, _max: { streak: true } }),
    prisma.dailyReturnSlot.findMany({ orderBy: { day: 'asc' } }),
  ]);

  const todayClaimed = prev?.dayKeyUtc.getTime() === todayKey.getTime();
  const yesterdayKey = new Date(todayKey.getTime() - DAY_MS);
  const nextCycleDay = prev ? (prev.cycleDay % CYCLE_LENGTH) + 1 : 1;

  // Seri: bugün claim'liyse aynen; dün claim'liyse hâlâ canlı; daha eskiyse 0.
  let currentStreak = 0;
  if (prev) {
    if (todayClaimed || prev.dayKeyUtc.getTime() === yesterdayKey.getTime()) {
      currentStreak = prev.streak;
    }
  }

  // Sarım kuralı: taze tura girildiyse (sıradaki gün 1 ve bugün henüz
  // claim edilmediyse) hiçbir slot 'claimed' gösterilmez.
  const freshCycle = nextCycleDay === 1 && !todayClaimed;
  const lastCycleDay = prev?.cycleDay ?? 0;
  const track: DailyTrackSlotDto[] = slots.map(s => {
    let state: DailyTrackSlotDto['state'];
    if (!freshCycle && s.day <= lastCycleDay) state = 'claimed';
    else if (s.day === nextCycleDay && !todayClaimed) state = 'next';
    else state = 'upcoming';
    return {
      day: s.day,
      gold: s.gold,
      items: slotItems(s.itemsJson),
      milestone: s.milestone,
      state,
    };
  });

  return {
    available: true,
    serverNow,
    today: {
      dateKey: dateKeyOf(todayKey),
      cycleDay: todayClaimed ? prev!.cycleDay : nextCycleDay,
      claimable: !todayClaimed,
      claimed: todayClaimed,
      nextClaimAt: todayClaimed ? new Date(todayKey.getTime() + DAY_MS).toISOString() : null,
      rewardEligible: await classicOdulUygunMu(userId),
    },
    streak: { current: currentStreak, longest: longestAgg._max.streak ?? 0 },
    track,
  };
}

/**
 * POST /daily-return/claim — body'siz; hiçbir istemci girdisi kabul edilmez.
 * Tek transaction: claim insert (İLK yazı, unique kilit) → fasad grant →
 * mutationId köprüsü. Aynı gün ikinci çağrı 200 alreadyClaimed:true döner.
 */
export async function claimDaily(
  userId: string,
  now: Date = new Date(),
): Promise<DailyClaimResultDto> {
  if (!(await isDailyEnabled(userId))) {
    throw new HttpError(403, 'Daily return is not available', undefined, 'NOT_AVAILABLE');
  }
  // MİSAFİR S2 — ÇEKEN ödül kapısı; KARAR 53: Apple/Google bağlaması (`hesap.ts`).
  await classicOdulKapisi(userId);

  const todayKey = toUtcMidnight(now);
  const yesterdayKey = new Date(todayKey.getTime() - DAY_MS);
  const dayKey = dateKeyOf(todayKey);

  try {
    return await prisma.$transaction(async tx => {
      // Kullanıcı-başına seri kilit (denetim bulgusu #8): [userId, dayKeyUtc]
      // unique'i FARKLI dayKey'lere düşen iki isteği serileştiremez —
      // 23:59:59.99 + 00:00:00.01 çifti aynı cycleDay slotunu iki kez grant
      // edebilirdi. Advisory xact lock tx sonunda otomatik bırakılır.
      // ::text cast'i şart — fonksiyon void döner, Prisma deserialize edemez.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))::text`;

      const prev = await tx.dailyReturnClaim.findFirst({
        where: { userId },
        orderBy: { dayKeyUtc: 'desc' },
      });

      const streak =
        prev && prev.dayKeyUtc.getTime() === yesterdayKey.getTime() ? prev.streak + 1 : 1;
      const cycleDay = prev ? (prev.cycleDay % CYCLE_LENGTH) + 1 : 1;

      const slot = await tx.dailyReturnSlot.findUnique({ where: { day: cycleDay } });
      if (!slot) {
        // Üretim durur — sessizce ödülsüz claim yaratılmaz (erteleme yok).
        throw new HttpError(500, 'Daily reward table not seeded');
      }
      const items = slotItems(slot.itemsJson);

      // İLK YAZI — çifte-claim yarışının serileştiği nokta.
      const claimRow = await tx.dailyReturnClaim.create({
        data: {
          userId,
          dayKeyUtc: todayKey,
          cycleDay,
          streak,
          gold: slot.gold,
          itemsJson: slot.itemsJson ?? undefined,
        },
      });

      // deltaP1x HİÇ geçilmez — Daily Return P1X'e şema seviyesinde kapalı.
      const { mutationId, replayed } = await applyMutationTx(tx, {
        userId,
        kind: 'DAILY_RETURN_REWARD',
        source: 'SYSTEM',
        deltaGold: slot.gold,
        items,
        idempotencyKey: `daily-return:${userId}:${dayKey}`,
        refId: claimRow.id,
        description: `Daily Return day ${cycleDay} (streak ${streak})`,
      });

      // Replay anomalisi (denetim bulgusu #9): idempotencyKey önceden
      // varsa fasad HİÇBİR şey grant etmeden eski mutationId'yi döndürür —
      // claim satırı yine yazılır (aynı gün, kullanıcıya görünür durum
      // tutarlı) ama fiilen yeni grant İNMEMİŞTİR. Normal akışta imkânsız;
      // olursa audit görünürlüğü için yüksek sesle logla.
      if (replayed) {
        logger.warn('daily-return.grant.replayed_anomaly', {
          userId,
          dayKey,
          cycleDay,
          mutationId,
        });
      }

      await tx.dailyReturnClaim.update({
        where: { id: claimRow.id },
        data: { mutationId },
      });

      const longestAgg = await tx.dailyReturnClaim.aggregate({
        where: { userId },
        _max: { streak: true },
      });

      // 🔴 `USER_LOGIN` OLAYININ TEK DÜRÜST YAYIN NOKTASI (2026-08-25).
      //
      // `EVENT_TO_TASK_TYPE` bu olayı tanımlıyordu ama HİÇBİR YERDEN
      // yayınlanmıyordu ⇒ kampanyanın 1. günü (`LOGIN_ONCE`) yapısal olarak
      // tamamlanamıyordu (prod: 17 katılımcı / 0 tamamlanmış gün).
      //
      // ⚠ NEDEN BURASI, NEDEN AUTH MIDDLEWARE DEĞİL: "giriş" bir HTTP isteği
      // değildir — oyuncu gün boyu yüzlerce istek atar ve her birinde kuyruğa
      // mesaj basmak, ödül sistemini kendi gürültüsünde boğardı. Günlük dönüş
      // claim'i **günde tam bir kez** ve yalnız GERÇEK dönüşte koşar; olayın
      // anlamıyla birebir örtüşen tek nokta budur.
      //
      // ⚠ `alreadyClaimed` dalına KONMADI: orada zaten claim edilmiş bir günü
      // ikinci kez "giriş" saymak, sayacı şişirirdi.
      sendRewardEvent({ type: 'USER_LOGIN', userId }).catch(error => {
        logger.error('dailyReturn.reward.event.error', { error });
      });

      return {
        claimed: true,
        alreadyClaimed: false,
        day: cycleDay,
        milestone: slot.milestone,
        reward: { gold: slot.gold, items },
        streak: { current: streak, longest: longestAgg._max.streak ?? streak },
        nextCycleDay: (cycleDay % CYCLE_LENGTH) + 1,
        nextClaimAt: new Date(todayKey.getTime() + DAY_MS).toISOString(),
        serverNow: now.toISOString(),
      };
    });
  } catch (error) {
    // YALNIZ bilinen iki idempotency hedefi alreadyClaimed'e çevrilir;
    // başka her unique ihlali aynen fırlar (maskeleme yok).
    if (!isUniqueViolationOn(error, ['userId,dayKeyUtc', 'idempotencyKey'])) throw error;

    const existing = await prisma.dailyReturnClaim.findUnique({
      where: { userId_dayKeyUtc: { userId, dayKeyUtc: todayKey } },
    });
    if (!existing) throw error; // beklenmedik — gerçek hatayı gizleme

    const longestAgg = await prisma.dailyReturnClaim.aggregate({
      where: { userId },
      _max: { streak: true },
    });

    return {
      claimed: false,
      alreadyClaimed: true,
      day: existing.cycleDay,
      milestone: (await prisma.dailyReturnSlot.findUnique({ where: { day: existing.cycleDay } }))
        ?.milestone ?? false,
      reward: { gold: existing.gold, items: slotItems(existing.itemsJson) },
      streak: { current: existing.streak, longest: longestAgg._max.streak ?? existing.streak },
      nextCycleDay: (existing.cycleDay % CYCLE_LENGTH) + 1,
      nextClaimAt: new Date(todayKey.getTime() + DAY_MS).toISOString(),
      serverNow: now.toISOString(),
    };
  }
}
