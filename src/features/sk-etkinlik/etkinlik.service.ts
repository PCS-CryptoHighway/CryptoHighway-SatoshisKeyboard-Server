/**
 * Events — parimutuel `crypto-line` piyasaları: kur, sat, kilitle, çöz
 * (M3-S4-B, 2026-09-28)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Kural `etkinlik.rules.ts` (bölüşüm arcade `settle()`), fiyat
 * `etkinlik.fiyat.ts` (strike/arcade ile aynı okuyucu), para
 * `sk-cekirdek/para.rules.ts` (100 P1X = 1 $, h.34), karar
 * `M3-MIMARI-NOTU.md` §5.3 · §9 D3.
 *
 *  · KURULUM (API cron'u, saat başı :01, `piyasalariKur`): her sembol için
 *    günün piyasası; CANLI fiyat yoksa KURULMAZ (çizgi uydurulmaz), kilit
 *    geçtiyse kurulmaz. Kimlik günden türer → iki koşu bir satır.
 *  · ALIM (`pozisyonAl`): stake sanal $ → P1X, ekonomi geçidinden
 *    (`SK_EVENT_BUY`, `sk-event-buy:<buyId>`); aynı tarafa ikinci alım satıra
 *    eklenir. Piyasa satırı `FOR UPDATE` tutulur: alım ile kilit yarışmaz.
 *    Taze fiyat yoksa alım yok (PRICE_OFFLINE — arcade ile tek kural).
 *    Seri CH'nin kendi kapısından (`recordActivity('EXECUTE')`, en iyi çaba).
 *  · KİLİT (`lockAt`): havuz pozisyonların toplamından yeniden sayılıp donar;
 *    her pozisyonun `multiple`ı yazılır.
 *  · ÇÖZÜM (`resolvesAt`): fiyat `resolvesAt` ANININ tiki (geç işlense
 *    bile); `bolustur` → ödeme (`SK_EVENT_PAYOUT`) ya da iade
 *    (`SK_EVENT_REFUND`), her biri BİR KEZ (idempotent anahtar).
 *  · VOID: çözüm anında fiyat ÖLÇÜLEMEDİYSE sonuç uydurulmaz, her stake iade
 *    (AI Automation `…/Voice Agents/02-ALTYAZI.md` [00:32:53–00:35:55]:
 *    doğrulanmayan şey "onaylandı" sayılmaz).
 *
 * İşleme yolu tek: worker (`workers/sk-etkinlik.worker.ts`, 10 sn) ve her
 * okuma aynı `piyasalariIsle`yi çağırır (tembel yedek, arcade deseni).
 * Saat her yerde enjekte (`now`).
 */
import { randomUUID } from 'crypto';

import { Prisma, SkEventDurumu } from '@prisma/client';

import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { applyMutationTx } from '../memoryCore/economy.service';
import { recordActivity } from '../mission/mission.progress.service';
import { dolardanP1x, p1xtenDolar } from '../sk-cekirdek/para.rules';
import { SK_KAPI_BAYRAGI } from '../sk/sk.service';
import type { EtkinlikFiyatSecici } from './etkinlik.fiyat';
import {
  ETKINLIK_KAYNAK_KODLARI,
  ETKINLIK_MIKTARLARI,
  ETKINLIK_SEMBOLLERI,
  ETKINLIK_TURU,
  ETKINLIK_VARSAYILAN_MIKTAR,
  bolustur,
  cizgi,
  gununPiyasasi,
  havuzlar,
  olaySonucu,
  oran,
  type EtkinlikHavuzu,
  type EtkinlikTarafi,
} from './etkinlik.rules';

/** Kapalı doğar (`PHASE_FLAG_SEED`); kullanıcı-bazlı, testçi `allowUserIds`. */
export const SK_EVENTS_BAYRAGI = 'SK_EVENTS_ENABLED';

export const ALIM_ANAHTARI = (buyId: string) => `sk-event-buy:${buyId}`;
export const ODEME_ANAHTARI = (positionId: string) => `sk-event-payout:${positionId}`;
export const IADE_ANAHTARI = (positionId: string) => `sk-event-refund:${positionId}`;

type PiyasaSatiri = Prisma.SkEventMarketGetPayload<object>;
type PozisyonSatiri = Prisma.SkEventPositionGetPayload<object>;

const iso = (d: Date | null) => (d ? d.toISOString() : null);
const dolar = (p1x: number) => p1xtenDolar(p1x);

