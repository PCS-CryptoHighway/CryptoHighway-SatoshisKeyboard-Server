import cron from 'node-cron';
import logger from '../core/config/logger';
import { processCaravanStatusUpdates } from './caravan.job';
import { processDailyRewardReminders } from './reward.job';
import { processDailyMemoryCoreSnapshots } from './memoryCore.job';
import { ACTIVE_LEADERBOARDS } from '../features/leaderboard/leaderboard.config';
import { distributeLeaderboardRewards } from '../features/leaderboard/reward/leaderboard.reward.service';
import { processExpiredMarketOrders } from './market.deployment.expiration.job';
import { processCoinGeckoProxy } from './coingecko.proxy.job';
import { scanExpiredGracePeriodsAndSuspend } from '../features/refund/refund.service';
import { rollupUserSegments, rollupDailyKpi } from '../features/analytics/segment.service';
import { processMonthlySubscriptionGrants } from './subscription-monthly-grant.job';
import { processSeasonRollover } from './season-rollover.job';
import { processSubscriptionExpiry } from './subscription-expiry.job';
import { reconcileEvents } from '../features/events/events.service';
import { grantMonthlyStipend } from '../features/vip/vip.service';
import { settleDueConvergences } from '../features/orders/orders.service';
import { processTmeRoll } from './tme-roll.job';
import { processVendorRestock } from './vendor-restock.job';
// LFA cycle reset is now handled by lfa-leaderboard-reward.worker.ts cron jobs

