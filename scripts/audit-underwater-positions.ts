/**
 * SALT-OKUNUR DENETİM — "bu deploy kaç pozisyonu likide eder?"
 *
 *   npx tsx scripts/audit-underwater-positions.ts [--top 20] [--json] [--listen 3000]
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * NEDEN VAR
 *
 * `hydratePubSubMission` düzeltmesinden ÖNCE, `activeMissions:change`
 * kanalından gelen pozisyonlar `liquidation.watcher` içinde `calculatePnL`
 * çağrısında `baseEnergy.times is not a function` fırlatıyordu; catch bloğu
 * `continue` ediyordu. Yani o pozisyonlar bugüne kadar HİÇ likidasyon kontrolü
 * GÖRMEDİ. Düzeltme canlıya çıktığı an, birikmiş sualtı pozisyonlar İLK FİYAT
 * TICK'İNDE topluca likide olur — gerçek oyuncu zararı.
 *
 * Bu script deploy'dan ÖNCE, canlı fiyatlarla, TEK BİR SATIRA BİLE DOKUNMADAN
 * o sayıyı verir. Karar operatöründür.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * GARANTİLER
 *   • Yalnız `findMany` + Redis `GET` yapar. UPDATE/INSERT/DELETE YOK, publish
 *     YOK, `closeActiveMission` çağrısı YOK.
 *   • Likidasyon kararını üretimin TEK karar noktasından okur
 *     (`isPastLiquidationThreshold`) — script ile watcher ayrışamaz.
 *   • PnL'i üretimin TEK formülünden okur (`calculatePnL`) — kopya matematik yok.
 *   • Fiyatı CANLI LİKİDASYONUN kaynağından okur (`market:price_update` akışı,
 *     `liquidation.watcher`'ın dinlediği kanal); akış sessizse `proxy:price:*`
 *     cache'ine düşer ve BUNU KÜNYELER (bkz. aşağıdaki fiyat kaynağı notu).
 *
 * ÇIKTI
 *   AT_RISK       : şu anki fiyatla eşiği aşmış ⇒ deploy sonrası (pencere
 *                   kapanınca) LİKİDE OLUR. Asıl bakılacak sayı budur.
 *   NEAR          : teminatının ≥%80'ini kaybetmiş ama eşiği aşmamış ⇒ küçük
 *                   bir fiyat hareketiyle AT_RISK'e geçer.
 *   HEALTHY       : ölçülebilen ve eşikten uzak olan.
 *   PRICE_MISSING : ÖLÇÜLEMEDİ. Sağlıklı DEĞİL, riskli de DEĞİL — BİLİNMİYOR.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * FİYAT KAYNAĞI — CANLI LİKİDASYONLA AYNI OLMALI (denetim bulgusu 2026-08-03, M3)
 *
 * Önceki sürüm fiyatı YALNIZ `proxy:price:*` (Redis GET, TTL 60 sn) anahtarından
 * okuyordu. Canlı likidasyonu tetikleyen `liquidation.watcher` ise fiyatı
 * `market:price_update` PUB/SUB akışından alır. İkisi normalde aynı Binance
 * flush'ından yazılır (`binance.service.flushPricesToRedis` aynı buffer'dan hem
 * `setEx(proxy:price:*)` hem `publish(market:price_update)` yapar) ama AYRIŞIR:
 *   • akış duraksarsa cache 60 sn'ye kadar ESKİ değeri taşır,
 *   • `BINANCE_WS_ENABLED != 'true'` iken cache'i 30 sn'de bir CoinGecko cron'u
 *     yazar ve pub/sub kanalı HİÇ yayın yapmaz ⇒ farklı borsa, farklı rakam.
 *
 * Artık script ÖNCE watcher'ın kanalını dinler (`--listen`, varsayılan 3000 ms)
 * ve o fiyatlarla ölçer. Bir taban için akıştan tick gelmezse cache'e düşer,
 * ama bu düşüş RAPORDA AÇIKÇA yazar ("rakamlar YAKLAŞIKTIR") ve iki kaynağın
 * ikisi de varsa aradaki SAPMA yüzde olarak basılır. Sessiz ayrışma yok.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * NEDEN AYRI BİR `PRICE_MISSING` SINIFI (denetim bulgusu 2026-08-03)
 *
 * Hiçbir kaynaktan (akış + cache) fiyat gelmeyebilir. Önceki sürüm bu
 * pozisyonları sessizce `skipped` sayıyor ve "toplu likidasyon riski YOK"
 * basıyordu — yani script'in
 * KENDİ körlüğü, operatöre GÜVENCE gibi görünüyordu. Fiyatı olmayan pozisyon
 * HEALTHY sayılamaz.
 *
 * Artık: ölçülemeyen her pozisyon `PRICE_MISSING` olarak sayılır, fiyat
 * kapsaması `MIN_PRICE_COVERAGE`in altına düşerse rapor AÇIKÇA "GÜVENİLMEZ"
 * der ve script SIFIRDAN FARKLI exit kodu döner.
 *
 * EXIT KODLARI
 *   0 — rapor güvenilir (kapsama yeterli). AT_RISK sayısı 0'dan büyük olabilir;
 *       o bir OPERATÖR kararıdır, script'in doğruluk sorunu değildir.
 *   2 — fiyat kapsaması yetersiz ⇒ RAPORA GÜVENME, deploy etme.
 *   1 — script hatası (DB/Redis erişilemedi vb.).
 */

