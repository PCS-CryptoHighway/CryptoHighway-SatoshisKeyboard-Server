/**
 * VİTRİN BÜTÜNLÜĞÜ — "kullanıcı yanlış bir şey satın alabilir mi?"
 *
 *   npx tsx scripts/audit-storefront-integrity.ts          # kuru çalıştırma
 *   npx tsx scripts/audit-storefront-integrity.ts --apply  # ihlalleri gizler
 *
 * ────────────────────────────────────────────────────────────────────────────
 * NEDEN VAR (2026-08-07)
 *
 * Bugün satın alma altı ayrı yerden kırıldı ve hepsi AYNI kök sınıftan geldi:
 * "iki taraf birbirinden bağımsız kuruldu ve hiç karşılaştırılmadı". Elle
 * bakınca hepsi görünüyor; kimse elle bakmadığı için hiçbiri görünmüyordu.
 *
 * Bu denetim iki farklı zararı ayırır:
 *
 *   ÖLÜ BUTON   — satın alınamayan bir şey gösteriliyor. Kullanıcı fiyatı
 *                 görür, dokunur, hiçbir şey olmaz. Kötü ama parası gitmez.
 *
 *   YANLIŞ SATIŞ — gösterilen şeyle satılan şey FARKLI. Bugün canlıda bulundu:
 *                 iki mağaza item'ı (caravan-seed-1/2) ABONELİK ürününe
 *                 bağlıydı ve pencereleri açıktı. Tek seferlik item almak
 *                 isteyen kullanıcı AYLIK YENİLENEN aboneliğe kaydolurdu.
 *                 Bu ölü butondan kötüdür: iade dalgası + App Store 3.1.2
 *                 (abonelik açıkça abonelik olarak sunulmalı). O gün için
 *                 şanslıydık — henüz kimse satın almamıştı.
 *
 * KURAL: ikisinde de varsayılan davranış GİZLEMEKTİR. Görünürlük tek komutla
 * geri gelir; yanlış tahsil edilmiş para geri gelmez.
 */

import prisma from '../src/core/config/db';

const APPLY = process.argv.includes('--apply');

interface Violation {
  kind: 'ÖLÜ_BUTON' | 'YANLIŞ_SATIŞ';
  surface: string;
  id: string;
  detail: string;
}

