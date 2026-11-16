/**
 * Classic SK_1 kapanışının 1.3 yan etkileri (Server-3 birleşimi, 2026-10-02)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * S1-h30 Classic/Pro'nun BTC · ETH · SOL açılışını SK_1'e taşıdı; kapanış,
 * tetik ve likidasyon terminalin TEK yolundan (`pozisyonuKapat`) geçer. 1.3'ün
 * `closeActiveMission` / `processBulkClose` kapanış SONRASI yaptığı işler o
 * yolda yoktu — Classic oyuncu BTC'yi elle kapatınca günü sayılmıyor, Pro
 * liderliğine satır düşmüyor, TrueMind hareketi yazılmıyordu (eksiltme; ölçüm
 * DURUM "SERVER-3 DALGA" (f)). Burada aynen geri bağlanır, YALNIZ Classic
 * satırı için (kaynak MARKETPLACE, `skMode` null, maç dışı); terminalin kendi
 * satırı 1.3 yan etkisi almaz (S2-b′: seriyi açılış işler).
 *
 *  · Her kapanış: Pro MARKET liderlik kaydı (`mode MARKET`, teminat > 0;
 *    `pnlPercent` = net / teminat × 100 — `craftedP1x` SK_1'de net).
 *  · Elle (tek): seri günü `REACTION` (P1X ödemez) · `trade_position_closed`
 *    bildirimi · TrueMind `POSITION_CLOSE`.
 *  · Elle (toplu, "hepsini kapat"): bildirim + liderlik satır başına; seri YOK
 *    ve TrueMind tek agrege tik (1.3 `processBulkClose` kuralı) — çağıran sayar.
 *  · TP / SL: `trade_tp_hit` / `trade_sl_hit` (seviyeyle). Likidasyon bildirimini
 *    gözcü zaten gönderir; trailing ve deneme bitişinin 1.3 karşılığı yok.
 *
 * Hepsi commit SONRASI, ateşle-unut: yan etki hatası kapanışı geri almaz.
 */
import type { ActiveMission } from '@prisma/client';
import { NotificationTopic, Prisma } from '@prisma/client';

import logger from '../../core/config/logger';
import { leaderboardQueue } from '../leaderboard/leaderboard.queue';
import { pnlYuzdesi } from '../leaderboard/pnl-yuzdesi';
import { recordActivity } from '../mission/mission.progress.service';
import { sendNotificationEvent } from '../notification/notification.queue';
import { tickTme } from '../tme/tme.service';
import type { TerminalKapanisSebebi } from './terminal.adapter';
import { ikiDilde, sayiDizesiMetni } from '../sk-cekirdek/sayi.rules';

type Satir = Pick<
  ActiveMission,
  'id' | 'userId' | 'rulesVersion' | 'source' | 'skMode' | 'matchId' | 'mode' | 'symbol' | 'baseEnergy' | 'craftedP1x' | 'closedAt' | 'takeProfit' | 'stopLoss'
>;

/** S1-h30 Classic satırı: kaynak MARKETPLACE, `skMode` null, maç dışı. */
export const klasikSatirMi = (r: Pick<Satir, 'rulesVersion' | 'source' | 'skMode' | 'matchId'>): boolean =>
  r.rulesVersion === 'SK_1' && r.source === 'MARKETPLACE' && r.skMode == null && r.matchId == null;

/** Bildirim fiyatı: 2 hane (eski şekil), dilin ayracıyla, iki dilli harita (KARAR 52 i). */
const fiyat = (n: number) => ikiDilde(dil => sayiDizesiMetni(n.toFixed(2), dil));

/**
 * `price` = DOLUM (KARAR 162 a + e: çağıran `pozisyonuKapat` SK kapanış cevabının
 * `exitPrice`'ını geçer; bildirimin «filled at / dolum / closed at {{price}}» sözü
 * kelimesi kelimesine doğru olur). Şablon metni değişmez, yalnız değeri.
 */
export function klasikKapanisYanEtkileri(r: Satir, sebep: TerminalKapanisSebebi, price: number, toplu: boolean): void {
  if (!klasikSatirMi(r)) return;
  if (r.mode === 'MARKET' && new Prisma.Decimal(r.baseEnergy).gt(0)) {
    leaderboardQueue
      .add('entry', {
        kind: 'MARKET' as const,
        userId: r.userId,
        positionId: r.id,
        closedAt: (r.closedAt ?? new Date()).toISOString(),
        pnlPercent: pnlYuzdesi(r.craftedP1x, r.baseEnergy), // tekil = toplu (DENETIM-FLOAT A)
      })
      .catch((err) => logger.error('sk-terminal:klasik.leaderboard_failed', { positionId: r.id, err: String(err) }));
  }
  if (sebep === 'manual') {
    void sendNotificationEvent({
      userId: r.userId,
      topic: NotificationTopic.TRADE,
      templateKey: 'trade_position_closed',
      data: { symbol: r.symbol, price: fiyat(price) },
    });
    if (!toplu) {
      // 1.3: 'REACTION' seri gününü işler, zincir bonusu (P1X) ödemez.
      void recordActivity(r.userId, 'REACTION', 0).catch((err) =>
        logger.warn('streak.recordActivity.manualClose.failed', { userId: r.userId, err }),
      );
      void tickTme(r.userId, 'POSITION_CLOSE');
    }
    return;
  }
  if (sebep === 'take-profit' || sebep === 'stop-loss') {
    const tp = sebep === 'take-profit';
    const seviye = tp ? r.takeProfit : r.stopLoss;
    void sendNotificationEvent({
      userId: r.userId,
      topic: NotificationTopic.TRADE,
      templateKey: tp ? 'trade_tp_hit' : 'trade_sl_hit',
      data: { symbol: r.symbol, price: fiyat(price), level: seviye != null ? ikiDilde(dil => sayiDizesiMetni(new Prisma.Decimal(seviye).toFixed(2), dil)) : fiyat(price) },
    });
  }
}
