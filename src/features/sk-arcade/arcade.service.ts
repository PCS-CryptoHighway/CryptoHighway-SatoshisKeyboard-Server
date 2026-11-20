/**
 * Arcade — sunucu kurar, sunucu kilitler, sunucu uzlaştırır
 * (M1-C · C5d, 2026-09-26 → M3 · S4-A, 2026-09-28: 22 havuz, D1, worker, WS)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Sözleşme: `Server-m3-arcade/DURUM.md` › "S4-A sözleşme" tabloları (I4-A
 * birebir okur); eski `IOS-m1c/DURUM.md` › C5d uçları TAKMA AD olarak
 * yaşar (`/sk/onboarding/arcade/*` → aynı servis). Alan alan
 * `tests/sk/sk-arcade.test.ts` ile ölçülür. Kural `arcade-tur.rules.ts`
 * (+ `sk-arena/arcade.rules.ts`), fiyat `arcade.fiyat.ts` (strike ile AYNI
 * okuyucu, piyasa başına `market:ticks:<MARKET>:1s`, ≤ 5 sn taze), para
 * `sk-cekirdek/para.rules.ts`, yayın `sk/sk.yayin.ts`.
 *
 *  · 22 HAVUZ config'te; yayına YALNIZ ilan edilen coinlerinkiler çıkar
 *    (bugün 12 — KAPSAM 2026-10-01, `arcade-tur.rules.ts` başlığı): `SIM:`,
 *    hisse/şirket piyasaları ve KEYS · H2O listelenmez. Yayındaki havuzun
 *    canlı tiki yoksa `live:false`: tur görünür, giriş `PRICE_OFFLINE` —
 *    bağlantı yoksa OFFLINE dürüstçe (plan §0.3).
 *  · Tur SAAT HİZALI ve PAYLAŞILIR; havuz YALNIZ gerçek girişlerin toplamı.
 *    Prototipin tohumdan ürettiği kalabalık (`crowdPools`, `poolScale`)
 *    BURAYA GİRMEZ — plan §0.3 "kurgusal piyasa yapıcı YOK".
 *  · Giriş: stake sanal $ → P1X (100 P1X = 1 $, h.34) + `entryGold` gold,
 *    TEK transaction: biri yetmezse ötekisi de düşmez (NO_GOLD / NO_FUNDS).
 *    Taze fiyat yoksa giriş alınmaz (PRICE_OFFLINE).
 *  · Kilit: fiyat `lockAt` ANININ fiyatıdır, kim ne zaman işlerse işlesin
 *    (worker ya da ilk okuma). Havuz o an dondurulur; her girişin `multiple`ı
 *    son havuzdan; seri CH'nin kendi kapısından (`recordActivity('EXECUTE')`
 *    — DERSLER KARAR 9(b) "oynamadan seri yok"; tek defter h.30).
 *  · Kapanış: fiyat `closeAt` ANININ fiyatı; uzlaşma `uzlas` (= `settle` +
 *    D1), ödeme ekonomi geçidinden BİR KEZ (`sk-arcade-payout:<entryId>`).
 *    D1 (§9): kazanan tarafta giriş yoksa ve beraberlikte STAKE İADE
 *    (`SK_ARCADE_PAYOUT`, payout = stake), gold KALIR — tur koştu, giriş
 *    ücreti tur bedelidir. Kasa yok, devir yok.
 *  · VOID: kilit ya da kapanış anında fiyat ÖLÇÜLEMEDİYSE sonuç uydurulmaz;
 *    stake ve giriş gold'u İADE (`sk-arcade-refund:<entryId>`,
 *    `refundedGold = true`). Gerekçe (KARAR 16, AI Automation S9):
 *    doğrulanmayan şey "onaylandı" sayılmaz, olmamış bir turun bedeli
 *    alınmaz —
 *    `/Users/Shared/Masters/ai-automation/Live-Captions&Screens/AI Automation/5. Previous AI Awareness Cycles/Build-With-Me Workshops/Daily Workshop/Voice Agents/02-ALTYAZI.md`
 *    [00:32:53–00:35:55].
 *  · Zamanlayıcı TEK yol: `workers/sk-arcade.worker.ts` 1 sn'de bir
 *    `turleriIsle`; süreç içi `setTimeout` KALKTI (S8 tek kanonik yol).
 *    Her okuma yine tembel işler (worker ölüyse tur yine doğru fiyatla
 *    kapanır — `FOR UPDATE` iki yolu yarıştırmaz).
 *  · Her geçişte `sk:arcade {poolId, roundId, status}` yayını; gizli veri
 *    yok, istemci REST'ten okur.
 *  · Sonuç şeridi ve seri yalnız GERÇEK uzlaşmış turlardan (satır ilk
 *    girişte doğar; girişsiz tur satır bırakmaz, sonuç uydurulmaz).
 *  · Board: bugünün kârı = `SkArcadeEntry.profit` toplamı (UTC günü). Kesim
 *    kulvarı (`SkLaneEntry`, S3-A) yokken yalnız HESAPLANIR, yazılmaz;
 *    ödül yok — ödül satırı ⓘ'de "not in the game yet".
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
import { streakOf } from '../sk-arena/arcade.rules';
import { yayinla } from '../sk/sk.yayin';
import { bayrakAcikMi } from '../sk/sk.service';
import { SK_KESIM_BAYRAGI } from '../sk-kesim/kesim.bayrak'; // #272: kesim.route DEĞİL (worker grafiği)
import { acik as kesimKulvariAcik } from '../sk-kesim/kesim.kaynak';
import { kulvarOnizleme, siralamaYap } from '../sk-kesim/kesim.rules';
import {
  ARCADE_CAGRI_MS,
  ARCADE_GIRIS_GOLD,
  ARCADE_MIKTARLAR,
  ARCADE_VARSAYILAN_MIKTAR,
  VARSAYILAN_HAVUZ,
  YAYIN_HAVUZLARI,
  arcadeKarToplami,
  cagriTuru,
  havuzBul,
  havuzlar,
  pazarBilgisi,
  sonKat,
  turAcilabilirMi,
  turKimligiCoz,
  turSonucu,
  uzlas,
  type ArcadeMarketId,
  type ArcadePool,
  type ArcadeSide,
  type Pools,
  type Round,
  type RoundResult,
} from './arcade-tur.rules';
import type { ArcadeFiyatKaynagi } from './arcade.fiyat';

type TurSatiri = Prisma.SkArcadeRoundGetPayload<object>;
type GirisSatiri = Prisma.SkArcadeEntryGetPayload<object>;

export const STAKE_ANAHTARI = (entryId: string) => `sk-arcade-stake:${entryId}`;
export const ODEME_ANAHTARI = (entryId: string) => `sk-arcade-payout:${entryId}`;
export const IADE_ANAHTARI = (entryId: string) => `sk-arcade-refund:${entryId}`;

/** Board'un ilk sürümü en çok bu kadar satır (CH `leaderboard` emsali: 100). */
export const BOARD_SATIR = 100;
export const SONUC_SINIRI = { varsayilan: 20, enCok: 100 } as const;
export const GIRIS_SAYFASI = { varsayilan: 20, enCok: 50 } as const;

