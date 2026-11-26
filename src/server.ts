import './core/config/env';
// 🔴 EMNİYET AĞI EN ÖNCE — yakalanmayan bir reddi sunucuyu ÖLDÜREMEZ.
// Node 20'de varsayılan davranış SONLANDIRMAKTIR ve bu depoda 61 ateşle-unut
// çağrı var; bir telemetri hatası bütün canlı WS bağlantılarını koparırdı.
import { emniyetAginiKur } from './core/process/safety-net';
import { bonjourYayiniBaslat } from './core/process/bonjour-yayini';
import app from './app';
import logger from './core/config/logger';
import { portOku } from './core/config/port';
import { WebSocketServer } from 'ws';
import http from 'http';
import cron from 'node-cron';
import prisma from './core/config/db';
import { initRedis, publisher, subscriber } from './core/config/redis';
import { surecKapanisiKur, type Durdurucu } from './core/process/surec-kapanisi';
import { apiKapanisIscileri } from './core/process/api-kapanisi';
import { redisHazirOluncaKur } from './core/process/redis-hazir-kurulum';
import { initializeRedisSubscriptionsForWs, initWebSocketServer } from './sockets/wssOnline';
import { initializeJobs } from './jobs/scheduler';
import { startBinancePriceStream, stopBinancePriceStream } from './features/market/binance.service';
import { backfillTradePairsForOwnedItems } from './features/marketplace/pair/trade.pair.service';
// LiquidationWatcher is dynamically imported during boot to avoid pulling its
// transitive dependency graph (activeMission.service → leaderboard/notification/
// memoryCore/etc.) into server.ts module-init time. An eager named import here
// caused a circular dependency where `backfillTradePairsForOwnedItems` was read
// as `undefined` from the trade_pair_service namespace before initialization
// completed (commit 23d7e2e crashed boot with "is not a function").

const portSonucu = portOku(process.env.PORT);
if (portSonucu.gecersiz) {
  logger.warn(`PORT geçersiz, varsayılan ${portSonucu.port} kullanılıyor.`);
}
const PORT = portSonucu.port;
const HOST = process.env.HOST || '127.0.0.1'; // Lokal için 127.0.0.1 iyi

emniyetAginiKur();

