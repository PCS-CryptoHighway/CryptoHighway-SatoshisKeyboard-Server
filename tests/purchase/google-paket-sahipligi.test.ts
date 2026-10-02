/**
 * GOOGLE PLAY · TEK SEFERLİK PAKET SAHİPLİĞİ (2026-10-01 · RN A-16 bulgu 2).
 *
 * ═══ KUSUR (ÖLÇÜLDÜ, A-16) ═══════════════════════════════════════════════
 * Apple'da tek seferlik paket NON_CONSUMABLE'dır: ikinci "alım" para almaz,
 * eski hakkı aynı `originalTransactionId` ile yeniden verir ve sunucunun
 * 21.300 kapısı (`purchase.pack.redownload.noRegrant`) onu durdurur.
 * Google'da ise sunucu her teslimden sonra `purchases.products.consume`
 * çağırıyordu ⇒ paket Play'de TÜKENİYOR, oyuncu aynı paketi yeniden
 * satın alabiliyor ve her alım YENİ bir purchaseToken/orderId taşıyor.
 * Google bir "ilk işlem" vermez ⇒ 21.300 kapısı hiç tetiklenmez ⇒ sunucu
 * ikinci makbuza `200 delivered:true` döner: tek seferlik paket iki kez
 * verilir.
 *
 * ═══ SÖZLEŞME ═══════════════════════════════════════════════════════════
 *  1. GOOGLE PACK teslimden sonra Play'de ACKNOWLEDGE edilir, consume edilmez
 *     (Play sahipliği korur → ikinci satın alma Play'de açılmaz).
 *  2. Aynı oyuncu bu paketi zaten taşıyorsa (geri alınmamış COMPLETED satır)
 *     YENİ bir Google makbuzu teslim edilmez: satır doğmaz, Gold değişmez,
 *     yanıt `delivered:false` + `outcome:'ALREADY_OWNED'`; sunucu o ödemeyi
 *     onaylamaz (Play 3 günde iade eder) ve kalıcı iz bırakır
 *     (`PurchaseIncident` stage `google_pack_already_owned`, tekrar gelişte
 *     ikinci satır yok).
 *  3. Sahiplik KULLANICI başınadır; geri alınmış (REFUNDED/CANCELED) satır
 *     sahiplik sayılmaz.
 *  4. Katalog (`GET /purchases/packs/catalog`) oyuncunun sahipliğini `owned`
 *     alanıyla söyler (add-only).
 *  5. APPLE yolu değişmez: consume (Apple'da no-op) çağrılır, acknowledge
 *     çağrılmaz, aynı paket farklı ilk işlemle yine teslim edilir.
 */
import request from 'supertest';
import prisma from '../../src/core/config/db';
import app from '../../src/app';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';
import { purchaseSeed } from './seed/purchase.start';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import storeProviderService from '../../src/features/store-provider';

const PACK_APPLE_ID = 'com.cryptohighway.test.pack.play';
const PACK_GOOGLE_ID = `${PACK_APPLE_ID}.google`;
const PACK_KEY = 'test_play_sahiplik';

type Kullanici = { idToken: string; localId: string };
let oyuncu: Kullanici;
let oteki: Kullanici;
let goldItemId: string;

const al = (kim: Kullanici, provider: 'GOOGLE' | 'APPLE', receipt: string) =>
  request(app)
    .post('/purchases')
    .set('Authorization', `Bearer ${kim.idToken}`)
    .send({
      type: 'PACK',
      provider,
      packProductId: provider === 'GOOGLE' ? PACK_GOOGLE_ID : PACK_APPLE_ID,
      receipt,
    });

const katalog = (kim: Kullanici) =>
  request(app).get('/purchases/packs/catalog').set('Authorization', `Bearer ${kim.idToken}`);

const gold = async (kim: Kullanici) =>
  (
    await prisma.userItem.findUnique({
      where: { user_item_unique_user_item: { userId: kim.localId, itemId: goldItemId, level: 0 } },
    })
  )?.quantity ?? 0;

const paketSatirlari = (kim: Kullanici) =>
  prisma.purchase.count({ where: { userId: kim.localId, type: 'PACK', packId: { not: null } } });