// ── DTO'lar (I4-A `SKArcadeServisi` birebir) ────────────────────────────────

export interface ArcadeTuru {
  id: string;
  poolId: string;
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
  /** Şu an taze tik var mı ve (hissede) borsa açık mı — yoksa tuşlar bekler. */
  live: boolean;
  myEntryId: string | null;
}

export interface ArcadeHavuzKarti {
  id: string;
  market: string;
  name: string;
  symbol: string;
  source: string;
  roundMs: number;
  /** Hisse havuzu: yalnız ABD borsası açıkken tur açar. Sözleşme alanı (I4-A); KAPSAM'dan beri hep false. */
  stock: boolean;
  live: boolean;
  round: { id: string; openAt: string; lockAt: string; closeAt: string };
  pools: Pools;
  entries: number;
  myEntryId: string | null;
}

export interface ArcadeHavuzlari {
  pools: ArcadeHavuzKarti[];
  entryGold: number;
  stakes: number[];
  defaultStake: number;
  callLeadMs: number;
}

export interface ArcadeGirisi {
  id: string;
  round: string;
  poolId: string;
  side: ArcadeSide;
  stake: number;
  lockAt: string;
  closeAt: string;
}

interface DurumOrtak {
  status: 'OPEN' | 'LOCKED' | 'SETTLED' | 'VOID';
  poolId: string;
  market: string;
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
  /** Giriş gold'u geri geldi mi: yalnız VOID'de true (D1/beraberlik: false). */
  refundedGold: boolean;
  streakDays: number | null;
}
export type ArcadeDurumu = ArcadeAcik | ArcadeKilitli | ArcadeSonuc;

