/**
 * ════════════════════════════════════════════════════════════════════════
 * TEKLİF (BID) = DEFTERDE BUY LIMIT EMRİ — SÖZLEŞME YENİDEN YAZILDI
 * ════════════════════════════════════════════════════════════════════════
 * (2026-09-09 · önce 5 kırmızı 1 yeşil, hepsi ÖLÇÜLDÜ)
 *
 * ═══ BU PAKET NİYE KIRMIZIYDI ════════════════════════════════════════════
 * Paket, ürünün TERK ETTİĞİ "StoreItemBid teklif/kabul" modelini sınıyordu.
 * `/store/items/:id/bid` artık order-book'a **BUY LIMIT** emri yerleştirir
 * (`store.item.service.ts` → `bidStoreItem` → `createMarketDeployment`).
 * Eski modelin 409'ları üründe YOK; testleri yeşile boyamak için onları
 * geri koymak, üç ayrı yerde "ÜRÜN KARARI" diye kayıtlı defter modelini
 * geri almak olurdu. Doğru hareket: **testi sözleşmeye uydurmak, ürünü
 * teste değil.**
 *
 * ═══ 🔴 TEŞHİSİN BAŞLIĞI ÖLÇÜMLE ÇÜRÜDÜ ══════════════════════════════════
 * Devralınan teşhis *"rezerve edilen para P1X iken liste GOLD diyor"*
 * diyordu. ÖLÇÜLDÜ — mağaza yolunda bu YANLIŞ:
 *
 *   · `createStoreItemCommandSchema`de **`currency` alanı YOK** — testin
 *     gönderdiği `currency:'P1X'` zod tarafından sessizce ATILIYOR.
 *   · `createStoreItem` çifti DAİMA `quoteAsset:'ITEM'` + quoteItem=GOLD
 *     kuruyor (yoksa kendi yaratıyor: `itemCode:'GOLD'` arar).
 *   · Ölçüm (aynı süitin bıraktığı satırlar):
 *       MarketDeployment BUY → reservedItemId=`useritem-gold-1`,
 *       TechNetwork.quoteAsset=`ITEM`, quote_item=`GOLD`
 *     Yani kilitlenen şey **GOLD item'dır, P1X değil** ve p1xBalance'a
 *     HİÇ DOKUNULMAZ. Mağaza teklifinde "GOLD" etiketi DOĞRUYDU.
 *
 * ⇒ Eski 1. testin `expect('P1X')` satırı bir ÜRÜN kusurunu değil, kendi
 *   bayat varsayımını gösteriyordu (TEST kusuru).
 *
 * ═══ ⚖ AMA GERÇEK ÜRÜN KUSURU YİNE DE VARDI — BAŞKA ÇİFTTE ═══════════════
 * `listUserStoreBids` `side:'BUY'` olan **HER** emri listeler; çift ayrımı
 * yapmaz. Etiket ise `GameCurrency.GOLD` diye SABİTTİ (4 satır, hiçbiri
 * koşullu). P1X-kotalı çiftlerde (`src/seed/start.ts` → `tradepair-gold-usd`,
 * `tradepair-item1-usd`; ayrıca yönetici ucu) emir GERÇEK P1X rezerve eder
 * (`reserveFunds`) ve liste onu "GOLD" diye gösterirdi. Bu ekran teklifin
 * İPTAL EDİLDİĞİ yerdir: neyin geri geleceğini yanlış söylemek bir PARA
 * iddiasının yanlış olmasıdır.
 * Çivisi aşağıda: **"ETİKET ÇİFTTEN TÜRER"** testleri (liste + iptal ucu).
 *
 * ═══ ÖLÇÜLEN ORTAM GERÇEĞİ (assertion'ları bu belirledi) ═════════════════
 * · Eşleştirme **senkron DEĞİL**: `createMarketDeployment` içinde
 *   `matchOrder` çağrısı YORUMA ALINMIŞ ("ASYNC WORKER'a DEVRET").
 *   Testte worker koşmaz ⇒ hiçbir emir eşleşmez, hiçbir ilan SATILMAZ.
 *   Eski 6. testin *"when the item is sold"* öncülü bu süitte YAPISAL
 *   OLARAK ULAŞILAMAZ; onun yerine ulaşılabilir PARA yasası çivilendi.
 * · `bidStatusOfOrder` yalnız PLACED/ACCEPTED/CANCELLED üretir; `SOLDOUT`
 *   hiç doğmaz ⇒ o assertion emekliye ayrıldı (gerekçe kodda yazılı).
 *
 * ═══ BURADA ÇİVİLENMEYENLER (bilerek — başka nöbetin işi) ════════════════
 * · İlanın ACTIVE/ölü statü kapısı → `store.dead-listing.test.ts` (5 test).
 * · Teklifin listede görünmesi + iptalin iadesi → `store.bids-orderbook.test.ts`.
 */
