import { PrismaClient } from '@prisma/client';
// ═══════════════════════════════════════════════════════════════════════════
// 🔴 BAYAT SCRIPT — KOŞMAZ. Bu kapı bilerek buradadır.
//
// Bu dosya şema göçünde geride kaldı: dayandığı Prisma modeli ya da alanı
// artık YOK (MarketOrder · TradePair · MemoryCore.usdBalance · UserItem.level).
// Silinmedi — dönüştürüldü. Ama koşulursa SESSİZCE yanlış davranmak yerine
// burada DURUR: bayat bir script'in en tehlikeli hâli, yarısına kadar
// çalışıp ardında yarım veri bırakmasıdır.
//
// NİYE FARK EDİLMEDİ: `tsconfig.json` `include: ["src"]` taşıyordu; yani
// 85 script'in HİÇBİRİ tip denetiminden geçmiyordu. Kapı vardı — tsc —
// ama bu dizinde hiç koşturulmuyordu.
//
// DİRİLTMEK İSTİYORSAN: `npx tsc -p tsconfig.scripts.json` koş, bu dosyanın
// hatalarını oku, şemanın BUGÜNKÜ karşılığına bağla, sonra bu bloğu sil.
// ⚠ Kapıyı silmek dosyayı çalışır YAPMAZ — tsc'yi yeşile boyamak yapar.
// ═══════════════════════════════════════════════════════════════════════════
if (!process.env.BAYAT_ONAY) {
  console.error(
    '\n🔴 BAYAT SCRIPT — KOŞMAZ.' +
    '\n   Sebep: dayandığı Prisma modeli/alanı şemadan kalktı.' +
    '\n   Önce onar (npx tsc -p tsconfig.scripts.json), sonra dosyanın' +
    '\n   başındaki kapı bloğunu kaldır.\n',
  );
  process.exit(1);
}

const prisma = new PrismaClient();

/**
 * Trade pair oluşturma scripti.
 * NOT: Trade pair'ler sadece level 0 itemler için oluşturulur.
 * Level > 0 (refined) itemler marketplace'te al-sat yapılamaz.
 */
async function createTradePairs() {
  console.log('🔄 Tüm itemlar çekiliyor...');

  const items = await prisma.item.findMany({
    where: { status: 'ACTIVE' },
    select: { id: true, name: true },
  });

  console.log(`📦 ${items.length} item bulundu`);

  let created = 0;
  let existed = 0;

  for (const item of items) {
    const existing = await prisma.tradePair.findFirst({
      where: {
        baseItemId: item.id,
        quoteAsset: 'USD',
      },
    });

    if (existing) {
      existed++;
      continue;
    }

    await prisma.tradePair.create({
      data: {
        baseItemId: item.id,
        quoteAsset: 'USD',
        status: 'ACTIVE',
        minQuantity: 1,
        pricePrecision: 2,
      },
    });

    created++;
    console.log(`✅ ${item.name} için TradePair oluşturuldu`);
  }

  console.log(`\n🎉 Tamamlandı! ${created} yeni, ${existed} zaten vardı.`);
}

createTradePairs()
  .catch(e => {
    console.error('❌ Hata:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