export interface ArcadeGirisOzeti {
  id: string;
  roundId: string;
  poolId: string;
  market: string;
  side: ArcadeSide;
  stake: number;
  status: 'OPEN' | 'LOCKED' | 'SETTLED' | 'VOID';
  lockAt: string;
  closeAt: string;
  outcome: 'win' | 'loss' | 'refund' | null;
  payout: number | null;
  profit: number | null;
  jackpot: boolean | null;
  createdAt: string;
}
export interface ArcadeGirislerim {
  entries: ArcadeGirisOzeti[];
  nextCursor: string | null;
  /** Son uzlaşmış girişlerden geriye, ilk kayıp ya da iadeye kadar üst üste galibiyet. */
  winsInARow: number;
}

export interface ArcadeSonucSatiri {
  roundId: string;
  lockAt: string;
  closeAt: string;
  lockPrice: number | null;
  closePrice: number | null;
  /** `up` · `down` · `flat` (beraberlik) · `void` (fiyat ölçülemedi) */
  result: RoundResult | 'void';
  pools: Pools;
  entries: number;
}
export interface ArcadeSonuclari {
  poolId: string;
  results: ArcadeSonucSatiri[];
  /** "UP x3" — yalnız gerçek uzlaşmış turlardan; yoksa null. */
  streak: { side: RoundResult; count: number } | null;
}

export interface ArcadeBoardSatiri {
  rank: number;
  userId: string;
  handle: string;
  profit: number;
  rounds: number;
  you: boolean;
  /**
   * #272 · o sıranın kesim ödülü — `/sk/boards?lane=arcade` ile AYNI tek kaynak
   * (`kulvarOnizleme('arcade', rank)`; KARAR 76 b, Blok 87). Yalnız kesim bayrağı
   * (`SK_CUTOFF_ENABLED`) açık VE arcade kulvarı açıkken dolu; öteki durumda
   * `null` (uydurma değer yok). Anahtar her zaman vardır (sözleşme kümesi sabit).
   */
  reward: { key: number; h2o: number; gold: number } | null;
}
export interface ArcadeBoard {
  window: 'today';
  windowStart: string;
  rows: ArcadeBoardSatiri[];
  me: ArcadeBoardSatiri | null;
  /** Toplam sıralanan oyuncu (rows en çok BOARD_SATIR). */
  players: number;
}

// ── yardımcılar ──────────────────────────────────────────────────────────────

async function hesapVarMi(uid: string): Promise<void> {
  const u = await prisma.user.findUnique({ where: { id: uid }, select: { id: true } });
  if (!u) throw new HttpError(409, 'Create the account before the arcade', undefined, 'ACCOUNT_REQUIRED');
}

const fiyatYok = (market: string) =>
  new HttpError(409, `Live ${market} price is not available`, { market }, 'PRICE_OFFLINE');
const turKilitli = (roundId: string) =>
  new HttpError(409, 'This round is no longer taking entries', { roundId }, 'ROUND_LOCKED');
const zatenIcinde = (roundId: string, entryId: string) =>
  new HttpError(409, 'You are already in this round', { roundId, entryId }, 'ALREADY_IN');
const havuzYok = (poolId: string) => new HttpError(404, 'Pool not found', { poolId }, 'POOL_NOT_FOUND');

function turdan(r: TurSatiri): Round {
  return { id: r.id, market: r.market as Round['market'], openAt: r.openAt.getTime(), lockAt: r.lockAt.getTime(), closeAt: r.closeAt.getTime() };
}

