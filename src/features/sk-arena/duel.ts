/**
 * Düello — iki GERÇEK hesap, aynı piyasa, eşit bankrol, yüksek equity kazanır
 * (M4 · S5-c, 2026-09-29; not §2.3 · §4.2 · §4.5 · §9 D5 D6 D7)
 *
 *  · KURULUŞ (`duelloKur`): iki stake + iki batarya + `SkDuel` LIVE TEK
 *    transaction — biri ödeyemezse ikisi de düşmez, kuyruk öteki oyuncuyu
 *    geri koyar (`queue.ts`). Piyasa sunucunun rotasyonu (`royaleMarket`),
 *    süre kuyruğun anahtarı; tohum/seçim istemciden gelmez.
 *  · TİK (`duelloTik`, 1 s): iki equity maç satırları + canlı fiyattan;
 *    `SkDuel.aEquityP1x/bEquityP1x` yazılır, odaya `sk:arena tick` (gizli
 *    veri yok; istemci `GET /sk/arena/duel/:id` okur).
 *  · BİTİŞ (`duelloBitir`): `endsAt`te (ya da pes etmede) iki tarafın açık
 *    pozisyonları tik fiyatından kapanır (terminalin tek yolu), yüzde PnL
 *    nakitten; `duelOutcome` · `eloDelta` (dB = −dA) · `duelGold` ·
 *    `duelPoints` prototip AYNEN; kalan nakit MAIN'e (`SK_ARENA_PAYOUT`).
 *    Pes eden: kayıp, gold 0, puan 0 (m9-store.05); nakdi yine döner
 *    (para ceza değildir; kayıp zaten gerçek — KARAR 10).
 *  · Yazım TEK SEFER: `LIVE → DONE` koşullu `updateMany` + `idempotency`
 *    anahtarı; worker ile pes etme yarışırsa yalnız biri yazar.
 *  · OFFLINE (D5): tik yoksa equity yazılmaz, süre UZAMAZ; kopuş ≥ 60 s →
 *    VOID + iki tarafa iade; VOID maçın açık pozisyonları ilk canlı tikte
 *    kapanır (worker süpürmesi), sonucu ödenmez.
 *  · KLAVYE (S5-c', 2026-10-02; prototip `startDuel` store.ts:1863-1866):
 *    her taraf kuşanılmış klavyesiyle girer — kaldıraç `leverageOf(tier,
 *    plus)`, batarya kaldıraç × 1 gold (`mac.klavye`). Anlık görüntü maç
 *    satırına yazılır (`aTier`…`bBatteryGold`); VOID iadesi ÖDENEN bataryayı geri verir.
 *    Görünüm iki tarafın kademesini ve kaldıracını taşır (prototip
 *    ArenaDuel.tsx:295,315-328).
 *  · PİYASA: kuyrukta oyuncunun seçtiği (BTC · ETH · SOL) ya da sunucu
 *    rotasyonu — kuyruk etkin piyasayı verir (`queue.ts`).
 */
import { Prisma, type SkDuel } from '@prisma/client';

import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError, istemciHatasi } from '../../core/types/error';
import type { MarketId } from '../sk-cekirdek/sk.config';
import { skDegisti, skOdasi } from '../sk/sk.yayin';
import type { TerminalFiyatKaynagi } from '../sk-terminal/terminal.fiyat';
import { pozisyonDto } from '../sk-terminal/terminal.service';
import { ARENA, duelGold, duelOutcome, duelPoints, royaleMarket, type ArenaOutcome } from './arena.rules';
import { FUN_KALDIRACI } from '../sk-terminal/terminal.rules';
import { KOPUS_VOID_MS, MAC_BANKROLU_P1X, MAC_BATARYASI_GOLD, pnlYuzdesi } from './mac.rules';
import {
  acikKaldiysaDur,
  acikPozisyonlariKapat,
  canliFiyat,
  dec,
  hesapVarMi,
  iadeEt,
  kapatVeYaz,
  macSatirlari,
  odemeYap,
  oyuncuDurumu,
  p1xUsd,
  piyasaKapali,
  stakeAl,
} from './mac.service';
import { bekleyenSerileriIsle } from './m4.seri';
import { macKlavyesi, macKlavyesiHazirla, macPozisyonKlavyesi, type MacKlavyesi } from './mac.klavye';
import { dereceYaz, dereceler, duelloDeltalari } from './rating';

const bulunamadi = () => new HttpError(404, 'Duel not found', undefined, 'DUEL_NOT_FOUND');

