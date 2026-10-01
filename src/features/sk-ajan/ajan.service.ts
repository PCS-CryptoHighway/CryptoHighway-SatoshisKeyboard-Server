/**
 * SK·AI servisi — izleme listesi, koşullar, ajan akışı, zil, "three moments only"
 * (S6 · sk-ajan, 2026-10-01)
 * ══════════════════════════════════════════════════════════════════════════
 *
 *  · SINIR oyuncu başına, kuşanılmış klavyenin kademesinden (`AGENT_SCOPE`,
 *    prototip `agent.ts:15-23`): Standard 1 izleme / 0 koşul … PAL 4 / 12.
 *    Kuşanılmış klavye yoksa, EMBER'e dönmüşse ya da trial'ı bittiyse
 *    Standard. Yarış: ekleme oyuncu başına `pg_advisory_xact_lock` altında
 *    sayar — iki paralel istek sınırı aşamaz.
 *  · Koşul İŞLEM AÇMAZ. Tetiklenince worker yalnız mesaj yazar (`then` =
 *    istemcinin formu dolduracağı yön). Silme yerine İPTAL (`CANCELLED`):
 *    satır kalır, iz kaybolmaz.
 *  · Akış (`/feed`): ajanın kendiliğinden söylediği her şey. Zil (`/notices`):
 *    yalnız üç an. İkisi de yeniden eskiye, imleçli.
 *  · "On · three moments only" kapalı doğar (satır yok = kapalı).
 *
 * Bağlanmamış hesap (User satırı yok) → 409 ACCOUNT_REQUIRED (kesim kalıbı).
 */
import { Prisma, type SkAjanMesajTuru } from '@prisma/client'

import prisma from '../../core/config/db'
import { HttpError } from '../../core/types/error'
import { ENUM_TIER } from '../sk-klavye/klavye.service'
import type { Tier } from '../sk-klavye/keyboard.rules'
import { skAcikMi, skModulAcikMi } from '../sk/sk.service'
import {
  AJAN_PAZARLARI,
  NOTICE_TURU,
  bildirimMetni,
  mesajMetni,
  pazarMi,
  scopeOf,
  type AgentScope,
  type KosulYonu,
  type MesajTuru,
  type MesajVerisi,
  type Yon,
} from './ajan.rules'

export const SK_AJAN_BAYRAGI = 'SK_AJAN_ENABLED'

/** Şemsiye + modül bayrağı BU kullanıcı için açık mı (belirsizlikte kapalı). */
export async function ajanAcikMi(userId: string): Promise<boolean> {
  return (await skAcikMi()) && (await skModulAcikMi(userId, SK_AJAN_BAYRAGI))
}

const hesapYok = () => new HttpError(409, 'Account required', undefined, 'ACCOUNT_REQUIRED')
async function hesapVarMi(uid: string): Promise<void> {
  const u = await prisma.user.findUnique({ where: { id: uid }, select: { id: true } })
  if (!u) throw hesapYok()
}

// ── Kapsam ───────────────────────────────────────────────────────────────────
export type Kapsam = { tier: Tier; scope: AgentScope }

export async function kapsamOku(uid: string, now: Date = new Date(), tx: Prisma.TransactionClient = prisma): Promise<Kapsam> {
  const k = await tx.skKeyboard.findFirst({ where: { userId: uid, equipped: true }, select: { tier: true, status: true, trialEndsAt: true } })
  const gecerli = k && k.status === 'ACTIVE' && (k.trialEndsAt == null || k.trialEndsAt.getTime() > now.getTime())
  const tier: Tier = gecerli ? ENUM_TIER[k.tier] : 'standard'
  return { tier, scope: scopeOf(tier) }
}