const iso = (ms: number) => new Date(ms).toISOString();

/** Havuz için "canlı mı": taze tik var ve (hissede) tur açılabilir. */
async function canliMi(kaynak: ArcadeFiyatKaynagi, pool: ArcadePool, round: Round, now: number): Promise<boolean> {
  if (!turAcilabilirMi(pool, round)) return false;
  return (await kaynak.olc(pool.market, now)) != null;
}

// ── VADE İŞLEME: kilit → uzlaşma ─────────────────────────────────────────────

/**
 * Vadesi gelmiş turları (bütün havuzlar) işler. Worker her saniye, her
 * okuma da tembel çağırır. Sırayla: önce kilitler (OPEN → LOCKED/VOID),
 * sonra kapanışları uzlaştırır (LOCKED → SETTLED/VOID) — uzun süre kapalı
 * kalmış bir süreç iki adımı aynı çağrıda tamamlar. Dönüş: işlenen tur sayısı.
 */
export async function turleriIsle(kaynak: ArcadeFiyatKaynagi, now: Date = new Date()): Promise<number> {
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
  return kilitBekleyen.length + kapanisBekleyen.length;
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
  const r0 = await prisma.$transaction(async (tx) => {
    const r = await turuTut(tx, id);
    if (r.status !== beklenen) return null;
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
        data: { outcome: 'refund', winningSide: null, payout: g.stake, profit: 0, jackpot: false, refundedGold: true, settledAt: now },
      });
    }
    logger.warn('sk.arcade.round_void', { roundId: id, poolId: r.poolId, sebep, girisler: girisler.length });
    return r;
  });
  if (r0) await yayinla('sk:arcade', { poolId: r0.poolId, roundId: id, status: 'VOID' }, now);
}

