/**
 * ════════════════════════════════════════════════════════════════════════
 * BU PAKET KIRMIZI — BİLEREK AÇIK BIRAKILDI (skip YOK, gizleme YOK)
 * ════════════════════════════════════════════════════════════════════════
 *
 * NEDEN KIRIK
 *   `/store/items/:id/purchase` artık SENKRON bir satış değil. Split-brain
 *   fix'iyle uç, marketplace order-book'una proxy'lendi
 *   (src/features/store/item/store.item.service.ts → purchaseStoreItem):
 *     1. Uç yalnızca bir MARKET BUY emri YERLEŞTİRİR ve 204 döner.
 *     2. Eşleşme, GOLD/item transferi ve ilanın SOLD'a geçişi
 *        market.deployment.worker'da ASENKRON settle olur.
 *   Bu paketteki 6 test eski senkron sözleşmeyi doğruluyor:
 *     - satın alma sonrası ilan anında SOLD + soldAt dolu
 *     - ikinci satın alma 409 (idempotency)
 *     - bakiye yetersizse 409, ilan CANCELLED ise 409
 *     - SOLD ilan alıcıya 404
 *     - iki alıcı yarışında tam biri 204
 *   Bugün hepsi 204 dönüyor; doğrulama eşleşme anına ertelendi.
 *
 * NE GEREKİYOR
 *   Bu paketi worker-güdümlü entegrasyon testine dönüştürmek: bullmq +
 *   redis + notification queue modül-seviye mock'ları (deseni
 *   tests/workers/market.deployment.worker.test.ts'de hazır), sonra
 *   MarketDeploymentWorker'ı elle tetikleyip settle sonrası durumu
 *   doğrulamak. HTTP paketi gerçek `app`i kullandığı için bu mock'lar
 *   mevcut kurulumla çakışıyor — paketin bölünmesi gerekir.
 *
 * NOT: eşleşme/transfer/expiry davranışının kendisi tests/marketplace/* ve
 * tests/workers/market.deployment.worker.test.ts ile KAPSANIYOR. Burada
 * kapsanmayan tek şey HTTP uç sözleşmesi.
 *
 * ═══ BU İDDİA ÖLÇÜLDÜ (2026-08-21) — BEŞİ DOĞRU, BİRİ DELİKTİ ═══════════
 * Altı testin her biri tek tek kapsayıcı süitlere vuruldu:
 *   happy path        ✅ worker: "emirler eşleşir; P1X ve item el değiştirir"
 *   insufficient 409  ✅ e2e: "bakiye yetmezse rezervasyon reddedilir"
 *   CANCELLED 409     ✅ store.dead-listing.test.ts (4 test, mutasyon kanıtlı)
 *   idempotency 409   ⚖ SEMANTİK DEĞİŞTİ — order-book aynı ilana çoklu BUY'a
 *                       izin verir; çift-harcama koruması rezervasyonda
 *   race (iki alıcı)  🔴→✅ SELL yarısı store.item.test.ts'te yeşildi, BUY
 *                       yarısı (aynı bakiyenin iki kez rezervi) HİÇBİR
 *                       nöbette yoktu → marketplace.e2e.test.ts'e eklendi
 *                       ("eşzamanlı BUY — aynı bakiye iki kez rezerve
 *                       edilemez"), iki kilit birden sökülünce 3/3 kırılıyor
 *   SOLD görünürlüğü  🔴→✅ `SOLD` kelimesi tests/marketplace ve tests/workers
 *                       içinde SIFIR isabet veriyordu → yeni paket:
 *                       tests/store/store.sold-visibility.test.ts (5 test,
 *                       4/4 mutasyon kanıtlı)
 * Yani "kasıtlı borç" iddiası DOĞRUYDU ama iki delik taşıyordu; ikisi de
 * kapatıldı. Bu altı kırmızı hâlâ HTTP sözleşmesini bekliyor — davranışın
 * kendisi artık eksiksiz çivili.
 *
 * ÜRETİM BULGUSU — ✅ DÜZELTİLDİ (2026-08-11). Eskiden purchaseStoreItem yalnız
 * `side !== 'SELL'` kontrolü yapıyordu; ilan CANCELLED/FILLED olsa bile 204
 * dönüp alıcının GOLD'unu rezerve ediyordu (üstelik `Math.max(1, remainingQty)`
 * yüzünden kalan miktar 0 iken bile 1 adetlik emir yerleşiyordu). Artık yalnız
 * OPEN/PARTIAL + kalan miktar > 0 emir yerleştirir; ölü ilan 404 döner ve
 * HİÇBİR emir yaratılmaz. Çivileyen paket: tests/store/store.dead-listing.test.ts
 * (4 test, mutasyonla kanıtlı).
 *
 * Bu paketin 6 kırmızısı DEVAM EDİYOR ve bilinçlidir — yukarıdaki "NE GEREKİYOR"
 * maddesi hâlâ geçerli: HTTP paketini worker-güdümlü entegrasyona çevirmek
 * ayrı bir iş kalemidir. Kırmızı gizlenmez.
 */