async function main() {
  console.log(`\nVİTRİN BÜTÜNLÜĞÜ DENETİMİ${APPLY ? '' : ' — KURU ÇALIŞTIRMA'}\n`);

  const violations: Violation[] = [];
  const now = new Date();

  // ── 1. Caravan item: tek seferlik satılan bir şey ABONELİK ürününe bağlanamaz
  const caravan = await prisma.caravanItem.findMany({
    include: {
      storeProduct: { select: { appleProductId: true, productType: true, status: true } },
      item: { select: { itemCode: true, status: true } },
    },
  });
  for (const c of caravan) {
    const visible = (!c.startsAt || c.startsAt <= now) && (!c.endsAt || c.endsAt > now);
    if (!visible) continue;

    if (c.storeProduct?.productType === 'SUBSCRIPTION') {
      violations.push({
        kind: 'YANLIŞ_SATIŞ',
        surface: 'caravanItem',
        id: c.id,
        detail:
          `${c.item?.itemCode ?? '?'} → ${c.storeProduct.appleProductId} ` +
          `(ABONELİK ürünü — tek seferlik item olarak sunuluyor)`,
      });
    } else if (!c.storeProduct || c.storeProduct.status !== 'ACTIVE') {
      violations.push({
        kind: 'ÖLÜ_BUTON',
        surface: 'caravanItem',
        id: c.id,
        detail: `${c.item?.itemCode ?? '?'} → satılabilir ürünü yok`,
      });
    } else if (!c.item || c.item.status !== 'ACTIVE') {
      violations.push({
        kind: 'ÖLÜ_BUTON',
        surface: 'caravanItem',
        id: c.id,
        detail: `${c.storeProduct.appleProductId} → teslim edilecek item aktif değil`,
      });
    }
  }

  // ── 2. Paketler: aktif olan her paketin ürünü VE içeriği bulunmalı
  const packs = await prisma.packDefinition.findMany({ where: { active: true } });
  const products = await prisma.storeProduct.findMany({ select: { appleProductId: true } });
  const sellable = new Set(products.map(x => x.appleProductId));
  for (const k of packs) {
    if (!sellable.has(k.appleProductId)) {
      violations.push({
        kind: 'ÖLÜ_BUTON',
        surface: 'packDefinition',
        id: k.key,
        detail: `${k.appleProductId} → satılabilir ürünü yok`,
      });
      continue;
    }
    const items = Array.isArray(k.itemsJson) ? (k.itemsJson as Array<{ itemCode: string }>) : [];
    for (const it of items) {
      const found = await prisma.item.findUnique({ where: { itemCode: it.itemCode } });
      if (!found) {
        violations.push({
          kind: 'ÖLÜ_BUTON',
          surface: 'packDefinition',
          id: k.key,
          // Bu sınıf en sinsisi: ödeme ALINDIKTAN SONRA patlar.
          detail: `içerik item'ı üretimde YOK: ${it.itemCode} (ödeme sonrası patlar)`,
        });
      }
    }
  }

  // ── 3. Abonelik planları: her planın satılabilir bir ürünü olmalı
  const plans = await prisma.subscriptionPlan.findMany({
    include: { storeProduct: { select: { appleProductId: true, productType: true, status: true } } },
  });
  for (const pl of plans) {
    if (!pl.storeProduct) {
      // YANLIŞ ALARM DEĞİL, KASITLI TASARIM (2026-08-07 düzeltmesi).
      //
      // Ürüne bağlı OLMAYAN plan her zaman ölü buton değildir: LIFETIME planlar
      // SATILMAZ, erken-kullanıcı ödülü olarak VERİLİR. `src/seed/start.ts`
      // "VIP Lifetime" için `storeProductSeedId: null` yazarken gerekçesini de
      // yazmış: bir plan yanlışlıkla bir ürüne linklenirse SATIN ALINABİLİR
      // yüksek-tier hesap doğar.
      //
      // Bu satır bilerek burada: kurt masalı anlatan bir kalkan görmezden
      // gelinir, ve daha kötüsü — birisi bu "ihlali" ürün bağlayarak
      // "düzeltmeye" kalkar. Verilen planlar denetimin DIŞINDADIR.
      if (pl.duration === 'LIFETIME') continue;

      violations.push({
        kind: 'ÖLÜ_BUTON',
        surface: 'subscriptionPlan',
        id: pl.name,
        detail: 'satılık plan ürüne bağlı değil',
      });
    } else if (pl.storeProduct.productType !== 'SUBSCRIPTION') {
      violations.push({
        kind: 'YANLIŞ_SATIŞ',
        surface: 'subscriptionPlan',
        id: pl.name,
        detail: `${pl.storeProduct.appleProductId} ABONELİK ürünü DEĞİL (${pl.storeProduct.productType})`,
      });
    }
  }

  // ── Rapor
  const wrongSale = violations.filter(v => v.kind === 'YANLIŞ_SATIŞ');
  const deadButton = violations.filter(v => v.kind === 'ÖLÜ_BUTON');

  console.log(`YANLIŞ SATIŞ (${wrongSale.length}) — gösterilenle satılan farklı:`);
  for (const v of wrongSale) console.log(`  ✗ [${v.surface}] ${v.id}: ${v.detail}`);
  if (!wrongSale.length) console.log('  (yok)');

  console.log(`\nÖLÜ BUTON (${deadButton.length}) — satın alınamayan gösteriliyor:`);
  for (const v of deadButton) console.log(`  · [${v.surface}] ${v.id}: ${v.detail}`);
  if (!deadButton.length) console.log('  (yok)');

  if (violations.length === 0) {
    console.log('\n✓ VİTRİN TEMİZ.\n');
    await prisma.$disconnect();
    return;
  }

  if (!APPLY) {
    console.log('\nhiçbir şey değiştirilmedi. Gizlemek için: --apply');
    console.log('(yalnız GÖRÜNÜRLÜK kapanır; hak, geçmiş ve grant etkilenmez)\n');
    await prisma.$disconnect();
    process.exit(1); // CI/cron bunu yakalayabilsin
  }

  // Uygula — caravan penceresini kapat, paketi pasife al.
  let hidden = 0;
  for (const v of violations) {
    if (v.surface === 'caravanItem') {
      await prisma.caravanItem.update({ where: { id: v.id }, data: { endsAt: new Date() } });
      hidden++;
    } else if (v.surface === 'packDefinition') {
      await prisma.packDefinition.update({ where: { key: v.id }, data: { active: false } });
      hidden++;
    }
    // subscriptionPlan elle karar ister — otomatik dokunulmaz.
  }
  console.log(`\n✓ gizlenen yüzey: ${hidden}`);
  console.log('Geri almak: ürünü/eşlemeyi düzelt, sonra pencereyi veya active bayrağını aç.\n');
  await prisma.$disconnect();
}

main().catch(async error => {
  console.error('HATA:', (error as Error).message);
  await prisma.$disconnect();
  process.exit(1);
});