/** Düellonun piyasası: royale rotasyonuyla aynı saat dilimi kuralı (BTC → ETH → SOL, 10 dk). */
export function duelloPiyasasi(now: Date): MarketId {
  return royaleMarket(now.getTime());
}

export type Bekleyen = { userId: string; elo: number };

/**
 * Ödeyemeyen tarafın hatası: kimliği `details.userId`de (eşleştirme döngüsü onu
 * kuyruktan düşürür). Başka oyuncunun kimliği taşıdığı için İŞARETSİZ yeniden
 * kurulur — girdi istemciye açık olsa bile gövdeye `details` gitmez (KARAR 85).
 */
export function odeyemeyenHatasi(e: HttpError, userId: string): HttpError {
  return new HttpError(e.statusCode, e.message, { ...(e.details ?? {}), userId }, e.code);
}

/** İki bekleyenden LIVE düello. Ödeyemeyen tarafın kimliği hatanın `details.userId`sindedir. */
export async function duelloKur(a: Bekleyen, b: Bekleyen, durationS: number, market: MarketId, now: Date): Promise<SkDuel> {
  const endsAt = new Date(now.getTime() + durationS * 1000);
  await Promise.all([macKlavyesiHazirla(a.userId, now), macKlavyesiHazirla(b.userId, now)]);
  const duel = await prisma.$transaction(async (tx) => {
    const [ka, kb] = [await macKlavyesi(tx, a.userId, now), await macKlavyesi(tx, b.userId, now)];
    const d = await tx.skDuel.create({
      data: {
        aUserId: a.userId, bUserId: b.userId, durationS, market, bankrollP1x: String(MAC_BANKROLU_P1X), startedAt: now, endsAt, status: 'LIVE',
        aTier: ka.tier, aPlus: ka.plus, aLeverage: ka.leverage.toFixed(2), aBatteryGold: ka.batteryGold, aKeyboardId: ka.keyboardId,
        bTier: kb.tier, bPlus: kb.plus, bLeverage: kb.leverage.toFixed(2), bBatteryGold: kb.batteryGold, bKeyboardId: kb.keyboardId,
      },
    });
    for (const [p, k] of [[a, ka], [b, kb]] as const) {
      try {
        await stakeAl(tx, p.userId, d.id, `duel ${market} ${durationS}s ${k.leverage}x`, k.batteryGold);
      } catch (e) {
        if (e instanceof HttpError) throw odeyemeyenHatasi(e, p.userId);
        throw e;
      }
    }
    return d;
  });
  await skDegisti('sk:arena', { matchId: duel.id, kind: 'matched' }, { room: skOdasi(duel.id), to: [a.userId, b.userId] }, now);
  logger.info('sk.arena.duel.matched', { duelId: duel.id, a: a.userId, b: b.userId, durationS, market });
  return duel;
}

// ── Görünüm ──────────────────────────────────────────────────────────────────
export async function duelloGorunum(uid: string, id: string, kaynak: TerminalFiyatKaynagi, now: Date) {
  await hesapVarMi(uid);
  const d = await prisma.skDuel.findUnique({ where: { id } });
  if (!d || (d.aUserId !== uid && d.bUserId !== uid)) throw bulunamadi();
  return duelloDto(uid, d, kaynak, now);
}