import request from 'supertest';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import app from '../../src/app';
import { storeSeed } from './seed/store.start';

type User = {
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

let user: User;
let anotheruser: User;
let adminUser: User;

const createStoreItem = async (user: User, body: CreateStoreItem) => {
  const { quantity = 1, ...rest } = body;
  return await request(app)
    .post('/store/items')
    .set('Authorization', `Bearer ${user.idToken}`)
    .send({ ...rest, quantity });
};

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await storeSeed();

  user = await signInTestUser('user@cryptohighway.com', 'Test1234!');
  anotheruser = await signInTestUser('anotheruser@cryptohighway.com', 'Test1234!');
  adminUser = await signInTestUser('adminuser@cryptohighway.com', 'Test1234!');
}, 60000);

describe('POST /store/items/:id/purchase', () => {
  it('POST /store/items/:id/purchase happy path', async () => {
    // anotheruser ilan açar
    const price = 500; // seed bakiyeleri 10000, rahat
    const created = await createStoreItem(anotheruser, {
      userItemId: 'useritem-2',
      price: String(price),
      currency: 'P1X',
    });
    expect(created.status).toBe(201);
    const id = created.body.data.id;

    // öncesi cüzdan bakiyeleri
    const sellerBefore = await request(app)
      .get(`/users/${anotheruser.localId}/memory-core`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);
    expect(sellerBefore.status).toBe(200);
    const buyerBefore = await request(app)
      .get(`/users/${user.localId}/memory-core`)
      .set('Authorization', `Bearer ${user.idToken}`);
    expect(buyerBefore.status).toBe(200);

    const s0 = sellerBefore.body.data.p1xBalance;
    const b0 = buyerBefore.body.data.p1xBalance;

    const bidRes = await request(app)
      .post(`/store/items/${id}/bid`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({ bid: '500' });
    expect(bidRes.status).toBe(201);

    // satın al
    const pur = await request(app)
      .post(`/store/items/${id}/purchase`)
      .set('Authorization', `Bearer ${user.idToken}`);
    expect(pur.status).toBe(204);

    // owner değişmiş mi? (get userItem ile doğrula ya da /items/:id detayında gömülü alan varsa oradan)
    // burada basitçe tekrar store item çekip kontrol:
    const si = await request(app)
      .get(`/store/items/${id}`)
      .set('Authorization', `Bearer ${adminUser.idToken}`);
    expect(si.status).toBe(200);
    expect(si.body.data.status).toBe('SOLD');
    expect(si.body.data.soldAt).toBeDefined();

    // sonrası cüzdanlar
    const sellerAfter = await request(app)
      .get(`/users/${anotheruser.localId}/memory-core`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);
    expect(sellerAfter.status).toBe(200);
    const buyerAfter = await request(app)
      .get(`/users/${user.localId}/memory-core`)
      .set('Authorization', `Bearer ${user.idToken}`);
    expect(buyerAfter.status).toBe(200);
    expect(Number(sellerAfter.body.data.p1xBalance)).toBe(Number(s0) + price);
    expect(Number(buyerAfter.body.data.p1xBalance)).toBe(Number(b0) - price);

    const purchases = await request(app)
      .get(`/users/${user.localId}/store/purchases`)
      .set('Authorization', `Bearer ${user.idToken}`);
    expect(purchases.status).toBe(200);
    expect(purchases.body.data[0].sellerId).toBe(anotheruser.localId);
    expect(purchases.body.data[0].buyerId).toBe(user.localId);

    const sales = await request(app)
      .get(`/users/${anotheruser.localId}/store/sales`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);
    expect(sales.status).toBe(200);
    expect(sales.body.data[0].sellerId).toBe(anotheruser.localId);
    expect(sales.body.data[0].buyerId).toBe(user.localId);

    const bids = await request(app)
      .get(`/users/${user.localId}/store/bids`)
      .set('Authorization', `Bearer ${user.idToken}`);
    expect(bids.status).toBe(200);
    console.log(bids.body.data);
    expect(bids.body.data[0].storeItemId).toBe(id);
    expect(bids.body.data[0].status).toBe('SOLDOUT');
  });

  it('POST /store/items/:id/purchase idempotency: second attempt returns 409', async () => {
    const created = await createStoreItem(anotheruser, {
      userItemId: 'useritem-2',
      price: '300',
      currency: 'P1X',
    });
    expect(created.status).toBe(201);
    const id = created.body.data.id;

    await request(app)
      .post(`/store/items/${id}/purchase`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .expect(204);
    await request(app)
      .post(`/store/items/${id}/purchase`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .expect(409);
  });

  it('POST /store/items/:id/purchase cannot buy own listing', async () => {
    const created = await createStoreItem(anotheruser, {
      userItemId: 'useritem-2',
      price: '100',
      currency: 'P1X',
    });
    expect(created.status).toBe(201);
    const id = created.body.data.id;

    await request(app)
      .post(`/store/items/${id}/purchase`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`)
      .expect(400);
  });

  it('purchase fails with 409 when buyer has insufficient funds', async () => {
    const created = await createStoreItem(anotheruser, {
      userItemId: 'useritem-2',
      price: '100000',
      currency: 'P1X',
    });
    expect(created.status).toBe(201);
    const id = created.body.data.id;

    // purchase denemesi
    await request(app)
      .post(`/store/items/${id}/purchase`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .expect(409);

    // ilan ACTIVE kalmalı
    const si = await request(app)
      .get(`/store/items/${id}`)
      .set('Authorization', `Bearer ${adminUser.idToken}`);
    expect(si.status).toBe(200);
    expect(si.body.data.status).toBe('ACTIVE');
  });

  it('purchase returns 409 when listing is CANCELLED', async () => {
    const created = await createStoreItem(anotheruser, {
      userItemId: 'useritem-2',
      price: '100',
      currency: 'P1X',
    });
    const id = created.body.data.id;

    await request(app)
      .delete(`/store/items/${id}`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`)
      .expect(204);

    await request(app)
      .post(`/store/items/${id}/purchase`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .expect(409);
  });

  it('SOLD visibility: seller 200, buyer 404, super admin 200', async () => {
    const created = await createStoreItem(anotheruser, {
      userItemId: 'useritem-2',
      price: '100',
      currency: 'P1X',
    });
    const id = created.body.data.id;

    await request(app)
      .post(`/store/items/${id}/purchase`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .expect(204);

    // seller (ilan sahibi) görebilir
    await request(app)
      .get(`/store/items/${id}`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`)
      .expect(200);

    // buyer göremez (non-active listing owner=seller)
    await request(app)
      .get(`/store/items/${id}`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .expect(404);

    // super admin görebilir
    await request(app)
      .get(`/store/items/${id}`)
      .set('Authorization', `Bearer ${adminUser.idToken}`)
      .expect(200);
  });

  it('race: two different buyers, only one succeeds', async () => {
    const created = await createStoreItem(anotheruser, {
      userItemId: 'useritem-2',
      price: '150',
      currency: 'P1X',
    });
    const id = created.body.data.id;

    const p = await Promise.allSettled([
      request(app)
        .post(`/store/items/${id}/purchase`)
        .set('Authorization', `Bearer ${user.idToken}`),
      request(app)
        .post(`/store/items/${id}/purchase`)
        .set('Authorization', `Bearer ${adminUser.idToken}`),
    ]);

    const statuses = p.filter(r => r.status === 'fulfilled').map((r: any) => r.value.status);
    expect(statuses.sort()).toEqual([204, 409]); // sıralı karşılaştırma

    const si = await request(app)
      .get(`/store/items/${id}`)
      .set('Authorization', `Bearer ${adminUser.idToken}`);
    expect(si.body.data.status).toBe('SOLD');
  });
});