import { resetDatabase } from '../utils/resetDatabase';
import { storeSeed } from './seed/store.start';
import { seed } from '../seed/seed.start';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import prisma from '../../src/core/config/db';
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

/** P1X-kotalı çift — ETİKET testleri için. `beforeAll`da kurulur. */
let p1xPairId: string;

type CreateStoreItem = {
  userItemId: string;
  price: string;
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

  // P1X-KOTALI ÇİFT — süit-yerel fixture, PAYLAŞILAN TOHUMA DOKUNULMADAN.
  //
  // Neden tohum dosyasına yazılmadı: `tests/store/seed/` bütün mağaza
  // süitlerince paylaşılıyor; oraya yeni bir çift/ilan eklemek başka
  // süitlerin liste sayımlarını sessizce kaydırabilirdi. Fixture yalnız
  // bu paketin ihtiyacı olduğu için burada doğuyor.
  const pair = await prisma.techNetwork.create({
    data: {
      baseItemId: 'item-1',
      quoteAsset: 'P1X',
      quoteItemId: null,
      status: 'ACTIVE',
      minQuantity: 1,
      pricePrecision: 2,
    },
  });
  p1xPairId = pair.id;
}, 60000);

const createStoreItem = async (
  seller: { idToken: string; localId: string },
  body: CreateStoreItem,
) => {
  const { quantity = 1, ...rest } = body;
  return await request(app)
    .post('/store/items')
    .set('Authorization', `Bearer ${seller.idToken}`)
    .send({ ...rest, quantity });
};

const memoryCoreOf = async (who: { idToken: string; localId: string }) => {
  const res = await request(app)
    .get(`/users/${who.localId}/memory-core`)
    .set('Authorization', `Bearer ${who.idToken}`);
  expect(res.status).toBe(200);
  return {
    balance: Number(res.body.data.p1xBalance),
    reserved: Number(res.body.data.p1xReserved),
  };
};

const listBidsOf = async (who: { idToken: string; localId: string }) => {
  const res = await request(app)
    .get(`/users/${who.localId}/store/bids`)
    .set('Authorization', `Bearer ${who.idToken}`);
  expect(res.status).toBe(200);
  return (res.body.data ?? []) as Array<{
    id: string;
    bid: string;
    currency: string;
    storeItemCurrency: string;
    status: string;
  }>;
};

/** Defter emri (BUY LIMIT) — marketplace ucundan, mağaza proxy'sinden değil. */
const placeOrder = async (
  who: { idToken: string; localId: string },
  body: { techNetworkId: string; side: 'BUY' | 'SELL'; type: 'LIMIT'; price: string; quantity: number },
) =>
  await request(app)
    .post('/marketplace/deployments')
    .set('Authorization', `Bearer ${who.idToken}`)
    .send(body);

