/**
 * Maçların ortak para ve defter yolu (M4 · S5-c, 2026-09-29; not §3.1 · §3.5 · §9 D7)
 *
 *  · STAKE / PAYOUT / REFUND üç mutasyon, anahtarlar `economy.service` tür
 *    yorumundaki gibi: `sk-arena-stake:<matchId>:<uid>` ·
 *    `sk-arena-payout:<matchId>:<uid>` · `sk-arena-refund:<matchId>:<uid>`.
 *    Aynı anahtar ikinci kez ödemez (`applyMutationTx` sahiplenmesi).
 *  · Batarya (gold) stake ile AYNI transaction'da; yetersizse 409
 *    `NO_BATTERY`, para yetmezse 402 `NO_FUNDS` — terminalle aynı kodlar.
 *  · Equity maç satırlarından + canlı fiyattan; fiyat yoksa açık pozisyonlu
 *    oyuncunun equity'si `null` (uydurulmaz).
 *  · Zorla kapanış terminalin TEK kapanış yolundan (`pozisyonuKapat`):
 *    formül, imza ve `activeMissions:change` yayını aynıdır.
 *  · S5-c' (2026-10-02): batarya çağırandan gelebilir (düello: kuşanılmış
 *    klavyenin kaldıracı, `mac.klavye`); verilmezse K1 sabiti (royale).
 *    Ödeme İLK kez yazılınca (`replayed: false`) aynı transaction'da royale
 *    kürsü kozmetiği basılır (`m4.kozmetik`) ve tek Daily Streak işi commit
 *    sonrası için kuyruğa yazılır (`m4.seri`; worker tur sonunda / pes etme
 *    ucunda işlenir) — düello ve royale aynı yoldan geçer.
 */
import { Prisma, type ActiveMission } from '@prisma/client';

import prisma from '../../core/config/db';
import { HttpError, istemciHatasi } from '../../core/types/error';
import { applyMutationTx } from '../memoryCore/economy.service';
import { consumeUserItemByCode } from '../user/item/user.item.service';
import type { MarketId } from '../sk-cekirdek/sk.config';
import { sayi } from '../sk-terminal/p1x';
import { satirdanPozisyon } from '../sk-terminal/terminal.adapter';
import { TAZE_MS, type TerminalFiyatKaynagi } from '../sk-terminal/terminal.fiyat';
import { pozisyonuKapat } from '../sk-terminal/terminal.service';
import type { Position } from '../sk-piyasa/perps.rules';
import { royaleKursuBas } from './m4.kozmetik';
import { seriyiCommitSonrasinaBirak } from './m4.seri';
import { MAC_BANKROLU_P1X, MAC_BATARYASI_GOLD, equityP1x, macFiyatHukmu, macIadesi, nakitP1x } from './mac.rules';

type Tx = Prisma.TransactionClient;

export const piyasaKapali = (m: string) =>
  istemciHatasi(409, `Live ${m} price is not available`, { marketId: m }, 'MARKET_OFFLINE');

export async function hesapVarMi(uid: string): Promise<void> {
  const u = await prisma.user.findUnique({ where: { id: uid }, select: { id: true } });
  if (!u) throw new HttpError(409, 'Create the account before playing', undefined, 'ACCOUNT_REQUIRED');
}

/** Batarya + bankrol, tek transaction (çağıran `tx` açar). `batteryGold` verilmezse K1 sabiti (Standard 1,0×). */
export async function stakeAl(tx: Tx, uid: string, matchId: string, aciklama: string, batteryGold: number = MAC_BATARYASI_GOLD): Promise<void> {
  try {
    await consumeUserItemByCode(tx, uid, 'GOLD', batteryGold);
  } catch (e) {
    if (e instanceof HttpError && (e.code === 'INSUFFICIENT_GOLD' || e.statusCode === 404)) {
      throw istemciHatasi(409, `Not enough gold to load the battery (${batteryGold})`, { gold: batteryGold }, 'NO_BATTERY');
    }
    throw e;
  }
  try {
    await applyMutationTx(tx, {
      userId: uid,
      kind: 'SK_ARENA_STAKE',
      source: 'GAMEPLAY',
      deltaP1x: -MAC_BANKROLU_P1X,
      idempotencyKey: `sk-arena-stake:${matchId}:${uid}`,
      refId: matchId,
      pool: 'MAIN',
      description: `SK arena stake ${aciklama} $${MAC_BANKROLU_P1X / 100} (battery ${batteryGold} gold)`,
    });
  } catch (e) {
    if (e instanceof HttpError && e.code === 'INSUFFICIENT_USD') {
      throw istemciHatasi(402, 'Not enough virtual dollars for the match stake', { usd: MAC_BANKROLU_P1X / 100 }, 'NO_FUNDS');
    }
    throw e;
  }
}

