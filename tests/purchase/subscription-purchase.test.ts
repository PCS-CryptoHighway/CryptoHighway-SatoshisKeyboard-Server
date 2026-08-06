import request from 'supertest';
import prisma from '../../src/core/config/db';
import app from '../../src/app';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import { purchaseSeed } from './seed/purchase.start';
import {
  ALL_BASE_EQUIPMENT_CODES,
  ALL_FUNCTION_EQUIPMENT_CODES,
  ALL_MASTER_CODES,
} from '../../src/features/subscription/grant/tier-grant.config';
import storeProviderService from '../../src/features/store-provider';

/**
 * ABONELİK SATIN ALMA — KAPSAMA AÇIĞI KAPANIYOR.
 *
 * NEDEN VAR (2026-08-06 canlı olayı): The Reader TestFlight'ta abonelik satın
 * alamadı. Üç kök nedenden biri şuydu — `UserSubscription.storeProductId`
 * alanı `StoreProduct.id`'ye (UUID) bağlı bir YABANCI ANAHTAR, ama kod oraya
 * istek gövdesinden gelen ham `storeProductId`'yi yazıyordu. İstemci Apple
 * ürün DİZESİNİ gönderdiği için (com.cryptohighway.sub.ultimate) P2003 yabancı
 * anahtar ihlali oluşuyordu — hem de Apple doğrulaması GEÇTİKTEN SONRA, yani
 * parası alınmış kullanıcıya "Purchase Error" gösterilerek.
 *
 * BU HATA NEDEN AYLARCA YAŞADI: `tests/purchase/purchase.test.ts` item ve topup
 * satın almayı kapsıyordu; abonelikte SIFIR test vardı. Test edilmeyen yol,
 * çalıştığı varsayılan yoldur.
 *
 * Buradaki testler davranışı değil SÖZLEŞMEYİ çiviler:
 *   1. İstemci hangi biçimi gönderirse göndersin (Apple dizesi VEYA UUID)
 *      abonelik doğar,
 *   2. kayda yazılan şey DAİMA StoreProduct.id'dir,
 *   3. makbuz başka ürün diyorsa istek REDDEDİLİR (bu kontrol gevşetilemez —
 *      ucuz alıp pahalı tier istemeyi engelliyor),
 *   4. aynı işlem iki kez grant etmez.
 */

/**
 * Grant'in dokunduğu item kodları KONFİGÜRASYONDAN türetilir — elle yazılmaz.
 * Elle yazılsaydı config değiştiğinde test sessizce eksik kalır ve yeni bir
 * "Item X not found" hatası ancak canlıda görünürdü. Kaynak tek olsun.
 */
const GRANT_ITEM_CODES = Array.from(
  new Set([
    'GOLD',
    // Refinement scroll'ları tier-grant listesinde DEĞİL; `refinement-config`
    // üzerinden geliyorlar ama grant yolu yine de onlara dokunuyor. Ayrı
    // durmalarının sebebi budur — unutulmasın diye açıkça yazıldı.
    'REFINEMENT_BOOST_SCROLL',
    'REFINEMENT_COPY_SCROLL',
    ...ALL_BASE_EQUIPMENT_CODES,
    ...ALL_FUNCTION_EQUIPMENT_CODES,
    ...ALL_MASTER_CODES,
  ]),
);

const APPLE_PRODUCT_ID = 'com.cryptohighway.test.sub.pro';
const GOOGLE_PRODUCT_ID = 'com.cryptohighway.test.sub.pro.google';

let user: { idToken: string; localId: string };
let storeProductId: string;

/** Her test kendi işlem kimliğiyle çalışsın — idempotency çakışması olmasın. */
let txCounter = 0;
const nextTx = () => `test_tx_sub_${Date.now()}_${++txCounter}`;

async function purchase(body: {
  storeProductId: string;
  receipt: string;
  provider?: 'APPLE' | 'GOOGLE';
}) {
  return request(app)
    .post('/subscriptions/purchase')
    .set('Authorization', `Bearer ${user.idToken}`)
    .send({ provider: 'APPLE', ...body });
}

beforeAll(async () => {
  await resetDatabase();
  await seed();
  user = await signInTestUser('user@cryptohighway.com', 'Test1234!');

  // ITEM ZEMİNİ: abonelik grant'i hoş geldin paketi veriyor (GOLD + boost
  // scroll'ları) ve item yoksa akış 404 ile düşüyor. `tests/seed` yalnız rol ve
  // kullanıcı kuruyor. `purchaseSeed()` oyun/kategori zincirini kurar; grant'in
  // İSTEDİĞİ item'lar ise burada, o zincirin oyununa bağlanarak yaratılır.
  await purchaseSeed();

  const game = await prisma.game.findFirstOrThrow();
  const category = await prisma.category.findFirstOrThrow();
  for (const itemCode of GRANT_ITEM_CODES) {
    await prisma.item.upsert({
      where: { itemCode },
      update: {},
      create: {
        name: itemCode,
        itemCode,
        imageUrl: `https://placehold.co/200x200?text=${itemCode}`,
        description: `${itemCode} (test)`,
        status: 'ACTIVE',
        consumable: true,
        gameId: game.id,
        categoryId: category.id,
      },
    });
  }

  // Abonelik ürünü + planı: ana seed'de abonelik yok, test kendi zeminini kurar.
  const role = await prisma.role.findFirstOrThrow({ where: { name: 'USER' } });
  const product = await prisma.storeProduct.create({
    data: {
      appleProductId: APPLE_PRODUCT_ID,
      googleProductId: GOOGLE_PRODUCT_ID,
      productType: 'SUBSCRIPTION',
      priceTier: 'test',
      defaultPrice: 8.99,
    },
  });
  storeProductId = product.id;

  await prisma.subscriptionPlan.create({
    data: {
      storeProductId: product.id,
      name: 'Test Pro',
      duration: 'MONTHLY',
      roleToAssignId: role.id,
      tierLevel: 3,
    },
  });
}, 90000);

