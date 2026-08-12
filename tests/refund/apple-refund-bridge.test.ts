import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { seedGames, seedCategories } from '../../src/seed/start';
import { processAppleRefund } from '../../src/features/refund/refund.service';

/**
 * BUG-AVI 1 — APPLE İADE KÖPRÜSÜ + PACK GERİ-ALMA (2026-08-09).
 *
 * Açık: iOS-only launch'ta gerçek iadelerin %100'ü Apple'dan gelir; REFUND
 * webhook'u yalnız abonelik satırını CANCELED yapıyordu — consumable iadesi
 * HİÇBİR ŞEYİ geri almıyordu (para iade, Gold/item cepte, grace/suspend
 * makinesi kör). Kilitlenen sözleşmeler:
 *  1. Köprü: originalTransactionId ile consumable Purchase bulunur →
 *     processRefund (SERVICE bağlamıyla — webhook'ta SecureContext yok;
 *     Google yolundaki uyuyan 401 kırığı da aynı sarmalayıcıyla kapandı).
 *  2. PACK dalı: paket içeriği (gold + itemsJson) TERSİNE grant edilir;
 *     negatif düşen kalem grace başlatır (resultedInSuspension).
 *  3. Purchase yoksa köprü SESSİZ null (bildirim aboneliğe aittir) —
 *     webhook 200 dönmeli, hata fırlatmamalı.
 *  4. İkinci çağrı idempotent-güvenli: REFUNDED satır yeniden işlenmez.
 */

const UID = 'apple_refund_user_00000001';
const OTX = '2000009999888877';

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await seedGames();
  await seedCategories();

  const game = await prisma.game.findFirstOrThrow();
  const category = await prisma.category.findFirstOrThrow();
  for (const code of ['GOLD', 'FIRE_MASTER']) {
    await prisma.item.upsert({
      where: { itemCode: code },
      update: {},
      create: {
        name: code,
        itemCode: code,
        imageUrl: `https://placehold.co/200x200?text=${code}`,
        description: 'test',
        status: 'ACTIVE',
        consumable: false,
        gameId: game.id,
        categoryId: category.id,
      },
    });
  }

  await prisma.user.create({
    data: {
      id: UID,
      username: 'apple_refund_user',
      email: 'applerefund@cryptohighway.com',
      identities: {},
      provider: 'password',
      platform: 'IOS',
      status: 'ACTIVE',
    },
  });
}, 120000);