/** İptal / VOID: bankrol ve ÖDENEN batarya geri (`batteryGold` verilmezse K1 sabiti). */
export async function iadeEt(tx: Tx, uid: string, matchId: string, sebep: string, batteryGold?: number | null): Promise<void> {
  const iade = macIadesi();
  await applyMutationTx(tx, {
    userId: uid,
    kind: 'SK_ARENA_REFUND',
    source: 'GAMEPLAY',
    deltaP1x: iade.p1x,
    deltaGold: batteryGold ?? iade.gold,
    idempotencyKey: `sk-arena-refund:${matchId}:${uid}`,
    refId: matchId,
    pool: 'MAIN',
    description: `SK arena refund ${sebep}`,
  });
}

export const ODEME_ANAHTARI = (matchId: string, uid: string) => `sk-arena-payout:${matchId}:${uid}`;

/**
 * Sonuç: kalan nakit MAIN'e + ödül gold'u. İlk yazımda (replay değil):
 * royale kürsü kozmetiği aynı transaction'da basılır (düelloda koltuk yok →
 * iş yok) ve tek Daily Streak commit sonrasına bırakılır.
 */
export async function odemeYap(tx: Tx, uid: string, matchId: string, nakit: number, gold: number, aciklama: string): Promise<void> {
  const p1x = Math.max(0, Math.round(nakit));
  const anahtar = ODEME_ANAHTARI(matchId, uid);
  const { replayed } = await applyMutationTx(tx, {
    userId: uid,
    kind: 'SK_ARENA_PAYOUT',
    source: 'GAMEPLAY',
    deltaP1x: p1x,
    deltaGold: Math.max(0, gold),
    idempotencyKey: anahtar,
    refId: matchId,
    pool: 'MAIN',
    description: `SK arena payout ${aciklama} $${p1x / 100} + ${gold} gold`,
  });
  if (replayed) return;
  await royaleKursuBas(tx, matchId, uid);
  await seriyiCommitSonrasinaBirak(tx, uid, anahtar);
}

// ── Defter okumaları ─────────────────────────────────────────────────────────
export type OyuncuDurumu = { nakitP1x: number; equityP1x: number | null; aciklar: Position[]; acikSatir: ActiveMission | null };

export async function macSatirlari(matchId: string): Promise<Map<string, ActiveMission[]>> {
  const rows = await prisma.activeMission.findMany({ where: { matchId }, orderBy: { openedAt: 'asc' } });
  const m = new Map<string, ActiveMission[]>();
  for (const r of rows) m.set(r.userId, [...(m.get(r.userId) ?? []), r]);
  return m;
}

export function oyuncuDurumu(satirlar: readonly ActiveMission[], bankrollP1x: number, price: number | null, now: number): OyuncuDurumu {
  const nakit = nakitP1x(bankrollP1x, satirlar);
  const acikSatirlar = satirlar.filter((r) => r.status === 'OPEN');
  const aciklar = acikSatirlar.map((r) => satirdanPozisyon(r));
  return { nakitP1x: nakit, equityP1x: equityP1x(nakit, aciklar, price, now), aciklar, acikSatir: acikSatirlar[0] ?? null };
}

