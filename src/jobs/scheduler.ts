import cron from 'node-cron';
import logger from '../core/config/logger';
import { processCaravanStatusUpdates } from './caravan.job';
import { processDailyRewardReminders } from './reward.job';
import { processDailyMemoryCoreSnapshots } from './memoryCore.job';
import { ACTIVE_LEADERBOARDS } from '../features/leaderboard/leaderboard.config';
import {
  distributeLeaderboardRewards,
  asiliDagitimlar,
} from '../features/leaderboard/reward/leaderboard.reward.service';
import { processExpiredMarketOrders } from './market.deployment.expiration.job';
import { processCoinGeckoProxy } from './coingecko.proxy.job';
import { scanExpiredGracePeriodsAndSuspend } from '../features/refund/refund.service';
import { rollupUserSegments, rollupDailyKpi } from '../features/analytics/segment.service';
import { processMonthlySubscriptionGrants } from './subscription-monthly-grant.job';
import { processSeasonRollover } from './season-rollover.job';
import { processSubscriptionExpiry } from './subscription-expiry.job';
import { reconcileEvents } from '../features/events/events.service';
import { processEventRotation } from './event-rotation.job';
import { grantMonthlyStipend } from '../features/vip/vip.service';
import { settleDueConvergences } from '../features/orders/orders.service';
import { processTmeRoll } from './tme-roll.job';
import { processExpiredBarters } from './barter-expiry.job';
import { processBekleyenTeslimler } from './bekleyen-teslim.job';
import { processSkCouncilSnapshot, processSkSeasonRoll, processSkVoteSettle } from './sk-efsane.job'; // M3-B
import { etkinlikCanliMi, piyasalariKur } from '../features/sk-etkinlik/etkinlik.service'; // M3-S4-B
import { etkinlikFiyatKaynagi } from '../features/sk-etkinlik/etkinlik.fiyat'; // M3-S4-B
import { davetleriIlerlet } from '../features/sk-buyume/davet.service';
import { hediyeleriIadeEt } from '../features/sk-buyume/hediye.service';
import { rollupKostur } from '../features/sk-seffaflik/seffaflik.service'; // M3-S4-D
import { kesimTik, kesimTikHatasiniLogla } from '../features/sk-kesim/kesim.service'; // M3-A
import { ucustakiIs } from '../core/process/surec-kapanisi';
// LFA cycle reset is now handled by lfa-leaderboard-reward.worker.ts cron jobs

// ═══════════════════════════════════════════════════════════════════════════
// CRON SÜRE ÖLÇÜMÜ (2026-08-22)
//
// ═══ KUSUR NEYDİ ══════════════════════════════════════════════════════════
// Bu dosyada 17 `cron.schedule` vardı ve HİÇBİRİ ne kadar sürdüğünü
// ölçmüyordu. Ölçüldü: `durationMs|elapsed|Date.now|performance.now` →
// scheduler.ts genelinde **0 isabet**. `completed` log'larının payload'ı
// yalnız `{ time: new Date().toISOString() }` taşıyordu — yani bir işin
// 40 ms mi 40 dakika mı sürdüğü LOGDA GÖRÜNMÜYORDU.
//
// Nasıl görünüyordu: gözlem `pm2` + `/health` ile sınırlıydı; yavaşlayan bir
// cron (ör. `marketplace.expiredOrders` dakikada bir koşuyor) bir sonraki
// tik'in üstüne binmeye başlasa bile hiçbir satır bunu söylemezdi. Sessiz
// kaybın tam tanımı.
//
// ═══ NEDEN SARMALAYICI, NEDEN `completed` LOG'UNU DÜZENLEMEK DEĞİL ════════
// 17 işin BEŞİ hiç `completed` basmıyor (coingecko · season.rollover ·
// events.reconcile · tme.roll · orders.settle). O log'lara alan eklemek
// 12/17 kapsam üretirdi ve "çoğu ölçülüyor" YETMEZ — atlanan tam da yavaş
// olan olabilir. Sarmalayıcı TEK giriş noktasıdır: `cron.schedule`a verilen
// her gövde buradan geçer, kapsam bu yüzden 17/17'dir ve `initializeJobs`
// sonunda SAYILARAK doğrulanır (aşağı bak).
//
// ═══ NEDEN `finally` ══════════════════════════════════════════════════════
// Ölçüm `finally` içindedir: bir koşum FIRLATIRSA da süre kaydedilir. Ölçümü
// başarı dalına koymak, `triggered`↔`completed` damgası eşleştirmenin
// kayıtlı kusurunu tekrarlardı — başarısız koşum sessizce ölçüm dışı kalır
// ve "her şey hızlı" görünürdü. Hata yine dışarı çıkar: `finally` yutmaz,
// bugünkü davranış (yakalayan işlerde try/catch, yakalamayanlarda dışarı
// çıkan hata) BİREBİR korunur.
// ═══════════════════════════════════════════════════════════════════════════

