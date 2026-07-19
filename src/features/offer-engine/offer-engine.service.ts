/**
 * Offer Engine v1 — Dalga 9 (FAZ-1): sunucu-taraflı kişiselleştirilmiş
 * teklif rayı. iOS tek uçtan çeker; hangi teklif kime/hangi pencerede
 * TAMAMEN server kararıdır.
 *
 * Guardrail'ler (master plan):
 *  - OFFERS_ENABLED kapalıyken HERKESE boş ray (dark-launch; template'ler
 *    ayrıca active:false doğar — çifte karanlık).
 *  - GUARDRAIL #6: spendVelocityFlag yüksek kullanıcıda ray TAMAMEN boş
 *    (teklif asla güçlendirilmez).
 *  - Pencere DÜRÜST: endsAt kullanıcının İLK görüşünde bir kez yazılır ve
 *    ASLA uzatılmaz/sıfırlanmaz (sahte kıtlık yasak — pencere gerçek).
 *  - P1X teklifi temsil EDİLEMEZ (kind: PACK | GOLD | SUB).
 *  - PACK teklifi, o pack satın alınmışsa kalıcı gizlenir (packKey →
 *    PackDefinition → Purchase eşleşmesi; founder deseninin aynısı).
 */

import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { evaluateFlagsForUser } from '../configuration/feature-flag.service';

export interface RailOffer {
  code: string;
  kind: string;
  title: string;
  line: string | null;
  priority: number;
  endsAt: string | null;
  payload: Record<string, unknown>;
}

export interface OfferRailResult {
  serverNow: string;
  offers: RailOffer[];
}

interface SegmentRules {
  requiresNoPurchase?: boolean;
}

const EVENT_TYPES = new Set(['view', 'tap', 'purchase', 'dismiss']);

export async function getOfferRail(
  userId: string,
  now: Date = new Date(),
): Promise<OfferRailResult> {
  const serverNow = now.toISOString();
  const empty: OfferRailResult = { serverNow, offers: [] };

  const flags = await evaluateFlagsForUser(userId);
  if (!flags.OFFERS_ENABLED?.enabled) return empty;

  // GUARDRAIL #6 — savunmasız kullanıcıda ray tamamen boş.
  const segment = await prisma.userSegment.findUnique({
    where: { userId },
    select: { spendVelocityFlag: true },
  });
  if (segment?.spendVelocityFlag) return empty;

  const templates = await prisma.offerTemplate.findMany({
    where: { active: true },
    orderBy: { priority: 'asc' },
  });
  if (templates.length === 0) return empty;

  const states = await prisma.userOfferState.findMany({
    where: { userId, templateId: { in: templates.map(t => t.id) } },
  });
  const stateByTemplate = new Map(states.map(s => [s.templateId, s]));

  // Segment kuralı için tek sorgu: kullanıcının herhangi bir COMPLETED
  // satın alması var mı (requiresNoPurchase şablonları için).
  const anyPurchase = await prisma.purchase.findFirst({
    where: { userId, status: 'COMPLETED' },
    select: { id: true },
  });

  const offers: RailOffer[] = [];

  for (const t of templates) {
    const rules = (t.segmentJson ?? {}) as SegmentRules;
    if (rules.requiresNoPurchase && anyPurchase) continue;

    const payload = (t.payloadJson ?? {}) as Record<string, unknown>;

    // PACK teklifi: o pack satın alınmışsa kalıcı gizle.
    if (t.kind === 'PACK' && typeof payload.packKey === 'string') {
      const pack = await prisma.packDefinition.findUnique({
        where: { key: payload.packKey },
        select: { id: true, active: true },
      });
      if (!pack || !pack.active) continue;
      const purchased = await prisma.purchase.findFirst({
        where: { userId, status: 'COMPLETED', type: 'PACK', packId: pack.id },
        select: { id: true },
      });
      if (purchased) continue;
    }

    let state = stateByTemplate.get(t.id);
    if (!state) {
      // İlk görüş — kişisel pencere BİR KEZ yazılır.
      const endsAt =
        t.windowHours != null
          ? new Date(now.getTime() + t.windowHours * 60 * 60 * 1000)
          : null;
      state = await prisma.userOfferState.create({
        data: { userId, templateId: t.id, endsAt },
      });
    } else {
      if (state.purchasedAt) continue;
      if (state.endsAt && now >= state.endsAt) continue; // pencere DÜRÜSTÇE kapandı
      await prisma.userOfferState.update({
        where: { id: state.id },
        data: { lastShownAt: now, impressions: { increment: 1 } },
      });
    }

    if (state.endsAt && now >= state.endsAt) continue;

    offers.push({
      code: t.code,
      kind: t.kind,
      title: t.title,
      line: t.line,
      priority: t.priority,
      endsAt: state.endsAt?.toISOString() ?? null,
      payload,
    });
  }

  return { serverNow, offers };
}

/** Huni telemetrisi + purchase'ta kalıcı gizleme. Idempotent-dostu. */
export async function recordOfferEvent(
  userId: string,
  templateCode: string,
  type: string,
): Promise<void> {
  if (!EVENT_TYPES.has(type)) return; // bilinmeyen tip sessizce yok sayılır

  await prisma.offerEvent.create({
    data: { userId, templateCode, type },
  });

  if (type === 'purchase') {
    const template = await prisma.offerTemplate.findUnique({
      where: { code: templateCode },
      select: { id: true },
    });
    if (template) {
      await prisma.userOfferState.updateMany({
        where: { userId, templateId: template.id, purchasedAt: null },
        data: { purchasedAt: new Date() },
      });
    }
  }

  logger.info('offerEngine.event', { userId, templateCode, type });
}
