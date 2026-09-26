/**
 * Uyanışın arcade turu — sunucu kurar, sunucu kilitler, sunucu uzlaştırır
 * (M1-C · C5d, 2026-09-26)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Sözleşme: `IOS-m1c/DURUM.md` › "C5d · arcade ×3" tablosu — üç uç, alan
 * alan `tests/sk/sk-arcade.test.ts` ile ölçülür. Kural `arcade-tur.rules.ts`
 * (+ `sk-arena/arcade.rules.ts`), fiyat `strike.fiyat.ts` (strike ile AYNI
 * kaynak: `market:ticks:BTC:1s`, ≤ 5 sn taze), para `sk-cekirdek/para.rules.ts`.
 *
 *  · Tur SAAT HİZALI ve PAYLAŞILIR; havuz YALNIZ gerçek girişlerin toplamı.
 *    Prototipin tohumdan ürettiği kalabalık (`crowdPools`) BURAYA GİRMEZ —
 *    plan §0.3 "kurgusal piyasa yapıcı YOK · istemcide para matematiği yok".
 *  · Giriş: stake sanal $ → P1X (100 P1X = 1 $, h.34) + `entryGold` gold,
 *    TEK transaction: biri yetmezse ötekisi de düşmez (NO_GOLD / NO_FUNDS).
 *    Taze fiyat yoksa giriş alınmaz (PRICE_OFFLINE): kilit fiyatı
 *    ölçülemeyecek bir tura para koydurulmaz.
 *  · Kilit: fiyat `lockAt` ANININ fiyatıdır, kim ne zaman işlerse işlesin
 *    (zamanlayıcı ya da ilk okuma). Havuz o an dondurulur; her girişin
 *    `multiple`ı son havuzdan yazılır; seri CH'nin kendi kapısından
 *    (`recordActivity('EXECUTE')` — bir tura para koymak oyuncunun O AN verdiği
 *    gerçek bir karardır, DERSLER KARAR 9(b) "oynamadan seri yok"; CH'nin
 *    günlük seri P1X kuralı da o kapıda yaşar, tek defter h.30).
 *  · Kapanış: fiyat `closeAt` ANININ fiyatı; uzlaşma `settle` birebir
 *    (win / loss / refund), ödeme ekonomi geçidinden BİR KEZ
 *    (`sk-arcade-payout:<entryId>`).
 *  · VOID: kilit ya da kapanış anında fiyat ÖLÇÜLEMEDİYSE sonuç uydurulmaz;
 *    stake ve giriş gold'u İADE (`sk-arcade-refund:<entryId>`). Gerekçe
 *    (KARAR 16, AI Automation S9): doğrulanmayan şey "onaylandı" sayılmaz,
 *    olmamış bir turun bedeli alınmaz —
 *    `/Users/Shared/Masters/ai-automation/Live-Captions&Screens/AI Automation/5. Previous AI Awareness Cycles/Build-With-Me Workshops/Daily Workshop/Voice Agents/02-ALTYAZI.md`
 *    [00:32:53–00:35:55].
 *
 * Saat: her yazma sunucu saatidir; testler `now` enjekte eder.
 */
import { randomUUID } from 'crypto';

import { Prisma, SkArcadeTurDurumu } from '@prisma/client';

import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { applyMutationTx } from '../memoryCore/economy.service';
import { recordActivity } from '../mission/mission.progress.service';
import { consumeUserItemByCode } from '../user/item/user.item.service';
import { dolardanP1x } from '../sk-cekirdek/para.rules';
import {
  ARCADE_CAGRI_MS,
  ARCADE_GIRIS_GOLD,
  ARCADE_MIKTARLAR,
  ARCADE_PAZARI,
  ARCADE_TUR_MS,
  ARCADE_VARSAYILAN_MIKTAR,
  cagriTuru,
  havuzlar,
  sonKat,
  turKimligiCoz,
  uzlas,
  type ArcadeSide,
  type Pools,
  type Round,
} from './arcade-tur.rules';
import type { StrikeFiyatKaynagi } from './strike.fiyat';

type TurSatiri = Prisma.SkArcadeRoundGetPayload<object>;
type GirisSatiri = Prisma.SkArcadeEntryGetPayload<object>;

export const STAKE_ANAHTARI = (entryId: string) => `sk-arcade-stake:${entryId}`;
export const ODEME_ANAHTARI = (entryId: string) => `sk-arcade-payout:${entryId}`;
export const IADE_ANAHTARI = (entryId: string) => `sk-arcade-refund:${entryId}`;