// ── DTO'lar (sözleşme: DURUM.md › M3-S4-B tablosu; iOS `SKEventServisi`) ────

export interface EtkinlikPiyasasi {
  id: string;
  kind: typeof ETKINLIK_TURU;
  symbol: string;
  pair: string;
  line: number;
  listPrice: number;
  listPriceAt: string;
  openAt: string;
  lockAt: string;
  resolvesAt: string;
  status: SkEventDurumu;
  /** Sanal $ — yalnız gerçek stake'ler; kilitte donmuş. */
  pools: EtkinlikHavuzu;
  entries: number;
  /** Kazanırsa 1 $ ne döner (stake dâhil); taraf boşsa null. */
  odds: { yes: number | null; no: number | null };
  /** Şu an taze tik var mı; yoksa price null. */
  live: boolean;
  price: number | null;
  resolvePrice: number | null;
  outcome: 'yes' | 'no' | 'flat' | null;
  createdBy: string;
  sourceCodes: string[];
}

export interface EtkinlikPozisyonu {
  id: string;
  marketId: string;
  side: EtkinlikTarafi;
  /** Sanal $ — bu taraftaki toplam stake. */
  stake: number;
  buys: number;
  multiple: number | null;
  outcome: 'win' | 'loss' | 'refund' | null;
  payout: number | null;
  profit: number | null;
  settledAt: string | null;
}

// ── yardımcılar ──────────────────────────────────────────────────────────────

async function hesapVarMi(uid: string): Promise<void> {
  const u = await prisma.user.findUnique({ where: { id: uid }, select: { id: true } });
  if (!u) throw new HttpError(409, 'Create the account before event markets', undefined, 'ACCOUNT_REQUIRED');
}

async function piyasayiTut(tx: Prisma.TransactionClient, id: string): Promise<PiyasaSatiri> {
  await tx.$queryRaw`SELECT "id" FROM "SkEventMarket" WHERE "id" = ${id} FOR UPDATE`;
  return tx.skEventMarket.findUniqueOrThrow({ where: { id } });
}

const pozisyonHavuzu = (ps: readonly Pick<PozisyonSatiri, 'side' | 'stake'>[]) =>
  havuzlar(ps.map((p) => ({ side: p.side as EtkinlikTarafi, stake: p.stake })));

function pozisyonDto(p: PozisyonSatiri): EtkinlikPozisyonu {
  return {
    id: p.id,
    marketId: p.marketId,
    side: p.side as EtkinlikTarafi,
    stake: dolar(p.stake),
    buys: p.buys,
    multiple: p.multiple,
    outcome: (p.outcome as EtkinlikPozisyonu['outcome']) ?? null,
    payout: p.payout == null ? null : dolar(p.payout),
    profit: p.profit == null ? null : dolar(p.profit),
    settledAt: iso(p.settledAt),
  };
}

async function piyasaDto(m: PiyasaSatiri, kaynak: EtkinlikFiyatSecici, now: Date): Promise<EtkinlikPiyasasi> {
  const ps = await prisma.skEventPosition.findMany({ where: { marketId: m.id }, select: { side: true, stake: true } });
  // Açıkken havuz canlı toplamdır; kilitten sonra donmuş sütun.
  const h: EtkinlikHavuzu = m.status === SkEventDurumu.OPEN ? pozisyonHavuzu(ps) : { yes: m.poolYes, no: m.poolNo };
  const f = m.status === SkEventDurumu.OPEN || m.status === SkEventDurumu.LOCKED ? await kaynak(m.symbol).olc(now.getTime()) : null;
  return {
    id: m.id,
    kind: ETKINLIK_TURU,
    symbol: m.symbol,
    pair: m.pair,
    line: m.line,
    listPrice: m.listPrice,
    listPriceAt: m.listPriceAt.toISOString(),
    openAt: m.openAt.toISOString(),
    lockAt: m.lockAt.toISOString(),
    resolvesAt: m.resolvesAt.toISOString(),
    status: m.status,
    pools: { yes: dolar(h.yes), no: dolar(h.no) },
    entries: ps.length,
    odds: { yes: oran(h, 'yes'), no: oran(h, 'no') },
    live: f != null,
    price: f?.price ?? null,
    resolvePrice: m.resolvePrice,
    outcome: (m.outcome as EtkinlikPiyasasi['outcome']) ?? null,
    createdBy: m.createdBy,
    sourceCodes: [...m.sourceCodes],
  };
}

