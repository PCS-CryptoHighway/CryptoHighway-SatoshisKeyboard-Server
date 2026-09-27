/**
 * SALT-OKUNUR DENETİM — "harvest çift ödeme deliği bugüne kadar ne kadar sızdırdı?"
 *
 *   npx tsx scripts/audit-harvested-open-positions.ts [--top 20] [--json]
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * DELİK
 *
 * `harvestOpenProfits` OPEN pozisyonun TÜM kârını öder, `deploymentIndex`'i
 * düşürmez ve ödediği tutarı hiçbir yere yazmazdı. Pozisyon sonradan
 * kapandığında `closeActiveMission` AYNI girişten AYNI kârı yeniden hesaplayıp
 * TEKRAR öder. `actioned = false` kapısı sayesinde pozisyon başına TAM BİR KEZ
 * ikilenir — "sonsuz para" değil, ama yoktan para basmadır.
 *
 * `settledP1x` kolonu bunu bundan SONRASI için kapatır. GEÇMİŞ satırlar geri
 * hesaplanamaz: harvest anındaki fiyat hiçbir yerde kayıtlı değil. Uydurma bir
 * backfill yazmaktansa büyüklüğü BİLEREK yaşamak dürüsttür — bu script o
 * büyüklüğü RAKAMLA basar.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * ÇIKTI
 *   LEGACY_HARVESTED : `status=OPEN, actioned=true, settledP1x=0` ⇒ harvest
 *                      edilmiş ama ödenen tutarı kayıtlı OLMAYAN satırlar.
 *                      Bunlar kapanışta ikinci ödemeyi ALIR.
 *   estimatedCeiling : ŞU ANKİ fiyatla hesaplanan pozitif PnL toplamı. Bu bir
 *                      TAHMİNİ ÜST SINIRDIR, gerçek sızıntı değildir: gerçek
 *                      tutar harvest ANINDAKİ fiyattan doğdu ve o fiyat yok.
 *   PRICE_MISSING    : ölçülemedi (fiyat künyesi FALLBACK veya sembol tanınmıyor)
 *                      ⇒ tahmin ALT SINIRDIR.
 *
 * GARANTİ: yalnız `findMany` + Redis `GET`. UPDATE/INSERT/DELETE YOK.
 *
 * EXIT KODLARI
 *   0 — rapor üretildi (LEGACY_HARVESTED > 0 olabilir; bu operatör bilgisidir)
 *   2 — fiyat ölçülemeyen satır var ⇒ tahmin alt sınırdır
 *   1 — script hatası
 */

import '../src/core/config/env'; // ORTAM İLK — redis.ts REDIS_URL'i .env'den görsün (2026-09-27)
import { ActiveMissionStatus } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';

import prisma from '../src/core/config/db';
import redisClient, { initRedis } from '../src/core/config/redis';
import { calculatePnL } from '../src/utils/p1xelScore';
import { getQuotedPrice } from '../src/features/leverage/data-provider/grid-feed.service';

type Row = {
  id: string;
  userId: string;
  symbol: string;
  side: string;
  margin: string;
  entry: string;
  price: string;
  estimatedOverpay: string;
  measured: boolean;
};

