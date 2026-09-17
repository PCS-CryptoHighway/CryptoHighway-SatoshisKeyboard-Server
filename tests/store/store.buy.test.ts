/**
 * ════════════════════════════════════════════════════════════════════════
 * `/store/items/:id/purchase` — HTTP UÇ SÖZLEŞMESİ (bugünkü hâliyle)
 * ════════════════════════════════════════════════════════════════════════
 *
 * BU PAKET 2026-09-18'E KADAR KIRMIZIYDI ve kırmızılığı bilinçliydi: altı test
 * ÖLMÜŞ bir sözleşmeyi (senkron satış) doğruluyordu. Split-brain fix'inden beri
 * uç şunu yapıyor (`store.item.service.ts → purchaseStoreItem`):
 *
 *   1. İlan gerçekten alınabilir mi diye bakar (OPEN/PARTIAL + kalan > 0),
 *   2. ÇİFTİN order-book'una bir MARKET BUY emri YERLEŞTİRİR,
 *   3. 204 döner. Eşleşme · P1X/item transferi · ilanın SOLD'a geçişi
 *      `market.deployment.worker`da ASENKRON settle olur.
 *
 * 🔴 O ALTI TESTİ "YEŞİLE BOYAMAK" MÜMKÜN DEĞİLDİ, ÇÜNKÜ BEKLEDİKLERİ
 *    DAVRANIŞLAR ARTIK YOK — ve bir kısmı bugünkü yolda YAPISAL OLARAK
 *    doğrulanamaz:
 *
 *    · "bakiye yetmezse 409" — emir İLANA değil ÇİFTİN DEFTERİNE gidiyor ve
 *      rezerv ilanın fiyatından değil `calculateQuote` ile EN UCUZ ASK'ten
 *      hesaplanıyor (market.deployment.service.ts, MARKET dalı). Yani pahalı
 *      bir ilana tıklamak "pahalı bir emir" demek DEĞİL. Bu testin cümlesi
 *      bugünkü mimaride yanlıştı; yetersiz bakiyenin kendisi
 *      `tests/marketplace/marketplace.e2e.test.ts`te ("bakiye yetmezse
 *      rezervasyon reddedilir") ve eşzamanlı çift-rezerv yarışıyla birlikte
 *      çivili.
 *    · "CANCELLED ise 409" — bugün 404. Bu bir gerileme değil 2026-08-11
 *      DÜZELTMESİ: kaybolmuş ilanla iptal edilmiş ilan alıcı için aynı şeydir
 *      ve ölü ilana emir yerleştirmek oyuncunun parasını kilitliyordu.
 *    · "satın alma sonrası anında SOLD" — settle asenkron; aşağıda bu bir
 *      EKSİK değil ÇİVİLENEN bir yasa olarak duruyor.
 *    · "SOLD görünürlüğü" ve "iki alıcı yarışı" — bu pakette ikizlenmiyor;
 *      `tests/store/store.sold-visibility.test.ts` (5 test, 4/4 mutasyon) ve
 *      `tests/marketplace/marketplace.e2e.test.ts` (3/3 mutasyon) çiviliyor.
 *
 * ⇒ PAKET SİLİNMEDİ, DÖNÜŞTÜRÜLDÜ. Burada yalnız BAŞKA HİÇBİR YERDE
 *   kapsanmayan şey kalır: **HTTP uç sözleşmesi** — hangi istek hangi kodu
 *   alır, ve uç geriye "oldu" derken arkada GERÇEKTEN ne bırakır.
 *
 * KOMŞU NÖBETLERLE SINIR (ikizleme yasağı):
 *   · `store.dead-listing.test.ts` aynı kapıyı SERVİS seviyesinde çiviliyor
 *     (dört ölü hâl + teklif ikizi). Burada çivilenen, o kararın HTTP'ye
 *     hangi KODLA yansıdığı — iki farklı katman, iki farklı kusur sınıfı.
 *   · Emir sayacı (`alicininEmirSayisi`) o paketin `buyOrderCount` desenidir;
 *     bilerek aynı: "para kilitlendi mi" sorusunun tek gözlenebilir cevabı.
 */
import request from 'supertest';
import prisma from '../../src/core/config/db';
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

const satinAl = (alici: User, ilanId: string) =>
  request(app)
    .post(`/store/items/${ilanId}/purchase`)
    .set('Authorization', `Bearer ${alici.idToken}`);

/**
 * Uç "oldu" dediğinde arkada bırakması GEREKEN tek gözlenebilir iz: alıcının
 * adına yerleşmiş bir BUY emri. Ölü ilanda bu sayı ARTMAMALI — çünkü emir
 * yerleşmesi oyuncunun parasının REZERVE edilmesi demektir.
 */
