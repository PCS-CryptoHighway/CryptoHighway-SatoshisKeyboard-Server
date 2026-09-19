import request from 'supertest';
import prisma from '../../src/core/config/db';
import { __setStorefrontAuditForTest } from '../../src/features/purchase/storefront-guard';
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
import { hesapJetonu } from '../../src/features/store-provider/hesap-jetonu';
import * as jwsDogrulayici from '../../src/features/store-provider/apple.jws-verifier';
import {
  computeMonthIndex,
  grantAnchorOf,
} from '../../src/features/subscription/grant/month-index';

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
const BASIC_APPLE_ID = 'com.cryptohighway.test.sub.basic';
let basicStoreProductId: string;

/** Her test kendi işlem kimliğiyle çalışsın — idempotency çakışması olmasın. */
let txCounter = 0;
const nextTx = () => `test_tx_sub_${Date.now()}_${++txCounter}`;

async function purchase(body: {
  storeProductId: string;
  receipt: string;
  provider?: 'APPLE' | 'GOOGLE';
  signedTransaction?: string;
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

  // İKİNCİ KADEME — yükseltme/düşürme yönünü sınamak için (2026-08-21).
  const basicUrun = await prisma.storeProduct.create({
    data: {
      appleProductId: BASIC_APPLE_ID,
      googleProductId: `${BASIC_APPLE_ID}.g`,
      productType: 'SUBSCRIPTION',
      priceTier: 'test',
      defaultPrice: 0.99,
    },
  });
  basicStoreProductId = basicUrun.id;
  await prisma.subscriptionPlan.create({
    data: {
      storeProductId: basicUrun.id,
      name: 'Test Basic',
      duration: 'MONTHLY',
      roleToAssignId: role.id,
      tierLevel: 1,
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

/**
 * LAPSE SONRASI YENİDEN ABONELİK — "ödedi, hiçbir şey almadı" sınıfı.
 *
 * Zincir şöyle kırılıyordu: aynı planla dönüşte planChanged=false olduğu için
 * upgrade dalı grant vermiyor · webhook yalnız DID_RENEW'de veriyor · cron ise
 * monthIndex'i startsAt'ten türetip eski hayatın log'una çarpıyor ve
 * "zaten verildi" diye atlıyordu. Sonuç: para alındı, kalıcı sıfır teslim.
 */
describe('POST /subscriptions/purchase — lapse sonrası dönüş', () => {
  async function goldBalance(): Promise<number> {
    const gold = await prisma.item.findUniqueOrThrow({ where: { itemCode: 'GOLD' } });
    const ui = await prisma.userItem.findFirst({
      where: { userId: user.localId, itemId: gold.id },
      select: { quantity: true },
    });
    return ui?.quantity ?? 0;
  }

  /** Aynı originalTransactionId, farklı transactionId — Apple yenilemesi böyle görünür. */
  function pinProvider(original: string, count: number) {
    const spy = jest.spyOn(storeProviderService, 'validate');
    for (let i = 0; i < count; i++) {
      spy.mockResolvedValueOnce({
        success: true,
        isValid: true,
        transactionId: `${original}_tx${i}`,
        originalTransactionId: original,
        productId: APPLE_PRODUCT_ID,
      } as never);
    }
  }

  it('lapse sonrası AYNI planla dönüşte grant VERİLİR ve sayaç çakışmaz', async () => {
    const original = `mock_orig_lapse_${Date.now()}`;
    pinProvider(original, 2);

    await purchase({ storeProductId: APPLE_PRODUCT_ID, receipt: nextTx() });
    const sub = await prisma.userSubscription.findFirstOrThrow({
      where: { userId: user.localId },
    });

    // Önceki hayatta bir aylık yenileme yaşanmış olsun — çakışmanın kaynağı bu.
    await prisma.subscriptionGrantLog.create({
      data: {
        userId: user.localId,
        subscriptionId: sub.id,
        reason: 'MONTHLY_RENEWAL',
        monthIndex: 1,
        tierLevel: 3,
      },
    });
    // Abonelik bitti.
    await prisma.userSubscription.update({
      where: { id: sub.id },
      data: { status: 'EXPIRED', expiresAt: new Date(Date.now() - 86_400_000) },
    });

    const before = await goldBalance();
    const res = await purchase({ storeProductId: APPLE_PRODUCT_ID, receipt: nextTx() });
    expect(res.status).toBeLessThan(400);

    // 1) Teslim gerçekten yapıldı.
    expect(await goldBalance()).toBeGreaterThan(before);

    // 2) Yeni grant, eski hayatın index'iyle ÇAKIŞMAYAN bir index aldı.
    const monthlies = await prisma.subscriptionGrantLog.findMany({
      where: { subscriptionId: sub.id, reason: 'MONTHLY_RENEWAL' },
      orderBy: { monthIndex: 'asc' },
      select: { monthIndex: true },
    });
    expect(monthlies.map(m => m.monthIndex)).toEqual([1, 2]);

    // 3) Çapa kuruldu ve sayaç monoton devam edecek: bugün 2 üretir (az önce
    //    verildi → cron atlar), gelecek YILDÖNÜMÜNDE 3 üretir (taze).
    //
    // ⚠ BU İDDİA 2026-08-21'de DÜZELTİLDİ — eski hâli KUSURU KODLUYORDU:
    //   const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 15);
    //   expect(…, nextMonth).toBe(3);
    // yani "sonraki takvim ayı = index+1, GÜNÜ ne olursa olsun". `computeMonthIndex`
    // artık YILDÖNÜMÜ sayıyor (takvim sınırı değil), bu yüzden çapa ayın 21'iyse
    // 15'i henüz index'i artırmaz — doğru cevap 2'dir. Testin NİYETİ (sayaç
    // monoton devam eder, çakışma yok) korundu; ÖLÇÜSÜ düzeltildi.
    //
    // Ayrıca yerel `new Date(y, m, d)` yerine UTC kullanılıyor: fonksiyon UTC
    // okuyor, test yerel kuruyordu — TZ'ye göre kayan bir iddiaydı.
    const after = await prisma.userSubscription.findUniqueOrThrow({ where: { id: sub.id } });
    expect(after.grantAnchorAt).not.toBeNull();
    const anchor = grantAnchorOf(after);
    const now = new Date();
    expect(computeMonthIndex(anchor, now)).toBe(2);

    // Yıldönümünden BİR GÜN ÖNCE hâlâ 2, yıldönümünde 3.
    const ayEkle = (d: Date, k: number) => {
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth() + k;
      const sonGun = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
      return new Date(Date.UTC(y, m, Math.min(d.getUTCDate(), sonGun), 12));
    };
    const yildonumu = ayEkle(anchor, 3);
    const oncekiGun = new Date(yildonumu.getTime() - 86400000);
    expect(computeMonthIndex(anchor, oncekiGun)).toBe(2);
    expect(computeMonthIndex(anchor, yildonumu)).toBe(3);
  }, 30000);

  it('lapse YOKSA (abonelik hâlâ aktif) ekstra grant verilmez — çift teslim yok', async () => {
    const original = `mock_orig_active_${Date.now()}`;
    pinProvider(original, 2);

    await purchase({ storeProductId: APPLE_PRODUCT_ID, receipt: nextTx() });
    const sub = await prisma.userSubscription.findFirstOrThrow({
      where: { userId: user.localId },
    });

    const before = await goldBalance();
    const res = await purchase({ storeProductId: APPLE_PRODUCT_ID, receipt: nextTx() });
    expect(res.status).toBeLessThan(400);

    expect(await goldBalance()).toBe(before);
    const monthlies = await prisma.subscriptionGrantLog.count({
      where: { subscriptionId: sub.id, reason: 'MONTHLY_RENEWAL' },
    });
    expect(monthlies).toBe(0);
    const after = await prisma.userSubscription.findUniqueOrThrow({ where: { id: sub.id } });
    expect(after.grantAnchorAt).toBeNull(); // çapaya dokunulmadı
  }, 30000);
});

/**
 * ═══ YÖN + ÖDEME BAŞINA PAKET (2026-08-21) ══════════════════════════════
 *
 * Sözleşme (dün ölçülüp çivilendi — `tests/subscription/month-index.test.ts`):
 * **paket sayısı = ödeme sayısı.** Bu süit onu plan DEĞİŞİKLİĞİ yolunda sınar.
 *
 * KAPATILAN İKİ KUSUR:
 * (A) İdempotency anahtarı `monthIndex: newTierLevel` idi → `(sub, UPGRADE, 3)`
 *     bir abonelikte ÖMÜRDE BİR KEZ yazılabiliyordu. Pro'ya yükselt → Basic'e
 *     düş → tekrar Pro'ya yükselt: Apple ANINDA ücretlendirir ama satır zaten
 *     var → `existing` hit → `return null` → **para alındı, teslim yok, tören
 *     de yok.** Sessiz kayıp.
 * (B) Yön kontrolü yoktu: düşürme de "UPGRADE" sayılıp düşük kademenin
 *     `firstGrant` paketi TAM veriliyordu — oysa Apple düşürmeyi dönem sonuna
 *     erteler, o anda YENİ ÖDEME YOKTUR.
 */
describe('POST /subscriptions/purchase — plan değişikliğinde YÖN ve ÖDEME', () => {
  function pinMulti(original: string, urunler: string[]) {
    const spy = jest.spyOn(storeProviderService, 'validate');
    urunler.forEach((pid, i) => {
      spy.mockResolvedValueOnce({
        success: true,
        isValid: true,
        transactionId: `${original}_tx${i}`,
        originalTransactionId: original,
        productId: pid,
      } as never);
    });
  }

  const upgradeLoglari = (subId: string) =>
    prisma.subscriptionGrantLog.findMany({
      where: { subscriptionId: subId, reason: 'UPGRADE' },
      orderBy: { monthIndex: 'asc' },
      select: { monthIndex: true, tierLevel: true },
    });

  it('🔴 VAKUM KORUMASI: iki kademe zemini GERÇEKTEN kuruldu', async () => {
    const planlar = await prisma.subscriptionPlan.findMany({ select: { tierLevel: true } });
    expect(planlar.map(p => p.tierLevel).sort()).toEqual([1, 3]);
    expect(basicStoreProductId).toBeTruthy();
  });

  it('🔴 (A) AYNI KADEMEYE İKİNCİ YÜKSELTME DE PAKET ALIR — ödeme karşılıksız kalmaz', async () => {
    const original = `mock_orig_dir_${Date.now()}`;
    // Basic al → Pro'ya yükselt → Basic'e dön → tekrar Pro'ya yükselt
    pinMulti(original, [BASIC_APPLE_ID, APPLE_PRODUCT_ID, BASIC_APPLE_ID, APPLE_PRODUCT_ID]);
    await purchase({ storeProductId: BASIC_APPLE_ID, receipt: nextTx() });
    const sub = await prisma.userSubscription.findFirstOrThrow({
      where: { userId: user.localId },
      select: { id: true },
    });

    await purchase({ storeProductId: APPLE_PRODUCT_ID, receipt: nextTx() }); // ↑ Pro
    expect((await upgradeLoglari(sub.id)).length).toBe(1);

    await purchase({ storeProductId: BASIC_APPLE_ID, receipt: nextTx() });   // ↓ Basic
    await purchase({ storeProductId: APPLE_PRODUCT_ID, receipt: nextTx() }); // ↑ Pro TEKRAR

    const loglar = await upgradeLoglari(sub.id);
    // Eski kod burada 1 bırakıyordu: ikinci Pro ödemesi karşılıksız kalıyordu.
    expect(loglar.length).toBe(2);
    expect(loglar.map(l => l.monthIndex)).toEqual([1, 2]); // MONOTON, tier DEĞİL
    expect(loglar.map(l => l.tierLevel)).toEqual([3, 3]);
  }, 60000);

  it('🔴 (B) DÜŞÜRME PAKET ÜRETMEZ — ödeme yoksa teslim de yok', async () => {
    const original = `mock_orig_down_${Date.now()}`;
    pinMulti(original, [APPLE_PRODUCT_ID, BASIC_APPLE_ID]);
    await purchase({ storeProductId: APPLE_PRODUCT_ID, receipt: nextTx() }); // Pro ile başla
    const sub = await prisma.userSubscription.findFirstOrThrow({
      where: { userId: user.localId },
      select: { id: true },
    });
    const once = await upgradeLoglari(sub.id);

    await purchase({ storeProductId: BASIC_APPLE_ID, receipt: nextTx() });   // ↓ Basic
    const sonra = await upgradeLoglari(sub.id);

    // Eski kod Basic'in firstGrant paketini TAM veriyordu.
    expect(sonra.length).toBe(once.length);
  }, 60000);

  it('DÜŞÜRME yine de PLANI değiştirir — grant yok ≠ işlem yok', async () => {
    const original = `mock_orig_down2_${Date.now()}`;
    pinMulti(original, [APPLE_PRODUCT_ID, BASIC_APPLE_ID]);
    await purchase({ storeProductId: APPLE_PRODUCT_ID, receipt: nextTx() });
    await purchase({ storeProductId: BASIC_APPLE_ID, receipt: nextTx() });
    const sub = await prisma.userSubscription.findFirstOrThrow({
      where: { userId: user.localId },
      include: { subscriptionPlan: true },
    });
    expect(sub.subscriptionPlan.tierLevel).toBe(1);
    expect(sub.status).toBe('ACTIVE');
  }, 60000);
});

/**
 * GEREK-1194 — KULLANICI BAŞINA EN FAZLA **BİR ÖDEMELİ** AKTİF ABONELİK.
 *
 * ═══ KURAL LİTERAL HÂLİYLE UYGULANAMAZ, VE BU ÖLÇÜMLE ÇIKTI ═══════════════
 * Anayasa (GEREK-1194) *"Aynı anda iki abonelik aktif olamaz"* diyor. Kapı
 * denetimi bunu KRİTİK-KAPISIZ işaretledi. Ama harfiyen uygulamak YANLIŞ
 * olurdu: birden çok AKTİF SATIR bu üründe **bilinçli bir tasarımdır** —
 * kurucu ödülü ömürlük bir Basic satırı yazıyor (`originalTransactionId:
 * null`) ve `cift-satir-tek-grant.test.ts` o gerçeği zaten çiviliyor
 * (iki satır, TEK grant). Kuralı satır sayısı olarak uygulamak, vaat edilmiş
 * "ÖMÜR BOYU Basic" hediyesini öldürürdü.
 *
 * ⇒ Korunması gereken değişmez satır sayısı DEĞİL: **iki kez ödetmemek.**
 *
 * ═══ AÇIK NEREDEYDİ ══════════════════════════════════════════════════════
 * `subscription-purchase.service` mevcut satırı YALNIZ `originalTransactionId`
 * ile arıyor (`findUnique`). Farklı bir original transaction ile gelen ikinci
 * ödeme onu bulamaz → `create` dalına düşer → **ikinci ödemeli AKTİF satır**.
 * T0-3'te prod'da gözlenen hâl tam buydu (tier1 + tier4 aynı anda ACTIVE) ve
 * planın kaydı bunu "çift tahsilse iade riski" diye işaretlemişti.
 *
 * ⚠ ŞEMA KISITI BU TURDA EKLENMEDİ ve bu bir KARAR: canlı veride mükerrer
 * satır varsa migration düşer, ve prod ölçümü bu turda ALINAMADI. Kısıt
 * servis düzeyinde çivilendi; şema kısıtı ölçümden sonra ayrı adımdır.
 */
describe('GEREK-1194 — tek ÖDEMELİ aktif abonelik', () => {
  afterEach(async () => {
    await prisma.userSubscription.deleteMany({ where: { userId: user.localId } });
    jest.restoreAllMocks();
  });

  it('🔴 farklı original transaction ile ikinci ödeme: ESKİ ödemeli satır KAPANIR', async () => {
    const damga = Date.now();
    const validateSpy = jest.spyOn(storeProviderService, 'validate');
    // İKİ FARKLI original transaction — yani Apple'ın "aynı abonelik" demediği
    // iki ayrı ödeme. `existing` araması yalnız bu alana baktığı için ikincisi
    // `create` dalına düşer; korunan şey tam olarak orası.
    for (const orig of ['origA', 'origB']) {
      validateSpy.mockResolvedValueOnce({
        success: true,
        isValid: true,
        transactionId: `${orig}_tx_${damga}`,
        originalTransactionId: `${orig}_${damga}`,
        productId: APPLE_PRODUCT_ID,
      } as never);
    }
    for (let i = 0; i < 2; i++) {
      const res = await purchase({ storeProductId: APPLE_PRODUCT_ID, receipt: nextTx() });
      expect(res.status).toBeLessThan(400);
    }

    const aktifOdemeli = await prisma.userSubscription.findMany({
      where: {
        userId: user.localId,
        status: 'ACTIVE',
        originalTransactionId: { not: null },
      },
    });
    // ASIL İDDİA: iki ödeme geldi, AKTİF ödemeli satır BİR tane.
    expect(aktifOdemeli).toHaveLength(1);

    const kapanan = await prisma.userSubscription.findMany({
      where: { userId: user.localId, status: 'EXPIRED' },
    });
    expect(kapanan).toHaveLength(1);
    // Kapanan satır sessizce silinmez — tarihi kalır.
    expect(kapanan[0].cancelledAt).not.toBeNull();
  }, 60000);

  it('🔴 HEDİYE satırına DOKUNULMAZ — "ömür boyu Basic" vaadi korunur', async () => {
    // Kurucu ödülünün yazdığı satırın şekli: ödemesiz, süresiz.
    const plan = await prisma.subscriptionPlan.findFirstOrThrow({
      where: { storeProductId: basicStoreProductId },
    });
    const hediye = await prisma.userSubscription.create({
      data: {
        userId: user.localId,
        subscriptionPlanId: plan.id,
        storeProductId: basicStoreProductId,
        originalTransactionId: null,
        platform: 'APPLE',
        status: 'ACTIVE',
        expiresAt: null,
      },
    });

    const res = await purchase({ storeProductId: APPLE_PRODUCT_ID, receipt: nextTx() });
    expect(res.status).toBeLessThan(400);

    const sonra = await prisma.userSubscription.findUniqueOrThrow({ where: { id: hediye.id } });
    // Hediye AYNEN durur: ne kapatıldı ne süresi verildi.
    expect(sonra.status).toBe('ACTIVE');
    expect(sonra.expiresAt).toBeNull();
    expect(sonra.cancelledAt).toBeNull();
  }, 60000);
});

describe('D1 — ABONELİK yüzeyinde teslim edilebilirlik kapısı', () => {
  /**
   * 🔴 NEDEN VAR (2026-08-28) — envanter #25'in gerçek yarısı.
   *
   * D1 kapısı (`410 PRODUCT_NOT_DELIVERABLE`) ÜÇ satın alma yüzeyinde de
   * kodda VAR. Ama testi yalnız İKİSİNDE vardı:
   *   · item  → `item-purchase.test.ts:124`   ✅
   *   · pack  → `pack-purchase.test.ts:172`   ✅
   *   · ABONELİK → `subscription-purchase.service.ts` kapısı çivisizdi ❌
   *
   * Yani kuralın en değerli yüzeyi — **tekrarlayan gelir** — ölçülmüyordu.
   * Kapı sökülse hiçbir test kırılmazdı ([[feedback_muhur_kapsami_tiptir]]:
   * tek yerde kapatılan kural ikizinde yaşar; bu turda üçüncü kez).
   *
   * ⚠ Envanter kalemi kapının `subscription-purchase.test.ts`te olmadığını
   * doğru söylüyordu ama SEBEBİ yanlış çerçevelemişti ("mutasyon C karşılığı
   * yok"): eksik olan mutasyon değil, YÜZEYİN KENDİSİYDİ.
   */
  afterEach(() => {
    __setStorefrontAuditForTest(null);
  });

  it('🔴 VAKUM: kapı KAPALIYKEN abonelik GERÇEKTEN satın alınabiliyor', async () => {
    // Bu yeşil değilse aşağıdaki "410 yedi" iddiası bir şey kanıtlamaz:
    // istek zaten başka sebeple düşüyor olabilirdi.
    __setStorefrontAuditForTest(null);
    const res = await purchase({ storeProductId: APPLE_PRODUCT_ID, receipt: nextTx() });
    expect(res.status).toBeLessThan(400);
  }, 30000);

  it('ihlal kümesindeki ABONELİK ürünü 410 yer ve satır YARATILMAZ', async () => {
    __setStorefrontAuditForTest({
      violations: [
        { kind: 'TESLİM_EDİLEMEZ', surface: 'subscriptionPlan', id: 'x', detail: 'test' },
      ],
      ranAt: new Date(),
      blockedPackKeys: new Set(),
      blockedProductIds: new Set([APPLE_PRODUCT_ID]),
      blockedCaravanItemIds: new Set(),
      blockedTopupIds: new Set(),
    });

    const res = await purchase({ storeProductId: APPLE_PRODUCT_ID, receipt: nextTx() });

    // 410 BİLEREK (409 DEĞİL): istemci 409'u "zaten işlendi" sayıp
    // transaction'ı finish ediyor — 410'da işlem kuyrukta YAŞAR.
    expect(res.status).toBe(410);
    expect(JSON.stringify(res.body)).toContain('PRODUCT_NOT_DELIVERABLE');

    // ASIL İDDİA: para yolu ödeme ÖNCESİ kesilir — abonelik satırı doğmaz.
    const row = await prisma.userSubscription.findFirst({ where: { userId: user.localId } });
    expect(row).toBeNull();
  }, 30000);

  it('küme temizlenince aynı abonelik yeniden alınabilir (kapı kalıcı iz bırakmaz)', async () => {
    const res = await purchase({ storeProductId: APPLE_PRODUCT_ID, receipt: nextTx() });
    expect(res.status).toBeLessThan(400);
  }, 30000);
});

/**
 * ═══ 21.301 · APPLE KİMLİĞİ BİR, OYUN HESABI İKİ (2026-09-18) ═══════════════
 *
 * CANLI OLAY: TestFlight 395'te Reader Premium ve Ultimate için ÖDEDİ. Apple
 * aboneliği oyun hesabına değil Apple kimliğine bağlar; o kimliğin aboneliği
 * 6 Ağustos'tan beri BAŞKA bir oyun hesabına kayıtlıydı. Sunucu her denemeyi
 * `SUBSCRIPTION_OWNED_BY_OTHER_ACCOUNT` 409'uyla reddetti, istemci "kuyruğa
 * alındı" dedi ve Apple'ın SUBSCRIBED bildirimi aboneliği ESKİ hesapta uzattı.
 * Bu kapının o güne kadar TEK testi yoktu.
 *
 * SÖZLEŞME:
 *   · imzalı jeton ÖDEYEN hesabı gösteriyorsa satır ona DEVREDİLİR;
 *   · jeton yoksa ya da başkasınınsa 409 KALIR (hırsızlık kilidi);
 *   · bildirim ödemeden ÖNCE satırı "etkin" yapmış olsa bile AYNI planla
 *     yapılan yeni ödeme (`transactionReason: PURCHASE`) ödülünü alır;
 *     yenileme (`RENEWAL`) ise bu yoldan ödül ÜRETMEZ (onu webhook verir).
 */
describe('21.301 — abonelik sahipliği ve yeni ödeme', () => {
  let sahip: { idToken: string; localId: string };

  beforeAll(async () => {
    sahip = await signInTestUser('anotheruser@cryptohighway.com', 'Test1234!');
  }, 30000);

  afterEach(async () => {
    await prisma.userSubscription.deleteMany({
      where: { userId: { in: [user.localId, sahip.localId] } },
    });
  });

  async function goldBalance(uid: string): Promise<number> {
    const gold = await prisma.item.findUniqueOrThrow({ where: { itemCode: 'GOLD' } });
    const ui = await prisma.userItem.findFirst({
      where: { userId: uid, itemId: gold.id },
      select: { quantity: true },
    });
    return ui?.quantity ?? 0;
  }

  /** Bildirim ödemeden ÖNCE gelmiş hâli: satır ETKİN, bitiş İLERİDE. */
  async function etkinSatir(uid: string, original: string) {
    const plan = await prisma.subscriptionPlan.findFirstOrThrow({ where: { storeProductId } });
    return prisma.userSubscription.create({
      data: {
        userId: uid,
        subscriptionPlanId: plan.id,
        storeProductId,
        originalTransactionId: original,
        latestTransactionId: `${original}_eski`,
        platform: 'APPLE',
        status: 'ACTIVE',
        expiresAt: new Date(Date.now() + 6 * 3600_000),
      },
    });
  }

  function apple(original: string, opts: { jeton?: string; neden?: string }) {
    jest.spyOn(storeProviderService, 'validate').mockResolvedValue({
      success: true,
      isValid: true,
      transactionId: `${original}_yeni_${++txCounter}`,
      originalTransactionId: original,
      productId: APPLE_PRODUCT_ID,
      appAccountToken: opts.jeton,
      transactionReason: opts.neden,
    } as never);
  }

  it('🔴 VAKUM + KİLİT: jetonsuz talep 409 alır ve satır SAHİBİNDE kalır', async () => {
    const original = `orig_kilit_${Date.now()}`;
    await etkinSatir(sahip.localId, original);
    apple(original, { neden: 'PURCHASE' });

    const res = await purchase({ storeProductId: APPLE_PRODUCT_ID, receipt: nextTx() });

    expect(res.status).toBe(409);
    expect(JSON.stringify(res.body)).toContain('SUBSCRIPTION_OWNED_BY_OTHER_ACCOUNT');
    const row = await prisma.userSubscription.findUniqueOrThrow({
      where: { originalTransactionId: original },
    });
    expect(row.userId).toBe(sahip.localId);
  }, 30000);

  it('🔴 BAŞKASININ jetonuyla talep 409 — ele geçirilmiş işlem devredilmez', async () => {
    const original = `orig_hirsiz_${Date.now()}`;
    await etkinSatir(sahip.localId, original);
    apple(original, { jeton: hesapJetonu(sahip.localId), neden: 'PURCHASE' });

    const res = await purchase({ storeProductId: APPLE_PRODUCT_ID, receipt: nextTx() });

    expect(res.status).toBe(409);
    const row = await prisma.userSubscription.findUniqueOrThrow({
      where: { originalTransactionId: original },
    });
    expect(row.userId).toBe(sahip.localId);
  }, 30000);

  it('🔴 ASIL İDDİA: imzalı jeton ÖDEYENİ gösteriyorsa satır ona geçer ve ödeme ödülsüz kalmaz', async () => {
    const original = `orig_devir_${Date.now()}`;
    await etkinSatir(sahip.localId, original);
    apple(original, { jeton: hesapJetonu(user.localId), neden: 'PURCHASE' });
    const once = await goldBalance(user.localId);

    const res = await purchase({ storeProductId: APPLE_PRODUCT_ID, receipt: nextTx() });

    expect(res.status).toBeLessThan(400);
    const row = await prisma.userSubscription.findUniqueOrThrow({
      where: { originalTransactionId: original },
    });
    expect(row.userId).toBe(user.localId);
    // Tek satır — kopya doğmadı, eski sahipte satır kalmadı.
    expect(
      await prisma.userSubscription.count({ where: { userId: sahip.localId } }),
    ).toBe(0);
    // Bildirim satırı önceden ETKİN yapmıştı; yine de bu ödeme ödüllendi.
    expect(await goldBalance(user.localId)).toBeGreaterThan(once);
  }, 30000);

  it('🔴 YARIŞ: bildirim önce geldiyse AYNI hesabın dönüş ödemesi de ödülünü alır', async () => {
    const original = `orig_yaris_${Date.now()}`;
    const sub = await etkinSatir(user.localId, original);
    apple(original, { neden: 'PURCHASE' });
    const once = await goldBalance(user.localId);

    const res = await purchase({ storeProductId: APPLE_PRODUCT_ID, receipt: nextTx() });

    expect(res.status).toBeLessThan(400);
    expect(await goldBalance(user.localId)).toBeGreaterThan(once);
    expect(
      await prisma.subscriptionGrantLog.count({
        where: { subscriptionId: sub.id, reason: 'MONTHLY_RENEWAL' },
      }),
    ).toBe(1);
  }, 30000);

  it('KONTROL: YENİLEME işlemi bu yoldan ödül ÜRETMEZ (çift teslim yok)', async () => {
    const original = `orig_yenileme_${Date.now()}`;
    const sub = await etkinSatir(user.localId, original);
    apple(original, { neden: 'RENEWAL' });
    const once = await goldBalance(user.localId);

    const res = await purchase({ storeProductId: APPLE_PRODUCT_ID, receipt: nextTx() });

    expect(res.status).toBeLessThan(400);
    expect(await goldBalance(user.localId)).toBe(once);
    expect(
      await prisma.subscriptionGrantLog.count({ where: { subscriptionId: sub.id } }),
    ).toBe(0);
  }, 30000);

  // ═══ 21.302 · CİHAZ BELGESİ ═══════════════════════════════════════════════
  // Apple kimliğinde abonelik ZATEN etkinse yeni ödeme (jeton) doğmaz. Oyuncu
  // "satın al / geri yükle" dediğinde cihaz Apple'ın imzalı belgesini sunar.
  // "Ayarlar'dan iptal et" çözüm DEĞİLDİ (Reader, 2026-09-19).

  it('🔴 CİHAZ BELGESİ: imzalı belge aynı aboneliği gösteriyorsa jeton olmadan da devredilir', async () => {
    const original = `orig_belge_${Date.now()}`;
    await etkinSatir(sahip.localId, original);
    apple(original, { neden: 'RENEWAL' }); // jetonsuz, yeni ödeme değil
    jest.spyOn(jwsDogrulayici, 'verifyAndDecodeTransaction')
      .mockResolvedValue({ originalTransactionId: original } as never);

    const res = await purchase({
      storeProductId: APPLE_PRODUCT_ID, receipt: nextTx(), signedTransaction: 'imzali-belge',
    });

    expect(res.status).toBeLessThan(400);
    const row = await prisma.userSubscription.findUniqueOrThrow({
      where: { originalTransactionId: original },
    });
    expect(row.userId).toBe(user.localId);
  }, 30000);

  it('🔴 BELGE BAŞKA ABONELİĞİN: devir YOK, 409 kalır', async () => {
    const original = `orig_belgebaska_${Date.now()}`;
    await etkinSatir(sahip.localId, original);
    apple(original, { neden: 'RENEWAL' });
    jest.spyOn(jwsDogrulayici, 'verifyAndDecodeTransaction')
      .mockResolvedValue({ originalTransactionId: 'baska_abonelik' } as never);

    const res = await purchase({
      storeProductId: APPLE_PRODUCT_ID, receipt: nextTx(), signedTransaction: 'imzali-belge',
    });

    expect(res.status).toBe(409);
    const row = await prisma.userSubscription.findUniqueOrThrow({
      where: { originalTransactionId: original },
    });
    expect(row.userId).toBe(sahip.localId);
  }, 30000);

  it('🔴 SAHTE İMZA: doğrulanamayan belge devretmez, 409 kalır', async () => {
    const original = `orig_sahte_${Date.now()}`;
    await etkinSatir(sahip.localId, original);
    apple(original, { neden: 'RENEWAL' });
    jest.spyOn(jwsDogrulayici, 'verifyAndDecodeTransaction')
      .mockRejectedValue(new Error('imza gecersiz'));

    const res = await purchase({
      storeProductId: APPLE_PRODUCT_ID, receipt: nextTx(), signedTransaction: 'uydurma',
    });

    expect(res.status).toBe(409);
    const row = await prisma.userSubscription.findUniqueOrThrow({
      where: { originalTransactionId: original },
    });
    expect(row.userId).toBe(sahip.localId);
  }, 30000);
});
