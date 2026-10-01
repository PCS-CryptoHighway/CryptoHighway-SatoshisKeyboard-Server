/**
 * FAZ-5 — VIP / Abonelik Derinliği servisi (ARPPU — PAY-TO-WIN DEĞİL).
 *
 * Guardrail'ler (master plan §131-141):
 *  - Lifetime VIP Rank (lifetimePoints/tier ASLA DÜŞMEZ) vs Active Perks
 *    (stipend/kozmetik — yalnız aktif abonelikte "konfor").
 *  - Her perk COSMETIC | CONVENIENCE | STIPEND — POWER YASAK (VIP_PERK_KINDS
 *    + şemada power alanı yok → yapısal imkânsız; otomatik test doğrular).
 *  - LEADERBOARD PUANI VIP'ten ETKİLENMEZ: getVipCosmetics yalnız
 *    {tier, frameMotif, color} döner (skor/puan alanı YOK).
 *  - VipPoints bakiye değil: prestij akümülatörü, sink yok, harcanamaz.
 *    Birikim idempotent (VipPointsLedger @@unique[source,refId]).
 *  - Stipend aylık, çift-grant korumalı (VipPerkGrantLog @@unique).
 *  - Ödül/stipend economy fasadından (applyMutation) — P1X-satılmaz invariant.
 *  - Karanlık: VIP_ENABLED kapalı → getVipStatus available:false.
 */

import { Prisma } from '@prisma/client';
import prisma from '../../core/config/db';
import { kullanicininAktifAboneligiWhere } from '../subscription/subscription.predicate';
import logger from '../../core/config/logger';
import { evaluateFlagsForUser } from '../configuration/feature-flag.service';
import { applyMutation } from '../memoryCore/economy.service';

/** İzinli perk sınıfları — POWER BİLİNÇLİ OLARAK YOK (pay-to-win yasağı). */
export const VIP_PERK_KINDS = ['COSMETIC', 'CONVENIENCE', 'STIPEND'] as const;
export type VipPerkKind = (typeof VIP_PERK_KINDS)[number];

async function vipEnabled(userId: string): Promise<boolean> {
  const flags = await evaluateFlagsForUser(userId);
  return flags.VIP_ENABLED?.enabled === true;
}

/**
 * Aktif LFA KADEME aboneliği var mı (Active Perk gating).
 *
 * `tierLevel: { gte: 1 }` KASITLI (2026-08-10 katalog denetimi): kapı
 * "herhangi bir aktif abonelik" değil, "LFA kademe aboneliği" olmalı. Aksi
 * hâlde ileride açılacak kademe-DIŞI bir abonelik (kozmetik/destekçi) VIP
 * aktif perklerini — aylık Gold stipend dahil — bedavaya açardı. Bugün tüm
 * planlar 1-4 olduğu için davranış değişmez; kapı gelecek için kapanır.
 */
async function hasActiveSubscription(userId: string, now: Date): Promise<boolean> {
  const sub = await prisma.userSubscription.findFirst({
    where: {
      // TEK YÜKLEM (2026-08-17) — dört kopya tek kaynağa bağlandı.
      ...kullanicininAktifAboneligiWhere(userId, now),
      subscriptionPlan: { tierLevel: { gte: 1 } },
    },
    select: { id: true },
  });
  return sub != null;
}

type TxLike = Prisma.TransactionClient | typeof prisma;

/** points'e karşılık gelen en yüksek tier (lifetime — yalnız yükselir). */
async function computeTierValue(tx: TxLike, points: number): Promise<number> {
  const cfg = await tx.vipTierConfig.findFirst({
    where: { active: true, minPoints: { lte: points } },
    orderBy: { tier: 'desc' },
    select: { tier: true },
  });
  return cfg?.tier ?? 0;
}

// ── ACCRUAL (fire-and-forget, idempotent) ────────────────────────────────────

/**
 * VipPoints birikimi. Purchase yolundan TX DIŞI fire-and-forget çağrılır
 * (purchase atomikliğine sıfır risk). Idempotent: VipPointsLedger
 * @@unique[source,refId] + pre-check. lifetimePoints ASLA düşmez; tier yalnız
 * yükselir.
 */
export async function accrueVipPoints(
  userId: string,
  points: number,
  source: string,
  refId: string,
): Promise<void> {
  try {
    if (points <= 0) return;
    await prisma.$transaction(async tx => {
      const existing = await tx.vipPointsLedger.findUnique({
        where: { source_refId: { source, refId } },
        select: { id: true },
      });
      if (existing) return;

      await tx.vipPointsLedger.create({ data: { userId, points, source, refId } });
      const status = await tx.userVipStatus.upsert({
        where: { userId },
        create: { userId, lifetimePoints: points },
        update: { lifetimePoints: { increment: points } },
        select: { lifetimePoints: true, tier: true },
      });
      const newTier = await computeTierValue(tx, status.lifetimePoints);
      if (newTier > status.tier) {
        await tx.userVipStatus.update({ where: { userId }, data: { tier: newTier } });
      }
    });
  } catch (err) {
    logger.warn('vip.accrue_failed', { userId, source, refId, err: String(err) });
  }
}