const alicininEmirSayisi = (alici: User) =>
  prisma.marketDeployment.count({ where: { userId: alici.localId, side: 'BUY' } });

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await storeSeed();

  user = await signInTestUser('user@cryptohighway.com', 'Test1234!');
  anotheruser = await signInTestUser('anotheruser@cryptohighway.com', 'Test1234!');
  adminUser = await signInTestUser('adminuser@cryptohighway.com', 'Test1234!');
}, 60000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('POST /store/items/:id/purchase — uç sözleşmesi', () => {
  it('204 döner VE alıcı adına BUY emri yerleşir (uç boş dönmüyor)', async () => {
    const created = await createStoreItem(anotheruser, {
      userItemId: 'useritem-2',
      price: '500',
      currency: 'P1X',
    });
    expect(created.status).toBe(201);
    const id = created.body.data.id;

    const once = await alicininEmirSayisi(user);
    await satinAl(user, id).expect(204);
    expect(await alicininEmirSayisi(user)).toBe(once + 1);
  }, 30000);

  it('204 ≠ SATILDI: ilan settle olana kadar ACTIVE kalır ve soldAt boştur', async () => {
    // 🔴 BU TESTİN TERSİ ESKİ SÖZLEŞMEYDİ ("anında SOLD"). Bugün satışın
    //   tamamlanması worker'a bağlı; uç yalnız emri yerleştirir. Eğer bir gün
    //   uç yeniden senkron satışa dönerse BURASI kırılır — sessizce değişmesin.
    const created = await createStoreItem(anotheruser, {
      userItemId: 'useritem-2',
      price: '400',
      currency: 'P1X',
    });
    expect(created.status).toBe(201);
    const id = created.body.data.id;

    await satinAl(user, id).expect(204);

    const si = await request(app)
      .get(`/store/items/${id}`)
      .set('Authorization', `Bearer ${adminUser.idToken}`);
    expect(si.status).toBe(200);
    expect(si.body.data.status).toBe('ACTIVE');
    expect(si.body.data.soldAt ?? null).toBeNull();
  }, 30000);

  it('ikinci alım da 204 — order-book çoklu BUY kabul eder (koruma rezervasyonda)', async () => {
    // ⚖ SEMANTİK DEĞİŞİM, kusur DEĞİL: eski uç ikinci denemeye 409 derdi.
    //   Order-book'ta aynı çifte ikinci bir emir vermek meşrudur; çift-harcamayı
    //   engelleyen şey uç değil REZERVASYON (aynı bakiye iki kez rezerve
    //   edilemez — marketplace.e2e.test.ts). Bunu yazıyoruz ki "409 kayboldu"
    //   bir gün gerileme sanılmasın.
    const created = await createStoreItem(anotheruser, {
      userItemId: 'useritem-2',
      price: '300',
      currency: 'P1X',
    });
    expect(created.status).toBe(201);
    const id = created.body.data.id;

    const once = await alicininEmirSayisi(user);
    await satinAl(user, id).expect(204);
    await satinAl(user, id).expect(204);
    expect(await alicininEmirSayisi(user)).toBe(once + 2);
  }, 30000);

  it('satıcı kendi ilanını alamaz: 400 ve HİÇBİR emir yerleşmez', async () => {
    const created = await createStoreItem(anotheruser, {
      userItemId: 'useritem-2',
      price: '100',
      currency: 'P1X',
    });
    expect(created.status).toBe(201);
    const id = created.body.data.id;

    const once = await alicininEmirSayisi(anotheruser);
    await satinAl(anotheruser, id).expect(400);
    expect(await alicininEmirSayisi(anotheruser)).toBe(once);
  }, 30000);

  it('iptal edilmiş ilan: 404 (409 DEĞİL) ve alıcının parası kilitlenmez', async () => {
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

    const once = await alicininEmirSayisi(user);
    await satinAl(user, id).expect(404);
    expect(await alicininEmirSayisi(user)).toBe(once);
  }, 30000);

  it('var olmayan ilan: 404 — ve sayaç KÖR DEĞİL (o ana dek gerçekten emir yerleşmiş)', async () => {
    // VAKUM NÖBETİ: yukarıdaki "sayı artmadı" iddialarının hepsi, sayaç hep 0
    // dönse de YEŞİL kalırdı. Burada sayacın gerçekten hareket ettiğini ayrıca
    // sınıyoruz — aracın başarısızlığı başarısıyla aynı şekle sahip olmasın.
    const once = await alicininEmirSayisi(user);
    expect(once).toBeGreaterThan(0);

    await satinAl(user, 'olmayan-ilan-kimligi').expect(404);
    expect(await alicininEmirSayisi(user)).toBe(once);
  }, 30000);
});
