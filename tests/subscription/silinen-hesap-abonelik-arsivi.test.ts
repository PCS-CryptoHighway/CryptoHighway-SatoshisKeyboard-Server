/**
 * #382 · KARAR 183 — SİLİNEN HESABIN ABONELİĞİ: iz kalır, hak yanmaz, ilk paket yenilenmez
 *
 * ═══ KUSUR (sk-orkestra #382; kaynak #179 işçi raporu) ═══════════════════
 * Abonelik yolu `Purchase` satırı YAZMAZ (tek yazıcı `purchase.service.ts`),
 * hesap silme arşivi (`user.service.ts` `deleteUser`) ise YALNIZ `Purchase`
 * okur. `UserSubscription` ve `SubscriptionGrantLog` `User`a
 * `onDelete: Cascade` bağlıdır ⇒ silmeyle birlikte aboneliğin mağaza kimliği
 * (`originalTransactionId`, şemada `@unique`) VE "ilk paket verildi" çapası
 * (`subscriptionId · FIRST_PURCHASE · 0`) iz bırakmadan gider.
 * Aynı mağaza hesabıyla açılan yeni hesap AYNI işlemi gönderince doğrulama
 * yolu onu hiç görülmemiş bir abonelik sanar:
 *     satın al → hesabı sil → yeni hesap → aynı işlem → İLK PAKET YENİDEN.
 * Gold'un nakit fiyatı var; yeniden verilebilen paket bedava merdivendir.
 *
 * ═══ KARAR 183 (DERSLER.md) — ÇİVİLENEN SÖZLEŞME ═════════════════════════
 *  (a) İlk satın alma paketi MAĞAZA KİMLİĞİ başına bir kez verilir (Apple
 *      `originalTransactionId` · Google `purchaseToken`); hesap silip yeniden
 *      açmak onu yenilemez.
 *  (b) Ödenmiş abonelik hakkı silmeyle YANMAZ: aynı mağaza hesabıyla açılan
 *      yeni hesaba bağlanır.
 *  (c) Silme arşivi aboneliğin mağaza kimliğini de taşır.
 *
 * ═══ ÖLÇÜM YOLU ══════════════════════════════════════════════════════════
 * Servis düzeyi, gerçek mock sağlayıcı (`tx:` önekli makbuz DETERMİNİSTİK
 * `transactionId` + `originalTransactionId` üretir, `appAccountToken`
 * döndürmez). İki uç da ölçülür: `/subscriptions/purchase` (Apple) ve
 * `/subscriptions/restore` (Google). Silme gerçek oyuncunun yolundan:
 * kullanıcı KENDİ bağlamıyla (emsal `tests/user/purchase-archive.test.ts`).
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { setSecureContext } from '../../src/core/config/context';
import { deleteUser } from '../../src/features/user/user.service';
import { purchaseSubscription } from '../../src/features/subscription/subscription-purchase.service';
import { restoreSubscription } from '../../src/features/subscription/subscription-restore.service';
import { TIER_GRANTS } from '../../src/features/subscription/grant/tier-grant.config';

const EK = `a382${Date.now()}`;
const APPLE_PID = `test.a.${EK}`;
const GOOGLE_PID = `test.g.${EK}`;
const TIER = 1;
const ILK_PAKET_GOLD = TIER_GRANTS[TIER].firstGrant.gold;

// Mock sağlayıcının `tx:` yolunda ürettiği kimlikler: `mock_<makbuz>` / `orig_mock_<makbuz>`.
const MAKBUZ_APPLE = `tx:${EK}-apple`;
const OTX_APPLE = `orig_mock_${MAKBUZ_APPLE}`;
const JETON_GOOGLE = `tx:${EK}-google`;
const OTX_GOOGLE = `orig_mock_${JETON_GOOGLE}`;

type Yanit = { id: string; userId: string; status: string; grant?: unknown };

const ctxIle = <T>(userId: string, fn: () => Promise<T>): Promise<T> =>
  setSecureContext({ userId, roles: ['USER'], permissions: [] }, fn) as Promise<T>;

const kendiHesabiylaSil = (userId: string) => ctxIle(userId, () => deleteUser(userId));

const appleAl = (userId: string, receipt: string) =>
  ctxIle(userId, () =>
    purchaseSubscription({ storeProductId: APPLE_PID, receipt, provider: 'APPLE' }),
  ) as Promise<Yanit>;

const googleGeriYukle = (userId: string, purchaseToken: string) =>
  ctxIle(userId, () => restoreSubscription({ purchaseToken, productId: GOOGLE_PID })) as Promise<Yanit>;

async function kullanici(ad: string): Promise<string> {
  const id = `${EK}-${ad}`;
  await prisma.user.create({
    data: {
      id,
      email: `${id}@t.local`,
      username: id,
      identities: {},
      provider: 'password',
      platform: 'IOS',
      status: 'ACTIVE',
    },
  });
  return id;
}

const altin = async (userId: string): Promise<number> =>
  (
    await prisma.userItem.findFirst({
      where: { userId, level: 0, item: { itemCode: 'GOLD' } },
      select: { quantity: true },
    })
  )?.quantity ?? 0;

const ilkPaketSayisi = (userId: string) =>
  prisma.subscriptionGrantLog.count({ where: { userId, reason: 'FIRST_PURCHASE' } });

const abonelikSatiri = (otx: string) =>
  prisma.userSubscription.findUnique({ where: { originalTransactionId: otx } });

/**
 * Silme arşivinde bu mağaza kimliğinin izi kaç satır?
 *
 * Ham SQL — bilerek: onarımdan ÖNCE abonelik arşivi tablosu yoktur ve üretilmiş
 * istemcide modeli de yoktur; tablo yoksa iz de yoktur (0). `PurchaseArchive`
 * de sayılır: iz hangi arşive düşerse düşsün ölçülen şey "kimlik kaldı mı".
 */