// ── STATUS ───────────────────────────────────────────────────────────────────

export interface VipStatus {
  available: boolean;
  tier?: number;
  tierName?: string;
  lifetimePoints?: number;
  frameMotif?: string | null;
  color?: string | null;
  monthlyStipendGold?: number;
  /** Aktif abonelik var mı — Active Perk'ler (stipend/kozmetik) yalnız o zaman. */
  activePerksEnabled?: boolean;
  nextTier?: { tier: number; name: string; pointsNeeded: number } | null;
  /** Mevcut tier bandında ilerleme (ladder bar) — season xpIntoTier deseni. */
  pointsIntoTier?: number;
  pointsForNextTier?: number;
  /**
   * İÇ-A10 (2026-09-04) — kademe merdiveni (vitrin). Eşik/ad/motif iOS'a
   * ELLE yazılmaz; tek kaynak bu liste. Yalnız active:true kademeler
   * (karanlık kademe "yakında" diye sızmaz), tier ARTAN. Bayrak kapalıyken
   * alan yok. Kozmetik + stipend; id/active/createdAt taşınmaz.
   */
  tiers?: VipTierRow[];
}

/** Merdivenin bir basamağı — VipTierConfig'in vitrine açık alt kümesi. */
export interface VipTierRow {
  tier: number;
  name: string;
  minPoints: number;
  frameMotif: string | null;
  color: string | null;
  monthlyStipendGold: number;
}

export async function getVipStatus(userId: string, now: Date = new Date()): Promise<VipStatus> {
  if (!(await vipEnabled(userId))) return { available: false };

  // yoksa doğar, yarışsız (ON CONFLICT DO NOTHING): boş update'li upsert SELECT + INSERT koşar, eşzamanlı ilk yazımda P2002 atardı.
  await prisma.userVipStatus.createMany({ data: { userId }, skipDuplicates: true });
  const status = await prisma.userVipStatus.findUniqueOrThrow({
    where: { userId },
    select: { lifetimePoints: true, tier: true },
  });

  const [current, next, activePerks, tiers] = await Promise.all([
    prisma.vipTierConfig.findUnique({ where: { tier: status.tier } }),
    prisma.vipTierConfig.findFirst({
      where: { active: true, tier: { gt: status.tier } },
      orderBy: { tier: 'asc' },
    }),
    hasActiveSubscription(userId, now),
    // İÇ-A10 (2026-09-04) — merdiven: yalnız açık kademe, alttan üste.
    prisma.vipTierConfig.findMany({
      where: { active: true }, // merdiven: kapalı kademe sızmaz
      orderBy: { tier: 'asc' }, // merdiven: alttan üste
      select: { tier: true, name: true, minPoints: true, frameMotif: true, color: true, monthlyStipendGold: true },
    }),
  ]);

  return {
    available: true,
    tier: status.tier,
    tierName: current?.name ?? 'Standard',
    lifetimePoints: status.lifetimePoints,
    frameMotif: current?.frameMotif ?? null,
    color: current?.color ?? null,
    monthlyStipendGold: current?.monthlyStipendGold ?? 0,
    activePerksEnabled: activePerks,
    nextTier: next
      ? { tier: next.tier, name: next.name, pointsNeeded: Math.max(0, next.minPoints - status.lifetimePoints) }
      : null,
    pointsIntoTier: Math.max(0, status.lifetimePoints - (current?.minPoints ?? 0)),
    pointsForNextTier: next ? Math.max(0, next.minPoints - (current?.minPoints ?? 0)) : 0,
    tiers, // İÇ-A10 merdiven
  };
}

// ── COSMETICS (leaderboard satır kozmetiği — PUAN ETKİLEMEZ) ─────────────────

export interface VipCosmetic {
  tier: number;
  frameMotif: string | null;
  color: string | null;
}

/**
 * Bir kullanıcı kümesi için VIP kozmetiği (frame/renk). YALNIZ kozmetik —
 * skor/puan alanı yok (leaderboard sıralaması VIP'ten ETKİLENMEZ invariant'ı).
 * Karanlık: flag kapalıysa boş harita.
 */
export async function getVipCosmetics(
  requesterId: string,
  userIds: string[],
): Promise<Record<string, VipCosmetic>> {
  if (!(await vipEnabled(requesterId))) return {};
  if (userIds.length === 0) return {};

  const statuses = await prisma.userVipStatus.findMany({
    where: { userId: { in: userIds }, tier: { gt: 0 } },
    select: { userId: true, tier: true },
  });
  if (statuses.length === 0) return {};

  const tiers = await prisma.vipTierConfig.findMany({
    where: { tier: { in: statuses.map(s => s.tier) } },
    select: { tier: true, frameMotif: true, color: true },
  });
  const tierMap = new Map(tiers.map(t => [t.tier, t]));

  const out: Record<string, VipCosmetic> = {};
  for (const s of statuses) {
    const cfg = tierMap.get(s.tier);
    out[s.userId] = { tier: s.tier, frameMotif: cfg?.frameMotif ?? null, color: cfg?.color ?? null };
  }
  return out;
}