describe('processAppleRefund — consumable köprüsü', () => {
  it('PACK iadesi: içerik tersine alınır + REFUNDED + grace bayrağı doğru', async () => {
    const product = await prisma.storeProduct.create({
      data: {
        appleProductId: 'com.cryptohighway.pack.refund_test',
        googleProductId: 'refund.pack.google.test',
        priceTier: 'tier1',
        productType: 'CONSUMABLE',
        status: 'ACTIVE',
      },
    });
    const pack = await prisma.packDefinition.create({
      data: {
        key: 'refund_test_pack',
        appleProductId: product.appleProductId,
        googleProductId: product.googleProductId,
        name: 'Refund Test Pack',
        gold: 300,
        active: true,
        itemsJson: [{ itemCode: 'FIRE_MASTER', quantity: 1 }],
      },
    });

    // Satın alma GERÇEKLEŞMİŞ ve teslim edilmiş gibi: purchase satırı +
    // grant edilmiş içerik (300 GOLD + 1 FIRE_MASTER).
    const gold = await prisma.item.findUniqueOrThrow({ where: { itemCode: 'GOLD' } });
    const fire = await prisma.item.findUniqueOrThrow({ where: { itemCode: 'FIRE_MASTER' } });
    await prisma.userItem.create({ data: { userId: UID, itemId: gold.id, level: 0, quantity: 300 } });
    await prisma.userItem.create({ data: { userId: UID, itemId: fire.id, level: 0, quantity: 1 } });

    const purchase = await prisma.purchase.create({
      data: {
        userId: UID,
        provider: 'APPLE',
        receipt: 'tx_refund_pack_1',
        type: 'PACK',
        packId: pack.id,
        status: 'COMPLETED',
        transactionId: 'tx_refund_pack_1',
        originalTransactionId: OTX,
      },
    });

    const result = await processAppleRefund(OTX, 'tx_refund_pack_1');
    expect(result).not.toBeNull();
    expect(result!.type).toBe('PACK');
    // Kullanıcı içeriği HARCAMAMIŞTI → geri alma sıfıra iner, grace başlamaz.
    expect(result!.resultedInSuspension).toBe(false);

    const goldAfter = await prisma.userItem.findUnique({
      where: { user_item_unique_user_item: { userId: UID, itemId: gold.id, level: 0 } },
    });
    const fireAfter = await prisma.userItem.findUnique({
      where: { user_item_unique_user_item: { userId: UID, itemId: fire.id, level: 0 } },
    });
    expect(goldAfter!.quantity).toBe(0);
    expect(fireAfter!.quantity).toBe(0);

    const purchaseAfter = await prisma.purchase.findUnique({ where: { id: purchase.id } });
    expect(purchaseAfter!.status).toBe('REFUNDED');
    const refundRow = await prisma.refund.findFirst({ where: { purchaseId: purchase.id } });
    expect(refundRow).not.toBeNull();
    expect(refundRow!.reason).toBe('APPLE_REFUND');
  }, 30000);

  it('içerik HARCANMIŞSA geri alma negatife düşer → grace bayrağı yanar', async () => {
    const product = await prisma.storeProduct.create({
      data: {
        appleProductId: 'com.cryptohighway.pack.refund_test2',
        googleProductId: 'refund.pack2.google.test',
        priceTier: 'tier1',
        productType: 'CONSUMABLE',
        status: 'ACTIVE',
      },
    });
    const pack = await prisma.packDefinition.create({
      data: {
        key: 'refund_test_pack2',
        appleProductId: product.appleProductId,
        googleProductId: product.googleProductId,
        name: 'Refund Test Pack 2',
        gold: 300,
        active: true,
        itemsJson: [],
      },
    });
    // Gold zaten 0 (önceki test sıfırladı) — kullanıcı 300'ü "harcamış" say.
    await prisma.purchase.create({
      data: {
        userId: UID,
        provider: 'APPLE',
        receipt: 'tx_refund_pack_2',
        type: 'PACK',
        packId: pack.id,
        status: 'COMPLETED',
        transactionId: 'tx_refund_pack_2',
        originalTransactionId: '2000009999888878',
      },
    });

    const result = await processAppleRefund('2000009999888878');
    expect(result!.resultedInSuspension).toBe(true); // -300'e düştü → grace
  }, 30000);

  it('Purchase yoksa köprü SESSİZ null (abonelik bildirimi) — webhook kırılmaz', async () => {
    const result = await processAppleRefund('9999_no_such_tx');
    expect(result).toBeNull();
  });

  it('ikinci iade çağrısı REFUNDED satırı yeniden işlemez (null)', async () => {
    const result = await processAppleRefund(OTX, 'tx_refund_pack_1');
    expect(result).toBeNull();
  });
  /**
   * TOPUP/GOLD İADESİ — TEST EDİLMEMİŞ PARA YOLU (2026-08-12).
   *
   * `refund.service.ts:89-99` kendi yorumunda geçmiş bir kırığı anlatıyor:
   * *"Eskiden tüm topup'lar memoryCore'dan düşülüyordu → GOLD refund'unda
   * kullanıcı GOLD'u koruyup memoryCore yanlış eksiliyordu."*
   * Yani Apple parayı geri veriyor, oyuncu Gold'u KORUYOR ve üstüne P1X'i
   * haksız yere eksiliyordu — iki taraflı kayıp.
   *
   * Düzeltme yapılmış ama HİÇBİR TESTİ YOKTU: iki defter (UserItem GOLD vs
   * MemoryCore P1X) arasındaki bu ayrım yalnız kod yorumunda yaşıyordu.
   * Çivilenen invaryant: **GOLD iadesi GOLD defterinden düşer, P1X
   * defterine DOKUNMAZ.**
   */
  it('TOPUP/GOLD iadesi: GOLD defterinden düşer, MemoryCore P1X\'e DOKUNMAZ', async () => {
    // AYRI originalTransactionId: paylaşılan OTX üzerinden arama yapan
    // kardeş vakaları kirletmesin (aynı dosyadaki testler DB'yi paylaşır).
    //
    // ⚠ İLK SEÇİM YANLIŞTI (2026-08-12): '…888878' "ayrı" sanılmıştı ama
    // yukarıdaki `tx_refund_pack_2` vakası (:161) TAM OLARAK o değeri
    // `originalTransactionId` olarak kullanıyor ve o satır REFUNDED oluyor.
    // `processAppleRefund` OR'lu `findFirst` yaptığı için kardeşin iade
    // edilmiş satırını buluyor → `already_refunded` → null. Test tek başına
    // GEÇİYOR, dosya bütün koşunca DÜŞÜYORDU; yani kırık olan servis değil
    // izolasyondu. Değer artık dosyada tekil.
    const OTX_GOLD = '2000009999777001';
    const product = await prisma.storeProduct.create({
      data: {
        appleProductId: 'com.cryptohighway.gold.refund_test',
        googleProductId: 'refund.gold.google.test',
        priceTier: 'tier1',
        productType: 'CONSUMABLE',
        status: 'ACTIVE',
      },
    });
    const topup = await prisma.topUp.create({
      data: { storeProductId: product.id, currency: 'GOLD', amount: 1000 },
    });

    // Teslim edilmiş gibi: 1000 GOLD verilmiş, oyuncu HARCAMAMIŞ.
    // `upsert`: önceki vakadan kalan GOLD satırı olabilir (aynı dosyadaki
    // testler DB'yi paylaşır) — miktar KESİN 1000'e kurulur.
    const gold = await prisma.item.findUniqueOrThrow({ where: { itemCode: 'GOLD' } });
    await prisma.userItem.upsert({
      where: { user_item_unique_user_item: { userId: UID, itemId: gold.id, level: 0 } },
      create: { userId: UID, itemId: gold.id, level: 0, quantity: 1000 },
      update: { quantity: 1000 },
    });

    // P1X defteri AYRI ve iadeden ETKİLENMEMELİ — kırığın tam kalbi burası.
    const coreBefore = await prisma.memoryCore.findUnique({ where: { userId: UID } });
    const p1xBefore = coreBefore ? coreBefore.p1xBalance.toString() : null;

    const purchase = await prisma.purchase.create({
      data: {
        userId: UID,
        provider: 'APPLE',
        receipt: 'tx_refund_gold_1',
        type: 'TOPUP',
        topupId: topup.id,
        status: 'COMPLETED',
        transactionId: 'tx_refund_gold_1',
        originalTransactionId: OTX_GOLD,
      },
    });

    const result = await processAppleRefund(OTX_GOLD, 'tx_refund_gold_1');
    expect(result).not.toBeNull();
    expect(result!.type).toBe('TOPUP');
    // Harcanmamıştı → tam geri alınır, grace başlamaz.
    expect(result!.resultedInSuspension).toBe(false);

    const goldAfter = await prisma.userItem.findUnique({
      where: { user_item_unique_user_item: { userId: UID, itemId: gold.id, level: 0 } },
    });
    expect(goldAfter!.quantity).toBe(0);

    // ASIL ÖLÇÜM: P1X defteri DEĞİŞMEDİ.
    const coreAfter = await prisma.memoryCore.findUnique({ where: { userId: UID } });
    expect(coreAfter ? coreAfter.p1xBalance.toString() : null).toBe(p1xBefore);

    const purchaseAfter = await prisma.purchase.findUnique({ where: { id: purchase.id } });
    expect(purchaseAfter!.status).toBe('REFUNDED');
  }, 30000);

});
