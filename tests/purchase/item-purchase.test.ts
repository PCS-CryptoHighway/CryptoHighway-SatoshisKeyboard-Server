import request from 'supertest';
import prisma from '../../src/core/config/db';
import app from '../../src/app';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';
import { purchaseSeed } from './seed/purchase.start';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import { __setStorefrontAuditForTest } from '../../src/features/purchase/storefront-guard';

/**
 * ITEM SATIN ALMA — FK GERÇEĞİ (T0-5, 2026-08-08).
 *
 * İstemci `caravanItemId` alanında iki şey gönderebilir: gerçek CaravanItem
 * UUID'si YA DA Apple/Google ürün dizesi (servisin fallback'i tam bunun için
 * var). Doğrulama diziyle gerçek kaydı bulur; ama Purchase yazımı komuttaki
 * HAM değeri spread'liyordu. `Purchase.caravanItemId` UUID FK'dır → ürün
 * dizesi FK'yı P2003 ile patlatır — hem de Apple ödemeyi KABUL ETTİKTEN
 * sonra. Abonelikte kapatılan H3'ün (storeProductId'ye ham istek değeri)
 * item yolundaki ikizi buydu.
 *
 * Sözleşme: Purchase satırındaki caravanItemId HER ZAMAN çözümün bulduğu
 * UUID'dir; istemcinin hangi kimlikle geldiği yazıma sızmaz.
 */

const ITEM_APPLE_ID = 'com.cryptohighway.test.item.blade';

let user: { idToken: string; localId: string };
let caravanItemUuid: string;

let txCounter = 0;
const nextTx = () => `test_tx_item_${Date.now()}_${++txCounter}`;

const buyItem = async (body: Record<string, unknown>) =>
  request(app)
    .post('/purchases')
    .set('Authorization', `Bearer ${user.idToken}`)
    .send({ type: 'ITEM', provider: 'APPLE', ...body });

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await purchaseSeed();
  user = await signInTestUser('user@cryptohighway.com', 'Test1234!');

  const game = await prisma.game.findFirstOrThrow();
  const category = await prisma.category.findFirstOrThrow();

  const item = await prisma.item.upsert({
    where: { itemCode: 'TEST_BLADE' },
    update: {},
    create: {
      name: 'Test Blade',
      itemCode: 'TEST_BLADE',
      imageUrl: 'https://placehold.co/200x200?text=BLADE',
      description: 'Caravan test item',
      status: 'ACTIVE',
      consumable: false,
      gameId: game.id,
      categoryId: category.id,
    },
  });

  const storeProduct = await prisma.storeProduct.upsert({
    where: { appleProductId: ITEM_APPLE_ID },
    update: {},
    create: {
      appleProductId: ITEM_APPLE_ID,
      googleProductId: `${ITEM_APPLE_ID}.google`,
      productType: 'CONSUMABLE',
      status: 'ACTIVE',
      priceTier: 'tier1',
      defaultPrice: 0.99,
    },
  });

  const now = Date.now();
  const caravanItem = await prisma.caravanItem.create({
    data: {
      itemId: item.id,
      storeProductId: storeProduct.id,
      status: 'ACTIVE',
      startsAt: new Date(now - 60 * 60 * 1000),
      endsAt: new Date(now + 60 * 60 * 1000),
    },
  });
  caravanItemUuid = caravanItem.id;
}, 90000);

describe('POST /purchases — type: ITEM (FK gerçeği)', () => {
  it('Apple ÜRÜN DİZESİYLE gelen istek: satın alma yazılır ve FK, çözülmüş UUID olur', async () => {
    const res = await buyItem({ caravanItemId: ITEM_APPLE_ID, receipt: nextTx() });
    expect(res.status).toBe(200);

    const purchase = await prisma.purchase.findFirst({
      where: { userId: user.localId, type: 'ITEM' },
      orderBy: { createdAt: 'desc' },
    });
    expect(purchase).not.toBeNull();
    // ASIL İDDİA: FK'da istemcinin gönderdiği dize DEĞİL, çözümün bulduğu
    // gerçek CaravanItem UUID'si durur. (Mutasyon kanıtı: yazımdaki override
    // kaldırılırsa bu istek P2003 ile 500'e düşer — test kırmızı.)
    expect(purchase!.caravanItemId).toBe(caravanItemUuid);
    expect(purchase!.caravanItemId).not.toBe(ITEM_APPLE_ID);
  }, 30000);

  it('UUID ile gelen istek de aynı gerçeğe yazılır (doğrudan yol regresyonsuz)', async () => {
    const res = await buyItem({ caravanItemId: caravanItemUuid, receipt: nextTx() });
    expect(res.status).toBe(200);

    const purchase = await prisma.purchase.findFirst({
      where: { userId: user.localId, type: 'ITEM' },
      orderBy: { createdAt: 'desc' },
    });
    expect(purchase!.caravanItemId).toBe(caravanItemUuid);
  }, 30000);
});