export interface ArcadeTuru {
  id: string;
  market: string;
  openAt: string;
  lockAt: string;
  closeAt: string;
  roundMs: number;
  callLeadMs: number;
  entryGold: number;
  stakes: number[];
  defaultStake: number;
  /** Yalnız gerçek girişler; kimse yoksa 0/0. */
  pools: Pools;
  entries: number;
  /** Şu an taze BTC tiki var mı (yoksa tuşlar bekler). */
  live: boolean;
  myEntryId: string | null;
}

export interface ArcadeGirisi {
  id: string;
  round: string;
  side: ArcadeSide;
  stake: number;
  lockAt: string;
  closeAt: string;
}

interface DurumOrtak {
  status: 'OPEN' | 'LOCKED' | 'SETTLED' | 'VOID';
  side: ArcadeSide;
  stake: number;
  lockAt: string;
  closeAt: string;
  remainingMs: number;
  live: boolean;
}
export interface ArcadeAcik extends DurumOrtak {
  status: 'OPEN';
  /** Kazanırsa 1 $ ne döner — şu anki havuzdan, kendi stake'i dâhil. */
  multiple: number;
}
export interface ArcadeKilitli extends DurumOrtak {
  status: 'LOCKED';
  lockPrice: number;
  price: number | null;
  multiple: number | null;
  streakDays: number | null;
}
export interface ArcadeSonuc extends DurumOrtak {
  status: 'SETTLED' | 'VOID';
  lockPrice: number | null;
  finalPools: Pools;
  multiple: number | null;
  outcome: 'win' | 'loss' | 'refund' | null;
  winningSide: ArcadeSide | null;
  payout: number | null;
  profit: number | null;
  jackpot: boolean | null;
  closePrice: number | null;
  streakDays: number | null;
}
export type ArcadeDurumu = ArcadeAcik | ArcadeKilitli | ArcadeSonuc;

async function hesapVarMi(uid: string): Promise<void> {
  const u = await prisma.user.findUnique({ where: { id: uid }, select: { id: true } });
  if (!u) throw new HttpError(409, 'Create the account before the arcade', undefined, 'ACCOUNT_REQUIRED');
}

const fiyatYok = () =>
  new HttpError(409, 'Live BTC price is not available', undefined, 'PRICE_OFFLINE');
const turKilitli = (roundId: string) =>
  new HttpError(409, 'This round is no longer taking entries', { roundId }, 'ROUND_LOCKED');
const zatenIcinde = (roundId: string, entryId: string) =>
  new HttpError(409, 'You are already in this round', { roundId, entryId }, 'ALREADY_IN');

function turdan(r: TurSatiri): Round {
  return { id: r.id, market: r.market as Round['market'], openAt: r.openAt.getTime(), lockAt: r.lockAt.getTime(), closeAt: r.closeAt.getTime() };
}

const iso = (ms: number) => new Date(ms).toISOString();

// ── VADE İŞLEME: kilit → uzlaşma ─────────────────────────────────────────────

/**
 * Vadesi gelmiş turları işler. Her okuma önce bunu çağırır (tembel), süreç
 * içi zamanlayıcı da. Sırayla: önce kilitler (OPEN → LOCKED/VOID), sonra
 * kapanışları uzlaştırır (LOCKED → SETTLED/VOID) — uzun süre kapalı kalmış
 * bir süreç iki adımı aynı çağrıda tamamlar.
 */
export async function turleriIsle(kaynak: StrikeFiyatKaynagi, now: Date = new Date()): Promise<void> {
  const kilitBekleyen = await prisma.skArcadeRound.findMany({
    where: { status: SkArcadeTurDurumu.OPEN, lockAt: { lte: now } },
    select: { id: true },
  });
  for (const r of kilitBekleyen) await turuKilitle(r.id, kaynak, now);

  const kapanisBekleyen = await prisma.skArcadeRound.findMany({
    where: { status: SkArcadeTurDurumu.LOCKED, closeAt: { lte: now } },
    select: { id: true },
  });
  for (const r of kapanisBekleyen) await turuUzlastir(r.id, kaynak, now);
}

/** Tur satırını transaction içinde kilitler (`FOR UPDATE`) — giriş yazımı ile kilit/uzlaşma yarışmaz. */
async function turuTut(tx: Prisma.TransactionClient, id: string): Promise<TurSatiri> {
  await tx.$queryRaw`SELECT "id" FROM "SkArcadeRound" WHERE "id" = ${id} FOR UPDATE`;
  return tx.skArcadeRound.findUniqueOrThrow({ where: { id } });
}

/**
 * VOID: sonuç uydurulmaz; her girişe stake + gold iade (idempotent anahtar).
 * `beklenen` durumdan geçiş — başka bir yol önce işlediyse dokunmaz.
 */