let sayac = 0;
const makbuz = (etiket: string) => `tx:play-${etiket}-${Date.now()}-${++sayac}`;

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await purchaseSeed();
  oyuncu = await signInTestUser('user@cryptohighway.com', 'Test1234!');
  oteki = await signInTestUser('anotheruser@cryptohighway.com', 'Test1234!');

  const game = await prisma.game.findFirstOrThrow();
  const category = await prisma.category.findFirstOrThrow();
  const goldItem = await prisma.item.upsert({
    where: { itemCode: 'GOLD' },
    update: {},
    create: {
      name: 'Gold',
      itemCode: 'GOLD',
      imageUrl: 'https://placehold.co/200x200?text=GOLD',
      description: 'In-game currency (test)',
      status: 'ACTIVE',
      consumable: true,
      gameId: game.id,
      categoryId: category.id,
    },
  });
  goldItemId = goldItem.id;

  await prisma.packDefinition.upsert({
    where: { key: PACK_KEY },
    update: { active: true, appleProductId: PACK_APPLE_ID, googleProductId: PACK_GOOGLE_ID },
    create: {
      key: PACK_KEY,
      name: 'Play Ownership Test Pack',
      appleProductId: PACK_APPLE_ID,
      googleProductId: PACK_GOOGLE_ID,
      active: true,
      gold: 100,
      itemsJson: [],
      priceUsd: 4.99,
    },
  });
}, 90000);

afterEach(() => {
  jest.restoreAllMocks();
});

const paketId = async () =>
  (await prisma.packDefinition.findUniqueOrThrow({ where: { key: PACK_KEY } })).id;

/** Bir oyuncunun bu paketteki bütün satırlarını temizler (testler birbirinden bağımsız). */
const sifirla = async (kim: Kullanici) => {
  await prisma.purchase.deleteMany({ where: { userId: kim.localId, packId: await paketId() } });
};

describe('GOOGLE PACK — ikinci makbuz teslim edilmez', () => {
  beforeEach(async () => {
    await sifirla(oyuncu);
    await sifirla(oteki);
  });

  it('ilk makbuz teslim edilir; İKİNCİ (yeni) makbuz teslim EDİLMEZ — satır, Gold, tören yok', async () => {
    const ilk = await al(oyuncu, 'GOOGLE', makbuz('ilk'));
    expect(ilk.status).toBe(200);
    expect(ilk.body?.data?.delivered).toBe(true);

    const satirOnce = await paketSatirlari(oyuncu);
    const goldOnce = await gold(oyuncu);

    const ikinciMakbuz = makbuz('ikinci');
    const ikinci = await al(oyuncu, 'GOOGLE', ikinciMakbuz);
    expect(ikinci.status).toBe(200);
    expect(ikinci.body?.data?.delivered).toBe(false);
    expect(ikinci.body?.data?.outcome).toBe('ALREADY_OWNED');

    expect(await paketSatirlari(oyuncu)).toBe(satirOnce);
    expect(await gold(oyuncu)).toBe(goldOnce);

    // Kalıcı iz: ödenmiş ama onaylanmamış makbuz kaybolmaz.
    const iz = await prisma.purchaseIncident.findMany({
      where: { transactionId: `mock_${ikinciMakbuz}`, stage: 'google_pack_already_owned' },
    });
    expect(iz).toHaveLength(1);
    expect(iz[0].userId).toBe(oyuncu.localId);
  }, 30000);

  it('aynı onaylanmamış makbuz tekrar gelirse yine teslim yok ve İKİNCİ iz doğmaz', async () => {
    await al(oyuncu, 'GOOGLE', makbuz('ilk'));
    const ikinciMakbuz = makbuz('tekrar');
    await al(oyuncu, 'GOOGLE', ikinciMakbuz);
    const yine = await al(oyuncu, 'GOOGLE', ikinciMakbuz);
    expect(yine.status).toBe(200);
    expect(yine.body?.data?.delivered).toBe(false);
    expect(yine.body?.data?.outcome).toBe('ALREADY_OWNED');
    expect(
      await prisma.purchaseIncident.count({
        where: { transactionId: `mock_${ikinciMakbuz}`, stage: 'google_pack_already_owned' },
      }),
    ).toBe(1);
  }, 30000);

  it('sunucu ikinci makbuzu Play’de ne consume ne acknowledge eder (Play iade eder)', async () => {
    await al(oyuncu, 'GOOGLE', makbuz('ilk'));
    const consume = jest.spyOn(storeProviderService, 'consume');
    const ack = jest.spyOn(storeProviderService, 'acknowledge');
    await al(oyuncu, 'GOOGLE', makbuz('ikinci'));
    expect(consume).not.toHaveBeenCalled();
    expect(ack).not.toHaveBeenCalled();
  }, 30000);

  it('sahiplik KULLANICI başınadır: başka oyuncu aynı paketi alınca teslim edilir', async () => {
    await al(oyuncu, 'GOOGLE', makbuz('ilk'));
    const res = await al(oteki, 'GOOGLE', makbuz('oteki'));
    expect(res.status).toBe(200);
    expect(res.body?.data?.delivered).toBe(true);
  }, 30000);

  it('geri alınmış (REFUNDED) satır sahiplik sayılmaz: yeniden alım teslim edilir', async () => {
    await al(oyuncu, 'GOOGLE', makbuz('ilk'));
    await prisma.purchase.updateMany({
      where: { userId: oyuncu.localId, packId: await paketId() },
      data: { status: 'REFUNDED' },
    });
    const res = await al(oyuncu, 'GOOGLE', makbuz('iadeSonrasi'));
    expect(res.status).toBe(200);
    expect(res.body?.data?.delivered).toBe(true);
  }, 30000);

  it('başka sağlayıcıda alınmış paket de sahipliktir (iOS’ta aldı, Play’de ikinci kez verilmez)', async () => {
    const apple = await al(oyuncu, 'APPLE', makbuz('apple'));
    expect(apple.body?.data?.delivered).toBe(true);
    const res = await al(oyuncu, 'GOOGLE', makbuz('playSonra'));
    expect(res.status).toBe(200);
    expect(res.body?.data?.delivered).toBe(false);
    expect(res.body?.data?.outcome).toBe('ALREADY_OWNED');
  }, 30000);
});