// ── MONTHLY STIPEND (cron — Active Perk) ─────────────────────────────────────

/**
 * VIP aylık Gold stipend'inin SONUCU — çıplak bir sayı DEĞİL (20.13, 2026-09-07).
 *
 * ═══ NİYE ŞEKİL DEĞİŞTİ ══════════════════════════════════════════════════
 * Eskiden yalnız `granted` (BAŞARI sayısı) dönüyordu ve düşüşler
 * `logger.warn` ile yutuluyordu. İki sonucu vardı:
 *   · 50 hak sahibinin 50'sinin grant'ı düşse fonksiyon **0** döner —
 *     "hiç VIP yok" ile "hepsi düştü" AYNI görünür;
 *   · zamanlayıcı `if (granted > 0)` ile logluyordu ⇒ o gece **hiçbir satır
 *     basılmaz**, gece sessiz ve başarılı görünürdü.
 * Yani abonelik parası alınmış oyuncuya Gold gitmiyor ve bunu SÖYLEYEN
 * hiçbir şey yok — bu deponun "sessiz kayıp" tanımının ta kendisi
 * ([[feedback_nonfatal_sayilmali]]: her düşüş dalı AYRI sayılır).
 *
 * Şekil KARDEŞ işten kopyalandı, uydurulmadı: `scanExpiredGracePeriods`
 * `{ scanned, suspended, recovered }` döndürüyor — payda görünür olsun diye.
 */
export interface StipendSonucu {
  /** Kaç VIP hak sahibi TARANDI — PAYDA. 0 ise "kimse yok" demektir. */
  eligible: number;
  /** Bu koşuda Gold VERİLEN kişi sayısı. */
  granted: number;
  /** Bu ay ZATEN almış (idempotency) — hata DEĞİL, normal hâl. */
  alreadyGranted: number;
  /** Aktif aboneliği olmadığı için atlanan — hata DEĞİL, kural. */
  noSubscription: number;
  /** 🔴 GRANT DENENDİ VE DÜŞTÜ. >0 ise para hakkı teslim edilmemiştir. */
  failed: number;
}

export async function grantMonthlyStipend(now: Date = new Date()): Promise<StipendSonucu> {
  const periodKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;

  const stipendTiers = await prisma.vipTierConfig.findMany({
    where: { active: true, monthlyStipendGold: { gt: 0 } },
    select: { tier: true, monthlyStipendGold: true },
  });
  if (stipendTiers.length === 0) {
    return { eligible: 0, granted: 0, alreadyGranted: 0, noSubscription: 0, failed: 0 };
  }
  const stipendMap = new Map(stipendTiers.map(t => [t.tier, t.monthlyStipendGold]));
  const eligibleTiers = stipendTiers.map(t => t.tier);

  const holders = await prisma.userVipStatus.findMany({
    where: { tier: { in: eligibleTiers } },
    select: { userId: true, tier: true },
  });

  let granted = 0;
  let alreadyGranted = 0;
  let noSubscription = 0;
  let failed = 0;
  for (const h of holders) {
    const gold = stipendMap.get(h.tier) ?? 0;
    if (gold <= 0) continue;
    // Aktif abonelik yoksa stipend YOK (Active Perk). Bu bir HATA DEĞİL,
    // kuraldır — ama sayılır ki "0 grant" yorumlanabilsin.
    if (!(await hasActiveSubscription(h.userId, now))) {
      noSubscription += 1;
      continue;
    }

    // Çift-grant koruması: aylık periodKey unique.
    const existing = await prisma.vipPerkGrantLog.findUnique({
      where: { userId_perkType_periodKey: { userId: h.userId, perkType: 'STIPEND', periodKey } },
      select: { id: true },
    });
    if (existing) {
      alreadyGranted += 1;
      continue;
    }

    try {
      const res = await applyMutation({
        userId: h.userId,
        kind: 'VIP_STIPEND',
        source: 'SUBSCRIPTION',
        deltaGold: gold,
        idempotencyKey: `vip:stipend:${h.userId}:${periodKey}`,
        refId: periodKey,
        description: `VIP stipend ${periodKey} (tier ${h.tier})`,
      });
      await prisma.vipPerkGrantLog.create({
        data: { userId: h.userId, perkType: 'STIPEND', periodKey, gold, mutationId: res.mutationId },
      });
      granted++;
    } catch (err) {
      // 🔴 SAYILIR — yutulmaz. `warn` bir dönerli dosyada kaybolur; sayaç
      // çağıranın (zamanlayıcı) kararına girer.
      failed += 1;
      logger.warn('vip.stipend_failed', { userId: h.userId, periodKey, err: String(err) });
    }
  }
  const sonuc: StipendSonucu = {
    eligible: holders.length,
    granted,
    alreadyGranted,
    noSubscription,
    failed,
  };
  logger.info('vip.stipend.done', { periodKey, ...sonuc });
  return sonuc;
}
