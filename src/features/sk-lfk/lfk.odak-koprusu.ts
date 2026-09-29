/**
 * Odak seansı ↔ `sk-terminal` köprüsü (M4 · S5-a, 2026-09-29)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * LSA pozisyonları AYRI bir emir motorunda açılmaz: `sk-terminal`
 * `POST /sk/terminal/positions` + `matchId` (not §4.1 "emirler"), satır
 * `ActiveMission(matchContext=FOCUS, matchId=<SkFocusSession.id>)`, teminat
 * maç bankrolundan (`SkFocusSession.bankrollP1x`) düşer, kapanış oraya yazar
 * (not §3.1). O köprü **S5-c**'nin tek dokunuşudur (`positions` `matchId`
 * dalı); bu tabanda YOK. Odak bitişi terminalden yalnız şu dördünü ister:
 *
 *   kapanmislar(id)          — kapanmış FOCUS pozisyonları, kapanış sırasıyla
 *   equityP1x(s, now)        — bankrol + açık pozisyonların işaret değeri (fiyat yoksa null)
 *   acikKapat(s, now)        — açık FOCUS pozisyonlarını canlı tikten kapatır (fiyat yoksa false)
 *   acikIptal(s, now)        — fiyat ≥ 60 s yoksa: açıkları giriş değerinden iptal (VOID yolu)
 *
 * `varsayilanKopru` bugünün GERÇEĞİdir: satırları okur; açık FOCUS satırı
 * varken kapatmayı İSTEMEZ (köprü yokken böyle satır doğamaz — doğarsa
 * uydurma kapanış yerine 409 `FOCUS_BRIDGE_MISSING`, seans açık kalır).
 * S5-c birleşince `acikKapat`/`acikIptal` onun `matchId` kapanışına bağlanır
 * (DURUM › devir). Testler köprüyü enjekte eder (stub; DURUM'da yazılı).
 */
import { SkFocusSession } from '@prisma/client';

import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import { markPosition } from '../sk-piyasa/perps.rules';
import { satirdanKapanis, satirdanPozisyon, type KapanmisSatir, type TerminalSatiri } from '../sk-terminal/terminal.adapter';
import type { TerminalFiyatKaynagi } from '../sk-terminal/terminal.fiyat';
import { usdToP1x } from '../sk-terminal/p1x';
import type { FocusTrade } from './focus.rules';

export interface OdakTerminalKoprusu {
  kapanmislar(sessionId: string): Promise<FocusTrade[]>;
  equityP1x(s: SkFocusSession, now: Date): Promise<number | null>;
  acikKapat(s: SkFocusSession, now: Date): Promise<boolean>;
  acikIptal(s: SkFocusSession, now: Date): Promise<void>;
}

const acikSatirlar = (sessionId: string) =>
  prisma.activeMission.findMany({ where: { matchContext: 'FOCUS', matchId: sessionId, status: 'OPEN' } });

const kopruYok = (sessionId: string) =>
  new HttpError(409, 'Focus positions cannot be closed before the sk-terminal matchId bridge lands', { sessionId }, 'FOCUS_BRIDGE_MISSING');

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
      let toplam = Number(s.bankrollP1x);
      for (const r of await acikSatirlar(s.id)) {
        const p = satirdanPozisyon(r as unknown as TerminalSatiri);
        const f = await kaynak.olc(p.marketId, now.getTime());
        if (!f) return null;
        toplam += usdToP1x(Math.max(0, markPosition(p, f.price, now.getTime()).equity));
      }
      return toplam;
    },
    async acikKapat(s) {
      if ((await acikSatirlar(s.id)).length > 0) throw kopruYok(s.id);
      return true;
    },
    async acikIptal(s) {
      if ((await acikSatirlar(s.id)).length > 0) throw kopruYok(s.id);
    },
  };
}
