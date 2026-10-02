/**
 * Deneme bitince açık pozisyon kapanır — `trial-ended` (S2-b', 2026-10-01)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Prototip `store/engine.ts:203-230`: ilk 30 dakika (ya da rehberin 5 dk'lık
 * replay'i) bittiğinde deneme klavyesinde açık duran pozisyon `trial-ended`
 * sebebiyle kapanır, kayıt imzalanır (`TradeHistory.tsx:17` "trial ended").
 * Server DURUM :888 bu işi terminale bırakmıştı ("EMBER anında açık
 * pozisyonun kapanışı terminalin işi").
 *
 * KURAL (saf, `terminal.rules` › `denemeKapanisAni`): kapanış fiyatı deneme
 * BİTTİĞİ ANIN tikidir, kapanış saati o andır — kim ne zaman işlerse işlesin
 * (gözcü 2 sn içinde ya da oyuncunun bir okuması) sonuç aynı; strike
 * zamanlayıcısıyla aynı ilke. O an besleme kapalıydıysa ilk canlı fiyat
 * beklenir (prototip `waiting`), saat o an olur; ikisi de yoksa pozisyon
 * AÇIK kalır ve sonraki tur dener. Yedek fiyat YOK. Kapanış tek yoldan:
 * `pozisyonuKapat` (manuel uçla aynı ödeme, aynı imza, aynı WS karnesi).
 *
 * ÇAĞIRANLAR: (1) `trialIsle` EMBER yazdıktan sonra (oyuncunun her deneme /
 * rehber / terminal okuması) — `deneme.service` bu dosyayı çağrı anında
 * yükler (döngüsel ithal yok); (2) terminal gözcüsü (`terminal.gozcu` ›
 * `denemeTara`, 2 sn'lik nabız) — oyuncu hiç dönmese de pozisyon bitişte
 * kapanır.
 */
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import type { MarketId } from '../sk-cekirdek/sk.config';
import { terminalFiyatKaynagi, type TerminalFiyatKaynagi } from './terminal.fiyat';
import { denemeKapanisAni } from './terminal.rules';
import { pozisyonuKapat } from './terminal.service';

const varsayilanKaynak = terminalFiyatKaynagi();

/** Deneme klavyesinin bitişi geçmiş açık SK_1 pozisyonları (maç dışı). `uid` verilirse yalnız onun. */
async function bitenler(now: Date, uid?: string, ids?: string[]) {
  return prisma.activeMission.findMany({
    where: {
      ...(uid ? { userId: uid } : {}),
      ...(ids ? { id: { in: ids } } : {}),
      rulesVersion: 'SK_1',
      status: 'OPEN',
      matchId: null,
      skKeyboard: { is: { trialEndsAt: { not: null, lte: now } } },
    },
    select: { id: true, symbol: true, openedAt: true, skKeyboard: { select: { trialEndsAt: true } } },
  });
}

/**
 * Tek pozisyon: bitiş anının tikiyle (yoksa ilk canlı tikle) `trial-ended`.
 * Kapandıysa satır, fiyat yoksa ya da başka yol önce kapattıysa null.
 */
export async function denemesiBitenPozisyonuKapat(
  r: { id: string; symbol: string; openedAt: Date; bitis: Date },
  now: Date,
  kaynak: TerminalFiyatKaynagi = varsayilanKaynak,
) {
  const sym = r.symbol as MarketId;
  const an = denemeKapanisAni(r.bitis.getTime(), r.openedAt.getTime());
  const o = await kaynak.olc(sym, an);
  if (o) return pozisyonuKapat(r.id, o.price, new Date(an), 'trial-ended');
  const canli = await kaynak.olc(sym, now.getTime());
  if (canli) return pozisyonuKapat(r.id, canli.price, now, 'trial-ended');
  logger.warn('sk-terminal:trial_close.price_offline — pozisyon açık kalır, sonraki tur dener', { positionId: r.id, marketId: sym });
  return null;
}

/** Bitmiş denemelerdeki açık pozisyonları kapat; kapanan sayısı. */
export async function denemesiBitenleriKapat(
  now: Date,
  secim: { uid?: string; ids?: string[] } = {},
  kaynak: TerminalFiyatKaynagi = varsayilanKaynak,
): Promise<number> {
  let n = 0;
  for (const r of await bitenler(now, secim.uid, secim.ids)) {
    const bitis = r.skKeyboard?.trialEndsAt;
    if (!bitis) continue;
    try {
      if (await denemesiBitenPozisyonuKapat({ id: r.id, symbol: r.symbol, openedAt: r.openedAt, bitis }, now, kaynak)) n++;
    } catch (e) {
      logger.error('sk-terminal:trial_close.failed', { positionId: r.id, err: String(e) });
    }
  }
  return n;
}
