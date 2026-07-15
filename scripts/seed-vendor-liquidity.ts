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
 *  - Miktarlar sınırlı (pair başına 12 adet, 3 fiyat kademesi); tükendiğinde
 *    script yeniden çalıştırılır (idempotent: önce vendor'un açık emirlerini
 *    iptal eder, sonra taze defter kurar).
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

const VENDOR_ID = 'system_caravan_trader';
const VENDOR_USERNAME = 'caravan_trader';
const VENDOR_EMAIL = 'caravan@cryptohighway.internal';

/** Item başına GOLD referans fiyatı (kademe 1). Kaynak: bootstrap-market
 *  referansları (FireMaster 35) + tier mantığı (Omegatsu geç-oyun ustası). */
const GOLD_PRICES: Record<string, number> = {
  // LFA ustaları (çekirdek ilerleme ekipmanı)
  FIRE_MASTER: 35,
  REFINE_MASTER: 40,
  ATACK_MASTER: 45,
  APS_MASTER: 55,
  OMEGATSU_MASTER: 90,
  // Crypto ekipmanı
  KEYBOARD: 30,
  // Aksesuarlar
  MOMENTUM_LENS: 50,
  PRISM_REFRACTOR: 50,
  CRITICAL_OVERDRIVE: 60,
  // Tüketilebilir scroll'lar
  REFINEMENT_BOOST_SCROLL: 15,
  REFINEMENT_COPY_SCROLL: 20,
  // Koleksiyon silahları (ITM_*)
  ITM_001: 25, // Chaos Blade
  ITM_002: 8, // Maymun Kılıcı
  ITM_003: 6,
  ITM_004: 12,
  ITM_005: 15,
  ITM_006: 6,
  ITM_007: 18,
  ITM_008: 10,
  ITM_009: 12,
  ITM_010: 10,
  ITM_011: 20,
  ITM_013: 14,
  ITM_015: 14,
};

/** Defter derinliği: [adet, fiyat çarpanı] — taban fiyattan yukarı kademeli. */
const DEPTH: Array<[number, number]> = [
  [3, 1.0],
  [4, 1.06],
  [5, 1.15],
];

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
    const base = GOLD_PRICES[code];
    if (!base) {
      console.log(`  ? fiyat haritasında yok, atlandı: ${code}`);
      continue;
    }
    const totalQty = DEPTH.reduce((s, [q]) => s + q, 0);
    const quote = pair.quoteItem?.itemCode ?? pair.quoteAsset;
    console.log(`${code}/${quote} — grant ${totalQty}, kademeler:`);

    if (!DRY_RUN) {
      await prisma.$transaction(tx => addUserItemByCode(tx, VENDOR_ID, code, totalQty, 0));
    }

    for (const [qty, mul] of DEPTH) {
      const price = Math.max(1, Math.ceil(base * mul));
      console.log(`  SELL ${qty} @ ${price} ${quote}`);
      if (!DRY_RUN) {
        await createMarketDeployment({
          userId: VENDOR_ID,
          techNetworkId: pair.id,
          side: 'SELL',
          type: 'LIMIT',
          quantity: qty,
          price: String(price),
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