async function turuIptalEt(id: string, beklenen: SkArcadeTurDurumu, now: Date, sebep: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const r = await turuTut(tx, id);
    if (r.status !== beklenen) return;
    await tx.skArcadeRound.update({ where: { id }, data: { status: SkArcadeTurDurumu.VOID, settledAt: now } });
    const girisler = await tx.skArcadeEntry.findMany({ where: { roundId: id } });
    for (const g of girisler) {
      await applyMutationTx(tx, {
        userId: g.userId,
        kind: 'SK_ARCADE_REFUND',
        source: 'GAMEPLAY',
        deltaP1x: dolardanP1x(g.stake),
        deltaGold: g.entryGold,
        idempotencyKey: IADE_ANAHTARI(g.id),
        refId: g.id,
        pool: 'MAIN',
        description: `SK arcade ${id} void (${sebep}): refund $${g.stake} + ${g.entryGold} gold`,
      });
      await tx.skArcadeEntry.update({
        where: { id: g.id },
        data: { outcome: 'refund', winningSide: null, payout: g.stake, profit: 0, jackpot: false, settledAt: now },
      });
    }
    logger.warn('sk.arcade.round_void', { roundId: id, sebep, girisler: girisler.length });
  });
}

/** Kilit: `lockAt` anının fiyatı; havuz dondurulur; seri CH kapısından. */
async function turuKilitle(id: string, kaynak: StrikeFiyatKaynagi, now: Date): Promise<void> {
  const on = await prisma.skArcadeRound.findUnique({ where: { id } });
  if (!on || on.status !== SkArcadeTurDurumu.OPEN) return;
  const f = await kaynak.olc(on.lockAt.getTime());
  if (!f) {
    await turuIptalEt(id, SkArcadeTurDurumu.OPEN, now, 'price-offline-at-lock');
    return;
  }
  const girisler = await prisma.$transaction(async (tx) => {
    const r = await turuTut(tx, id);
    if (r.status !== SkArcadeTurDurumu.OPEN) return null;
    const g = await tx.skArcadeEntry.findMany({ where: { roundId: id } });
    const pools = havuzlar(g.map((x) => ({ side: x.side as ArcadeSide, stake: x.stake })));
    await tx.skArcadeRound.update({
      where: { id },
      data: { status: SkArcadeTurDurumu.LOCKED, lockPrice: f.price, poolUp: pools.up, poolDown: pools.down, lockedAt: now },
    });
    for (const x of g) {
      await tx.skArcadeEntry.update({ where: { id: x.id }, data: { multiple: sonKat(pools, x.side as ArcadeSide) } });
    }
    return g;
  });
  if (!girisler) return;

  // Seri: CH'nin kendi kapısı (kendi Serializable transaction'ı) — en iyi çaba,
  // ölçülemezse null kalır, sayı uydurulmaz.
  for (const g of girisler) {
    try {
      const s = await recordActivity(g.userId, 'EXECUTE');
      await prisma.skArcadeEntry.update({ where: { id: g.id }, data: { streakDays: s.progress.currentStreak } });
    } catch (error) {
      logger.warn('sk.arcade.streak_failed', { entryId: g.id, error: String((error as Error)?.message ?? error) });
    }
  }
}

/** Uzlaşma: `closeAt` anının fiyatı; `settle` birebir; ödeme bir kez. */
async function turuUzlastir(id: string, kaynak: StrikeFiyatKaynagi, now: Date): Promise<void> {
  const on = await prisma.skArcadeRound.findUnique({ where: { id } });
  if (!on || on.status !== SkArcadeTurDurumu.LOCKED) return;
  const f = await kaynak.olc(on.closeAt.getTime());
  if (!f) {
    await turuIptalEt(id, SkArcadeTurDurumu.LOCKED, now, 'price-offline-at-close');
    return;
  }
  await prisma.$transaction(async (tx) => {
    const r = await turuTut(tx, id);
    if (r.status !== SkArcadeTurDurumu.LOCKED || r.lockPrice == null) return;
    await tx.skArcadeRound.update({ where: { id }, data: { status: SkArcadeTurDurumu.SETTLED, closePrice: f.price, settledAt: now } });
    const finalPools: Pools = { up: r.poolUp ?? 0, down: r.poolDown ?? 0 };
    const girisler = await tx.skArcadeEntry.findMany({ where: { roundId: id } });
    for (const g of girisler) {
      const s = uzlas(finalPools, g.side as ArcadeSide, g.stake, r.lockPrice, f.price);
      await tx.skArcadeEntry.update({
        where: { id: g.id },
        data: { outcome: s.outcome, winningSide: s.winningSide, payout: s.payout, profit: s.profit, jackpot: s.jackpot, settledAt: now },
      });
      if (s.payout > 0) {
        await applyMutationTx(tx, {
          userId: g.userId,
          kind: 'SK_ARCADE_PAYOUT',
          source: 'GAMEPLAY',
          deltaP1x: dolardanP1x(s.payout),
          idempotencyKey: ODEME_ANAHTARI(g.id),
          refId: g.id,
          pool: 'MAIN',
          description: `SK arcade ${id} ${s.outcome} ${g.side} $${g.stake} → $${s.payout.toFixed(2)}`,
        });
      }
    }
  });
}