describe('D1 — ödeme öncesi teslim edilebilirlik kapısı (PARA YOLU KALKANI)', () => {
  afterEach(() => {
    __setStorefrontAuditForTest(null);
  });

  it('ihlal kümesindeki ürün 410 PRODUCT_NOT_DELIVERABLE yer — Apple doğrulaması HİÇ çağrılmaz', async () => {
    __setStorefrontAuditForTest({
      violations: [
        { kind: 'TESLİM_EDİLEMEZ', surface: 'caravanItem', id: 'x', detail: 'test' },
      ],
      ranAt: new Date(),
      blockedPackKeys: new Set(),
      blockedProductIds: new Set([ITEM_APPLE_ID]),
      blockedCaravanItemIds: new Set(),
      blockedTopupIds: new Set(),
    });
    // 410 BİLEREK (409 DEĞİL): istemci 409'u "zaten işlendi" sayıp
    // transaction'ı finish ediyor — 410'da işlem kuyrukta YAŞAR ve katalog
    // düzelince teslim tamamlanır.
    const res = await buyItem({ caravanItemId: ITEM_APPLE_ID, receipt: nextTx() });
    expect(res.status).toBe(410);
    expect(JSON.stringify(res.body)).toContain('PRODUCT_NOT_DELIVERABLE');
  }, 30000);

  it('küme temizlenince aynı ürün yeniden satın alınabilir (kapı kalıcı iz bırakmaz)', async () => {
    const res = await buyItem({ caravanItemId: ITEM_APPLE_ID, receipt: nextTx() });
    expect(res.status).toBe(200);
  }, 30000);
});


describe('TOPUP KURTARMASI — reinstall sonrası ITEM-tipli istek (BUG-AVI 1)', () => {
  const TOPUP_APPLE_ID = 'com.cryptohighway.test.topup.gold500';
  let topupId: string;

  beforeAll(async () => {
    // Bu suite kanonik item seed'ini koşmuyor — GOLD burada garanti edilir
    // (kurtarma yolu + grant her ikisi de GOLD item satırına muhtaç).
    const game = await prisma.game.findFirstOrThrow();
    const category = await prisma.category.findFirstOrThrow();
    await prisma.item.upsert({
      where: { itemCode: 'GOLD' },
      update: {},
      create: {
        name: 'Gold',
        itemCode: 'GOLD',
        imageUrl: 'https://placehold.co/200x200?text=GOLD',
        description: 'Currency item',
        status: 'ACTIVE',
        consumable: true,
        gameId: game.id,
        categoryId: category.id,
      },
    });
    const product = await prisma.storeProduct.create({
      data: {
        appleProductId: TOPUP_APPLE_ID,
        googleProductId: 'test.topup.gold500.google',
        priceTier: 'tier1',
        productType: 'CONSUMABLE',
        status: 'ACTIVE',
      },
    });
    const topup = await prisma.topUp.create({
      data: { storeProductId: product.id, currency: 'GOLD', amount: 500 },
    });
    topupId = topup.id;
  }, 30000);

  it('ITEM tipi + TOPUP ürün dizesi → ürünün GERÇEĞİYLE TOPUP işlenir; 404 döngüsü ölür', async () => {
    // iOS reinstall kurtarması birebir: route haritası silinmiş, fallback
    // isteği type:ITEM + caravanItemId:<Apple ürün dizesi> gönderir.
    const goldItem = await prisma.item.findUnique({ where: { itemCode: 'GOLD' }, select: { id: true } });
    const before = await prisma.userItem.findUnique({
      where: { user_item_unique_user_item: { userId: user.localId, itemId: goldItem!.id, level: 0 } },
    });

    const res = await buyItem({ caravanItemId: TOPUP_APPLE_ID, receipt: nextTx() });
    expect(res.status).toBe(200);

    const purchase = await prisma.purchase.findFirst({
      where: { userId: user.localId },
      orderBy: { createdAt: 'desc' },
    });
    // Satır GERÇEĞİ söyler: TOPUP + topupId UUID; ham dize FK'ya sızmadı.
    expect(purchase!.type).toBe('TOPUP');
    expect(purchase!.topupId).toBe(topupId);
    expect(purchase!.caravanItemId).toBeNull();

    // Gold GERÇEKTEN teslim edildi (paid-not-delivered döngüsü ölmüş olmalı).
    const after = await prisma.userItem.findUnique({
      where: { user_item_unique_user_item: { userId: user.localId, itemId: goldItem!.id, level: 0 } },
    });
    expect((after?.quantity ?? 0) - (before?.quantity ?? 0)).toBe(500);
  }, 30000);
});
