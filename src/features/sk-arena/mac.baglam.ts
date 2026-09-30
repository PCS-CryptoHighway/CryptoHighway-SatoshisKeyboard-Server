/**
 * Maç bağlamı — terminalin `matchId` köprüsü (M4 · S5-c, 2026-09-29; not §3.1 · §4.1)
 *
 * `sk-terminal` `POST /positions` gövdesinde `matchId` gelince pozisyon
 * CÜZDANDAN DEĞİL maç bankrolundan açılır. Terminal maçın ne olduğunu
 * bilmez; bu dosya kimliği üç tabloda arar (`SkDuel` · `SkRoyaleSeat` ·
 * `SkFocusSession` — S5-a odak seansı da aynı köprüyü okur) ve bağlamı
 * döner. Bulunamayan / bitmiş / oyuncunun olmayan maç → 404 `MATCH_NOT_FOUND`
 * (başkasının maçına pozisyon açılamaz; 403 maçın varlığını ilan ederdi).
 *
 * ⚠ Yalnız `prisma` + saf kural: `duel.ts`/`royale.ts` buradan ithal
 *   ETMEZ, terminal servisi eder — döngü doğmaz.
 */
import type { Prisma } from '@prisma/client';

import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import { sayi } from '../sk-terminal/p1x';
import { nakitP1x, type MacSatiri } from './mac.rules';

export type MacBaglami = {
  context: 'DUEL' | 'ROYALE' | 'FOCUS';
  matchId: string;
  market: string;
  bankrollP1x: number;
  endsAt: Date | null;
};

const macYok = () => new HttpError(404, 'Match not found', undefined, 'MATCH_NOT_FOUND');
const macBitti = () => new HttpError(409, 'The match is over', undefined, 'MATCH_OVER');

/** Oyuncunun `matchId` maçındaki CANLI bağlamı; yoksa 404, bittiyse 409. */
export async function macBaglami(uid: string, matchId: string, now: Date): Promise<MacBaglami> {
  const duel = await prisma.skDuel.findUnique({ where: { id: matchId } });
  if (duel) {
    if (duel.aUserId !== uid && duel.bUserId !== uid) throw macYok();
    if (duel.status !== 'LIVE' || now.getTime() >= duel.endsAt.getTime()) throw macBitti();
    return { context: 'DUEL', matchId, market: duel.market, bankrollP1x: sayi(duel.bankrollP1x) ?? 0, endsAt: duel.endsAt };
  }
  const koltuk = await prisma.skRoyaleSeat.findUnique({
    where: { royaleId_userId: { royaleId: matchId, userId: uid } },
    include: { royale: true },
  });
  if (koltuk) {
    if (koltuk.royale.status !== 'LIVE' || koltuk.outAt != null) throw macBitti();
    return { context: 'ROYALE', matchId, market: koltuk.royale.market, bankrollP1x: sayi(koltuk.royale.bankrollP1x) ?? 0, endsAt: null };
  }
  const odak = await prisma.skFocusSession.findUnique({ where: { id: matchId } });
  if (odak) {
    if (odak.userId !== uid) throw macYok();
    if (odak.status !== 'OPEN' || now.getTime() >= odak.endsAt.getTime()) throw macBitti();
    return { context: 'FOCUS', matchId, market: odak.market, bankrollP1x: sayi(odak.bankrollP1x) ?? 0, endsAt: odak.endsAt };
  }
  throw macYok();
}

/**
 * Açılış transaction'ının maç kapısı (yarış onarımı, 2026-09-30).
 *
 * `macBaglami` transaction DIŞINDA okur; bitiş (vade, erken bitiş, equity
 * < 1 $, pes etme, elenme) arada gelirse bitmiş maça pozisyon açılırdı.
 * Burada maç satırı `FOR SHARE` ile kilitlenir ve durum kilidin altında
 * YENİDEN okunur: bitiş yolları aynı satırı `FOR UPDATE` alır, iki yol
 * sıraya girer. Bitmişse 409 `MATCH_OVER`. Kilit sırası maç satırı →
 * `MemoryCore` (bitişin ödemesiyle aynı sıra; kilitlenme doğmaz).
 */
export async function macKilidi(tx: Prisma.TransactionClient, uid: string, mac: MacBaglami, now: Date): Promise<void> {
  const t = now.getTime();
  if (mac.context === 'DUEL') {
    await tx.$queryRaw`SELECT 1 FROM "SkDuel" WHERE "id" = ${mac.matchId} FOR SHARE`;
    const d = await tx.skDuel.findUnique({ where: { id: mac.matchId }, select: { status: true, endsAt: true } });
    if (!d || d.status !== 'LIVE' || t >= d.endsAt.getTime()) throw macBitti();
    return;
  }
  if (mac.context === 'ROYALE') {
    await tx.$queryRaw`SELECT 1 FROM "SkRoyale" WHERE "id" = ${mac.matchId} FOR SHARE`;
    const k = await tx.skRoyaleSeat.findUnique({
      where: { royaleId_userId: { royaleId: mac.matchId, userId: uid } },
      select: { outAt: true, royale: { select: { status: true } } },
    });
    if (!k || k.royale.status !== 'LIVE' || k.outAt != null) throw macBitti();
    return;
  }
  await tx.$queryRaw`SELECT 1 FROM "SkFocusSession" WHERE "id" = ${mac.matchId} FOR SHARE`;
  const s = await tx.skFocusSession.findUnique({ where: { id: mac.matchId }, select: { status: true, endsAt: true } });
  if (!s || s.status !== 'OPEN' || t >= s.endsAt.getTime()) throw macBitti();
}

/** Oyuncunun bu maçtaki nakdi (transaction içinde; açılış bu kilit altında okur). */
export async function macNakdi(tx: Prisma.TransactionClient, uid: string, matchId: string, bankrollP1x: number): Promise<number> {
  const satirlar: MacSatiri[] = await tx.activeMission.findMany({
    where: { matchId, userId: uid },
    select: { status: true, baseEnergy: true, payoutP1x: true },
  });
  return nakitP1x(bankrollP1x, satirlar);
}