import '../src/core/config/env'; // ORTAM İLK — redis.ts REDIS_URL'i .env'den görsün (2026-09-27)
import { ActiveMissionStatus } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';

import prisma from '../src/core/config/db';
import redisClient, { initRedis, subscriber } from '../src/core/config/redis';
import { calculatePnL } from '../src/utils/p1xelScore';
import {
  PREVIOUS_WATCHER_THRESHOLD_RATIO,
  isPastLiquidationThreshold,
} from '../src/features/leverage/activeMission/liquidation.safety';
import {
  MAX_ACCEPTABLE_PRICE_DEVIATION_PCT,
  ResolvedPrice,
  baseOf,
  collectLiveStreamPrices,
  readProxyCachePrices,
  resolvePrice,
  summarizePriceSources,
} from '../src/features/leverage/activeMission/liquidation-price-source';
import {
  EXIT_ERROR,
  MIN_PRICE_COVERAGE,
  NEAR_LOSS_PCT,
  Row,
  UnmeasuredReason,
  classifyPosition,
  summarize,
} from './audit-underwater-positions.core';

async function main() {
  const topArg = process.argv.indexOf('--top');
  const top = topArg > -1 ? Math.max(1, parseInt(process.argv[topArg + 1] ?? '20', 10)) : 20;
  const asJson = process.argv.includes('--json');
  // Watcher'ın kanalı pub/sub'tır: "oku" yerine belirli bir süre DİNLENİR.
  // Binance flush cadence'i 500 ms ⇒ 3 sn'de normalde ~6 tick gelir.
  const listenArg = process.argv.indexOf('--listen');
  const listenMs =
    listenArg > -1 ? Math.max(0, parseInt(process.argv[listenArg + 1] ?? '3000', 10)) : 3000;

  await initRedis();

  const positions = await prisma.activeMission.findMany({
    where: { status: ActiveMissionStatus.OPEN },
  });

  // Fiyatlar bir kez okunur → tüm pozisyonlar AYNI anlık görüntüyle ölçülür.
  const bases = Array.from(
    new Set(positions.map(p => baseOf(p.symbol)).filter((b): b is string => !!b)),
  );
  // ÖNCE canlı likidasyon kaynağı (watcher'ın dinlediği kanal), SONRA cache.
  const live = await collectLiveStreamPrices({ subscriber, listenMs });
  const cache = await readProxyCachePrices({ client: redisClient, bases });

  const prices = new Map<string, Decimal>();
  const resolvedPrices: ResolvedPrice[] = [];
  const missingPrice: string[] = [];
  for (const b of bases) {
    const r = resolvePrice(b, live.prices.get(b) ?? null, cache.get(b) ?? null);
    if (r) {
      resolvedPrices.push(r);
      prices.set(b, r.price);
    } else {
      missingPrice.push(b);
    }
  }
  const priceSources = summarizePriceSources({ resolved: resolvedPrices, missingBases: missingPrice });

  const rows: Row[] = [];
  // Eşik birleştirmesinin canlı etkisi — yalnız RAPORLAMA için ikinci ölçüm.
  let atRiskAtPreviousRatio = 0;

  for (const pos of positions) {
    const base = baseOf(pos.symbol);
    const price = base ? prices.get(base) ?? null : null;

    let pnl: Decimal | null = null;
    let reason: UnmeasuredReason | undefined;
    if (!base) {
      reason = 'UNKNOWN_SYMBOL';
    } else if (!price) {
      reason = 'NO_PRICE';
    } else {
      try {
        pnl = calculatePnL(pos, price);
      } catch {
        pnl = null;
        reason = 'PNL_ERROR';
      }
    }

    // ÖLÇÜLEMEYEN POZİSYON `HEALTHY` SAYILMAZ — `classifyPosition` fiyat veya
    // pnl yoksa PRICE_MISSING döner (bkz. core dosyası + tests/side).
    rows.push(
      classifyPosition({
        id: pos.id,
        userId: pos.userId,
        symbol: pos.symbol,
        side: String(pos.side),
        baseEnergy: pos.baseEnergy,
        deploymentIndex: pos.deploymentIndex,
        price,
        pnl,
        reason,
      }),
    );

    if (pnl && isPastLiquidationThreshold(pnl, new Decimal(pos.baseEnergy), PREVIOUS_WATCHER_THRESHOLD_RATIO)) {
      atRiskAtPreviousRatio++;
    }
  }

  const s = summarize({
    rows,
    openPositions: positions.length,
    missingPriceBases: missingPrice,
    atRiskAtPreviousRatio,
  });

  // Exit kodu HER İKİ çıktı biçiminde de aynı — operatör `--json` kullansa da
  // yanlış güvenceye kapılmasın.
  process.exitCode = s.exitCode;

  if (asJson) {
    console.log(
      JSON.stringify(
        {
          ...s,
          // Fiyat kaynağı künyesi `--json` çıktısında da var — otomatik
          // kontrollerin "rakam yaklaşık mı" sorusunu sorabilmesi için.
          priceSources: {
            ...priceSources,
            liveTicks: live.ticks,
            listenMs,
            liveChannel: 'market:price_update',
            cacheKey: 'proxy:price:*',
            maxAcceptableDeviationPct: MAX_ACCEPTABLE_PRICE_DEVIATION_PCT,
            perBase: resolvedPrices.map(r => ({
              base: r.base,
              used: r.price.toFixed(6),
              source: r.source,
              live: r.livePrice ? r.livePrice.toFixed(6) : null,
              cache: r.cachePrice ? r.cachePrice.toFixed(6) : null,
              deviationPct: r.deviationPct,
            })),
          },
          worst: [...rows].sort((a, b) => b.lossPct - a.lossPct).slice(0, top),
          priceMissingRows: rows.filter(r => r.bucket === 'PRICE_MISSING').slice(0, top),
        },
        null,
        2,
      ),
    );
    return;
  }

  const pct = (n: number) =>
    s.openPositions ? ((100 * n) / s.openPositions).toFixed(1) : '0.0';

  console.log('');
  console.log('══════════════════════════════════════════════════════════════');
  console.log(' SUALTI POZİSYON DENETİMİ — SALT OKUNUR (hiçbir satır değişmedi)');
  console.log('══════════════════════════════════════════════════════════════');
  console.log(` likidasyon eşiği     : teminatın %${(s.thresholdRatio * 100).toFixed(1)}'i (TEK eşik: watcher + worker)`);
  console.log(` açık pozisyon        : ${s.openPositions}`);
  console.log(` ölçülen              : ${s.measured}  (fiyat kapsaması %${(s.priceCoverage * 100).toFixed(1)})`);
  console.log('');

  /* ── FİYAT KAYNAĞI KÜNYESİ ────────────────────────────────────────────────
   * Rakamın hangi akıştan geldiği, rakamın kendisi kadar önemlidir: canlı
   * likidasyon `market:price_update`'i görür. Cache'e düşülen her taban
   * raporun canlı yoldan AYRIŞMASI demektir ve burada açıkça yazar. */
  console.log(' FİYAT KAYNAĞI (canlı likidasyonla aynı mı?)');
  console.log(
    `   canlı akış (market:price_update) : ${priceSources.liveBases} taban, ${live.ticks} tick / ${listenMs} ms`,
  );
  console.log(`   cache (proxy:price:*)            : ${priceSources.cacheBases} taban`);
  for (const r of resolvedPrices) {
    const dev = r.deviationPct === null ? 'ölçülemedi' : `${r.deviationPct.toFixed(4)}%`;
    console.log(
      `   • ${r.base.padEnd(4)} $${r.price.toFixed(2).padStart(12)}  kaynak=${r.source.padEnd(12)}` +
        `  cache↔live sapma=${dev}`,
    );
  }
  // Uyarı yalnız GERÇEKTEN cache'e düşüldüyse basılır; ölçülecek taban yoksa
  // "yaklaşık" demek de yanlış olurdu (ölçüm hiç yapılmadı).
  if (priceSources.cacheBases > 0) {
    console.log('   ⚠  RAKAMLAR YAKLAŞIKTIR — fiyatın en az bir tabanı canlı likidasyon');
    console.log('      kaynağından (market:price_update) DEĞİL, proxy:price:* cache\'inden');
    console.log('      okundu. Watcher bu tabanda FARKLI bir fiyatla karar verebilir.');
    console.log('      (akış kapalıysa: BINANCE_WS_ENABLED != true ⇒ cache CoinGecko\'dan yazılır)');
  } else if (!resolvedPrices.length) {
    console.log('   (ölçülecek taban yok — açık pozisyon yok veya sembolleri tanınmıyor)');
  }
  if (!priceSources.deviationOk) {
    console.log(
      `   ⚠  KAYNAKLAR ARASI SAPMA %${priceSources.maxAbsDeviationPct} (sınır %${MAX_ACCEPTABLE_PRICE_DEVIATION_PCT}) —`,
    );
    console.log('      aynı pozisyon iki kaynağa göre eşiğin farklı tarafına düşebilir.');
  }
  console.log('');

  if (!s.coverageOk) {
    console.log('┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓');
    console.log('┃ ⚠  BU RAPOR GÜVENİLMEZ — FİYAT KAPSAMASI YETERSİZ           ┃');
    console.log('┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛');
    console.log(` Ölçülemeyen pozisyon : ${s.priceMissing} / ${s.openPositions}`);
    console.log(` Gereken kapsama      : ≥%${(MIN_PRICE_COVERAGE * 100).toFixed(0)}   Ölçülen: %${(s.priceCoverage * 100).toFixed(1)}`);
    if (s.missingPriceBases.length) {
      console.log(` Fiyatı düşen semboller: ${s.missingPriceBases.join(', ')}`);
    }
    console.log(' Fiyat İKİ kaynaktan denenir: canlı akış (market:price_update) ve');
    console.log(' cache (proxy:price:*, TTL 60sn). İKİSİ DE sessizse pozisyon SAĞLIKLI');
    console.log(' DEĞİL, BİLİNMEYENDİR. Aşağıdaki AT_RISK sayısı ALT SINIRDIR, gerçek');
    console.log(' sayı daha yüksek olabilir.');
    console.log(' YAP: proxy/Binance akışını ayağa kaldır, script\'i TEKRAR çalıştır.');
    console.log(' (exit 2)');
    console.log('');
  }

  console.log(` ► AT_RISK (deploy sonrası LİKİDE OLUR) : ${s.atRisk}  (%${pct(s.atRisk)})`);
  console.log(`   etkilenen kullanıcı                  : ${s.affectedUsers}`);
  console.log(`   risk altındaki teminat               : ${s.marginAtRisk}`);
  console.log(` ► NEAR (≥%${NEAR_LOSS_PCT} zarar, eşik altında)      : ${s.near}  (%${pct(s.near)})`);
  console.log(` ► HEALTHY                              : ${s.healthy}  (%${pct(s.healthy)})`);
  console.log(` ► PRICE_MISSING (ÖLÇÜLEMEDİ)           : ${s.priceMissing}  (%${pct(s.priceMissing)})`);
  console.log('');
  console.log(' EŞİK BİRLEŞTİRMESİNİN CANLI ETKİSİ');
  console.log(`   eski watcher oranı %${(s.previousWatcherThresholdRatio * 100).toFixed(1)} olsaydı AT_RISK : ${s.atRiskAtPreviousRatio}`);
  console.log(`   birleştirilmiş oran %${(s.thresholdRatio * 100).toFixed(1)} ile AT_RISK       : ${s.atRisk}`);
  console.log(`   ⇒ birleştirmenin likidasyondan kurtardığı pozisyon: ${s.thresholdDelta}`);
  console.log('');

  const worst = [...rows]
    .filter(r => r.bucket !== 'PRICE_MISSING')
    .sort((a, b) => b.lossPct - a.lossPct)
    .slice(0, top);
  if (worst.length) {
    console.log(` En kötü ${worst.length} pozisyon:`);
    console.log(
      '  bucket   id        symbol     side       margin      entry        price        pnl      zarar%',
    );
    for (const r of worst) {
      console.log(
        `  ${r.bucket.padEnd(8)} ${r.id.slice(0, 8)}  ${r.symbol.padEnd(9)} ${r.side.padEnd(10)} ` +
          `${r.margin.padStart(10)}  ${r.entry.padStart(11)}  ${r.price.padStart(11)}  ` +
          `${r.pnl.padStart(9)}  ${String(r.lossPct).padStart(6)}`,
      );
    }
    console.log('');
  }

  const missingRows = rows.filter(r => r.bucket === 'PRICE_MISSING').slice(0, top);
  if (missingRows.length) {
    console.log(` ÖLÇÜLEMEYEN ${missingRows.length} pozisyon (ilk ${top}):`);
    console.log('  id        symbol     side       margin      neden');
    for (const r of missingRows) {
      console.log(
        `  ${r.id.slice(0, 8)}  ${r.symbol.padEnd(9)} ${r.side.padEnd(10)} ` +
          `${r.margin.padStart(10)}  ${r.reason ?? 'NO_PRICE'}`,
      );
    }
    console.log('');
  }

  if (!s.coverageOk) {
    console.log(' KARAR: rapor eksik veriyle üretildi — DEPLOY ETME, kapsamayı düzelt.');
  } else if (s.atRisk) {
    console.log(' KARAR: bu sayı kabul edilebilir değilse deploy ETME.');
    console.log(' Deploy edilecekse LIQUIDATION_OBSERVE_ONLY_MS gözlem penceresi');
    console.log(' açıkken (varsayılan 120000) log\'daki WOULD_LIQUIDATE künyelerini');
    console.log(' doğrula; pencere kapanmadan geri çekilebilirsin (pm2 stop).');
    console.log(' Pencere HER İKİ SÜREKLİ yolu kapsar (liquidation.watcher +');
    console.log(' activeMission.worker) — ikinci, kapısız yol kapatıldı. ÜÇÜNCÜ yol');
    console.log(' (src/scripts/liquidate-underwater-positions.ts) operatör aracıdır ve');
    console.log(' pencereyi BİLEREK atlar; TEK eşiği kullanır ama pencere korumasız.');
  } else {
    console.log(' KARAR: şu anki fiyatlarla toplu likidasyon riski YOK.');
  }
  console.log('');
}

main()
  .catch(e => {
    console.error('DENETİM HATASI:', e?.message ?? e);
    process.exitCode = EXIT_ERROR;
  })
  .finally(async () => {
    await prisma.$disconnect();
    // `subscriber` ayrı bir bağlantıdır (canlı akışı dinlemek için açıldı) —
    // ikisi de kapatılmazsa süreç asılı kalır.
    for (const client of [subscriber, redisClient]) {
      try {
        await client.quit();
      } catch {
        /* zaten kapalı */
      }
    }
    // Argümansız `process.exit()` daha önce set edilen `process.exitCode`'u
    // korur — kapsama uyarısının exit kodu burada KAYBOLMAZ.
    process.exit();
  });
