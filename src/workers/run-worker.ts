import '../core/config/env'; // ORTAM İLK — .env yüklenmeden hiçbir modül process.env okumasın (DENETIM-WORKER-ENV 2026-09-27)
import { ActiveMissionWorker } from './activeMission.worker';
import prisma from '../core/config/db';
import logger from '../core/config/logger';
import { initRedis, publisher, subscriber } from '../core/config/redis';
import { surecKapanisiKur, type Durdurucu } from '../core/process/surec-kapanisi';
import { DeploymentWorker } from './deployment.worker';
import { createActiveMissionWithEvent } from '../features/leverage/activeMission/activeMission.service';
import { initializeJobs } from '../jobs/scheduler';
import { CampaignWorker } from './campaign.worker';
import {
  executeNotificationCampaign,
  getDueCampaignsIds,
} from '../features/notification/campaign/campaign.service';
import { PushWorker } from './push.worker';
import { processPushBatch } from '../features/notification/push/push.service';
import { NotificationEventWorker } from './notification-event.worker';
import { LeaderboardWorker } from './leaderboard.worker';
import { RewardWorker } from './reward.worker';
import { AnalyticsWorker } from './analytics.worker';

import { MarketDeploymentWorker } from './market.deployment.worker';
import { startLFADecayWorker } from './lfa-decay.worker';
import { startLFAFireWorker } from './lfa-fire.worker';
import { startLFALeaderboardRewardWorker, stopLFALeaderboardRewardWorker } from './lfa-leaderboard-reward.worker';
import { startBotPlayerWorker } from './bot-player.worker';
import { startSkArcadeWorker } from './sk-arcade.worker'; // M3 · S4-A
import { startSkLfkWorker } from './sk-lfk.worker'; // M4 · S5-a
import { startSkEtkinlikWorker } from './sk-etkinlik.worker'; // M3-S4-B
import { startSkArenaWorker } from './sk-arena.worker'; // M4 · S5-c
import { startSkAjanWorker } from './sk-ajan.worker'; // S6 · sk-ajan
import { startSkTrainWorker } from './sk-train.worker'; // Train · TS-1
import { startSkZorunluAkisWorker } from './sk-zorunlu-akis.worker'; // Blok 517 A2
// Plan §60 PASS 20 — `lfa-cycle.worker.ts` cron'ları kaldırıldı.
// startLFALeaderboardRewardWorker (line 79) ZATEN aynı 3 cron'u kurar
// (daily 0 0 * * * / weekly 0 0 * * 1 / monthly 0 0 1 * * UTC). Eski
// duplicate schedule'lar her iki worker'ı aynı leaderboard key'ine 00:00 UTC'de
// çalıştırıyordu → race window'da top 100 oyuncu 2 reward alabilir + del/grant
// sıralaması belirsiz → reward kaybı. Tek source of truth:
// startLFALeaderboardRewardWorker. lfa-cycle.worker.ts dosyası transform-not-delete
// prensibi ile korundu (manual invoke veya rescue path için import edilebilir).

// Plan §60 PASS 15 (2026-04-27) — Pro tab AKTİF (iOS PASS 5).
// Trading worker'ları her zaman başlatılır; Pro tab user'ı `/processing-queue`
// POST atıyor → deployment.worker job execute eder → pozisyon DB'ye yazılır.
// Eski `LFA_ONLY_LAUNCH` env-gate kaldırıldı (Plan §57 PASS 1 sanitize landed).
// X207: TEK ortak kapanış. SIGTERM/SIGINT → bütün işçiler durur (uçuştaki iş biter
// ya da süre dolar) → Redis/Prisma kapanır → `process.exit` (sınırlı süre). İşçiler
// sinyali kendileri dinlemez; durdurucularını burada kayda geçirirler.
const isciler: Durdurucu[] = [];
const isci = (ad: string, dur: () => unknown): void => {
  isciler.push({ ad, dur });
};
const acikIse = async (c: { isOpen: boolean; quit: () => Promise<unknown> }): Promise<void> => {
  if (c.isOpen) await c.quit();
};
surecKapanisiKur({
  isciler,
  kaynaklar: [
    { ad: 'redis.subscriber', dur: () => acikIse(subscriber) },
    { ad: 'redis.publisher', dur: () => acikIse(publisher) },
    { ad: 'prisma', dur: () => prisma.$disconnect() },
  ],
  logger,
});