// ── BAYRAK (cron için global) ────────────────────────────────────────────────

/**
 * Piyasa kurmaya değer mi: şemsiye açık VE modül bayrağı dünyaya açık ya da
 * en az bir testçiye (`allowUserIds`) açık. Kapalı doğan bir modül için
 * satır yazılmaz. Okunamazsa `false`.
 */
export async function etkinlikCanliMi(): Promise<boolean> {
  try {
    const rows = await prisma.featureFlag.findMany({
      where: { key: { in: [SK_KAPI_BAYRAGI, SK_EVENTS_BAYRAGI] } },
      select: { key: true, enabled: true, payload: true },
    });
    const kapi = rows.find((r) => r.key === SK_KAPI_BAYRAGI);
    const modul = rows.find((r) => r.key === SK_EVENTS_BAYRAGI);
    if (!kapi?.enabled || !modul) return false;
    const izinli = (modul.payload as { allowUserIds?: unknown } | null)?.allowUserIds;
    return modul.enabled || (Array.isArray(izinli) && izinli.length > 0);
  } catch (error) {
    logger.warn('sk.events.flag_unreadable', { error: String((error as Error)?.message ?? error) });
    return false;
  }
}

// ── KURULUM ──────────────────────────────────────────────────────────────────

export type KurulumSonucu = { kurulan: string[]; atlanan: { symbol: string; sebep: 'exists' | 'locked' | 'price-offline' }[] };

/** Günün piyasaları; idempotent (kimlik günden). Canlı fiyat yoksa kurulmaz. */
export async function piyasalariKur(kaynak: EtkinlikFiyatSecici, now: Date = new Date()): Promise<KurulumSonucu> {
  const sonuc: KurulumSonucu = { kurulan: [], atlanan: [] };
  for (const s of ETKINLIK_SEMBOLLERI) {
    const g = gununPiyasasi(s, now.getTime());
    if (await prisma.skEventMarket.findUnique({ where: { id: g.id }, select: { id: true } })) {
      sonuc.atlanan.push({ symbol: s.symbol, sebep: 'exists' });
      continue;
    }
    if (now.getTime() >= g.lockAt) {
      sonuc.atlanan.push({ symbol: s.symbol, sebep: 'locked' });
      continue;
    }
    const f = await kaynak(s.symbol).olc(now.getTime());
    if (!f) {
      sonuc.atlanan.push({ symbol: s.symbol, sebep: 'price-offline' });
      logger.warn('sk.events.not_listed_price_offline', { symbol: s.symbol, id: g.id });
      continue;
    }
    const r = await prisma.skEventMarket.createMany({
      data: [
        {
          id: g.id,
          kind: ETKINLIK_TURU,
          symbol: s.symbol,
          pair: s.pair,
          line: cizgi(s, f.price, now.getTime()),
          listPrice: f.price,
          listPriceAt: new Date(f.at),
          openAt: new Date(g.openAt),
          lockAt: new Date(g.lockAt),
          resolvesAt: new Date(g.resolvesAt),
          createdBy: 'system',
          sourceCodes: [...ETKINLIK_KAYNAK_KODLARI],
        },
      ],
      skipDuplicates: true,
    });
    if (r.count === 1) sonuc.kurulan.push(g.id);
    else sonuc.atlanan.push({ symbol: s.symbol, sebep: 'exists' });
  }
  if (sonuc.kurulan.length > 0) logger.info('sk.events.listed', sonuc);
  return sonuc;
}

// ── İŞLEME: kilit → çözüm ────────────────────────────────────────────────────

export type IslemeSonucu = { kilitlenen: number; cozulen: number; iptal: number };

/**
 * Vadesi gelmiş piyasaları işler: önce kilitler (OPEN → LOCKED), sonra
 * çözer (LOCKED → RESOLVED/VOID). Uzun süre kapalı kalmış bir süreç iki
 * adımı aynı çağrıda tamamlar.
 */