const oyuncuKilidi = (tx: Prisma.TransactionClient, uid: string) => tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`sk-ajan:${uid}`}))::text`

// ── DTO ──────────────────────────────────────────────────────────────────────
type KosulSatiri = Prisma.SkAgentConditionGetPayload<object>
const opDen = (op: 'ABOVE' | 'BELOW'): KosulYonu => (op === 'ABOVE' ? 'above' : 'below')
const kosulDto = (c: KosulSatiri) => ({
  id: c.id,
  market: c.market,
  op: opDen(c.op),
  price: c.price.toNumber(),
  then: (c.thenSide as Yon | null) ?? null,
  status: c.status,
  createdAt: c.createdAt.toISOString(),
  firedAt: c.firedAt?.toISOString() ?? null,
  firedPrice: c.firedPrice?.toNumber() ?? null,
})
export type KosulDto = ReturnType<typeof kosulDto>

type MesajSatiri = Prisma.SkAgentMessageGetPayload<object>
const mesajDto = (m: MesajSatiri) => {
  const data = m.data as unknown as MesajVerisi
  return {
    id: m.id,
    kind: m.kind,
    notice: m.notice,
    noticeKind: NOTICE_TURU[m.kind as MesajTuru] ?? null,
    data,
    text: mesajMetni(m.kind as MesajTuru, data),
    createdAt: m.createdAt.toISOString(),
    readAt: m.readAt?.toISOString() ?? null,
    pushed: m.pushedAt != null,
  }
}
const duyuruDto = (m: MesajSatiri) => {
  const b = bildirimMetni(m.kind as MesajTuru, m.data as unknown as MesajVerisi)
  return {
    id: m.id,
    kind: NOTICE_TURU[m.kind as MesajTuru] ?? null,
    title: b?.title ?? null,
    body: b?.body ?? null,
    data: m.data as unknown as MesajVerisi,
    at: m.createdAt.toISOString(),
    read: m.readAt != null,
    pushed: m.pushedAt != null,
  }
}

// ── Durum ────────────────────────────────────────────────────────────────────
async function izlenenler(uid: string): Promise<string[]> {
  const r = await prisma.skAgentWatch.findMany({ where: { userId: uid }, select: { market: true } })
  const sira = (m: string) => AJAN_PAZARLARI.indexOf(m as (typeof AJAN_PAZARLARI)[number])
  return r.map((x) => x.market).sort((a, b) => sira(a) - sira(b))
}

async function bekleyenKosullar(uid: string) {
  return prisma.skAgentCondition.findMany({ where: { userId: uid, status: 'PENDING' }, orderBy: { createdAt: 'asc' } })
}

export async function durum(uid: string, now: Date = new Date()) {
  await hesapVarMi(uid)
  const [k, watches, conditions, tercih, okunmamisAkis, okunmamisZil] = await Promise.all([
    kapsamOku(uid, now),
    izlenenler(uid),
    bekleyenKosullar(uid),
    prisma.skAgentPreference.findUnique({ where: { userId: uid }, select: { notifyOptIn: true } }),
    prisma.skAgentMessage.count({ where: { userId: uid, readAt: null } }),
    prisma.skAgentMessage.count({ where: { userId: uid, notice: true, readAt: null } }),
  ])
  return {
    tier: k.tier,
    scope: k.scope,
    markets: AJAN_PAZARLARI,
    watches,
    conditions: conditions.map(kosulDto),
    notify: { optIn: tercih?.notifyOptIn === true },
    unread: { feed: okunmamisAkis, notices: okunmamisZil },
  }
}

// ── İzleme ───────────────────────────────────────────────────────────────────
const pazarlariDogrula = (markets: unknown[]): string[] => {
  const bad = markets.filter((m) => !pazarMi(m))
  if (bad.length) throw new HttpError(400, `Unknown market: ${bad.join(', ')}`, { markets: AJAN_PAZARLARI }, 'UNKNOWN_MARKET')
  return [...new Set(markets as string[])]
}

const kapasiteMetni = (scope: AgentScope) => (scope.watches >= AJAN_PAZARLARI.length ? 'every market' : `${scope.watches} ${scope.watches === 1 ? 'market' : 'markets'}`)

export async function izle(uid: string, markets: unknown[], now: Date = new Date()) {
  await hesapVarMi(uid)
  const istek = pazarlariDogrula(markets)
  if (istek.length === 0) throw new HttpError(400, 'markets must name at least one market', { markets: AJAN_PAZARLARI }, 'UNKNOWN_MARKET')
  return prisma.$transaction(async (tx) => {
    await oyuncuKilidi(tx, uid)
    const { tier, scope } = await kapsamOku(uid, now, tx)
    const mevcut = (await tx.skAgentWatch.findMany({ where: { userId: uid }, select: { market: true } })).map((r) => r.market)
    const sonra = [...new Set([...mevcut, ...istek])]
    if (sonra.length > scope.watches) {
      // agent.ts:357-358 — "unwatch one first"; ekleme YAPILMAZ (kısmi ekleme yok).
      throw new HttpError(409, `My ${tier} scope watches ${kapasiteMetni(scope)} at a time. Higher tiers watch more; unwatch one first.`, { tier, limit: scope.watches, watching: mevcut }, 'WATCH_LIMIT')
    }
    await tx.skAgentWatch.createMany({ data: istek.map((market) => ({ userId: uid, market, createdAt: now })), skipDuplicates: true })
    return { watches: sonra, limit: scope.watches }
  })
}

/** `markets` boş ya da yok → hepsini bırak (agent.ts:347 "targets = ctx.watches"). */
export async function izlemeyiBirak(uid: string, markets: unknown[] | undefined) {
  await hesapVarMi(uid)
  const hedef = markets && markets.length ? pazarlariDogrula(markets) : null
  const r = await prisma.skAgentWatch.deleteMany({ where: { userId: uid, ...(hedef ? { market: { in: hedef } } : {}) } })
  return { removed: r.count, watches: await izlenenler(uid) }
}

// ── Koşul ────────────────────────────────────────────────────────────────────
export type KosulGirdisi = { market: unknown; op: unknown; price: unknown; then?: unknown }

export async function kosulEkle(uid: string, g: KosulGirdisi, now: Date = new Date()): Promise<KosulDto> {
  await hesapVarMi(uid)
  if (!pazarMi(g.market)) throw new HttpError(400, 'Unknown market', { markets: AJAN_PAZARLARI }, 'UNKNOWN_MARKET')
  if (g.op !== 'above' && g.op !== 'below') throw new HttpError(400, 'op must be above or below', undefined, 'INVALID_CONDITION')
  const price = Number(g.price)
  if (typeof g.price !== 'number' || !Number.isFinite(price) || price <= 0) throw new HttpError(400, 'price must be a positive number', undefined, 'INVALID_CONDITION')
  const then = g.then == null ? null : g.then
  if (then !== null && then !== 'long' && then !== 'short') throw new HttpError(400, 'then must be long, short or null', undefined, 'INVALID_CONDITION')
  const market = g.market
  const op = g.op
  return prisma.$transaction(async (tx) => {
    await oyuncuKilidi(tx, uid)
    const { tier, scope } = await kapsamOku(uid, now, tx)
    if (scope.conditions === 0) {
      // agent.ts:259
      throw new HttpError(409, `Conditions open at Paragon. My ${tier} scope answers, fills orders and watches ${kapasiteMetni(scope)}.`, { tier, limit: 0 }, 'CONDITIONS_LOCKED')
    }
    const say = await tx.skAgentCondition.count({ where: { userId: uid, status: 'PENDING' } })
    if (say >= scope.conditions) {
      // agent.ts:263-264
      throw new HttpError(409, `My ${tier} scope holds ${scope.conditions} ${scope.conditions === 1 ? 'condition' : 'conditions'} at a time. Say "clear alerts" first; higher tiers hold more.`, { tier, limit: scope.conditions, pending: say }, 'CONDITION_LIMIT')
    }
    const c = await tx.skAgentCondition.create({
      data: { userId: uid, market, op: op === 'above' ? 'ABOVE' : 'BELOW', price: new Prisma.Decimal(price), thenSide: then, createdAt: now },
    })
    return kosulDto(c)
  })
}

export async function kosulIptal(uid: string, id: string, now: Date = new Date()): Promise<KosulDto> {
  await hesapVarMi(uid)
  const r = await prisma.skAgentCondition.updateMany({ where: { id, userId: uid, status: 'PENDING' }, data: { status: 'CANCELLED', cancelledAt: now } })
  const c = await prisma.skAgentCondition.findFirst({ where: { id, userId: uid } })
  if (!c) throw new HttpError(404, 'Condition not found', undefined, 'CONDITION_NOT_FOUND')
  if (r.count === 0 && c.status === 'FIRED') throw new HttpError(409, 'Condition already fired', kosulDto(c), 'CONDITION_FIRED')
  return kosulDto(c)
}

/** agent.ts:332-334 "clear alerts" — bekleyenlerin hepsi iptal. */
export async function kosullariTemizle(uid: string, now: Date = new Date()) {
  await hesapVarMi(uid)
  const r = await prisma.skAgentCondition.updateMany({ where: { userId: uid, status: 'PENDING' }, data: { status: 'CANCELLED', cancelledAt: now } })
  return { cleared: r.count }
}

// ── Akış ve zil ──────────────────────────────────────────────────────────────
export const SAYFA = 30

async function sayfala(where: Prisma.SkAgentMessageWhereInput, cursor: string | undefined, limit: number) {
  const take = Math.min(Math.max(1, Number.isFinite(limit) ? limit : SAYFA), 60)
  let once: { createdAt: Date; id: string } | null = null
  if (cursor) {
    once = await prisma.skAgentMessage.findFirst({ where: { ...where, id: cursor }, select: { createdAt: true, id: true } })
    if (!once) throw new HttpError(400, 'Unknown cursor', undefined, 'INVALID_CURSOR')
  }
  const rows = await prisma.skAgentMessage.findMany({
    where: once ? { AND: [where, { OR: [{ createdAt: { lt: once.createdAt } }, { createdAt: once.createdAt, id: { lt: once.id } }] }] } : where,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: take + 1,
  })
  const sayfa = rows.slice(0, take)
  return { sayfa, nextCursor: rows.length > take ? sayfa[sayfa.length - 1]!.id : null }
}

export async function akis(uid: string, cursor?: string, limit = SAYFA) {
  await hesapVarMi(uid)
  const { sayfa, nextCursor } = await sayfala({ userId: uid }, cursor, limit)
  const unread = await prisma.skAgentMessage.count({ where: { userId: uid, readAt: null } })
  return { messages: sayfa.map(mesajDto), unread, nextCursor }
}

export async function duyurular(uid: string, cursor?: string, limit = SAYFA) {
  await hesapVarMi(uid)
  const { sayfa, nextCursor } = await sayfala({ userId: uid, notice: true }, cursor, limit)
  const unread = await prisma.skAgentMessage.count({ where: { userId: uid, notice: true, readAt: null } })
  return { notices: sayfa.map(duyuruDto), unread, nextCursor }
}

/** Akış okundu: hepsi (prototip `markAgentRead`). Zil okundu: yalnız üç an (`markNoticesRead`). */
export async function okundu(uid: string, yalnizZil: boolean, now: Date = new Date()) {
  await hesapVarMi(uid)
  const r = await prisma.skAgentMessage.updateMany({ where: { userId: uid, readAt: null, ...(yalnizZil ? { notice: true } : {}) }, data: { readAt: now } })
  return { read: r.count }
}

// ── "three moments only" ─────────────────────────────────────────────────────
export const UC_AN_TURLERI: readonly SkAjanMesajTuru[] = ['LIQUIDATION_CLOSE', 'CUTOFF_REWARD', 'CUTOFF_NONE', 'RANK_DROPPED']
const MOMENTS = ['liquidation', 'reward', 'dropped'] as const

export async function tercih(uid: string) {
  await hesapVarMi(uid)
  const p = await prisma.skAgentPreference.findUnique({ where: { userId: uid }, select: { notifyOptIn: true } })
  return { optIn: p?.notifyOptIn === true, moments: MOMENTS }
}

export async function tercihYaz(uid: string, optIn: unknown) {
  await hesapVarMi(uid)
  if (typeof optIn !== 'boolean') throw new HttpError(400, 'optIn must be a boolean', undefined, 'INVALID_PREFERENCE')
  await prisma.skAgentPreference.upsert({ where: { userId: uid }, update: { notifyOptIn: optIn }, create: { userId: uid, notifyOptIn: optIn } })
  return { optIn, moments: MOMENTS }
}