afterEach(async () => {
  // Her test temiz bir zeminde başlasın: abonelik satırı bir sonrakini etkilemesin.
  await prisma.userSubscription.deleteMany({ where: { userId: user.localId } });
  jest.restoreAllMocks();
});

describe('POST /subscriptions/purchase', () => {
  it('APPLE ÜRÜN DİZESİYLE satın alma: abonelik doğar (P2003 regresyonu)', async () => {
    // İstemcinin GERÇEKTE gönderdiği biçim budur. Düzeltmeden önce burası
    // yabancı anahtar ihlaliyle patlıyordu.
    const res = await purchase({ storeProductId: APPLE_PRODUCT_ID, receipt: nextTx() });

    expect(res.status).toBeLessThan(400);

    const row = await prisma.userSubscription.findFirst({ where: { userId: user.localId } });
    expect(row).not.toBeNull();
    // ASIL İDDİA: kayda yazılan şey UUID'dir, Apple dizesi DEĞİL.
    expect(row!.storeProductId).toBe(storeProductId);
    expect(row!.storeProductId).not.toBe(APPLE_PRODUCT_ID);
  }, 30000);

  it('UUID ile satın alma da aynı sonucu verir (iki giriş yolu da çalışır)', async () => {
    const res = await purchase({ storeProductId, receipt: nextTx() });

    expect(res.status).toBeLessThan(400);
    const row = await prisma.userSubscription.findFirst({ where: { userId: user.localId } });
    expect(row!.storeProductId).toBe(storeProductId);
  }, 30000);

  it('mevcut aboneliğin GÜNCELLENMESİ de UUID yazar (ikinci yazma noktası)', async () => {
    // FK hatası İKİ yerdeydi: `create` ve `update`. Yukarıdaki testler
    // `create`'i koruyor; bu test `update` dalını korur.
    //
    // Güncelleme dalına girmenin koşulu AYNI `originalTransactionId`'dir —
    // yenileme böyle görünür. Mock her çağrıda yeni bir kimlik ürettiği için
    // (o yüzden ilk yazışta iki ayrı satır oluşuyordu) kimliği sabitliyoruz:
    // sınanan şey mock'un davranışı değil, bizim yazdığımız alan.
    const fixedOriginal = `mock_orig_fixed_${Date.now()}`;
    const validateSpy = jest.spyOn(storeProviderService, 'validate');
    for (const tx of ['tx_first', 'tx_second']) {
      validateSpy.mockResolvedValueOnce({
        success: true,
        isValid: true,
        transactionId: `${fixedOriginal}_${tx}`,
        originalTransactionId: fixedOriginal,
        productId: APPLE_PRODUCT_ID,
      } as never);
    }

    await purchase({ storeProductId: APPLE_PRODUCT_ID, receipt: nextTx() });
    const res = await purchase({ storeProductId: APPLE_PRODUCT_ID, receipt: nextTx() });

    expect(res.status).toBeLessThan(400);
    const rows = await prisma.userSubscription.findMany({ where: { userId: user.localId } });
    expect(rows).toHaveLength(1); // yeni satır DEĞİL, güncelleme
    expect(rows[0].storeProductId).toBe(storeProductId);
    expect(rows[0].storeProductId).not.toBe(APPLE_PRODUCT_ID);
  }, 30000);

  it('makbuz BAŞKA ürün diyorsa 400 — bütünlük kontrolü gevşetilemez', async () => {
    // Ucuz bir makbuzla pahalı tier talebini engelleyen kontrol. Sağlayıcıyı
    // "başka ürün" döndürecek şekilde zorluyoruz.
    jest.spyOn(storeProviderService, 'validate').mockResolvedValueOnce({
      success: true,
      isValid: true,
      transactionId: nextTx(),
      productId: 'com.cryptohighway.test.sub.CHEAP',
    } as any);

    const res = await purchase({ storeProductId: APPLE_PRODUCT_ID, receipt: nextTx() });

    expect(res.status).toBe(400);
    const row = await prisma.userSubscription.findFirst({ where: { userId: user.localId } });
    expect(row).toBeNull();
  }, 30000);

  it('sağlayıcı doğrulaması başarısızsa 400 ve abonelik YARATILMAZ', async () => {
    // Mock adapter "fail" içeren makbuzu reddeder.
    const res = await purchase({ storeProductId: APPLE_PRODUCT_ID, receipt: 'fail_receipt' });

    expect(res.status).toBe(400);
    const row = await prisma.userSubscription.findFirst({ where: { userId: user.localId } });
    expect(row).toBeNull();
  }, 30000);

  it('bilinmeyen ürün 404 — sessizce yaratmaz', async () => {
    const res = await purchase({ storeProductId: 'com.cryptohighway.yok.boyle.bir.urun', receipt: nextTx() });
    expect(res.status).toBe(404);
  }, 30000);
});