export async function piyasalariIsle(kaynak: EtkinlikFiyatSecici, now: Date = new Date()): Promise<IslemeSonucu> {
  const sonuc: IslemeSonucu = { kilitlenen: 0, cozulen: 0, iptal: 0 };
  const kilitBekleyen = await prisma.skEventMarket.findMany({
    where: { status: SkEventDurumu.OPEN, lockAt: { lte: now } },
    select: { id: true },
  });
  for (const m of kilitBekleyen) if (await piyasayiKilitle(m.id, now)) sonuc.kilitlenen++;

  const cozumBekleyen = await prisma.skEventMarket.findMany({
    where: { status: SkEventDurumu.LOCKED, resolvesAt: { lte: now } },
    select: { id: true },
  });
  for (const m of cozumBekleyen) {
    const r = await piyasayiCoz(m.id, kaynak, now);
    if (r === 'RESOLVED') sonuc.cozulen++;
    if (r === 'VOID') sonuc.iptal++;
  }
  return sonuc;
}

async function piyasayiKilitle(id: string, now: Date): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const m = await piyasayiTut(tx, id);
    if (m.status !== SkEventDurumu.OPEN) return false;
    const ps = await tx.skEventPosition.findMany({ where: { marketId: id } });
    const h = pozisyonHavuzu(ps);
    await tx.skEventMarket.update({
      where: { id },
      data: { status: SkEventDurumu.LOCKED, poolYes: h.yes, poolNo: h.no, lockedAt: now },
    });
    for (const p of ps) {
      await tx.skEventPosition.update({ where: { id: p.id }, data: { multiple: oran(h, p.side as EtkinlikTarafi) } });
    }
    return true;
  });
}

async function piyasayiCoz(id: string, kaynak: EtkinlikFiyatSecici, now: Date): Promise<'RESOLVED' | 'VOID' | null> {
  const on = await prisma.skEventMarket.findUnique({ where: { id } });
  if (!on || on.status !== SkEventDurumu.LOCKED) return null;
  const f = await kaynak(on.symbol).olc(on.resolvesAt.getTime());
  if (!f) return (await piyasayiIptalEt(id, now, 'price-offline-at-resolve')) ? 'VOID' : null;

  return prisma.$transaction(async (tx) => {
    const m = await piyasayiTut(tx, id);
    if (m.status !== SkEventDurumu.LOCKED) return null;
    const ps = await tx.skEventPosition.findMany({ where: { marketId: id } });
    const b = bolustur(ps.map((p) => ({ id: p.id, side: p.side as EtkinlikTarafi, stake: p.stake })), m.line, f.price);
    await tx.skEventMarket.update({
      where: { id },
      data: {
        status: SkEventDurumu.RESOLVED,
        resolvePrice: f.price,
        resolvePriceAt: new Date(f.at),
        outcome: olaySonucu(m.line, f.price),
        resolvedAt: now,
      },
    });
    for (const r of b) {
      const p = ps.find((x) => x.id === r.id)!;
      await tx.skEventPosition.update({
        where: { id: r.id },
        data: { outcome: r.outcome, payout: r.payout, profit: r.profit, settledAt: now },
      });
      if (r.payout > 0) {
        const iade = r.outcome === 'refund';
        await applyMutationTx(tx, {
          userId: p.userId,
          kind: iade ? 'SK_EVENT_REFUND' : 'SK_EVENT_PAYOUT',
          source: 'GAMEPLAY',
          deltaP1x: r.payout,
          idempotencyKey: iade ? IADE_ANAHTARI(p.id) : ODEME_ANAHTARI(p.id),
          refId: p.id,
          pool: 'MAIN',
          description: `SK event ${id} ${p.side} ${r.outcome}: ${p.stake} → ${r.payout} P1X`,
        });
      }
    }
    logger.info('sk.events.resolved', { id, price: f.price, line: m.line, positions: ps.length });
    return 'RESOLVED' as const;
  });
}

/** VOID: sonuç uydurulmaz; her pozisyona stake iadesi (idempotent). */
async function piyasayiIptalEt(id: string, now: Date, sebep: string): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const m = await piyasayiTut(tx, id);
    if (m.status !== SkEventDurumu.LOCKED) return false;
    await tx.skEventMarket.update({ where: { id }, data: { status: SkEventDurumu.VOID, resolvedAt: now } });
    const ps = await tx.skEventPosition.findMany({ where: { marketId: id } });
    for (const p of ps) {
      await applyMutationTx(tx, {
        userId: p.userId,
        kind: 'SK_EVENT_REFUND',
        source: 'GAMEPLAY',
        deltaP1x: p.stake,
        idempotencyKey: IADE_ANAHTARI(p.id),
        refId: p.id,
        pool: 'MAIN',
        description: `SK event ${id} void (${sebep}): refund ${p.stake} P1X`,
      });
      await tx.skEventPosition.update({
        where: { id: p.id },
        data: { outcome: 'refund', payout: p.stake, profit: 0, settledAt: now },
      });
    }
    logger.warn('sk.events.market_void', { id, sebep, positions: ps.length });
    return true;
  });
}