/** Maçın açık pozisyonlarını tik fiyatından zorla kapatır (terminalin tek yolu; yarışı kaybetmek sağlıklıdır). */
export async function acikPozisyonlariKapat(matchId: string, price: number, now: Date, userIds?: readonly string[]): Promise<number> {
  const aciklar = await prisma.activeMission.findMany({
    where: { matchId, status: 'OPEN', ...(userIds ? { userId: { in: [...userIds] } } : {}) },
    select: { id: true },
  });
  let kapanan = 0;
  for (const r of aciklar) if (await pozisyonuKapat(r.id, price, now, 'manual')) kapanan += 1;
  return kapanan;
}

// ── Bitiş yarışı (onarım 2026-09-30) ─────────────────────────────────────────
/**
 * Bitiş, açıkları kendi transaction'larında kapatır, SONRA sonucu yazar.
 * Arada gelen emir (kapıyı bitişten önce geçmiş) yeni açık doğurabilir.
 * Sonucu yazan transaction maç satırını `FOR UPDATE` kilitledikten sonra
 * `acikKaldiysaDur` çağırır: açık varsa `AcikPozisyonKaldi` → transaction
 * geri alınır, bitiş açıkları yeniden kapatıp dener (`kapatVeYaz`). Kilit
 * alındıktan sonra yeni açılış olamaz (`macKilidi` aynı satırı bekler).
 */
export class AcikPozisyonKaldi extends Error {}
export const MAC_BITIS_DENEME = 3;

export const macMesgul = (matchId: string) =>
  new HttpError(409, 'A position was opened while the match was ending; try again', { matchId }, 'MATCH_BUSY');

export async function acikKaldiysaDur(tx: Tx, matchId: string, userIds?: readonly string[]): Promise<void> {
  const n = await tx.activeMission.count({ where: { matchId, status: 'OPEN', ...(userIds ? { userId: { in: [...userIds] } } : {}) } });
  if (n > 0) throw new AcikPozisyonKaldi();
}

/** `kapat` → `yaz`; `yaz` açık bulursa baştan (en çok `MAC_BITIS_DENEME`, sonra 409 `MATCH_BUSY`). */
export async function kapatVeYaz<T>(matchId: string, kapat: () => Promise<unknown>, yaz: () => Promise<T>): Promise<T> {
  for (let deneme = 1; ; deneme++) {
    await kapat();
    try {
      return await yaz();
    } catch (e) {
      if (!(e instanceof AcikPozisyonKaldi)) throw e;
      if (deneme >= MAC_BITIS_DENEME) throw macMesgul(matchId);
    }
  }
}

export async function canliFiyat(kaynak: TerminalFiyatKaynagi, market: string, now: number): Promise<number | null> {
  const h = macFiyatHukmu(await kaynak.olc(market as MarketId, now), now, TAZE_MS);
  return h.durum === 'CANLI' ? h.price : null;
}

/** Oyuncu başka bir maçta / kuyrukta mı (bir oyuncu bir maç). */
export async function mesgulMu(uid: string): Promise<{ queue: boolean; duelId: string | null; royaleId: string | null }> {
  const [q, duel, koltuk] = await Promise.all([
    prisma.skArenaQueue.findUnique({ where: { userId: uid }, select: { userId: true } }),
    prisma.skDuel.findFirst({ where: { status: 'LIVE', OR: [{ aUserId: uid }, { bUserId: uid }] }, select: { id: true } }),
    prisma.skRoyaleSeat.findFirst({
      where: { userId: uid, outAt: null, royale: { status: { in: ['LOBBY', 'LIVE'] } } },
      select: { royaleId: true },
    }),
  ]);
  return { queue: Boolean(q), duelId: duel?.id ?? null, royaleId: koltuk?.royaleId ?? null };
}

export function mesgulHatasi(m: { queue: boolean; duelId: string | null; royaleId: string | null }): HttpError {
  return istemciHatasi(409, 'You are already in the arena', { queue: m.queue, duelId: m.duelId, royaleId: m.royaleId }, 'ARENA_BUSY');
}

export const p1xUsd = (p: number | null | undefined): number | null => (p == null ? null : Math.round(p) / 100);
export const dec = (x: Prisma.Decimal | null | undefined): number | null => sayi(x);