(async () => {
  logger.info('[WorkerRunner] bootstrap');
  await initRedis();

  const activeMissionWorker = new ActiveMissionWorker({ prisma, logger, publisher, subscriber });
  const marketDeploymentWorker = new MarketDeploymentWorker();
  const deploymentWorker = new DeploymentWorker({
    prisma,
    logger,
    publisher,
    subscriber,
    createActiveMissionWithEvent,
  });

  await activeMissionWorker.start();
  isci('activeMission', () => activeMissionWorker.stop());
  await deploymentWorker.start();
  isci('deployment', () => deploymentWorker.stop());
  await marketDeploymentWorker.start();
  isci('marketDeployment', () => marketDeploymentWorker.close());
  logger.info('[WorkerRunner] trading workers started (activeMission/deployment/marketDeployment)');

  const campaignWorker = new CampaignWorker({
    prisma,
    logger,
    executeCampaign: executeNotificationCampaign,
    getDueCampaignsIds,
  });
  const pushWorker = new PushWorker({
    logger,
    processPushBatch,
  });
  const notificationEventWorker = new NotificationEventWorker();
  const leaderboardWorker = new LeaderboardWorker();
  const rewardWorker = new RewardWorker();
  const analyticsWorker = new AnalyticsWorker(); // FAZ-0

  await campaignWorker.start();
  isci('campaign', () => campaignWorker.stop());
  await pushWorker.start();
  isci('push', () => pushWorker.stop());
  await notificationEventWorker.start();
  isci('notificationEvent', () => notificationEventWorker.stop());
  await leaderboardWorker.start();
  isci('leaderboard', () => leaderboardWorker.stop());
  await rewardWorker.start();
  isci('reward', () => rewardWorker.stop());
  await analyticsWorker.start();
  isci('analytics', () => analyticsWorker.stop());

  // initializeJobs() runs only in the API process (server.ts) — not in worker
  // to avoid duplicate CoinGecko requests and rate limiting
  
  // Start LFA Background Engine
  isci('lfaDecay', startLFADecayWorker());
  isci('lfaFire', startLFAFireWorker());
  // Çağrı satırı çıplak kalır: içerik defterlerinin kanal kanıtı (set-merdiveni · envanter-haritası · düzen-defteri).
  startLFALeaderboardRewardWorker();
  isci('lfaLeaderboardReward', stopLFALeaderboardRewardWorker);
  // Bot oyuncular — BOTS_ENABLED kapalıyken boş döner (kapalı doğar).
  isci('botPlayer', startBotPlayerWorker());
  isci('skArcade', startSkArcadeWorker()); // M3 · S4-A: 22 arcade havuzunun kilit/kapanışı, 1 sn (süreç içi setTimeout kalktı)
  isci('skLfk', startSkLfkWorker()); // M4 · S5-a: LSA odak seansı bitişi + 10 dk'lık LASER koşusu süpürmesi, 1 sn
  // M3-S4-B: SK olay piyasalarının kilidi + çözümü (10 sn).
  isci('skEtkinlik', startSkEtkinlikWorker());
  isci('skArena', startSkArenaWorker()); // M4 · S5-c: düello kuyruğu 2 sn, düello/royale tiki 1 sn
  isci('skAjan', startSkAjanWorker()); // S6 · sk-ajan: SK·AI izleme/koşul 1 sn · ilk 100 düşüşü 10 sn · kesim haberi 60 sn + sk:cutoff
  isci('skTrain', startSkTrainWorker()); // Train · TS-1: açık turlar — kapanmış mum, geri dolum, VOID; 1 sn
  isci('skZorunluAkis', startSkZorunluAkisWorker()); // Blok 517 A2: forceOrder BTC/ETH/SOL → sk:liq; SK_LIQ_STREAM_ENABLED kapalı doğar
  // Plan §60 PASS 20 — `lfa-cycle.worker.ts` cron schedule'ları kaldırıldı.
  // startLFALeaderboardRewardWorker zaten aynı 3 cron'u (daily/weekly/monthly)
  // kuruyor; duplicate schedule reward distribution race riski yaratıyordu.

  logger.info('[WorkerRunner] LFA reward crons live via startLFALeaderboardRewardWorker (Plan §60 PASS 20)');
})().catch(error => {
  // FAIL-FAST BURADA KALIR (2026-08-05): `initRedis` artık süreci kendisi
  // öldürmüyor, çünkü orası paylaşılan altyapı — kararı çağıran verir. API
  // Redis'siz kısmen iş görebilir (DB okumaları, /health), ama BU süreç
  // göremez: kuyruklar, pub/sub ve likidasyon akışının tamamı Redis üstünde
  // durur. Sessizce yarı ölü bir worker, hiç çalışmayan worker'dan tehlikelidir
  // (pozisyonlar kapanmaz, ödüller dağıtılmaz), o yüzden çıkıp PM2'ye
  // yeniden başlatma şansı veriyoruz.
  logger.error('[WorkerRunner] bootstrap failed', { error });
  process.exit(1);
});
