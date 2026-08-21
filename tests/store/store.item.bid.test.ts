/**
 * ════════════════════════════════════════════════════════════════════════
 * BU PAKET KIRMIZI — BİLEREK AÇIK BIRAKILDI (skip YOK, gizleme YOK)
 * ════════════════════════════════════════════════════════════════════════
 *
 * NEDEN KIRIK
 *   "Bid" artık teklif/kabul modeli değil. `/store/items/:id/bid`
 *   (store.item.service.ts → bidStoreItem) order-book'a BUY LIMIT emri
 *   yerleştiriyor; eski StoreItemBid tablosu yazılmıyor (FK'sı silinen
 *   StoreItem'a bağlıydı). Sonuç olarak eski sözleşmenin kilitlediği
 *   davranışlar üründe YOK:
 *     - ilan başına kullanıcı-başına tek teklif (ikinci teklif 409) →
 *       order-book birden çok BUY emrine izin veriyor, 201 dönüyor
 *     - satıcının kendi ilanına teklifi 409 → artık 400
 *     - fiyattan yüksek teklif 409 → artık 400
 *     - teklif listeleme (`/users/:id/store/items/bids`) StoreItemBid
 *       okuyor, BUY emirlerini görmüyor → liste boş
 *       ⚠ BU SATIR BAYAT (ölçüldü 2026-08-21): kusur KAPATILMIŞ ve
 *       `tests/store/store.bids-orderbook.test.ts` onu çiviliyor —
 *       o paketin ilk testi birebir "verilen teklif LİSTEDE GÖRÜNÜR
 *       (eski hâlde liste HER ZAMAN boştu)" diyor. Liste artık defterden
 *       okunuyor; başka kullanıcının teklifi de sızmıyor.
 *     - ilan satıldığında açık tekliflerin iptali + rezervasyon iadesi
 *       artık order-book/worker sorumluluğu
 *
 * NE GEREKİYOR
 *   Ürün kararı önce: teklif akışı order-book BUY emri OLARAK mı kalacak
 *   (o zaman bu paket "BUY emri yerleştirme + rezervasyon" testine
 *   yeniden yazılır ve teklif-listeleme ucu MarketDeployment'tan okuyacak
 *   şekilde düzeltilmeli), yoksa ayrı bir teklif modeli mi geri gelecek.
 *   Karar verilmeden yazılacak her assertion yanlış davranışı çivilerdi.
 *
 * ═══ BEŞ TESTİN HÜKMÜ ÖLÇÜLDÜ (2026-08-21) ══════════════════════════════
 *   teklif oluşturma        ✅ store.bids-orderbook.test.ts
 *   satıcı kendi ilanına    ✅ store.dead-listing.test.ts:199 — testin kendi
 *                              adı "kırmızı pakette ÇİVİSİZ kalan koruma"
 *                              diyor (kod 409 değil 400 döndürüyor)
 *   satıldığında iptal+iade ✅ matching.reservation.refund.test.ts (6 test)
 *   kullanıcı başına tek    ⚖ ÜRÜN KARARI: order-book çoklu BUY emrine izin
 *                              verir; eski kısıt bilinçli kalktı
 *   fiyattan yüksek teklif  ⚖ ÜRÜN KARARI: LIMIT fiyatı serbesttir, yüksek
 *                              teklif defterde meşru olarak bekler
 * Yani bu beş kırmızının hiçbiri KAPSANMAYAN bir davranış saklamıyor;
 * bekleyen şey teklif akışının ürün kararı ve HTTP sözleşmesinin yeniden
 * yazımı.
 *
 * ÜRETİM BULGULARI — ✅ İKİSİ DE KAPATILDI (2026-08-17):
 *
 *   (1) ÖLÜ İLANA TEKLİF — `bidStoreItem` ilanın status'una bakmıyordu
 *       (yalnız side !== 'SELL') ve `Math.max(1, remainingQty)` yüzünden
 *       kalan 0 iken bile 1 adetlik emir yerleştiriyordu. Satın alma yolunda
 *       2026-08-11'de kapatılan hatanın DOKUNULMAMIŞ İKİZİYDİ. Çivi:
 *       `tests/store/store.dead-listing.test.ts` (+5 test, mutasyon-kanıtlı).
 *
 *   (2) "TEKLİFLERİM" BOŞ + TEKLİF İPTAL EDİLEMİYOR — `listUserStoreBids` ve
 *       `cancelStoreItemBid` hiç yazılmayan `StoreItemBid` tablosunu okuyordu.
 *       Prod: StoreItemBid **0 satır**, MarketDeployment BUY **91 emir**
 *       (1'i açık, 10 P1X 4 gündür kilitli, 91/91'inde expiresAt yok). Teklif
 *       P1X rezerve ediyor ama oyuncu onu ne görebiliyor ne iptal edebiliyordu.
 *       İkisi de deftere taşındı; çivi: `tests/store/store.bids-orderbook.test.ts`
 *       (5 test, İKİ ayrı mutasyonla kanıtlı: liste kaynağı + iptalin iadesi).
 *
 * ⚠ HÂLÂ AÇIK (ürün kararı): GELEN teklif ucu (`listUserStoreItemBids` +
 * accept/reject) DOKUNULMADI — order-book'ta "gelen teklifi kabul et" kavramı
 * yok (eşleşme otomatiktir). Bu paketin kırmızıları o karar verilmeden yeşile
 * çevrilmez; karar verilmeden yazılacak assertion yanlış davranışı çivilerdi.
 */
