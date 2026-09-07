/**
 * 🔴 GERİ YÜKLEME ÖDENEN PAKETİ TESLİM EDER (6.34 · 2026-09-07).
 *
 * ═══ BİR YORUM, BİR YIL SONRA MEKANİZMAYA DÖNÜŞTÜ ════════════════════════
 * 2026-08-21'de `subscription-restore.service.ts`e şu düşülmüştü: geri
 * yükleme aboneliği ve ROLÜ veriyor ama `grantTierRewards`ı hiç çağırmıyor
 * ⇒ ilk satın alma sunucuya hiç düşmediyse oyuncu **ödediği hoş geldin
 * paketini ASLA ALMAZ**. Erteleme gerekçesi de yazılmıştı:
 *   *"iOS istemcisi `/subscriptions/restore` ADRESİNİ HİÇ ÇAĞIRMIYOR
 *     (ölçüm: 0 isabet) … bugün hiçbir oyuncu bu yoldan geçemez."*
 *
 * ⚠ O GEREKÇE ÇÜRÜDÜ. Ölçüm yalnız **iOS**a bakmıştı; RN (Android) istemcisi
 * bu ucu ÇAĞIRIYOR (`CryptoHighwayRN/src/services/subscription/subscription.service.ts`).
 * "Ulaşılamaz" bir garanti değil bir kablolama kazasıydı — ve RN yayına
 * çıktığı gün ödeyen oyuncu paketini sessizce kaybederdi (ağırlık 1).
 *
 * ⚠ ANAHTAR NEDEN `FIRST_PURCHASE#0`: satın alma yolu da aynı anahtarı
 * kullanır ⇒ çifte teslim YAPISAL OLARAK imkânsız. Ayrı bir `RESTORE` sebebi
 * ikinci bir anahtar üretir ve aynı paketi İKİ KEZ verirdi. Bu test o
 * anahtarın paylaşıldığını da ölçer.
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { seedGames, seedCategories, seedItems, seedMasterItems } from '../../src/seed/start';
import { setSecureContext } from '../../src/core/config/context';

const EK = `gyp${Date.now()}`;
const GOOGLE_PID = `test.g.${EK}`;

// Google sağlayıcısı: doğrulama HER ZAMAN geçerli döner; tutar YOK
// (adaptör gerçekten döndürmüyor — testte de uydurulmaz).
jest.mock('../../src/features/store-provider', () => ({
  __esModule: true,
  default: {
    // ⚠ KİMLİK JETONDAN TÜRETİLİR. İlk yazımda sabit bir kimlik dönüyordu ve
    // ikinci vaka `originalTransactionId` TEKİLLİĞİNE takıldı — kurulum hatası,
    // kod hatası değil. Gerçek hayatta da her satın alma kendi kimliğini taşır;
    // sabit kimlik, testin ölçmek istediği hâli kuramıyordu.
    validate: jest.fn().mockImplementation(async ({ token }: { token: string }) => ({
      success: true,
      isValid: true,
      transactionId: `tx-${token}`,
      originalTransactionId: `otx-${token}`,
    })),
    getSubscriptionDetails: jest.fn().mockResolvedValue(null),
  },
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { restoreSubscription } = require('../../src/features/subscription/subscription-restore.service');

let userId = '';
let planId = '';

const ctxIle = <T>(uid: string, fn: () => Promise<T>): Promise<T> =>
  setSecureContext({ userId: uid, roles: ['USER'], permissions: ['subscription/PURCHASE'] }, fn as never) as Promise<T>;

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await seedGames();
  await seedCategories();
  await seedItems();
  await seedMasterItems();

  const u = await prisma.user.create({
    data: {
      id: EK,
      email: `${EK}@t.local`,
      username: EK,
      identities: {},
      provider: 'password',
      platform: 'android',
      status: 'ACTIVE',
    } as never,
  });
  userId = u.id;

  const sp = await prisma.storeProduct.create({
    data: {
      appleProductId: `test.a.${EK}`,
      googleProductId: GOOGLE_PID,
      productType: 'SUBSCRIPTION',
      priceTier: 'test',
      defaultPrice: 0.99,
    } as never,
  });

  const role = await prisma.role.findFirstOrThrow({ where: { name: 'USER' } });
  const plan = await prisma.subscriptionPlan.create({
    data: {
      storeProductId: sp.id,
      name: `plan.${EK}`,
      duration: 'MONTHLY',
      tierLevel: 1,
      roleToAssignId: role.id,
    } as never,
  });
  planId = plan.id;
});

afterAll(async () => {
  await prisma.$disconnect();
});

const grantSatirlari = () => prisma.subscriptionGrantLog.findMany({ where: { userId } });

describe('6.34 — geri yükleme ÖDENEN paketi teslim eder', () => {
  it('🔴 VAKUM: kurulum gerçek — plan tier 1 ve henüz hiç grant yok', async () => {
    // Kurulum bozuksa (tier 0, plan yok) aşağıdaki "paket geldi" iddiası
    // hiçbir şey kanıtlamazdı ([[feedback_vakum_basari]]).
    const plan = await prisma.subscriptionPlan.findUniqueOrThrow({ where: { id: planId } });
    expect(plan.tierLevel).toBe(1);
    expect(await grantSatirlari()).toHaveLength(0);
  });

  it('🔴 İLK SATIN ALMA SUNUCUYA DÜŞMEDİYSE: geri yükleme paketi TESLİM EDER', async () => {
    const sub = (await ctxIle(userId, () =>
      restoreSubscription({ purchaseToken: 'tok-1', productId: GOOGLE_PID }),
    )) as { userId: string };
    expect(sub.userId).toBe(userId);

    const grants = await grantSatirlari();
    // Paket GELDİ — 08-21 notunun tarif ettiği kayıp artık olmuyor.
    expect(grants.length).toBeGreaterThan(0);
    // Ve anahtar SATIN ALMA yoluyla AYNI: FIRST_PURCHASE / monthIndex 0.
    expect(grants[0].reason).toBe('FIRST_PURCHASE');
    expect(grants[0].monthIndex).toBe(0);
  });

  it('🔴 İKİNCİ GERİ YÜKLEME PAKETİ İKİ KEZ VERMEZ (anahtar paylaşılıyor)', async () => {
    const once = (await grantSatirlari()).length;
    expect(once).toBeGreaterThan(0); // vakum: ilk teslim gerçekten olmuş

    // ⚠ AYNI JETON = AYNI SATIN ALMA. İlk yazımda 'tok-2' kullanmıştım ve
    // test yalnız mock sabit bir kimlik döndürdüğü için geçiyordu. Mock
    // sadıklaştırılınca ortaya çıktı: farklı jeton farklı `originalTransactionId`
    // demektir, yani BAŞKA bir satın alma — ve onun kendi paketi hakkıdır.
    // "İkinci geri yükleme" ancak AYNI satın alma için anlamlıdır
    // ([[feedback_nobet_sadakati]]: nöbet gerçek hâli kurmalı).
    await ctxIle(userId, () =>
      restoreSubscription({ purchaseToken: 'tok-1', productId: GOOGLE_PID }),
    );

    // Aynı (subscriptionId, FIRST_PURCHASE, 0) anahtarı ⇒ no-op.
    expect((await grantSatirlari()).length).toBe(once);
  });

  /**
   * ⚠ BU VAKA BİR MUTASYONLA DOĞDU. MG2 (mevcut-abonelik dalındaki
   * kendini-onaran teslimi sök) ilk turda YEŞİL kaldı: testlerim o dalı
   * ziyaret ediyordu ama paket ZATEN verilmişti, yani "sayı değişmedi"
   * iddiası dal sökülünce de doğruydu. Kural test edilmiyordu; test o yola
   * ULAŞMIYORDU ([[feedback_mutasyon_yesil_kalirsa]], üçüncü sebep).
   *
   * Eksik olan hâl: **abonelik satırı sunucuda VAR ama paket YOK.** Bu
   * gerçek bir hâldir — satır başka bir yoldan (webhook/yenileme) doğmuş
   * ya da ilk teslim yarıda kalmış olabilir. Geri yükleme onu ONARMALIDIR.
   */
  it('🔴 SATIR VAR AMA PAKET YOK — geri yükleme ONARIR (kendini-onaran dal)', async () => {
    const u2 = await prisma.user.create({
      data: {
        id: `${EK}b`,
        email: `${EK}b@t.local`,
        username: `${EK}b`,
        identities: {},
        provider: 'password',
        platform: 'android',
        status: 'ACTIVE',
      } as never,
    });

    // Satırı ELLE kur: abonelik var, grant YOK (yarım kalmış ilk teslim).
    const sp = await prisma.storeProduct.findFirstOrThrow({ where: { googleProductId: GOOGLE_PID } });
    await prisma.userSubscription.create({
      data: {
        userId: u2.id,
        subscriptionPlanId: planId,
        storeProductId: sp.id,
        platform: 'GOOGLE',
        status: 'ACTIVE',
        originalTransactionId: 'otx-tok-3',
        startsAt: new Date(),
      } as never,
    });

    // VAKUM: gerçekten paketsiz başlıyoruz.
    const once = await prisma.subscriptionGrantLog.findMany({ where: { userId: u2.id } });
    expect(once).toHaveLength(0);

    await ctxIle(u2.id, () =>
      restoreSubscription({ purchaseToken: 'tok-3', productId: GOOGLE_PID }),
    );

    const sonra = await prisma.subscriptionGrantLog.findMany({ where: { userId: u2.id } });
    expect(sonra.length).toBeGreaterThan(0);
    expect(sonra[0].reason).toBe('FIRST_PURCHASE');
    expect(sonra[0].monthIndex).toBe(0);
  });

  it('🔴 TUTAR UYDURULMAZ — Google doğrulaması fiyat döndürmüyor, alan NULL kalır', async () => {
    // Katalog fiyatıyla doldurmak tahmini ölçüm gibi sunmak olurdu; okuyucular
    // NULL'u "tutarı bilinmeyen" diye SAYAR ([[feedback_dolu_alan_dogru_deger_degil]]).
    const g = (await grantSatirlari())[0];
    expect(g.priceMilliunits).toBeNull();
  });
});