// ── UÇLAR ────────────────────────────────────────────────────────────────────

/** `GET /sk/events` — açık ve kilitli piyasalar (çözülmemiş), çözüm sırasıyla. */
export async function piyasalariListele(uid: string, kaynak: EtkinlikFiyatSecici, now: Date = new Date()) {
  await hesapVarMi(uid);
  await piyasalariIsle(kaynak, now);
  const ms = await prisma.skEventMarket.findMany({
    where: { status: { in: [SkEventDurumu.OPEN, SkEventDurumu.LOCKED] } },
    orderBy: [{ resolvesAt: 'asc' }, { symbol: 'asc' }],
  });
  return {
    markets: await Promise.all(ms.map((m) => piyasaDto(m, kaynak, now))),
    stakes: [...ETKINLIK_MIKTARLARI],
    defaultStake: ETKINLIK_VARSAYILAN_MIKTAR,
  };
}

/** `GET /sk/events/:id` — piyasa + oyuncunun bu piyasadaki pozisyonları. */
export async function piyasaOku(uid: string, id: string, kaynak: EtkinlikFiyatSecici, now: Date = new Date()) {
  await hesapVarMi(uid);
  await piyasalariIsle(kaynak, now);
  const m = await prisma.skEventMarket.findUnique({ where: { id } });
  if (!m) throw new HttpError(404, 'Market not found', undefined, 'MARKET_NOT_FOUND');
  const benim = await prisma.skEventPosition.findMany({ where: { marketId: id, userId: uid }, orderBy: { side: 'desc' } });
  return { ...(await piyasaDto(m, kaynak, now)), myPositions: benim.map(pozisyonDto) };
}

/** `POST /sk/events/:id/position` — stake sanal $; aynı tarafa ek alım satıra eklenir. */
export async function pozisyonAl(
  uid: string,
  id: string,
  side: EtkinlikTarafi,
  stakeUsd: number,
  kaynak: EtkinlikFiyatSecici,
  now: Date = new Date(),
) {
  await hesapVarMi(uid);
  await piyasalariIsle(kaynak, now);

  const on = await prisma.skEventMarket.findUnique({ where: { id } });
  if (!on) throw new HttpError(404, 'Market not found', undefined, 'MARKET_NOT_FOUND');
  if (on.status === SkEventDurumu.RESOLVED || on.status === SkEventDurumu.VOID) {
    throw new HttpError(409, 'This market has already resolved', { marketId: id }, 'MARKET_RESOLVED');
  }
  if (on.status !== SkEventDurumu.OPEN || now >= on.lockAt) {
    throw new HttpError(409, 'This market is no longer taking entries', { marketId: id }, 'ROUND_LOCKED');
  }
  const f = await kaynak(on.symbol).olc(now.getTime());
  if (!f) throw new HttpError(409, `Live ${on.symbol} price is not available`, undefined, 'PRICE_OFFLINE');

  const stake = dolardanP1x(stakeUsd);
  const buyId = randomUUID();
  const tekrarla = async () =>
    prisma.$transaction(async (tx) => {
      const m = await piyasayiTut(tx, id);
      if (m.status !== SkEventDurumu.OPEN || now >= m.lockAt) {
        throw new HttpError(409, 'This market is no longer taking entries', { marketId: id }, 'ROUND_LOCKED');
      }
      const mevcut = await tx.skEventPosition.findUnique({ where: { marketId_userId_side: { marketId: id, userId: uid, side } } });
      const p = mevcut
        ? await tx.skEventPosition.update({ where: { id: mevcut.id }, data: { stake: { increment: stake }, buys: { increment: 1 } } })
        : await tx.skEventPosition.create({ data: { marketId: id, userId: uid, side, stake } });
      try {
        await applyMutationTx(tx, {
          userId: uid,
          kind: 'SK_EVENT_BUY',
          source: 'GAMEPLAY',
          deltaP1x: -stake,
          idempotencyKey: ALIM_ANAHTARI(buyId),
          refId: p.id,
          pool: 'MAIN',
          description: `SK event ${id} ${side} +${stake} P1X`,
        });
      } catch (e) {
        if (e instanceof HttpError && e.code === 'INSUFFICIENT_USD') {
          throw new HttpError(409, 'Not enough virtual dollars for this stake', undefined, 'NO_FUNDS');
        }
        throw e;
      }
      await tx.skEventMarket.update({
        where: { id },
        data: side === 'yes' ? { poolYes: { increment: stake } } : { poolNo: { increment: stake } },
      });
      return { p, m };
    });

  let r: Awaited<ReturnType<typeof tekrarla>>;
  try {
    r = await tekrarla();
  } catch (e) {
    // Aynı tarafa aynı anda iki İLK alım: tekil indeks birini keser; o artık
    // "mevcut satıra ekle" yolundan bir kez daha denenir (parası geri sarıldı).
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') r = await tekrarla();
    else throw e;
  }

  try {
    await recordActivity(uid, 'EXECUTE');
  } catch (error) {
    logger.warn('sk.events.streak_failed', { positionId: r.p.id, error: String((error as Error)?.message ?? error) });
  }

  const ps = await prisma.skEventPosition.findMany({ where: { marketId: id }, select: { side: true, stake: true } });
  const h = pozisyonHavuzu(ps);
  return {
    ...pozisyonDto(r.p),
    added: stakeUsd,
    lockAt: r.m.lockAt.toISOString(),
    resolvesAt: r.m.resolvesAt.toISOString(),
    pools: { yes: dolar(h.yes), no: dolar(h.no) },
    odds: { yes: oran(h, 'yes'), no: oran(h, 'no') },
  };
}