describe('POST /store/items/:id/bid — defter sözleşmesi', () => {
  /**
   * YASA: Teklif listesi KİLİTLENEN VARLIĞI doğru adlandırır.
   * Mağaza ilanının çifti ITEM/GOLD'dur (ölçüldü) ⇒ etiket GOLD ve
   * oyuncunun P1X'ine DOKUNULMAZ. Eski test burada "P1X" bekliyordu.
   */
  it('teklif verilir ve listede GOLD olarak görünür; P1X bakiyesine dokunulmaz', async () => {
    const response = await createStoreItem(anotherUser, {
      userItemId: 'useritem-2',
      price: '5200',
    });
    expect(response.status).toBe(201);
    const storeItem = response.body.data;

    const before = await memoryCoreOf(user);

    const bidResponse = await request(app)
      .post(`/store/items/${storeItem.id}/bid`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({ bid: '100' });
    expect(bidResponse.status).toBe(201);

    const data = await listBidsOf(user);
    expect(data.length).toBe(1);
    expect(data[0].id).toBe(bidResponse.body.data.id);
    expect(data[0].bid).toBe('100');
    expect(data[0].status).toBe('PLACED');
    // Mağaza çifti ITEM/GOLD ⇒ kilitlenen GOLD item'dır.
    expect(data[0].currency).toBe('GOLD');
    expect(data[0].storeItemCurrency).toBe('GOLD');

    // ÖLÇÜLEN PARA GERÇEĞİ: mağaza teklifi P1X'e DOKUNMAZ.
    const after = await memoryCoreOf(user);
    expect(after.balance).toBe(before.balance);
    expect(after.reserved).toBe(before.reserved);

    // …ve GOLD gerçekten kilitlenmiştir (etiket boş bir iddia değil).
    const reservation = await prisma.marketItemReservation.findUnique({
      where: { marketOrderId: bidResponse.body.data.id },
    });
    expect(reservation).toBeTruthy();
    expect(reservation!.status).toBe('ACTIVE');
    expect(reservation!.quantity).toBe(100);
  });

  /**
   * 🔴 YASA (ÜRÜN KUSURUNUN ÇİVİSİ): Para birimi etiketi KOŞULSUZ olamaz —
   * emrin ÇİFTİNDEN türer. P1X-kotalı çiftte gerçek P1X kilitlenir, liste
   * de "P1X" demek zorundadır. Eskiden 4 satır sabit `GOLD` yazıyordu.
   */
  it('ETİKET ÇİFTTEN TÜRER: P1X-kotalı emir listede P1X der ve P1X gerçekten kilitlenir', async () => {
    const before = await memoryCoreOf(user);

    const orderRes = await placeOrder(user, {
      techNetworkId: p1xPairId,
      side: 'BUY',
      type: 'LIMIT',
      price: '100',
      quantity: 1,
    });
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.data.id;

    const mine = await listBidsOf(user);
    const row = mine.find(b => b.id === orderId);
    expect(row).toBeTruthy();
    expect(row!.currency).toBe('P1X');
    expect(row!.storeItemCurrency).toBe('P1X');

    // Etiketin doğruluğu PARAYLA doğrulanır: 100 P1X bakiyeden rezerve geçti.
    const after = await memoryCoreOf(user);
    expect(after.balance).toBe(before.balance - 100);
    expect(after.reserved).toBe(before.reserved + 100);
  });

  /**
   * YASA: İptal ucu da aynı gerçeği söyler (İKİZ EKRAN KURALI).
   * `cancelStoreItemBid` kendi dönüşünde para birimini AYRI yazıyor; liste
   * düzelip iptal dönüşü GOLD kalsaydı kusur ikizinde yaşardı.
   * Ayrıca iade TAM olmalı — teklif parası mahsur kalmaz.
   */
  it('ETİKET ÇİFTTEN TÜRER (iptal ucu): iptal dönüşü P1X der ve rezerv TAM iade edilir', async () => {
    const before = await memoryCoreOf(adminUser);

    const orderRes = await placeOrder(adminUser, {
      techNetworkId: p1xPairId,
      side: 'BUY',
      type: 'LIMIT',
      price: '250',
      quantity: 1,
    });
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.data.id;

    const locked = await memoryCoreOf(adminUser);
    expect(locked.balance).toBe(before.balance - 250);
    expect(locked.reserved).toBe(before.reserved + 250);

    const cancelRes = await request(app)
      .post(`/users/${adminUser.localId}/store/bids/${orderId}/cancel`)
      .set('Authorization', `Bearer ${adminUser.idToken}`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.currency).toBe('P1X');
    expect(cancelRes.body.data.storeItemCurrency).toBe('P1X');
    expect(cancelRes.body.data.status).toBe('CANCELLED');

    // PARA MAHSUR KALMAZ: iptal tam iade eder (çift iade de etmez).
    const after = await memoryCoreOf(adminUser);
    expect(after.balance).toBe(before.balance);
    expect(after.reserved).toBe(before.reserved);
  });

  /**
   * ⚖ ÜRÜN KARARI (defter modeli): order-book aynı çifte birden çok BUY
   * emrine izin verir. Eski "ilan başına tek teklif → 409" kısıtı bilinçli
   * kalktı. YASA: ikinci teklif reddedilmez ve AYRI bir emir olarak doğar —
   * yani parası da AYRICA kilitlenir (sessizce birleştirilmez).
   */
  it('aynı ilana ikinci teklif serbesttir: 201 ve AYRI emir olarak kilitlenir', async () => {
    const response = await createStoreItem(anotherUser, {
      userItemId: 'useritem-2',
      price: '5200',
    });
    expect(response.status).toBe(201);

    const first = await request(app)
      .post(`/store/items/${response.body.data.id}/bid`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({ bid: '100' });
    expect(first.status).toBe(201);

    const second = await request(app)
      .post(`/store/items/${response.body.data.id}/bid`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({ bid: '100' });
    expect(second.status).toBe(201);

    expect(second.body.data.id).not.toBe(first.body.data.id);

    // İki emir de defterde AÇIK ve her biri kendi GOLD rezervini tutuyor.
    const reservations = await prisma.marketItemReservation.findMany({
      where: { marketOrderId: { in: [first.body.data.id, second.body.data.id] } },
    });
    expect(reservations.length).toBe(2);
    expect(reservations.every(r => r.status === 'ACTIVE')).toBe(true);
  });

  /**
   * YASA: Satıcı kendi ilanına teklif VEREMEZ (kendi kendine ticaret kapısı).
   * Koruma üründe VAR, kodu **400** — eski test 409 bekliyordu.
   * (`store.dead-listing.test.ts` de bunu 400 olarak çiviliyor; burada
   * sözleşme testin kendi hattında da doğru yazılıyor.)
   */
  it('satıcı kendi ilanına teklif veremez → 400', async () => {
    const response = await createStoreItem(anotherUser, {
      userItemId: 'useritem-2',
      price: '5200',
    });
    expect(response.status).toBe(201);

    const bidResponse = await request(app)
      .post(`/store/items/${response.body.data.id}/bid`)
      .set('Authorization', `Bearer ${anotherUser.idToken}`)
      .send({ bid: '100' });
    expect(bidResponse.status).toBe(400);
  });

  /**
   * 🔴 ESKİ TEST SANDIĞI ŞEYİ HİÇ SINAMIYORDU: teklifi `anotherUser`
   * veriyordu ama ilanı da `anotherUser` açmıştı ⇒ istek fiyat kapısına
   * VARMADAN yukarıdaki satıcı kapısına takılıp 400 alıyordu. "409 değil
   * 400" farkı, olmayan bir fiyat kuralının kanıtı sanılmıştı.
   *
   * YASA: LIMIT fiyatı SERBESTTİR — ask üstü teklif reddedilmez, defterde
   * meşru olarak bekler. Bu sefer teklifi GERÇEKTEN satıcı olmayan biri
   * veriyor, yani istek fiyat yolunu fiilen yürüyor.
   */
  it('ask üstü teklif reddedilmez: LIMIT fiyatı serbesttir (satıcı olmayan alıcıyla)', async () => {
    const response = await createStoreItem(anotherUser, {
      userItemId: 'useritem-2',
      price: '5200',
    });
    expect(response.status).toBe(201);

    const bidResponse = await request(app)
      .post(`/store/items/${response.body.data.id}/bid`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({ bid: '6000' });
    expect(bidResponse.status).toBe(201);

    // Eşleştirme worker'ın işi (testte koşmaz) ⇒ emir AÇIK bekler.
    const order = await prisma.marketDeployment.findUnique({
      where: { id: bidResponse.body.data.id },
    });
    expect(order).toBeTruthy();
    expect(order!.side).toBe('BUY');
    expect(order!.status).toBe('OPEN');
  });

  /**
   * YASA: Var olmayan ilana teklif 404.
   *
   * ⚠ ESKİ BAŞLIK KÖRDÜ: *"item is not active"* diyor ve
   * `sold-store-item-1`e teklif veriyordu — ama o fixture bir StoreItem
   * satırıdır, ürün ise MarketDeployment okur. Yani 404'ün sebebi "ilan
   * satılmış" DEĞİL "ilan hiç yok"tu; statü kapısı bu testle HİÇ
   * ölçülmüyordu (yeşil ama kör). Başlık ölçtüğü şeye çekildi.
   * Statü kapısının gerçek çivisi: `store.dead-listing.test.ts`.
   */
  it('var olmayan ilana teklif → 404 (statü kapısı DEĞİL; o dead-listing nöbetinde)', async () => {
    const bidResponse = await request(app)
      .post(`/store/items/sold-store-item-1/bid`)
      .set('Authorization', `Bearer ${anotherUser.idToken}`)
      .send({ bid: '100' });
    expect(bidResponse.status).toBe(404);

    // Körlüğü kapatan ölçüm: bu id defterde GERÇEKTEN yok.
    const asOrder = await prisma.marketDeployment.findUnique({
      where: { id: 'sold-store-item-1' },
    });
    expect(asOrder).toBeNull();
  });

  /**
   * 🔴 ESKİ 6. TESTİN YERİNE — ÖNCÜLÜ ULAŞILAMAZDI, YASASI ULAŞILABİLİR.
   *
   * Eski test *"ilan SATILDIĞINDA açık teklifler iptal + rezerv iade"*
   * diyordu. Ölçüldü: bu süitte hiçbir ilan satılamaz (eşleştirme worker'a
   * devredilmiş, testte koşmuyor) ve `SOLDOUT` statüsü ürün tarafından hiç
   * üretilmiyor. Üstelik ilk adımda 404 alıp ölüyordu: `purchase-1`
   * fixture'ı bir StoreItem satırı, ürün ise MarketDeployment okuyor.
   *
   * Yerine geçen YASA — 2026-08-17 "para tuzağı" düzeltmesinin çivisi:
   * **teklif parası GÖRÜNMEZ ŞEKİLDE MAHSUR KALMAZ.** Teklif verildikten
   * sonra oyuncu onu listesinde BULABİLİR, İPTAL EDEBİLİR ve rezerv TAM
   * geri gelir. (Otomatik serbest bırakma bir ÜRÜN KARARIDIR ve burada
   * çivilenmez — bkz. rapor.)
   */
  it('teklif parası mahsur kalmaz: teklif listede bulunur, iptal edilir, GOLD rezervi serbest kalır', async () => {
    const response = await createStoreItem(anotherUser, {
      userItemId: 'useritem-2',
      price: '5200',
    });
    expect(response.status).toBe(201);

    const bidResponse = await request(app)
      .post(`/store/items/${response.body.data.id}/bid`)
      .set('Authorization', `Bearer ${adminUser.idToken}`)
      .send({ bid: '100' });
    expect(bidResponse.status).toBe(201);
    const bidId = bidResponse.body.data.id;

    // 1) GÖRÜNÜR — eski hâlde "tekliflerim" HER ZAMAN boştu.
    const mine = await listBidsOf(adminUser);
    const row = mine.find(b => b.id === bidId);
    expect(row).toBeTruthy();
    expect(row!.status).toBe('PLACED');

    // 2) Rezerv gerçekten duruyor.
    const reserved = await prisma.marketItemReservation.findUnique({
      where: { marketOrderId: bidId },
    });
    expect(reserved).toBeTruthy();
    expect(reserved!.status).toBe('ACTIVE');

    // 3) İPTAL EDİLEBİLİR ve rezerv serbest kalır.
    const cancelRes = await request(app)
      .post(`/users/${adminUser.localId}/store/bids/${bidId}/cancel`)
      .set('Authorization', `Bearer ${adminUser.idToken}`);
    expect(cancelRes.status).toBe(200);

    const afterOrder = await prisma.marketDeployment.findUnique({ where: { id: bidId } });
    expect(afterOrder!.status).toBe('CANCELLED');

    const afterReservation = await prisma.marketItemReservation.findUnique({
      where: { marketOrderId: bidId },
    });
    expect(afterReservation!.status).not.toBe('ACTIVE');
  });
});