describe('GOOGLE PACK — Play’de acknowledge, consume değil', () => {
  beforeEach(async () => {
    await sifirla(oyuncu);
  });

  it('teslimden sonra acknowledge çağrılır, consume çağrılmaz', async () => {
    const consume = jest.spyOn(storeProviderService, 'consume');
    const ack = jest.spyOn(storeProviderService, 'acknowledge');
    const receipt = makbuz('ack');
    const res = await al(oyuncu, 'GOOGLE', receipt);
    expect(res.body?.data?.delivered).toBe(true);
    expect(ack).toHaveBeenCalledWith('GOOGLE', receipt, PACK_GOOGLE_ID);
    expect(consume).not.toHaveBeenCalled();
  }, 30000);

  it('aynı makbuzun tekrarı (idempotent) acknowledge’ı yeniden dener, consume etmez', async () => {
    const receipt = makbuz('idem');
    await al(oyuncu, 'GOOGLE', receipt);
    const consume = jest.spyOn(storeProviderService, 'consume');
    const ack = jest.spyOn(storeProviderService, 'acknowledge');
    const res = await al(oyuncu, 'GOOGLE', receipt);
    expect(res.body?.data?.delivered).toBe(false);
    expect(res.body?.data?.outcome).toBeUndefined();
    expect(ack).toHaveBeenCalledWith('GOOGLE', receipt, PACK_GOOGLE_ID);
    expect(consume).not.toHaveBeenCalled();
  }, 30000);
});

describe('APPLE PACK — yol değişmez', () => {
  beforeEach(async () => {
    await sifirla(oyuncu);
  });

  it('consume çağrılır (Apple’da no-op), acknowledge çağrılmaz; yeni ilk işlem yine teslim edilir', async () => {
    const consume = jest.spyOn(storeProviderService, 'consume');
    const ack = jest.spyOn(storeProviderService, 'acknowledge');
    const birinci = await al(oyuncu, 'APPLE', makbuz('a1'));
    const ikinci = await al(oyuncu, 'APPLE', makbuz('a2'));
    expect(birinci.body?.data?.delivered).toBe(true);
    expect(ikinci.body?.data?.delivered).toBe(true);
    expect(ikinci.body?.data?.outcome).toBeUndefined();
    expect(consume).toHaveBeenCalledTimes(2);
    expect(ack).not.toHaveBeenCalled();
  }, 30000);
});

describe('katalog `owned`', () => {
  beforeEach(async () => {
    await sifirla(oyuncu);
    await sifirla(oteki);
  });

  const bul = (res: request.Response) =>
    (res.body?.data as Array<{ key: string; owned?: boolean }>).find(p => p.key === PACK_KEY);

  it('alınmamış paket owned:false; alınınca owned:true; başka oyuncuda false', async () => {
    expect(bul(await katalog(oyuncu))?.owned).toBe(false);
    await al(oyuncu, 'GOOGLE', makbuz('katalog'));
    expect(bul(await katalog(oyuncu))?.owned).toBe(true);
    expect(bul(await katalog(oteki))?.owned).toBe(false);
  }, 30000);

  it('geri alınmış satır owned saymaz', async () => {
    await al(oyuncu, 'GOOGLE', makbuz('katalogIade'));
    await prisma.purchase.updateMany({
      where: { userId: oyuncu.localId, packId: await paketId() },
      data: { status: 'REFUNDED' },
    });
    expect(bul(await katalog(oyuncu))?.owned).toBe(false);
  }, 30000);
});
