/**
 * Odak seansı ↔ `sk-terminal` köprüsü (M4 · S5-a, 2026-09-29; S5-f birleşimi)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * LSA pozisyonları AYRI bir emir motorunda açılmaz: `sk-terminal`
 * `POST /sk/terminal/positions` + `matchId` (not §4.1 "emirler"), satır
 * `ActiveMission(matchContext=FOCUS, matchId=<SkFocusSession.id>)`, teminat
 * maç nakdinden düşer, kapanış ödemesi maç nakdine yazılır (not §3.1;
 * S5-c `sk-arena/mac.baglam.ts` FOCUS'u da tanır). Nakit S5-c'nin TEK
 * formülüdür: `bankrol − Σ teminat + Σ ödeme` (`mac.rules.nakitP1x`);
 * `SkFocusSession.bankrollP1x` giriş bankrolü olarak SABİT kalır.
 * Odak bitişi terminalden yalnız şu dördünü ister (nakdi servis doğrudan
 * `macNakdi`den okur):
 *
 *   kapanmislar(id)          — kapanmış FOCUS pozisyonları, kapanış sırasıyla
 *   equityP1x(s, now)        — nakit + açık pozisyonların işaret değeri (fiyat yoksa null)
 *   acikKapat(s, now)        — açık FOCUS pozisyonlarını canlı tikten terminalin
 *                              TEK kapanış yoluyla kapatır (fiyat yoksa false)
 *   acikIptal(s, now)        — fiyat ≥ 60 s yoksa (VOID yolu): satırlara dokunmaz;
 *                              açıklar ilk canlı tikte arena worker süpürmesiyle
 *                              kapanır, ödeme yok (S5-c VOID emsali)
 *
 * Testler aynı arayüzü enjekte edebilir; üretim `varsayilanKopru`dur.
 */
import type { Prisma, SkFocusSession } from '@prisma/client';

import prisma from '../../core/config/db';
import { macNakdi } from '../sk-arena/mac.baglam';
import { equityP1x as macEquityP1x } from '../sk-arena/mac.rules';
import { acikPozisyonlariKapat } from '../sk-arena/mac.service';
import type { MarketId } from '../sk-cekirdek/sk.config';
import { satirdanKapanis, satirdanPozisyon, type KapanmisSatir, type TerminalSatiri } from '../sk-terminal/terminal.adapter';
import type { TerminalFiyatKaynagi } from '../sk-terminal/terminal.fiyat';
import type { FocusTrade } from './focus.rules';

export interface OdakTerminalKoprusu {
  kapanmislar(sessionId: string): Promise<FocusTrade[]>;
  equityP1x(s: SkFocusSession, now: Date): Promise<number | null>;
  acikKapat(s: SkFocusSession, now: Date): Promise<boolean>;
  acikIptal(s: SkFocusSession, now: Date): Promise<void>;
}

/** Seansın maç nakdi (P1X): S5-c'nin tek formülü; `tx` verilirse o kilidin altında okunur. */
export const odakNakdi = (s: Pick<SkFocusSession, 'id' | 'userId' | 'bankrollP1x'>, tx?: Prisma.TransactionClient): Promise<number> =>
  macNakdi(tx ?? (prisma as unknown as Prisma.TransactionClient), s.userId, s.id, Number(s.bankrollP1x));

const acikSatirlar = (sessionId: string) =>
  prisma.activeMission.findMany({ where: { matchContext: 'FOCUS', matchId: sessionId, status: 'OPEN' } });

export function varsayilanKopru(kaynak: TerminalFiyatKaynagi): OdakTerminalKoprusu {
  return {
    async kapanmislar(sessionId) {
      const satirlar = await prisma.activeMission.findMany({
        where: { matchContext: 'FOCUS', matchId: sessionId, status: 'CLOSED', rulesVersion: 'SK_1' },
        orderBy: { closedAt: 'asc' },
      });
      return satirlar.map((r) => {
        const { d } = satirdanKapanis(r as unknown as KapanmisSatir);
        return { closedAt: d.closedAt, pnlNetUsd: d.payout - d.margin };
      });
    },
    async equityP1x(s, now) {
      const aciklar = (await acikSatirlar(s.id)).map((r) => satirdanPozisyon(r as unknown as TerminalSatiri));
      const f = aciklar.length ? await kaynak.olc(s.market as MarketId, now.getTime()) : null;
      return macEquityP1x(await odakNakdi(s), aciklar, f?.price ?? null, now.getTime());
    },
    async acikKapat(s, now) {
      if ((await acikSatirlar(s.id)).length === 0) return true;
      const f = await kaynak.olc(s.market as MarketId, now.getTime());
      if (!f) return false;
      await acikPozisyonlariKapat(s.id, f.price, now);
      return (await acikSatirlar(s.id)).length === 0;
    },
    async acikIptal() {
      // VOID: sonuç uydurulmaz; açıklar arena worker'ın VOID süpürmesinde kapanır (ödemesiz).
    },
  };
}