async function duelloDto(uid: string, d: SkDuel, kaynak: TerminalFiyatKaynagi, now: Date) {
  const benA = d.aUserId === uid;
  const [price, satirlar, dereceHaritasi, kullanicilar] = await Promise.all([
    d.status === 'LIVE' ? canliFiyat(kaynak, d.market, now.getTime()) : Promise.resolve(null),
    macSatirlari(d.id),
    dereceler([d.aUserId, d.bUserId]),
    prisma.user.findMany({ where: { id: { in: [d.aUserId, d.bUserId] } }, select: { id: true, username: true } }),
  ]);
  const ad = new Map(kullanicilar.map((u) => [u.id, u.username]));
  const bankrol = dec(d.bankrollP1x) ?? MAC_BANKROLU_P1X;
  const taraf = (userId: string, kayitliEquity: Prisma.Decimal | null) => {
    const o = oyuncuDurumu(satirlar.get(userId) ?? [], bankrol, price, now.getTime());
    // Bitmiş maçta equity defterdeki son nakittir; canlıda anlık mark.
    const equity = d.status === 'LIVE' ? o.equityP1x : (dec(kayitliEquity) ?? o.nakitP1x);
    return {
      userId,
      handle: ad.get(userId) ?? '',
      elo: dereceHaritasi.get(userId)!.elo,
      equityUsd: p1xUsd(equity),
      pnlPct: equity == null ? null : pnlYuzdesi(equity, bankrol),
      o,
    };
  };
  const a = taraf(d.aUserId, d.aEquityP1x);
  const b = taraf(d.bUserId, d.bEquityP1x);
  const ben = benA ? a : b;
  const rakip = benA ? b : a;
  const sonuc = d.status === 'DONE' && d.outcome ? sonucDto(benA, d) : null;
  return {
    id: d.id,
    status: d.status,
    market: d.market,
    durationS: d.durationS,
    bankrollUsd: bankrol / 100,
    startedAt: d.startedAt.toISOString(),
    endsAt: d.endsAt.toISOString(),
    remainingMs: Math.max(0, d.endsAt.getTime() - now.getTime()),
    live: price != null,
    you: {
      userId: ben.userId,
      handle: ben.handle,
      elo: ben.elo,
      equityUsd: ben.equityUsd,
      pnlPct: ben.pnlPct,
      cashUsd: ben.o.nakitP1x / 100,
      // Pozisyonun klavyesi maça götürülen klavye (anlık görüntü), varsayılan yuva değil.
      position: ben.o.acikSatir
        ? { ...pozisyonDto(ben.o.acikSatir, now.getTime()), keyboard: await macPozisyonKlavyesi(benA ? d.aKeyboardId : d.bKeyboardId) }
        : null,
      keyboard: klavyeDto(d, benA),
    },
    them: { userId: rakip.userId, handle: rakip.handle, elo: rakip.elo, equityUsd: rakip.equityUsd, pnlPct: rakip.pnlPct, hasPosition: rakip.o.aciklar.length > 0, keyboard: klavyeDto(d, !benA) },
    result: sonuc,
    voidReason: d.voidReason,
  };
}

/** Tarafın maça götürdüğü klavye (anlık görüntü). Eski satır: kademe null, Fun 1,0×, K1 bataryası. */
export function klavyeDto(d: SkDuel, aTarafi: boolean): MacKlavyesi {
  const tier = aTarafi ? d.aTier : d.bTier;
  const plus = aTarafi ? d.aPlus : d.bPlus;
  const leverage = dec(aTarafi ? d.aLeverage : d.bLeverage);
  const battery = aTarafi ? d.aBatteryGold : d.bBatteryGold;
  return { tier: (tier as MacKlavyesi['tier']) ?? null, plus: plus ?? null, leverage: leverage ?? FUN_KALDIRACI, batteryGold: battery ?? MAC_BATARYASI_GOLD };
}

function sonucDto(benA: boolean, d: SkDuel) {
  const o = d.outcome!;
  const kazananA = o === 'A' || o === 'FORFEIT_B';
  const beraber = o === 'DRAW';
  const outcome = beraber ? 'draw' : (kazananA === benA ? 'win' : 'loss');
  return {
    outcome,
    forfeit: o === 'FORFEIT_A' || o === 'FORFEIT_B',
    forfeitedByYou: (o === 'FORFEIT_A' && benA) || (o === 'FORFEIT_B' && !benA),
    eloDelta: (benA ? d.eloDeltaA : d.eloDeltaB) ?? 0,
    gold: (benA ? d.goldA : d.goldB) ?? 0,
    points: (benA ? d.pointsA : d.pointsB) ?? 0,
  };
}

// ── Worker tik ───────────────────────────────────────────────────────────────
export type DuelloTikSonucu = 'tick' | 'ended' | 'void' | 'waiting';

/**
 * `kopusMs`: bu piyasada son canlı tikten beri geçen süre (worker belleği).
 * Fiyat yoksa hiçbir şey yazılmaz; kopuş eşiği aşılınca VOID.
 */
export async function duelloTik(d: SkDuel, kaynak: TerminalFiyatKaynagi, now: Date, kopusMs: number): Promise<DuelloTikSonucu> {
  const price = await canliFiyat(kaynak, d.market, now.getTime());
  if (price == null) {
    if (kopusMs >= KOPUS_VOID_MS) {
      await duelloVoid(d.id, now, `MARKET_OFFLINE ${Math.round(kopusMs / 1000)}s`);
      return 'void';
    }
    return 'waiting';
  }
  if (now.getTime() >= d.endsAt.getTime()) {
    return (await duelloBitir(d.id, price, now)) ? 'ended' : 'waiting';
  }
  const satirlar = await macSatirlari(d.id);
  const bankrol = dec(d.bankrollP1x) ?? MAC_BANKROLU_P1X;
  const a = oyuncuDurumu(satirlar.get(d.aUserId) ?? [], bankrol, price, now.getTime());
  const b = oyuncuDurumu(satirlar.get(d.bUserId) ?? [], bankrol, price, now.getTime());
  await prisma.skDuel.updateMany({
    where: { id: d.id, status: 'LIVE' },
    data: { aEquityP1x: a.equityP1x == null ? undefined : a.equityP1x.toFixed(6), bEquityP1x: b.equityP1x == null ? undefined : b.equityP1x.toFixed(6) },
  });
  await skDegisti('sk:arena', { matchId: d.id, kind: 'tick' }, { room: skOdasi(d.id) }, now);
  return 'tick';
}