const LIMIT_TAVAN = 50;
const limitCoz = (limit: number | undefined, varsayilan: number) =>
  Math.max(1, Math.min(LIMIT_TAVAN, Number.isFinite(limit) && limit ? Math.floor(limit) : varsayilan));

/**
 * `GET /sk/events/positions` — oyuncunun pozisyonları, yeniden eskiye;
 * keyset `before` (ISO, bir önceki sayfanın `nextBefore`ı).
 */
export async function pozisyonlarim(uid: string, kaynak: EtkinlikFiyatSecici, opts: { limit?: number; before?: Date } = {}, now: Date = new Date()) {
  await hesapVarMi(uid);
  await piyasalariIsle(kaynak, now);
  const n = limitCoz(opts.limit, 20);
  const ps = await prisma.skEventPosition.findMany({
    where: { userId: uid, ...(opts.before ? { createdAt: { lt: opts.before } } : {}) },
    include: { market: true },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: n + 1,
  });
  const sayfa = ps.slice(0, n);
  return {
    positions: sayfa.map((p) => ({
      ...pozisyonDto(p),
      market: {
        symbol: p.market.symbol,
        line: p.market.line,
        lockAt: p.market.lockAt.toISOString(),
        resolvesAt: p.market.resolvesAt.toISOString(),
        status: p.market.status,
        resolvePrice: p.market.resolvePrice,
        outcome: (p.market.outcome as EtkinlikPiyasasi['outcome']) ?? null,
      },
    })),
    nextBefore: ps.length > n ? sayfa[sayfa.length - 1]!.createdAt.toISOString() : null,
  };
}

/** `GET /sk/events/results` — yalnız gerçekten çözülmüş (ya da VOID) piyasalar. */
export async function sonuclar(uid: string, kaynak: EtkinlikFiyatSecici, opts: { limit?: number } = {}, now: Date = new Date()) {
  await hesapVarMi(uid);
  await piyasalariIsle(kaynak, now);
  const ms = await prisma.skEventMarket.findMany({
    where: { status: { in: [SkEventDurumu.RESOLVED, SkEventDurumu.VOID] } },
    orderBy: [{ resolvedAt: 'desc' }, { symbol: 'asc' }],
    take: limitCoz(opts.limit, 20),
  });
  return {
    results: ms.map((m) => ({
      id: m.id,
      symbol: m.symbol,
      pair: m.pair,
      line: m.line,
      resolvesAt: m.resolvesAt.toISOString(),
      status: m.status,
      resolvePrice: m.resolvePrice,
      resolvePriceAt: iso(m.resolvePriceAt),
      outcome: (m.outcome as EtkinlikPiyasasi['outcome']) ?? null,
      pools: { yes: dolar(m.poolYes), no: dolar(m.poolNo) },
      sourceCodes: [...m.sourceCodes],
    })),
  };
}
