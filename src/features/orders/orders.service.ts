/**
 * COMMUNITY — Doctrine Orders (aidiyet mekaniği).
 *
 * Kuşanılan doktrin = ait olunan Order (BUSHIDO/TEMPEST/TETSU). Order
 * SERVER-AUTHORITATIVE: sahip olunan kimlik item'larından türer (client-trusted
 * DEĞİL — leaderboard identity-badge deseniyle aynı). Her gerçek oyun eylemi
 * haftalık Order katkısına akar; haftalık Convergence 3 Order'ı PER-CAPITA
 * normalize ile yarıştırır (azınlık doktrin cezalanmaz). Katkı yalnız GAMEPLAY
 * (para değil → pay-to-win yok). Karanlık: ORDERS_ENABLED flag.
 *
 * Guardrail: chat/UGC yok (bu servis sosyal metin üretmez); LFA-freeze'e temas
 * yok (yalnız metric event'leri okur); ödül/settlement Faz 3 (ayrı).
 */

import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { evaluateFlagsForUser } from '../configuration/feature-flag.service';

export type OrderKey = 'BUSHIDO' | 'TEMPEST' | 'TETSU';
const ORDER_KEYS: OrderKey[] = ['BUSHIDO', 'TEMPEST', 'TETSU']; // kanonik tiebreak sırası

/** Metric → Order katkı puanı (küçük ağırlık; cap YOK — kolektif emek, ödül Faz 3 capped). */
const ORDER_POINTS: Record<string, number> = {
  OMEGATSU_COMPLETE: 1,
  LFA_DROP: 2,
  TRADE_COMPLETE: 2,
  FIGHTARENA_BOUT: 2,
};

async function ordersEnabled(userId: string): Promise<boolean> {
  const flags = await evaluateFlagsForUser(userId);
  return flags.ORDERS_ENABLED?.enabled === true;
}

/** Haftanın Pazartesi-UTC tarihi (ISO date) — deterministik weekKey. */
export function utcWeekKey(now: Date): string {
  const day = now.getUTCDay(); // 0=Paz..6=Cts
  const diff = day === 0 ? 6 : day - 1; // Pazartesi'ye uzaklık
  const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - diff));
  return monday.toISOString().slice(0, 10);
}

// ── Order türetme (server-authoritative, hafif cache) ────────────────────────

const orderCache = new Map<string, { order: OrderKey | null; at: number }>();
const ORDER_CACHE_MS = 5 * 60 * 1000; // 5 dk — Order nadiren değişir (item kazanımı)

/** Test yardımcısı — cache temizle. */
export function __resetOrderCache(): void {
  orderCache.clear();
}

async function resolveUserOrder(userId: string): Promise<OrderKey | null> {
  const cached = orderCache.get(userId);
  if (cached && Date.now() - cached.at < ORDER_CACHE_MS) return cached.order;

  const items = await prisma.userItem.findMany({
    where: {
      userId,
      quantity: { gt: 0 },
      item: {
        OR: [
          { itemCode: { startsWith: 'BUSHIDO_' } },
          { itemCode: { startsWith: 'TEMPEST_' } },
          { itemCode: { startsWith: 'TETSU_' } },
        ],
      },
    },
    select: { item: { select: { itemCode: true } } },
  });

  const counts: Record<OrderKey, number> = { BUSHIDO: 0, TEMPEST: 0, TETSU: 0 };
  for (const it of items) {
    const c = it.item.itemCode;
    if (c.startsWith('BUSHIDO_')) counts.BUSHIDO++;
    else if (c.startsWith('TEMPEST_')) counts.TEMPEST++;
    else if (c.startsWith('TETSU_')) counts.TETSU++;
  }
  // En çok sahip olunan hat; eşitlikte kanonik sıra (BUSHIDO>TEMPEST>TETSU).
  const dominant = ORDER_KEYS.reduce<OrderKey>(
    (best, k) => (counts[k] > counts[best] ? k : best),
    'BUSHIDO',
  );
  const order = counts[dominant] > 0 ? dominant : null;

  orderCache.set(userId, { order, at: Date.now() });
  return order;
}

// ── Katkı (fire-and-forget) ──────────────────────────────────────────────────

export async function tickOrderContribution(
  userId: string,
  metric: string,
  now: Date = new Date(),
): Promise<void> {
  try {
    if (!(await ordersEnabled(userId))) return;
    const points = ORDER_POINTS[metric];
    if (!points) return;
    const order = await resolveUserOrder(userId);
    if (!order) return; // henüz bir hat kuşanmamış → Order yok (aidiyet KAZANILIR)

    const weekKey = utcWeekKey(now);
    await prisma.orderContribution.upsert({
      where: { order_weekKey_userId: { order, weekKey, userId } },
      update: { points: { increment: points } },
      create: { order, weekKey, userId, points },
    });
  } catch (err) {
    logger.warn('orders.tick_failed', { userId, metric, err: String(err) });
  }
}

// ── Standings (haftalık Convergence) ─────────────────────────────────────────

export interface OrderStanding {
  order: OrderKey;
  points: number;
  members: number;
  perCapita: number;
}

export interface OrderStandings {
  available: boolean;
  weekKey?: string;
  orders?: OrderStanding[];
  me?: { order: OrderKey; points: number; rank: number | null } | null;
}

export async function getOrderStandings(userId: string, now: Date = new Date()): Promise<OrderStandings> {
  if (!(await ordersEnabled(userId))) return { available: false };
  const weekKey = utcWeekKey(now);

  const grouped = await prisma.orderContribution.groupBy({
    by: ['order'],
    where: { weekKey },
    _sum: { points: true },
    _count: { userId: true },
  });

  const orders: OrderStanding[] = ORDER_KEYS.map(o => {
    const g = grouped.find(x => x.order === o);
    const points = g?._sum.points ?? 0;
    const members = g?._count.userId ?? 0;
    return { order: o, points, members, perCapita: members > 0 ? Math.round(points / members) : 0 };
  }).sort((a, b) => b.perCapita - a.perCapita || b.points - a.points); // Convergence lideri: per-capita

  const myOrder = await resolveUserOrder(userId);
  let me: OrderStandings['me'] = null;
  if (myOrder) {
    const mine = await prisma.orderContribution.findUnique({
      where: { order_weekKey_userId: { order: myOrder, weekKey, userId } },
      select: { points: true },
    });
    const myPoints = mine?.points ?? 0;
    const higher = await prisma.orderContribution.count({
      where: { order: myOrder, weekKey, points: { gt: myPoints } },
    });
    me = { order: myOrder, points: myPoints, rank: myPoints > 0 ? higher + 1 : null };
  }

  return { available: true, weekKey, orders, me };
}
