/**
 * GENESIS PAKETİNİN ADINDAN "FOUNDER" SÖKÜLÜR — motorun yazılı hükmü.
 *
 *   dry-run (varsayılan):  npx tsx scripts/rename-genesis-pack.ts
 *   gerçek:                ALLOW_RENAME=1 npx tsx scripts/rename-genesis-pack.ts
 *
 * ═══ NEDEN VAR (hüküm zaten yazılı, bu script onu uygular) ════════════════
 * `continue-nifty-pnueli` ADIM 5, denetçinin **en ağır güven riski** dediği
 * bulgu: mağaza "ilk 10.000 **kurucu** = ÜCRETSİZ hediye" derken ücretli
 * pack de "founder" adını taşıyor. Hüküm birebir: *"ücretli pack 'founder'
 * adını TAŞIYAMAZ — 'kurucu' YALNIZ ilk-10.000 hediyesinin adıdır."*
 *
 * ═══ BUGÜN NE ÖLÇÜLDÜ (2026-08-17) ═══════════════════════════════════════
 * Çarpışmanın YARISI çözülmüş: CTA artık `founder.claimCta` =
 * "CLAIM GENESIS — %@" ve ücretsiz hediye `founder.hero.header` =
 * "◇ THE FIRST TEN THOUSAND ◇". Yani ekrandaki ÇAĞRI temiz.
 *
 * 🔴 AMA ADIN KENDİSİ HÂLÂ ÇARPIŞIYOR ve oyuncuya GİDİYOR:
 *   `PackDefinition.name`        = "Genesis Founder Pack"
 *   `PackDefinition.description` = "One-time founder bundle for the first
 *                                   travelers of the Highway."
 * ve bu ad ekrana çiziliyor — `FounderPeakCardHost.swift:173` `Text(pack.name)`
 * ile teslim onayında `PurchaseScreen.swift:2491`. Yani oyuncu ücretsiz
 * hediyenin adını ücretli bir kartın üstünde okuyor.
 *
 * ═══ NE DEĞİŞMEZ ═════════════════════════════════════════════════════════
 *  · `key` = `genesis_founder` — KİMLİK. Kod dört yerde bunu arıyor
 *    (`store-offer.service.ts:19` FOUNDER_PACK_KEY dahil). Değişirse teklif
 *    yüzeyi sessizce ölür.
 *  · `appleProductId` = `com.cryptohighway.pack.founder` — **Apple ürün
 *    kimlikleri KALICIDIR**, değiştirilemez. Bu depoda bir Product ID zaten
 *    bir kez yanlış tiple yaratılıp KALICI yandı; o ders burada da geçerli.
 *  · `founderWindowHours` = 72 — pencere GERÇEK (server saati, user.createdAt).
 *
 * ═══ GERİ ALMA (değerler burada yazılı, arkeoloji gerekmez) ═══════════════
 *   name        ← "Genesis Founder Pack"
 *   description ← "One-time founder bundle for the first travelers of the Highway."
 *
 * ═══ GÜVENLİK ════════════════════════════════════════════════════════════
 * Paket bugün KARANLIK (`active=false`) ve **0 satın alma** var (ölçüldü) →
 * hiçbir oyuncunun makbuzu bu adı taşımıyor, yani geçmişe dokunulmuyor.
 */
import prisma from '../src/core/config/db';

const KEY = 'genesis_founder';
const YENI_AD = 'Genesis Pack';
// Metin TOHUMLA BİREBİR (`src/seed/packdefinition.seed.json`) — iki kaynak
// ayrışırsa script, seed'in doğurduğu satırı yeniden yazar ve tersi.
const YENI_ACIKLAMA = 'One-time genesis bundle for the first travelers of the Highway.';

async function main() {
  const execute = process.env.ALLOW_RENAME === '1';
  console.log(execute ? '== GERÇEK KOŞUM ==' : '== DRY-RUN (ALLOW_RENAME=1 ile gerçek) ==');

  const pack = await prisma.packDefinition.findUnique({ where: { key: KEY } });
  if (!pack) {
    console.error(`!! PackDefinition yok: ${KEY} — durduruldu`);
    process.exit(1);
  }

  console.log(`\n[${KEY}] apple=${pack.appleProductId} · active=${pack.active} · $${pack.priceUsd}`);
  console.log(`  ad        : "${pack.name}"`);
  console.log(`  açıklama  : "${pack.description ?? ''}"`);

  const adTemiz = !/founder/i.test(pack.name);
  const acTemiz = !/founder/i.test(pack.description ?? '');
  if (adTemiz && acTemiz) {
    console.log('\n✅ İkisi de temiz — yapılacak iş yok (idempotent).');
    await prisma.$disconnect();
    return;
  }

  // Satın alma sayısı GÜVENLİK KAPISI: bir makbuz bu adı taşıyorsa geçmişi
  // yeniden yazmış oluruz. Bugün 0 (ölçüldü) ama varsayım yapılmaz, ÖLÇÜLÜR.
  const satis = await prisma.purchase.count({ where: { packId: pack.id } });
  console.log(`  satın alma: ${satis}`);
  if (satis > 0) {
    console.error(
      '\n🔴 DURDURULDU: bu paketin satın alması var. Ad değişimi geçmiş ' +
        'makbuzların gösterdiği adı da değiştirir — bu bir ÜRÜN kararıdır, ' +
        'script kararı değil.',
    );
    await prisma.$disconnect();
    process.exit(1);
  }

  console.log(`\n  → ad       : "${YENI_AD}"`);
  console.log(`  → açıklama : "${YENI_ACIKLAMA}"`);

  if (!execute) {
    console.log('\n[dry] yazılmadı. ALLOW_RENAME=1 ile gerçek koşum.');
    await prisma.$disconnect();
    return;
  }

  await prisma.packDefinition.update({
    where: { key: KEY },
    data: { name: YENI_AD, description: YENI_ACIKLAMA },
  });
  const sonra = await prisma.packDefinition.findUnique({ where: { key: KEY } });
  console.log('\n✅ YAZILDI. Doğrulama:');
  console.log(`  ad        : "${sonra?.name}"`);
  console.log(`  açıklama  : "${sonra?.description ?? ''}"`);
  console.log(`  key       : ${sonra?.key} (DEĞİŞMEDİ)`);
  console.log(`  apple     : ${sonra?.appleProductId} (DEĞİŞMEDİ — kalıcı)`);

  await prisma.$disconnect();
}

main().catch(async err => {
  console.error('HATA:', err);
  await prisma.$disconnect();
  process.exit(1);
});
