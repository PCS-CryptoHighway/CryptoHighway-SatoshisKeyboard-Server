/**
 * Taht kaybında açık pozisyon kapanır — `legend-lost` (efsane #8, 2026-10-02)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Server DURUM açık istisnalar #8: S2-b' terminal yuvasını gerçek klavyeye
 * bağladı (`keyboardRef`); bekçi Satoshi's Keyboard'la pozisyon açabilir.
 * Taht el değiştirince o klavye LOST olur (`legend && EMBER`, DERSLER
 * KARAR 28 b) ve hiçbir güç vermez (KARAR 28 a). Kayıptaki açık pozisyonun
 * akıbeti derste yok → prototip kuralı (KARAR 28, "derslerin sessiz kaldığı
 * yer"): `store.ts` `loseThrone` o klavyedeki pozisyonları kapatır, teminat
 * oyuncuya döner (rakibe geçmez, klavyeyle yanmaz).
 *
 * KURAL — deneme bitişiyle (`terminal.deneme`, S2-b' K-c) AYNI ilke: kapanış
 * fiyatı kayıp ANININ tikidir (önceki bekçinin `SkKeeper.until`u), saat o an;
 * kim ne zaman işlerse işlesin sonuç aynı. O an ölçülemediyse ilk canlı tik;
 * hiç yoksa pozisyon AÇIK kalır, sonraki tur dener. Yedek fiyat YOK.
 * Ödeme tek yoldan, `pozisyonuKapat`: teminat + gerçek PnL − gerçek maliyet
 * (KARAR 3 + 10: ücret affı yok, ders yumuşatılmaz). Prototipin "yalnız
 * teminatı geri ver, PnL'i sil" kısayolu ALINMADI: kapanış fiyatını uydurmak
 * gerekirdi (CLAUDE.md "her şey gerçek") ve zarardaki pozisyonun zararını
 * silerdi (KARAR 10). Kayıt gerçek bir işlemdir; imzalanır, defterde, tahtada
 * ve görevlerde `trial-ended` gibi sayılır.
 *
 * ÇAĞIRANLAR: (1) `efsane.service` › `tahtiAl` devir transaction'ı bittikten
 * hemen sonra (önceki bekçi için; çağrı anında yüklenir — döngüsel ithal yok);
 * (2) terminal gözcüsünün 2 sn'lik nabzı (`terminal.gozcu` › `denemeTara`) —
 * devirden sonraki adım düşse ya da fiyat kapalı olsa da pozisyon kapanır.
 * Devir transaction'ının İÇİNDE kapatılmaz: kapanış kendi transaction'ını,
 * WS olayını ve fiyat okumasını taşır; fiyat kayıp anına çivili olduğu için
 * sonuç aynıdır ve taht kilidi fiyat beklemez.
 */
import { SkKeeperDurumu } from '@prisma/client';

import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import type { MarketId } from '../sk-cekirdek/sk.config';
import { terminalFiyatKaynagi, type TerminalFiyatKaynagi } from './terminal.fiyat';
import { denemeKapanisAni } from './terminal.rules';
import { pozisyonuKapat } from './terminal.service';

const varsayilanKaynak = terminalFiyatKaynagi();

/** Kaybedilmiş Satoshi's Keyboard'daki (`legend && EMBER`) açık SK_1 pozisyonları (maç dışı). */
async function kaybedilenler(uid?: string, ids?: string[]) {
  return prisma.activeMission.findMany({
    where: {
      ...(uid ? { userId: uid } : {}),
      ...(ids ? { id: { in: ids } } : {}),
      rulesVersion: 'SK_1',
      status: 'OPEN',
      matchId: null,
      skKeyboard: { is: { legend: true, status: 'EMBER' } },
    },
    select: { id: true, userId: true, symbol: true, openedAt: true, skKeyboard: { select: { serial: true } } },
  });
}

/** Kayıp anı: o klavyeyi yakan bekçiliğin bitişi (`palSerial` hesap içi seri no). Yazılı değilse null. */
async function kayipAni(userId: string, serial: number): Promise<Date | null> {
  const k = await prisma.skKeeper.findFirst({
    where: { userId, palSerial: serial, status: SkKeeperDurumu.HANDED, until: { not: null } },
    orderBy: { until: 'desc' },
    select: { until: true },
  });
  return k?.until ?? null;
}

/**
 * Tek pozisyon: kayıp anının tikiyle (yoksa ilk canlı tikle) `legend-lost`.
 * Kapandıysa satır; fiyat yoksa ya da başka yol önce kapattıysa null.
 */
export async function efsaneKaybindaPozisyonuKapat(
  r: { id: string; symbol: string; openedAt: Date; kayip: Date },
  now: Date,
  kaynak: TerminalFiyatKaynagi = varsayilanKaynak,
) {
  const sym = r.symbol as MarketId;
  const an = denemeKapanisAni(r.kayip.getTime(), r.openedAt.getTime());
  const o = await kaynak.olc(sym, an);
  if (o) return pozisyonuKapat(r.id, o.price, new Date(an), 'legend-lost');
  const canli = await kaynak.olc(sym, now.getTime());
  if (canli) return pozisyonuKapat(r.id, canli.price, now, 'legend-lost');
  logger.warn('sk-terminal:legend_close.price_offline — pozisyon açık kalır, sonraki tur dener', { positionId: r.id, marketId: sym });
  return null;
}

/** Kaybedilmiş efsanedeki açık pozisyonları kapat; kapanan sayısı. */
export async function efsaneKaybindaKapat(
  now: Date,
  secim: { uid?: string; ids?: string[] } = {},
  kaynak: TerminalFiyatKaynagi = varsayilanKaynak,
): Promise<number> {
  let n = 0;
  for (const r of await kaybedilenler(secim.uid, secim.ids)) {
    const serial = r.skKeyboard?.serial;
    if (serial == null) continue;
    try {
      const kayip = await kayipAni(r.userId, serial);
      if (!kayip) {
        logger.error('sk-terminal:legend_close.no_keeper_record — kayıp anı yazılı değil, uydurulmaz', { positionId: r.id });
        continue;
      }
      if (await efsaneKaybindaPozisyonuKapat({ id: r.id, symbol: r.symbol, openedAt: r.openedAt, kayip }, now, kaynak)) n++;
    } catch (e) {
      logger.error('sk-terminal:legend_close.failed', { positionId: r.id, err: String(e) });
    }
  }
  return n;
}