// ── UÇLAR ────────────────────────────────────────────────────────────────────

export async function turuOku(uid: string, kaynak: StrikeFiyatKaynagi, now: Date = new Date()): Promise<ArcadeTuru> {
  await hesapVarMi(uid);
  await turleriIsle(kaynak, now);

  // Oyuncunun henüz kilitlenmemiş girişi varsa çağrı o turdur (kart "You're in" der);
  // yoksa saat hizalı çağrı turu.
  const acik = await prisma.skArcadeEntry.findFirst({
    where: { userId: uid, round: { status: SkArcadeTurDurumu.OPEN, lockAt: { gt: now } } },
    include: { round: true },
    orderBy: { createdAt: 'desc' },
  });
  const tur = acik ? turdan(acik.round) : cagriTuru(now.getTime());

  const [girisler, f] = await Promise.all([
    prisma.skArcadeEntry.findMany({ where: { roundId: tur.id }, select: { id: true, userId: true, side: true, stake: true } }),
    kaynak.olc(now.getTime()),
  ]);
  return {
    id: tur.id,
    market: ARCADE_PAZARI,
    openAt: iso(tur.openAt),
    lockAt: iso(tur.lockAt),
    closeAt: iso(tur.closeAt),
    roundMs: ARCADE_TUR_MS,
    callLeadMs: ARCADE_CAGRI_MS,
    entryGold: ARCADE_GIRIS_GOLD,
    stakes: [...ARCADE_MIKTARLAR],
    defaultStake: ARCADE_VARSAYILAN_MIKTAR,
    pools: havuzlar(girisler.map((g) => ({ side: g.side as ArcadeSide, stake: g.stake }))),
    entries: girisler.length,
    live: f != null,
    myEntryId: girisler.find((g) => g.userId === uid)?.id ?? null,
  };
}

export async function girisYap(
  uid: string,
  roundId: string,
  side: ArcadeSide,
  stake: number,
  kaynak: StrikeFiyatKaynagi,
  now: Date = new Date(),
): Promise<ArcadeGirisi> {
  await hesapVarMi(uid);
  await turleriIsle(kaynak, now);

  const tur = turKimligiCoz(roundId);
  if (!tur || now.getTime() >= tur.lockAt) throw turKilitli(roundId);
  // Çağrılan tur değilse: geçmiş ya da kilide çok yakın (çağrı sonrakine geçti) — giriş yok.
  if (tur.id !== cagriTuru(now.getTime()).id) {
    const zaten = await prisma.skArcadeEntry.findFirst({ where: { roundId: tur.id, userId: uid }, select: { id: true } });
    if (zaten) throw zatenIcinde(tur.id, zaten.id);
    throw turKilitli(roundId);
  }
  const mevcut = await prisma.skArcadeEntry.findFirst({ where: { roundId: tur.id, userId: uid }, select: { id: true } });
  if (mevcut) throw zatenIcinde(tur.id, mevcut.id);

  const f = await kaynak.olc(now.getTime());
  if (!f) throw fiyatYok();

  const id = randomUUID();
  try {
    await prisma.$transaction(async (tx) => {
      await tx.skArcadeRound.upsert({
        where: { id: tur.id },
        create: {
          id: tur.id,
          market: ARCADE_PAZARI,
          roundMs: ARCADE_TUR_MS,
          openAt: new Date(tur.openAt),
          lockAt: new Date(tur.lockAt),
          closeAt: new Date(tur.closeAt),
        },
        update: {},
      });
      const r = await turuTut(tx, tur.id);
      if (r.status !== SkArcadeTurDurumu.OPEN || now >= r.lockAt) throw turKilitli(roundId);

      // Önce gold (prototip sırası: no-gold → no-funds), sonra $. İkisi de bu
      // transaction'da: biri düşmezse ötekisi de geri sarılır.
      try {
        await consumeUserItemByCode(tx, uid, 'GOLD', ARCADE_GIRIS_GOLD);
      } catch (e) {
        if (e instanceof HttpError && (e.code === 'INSUFFICIENT_GOLD' || e.statusCode === 404)) {
          throw new HttpError(409, `Not enough gold for the entry (${ARCADE_GIRIS_GOLD})`, undefined, 'NO_GOLD');
        }
        throw e;
      }
      try {
        await applyMutationTx(tx, {
          userId: uid,
          kind: 'SK_ARCADE_STAKE',
          source: 'GAMEPLAY',
          deltaP1x: -dolardanP1x(stake),
          idempotencyKey: STAKE_ANAHTARI(id),
          refId: id,
          pool: 'MAIN',
          description: `SK arcade ${tur.id} ${side} $${stake}`,
        });
      } catch (e) {
        if (e instanceof HttpError && e.code === 'INSUFFICIENT_USD') {
          throw new HttpError(409, 'Not enough virtual dollars for this stake', undefined, 'NO_FUNDS');
        }
        throw e;
      }
      await tx.skArcadeEntry.create({
        data: { id, roundId: tur.id, userId: uid, side, stake, entryGold: ARCADE_GIRIS_GOLD },
      });
    });
  } catch (e) {
    // Tekil indeks: aynı anda iki giriş — kaybeden 409, parası geri sarıldı.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      const zaten = await prisma.skArcadeEntry.findFirst({ where: { roundId: tur.id, userId: uid }, select: { id: true } });
      throw zatenIcinde(tur.id, zaten?.id ?? '');
    }
    throw e;
  }
  return { id, round: tur.id, side, stake, lockAt: iso(tur.lockAt), closeAt: iso(tur.closeAt) };
}