interface CronOlcum {
  ad: string;
  /** Kaç kez koştu. 0 = kayıtlı ama HENÜZ KOŞMADI (≠ ölçülmüyor). */
  kosum: number;
  sonMs: number;
  enYuksekMs: number;
  sonBitisIso: string | null;
}

const cronOlcumleri = new Map<string, CronOlcum>();

/**
 * Ölçüm defterini boşaltır. YALNIZ TEST İÇİNDİR — üretimde çağıran yok.
 * Modül-yerel `Map` süreç ömrü boyunca yaşar; testlerin birbirinin ölçümünü
 * miras almaması için açık bir sıfırlama kapısı gerekir.
 */

/** #182: «dün» UTC ile (eski `setDate(getDate() - 1)` yerel saatleydi; ardından `getUTCDay` okunuyordu). */
export function dunUtc(bugun: Date): Date {
  const d = new Date(bugun.getTime());
  d.setUTCDate(d.getUTCDate() - 1);
  return d;
}

export function cronOlcumleriniSifirla(): void {
  cronOlcumleri.clear();
}

/**
 * Bir cron gövdesini süre ölçümüyle sarar.
 *
 * 🔴 KAYIT KOŞUMDA DEĞİL, ZAMANLAMADA AÇILIR. Sebep: "hiç koşmadı" ile
 * "hiç ölçülmüyor" AYNI ŞEKLE sahip olamaz. Kayıt yalnız ilk koşumda
 * açılsaydı, sarmalayıcısı sökülmüş bir iş ile henüz tik'i gelmemiş bir iş
 * defterde AYNI görünürdü (ikisi de yok) — ve kapsam denetimi yalan söylerdi.
 */
function olcumlu(ad: string, gorev: () => unknown | Promise<unknown>): () => Promise<void> {
  if (!cronOlcumleri.has(ad)) {
    cronOlcumleri.set(ad, { ad, kosum: 0, sonMs: -1, enYuksekMs: -1, sonBitisIso: null });
  }
  return async () => {
    const bas = Date.now();
    try {
      // X219: cron turu kayıtlı — API kapanışı koşan turu yarıda kesmez.
      await ucustakiIs(Promise.resolve().then(gorev));
    } finally {
      const durationMs = Date.now() - bas;
      const kayit = cronOlcumleri.get(ad)!;
      kayit.kosum += 1;
      kayit.sonMs = durationMs;
      if (durationMs > kayit.enYuksekMs) kayit.enYuksekMs = durationMs;
      kayit.sonBitisIso = new Date().toISOString();
      // Tek biçimli satır: 17 işin hepsi aynı anahtarla ölçülür, log tarayan
      // araç tek desen bilir. `kosum` da basılır ki "hiç koşmadı" ile
      // "koştu ve hızlıydı" logda da ayrılabilsin.
      logger.info(`cron:${ad}.duration`, { durationMs, kosum: kayit.kosum });
    }
  };
}