async function bootstrap() {
  let redisReady = false;
  try {
    await initRedis();
    logger.info('✅ Redis initialized.');
    redisReady = true;
  } catch (err) {
    // BU YOL ARTIK GERÇEKTEN ÇALIŞIYOR (2026-08-05). Önceden `initRedis`
    // hatayı dışarı vermeden `process.exit(1)` çağırdığı için buradaki
    // yakalayıcı ve aşağıdaki üç `redisReady` dalı ölü koddu: Redis kısa süre
    // düşse API hiç ayağa kalkmıyordu. Şimdi süreç ayakta kalır, DB'ye dayanan
    // uçlar çalışmaya devam eder ve durum SESSİZ DEĞİLDİR — `/health` Redis'i
    // `error` olarak bildirip 503 döner. (Mesajdaki "FATAL" sözcüğü, log
    // tabanlı uyarıları bozmamak için olduğu gibi bırakıldı.)
    logger.error('❌ FATAL: Redis could not be initialized! Real-time updates will fail.', {
      error: err,
    });
  }

  const server = http.createServer(app);

  const wss = new WebSocketServer({ server });

  // X219: API'nin TEK ortak kapanışı (X207 `surec-kapanisi`). SIGTERM/SIGINT → yeni istek/bağlantı/olay alınmaz,
  // uçuştaki HTTP isteği ve kayıtlı turlar (`ucustakiIs`: fiyat turu, SK_1 olayı, gözcü nabız işleri, cron turu) biter
  // ya da süre dolar → Redis + Prisma kapanır → `process.exit(0)` (süre dolduysa 1). Node varsayılanı süreci 0,13 sn'de
  // öldürüp bunları yarıda kesiyordu.
  const kapanisIscileri: Durdurucu[] = [
    ...apiKapanisIscileri(server, wss),
    { ad: 'cron', dur: () => cron.getTasks().forEach((t) => void t.stop()) },
    { ad: 'binance', dur: () => stopBinancePriceStream() },
    {
      ad: 'liquidationWatcher',
      dur: () => import('./features/leverage/activeMission/liquidation.watcher').then((m) => m.stopLiquidationWatcher()),
    },
  ];
  const acikIse = async (c: { isOpen: boolean; quit: () => Promise<unknown> }): Promise<void> => {
    if (c.isOpen) await c.quit();
  };
  surecKapanisiKur({
    isciler: kapanisIscileri,
    kaynaklar: [
      { ad: 'redis.subscriber', dur: () => acikIse(subscriber) },
      { ad: 'redis.publisher', dur: () => acikIse(publisher) },
      { ad: 'prisma', dur: () => prisma.$disconnect() },
    ],
    logger,
  });

  initWebSocketServer(wss);

  // #466: WS Redis abonelikleri + LiquidationWatcher Redis subscriber HAZIR olunca
  // kurulur — açılışta hazırsa hemen, değilse ilk `ready`de (eskiden açılışta Redis
  // yoksa bir kez atlanıp bir daha denenmiyordu: telefona canlı fiyat gitmiyor,
  // tasfiye bekçisi kapalı kalıyordu). Yeniden bağlanmada ikinci kez kurulmaz.
  // #468: kurulumu düşen iş (ör. bekçinin DB okuması) Redis olayını beklemeden
  // geri çekilmeli zamanlayıcıyla yeniden denenir (1 sn → 60 sn üst sınır).
  //
  // Defense-in-depth: API process also runs liquidation checks against the
  // `market:price_update` stream so margin-exhausted positions auto-close
  // even if `run-worker` (ActiveMissionWorker) is down. Dynamic import keeps
  // the watcher's heavy dependency graph out of server.ts init phase.
  const redisHazirKurulum = redisHazirOluncaKur({
    istemci: subscriber,
    isler: [
      { ad: 'wsRedisSubscriptions', kur: () => initializeRedisSubscriptionsForWs(wss) },
      {
        ad: 'liquidationWatcher',
        kur: () => import('./features/leverage/activeMission/liquidation.watcher').then((m) => m.startLiquidationWatcher()),
      },
    ],
    logger,
  });
  // X219: kapanıştan sonra gelen `ready` hiçbir işi başlatmaz (ilk durdurucu).
  kapanisIscileri.unshift({ ad: 'redisHazirKurulum', dur: () => redisHazirKurulum.durdur() });

  // Start scheduled jobs (CoinGecko proxy, caravan, rewards, etc.)
  initializeJobs();

  // PARA YOLU KALKANI (T0-4) — vitrin bütünlüğü boot invariantı + 15dk cron.
  // DURDURMAZ, YAZMAZ: ihlaller belleğe alınır; /health 'degraded' bildirir
  // (HTTP 200 kalır), D1 kapıları ödeme ÖNCESİ satışı susturur.
  void import('./features/purchase/storefront-guard')
    .then(m => m.startStorefrontGuard())
    .catch(err => logger.error('❌ Failed to start StorefrontGuard', { err }));

  // BAYRAK TOHUMU (2026-09-28, DENETIM-M1D-E2E §B4) — eksik faz bayrakları
  // KAPALI doğar; var olan satıra dokunulmaz. Açılışı durdurmaz.
  void import('./features/configuration/feature-flag.service')
    .then(m => m.acilistaBayraklariTohumla())
    .catch(err => logger.error('❌ Failed to seed feature flags', { err }));

  // KESİM TOHUMU (2026-10-02) — günlük kesimin ödeyeceği eşya satırları
  // (GOLD · H2O) DB'de var mı; eksikse TEK satır + /health `skCutoff`.
  // Açılışı DURDURMAZ, hiçbir şey YAZMAZ (`kesim.tohum` başlığı).
  void import('./features/sk-kesim/kesim.tohum')
    .then(m => m.acilistaKesimTohumunuDenetle())
    .catch(err => logger.error('❌ Failed to check cutoff seed', { err }));

  if (process.env.BINANCE_WS_ENABLED === 'true') {
    startBinancePriceStream();
  }

  server.listen(PORT, HOST, () => {
    logger.info(`🚀 Server is running on http://${HOST}:${PORT}`);
    // YEREL SUNUCU BONJOUR YAYINI (2026-09-28, sk-bonjour) — TestFlight bu
    // Mac'i adıyla değil `_skgame._tcp` servis türüyle bulur. `SK_BONJOUR_ENABLED`
    // kapalı doğar; NODE_ENV=production ve macOS dışı her ortamda no-op.
    const bonjour = bonjourYayiniBaslat({
      port: PORT,
      host: HOST,
      log: { info: (m) => logger.info(m), warn: (m) => logger.warn(m) },
    });
    if (bonjour) kapanisIscileri.push({ ad: 'bonjour', dur: () => bonjour.durdur() });
    if (!redisReady) {
      logger.warn('🚨 Redis not connected at boot — WS subscriptions + LiquidationWatcher start when Redis becomes ready.');
    }
    // Drop'lardan önce alınmış item'ler için pair garantile (idempotent,
    // fire-and-forget). Auto-pair-on-drop fix yalnızca yeni drop'ları
    // kapsıyor; pre-existing inventory'nin terminal'de Owned olarak
    // görünmesi için bu backfill gerekli. Boot-critical değil — namespace
    // resolution prod'da bir kez "is not a function" attı (commit 23d7e2e
    // sonrası rebuild) ve listen callback throw etti, API 502'ye düştü.
    // Try/catch ile sarmalı: backfill başarısız olsa bile API ayakta kalır.
    try {
      const result = backfillTradePairsForOwnedItems();
      if (result && typeof (result as Promise<void>).catch === 'function') {
        (result as Promise<void>).catch(err =>
          logger.error('TradePair backfill failed (non-fatal)', { err: String(err) }),
        );
      }
    } catch (err) {
      logger.error('TradePair backfill not invokable (non-fatal)', { err: String(err) });
    }
  });
}

bootstrap();