async function main() {
  const topArg = process.argv.indexOf('--top');
  const top = topArg > -1 ? Math.max(1, parseInt(process.argv[topArg + 1] ?? '20', 10)) : 20;
  const asJson = process.argv.includes('--json');

  await initRedis();

  const positions = await prisma.activeMission.findMany({
    where: {
      status: ActiveMissionStatus.OPEN,
      actioned: true,
      settledP1x: new Decimal(0),
    },
  });

  const symbols = Array.from(new Set(positions.map(p => p.symbol)));
  const prices = new Map<string, Decimal>();
  for (const symbol of symbols) {
    try {
      // Yer tutucu fiyat (FALLBACK) ölçüm SAYILMAZ — "bilinmiyor" olarak
      // raporlanır. Uydurma bir rakamla sızıntı tahmini basmak, düzeltmeye
      // çalıştığımız yalanın raporlama sürümü olurdu.
      const quoted = await getQuotedPrice(symbol);
      if (quoted.source === 'PROXY') prices.set(symbol, quoted.price);
    } catch {
      /* sembol tanınmıyor ⇒ ölçülemedi */
    }
  }

  let estimatedCeiling = new Decimal(0);
  let priceMissing = 0;
  const users = new Set<string>();
  const rows: Row[] = [];

  for (const pos of positions) {
    users.add(pos.userId);
    const price = prices.get(pos.symbol) ?? null;
    let overpay = new Decimal(0);
    if (price) {
      const pnl = calculatePnL(pos, price);
      overpay = Decimal.max(new Decimal(0), pnl);
      estimatedCeiling = estimatedCeiling.plus(overpay);
    } else {
      priceMissing += 1;
    }
    rows.push({
      id: pos.id,
      userId: pos.userId,
      symbol: pos.symbol,
      side: String(pos.side),
      margin: pos.baseEnergy.toFixed(2),
      entry: pos.deploymentIndex.toFixed(2),
      price: price ? price.toFixed(2) : '—',
      estimatedOverpay: price ? overpay.toFixed(2) : '—',
      measured: !!price,
    });
  }

  process.exitCode = priceMissing > 0 ? 2 : 0;

  if (asJson) {
    console.log(
      JSON.stringify(
        {
          legacyHarvested: positions.length,
          affectedUsers: users.size,
          priceMissing,
          estimatedCeiling: estimatedCeiling.toFixed(2),
          worst: [...rows]
            .sort((a, b) => Number(b.estimatedOverpay === '—' ? 0 : b.estimatedOverpay) -
              Number(a.estimatedOverpay === '—' ? 0 : a.estimatedOverpay))
            .slice(0, top),
        },
        null,
        2,
      ),
    );
    return;
  }

  console.log('');
  console.log('══════════════════════════════════════════════════════════════');
  console.log(' HARVEST ÇİFT ÖDEME DENETİMİ — SALT OKUNUR');
  console.log('══════════════════════════════════════════════════════════════');
  console.log(` LEGACY_HARVESTED (OPEN, actioned, settledP1x=0) : ${positions.length}`);
  console.log(` etkilenen kullanıcı                             : ${users.size}`);
  console.log(` ölçülemeyen (fiyat yok / yer tutucu)            : ${priceMissing}`);
  console.log(` TAHMİNİ ÜST SINIR (şu anki fiyatla)             : ${estimatedCeiling.toFixed(2)}`);
  console.log('');
  console.log(' NOT: gerçek sızıntı harvest ANINDAKİ fiyattan doğdu ve o fiyat');
  console.log(' hiçbir yerde kayıtlı değil ⇒ GERİ HESAPLANAMAZ. Bu sayı bir');
  console.log(' TAHMİNDİR; backfill YAZILMAZ. `settledP1x` bundan SONRASINI kapatır.');
  if (priceMissing > 0) {
    console.log(' ⚠  Ölçülemeyen satır var ⇒ tahmin ALT SINIRDIR. (exit 2)');
  }
  console.log('');

  const worst = rows.filter(r => r.measured).slice(0, top);
  if (worst.length) {
    console.log(` En büyük ${worst.length} satır:`);
    console.log('  id        symbol     side        margin       entry        price     tahmini fazla ödeme');
    for (const r of worst) {
      console.log(
        `  ${r.id.slice(0, 8)}  ${r.symbol.padEnd(9)} ${r.side.padEnd(10)} ` +
          `${r.margin.padStart(11)}  ${r.entry.padStart(11)}  ${r.price.padStart(9)}  ` +
          `${r.estimatedOverpay.padStart(18)}`,
      );
    }
    console.log('');
  }
}

main()
  .catch(e => {
    console.error('DENETİM HATASI:', e?.message ?? e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    try {
      await redisClient.quit();
    } catch {
      /* zaten kapalı */
    }
    process.exit();
  });