/** Kilit: `lockAt` anının fiyatı; havuz dondurulur; seri CH kapısından. */
async function turuKilitle(id: string, kaynak: ArcadeFiyatKaynagi, now: Date): Promise<void> {
  const on = await prisma.skArcadeRound.findUnique({ where: { id } });
  if (!on || on.status !== SkArcadeTurDurumu.OPEN) return;
  const f = await kaynak.olc(on.market as ArcadeMarketId, on.lockAt.getTime());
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
  await yayinla('sk:arcade', { poolId: on.poolId, roundId: id, status: 'LOCKED' }, now);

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

/** Uzlaşma: `closeAt` anının fiyatı; `uzlas` (= settle + D1); ödeme bir kez. */
async function turuUzlastir(id: string, kaynak: ArcadeFiyatKaynagi, now: Date): Promise<void> {
  const on = await prisma.skArcadeRound.findUnique({ where: { id } });
  if (!on || on.status !== SkArcadeTurDurumu.LOCKED) return;
  const f = await kaynak.olc(on.market as ArcadeMarketId, on.closeAt.getTime());
  if (!f) {
    await turuIptalEt(id, SkArcadeTurDurumu.LOCKED, now, 'price-offline-at-close');
    return;
  }
  const yazildi = await prisma.$transaction(async (tx) => {
    const r = await turuTut(tx, id);
    if (r.status !== SkArcadeTurDurumu.LOCKED || r.lockPrice == null) return false;
    await tx.skArcadeRound.update({ where: { id }, data: { status: SkArcadeTurDurumu.SETTLED, closePrice: f.price, settledAt: now } });
    const finalPools: Pools = { up: r.poolUp ?? 0, down: r.poolDown ?? 0 };
    const girisler = await tx.skArcadeEntry.findMany({ where: { roundId: id } });
    for (const g of girisler) {
      const s = uzlas(finalPools, g.side as ArcadeSide, g.stake, r.lockPrice, f.price);
      await tx.skArcadeEntry.update({
        where: { id: g.id },
        data: { outcome: s.outcome, winningSide: s.winningSide, payout: s.payout, profit: s.profit, jackpot: s.jackpot, refundedGold: false, settledAt: now },
      });
      if (s.payout > 0) {
        // D1 ve beraberlik: payout = stake (iade), gold kalır — aynı geçit, aynı anahtar.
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
    return true;
  });
  if (yazildi) await yayinla('sk:arcade', { poolId: on.poolId, roundId: id, status: 'SETTLED' }, now);
}

// ── UÇLAR ────────────────────────────────────────────────────────────────────

/** Havuz kartları: yayındaki havuzlar (ilan edilen coinler), her biri çağrılan turuyla. */
export async function havuzlariOku(uid: string, kaynak: ArcadeFiyatKaynagi, now: Date = new Date()): Promise<ArcadeHavuzlari> {
  await hesapVarMi(uid);
  await turleriIsle(kaynak, now);
  const t = now.getTime();

  // Oyuncunun kilitlenmemiş girişi olan turlar: o havuzun kartı o turu gösterir.
  const acikGirisler = await prisma.skArcadeEntry.findMany({
    where: { userId: uid, round: { status: SkArcadeTurDurumu.OPEN, lockAt: { gt: now } } },
    include: { round: true },
  });
  const acikTurlar = new Map(acikGirisler.map((g) => [g.round.poolId, g.round]));

  const turlar = YAYIN_HAVUZLARI.map((pool) => {
    const acik = acikTurlar.get(pool.id);
    return { pool, round: acik ? turdan(acik) : cagriTuru(t, pool) };
  });
  const girisler = await prisma.skArcadeEntry.findMany({
    where: { roundId: { in: turlar.map((x) => x.round.id) } },
    select: { id: true, roundId: true, userId: true, side: true, stake: true },
  });
  const turaGore = new Map<string, typeof girisler>();
  for (const g of girisler) turaGore.set(g.roundId, [...(turaGore.get(g.roundId) ?? []), g]);

  const pools = await Promise.all(
    turlar.map(async ({ pool, round }): Promise<ArcadeHavuzKarti> => {
      const m = pazarBilgisi(pool.market);
      const g = turaGore.get(round.id) ?? [];
      return {
        id: pool.id,
        market: pool.market,
        name: m.name,
        symbol: m.symbol,
        source: m.source,
        roundMs: pool.roundMs,
        stock: m.stock,
        live: await canliMi(kaynak, pool, round, t),
        round: { id: round.id, openAt: iso(round.openAt), lockAt: iso(round.lockAt), closeAt: iso(round.closeAt) },
        pools: havuzlar(g.map((x) => ({ side: x.side as ArcadeSide, stake: x.stake }))),
        entries: g.length,
        myEntryId: g.find((x) => x.userId === uid)?.id ?? null,
      };
    }),
  );
  return {
    pools,
    entryGold: ARCADE_GIRIS_GOLD,
    stakes: [...ARCADE_MIKTARLAR],
    defaultStake: ARCADE_VARSAYILAN_MIKTAR,
    callLeadMs: ARCADE_CAGRI_MS,
  };
}

export async function turuOku(
  uid: string,
  kaynak: ArcadeFiyatKaynagi,
  now: Date = new Date(),
  poolId: string = VARSAYILAN_HAVUZ.id,
): Promise<ArcadeTuru> {
  await hesapVarMi(uid);
  const pool = havuzBul(poolId);
  if (!pool) throw havuzYok(poolId);
  await turleriIsle(kaynak, now);

  // Oyuncunun henüz kilitlenmemiş girişi varsa çağrı o turdur (kart "You're in" der);
  // yoksa saat hizalı çağrı turu.
  const acik = await prisma.skArcadeEntry.findFirst({
    where: { userId: uid, round: { poolId: pool.id, status: SkArcadeTurDurumu.OPEN, lockAt: { gt: now } } },
    include: { round: true },
    orderBy: { createdAt: 'desc' },
  });
  const tur = acik ? turdan(acik.round) : cagriTuru(now.getTime(), pool);

  const [girisler, live] = await Promise.all([
    prisma.skArcadeEntry.findMany({ where: { roundId: tur.id }, select: { id: true, userId: true, side: true, stake: true } }),
    canliMi(kaynak, pool, tur, now.getTime()),
  ]);
  return {
    id: tur.id,
    poolId: pool.id,
    market: pool.market,
    openAt: iso(tur.openAt),
    lockAt: iso(tur.lockAt),
    closeAt: iso(tur.closeAt),
    roundMs: pool.roundMs,
    callLeadMs: ARCADE_CAGRI_MS,
    entryGold: ARCADE_GIRIS_GOLD,
    stakes: [...ARCADE_MIKTARLAR],
    defaultStake: ARCADE_VARSAYILAN_MIKTAR,
    pools: havuzlar(girisler.map((g) => ({ side: g.side as ArcadeSide, stake: g.stake }))),
    entries: girisler.length,
    live,
    myEntryId: girisler.find((g) => g.userId === uid)?.id ?? null,
  };
}

/**
 * Giriş. `hedef.roundId` verildiyse TAM o tur (ekranda görülen); yalnız
 * `hedef.poolId` verildiyse o havuzun ŞU AN çağrılan turu. Çağrı bir
 * sonraki tura geçtiyse eski kimlik 409 ROUND_LOCKED — oyuncu görmediği
 * bir tura sokulmaz.
 */
export async function girisYap(
  uid: string,
  hedef: string | { roundId?: string | null; poolId?: string | null },
  side: ArcadeSide,
  stake: number,
  kaynak: ArcadeFiyatKaynagi,
  now: Date = new Date(),
): Promise<ArcadeGirisi> {
  await hesapVarMi(uid);
  await turleriIsle(kaynak, now);

  const istek = typeof hedef === 'string' ? { roundId: hedef } : hedef;
  let cozum: ReturnType<typeof turKimligiCoz>;
  if (istek.roundId) {
    cozum = turKimligiCoz(istek.roundId);
    if (!cozum) throw turKilitli(istek.roundId);
  } else {
    const pool = havuzBul(istek.poolId ?? '');
    if (!pool) throw havuzYok(istek.poolId ?? '');
    cozum = { pool, round: cagriTuru(now.getTime(), pool) };
  }
  const { pool, round: tur } = cozum;
  const roundId = tur.id;
  if (now.getTime() >= tur.lockAt) throw turKilitli(roundId);
  // Çağrılan tur değilse: geçmiş ya da kilide çok yakın (çağrı sonrakine geçti) — giriş yok.
  if (tur.id !== cagriTuru(now.getTime(), pool).id) {
    const zaten = await prisma.skArcadeEntry.findFirst({ where: { roundId: tur.id, userId: uid }, select: { id: true } });
    if (zaten) throw zatenIcinde(tur.id, zaten.id);
    throw turKilitli(roundId);
  }
  const mevcut = await prisma.skArcadeEntry.findFirst({ where: { roundId: tur.id, userId: uid }, select: { id: true } });
  if (mevcut) throw zatenIcinde(tur.id, mevcut.id);

  // Hisse havuzu borsa kapalıyken, ya da taze tik yokken: kilit fiyatı ölçülemeyecek tura para koydurulmaz.
  if (!(await canliMi(kaynak, pool, tur, now.getTime()))) throw fiyatYok(pool.market);

  const id = randomUUID();
  try {
    await prisma.$transaction(async (tx) => {
      // Yarışsız "yoksa doğar" (ON CONFLICT DO NOTHING): boş update'li upsert SELECT + INSERT
      // koşar, aynı tura ilk kez aynı anda giren ikinci oyuncu P2002 alırdı.
      await tx.skArcadeRound.createMany({
        data: {
          id: tur.id,
          poolId: pool.id,
          market: pool.market,
          roundMs: pool.roundMs,
          openAt: new Date(tur.openAt),
          lockAt: new Date(tur.lockAt),
          closeAt: new Date(tur.closeAt),
        },
        skipDuplicates: true,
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
  await yayinla('sk:arcade', { poolId: pool.id, roundId: tur.id, status: 'OPEN' }, now);
  return { id, round: tur.id, poolId: pool.id, side, stake, lockAt: iso(tur.lockAt), closeAt: iso(tur.closeAt) };
}

export async function girisDurumu(
  uid: string,
  id: string,
  kaynak: ArcadeFiyatKaynagi,
  now: Date = new Date(),
): Promise<ArcadeDurumu> {
  await hesapVarMi(uid);
  await turleriIsle(kaynak, now);

  const g = await prisma.skArcadeEntry.findFirst({ where: { id, userId: uid }, include: { round: true } });
  if (!g) throw new HttpError(404, 'Entry not found', undefined, 'ENTRY_NOT_FOUND');
  const r = g.round;
  const f = await kaynak.olc(r.market as ArcadeMarketId, now.getTime());
  const ortak = {
    poolId: r.poolId,
    market: r.market,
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
    refundedGold: g.refundedGold,
    streakDays: g.streakDays,
  };
}

/** İmleç: `<createdAt ms>_<id>` — yeni → eski. */
function imlecCoz(cursor: string | null | undefined): { createdAt: Date; id: string } | null {
  if (!cursor) return null;
  const i = cursor.indexOf('_');
  if (i <= 0) return null;
  const ms = Number(cursor.slice(0, i));
  return Number.isFinite(ms) ? { createdAt: new Date(ms), id: cursor.slice(i + 1) } : null;
}

export async function girislerim(
  uid: string,
  kaynak: ArcadeFiyatKaynagi,
  sayfa: { cursor?: string | null; limit?: number | null } = {},
  now: Date = new Date(),
): Promise<ArcadeGirislerim> {
  await hesapVarMi(uid);
  await turleriIsle(kaynak, now);
  const limit = Math.min(GIRIS_SAYFASI.enCok, Math.max(1, sayfa.limit ?? GIRIS_SAYFASI.varsayilan));
  const imlec = imlecCoz(sayfa.cursor);

  const satirlar = await prisma.skArcadeEntry.findMany({
    where: {
      userId: uid,
      ...(imlec
        ? { OR: [{ createdAt: { lt: imlec.createdAt } }, { createdAt: imlec.createdAt, id: { lt: imlec.id } }] }
        : {}),
    },
    include: { round: true },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
  });
  const sayfaSatirlari = satirlar.slice(0, limit);
  const son = sayfaSatirlari[sayfaSatirlari.length - 1];
  const nextCursor = satirlar.length > limit && son ? `${son.createdAt.getTime()}_${son.id}` : null;

  // Üst üste galibiyet: son uzlaşmış girişlerden geriye (sayfadan bağımsız, en çok 50 satır okunur).
  const uzlasmis = await prisma.skArcadeEntry.findMany({
    where: { userId: uid, outcome: { not: null } },
    select: { outcome: true },
    orderBy: [{ settledAt: 'desc' }, { id: 'desc' }],
    take: 50,
  });
  let winsInARow = 0;
  for (const u of uzlasmis) {
    if (u.outcome !== 'win') break;
    winsInARow++;
  }

  return {
    entries: sayfaSatirlari.map((g) => ({
      id: g.id,
      roundId: g.roundId,
      poolId: g.round.poolId,
      market: g.round.market,
      side: g.side as ArcadeSide,
      stake: g.stake,
      status: g.round.status,
      lockAt: g.round.lockAt.toISOString(),
      closeAt: g.round.closeAt.toISOString(),
      outcome: (g.outcome as ArcadeGirisOzeti['outcome']) ?? null,
      payout: g.payout,
      profit: g.profit,
      jackpot: g.jackpot,
      createdAt: g.createdAt.toISOString(),
    })),
    nextCursor,
    winsInARow,
  };
}

/** Havuzun son GERÇEK turları (uzlaşmış ya da VOID) + gerçek seri. */
export async function sonuclar(
  uid: string,
  kaynak: ArcadeFiyatKaynagi,
  poolId: string,
  limit: number | null | undefined,
  now: Date = new Date(),
): Promise<ArcadeSonuclari> {
  await hesapVarMi(uid);
  const pool = havuzBul(poolId);
  if (!pool) throw havuzYok(poolId);
  await turleriIsle(kaynak, now);
  const n = Math.min(SONUC_SINIRI.enCok, Math.max(1, limit ?? SONUC_SINIRI.varsayilan));

  const turlar = await prisma.skArcadeRound.findMany({
    where: { poolId: pool.id, status: { in: [SkArcadeTurDurumu.SETTLED, SkArcadeTurDurumu.VOID] } },
    orderBy: { lockAt: 'desc' },
    take: n,
    include: { _count: { select: { entries: true } } },
  });
  const results: ArcadeSonucSatiri[] = turlar.map((r) => ({
    roundId: r.id,
    lockAt: r.lockAt.toISOString(),
    closeAt: r.closeAt.toISOString(),
    lockPrice: r.lockPrice,
    closePrice: r.closePrice,
    result: r.status === SkArcadeTurDurumu.SETTLED && r.lockPrice != null && r.closePrice != null ? turSonucu(r.lockPrice, r.closePrice) : 'void',
    pools: { up: r.poolUp ?? 0, down: r.poolDown ?? 0 },
    entries: r._count.entries,
  }));
  // Seri: VOID sayılmaz (sonuç yok); eski → yeni sırayla `streakOf`.
  const gercek = results.filter((s) => s.result !== 'void').map((s) => s.result as RoundResult).reverse();
  return { poolId: pool.id, results, streak: streakOf(gercek) };
}

/** UTC gün başı — kesim penceresi (S3-A) gelene dek "bugün" budur. */
export function bugununBasi(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/** Bugünün Arcade kârı, sıralı: yalnız gerçek, uzlaşmış girişlerden. Yazmaz. */
export async function board(uid: string, kaynak: ArcadeFiyatKaynagi, now: Date = new Date()): Promise<ArcadeBoard> {
  await hesapVarMi(uid);
  await turleriIsle(kaynak, now);
  const windowStart = bugununBasi(now);

  // Σ kâr kesim kulvarıyla AYNI kuralla (`arcadeKarToplami`, tamsayı P1X) — SQL SUM double'ı sıraya bağlı.
  const girisler = await prisma.skArcadeEntry.findMany({
    where: { settledAt: { gte: windowStart, lte: now }, profit: { not: null } },
    select: { userId: true, profit: true },
  });
  const karlar = new Map<string, number[]>();
  for (const g of girisler) karlar.set(g.userId, [...(karlar.get(g.userId) ?? []), g.profit ?? 0]);
  // #272: sıra kesimin `siralamaYap`ı ile (skor azalan, eşitlikte userId kod
  // noktası artan) — eskiden `localeCompare` idi ve kesimin `<` karşılaştırmasından
  // ayrışabiliyordu (ör. büyük/küçük harf) → tahtadaki sıra ile ödenen sıra farklı olurdu.
  const turSayisi = new Map([...karlar].map(([userId, l]) => [userId, l.length]));
  const sirali = siralamaYap([...karlar].map(([userId, l]) => ({ userId, score: arcadeKarToplami(l) }))).map((t) => ({
    userId: t.userId,
    profit: t.score,
    rounds: turSayisi.get(t.userId) ?? 0,
    rank: t.rank,
  }));
  const odulVar = (await bayrakAcikMi(SK_KESIM_BAYRAGI)) && (await kesimKulvariAcik('arcade')) !== undefined;

  const gorunen = sirali.slice(0, BOARD_SATIR);
  const benim = sirali.find((t) => t.userId === uid) ?? null;
  const kimlikler = [...new Set([...gorunen.map((t) => t.userId), ...(benim ? [benim.userId] : [])])];
  const kullanicilar = await prisma.user.findMany({ where: { id: { in: kimlikler } }, select: { id: true, username: true } });
  const ad = new Map(kullanicilar.map((u) => [u.id, u.username]));
  const satir = (t: (typeof sirali)[number]): ArcadeBoardSatiri => ({
    rank: t.rank,
    userId: t.userId,
    handle: ad.get(t.userId) ?? t.userId.slice(0, 8),
    profit: t.profit,
    rounds: t.rounds,
    you: t.userId === uid,
    reward: odulVar ? kulvarOnizleme('arcade', t.rank) : null,
  });
  return {
    window: 'today',
    windowStart: windowStart.toISOString(),
    rows: gorunen.map(satir),
    me: benim ? satir(benim) : null,
    players: sirali.length,
  };
}