class SonucYazilmis extends Error {}

/** Sonuç; başka yol önce yazdıysa `null`. `forfeit`: pes eden taraf. */
export async function duelloBitir(id: string, price: number, now: Date, forfeit: 'A' | 'B' | null = null): Promise<SkDuel | null> {
  const on = await prisma.skDuel.findUnique({ where: { id } });
  if (!on || on.status !== 'LIVE') return null;
  const bankrol = dec(on.bankrollP1x) ?? MAC_BANKROLU_P1X;
  try {
    // Açık pozisyonlar tik fiyatından kapanır — kendi transaction'larında, koşullu (yarışı kaybetmek sağlıklıdır).
    // Arada açılan emir sonuç kilidinde yakalanır → yeniden kapat ve dene (`kapatVeYaz`).
    const sonuc = await kapatVeYaz(id, () => acikPozisyonlariKapat(id, price, now), () => prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "SkDuel" WHERE "id" = ${id} FOR UPDATE`;
      const d = await tx.skDuel.findUnique({ where: { id } });
      if (!d || d.status !== 'LIVE') throw new SonucYazilmis();
      await acikKaldiysaDur(tx, id);
      const satirlar = await tx.activeMission.findMany({ where: { matchId: id }, select: { userId: true, status: true, baseEnergy: true, payoutP1x: true } });
      const nakitA = oyuncuNakdi(satirlar, d.aUserId, bankrol);
      const nakitB = oyuncuNakdi(satirlar, d.bUserId, bankrol);
      const pctA = pnlYuzdesi(nakitA, bankrol);
      const pctB = pnlYuzdesi(nakitB, bankrol);
      const outcomeA: ArenaOutcome = forfeit === 'A' ? 0 : forfeit === 'B' ? 1 : duelOutcome(pctA, pctB);
      const outcomeB: ArenaOutcome = outcomeA === 0.5 ? 0.5 : outcomeA === 1 ? 0 : 1;
      const [dA0, dB0] = await Promise.all([dereceOku(tx, d.aUserId), dereceOku(tx, d.bUserId)]);
      const { dA, dB } = duelloDeltalari(dA0, dB0, outcomeA);
      const goldA = forfeit === 'A' ? 0 : duelGold(outcomeA);
      const goldB = forfeit === 'B' ? 0 : duelGold(outcomeB);
      const pointsA = forfeit === 'A' ? 0 : duelPoints(outcomeA, dA0, dB0);
      const pointsB = forfeit === 'B' ? 0 : duelPoints(outcomeB, dB0, dA0);
      const w = await tx.skDuel.updateMany({
        where: { id, status: 'LIVE' },
        data: {
          status: 'DONE',
          outcome: forfeit === 'A' ? 'FORFEIT_A' : forfeit === 'B' ? 'FORFEIT_B' : outcomeA === 1 ? 'A' : outcomeA === 0 ? 'B' : 'DRAW',
          aEquityP1x: nakitA.toFixed(6),
          bEquityP1x: nakitB.toFixed(6),
          eloDeltaA: dA,
          eloDeltaB: dB,
          goldA,
          goldB,
          pointsA,
          pointsB,
          idempotency: `sk-arena-result:${id}`,
        },
      });
      if (w.count === 0) throw new SonucYazilmis();
      await dereceYaz(tx, d.aUserId, dA, outcomeA);
      await dereceYaz(tx, d.bUserId, dB, outcomeB);
      await odemeYap(tx, d.aUserId, id, nakitA, goldA, `duel ${d.market} ${outcomeA === 1 ? 'win' : outcomeA === 0 ? 'loss' : 'draw'}`);
      await odemeYap(tx, d.bUserId, id, nakitB, goldB, `duel ${d.market} ${outcomeB === 1 ? 'win' : outcomeB === 0 ? 'loss' : 'draw'}`);
      return tx.skDuel.findUniqueOrThrow({ where: { id } });
    }));
    await skDegisti('sk:arena', { matchId: id, kind: 'ended' }, { room: skOdasi(id), to: [sonuc.aUserId, sonuc.bUserId] }, now);
    logger.info('sk.arena.duel.ended', { duelId: id, outcome: sonuc.outcome, eloDeltaA: sonuc.eloDeltaA, eloDeltaB: sonuc.eloDeltaB });
    return sonuc;
  } catch (e) {
    if (e instanceof SonucYazilmis) return null;
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return null; // idempotency tekil: başka yol yazdı
    throw e;
  }
}

function oyuncuNakdi(satirlar: Array<{ userId: string; status: string; baseEnergy: Prisma.Decimal; payoutP1x: Prisma.Decimal | null }>, uid: string, bankrol: number): number {
  return oyuncuDurumu(satirlar.filter((s) => s.userId === uid) as never, bankrol, null, 0).nakitP1x;
}

async function dereceOku(tx: Prisma.TransactionClient, uid: string): Promise<number> {
  const r = await tx.skArenaRating.findUnique({ where: { userId: uid }, select: { elo: true } });
  return r?.elo ?? ARENA.eloStart;
}

/** VOID: bankrol + batarya iki tarafa geri; maç satırları kayıt olarak kalır. */
export async function duelloVoid(id: string, now: Date, sebep: string): Promise<boolean> {
  const yazildi = await prisma.$transaction(async (tx) => {
    const d = await tx.skDuel.findUnique({ where: { id } });
    if (!d || d.status !== 'LIVE') return null;
    const w = await tx.skDuel.updateMany({ where: { id, status: 'LIVE' }, data: { status: 'VOID', voidReason: sebep.slice(0, 120), idempotency: `sk-arena-result:${id}` } });
    if (w.count === 0) return null;
    await iadeEt(tx, d.aUserId, id, `duel void: ${sebep}`, d.aBatteryGold);
    await iadeEt(tx, d.bUserId, id, `duel void: ${sebep}`, d.bBatteryGold);
    return d;
  });
  if (!yazildi) return false;
  await skDegisti('sk:arena', { matchId: id, kind: 'ended' }, { room: skOdasi(id), to: [yazildi.aUserId, yazildi.bUserId] }, now);
  logger.warn('sk.arena.duel.void', { duelId: id, sebep });
  return true;
}

// ── POST /duel/:id/forfeit ───────────────────────────────────────────────────
export async function pesEt(uid: string, id: string, kaynak: TerminalFiyatKaynagi, now: Date) {
  await hesapVarMi(uid);
  const d = await prisma.skDuel.findUnique({ where: { id } });
  if (!d || (d.aUserId !== uid && d.bUserId !== uid)) throw bulunamadi();
  if (d.status !== 'LIVE') throw istemciHatasi(409, 'The duel is already over', { status: d.status }, 'DUEL_OVER');
  const price = await canliFiyat(kaynak, d.market, now.getTime());
  if (price == null) throw piyasaKapali(d.market); // açık pozisyonlar tik fiyatı ister; maç açık kalır
  const sonuc = await duelloBitir(id, price, now, d.aUserId === uid ? 'A' : 'B');
  await bekleyenSerileriIsle(); // S5-c': ödemenin seri işi yanıt dönmeden biter
  return duelloDto(uid, sonuc ?? (await prisma.skDuel.findUniqueOrThrow({ where: { id } })), kaynak, now);
}

/** Oyuncunun canlı düellosu (varsa). */
export async function canliDuello(uid: string): Promise<SkDuel | null> {
  return prisma.skDuel.findFirst({ where: { status: 'LIVE', OR: [{ aUserId: uid }, { bUserId: uid }] } });
}

export async function duelloGecmisi(uid: string, limit = 20) {
  const rows = await prisma.skDuel.findMany({
    where: { status: { in: ['DONE', 'VOID'] }, OR: [{ aUserId: uid }, { bUserId: uid }] },
    orderBy: { endsAt: 'desc' },
    take: limit,
  });
  const bankrol = (d: SkDuel) => dec(d.bankrollP1x) ?? MAC_BANKROLU_P1X;
  return rows.map((d) => {
    const benA = d.aUserId === uid;
    const ben = dec(benA ? d.aEquityP1x : d.bEquityP1x);
    const o = dec(benA ? d.bEquityP1x : d.aEquityP1x);
    return {
      id: d.id,
      status: d.status,
      market: d.market,
      durationS: d.durationS,
      endsAt: d.endsAt.toISOString(),
      youPct: ben == null ? null : pnlYuzdesi(ben, bankrol(d)),
      themPct: o == null ? null : pnlYuzdesi(o, bankrol(d)),
      opponentId: benA ? d.bUserId : d.aUserId,
      result: d.status === 'DONE' && d.outcome ? sonucDto(benA, d) : null,
      voidReason: d.voidReason,
    };
  });
}