/**
 * `/health` ve rollup betiği için ölçüm özeti.
 *
 * ⚠ ÜÇ HÂL BİLEREK AYRIK ve TÜRETME ÇAĞIRANA BIRAKILIR:
 *   `izlenenIs === 0`            → ölçüm katmanı YOK (sarmalayıcı sökülmüş ya
 *                                   da `initializeJobs` hiç koşmamış)
 *   `izlenenIs > 0, kosanIs = 0` → kayıtlı ama HENÜZ tik gelmedi (taze boot)
 *   `kosanIs > 0`                → gerçek ölçüm var
 * Bu üçünü tek bir sayıya ezmek ("slowestCronMs: 0") bu deponun en pahalı
 * hata sınıfıdır: yokluğu iyi habere çevirmek.
 */
export function cronMetrikOzeti(): {
  izlenenIs: number;
  kosanIs: number;
  toplamKosum: number;
  enYavasIs: string | null;
  enYavasMs: number | null;
  sonBitisIso: string | null;
} {
  const kayitlar = [...cronOlcumleri.values()];
  const kosanlar = kayitlar.filter(k => k.kosum > 0);
  let enYavas: CronOlcum | null = null;
  let sonBitis: string | null = null;
  for (const k of kosanlar) {
    if (enYavas === null || k.enYuksekMs > enYavas.enYuksekMs) enYavas = k;
    if (k.sonBitisIso !== null && (sonBitis === null || k.sonBitisIso > sonBitis)) {
      sonBitis = k.sonBitisIso;
    }
  }
  return {
    izlenenIs: kayitlar.length,
    kosanIs: kosanlar.length,
    toplamKosum: kosanlar.reduce((t, k) => t + k.kosum, 0),
    enYavasIs: enYavas === null ? null : enYavas.ad,
    enYavasMs: enYavas === null ? null : enYavas.enYuksekMs,
    sonBitisIso: sonBitis,
  };
}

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
    olcumlu('caravan.job', async () => {
      logger.info('cron:caravan.job.triggered', {
        time: new Date().toISOString(),
      });
      await processCaravanStatusUpdates();
      logger.info('cron:caravan.job.completed', {
        time: new Date().toISOString(),
      });
    }),
    {
      timezone: 'UTC',
    },
  );

  // Daily reward reminder (UTC 07:00 -> 10:00 Istanbul civari)
  cron.schedule(
    '0 7 * * *',
    olcumlu('reward.reminder', async () => {
      logger.info('cron:reward.reminder.triggered', {
        time: new Date().toISOString(),
      });
      const sentCount = await processDailyRewardReminders();
      logger.info('cron:reward.reminder.completed', {
        time: new Date().toISOString(),
        sentCount,
      });
    }),
    {
      timezone: 'UTC',
    },
  );

  // Hourly MemoryCore Snapshot (Rolling PnL destegi icin)
  cron.schedule(
    '0 * * * *',
    olcumlu('memoryCore.snapshot', async () => {
      logger.info('cron:memoryCore.snapshot.triggered', {
        time: new Date().toISOString(),
      });
      await processDailyMemoryCoreSnapshots();
      logger.info('cron:memoryCore.snapshot.completed', {
        time: new Date().toISOString(),
      });
    }),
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
    olcumlu('subscription.expiry', async () => {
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
    }),
    { timezone: 'UTC' },
  );

  cron.schedule(
    '0 3 * * *',
    olcumlu('subscription.monthlyGrant', async () => {
      logger.info('cron:subscription.monthlyGrant.triggered', {
        time: new Date().toISOString(),
      });
      const result = await processMonthlySubscriptionGrants();
      logger.info('cron:subscription.monthlyGrant.completed', {
        time: new Date().toISOString(),
        ...result,
      });
    }),
    {
      timezone: 'UTC',
    },
  );


  // Plan §60 PASS 15 — Pro tab AKTİF; marketplace cron'ları her zaman çalışır.
  // Marketplace 24h stats guncelleme - Her 5 dakikada bir
  cron.schedule(
    '*/5 * * * *',
    olcumlu('marketplace.24hStats', async () => {
      logger.info('cron:marketplace.24hStats.triggered', {
        time: new Date().toISOString(),
      });
      const { update24hStats } = await import('../features/marketplace/pair/trade.pair.service');
      await update24hStats();
      logger.info('cron:marketplace.24hStats.completed', {
        time: new Date().toISOString(),
      });
    }),
    {
      timezone: 'UTC',
    },
  );

  // Expire old marketplace LIMIT orders - Her dakika
  cron.schedule(
    '* * * * *',
    olcumlu('marketplace.expiredOrders', async () => {
      logger.info('cron:marketplace.expiredOrders.triggered', {
        time: new Date().toISOString(),
      });
      const result = await processExpiredMarketOrders();
      logger.info('cron:marketplace.expiredOrders.completed', {
        time: new Date().toISOString(),
        ...result,
      });
    }),
    {
      timezone: 'UTC',
    },
  );

  // Leaderboard Rewards - Daily 00:05 UTC
  cron.schedule(
    '5 0 * * *',
    olcumlu('leaderboard.rewards', async () => {
      logger.info('cron:leaderboard.rewards.triggered', {
        time: new Date().toISOString(),
      });
      const basarisiz: Array<{ board: string; tip: string; status: string }> = [];
      /** Bugün hangi periyotlar dağıtılmalı — tek yerde, tek kere hesaplanır. */
      const periyotlar = (): Array<['DAILY' | 'WEEKLY' | 'MONTHLY', boolean]> => {
        const today = new Date();
        const yest = dunUtc(today);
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

      // 🔴 F25.11 (2026-09-04) — ASILI SATIRLAR KENDİLİĞİNDEN KAPANIR.
      // Çöken/yarım kalan bir koşumun `IN_PROGRESS` bıraktığı dönem, devralma
      // kuralı olduğu hâlde bir daha hedeflenmiyordu (yalnız "dün" hedeflenir).
      // Prod'da 08-31'den altı satır böyle asılıydı. Artık her koşu bayat
      // sahiplenmeleri de hedefler; devralma onları COMPLETED/SKIPPED_NO_DATA'ya
      // kapatır. LFA hariç: onu 00:00 worker'ı dağıtır (çift ödül yasağı).
      for (const asili of await asiliDagitimlar()) {
        if (asili.leaderboardId === 'lfa') continue;
        const r = await distributeLeaderboardRewards(asili.leaderboardId, asili.periodType, 1, asili.periodStart);
        logger.info('cron:leaderboard.rewards.asili_kapatildi', {
          leaderboardId: asili.leaderboardId,
          periodType: asili.periodType,
          periodStart: asili.periodStart.toISOString(),
          sonuc: r?.status,
        });
        if (r?.status && r.status !== 'COMPLETED' && r.status !== 'SKIPPED_NO_DATA') {
          basarisiz.push({ board: asili.leaderboardId, tip: asili.periodType, status: r.status });
        }
      }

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
    }),
    {
      timezone: 'UTC',
    },
  );

  // CoinGecko Redis Proxy Cache Job - Her 30 saniyede bir (Dakikada 2 İstek - Free Tier Güvenli)
  if (process.env.BINANCE_WS_ENABLED !== 'true') {
    cron.schedule(
      '*/30 * * * * *',
      olcumlu('coingecko.proxy', async () => {
        await processCoinGeckoProxy();
      }),
      {
        timezone: 'UTC',
      },
    );
  } else {
    logger.info('CoinGecko Proxy disabled because Binance WS is enabled.');
  }

  // Bekleyen teslim — geçici doğrulama hatasında düşen satın almalar (KARAR 19b).
  // 10 dakikada bir; işin kendi bekleme merdiveni (5 dk · 2^n, tavan 6 sa) var.
  cron.schedule(
    '*/10 * * * *',
    olcumlu('purchase.pending', async () => {
      try {
        const r = await processBekleyenTeslimler();
        if (r.bakilan > 0) logger.info('cron:purchase.pending.completed', r);
      } catch (err) {
        logger.error('cron:purchase.pending.failed', { error: err });
      }
    }),
    { timezone: 'UTC' },
  );

  // Refund grace period scan — günde bir, 03:15 UTC
  // 7 günden eski refund'larda kullanıcı hâlâ negatif bakiyedeyse suspend eder.
  cron.schedule(
    '15 3 * * *',
    olcumlu('refund.grace.scan', async () => {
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
    }),
    {
      timezone: 'UTC',
    },
  );

  // FAZ-0 — UserSegment + günlük KPI rollup, 04:00 UTC
  cron.schedule(
    '0 4 * * *',
    olcumlu('faz0.rollup', async () => {
      logger.info('cron:faz0.rollup.triggered');
      try {
        const seg = await rollupUserSegments();
        const kpi = await rollupDailyKpi();
        logger.info('cron:faz0.rollup.completed', { segments: seg.updated, dau: kpi.dau });
      } catch (err) {
        logger.error('cron:faz0.rollup.failed', { error: err });
      }
    }),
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

  // ⚠ `devriKostur` ZATEN `await`liydi ama `void` ile atılıyordu: gövde
  // dönmeden cron geri dönüyordu, yani süre ölçülemezdi. Sarmalayıcı gövdeyi
  // `await` ettiği için ölçüm gerçek. Hata yolu değişmedi — `devriKostur`
  // kendi try/catch'iyle yutuyor, dışarı hiçbir zaman hata çıkmıyor.
  cron.schedule('* * * * *', olcumlu('season.rollover', () => devriKostur('cron')), {
    timezone: 'UTC',
  });

  // AÇILIŞ TELAFİSİ: yeniden başlatma/deploy bir tik'i yutarsa devir bir
  // sonraki dakikaya değil, HEMEN toparlanır. (Kalkan da aynı dosyada boot
  // koşusu yapıyor; devrin yapmaması bir gözden kaçmaydı.) Idempotent
  // olduğu için çift koşum zararsızdır.
  void devriKostur('boot');

  // FAZ-4 — Live Events reconciler (SCHEDULED→ACTIVE→SETTLING→ENDED + settle),
  // 5 dakikada bir. Idempotent; dark-launch `active` bayrağına dokunmaz.
  cron.schedule(
    '*/5 * * * *',
    olcumlu('events.reconcile', async () => {
      try {
        await reconcileEvents();
      } catch (err) {
        logger.error('cron:events.reconcile.failed', { error: err });
      }
    }),
    { timezone: 'UTC' },
  );

  // FAZ-4 — ETKİNLİK DEVRİ (hat üretim ritmi), saat başı :50 (2026-09-09).
  //
  // Reconciler bir DURUM MAKİNESİDİR; pencereyi kimse yeniden AÇMIYORDU. Tek
  // üretim yolu elle koşulan bir script'ti, yani "ritim" birinin hatırlaması
  // demekti — ve prod'da üç etkinlik 15-19 gün ölü kaldı.
  //
  // NEDEN SAAT BAŞI: iş haftalık bir kararı uygular, ama pencere ÇALIŞMA
  // ANINDA hesaplanır ve idempotenttir (deterministik occurrence kodu). Saatlik
  // ritim, "kimse fark edene kadar" olan boş takvim ömrünü ≤60 dakikaya indirir
  // ve aktif hat varken tek `count` sorgusuyla döner.
  // :50 seçimi çakışma içindir — 00/05/15/20/30/45 dakikaları zaten dolu.
  //
  // ⚠ İŞ KARANLIK DOĞAR: `EVENT_ROTATION_ENABLED === 'true'` olmadan hiçbir
  // satır yazılmaz. Kayıt canlıda olmak, canlıda ÇALIŞMAK değildir.
  cron.schedule(
    '50 * * * *',
    olcumlu('events.rotation', async () => {
      try {
        // 🔴 DÖNÜŞ DEĞERİ OKUNUR (emsal: `vendor.restock`). `ok:false` ile
        // "0 satır doğdu" AYNI ŞEKLE sahiptir; ayıran tek şey bu daldır.
        const r = await processEventRotation();
        if (!r.ok) {
          logger.error('cron:events.rotation.vacuum', r);
        } else if (r.dogan > 0) {
          logger.info('cron:events.rotation.completed', r);
        }
      } catch (err) {
        logger.error('cron:events.rotation.failed', {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }),
    { timezone: 'UTC' },
  );

  // FAZ-5 — VIP aylık Gold stipend (Active Perk), günlük 03:30 UTC. Aylık
  // periodKey + VipPerkGrantLog @@unique → çift-grant korumalı; yalnız aktif
  // abonelikli VIP'lere.
  cron.schedule(
    '30 3 * * *',
    olcumlu('vip.stipend', async () => {
      try {
        // 20.13 (2026-09-07) — ESKİ HÂL: `if (granted > 0)`. Yani hak
        // sahiplerinin HEPSİNİN grant'ı düşse `granted` 0 gelir ve bu cron
        // O GECE HİÇBİR SATIR BASMAZ: gece sessiz ve başarılı görünür, oysa
        // abonelik parası alınmış oyunculara Gold gitmemiştir. Artık koşu
        // DAİMA raporlanır ve düşüş varsa `error` seviyesinde bağırır.
        const s = await grantMonthlyStipend();
        if (s.failed > 0) {
          logger.error('cron:vip.stipend.failed_grants', s);
        } else {
          logger.info('cron:vip.stipend.done', s);
        }
      } catch (err) {
        logger.error('cron:vip.stipend.failed', { error: err });
      }
    }),
    { timezone: 'UTC' },
  );

  // Community — Order Convergence settlement (haftalık kazanan + capped ödül),
  // günlük 02:15 UTC. Idempotent (weekKey @unique); tamamlanmış haftaları settle.
  cron.schedule(
    '15 2 * * *',
    olcumlu('orders.settle', async () => {
      try {
        await settleDueConvergences();
      } catch (err) {
        logger.error('cron:orders.settle.failed', { error: err });
      }
    }),
    { timezone: 'UTC' },
  );

  // TRUE MIND (TME) — günlük pencere devri, 15 dakikada bir. Her oyuncunun
  // çapası farklı saattedir; bu yüzden sabit bir saat değil, `nextRollAt <= now`
  // dar WHERE'i taranır (advisory lock + 500'lük chunk, job gövdesinde).
  // TME_ENABLED kapalıyken hiç TmeState satırı yoktur → parti boş döner.
  cron.schedule(
    '*/15 * * * *',
    olcumlu('tme.roll', async () => {
      await processTmeRoll();
    }),
    { timezone: 'UTC' },
  );

  // TAKAS SÜPÜRME — süresi dolmuş PENDING teklifler, 10 dakikada bir (M3).
  //
  // ⚠ Bu bir GÜVENLİK kapısı DEĞİL: süre denetimi zaten OKUMADA yapılıyor
  // (`aktifTeklif`), yani bu iş hiç koşmasa bile süresi geçmiş bir takas
  // YÜRÜMEZ. Doğruluğu cron'a bağlamak, cron gecikince sessiz bir pencere
  // açardı. İş yalnız kimsenin bir daha dokunmadığı satırların birikmesini
  // engeller ve oyuncunun teklif listesini dürüst tutar.
  cron.schedule(
    '*/10 * * * *',
    olcumlu('barter.expiry', async () => {
      await processExpiredBarters();
    }),
    { timezone: 'UTC' },
  );

  // VENDOR YENİDEN-STOK — SÖKÜLDÜ (2026-09-28, plan §0.4 h.50, M1-E E-S).
  // Sistem eşyaları artık `caravan_trader` emirleriyle oyuncu defterinde
  // durmaz; CARAVAN · OFFICIAL sabit fiyatla satar (`features/caravan/official`),
  // stok basılmaz, yenilenecek raf yoktur. Kayıt ve iş dosyası birlikte gitti;
  // nöbet: tests/jobs/jobs-are-scheduled.test.ts › "VENDOR RESTOCK sökümü".

  // M3-B · SK efsane (2026-09-28): oy sayımı + kilit iadesi (Pazartesi 00:00),
  // konsey fotoğrafı (00:05), sezon devri (00:15). Modül kapalıyken üçü de
  // hiçbir şey yazmaz (`sk-efsane.job.ts`). Okuma uçları aynı işi tembel de
  // yapar — cron gecikse de sonuç ve iade kaybolmaz.
  cron.schedule('0 0 * * 1', olcumlu('sk.vote.settle', () => processSkVoteSettle()), { timezone: 'UTC' });
  cron.schedule('5 0 * * *', olcumlu('sk.council.snapshot', () => processSkCouncilSnapshot()), { timezone: 'UTC' });
  cron.schedule('15 0 * * *', olcumlu('sk.season.roll', () => processSkSeasonRoll()), { timezone: 'UTC' });

  // M3-S4-B · SK OLAY PİYASALARI — günün `crypto-line` piyasaları, saat başı :01.
  //
  // Piyasa günlüktür (UTC 00:00 açılır, 12:00 kilit, ertesi 00:00 çözüm);
  // saat başı koşu yalnız EKSİĞİ kurar: gece yarısı sunucu kapalıysa ya da
  // canlı fiyat yoksa (çizgi uydurulmaz, piyasa kurulmaz) akış gelince ilk saat
  // başı kurar. Kimlik günden türer → iki koşu tek satır. Bayrak kimseye açık
  // değilse satır yazılmaz. Kilit/çözüm worker'dadır (`sk-etkinlik.worker.ts`).
  // :01 seçimi çakışma içindir (00/05/15/20/30/45 dolu).
  cron.schedule(
    '1 * * * *',
    olcumlu('sk.events.list', async () => {
      if (!(await etkinlikCanliMi())) return;
      const r = await piyasalariKur(etkinlikFiyatKaynagi(), new Date());
      const offline = r.atlanan.filter((a) => a.sebep === 'price-offline');
      if (offline.length > 0) logger.warn('cron:sk.events.list.price_offline', { atlanan: offline });
    }),
    { timezone: 'UTC' },
  );

  // M3-E · SK DAVET + HEDİYE — yarım saatte bir, :07 ve :37 (2026-09-28).
  //
  // İki adım, ikisi de idempotent ve koşullu güncellemeyle tek kazanan bırakır:
  //  (1) 7 günü dolan hediyeler gönderene döner (not §4.2 `sk.gift.expiry`);
  //  (2) bekleyen davetler olgulara göre ilerler, PLAYING'de ödül bir kez.
  // ⚠ Bu bir DOĞRULUK kapısı DEĞİL (barter.expiry emsali): alma ucu süreyi
  // OKUMADA denetler, iki tarafın okuması da ilerletir. İş yalnız kimsenin
  // açmadığı satırları zamanında kapatır. Bayrak kapalıyken satır yoktur →
  // iki sorgu, boş döner. :07/:37 — 00/05/15/20/30/45 dolu.
  cron.schedule(
    '7,37 * * * *',
    olcumlu('sk.buyume.tick', async () => {
      const simdi = new Date();
      try {
        const hediye = await hediyeleriIadeEt(simdi);
        const davet = await davetleriIlerlet(simdi);
        if (hediye.donen > 0 || davet.odenen > 0) {
          logger.info('cron:sk.buyume.tick.completed', { hediye, davet });
        }
      } catch (err) {
        logger.error('cron:sk.buyume.tick.failed', {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }),
    { timezone: 'UTC' },
  );

  // M3-S4-D · SK ŞEFFAFLIK — oyun içi defterin günlük toplamı, 00:10 UTC.
  //
  // Dünü ve son 30 günün EKSİK satırlarını yazar (sunucu gece kapalıysa
  // ertesi koşu yakalar); yazılmış güne dokunmaz. Bayraktan BAĞIMSIZ: defter
  // ekran açılmadan da tutulur. Bugünün satırı yazılmaz (uçta canlı).
  // :10 seçimi M3 notu §4.2'dir (00:00 kesim/oy işleriyle çakışmaz).
  cron.schedule(
    '10 0 * * *',
    olcumlu('sk.treasury.rollup', async () => {
      try {
        await rollupKostur(new Date());
      } catch (err) {
        logger.error('cron:sk.treasury.rollup.failed', { error: err instanceof Error ? err.message : String(err) });
      }
    }),
    { timezone: 'UTC' },
  );

  // M3-A · SK GÜNLÜK KESİM — dakikada bir (2026-09-28, `M3-MIMARI-NOTU.md` §4.2).
  //
  // Pencere 00:00 UTC'de biter; tick bitmiş ve işlenmemiş her pencereyi
  // SIRAYLA işler (kaçan tick'ler yakalanır). İddia `LeaderboardRewardDistribution
  // ('sk-cutoff', DAILY, windowStart)` tekilliğiyle — iki süreç aynı pencereyi
  // işleyemez. Bir pencere düşerse sonrakine GEÇİLMEZ ve `olcumlu()` hatayı
  // loglar; defter satırı FAILED kalır, sonraki tick yeniden dener. Bayraktan
  // BAĞIMSIZ (kazanılmış ödül bayrak kapalı diye bekletilmez).
  cron.schedule(
    '* * * * *',
    olcumlu('sk.cutoff.tick', async () => {
      try {
        const r = await kesimTik();
        if (r.islenen.length > 0) logger.info('cron:sk.cutoff.tick.completed', { pencere: r.islenen.length, atlanan: r.atlanan });
      } catch (err) {
        // Pencere düşüşünü servis zaten logladıysa ikinci kez `error` basılmaz
        // (2026-10-02 · `kesim.tohum` başlığındaki olay); öteki hata yazılır.
        kesimTikHatasiniLogla(err);
      }
    }),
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

  // 🔴 ÖLÇÜM KAPSAMI DA SAYILIR — "çoğu iş ölçülüyor" YETMEZ (2026-08-22).
  //
  // Yukarıdaki dersin ikinci yarısı: sayı sayılır, iddia edilmez. Bir
  // `cron.schedule` çağrısı `olcumlu(...)` sarmalayıcısı OLMADAN eklenirse
  // ölçüm defteri sessizce eksik kalır ve `/health` "en yavaş cron 40ms"
  // derken atlanan iş dakikalarca koşuyor olabilir — atlanan tam da yavaş
  // olan olabilir. İki sayı yan yana basılır ve ayrıştıkları an ERROR olur.
  const olculen = cronOlcumleri.size;
  if (olculen !== kayitli) {
    logger.error('cron:olcum.kapsami.eksik', {
      kayitli,
      olculen,
      neden: 'bir cron.schedule gövdesi olcumlu() sarmalayıcısından geçmiyor',
    });
  }
  logger.info(
    `Scheduler service initialized. [${kayitli}] jobs running, [${olculen}] ölçülüyor.`,
  );
};
