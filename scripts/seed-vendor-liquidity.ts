/**
 * Vendor (Hazine) Likidite Tohumu — Terminal marketplace cold-start çözümü.
 *
 * SORUN: Order book P2P; oyuncu yokken defter boş → Buy tarafında alınacak
 * hiçbir şey yok (day-one ilk izlenim + App Review deneyimi ölür).
 *
 * ÇÖZÜM: Sistem vendor hesabı ("caravan_trader") 24 ITEM/GOLD pair'inin
 * tamamına kademeli LIMIT SELL koyar. Mevcut createMarketDeployment servisi
 * kullanılır → item rezervasyonu/eşleşme kuralları birebir işler.
 *
 * EKONOMİ GÜVENLİĞİ:
 *  - Vendor YALNIZ SATAR (BUY emri yok) → para basma riski sıfır; oyuncunun
 *    ödediği GOLD dolaşımdan çıkar (deflasyonist, güvenli).
 *  - P1X-kote pair'ler (GOLD/P1X, ITM_001/P1X) BİLİNÇLİ atlanır: vendor'un
 *    GOLD satması IAP gold paketlerini baltalar (MONEY IN).
 *  - Miktarlar sınırlı (pair başına 12 adet, 3 fiyat kademesi). Bu betik
 *    defteri SIFIRDAN kurar (idempotent: önce açık emirleri iptal eder).
 *    ⚠ TÜKENME ARTIK ELLE DOLDURULMUYOR — `src/jobs/vendor-restock.job.ts`
 *    saat başı eksik kademeleri tamamlar. Bu satır bir zamanlar "tükendiğinde
 *    script yeniden çalıştırılır" diyordu: vitrinin ömrü, birinin ssh ile
 *    girip komut yazmasına bağlıydı ve tükeniş SESSİZDİ.
 *
 * TEMİZLİK: price=NULL kalmış eski MARKET emirleri (May dönemi, #14 öncesi)
 * eşleşme motorunda `opposite.price!` çökmesine yol açar → sistemce iptal
 * edilir. Test hesaplarının bozuk fiyatlı açık emirleri de temizlenir
 * (kontrollü açılış defteri).
 *
 * KULLANIM (prod):
 *   DRY_RUN=1 npx tsx scripts/seed-vendor-liquidity.ts   # sadece plan yazar
 *   npx tsx scripts/seed-vendor-liquidity.ts             # uygular
 */

import prisma from '../src/core/config/db';
import { addUserItemByCode } from '../src/features/user/item/user.item.service';
import {
  createMarketDeployment,
  cancelMarketDeploymentBySystem,
} from '../src/features/marketplace/deployment/market.deployment.service';

const DRY_RUN = process.env.DRY_RUN === '1';

// ═══ SABİTLER ARTIK BURADA DEĞİL (2026-08-22) ═════════════════════════════
// `VENDOR_ID` / `GOLD_PRICES` / `DEPTH` bu dosyanın gövdesindeydi ve o yüzden
// YALNIZ elle çalıştırılan bu betiğe aitti. Vitrini besleyecek cron
// (`src/jobs/vendor-restock.job.ts`) onlara ULAŞAMAZDI; kopyalasaydı iki
// defter doğar ve biri güncellenince öteki SESSİZCE ayrışırdı. Tek kaynak:
import {
  VENDOR_ID,
  VENDOR_USERNAME,
  VENDOR_EMAIL,
  hedefKademeler,
  toplamAdet,
} from '../src/features/marketplace/vendor/vendor-liquidity.config';

async function main() {
  console.log(`=== Vendor Likidite Tohumu ${DRY_RUN ? '(DRY RUN)' : ''} ===\n`);

  // 1) Aktif ITEM-kote pair'ler (P1X-kote bilinçli hariç — IAP koruması)
  const pairs = await prisma.techNetwork.findMany({
    where: { status: 'ACTIVE', quoteAsset: { not: 'P1X' } },
    include: { baseItem: true, quoteItem: true },
  });
  console.log(`Hedef pair sayısı: ${pairs.length}\n`);

  // 2) Mevcut açık emirleri raporla + iptal listesi çıkar
  const openOrders = await prisma.marketDeployment.findMany({
    where: { status: { in: ['OPEN', 'PARTIAL'] } },
    select: { id: true, userId: true, side: true, price: true, remainingQty: true },
  });
  console.log(`Temizlenecek açık emir: ${openOrders.length}`);
  for (const o of openOrders) {
    console.log(
      `  - ${o.side} qty:${o.remainingQty} fiyat:${o.price ?? 'NULL(!)'} user:${o.userId.slice(0, 8)}`,
    );
  }

  if (!DRY_RUN) {
    for (const o of openOrders) {
      const ok = await cancelMarketDeploymentBySystem(o.id);
      if (!ok) console.log(`  ! iptal edilemedi: ${o.id}`);
    }
    console.log('Temizlik tamam.\n');

    // 3) Vendor hesabı (idempotent)
    await prisma.user.upsert({
      where: { id: VENDOR_ID },
      update: {},
      create: {
        id: VENDOR_ID,
        username: VENDOR_USERNAME,
        email: VENDOR_EMAIL,
        provider: 'SYSTEM',
        platform: 'SERVER',
        identities: {},
        status: 'ACTIVE',
        isBot: true,
      },
    });
    console.log(`Vendor hazır: ${VENDOR_USERNAME}\n`);
  }

  // 4) Her pair için: item grant + kademeli SELL
  let placed = 0;
  for (const pair of pairs) {
    const code = pair.baseItem.itemCode;
    // Merdiven (adet + fiyat) TEK yerde hesaplanır: vendor-liquidity.config.
    // Cron aynı fonksiyonu çağırır → tohum ile yeniden-stok aynı defteri kurar.
    const kademeler = hedefKademeler(code);
    if (!kademeler) {
      console.log(`  ? fiyat haritasında yok, atlandı: ${code}`);
      continue;
    }
    const totalQty = toplamAdet(kademeler);
    const quote = pair.quoteItem?.itemCode ?? pair.quoteAsset;
    console.log(`${code}/${quote} — grant ${totalQty}, kademeler:`);

    if (!DRY_RUN) {
      await prisma.$transaction(tx =>
        addUserItemByCode(tx, VENDOR_ID, code, totalQty, 0, 'EARNED', 'UNKNOWN'),
      );
    }

    for (const { adet, fiyat } of kademeler) {
      console.log(`  SELL ${adet} @ ${fiyat} ${quote}`);
      if (!DRY_RUN) {
        await createMarketDeployment({
          userId: VENDOR_ID,
          techNetworkId: pair.id,
          side: 'SELL',
          type: 'LIMIT',
          quantity: adet,
          price: String(fiyat),
        });
        placed++;
      }
    }
  }

  console.log(`\n=== Bitti: ${DRY_RUN ? 'plan yazıldı (uygulanmadı)' : placed + ' emir kondu'} ===`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
    // Deployment servisi import'u BullMQ/Redis bağlantısı açar ve süreci
    // canlı tutar — iş bitince açık çıkış şart.
    process.exit(0);
  })
  .catch(async e => {
    console.error('HATA:', e);
    await prisma.$disconnect();
    process.exit(1);
  });