import { resetDatabase } from '../utils/resetDatabase';
import { storeSeed } from './seed/store.start';
import { seed } from '../seed/seed.start';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import app from '../../src/app';
import request from 'supertest';

let adminUser: {
  idToken: string;
  localId: string;
};
let user: {
  idToken: string;
  localId: string;
};
let anotherUser: {
  idToken: string;
  localId: string;
};

type CreateStoreItem = {
  userItemId: string;
  price: string;
  currency: string;
  quantity?: number;
  note?: string;
};

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await storeSeed();
  adminUser = await signInTestUser('adminuser@cryptohighway.com', 'Test1234!');
  user = await signInTestUser('user@cryptohighway.com', 'Test1234!');
  anotherUser = await signInTestUser('anotheruser@cryptohighway.com', 'Test1234!');
}, 60000);

const createStoreItem = async (
  user: { idToken: string; localId: string },
  body: CreateStoreItem,
) => {
  const { quantity = 1, ...rest } = body;
  return await request(app)
    .post('/store/items')
    .set('Authorization', `Bearer ${user.idToken}`)
    .send({ ...rest, quantity });
};

describe('POST /store/items/:id/bid', () => {
  it('should create a bid', async () => {
    const response = await createStoreItem(anotherUser, {
      userItemId: 'useritem-2',
      price: '5200',
      currency: 'P1X',
    });
    expect(response.status).toBe(201);
    const storeItem = response.body.data;

    const getMemoryCoreResponseBefore = await request(app)
      .get(`/users/${user.localId}/memory-core`)
      .set('Authorization', `Bearer ${user.idToken}`);
    expect(getMemoryCoreResponseBefore.status).toBe(200);
    const usdBalanceBefore = getMemoryCoreResponseBefore.body.data.p1xBalance;

    const bidResponse = await request(app)
      .post(`/store/items/${storeItem.id}/bid`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({ bid: '100' });
    expect(bidResponse.status).toBe(201);

    const getBidResponse = await request(app)
      .get(`/users/${user.localId}/store/bids`)
      .set('Authorization', `Bearer ${user.idToken}`);
    expect(getBidResponse.status).toBe(200);
    expect(getBidResponse.body.data).toBeDefined();
    const data = getBidResponse.body.data;
    console.log(data);
    expect(data.length).toBe(1);
    expect(data[0].id).toBe(bidResponse.body.data.id);
    expect(data[0].bid).toBe('100');
    expect(data[0].currency).toBe('P1X');
    expect(data[0].status).toBe('PLACED');

    const getMemoryCoreResponse = await request(app)
      .get(`/users/${user.localId}/memory-core`)
      .set('Authorization', `Bearer ${user.idToken}`);
    expect(getMemoryCoreResponse.status).toBe(200);
    const usdBalanceAfter = getMemoryCoreResponse.body.data.p1xBalance;
    expect(Number(usdBalanceAfter)).toBe(Number(usdBalanceBefore) - 100);
  });

  it('should not create a bid if the user has bid', async () => {
    const response = await createStoreItem(anotherUser, {
      userItemId: 'useritem-2',
      price: '5200',
      currency: 'P1X',
    });
    expect(response.status).toBe(201);
    const bidResponse = await request(app)
      .post(`/store/items/${response.body.data.id}/bid`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({ bid: '100' });
    expect(bidResponse.status).toBe(201);
    const bidResponse2 = await request(app)
      .post(`/store/items/${response.body.data.id}/bid`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({ bid: '100' });
    expect(bidResponse2.status).toBe(409);
  });

  it('should not create a bid if the user is the seller', async () => {
    const response = await createStoreItem(anotherUser, {
      userItemId: 'useritem-2',
      price: '5200',
      currency: 'P1X',
    });
    expect(response.status).toBe(201);
    const bidResponse = await request(app)
      .post(`/store/items/${response.body.data.id}/bid`)
      .set('Authorization', `Bearer ${anotherUser.idToken}`)
      .send({ bid: '100' });
    expect(bidResponse.status).toBe(409);
  });

  it('should not create a bid if the bid is higher than the price', async () => {
    const response = await createStoreItem(anotherUser, {
      userItemId: 'useritem-2',
      price: '5200',
      currency: 'P1X',
    });
    expect(response.status).toBe(201);
    const bidResponse = await request(app)
      .post(`/store/items/${response.body.data.id}/bid`)
      .set('Authorization', `Bearer ${anotherUser.idToken}`)
      .send({ bid: '6000' });
    expect(bidResponse.status).toBe(409);
  });

  it('should not create a bid if the item is not active', async () => {
    const bidResponse = await request(app)
      .post(`/store/items/sold-store-item-1/bid`)
      .set('Authorization', `Bearer ${anotherUser.idToken}`)
      .send({ bid: '100' });
    expect(bidResponse.status).toBe(404);
  });

  it('should cancel all open bids for an item and release reservations when the item is sold', async () => {
    // 0) Satın almadan önce cüzdan snapshot
    const beforeMemoryCoreResAdmin = await request(app)
      .get(`/users/${adminUser.localId}/memory-core`)
      .set('Authorization', `Bearer ${adminUser.idToken}`);
    expect(beforeMemoryCoreResAdmin.status).toBe(200);

    const usdBalanceBefore = Number(beforeMemoryCoreResAdmin.body.data.p1xBalance);
    const usdReservedBefore = Number(beforeMemoryCoreResAdmin.body.data.p1xReserved);

    const bidResponse = await request(app)
      .post(`/store/items/purchase-1/bid`)
      .set('Authorization', `Bearer ${adminUser.idToken}`)
      .send({ bid: '100' });
    expect(bidResponse.status).toBe(201);

    const purchaseRes = await request(app)
      .post(`/store/items/purchase-1/purchase`)
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(purchaseRes.status).toBe(204);

    const afterMemoryCoreResAdmin = await request(app)
      .get(`/users/${adminUser.localId}/memory-core`)
      .set('Authorization', `Bearer ${adminUser.idToken}`);
    expect(afterMemoryCoreResAdmin.status).toBe(200);

    const usdBalanceAfter = Number(afterMemoryCoreResAdmin.body.data.p1xBalance);
    const usdReservedAfter = Number(afterMemoryCoreResAdmin.body.data.p1xReserved);

    expect(usdReservedAfter).toBe(usdReservedBefore);

    expect(usdBalanceAfter).toBe(usdBalanceBefore);

    const bidsRes = await request(app)
      .get(`/users/${adminUser.localId}/store/bids?storeItemId=purchase-1`)
      .set('Authorization', `Bearer ${adminUser.idToken}`);
    expect(bidsRes.status).toBe(200);

    const bids: Array<{
      id: string;
      storeItemId: string;
      bidderId: string;
      bid: string;
      currency: 'P1X' | 'PCS';
      status: string;
    }> = bidsRes.body.data.items ?? bidsRes.body.data ?? [];

    const myBid = bids.find(b => b.id === bidResponse.body.data.id);
    expect(myBid).toBeTruthy();
    expect(myBid!.storeItemId).toBe('purchase-1');
    expect(myBid!.status).toBe('SOLDOUT');
  });
});