// Plan §60 PASS 15 — Pro tab AKTİF; marketplace cron'ları (24h stats /
// expired orders) her zaman çalışır.
export const initializeJobs = () => {
  logger.info('Scheduler service initializing...');

  /**
   * Caravan status drift correction
   * Runs every 5 minutes so admin create/update actions are reflected quickly
   * even if a record was previously stuck in the wrong status.
   */
  cron.schedule(
    '*/5 * * * *',
    async () => {
      logger.info('cron:caravan.job.triggered', {
        time: new Date().toISOString(),
      });
      await processCaravanStatusUpdates();
      logger.info('cron:caravan.job.completed', {
        time: new Date().toISOString(),
      });
    },
    {
      timezone: 'UTC',
    },
  );

  // Daily reward reminder (UTC 07:00 -> 10:00 Istanbul civari)
  cron.schedule(
    '0 7 * * *',
    async () => {
      logger.info('cron:reward.reminder.triggered', {
        time: new Date().toISOString(),
      });
      const sentCount = await processDailyRewardReminders();
      logger.info('cron:reward.reminder.completed', {
        time: new Date().toISOString(),
        sentCount,
      });
    },
    {
      timezone: 'UTC',
    },
  );

  // Hourly MemoryCore Snapshot (Rolling PnL destegi icin)
  cron.schedule(
    '0 * * * *',
    async () => {
      logger.info('cron:memoryCore.snapshot.triggered', {
        time: new Date().toISOString(),
      });
      await processDailyMemoryCoreSnapshots();
      logger.info('cron:memoryCore.snapshot.completed', {
        time: new Date().toISOString(),
      });
    },
    {
      timezone: 'UTC',
    },
  );

  // Subscription Monthly Grant — daily UTC 03:00.
  // Lifetime early adopter subscription'lara Apple DID_RENEW gelmez; bu cron
  // takvim ayı başı eksiği tamamlar. Gerçek IAP sub'ları için güvenlik ağı
  // (webhook kaçarsa yakalar). SubscriptionGrantLog idempotency ile çift grant yok.
  // SÜRE UZLAŞTIRMASI — grant'tan 15 dk ÖNCE (02:45), bilerek.
  // Sıra önemli: süresi dolmuş bir abonelik ÖNCE EXPIRED olmalı ki grant
  // işi onu zaten atladığı hâlde "neden atladı" sorusu veriye bakarak
  // cevaplanabilsin. Ters sırada `status` bir tur daha yalan söylerdi.
  cron.schedule(
    '45 2 * * *',
    async () => {
      try {
        const r = await processSubscriptionExpiry();
        if (r.bulunan > 0) logger.info('cron:subscription.expiry.completed', r);
      } catch (err) {
        // Bu iş bir DÖNGÜ işidir ve içeride per-öğe yakalama var; buraya
        // düşen hata sorgunun kendisidir. Yutulmaz, LOGLANIR.
        logger.error('cron:subscription.expiry.failed', {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    },
    { timezone: 'UTC' },
  );

  cron.schedule(
    '0 3 * * *',
    async () => {
      logger.info('cron:subscription.monthlyGrant.triggered', {
        time: new Date().toISOString(),
      });
      const result = await processMonthlySubscriptionGrants();
      logger.info('cron:subscription.monthlyGrant.completed', {
        time: new Date().toISOString(),
        ...result,
      });
    },
    {
      timezone: 'UTC',
    },
  );


  // Plan §60 PASS 15 — Pro tab AKTİF; marketplace cron'ları her zaman çalışır.
  // Marketplace 24h stats guncelleme - Her 5 dakikada bir
  cron.schedule(
    '*/5 * * * *',
    async () => {
      logger.info('cron:marketplace.24hStats.triggered', {
        time: new Date().toISOString(),
      });
      const { update24hStats } = await import('../features/marketplace/pair/trade.pair.service');
      await update24hStats();
      logger.info('cron:marketplace.24hStats.completed', {
        time: new Date().toISOString(),
      });
    },
    {
      timezone: 'UTC',
    },
  );

  // Expire old marketplace LIMIT orders - Her dakika
  cron.schedule(
    '* * * * *',
    async () => {
      logger.info('cron:marketplace.expiredOrders.triggered', {
        time: new Date().toISOString(),
      });
      const result = await processExpiredMarketOrders();
      logger.info('cron:marketplace.expiredOrders.completed', {
        time: new Date().toISOString(),
        ...result,
      });
    },
    {
      timezone: 'UTC',
    },
  );

  // Leaderboard Rewards - Daily 00:05 UTC
  cron.schedule(
    '5 0 * * *',
    async () => {
      logger.info('cron:leaderboard.rewards.triggered', {
        time: new Date().toISOString(),
      });
      const basarisiz: Array<{ board: string; tip: string; status: string }> = [];
      /** Bugün hangi periyotlar dağıtılmalı — tek yerde, tek kere hesaplanır. */
      const periyotlar = (): Array<['DAILY' | 'WEEKLY' | 'MONTHLY', boolean]> => {
        const today = new Date();
        const yest = new Date(today);
        yest.setDate(yest.getDate() - 1);
        return [
          ['DAILY', true],
          ['WEEKLY', yest.getUTCDay() === 0],
          ['MONTHLY', today.getUTCDate() === 1],
        ];
      };
      for (const board of ACTIVE_LEADERBOARDS) {
        // LFA ödülleri YALNIZCA lfa-leaderboard-reward.worker.ts'te dağıtılır (00:00).
        // 'lfa' burada (00:05) da dağıtılırsa ÇİFT ödül olur — audit CRITICAL fix.
        // (Aşağıdaki satır 156 yorumu zaten bu niyeti belirtiyordu ama döngü 'lfa'yı
        // atlamıyordu.)
        if (board === 'lfa') continue;
        // 🔴 DÖNÜŞ DEĞERİ OKUNUR (2026-08-19). `distributeLeaderboardRewards`
        // FIRLATMAZ — hatayı `{ status: 'FAILED' }` olarak DÖNDÜRÜR ve o dönüş
        // atılıyordu. Sonuç: başarısız bir dağıtım koşulsuz "completed" diye
        // loglanıyor, defter satırı hiç yazılmadığı için de ertesi günkü koşu
        // FARKLI bir `periodStart` hedefliyordu → kaçırılan gün BİR DAHA
        // denenmiyordu. Sessiz kaybın tam tanımı.
        for (const [tip, kosul] of periyotlar()) {
          if (!kosul) continue;
          const r = await distributeLeaderboardRewards(board, tip, 1);
          if (r?.status && r.status !== 'COMPLETED') {
            basarisiz.push({ board, tip, status: r.status });
          }
        }
      }
      // Note: LFA leaderboard cycle reset and rewards are handled by lfa-leaderboard-reward.worker.ts

      if (basarisiz.length > 0) {
        // "completed" DEMEZ — çünkü olmadı. Operasyon bu satırı arar.
        logger.error('cron:leaderboard.rewards.incomplete', {
          time: new Date().toISOString(),
          basarisiz,
        });
      } else {
        logger.info('cron:leaderboard.rewards.completed', {
          time: new Date().toISOString(),
        });
      }
    },
    {
      timezone: 'UTC',
    },
  );

  // CoinGecko Redis Proxy Cache Job - Her 30 saniyede bir (Dakikada 2 İstek - Free Tier Güvenli)
  if (process.env.BINANCE_WS_ENABLED !== 'true') {
    cron.schedule(
      '*/30 * * * * *',
      async () => {
        await processCoinGeckoProxy();
      },
      {
        timezone: 'UTC',
      },
    );
  } else {
    logger.info('CoinGecko Proxy disabled because Binance WS is enabled.');
  }

  // Refund grace period scan — günde bir, 03:15 UTC
  // 7 günden eski refund'larda kullanıcı hâlâ negatif bakiyedeyse suspend eder.
  cron.schedule(
    '15 3 * * *',
    async () => {
      logger.info('cron:refund.grace.scan.triggered', {
        time: new Date().toISOString(),
      });
      try {
        const result = await scanExpiredGracePeriodsAndSuspend();
        logger.info('cron:refund.grace.scan.completed', {
          time: new Date().toISOString(),
          ...result,
        });
      } catch (err) {
        logger.error('cron:refund.grace.scan.failed', { error: err });
      }
    },
    {
      timezone: 'UTC',
    },
  );

  // FAZ-0 — UserSegment + günlük KPI rollup, 04:00 UTC
  cron.schedule(
    '0 4 * * *',
    async () => {
      logger.info('cron:faz0.rollup.triggered');
      try {
        const seg = await rollupUserSegments();
        const kpi = await rollupDailyKpi();
        logger.info('cron:faz0.rollup.completed', { segments: seg.updated, dau: kpi.dau });
      } catch (err) {
        logger.error('cron:faz0.rollup.failed', { error: err });
      }
    },
    { timezone: 'UTC' },
  );

  // FAZ-3 — Highway Pass season rollover (SCHEDULED→ACTIVE→ENDED).
  // status-only + idempotent; dark-launch `active` bayrağına dokunmaz.
  //
  // ═══ 🔴 SAAT BAŞI → DAKİKA BAŞI (2026-08-19) ═════════════════════════════
  // Tarife `'0 * * * *'` idi ve sezonlar saat başında BİTMİYOR: Sezon 1
  // **21:13Z**'de bitiyor, cron **22:00Z**'de koşuyordu.
  //
  // Aradaki 47 dakikada HİÇBİR SEZON AKTİF DEĞİL — ve bu görünür bir arıza
  // değil, SESSİZ BİR KAYIP:
  //   · `getActiveSeason` `endsAt: { gt: now }` arar → Sezon 1 düşer
  //   · Sezon 2 hâlâ SCHEDULED (etiketi yazacak cron koşmadı) → o da düşmez
  //   · `tickSeasonXp` → `if (!season) return;`  ← HXP ÇÖPE GİDER, log YOK
  // Oyuncu oynar, ilerlemesi kaydedilmez, kimse fark etmez. Sezon 1'in
  // "61 ilerleme, 0 premium satış" sessizliğiyle aynı aile.
  //
  // Neden dakika başı GÜVENLİ: iş iki `updateMany`den ibaret, idempotent ve
  // eşleşme yoksa hiçbir satıra dokunmuyor; `SeasonDefinition` avuç içi kadar
  // bir tablo. 1440 no-op/gün, saatlik bir devri 47 dakika geciktirmenin
  // bedelinin yanında hiçbir şey. Boşluk 47 dk → ≤60 sn.
  const devriKostur = async (neden: string) => {
    try {
      await processSeasonRollover();
    } catch (err) {
      logger.error('cron:season.rollover.failed', { error: err, neden });
    }
  };

  cron.schedule('* * * * *', () => void devriKostur('cron'), { timezone: 'UTC' });

  // AÇILIŞ TELAFİSİ: yeniden başlatma/deploy bir tik'i yutarsa devir bir
  // sonraki dakikaya değil, HEMEN toparlanır. (Kalkan da aynı dosyada boot
  // koşusu yapıyor; devrin yapmaması bir gözden kaçmaydı.) Idempotent
  // olduğu için çift koşum zararsızdır.
  void devriKostur('boot');

  // FAZ-4 — Live Events reconciler (SCHEDULED→ACTIVE→SETTLING→ENDED + settle),
  // 5 dakikada bir. Idempotent; dark-launch `active` bayrağına dokunmaz.
  cron.schedule(
    '*/5 * * * *',
    async () => {
      try {
        await reconcileEvents();
      } catch (err) {
        logger.error('cron:events.reconcile.failed', { error: err });
      }
    },
    { timezone: 'UTC' },
  );

  // FAZ-5 — VIP aylık Gold stipend (Active Perk), günlük 03:30 UTC. Aylık
  // periodKey + VipPerkGrantLog @@unique → çift-grant korumalı; yalnız aktif
  // abonelikli VIP'lere.
  cron.schedule(
    '30 3 * * *',
    async () => {
      try {
        const granted = await grantMonthlyStipend();
        if (granted > 0) logger.info('cron:vip.stipend.granted', { granted });
      } catch (err) {
        logger.error('cron:vip.stipend.failed', { error: err });
      }
    },
    { timezone: 'UTC' },
  );

  // Community — Order Convergence settlement (haftalık kazanan + capped ödül),
  // günlük 02:15 UTC. Idempotent (weekKey @unique); tamamlanmış haftaları settle.
  cron.schedule(
    '15 2 * * *',
    async () => {
      try {
        await settleDueConvergences();
      } catch (err) {
        logger.error('cron:orders.settle.failed', { error: err });
      }
    },
    { timezone: 'UTC' },
  );

  // TRUE MIND (TME) — günlük pencere devri, 15 dakikada bir. Her oyuncunun
  // çapası farklı saattedir; bu yüzden sabit bir saat değil, `nextRollAt <= now`
  // dar WHERE'i taranır (advisory lock + 500'lük chunk, job gövdesinde).
  // TME_ENABLED kapalıyken hiç TmeState satırı yoktur → parti boş döner.
  cron.schedule(
    '*/15 * * * *',
    async () => {
      await processTmeRoll();
    },
    { timezone: 'UTC' },
  );

  // VENDOR YENİDEN-STOK — saat başı :20 (2026-08-22).
  //
  // Vitrin (`caravan_trader`) oyunun tek büyük Gold sink'i ve stoğu bugüne
  // kadar YALNIZCA elle çalıştırılan bir seed betiğiyle doluyordu: son adet
  // satılınca raf sessizce boşalıyor, ne hata ne log çıkıyordu. Bu kayıt o
  // eli otomatikleştirir; iş `remainingQty`ye bakar (vendor emirlerinin
  // `expiresAt`i YOK, raf yalnız satışla boşalır).
  //
  // NEDEN SAATTE BİR: iş idempotent ve eksik yoksa yalnız iki okuma sorgusu
  // yapar; ama satış yapar (item grant + emir). Dakika başı koşmak defterde
  // ard arda parça emirler biriktirirdi. Saatlik ritim, boş raf ömrünü
  // "birisi fark edene kadar"dan ≤60 dakikaya indirir.
  // :20 seçimi çakışma içindir — 00/05/15/30/45 dakikaları zaten dolu.
  cron.schedule(
    '20 * * * *',
    async () => {
      try {
        const r = await processVendorRestock();
        // 🔴 DÖNÜŞ DEĞERİ OKUNUR. `ok:false` "0 ilan kondu" ile aynı şekle
        // sahiptir; ayıran tek şey bu dal. Koşulsuz "completed" loglamak,
        // leaderboard işinde bir günün sessizce kaybolmasına yol açmıştı.
        if (!r.ok) {
          logger.error('cron:vendor.restock.incomplete', r);
        } else if (r.konanIlan > 0) {
          logger.info('cron:vendor.restock.completed', r);
        }
      } catch (err) {
        logger.error('cron:vendor.restock.failed', {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    },
    { timezone: 'UTC' },
  );

  // 🔴 SAYI SAYILIR, İDDİA EDİLMEZ (2026-08-19).
  //
  // Bu satır `'[16] jobs running.'` diye SABİT bir dize basıyordu. Kaç iş
  // kayıtlı olduğunu ölçmüyor, iddia ediyordu — bir `cron.schedule` silinse
  // ya da bir hata yüzünden hiç kaydedilmese log yine "[16]" derdi ve
  // operasyon o sayıyı okuyup "her şey yerinde" sanardı.
  //
  // Bu, tam da bu deponun kayıtlı hata sınıfı: *iddiasını doğrulamayan kapı.*
  // `node-cron` kayıtlı görevleri kendisi tutuyor — sayı ORADAN okunur.
  const kayitli = cron.getTasks().size;
  logger.info(`Scheduler service initialized. [${kayitli}] jobs running.`);
};