export async function girisDurumu(
  uid: string,
  id: string,
  kaynak: StrikeFiyatKaynagi,
  now: Date = new Date(),
): Promise<ArcadeDurumu> {
  await hesapVarMi(uid);
  await turleriIsle(kaynak, now);

  const g = await prisma.skArcadeEntry.findFirst({ where: { id, userId: uid }, include: { round: true } });
  if (!g) throw new HttpError(404, 'Entry not found', undefined, 'ENTRY_NOT_FOUND');
  const r = g.round;
  const f = await kaynak.olc(now.getTime());
  const ortak = {
    side: g.side as ArcadeSide,
    stake: g.stake,
    lockAt: r.lockAt.toISOString(),
    closeAt: r.closeAt.toISOString(),
    live: f != null,
  };

  if (r.status === SkArcadeTurDurumu.OPEN) {
    const girisler = await prisma.skArcadeEntry.findMany({ where: { roundId: r.id }, select: { side: true, stake: true } });
    const pools = havuzlar(girisler.map((x) => ({ side: x.side as ArcadeSide, stake: x.stake })));
    return {
      status: 'OPEN',
      ...ortak,
      remainingMs: Math.max(0, r.lockAt.getTime() - now.getTime()),
      multiple: sonKat(pools, g.side as ArcadeSide),
    };
  }
  if (r.status === SkArcadeTurDurumu.LOCKED) {
    return {
      status: 'LOCKED',
      ...ortak,
      remainingMs: Math.max(0, r.closeAt.getTime() - now.getTime()),
      lockPrice: r.lockPrice as number,
      price: f?.price ?? null,
      multiple: g.multiple,
      streakDays: g.streakDays,
    };
  }
  return sonucGovdesi(g, r, ortak);
}

async function sonucGovdesi(g: GirisSatiri, r: TurSatiri, ortak: Omit<DurumOrtak, 'status' | 'remainingMs'>): Promise<ArcadeSonuc> {
  let finalPools: Pools;
  if (r.poolUp != null && r.poolDown != null) {
    finalPools = { up: r.poolUp, down: r.poolDown };
  } else {
    // Kilitlenmeden VOID olan tur: dondurulmuş havuz yok, girişlerden okunur.
    const girisler = await prisma.skArcadeEntry.findMany({ where: { roundId: r.id }, select: { side: true, stake: true } });
    finalPools = havuzlar(girisler.map((x) => ({ side: x.side as ArcadeSide, stake: x.stake })));
  }
  return {
    status: r.status as 'SETTLED' | 'VOID',
    ...ortak,
    remainingMs: 0,
    lockPrice: r.lockPrice,
    finalPools,
    multiple: g.multiple,
    outcome: (g.outcome as ArcadeSonuc['outcome']) ?? null,
    winningSide: (g.winningSide as ArcadeSide | null) ?? null,
    payout: g.payout,
    profit: g.profit,
    jackpot: g.jackpot,
    closePrice: r.closePrice,
    streakDays: g.streakDays,
  };
}