async function arsivdekiIz(otx: string): Promise<number> {
  const satinAlmaArsivi = await prisma.purchaseArchive.count({
    where: { OR: [{ originalTransactionId: otx }, { transactionId: otx }] },
  });
  const [tablo] = await prisma.$queryRaw<{ var: boolean }[]>`
    SELECT to_regclass('public."SubscriptionArchive"') IS NOT NULL AS var`;
  if (!tablo.var) return satinAlmaArsivi;
  const [abonelikArsivi] = await prisma.$queryRawUnsafe<{ n: number }[]>(
    'SELECT count(*)::int AS n FROM "SubscriptionArchive" WHERE "originalTransactionId" = $1',
    otx,
  );
  return satinAlmaArsivi + abonelikArsivi.n;
}

beforeAll(async () => {
  await resetDatabase();

  // Grant'ın dokunduğu her itemCode gerçek bir Item satırı ister; kodlar
  // config'ten TÜRETİLİR (emsal `grant-summary.test.ts`).
  const kodlar = new Set<string>(['GOLD', 'REFINEMENT_BOOST_SCROLL', 'REFINEMENT_COPY_SCROLL']);
  for (const paket of [TIER_GRANTS[TIER].firstGrant, TIER_GRANTS[TIER].monthly]) {
    for (const satir of [...paket.equipment, ...paket.masters]) kodlar.add(satir.itemCode);
  }
  await prisma.item.createMany({
    data: [...kodlar].map(itemCode => ({
      name: itemCode,
      itemCode,
      imageUrl: '',
      description: '',
      status: 'ACTIVE',
    })),
    skipDuplicates: true,
  });

  const rol = await prisma.role.create({ data: { name: `rol-${EK}`, status: 'ACTIVE' } });
  const urun = await prisma.storeProduct.create({
    data: {
      appleProductId: APPLE_PID,
      googleProductId: GOOGLE_PID,
      productType: 'SUBSCRIPTION',
      priceTier: 'test',
      defaultPrice: 0.99,
    },
  });
  await prisma.subscriptionPlan.create({
    data: {
      storeProductId: urun.id,
      name: `plan-${EK}`,
      duration: 'MONTHLY',
      tierLevel: TIER,
      roleToAssignId: rol.id,
    },
  });
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('#382 · Apple yolu (`/subscriptions/purchase` servisi)', () => {
  let a = '';
  let b = '';
  let bYaniti: Yanit;
  let bOnceAltin = 0;

  it('VAKUM: A satın alır — abonelik satırı, FIRST_PURCHASE#0 çapası ve Gold GERÇEKTEN doğar', async () => {
    // Bu olmadan aşağıdaki "B'ye paket yok" iddiası boşluğa bakar.
    expect(ILK_PAKET_GOLD).toBeGreaterThan(0);
    a = await kullanici('apple-a');

    const res = await appleAl(a, MAKBUZ_APPLE);

    expect(res.grant).not.toBeNull();
    const satir = await abonelikSatiri(OTX_APPLE);
    expect({ sahip: satir?.userId, durum: satir?.status }).toEqual({ sahip: a, durum: 'ACTIVE' });
    expect(await ilkPaketSayisi(a)).toBe(1);
    expect(await altin(a)).toBe(ILK_PAKET_GOLD);
    expect(await arsivdekiIz(OTX_APPLE)).toBe(0);
  }, 60000);

  it('ZEMİN: A hesabını KENDİ siler — abonelik satırı ve grant çapası cascade ile gider', async () => {
    await kendiHesabiylaSil(a);

    expect(await prisma.user.count({ where: { id: a } })).toBe(0);
    // `originalTransactionId @unique` artık HİÇBİR ŞEYİ tutmuyor — açığın kendisi.
    expect(await abonelikSatiri(OTX_APPLE)).toBeNull();
    expect(await prisma.subscriptionGrantLog.count({ where: { userId: a } })).toBe(0);
  }, 60000);

  it('🔴 (c) silme arşivi aboneliğin mağaza kimliğini taşır', async () => {
    expect(await arsivdekiIz(OTX_APPLE)).toBeGreaterThanOrEqual(1);
  }, 30000);

  it('(b) B aynı işlemi gönderir: abonelik B\'ye bağlanır — ödenmiş hak silmeyle yanmaz', async () => {
    b = await kullanici('apple-b');
    bOnceAltin = await altin(b);

    bYaniti = await appleAl(b, MAKBUZ_APPLE);

    const satir = await abonelikSatiri(OTX_APPLE);
    expect({ sahip: satir?.userId, durum: satir?.status }).toEqual({ sahip: b, durum: 'ACTIVE' });
    expect(bYaniti.userId).toBe(b);
  }, 60000);

  it('🔴 (a) B\'ye FIRST_PURCHASE paketi İKİNCİ kez verilmez', async () => {
    expect({
      yanittakiPaket: bYaniti.grant ?? null,
      ilkPaketSatiri: await ilkPaketSayisi(b),
      altinFarki: (await altin(b)) - bOnceAltin,
    }).toEqual({ yanittakiPaket: null, ilkPaketSatiri: 0, altinFarki: 0 });
  }, 30000);
});

describe('#382 · Google yolu (`/subscriptions/restore` servisi)', () => {
  let a = '';
  let b = '';
  let bOnceAltin = 0;

  it('VAKUM: A geri yükler — abonelik satırı, FIRST_PURCHASE#0 çapası ve Gold GERÇEKTEN doğar', async () => {
    a = await kullanici('google-a');

    await googleGeriYukle(a, JETON_GOOGLE);

    const satir = await abonelikSatiri(OTX_GOOGLE);
    expect({ sahip: satir?.userId, durum: satir?.status, platform: satir?.platform }).toEqual({
      sahip: a,
      durum: 'ACTIVE',
      platform: 'GOOGLE',
    });
    expect(await ilkPaketSayisi(a)).toBe(1);
    expect(await altin(a)).toBe(ILK_PAKET_GOLD);
    expect(await arsivdekiIz(OTX_GOOGLE)).toBe(0);
  }, 60000);

  it('ZEMİN: A hesabını KENDİ siler — abonelik satırı ve grant çapası cascade ile gider', async () => {
    await kendiHesabiylaSil(a);

    expect(await prisma.user.count({ where: { id: a } })).toBe(0);
    expect(await abonelikSatiri(OTX_GOOGLE)).toBeNull();
    expect(await prisma.subscriptionGrantLog.count({ where: { userId: a } })).toBe(0);
  }, 60000);

  it('🔴 (c) silme arşivi aboneliğin mağaza kimliğini taşır', async () => {
    expect(await arsivdekiIz(OTX_GOOGLE)).toBeGreaterThanOrEqual(1);
  }, 30000);

  it('(b) B aynı jetonu geri yükler: abonelik B\'ye bağlanır — ödenmiş hak silmeyle yanmaz', async () => {
    b = await kullanici('google-b');
    bOnceAltin = await altin(b);

    const res = await googleGeriYukle(b, JETON_GOOGLE);

    const satir = await abonelikSatiri(OTX_GOOGLE);
    expect({ sahip: satir?.userId, durum: satir?.status }).toEqual({ sahip: b, durum: 'ACTIVE' });
    expect(res.userId).toBe(b);
  }, 60000);

  it('🔴 (a) B\'ye FIRST_PURCHASE paketi İKİNCİ kez verilmez', async () => {
    expect({
      ilkPaketSatiri: await ilkPaketSayisi(b),
      altinFarki: (await altin(b)) - bOnceAltin,
    }).toEqual({ ilkPaketSatiri: 0, altinFarki: 0 });
  }, 30000);
});
