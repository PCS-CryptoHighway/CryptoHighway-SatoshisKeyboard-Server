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
 * ═══ ONARIMLA GELEN ÇİVİLER (`features/subscription/abonelik-arsivi.ts`) ═══
 *  · Arşiv satırı KİŞİSİZ (hesap kimliği ne alan ne değer olarak geçer).
 *  · Bağlanma SESSİZ DEĞİL: arşiv satırı damgalanır (`reboundAt`) ve oyuncuya
 *    tek bildirim gider; aynı isteğin tekrarı ikinci bildirimi üretmez.
 *  · Satır HAFIZASIYLA geri kurulur ⇒ doğrulama yolunun mevcut dalları işler:
 *    aynı işlem = paket yok · silinen hesabın görmediği yeni ödeme = o ödemenin
 *    paketi (ilk paket DEĞİL) · bitmiş aboneliğin eski işlemi = bitmiş satır.
 *  · Sayaç çapası taşınır ⇒ teslim edilmiş ayın paketi cron'dan İKİNCİ kez çıkmaz.
 *  · Kimlik iki kez silinse de ilk paket çapası arşivde yaşar.
 *  · Hediye satırı arşivlenmez; başka sağlayıcının arşivi eşleşmez; arşiv "ilk
 *    paket hiç verilmedi" diyorsa geri yükleme onu teslim eder (6.34 korunur).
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
import {
  addMonthsUTC,
  computeMonthIndex,
  grantAnchorOf,
} from '../../src/features/subscription/grant/month-index';
import { processMonthlySubscriptionGrants } from '../../src/jobs/subscription-monthly-grant.job';
import storeProviderService from '../../src/features/store-provider';
import * as bildirim from '../../src/features/notification/notification.service';

const EK = `a382${Date.now()}`;
const APPLE_PID = `test.a.${EK}`;
const GOOGLE_PID = `test.g.${EK}`;
const TIER = 1;
const ILK_PAKET_GOLD = TIER_GRANTS[TIER].firstGrant.gold;
const AYLIK_PAKET = TIER_GRANTS[TIER].monthly;
const BAGLANDI_SABLONU = 'subscription_rebound';
const GUN_MS = 86_400_000;

// Mock sağlayıcının `tx:` yolunda ürettiği kimlikler: `mock_<makbuz>` / `orig_mock_<makbuz>`.
const MAKBUZ_APPLE = `tx:${EK}-apple`;
const OTX_APPLE = `orig_mock_${MAKBUZ_APPLE}`;
const JETON_GOOGLE = `tx:${EK}-google`;
const OTX_GOOGLE = `orig_mock_${JETON_GOOGLE}`;

const makbuz = (ad: string) => `tx:${EK}-${ad}`;
const islemOf = (m: string) => `mock_${m}`;
const otxOf = (m: string) => `orig_mock_${m}`;

type Yanit = { id: string; userId: string; status: string; grant?: unknown };

let planId = '';
let rolId = '';
let bildirimSpy: jest.SpyInstance;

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

const paketSatirlari = (userId: string) =>
  prisma.subscriptionGrantLog.findMany({
    where: { userId },
    select: { reason: true, monthIndex: true },
    orderBy: [{ grantedAt: 'asc' }, { monthIndex: 'asc' }],
  });

const arsivSatirlari = (otx: string) =>
  prisma.subscriptionArchive.findMany({
    where: { originalTransactionId: otx },
    orderBy: { archivedAt: 'asc' },
  });

/** Bu testte gönderilen "abonelik bağlandı" bildirimleri (casus her testte yenilenir). */
const baglandiBildirimleri = () =>
  bildirimSpy.mock.calls.map(c => c[0]).filter(y => y?.templateKey === BAGLANDI_SABLONU);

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
  rolId = rol.id;
  const urun = await prisma.storeProduct.create({
    data: {
      appleProductId: APPLE_PID,
      googleProductId: GOOGLE_PID,
      productType: 'SUBSCRIPTION',
      priceTier: 'test',
      defaultPrice: 0.99,
    },
  });
  const plan = await prisma.subscriptionPlan.create({
    data: {
      storeProductId: urun.id,
      name: `plan-${EK}`,
      duration: 'MONTHLY',
      tierLevel: TIER,
      roleToAssignId: rol.id,
    },
  });
  planId = plan.id;
}, 120000);

// Bildirim servisi gözetlenir, gerçek gönderim yapılmaz: bağlanma bildirimi
// yanıttan SONRA süren bir yazımdır; `$disconnect`e yetişmeyen yazım süiti
// düşürür (emsal `tests/purchase/bekleyen-teslim.test.ts`).
beforeEach(() => {
  bildirimSpy = jest.spyOn(bildirim, 'sendNotification').mockResolvedValue(undefined);
});
afterEach(() => jest.restoreAllMocks());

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
    // Sessiz bağlanmaz: tek bildirim, bu hesaba.
    expect(baglandiBildirimleri()).toEqual([
      { userId: b, topic: 'SYSTEM', templateKey: BAGLANDI_SABLONU },
    ]);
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
    // Sessiz bağlanmaz: tek bildirim, bu hesaba.
    expect(baglandiBildirimleri()).toEqual([
      { userId: b, topic: 'SYSTEM', templateKey: BAGLANDI_SABLONU },
    ]);
  }, 60000);

  it('🔴 (a) B\'ye FIRST_PURCHASE paketi İKİNCİ kez verilmez', async () => {
    expect({
      ilkPaketSatiri: await ilkPaketSayisi(b),
      altinFarki: (await altin(b)) - bOnceAltin,
    }).toEqual({ ilkPaketSatiri: 0, altinFarki: 0 });
  }, 30000);

  it('🔴 İKİNCİ SİLME: B de siler, C aynı jetonu geri yükler — ilk paket çapası ESKİ arşiv satırındadır, yine verilmez', async () => {
    // B'nin satırı arşivden geri kurulmuştu: kendi grant defteri BOŞTU. Kapı
    // yalnız en son arşiv satırına baksaydı "ilk paket hiç verilmedi" sanardı.
    await kendiHesabiylaSil(b);
    const c = await kullanici('google-c');

    await googleGeriYukle(c, JETON_GOOGLE);

    const arsiv = await arsivSatirlari(OTX_GOOGLE);
    expect(arsiv.map(x => x.firstPurchaseGrantedAt !== null)).toEqual([true, false]);
    expect({ ilkPaketSatiri: await ilkPaketSayisi(c), altin: await altin(c) }).toEqual({
      ilkPaketSatiri: 0,
      altin: 0,
    });
    expect((await abonelikSatiri(OTX_GOOGLE))?.userId).toBe(c);
  }, 60000);
});

describe('#382 · bağlanma sessiz değil; satır HAFIZASIYLA geri kurulur', () => {
  const M = makbuz('kayit');
  const OTX = otxOf(M);
  let c = '';
  let d = '';
  let cSatiri: { startsAt: Date; expiresAt: Date | null; latestTransactionId: string | null };

  it('ZEMİN: C satın alır ve hesabını siler — arşiv satırı KİŞİSİZDİR, bağlanma damgası boştur', async () => {
    c = await kullanici('kayit-c');
    await appleAl(c, M);
    const satir = await abonelikSatiri(OTX);
    cSatiri = {
      startsAt: satir!.startsAt,
      expiresAt: satir!.expiresAt,
      latestTransactionId: satir!.latestTransactionId,
    };
    expect(cSatiri.latestTransactionId).toBe(islemOf(M)); // vakum: mock kimliği beklenen

    await kendiHesabiylaSil(c);

    const arsiv = await arsivSatirlari(OTX);
    expect(arsiv).toHaveLength(1);
    expect(arsiv[0]).toMatchObject({
      platform: 'APPLE',
      originalTransactionId: OTX,
      latestTransactionId: islemOf(M),
      subscriptionPlanId: planId,
      tierLevel: TIER,
      status: 'ACTIVE',
      startsAt: cSatiri.startsAt,
      expiresAt: cSatiri.expiresAt,
      grantAnchorAt: null,
      isAutoRenewing: true,
      isTest: true,
      lastMonthlyIndex: null,
      reason: 'account_deleted',
      reboundAt: null,
    });
    expect(arsiv[0].firstPurchaseGrantedAt).toBeInstanceOf(Date);
    // KİŞİSİZ: hesap kimliği ne alan olarak ne değer olarak geçer.
    expect(Object.keys(arsiv[0])).not.toContain('userId');
    expect(JSON.stringify(arsiv[0])).not.toContain(c);
    expect(baglandiBildirimleri()).toHaveLength(0);
  }, 60000);

  it('🔴 D aynı işlemi gönderir: arşiv satırı DAMGALANIR, D\'ye BİR bildirim gider, abonelik rolü verilir', async () => {
    d = await kullanici('kayit-d');
    const once = Date.now();

    const res = await appleAl(d, M);

    expect(res.grant ?? null).toBeNull();
    const [arsiv] = await arsivSatirlari(OTX);
    expect(arsiv.reboundAt).toBeInstanceOf(Date);
    expect(arsiv.reboundAt!.getTime()).toBeGreaterThanOrEqual(once - 1000);
    expect(JSON.stringify(arsiv)).not.toContain(d); // damga kimlik taşımaz
    expect(baglandiBildirimleri()).toEqual([
      { userId: d, topic: 'SYSTEM', templateKey: BAGLANDI_SABLONU },
    ]);
    expect(await prisma.userRole.count({ where: { userId: d, roleId: rolId } })).toBe(1);
  }, 60000);

  it('🔴 geri kurulan satır silinen satırın hafızasını taşır: başlangıç · bitiş · son işlem · plan', async () => {
    const satir = await abonelikSatiri(OTX);
    expect({
      sahip: satir!.userId,
      durum: satir!.status,
      startsAt: satir!.startsAt,
      expiresAt: satir!.expiresAt,
      latestTransactionId: satir!.latestTransactionId,
      plan: satir!.subscriptionPlanId,
      isTest: satir!.isTest,
    }).toEqual({
      sahip: d,
      durum: 'ACTIVE',
      startsAt: cSatiri.startsAt,
      expiresAt: cSatiri.expiresAt,
      latestTransactionId: cSatiri.latestTransactionId,
      plan: planId,
      isTest: true,
    });
  }, 30000);

  it('TEKRAR: D aynı işlemi yeniden gönderir — ikinci bildirim yok, damga değişmez, paket yok', async () => {
    const [once] = await arsivSatirlari(OTX);

    const res = await appleAl(d, M);

    expect(res.grant ?? null).toBeNull();
    expect(baglandiBildirimleri()).toHaveLength(0);
    const [sonra] = await arsivSatirlari(OTX);
    expect(sonra.reboundAt).toEqual(once.reboundAt);
    expect(await paketSatirlari(d)).toEqual([]);
  }, 60000);

  it('🔴 İKİNCİ SİLME (Apple): D de siler, E aynı işlemi gönderir — iki arşiv satırı, E\'ye yine paket yok', async () => {
    await kendiHesabiylaSil(d);
    const e = await kullanici('kayit-e');

    const res = await appleAl(e, M);

    expect(res.grant ?? null).toBeNull();
    expect(await paketSatirlari(e)).toEqual([]);
    const arsiv = await arsivSatirlari(OTX);
    expect(arsiv.map(x => x.firstPurchaseGrantedAt !== null)).toEqual([true, false]);
    expect(arsiv.every(x => x.reboundAt !== null)).toBe(true);
    // Hafıza EN SON silinen satırdan gelir — ve o da ilkinden gelmişti.
    expect((await abonelikSatiri(OTX))!.startsAt).toEqual(cSatiri.startsAt);
  }, 60000);
});

describe('#382 · silinen hesabın görmediği YENİ ödeme paketsiz kalmaz (ödenen teslim edilir)', () => {
  const M = makbuz('donus');
  const OTX = otxOf(M);

  it('🔴 abonelik bitmiş, hesap silinmiş; yeni hesap AYNI abonelik için yeniden ödüyor → o ödemenin paketi verilir, ilk paket verilmez', async () => {
    const f = await kullanici('donus-f');
    await appleAl(f, M);
    // Abonelik bitti: Apple'ın EXPIRED bildirimi satırı bu hâlde bırakır.
    await prisma.userSubscription.update({
      where: { originalTransactionId: OTX },
      data: { status: 'EXPIRED', expiresAt: new Date(Date.now() - GUN_MS) },
    });
    await kendiHesabiylaSil(f);

    // Aynı mağaza hesabı yeni oyun hesabında YENİDEN abone oluyor: Apple aynı
    // `originalTransactionId`yi sürdürür, işlem kimliği yenidir, sebep PURCHASE.
    const g = await kullanici('donus-g');
    const yeniIslem = `yeni-odeme-${EK}`;
    jest.spyOn(storeProviderService, 'validate').mockResolvedValueOnce({
      success: true,
      isValid: true,
      transactionId: yeniIslem,
      originalTransactionId: OTX,
      productId: APPLE_PID,
      transactionReason: 'PURCHASE',
      isTest: true,
    });

    const res = await appleAl(g, makbuz('donus-yeni'));

    // Aylık paket — ilk satın alma paketi DEĞİL (içerikleri farklı).
    const beklenenKalemler = [
      ...(AYLIK_PAKET.boostScrolls > 0
        ? [{ itemCode: 'REFINEMENT_BOOST_SCROLL', quantity: AYLIK_PAKET.boostScrolls, level: 0 }]
        : []),
      ...(AYLIK_PAKET.copyScrolls > 0
        ? [{ itemCode: 'REFINEMENT_COPY_SCROLL', quantity: AYLIK_PAKET.copyScrolls, level: 0 }]
        : []),
      ...[...AYLIK_PAKET.equipment, ...AYLIK_PAKET.masters].map(k => ({
        itemCode: k.itemCode,
        quantity: k.quantity,
        level: k.level,
      })),
    ];
    expect(res.grant).toEqual({ p1x: '0', gold: AYLIK_PAKET.gold, items: beklenenKalemler });
    expect(await paketSatirlari(g)).toEqual([{ reason: 'MONTHLY_RENEWAL', monthIndex: 1 }]);
    expect(await altin(g)).toBe(AYLIK_PAKET.gold);

    const satir = await abonelikSatiri(OTX);
    expect({
      sahip: satir!.userId,
      durum: satir!.status,
      latestTransactionId: satir!.latestTransactionId,
    }).toEqual({ sahip: g, durum: 'ACTIVE', latestTransactionId: yeniIslem });
    expect(satir!.expiresAt!.getTime()).toBeGreaterThan(Date.now());
    expect(await prisma.userRole.count({ where: { userId: g, roleId: rolId } })).toBe(1);
    expect(baglandiBildirimleri()).toHaveLength(1);
  }, 60000);
});

describe('#382 · teslim edilmiş ayın paketi yeni hesapta YENİLENMEZ (sayaç çapası taşınır)', () => {
  const M = makbuz('capa');
  const OTX = otxOf(M);
  let hBaslangic: Date;

  it('ZEMİN: H\'nin aboneliği bir ayı devirmiş, cron o ayın paketini H\'ye vermiş; H hesabını siler', async () => {
    const h = await kullanici('capa-h');
    await appleAl(h, M);
    const simdi = new Date();
    // Abonelik bir aydan iki gün eski başlamış olsun: sayaç bugün sıra 1 üretir.
    hBaslangic = new Date(addMonthsUTC(simdi, -1).getTime() - 2 * GUN_MS);
    await prisma.userSubscription.update({
      where: { originalTransactionId: OTX },
      data: { startsAt: hBaslangic, expiresAt: new Date(simdi.getTime() + 20 * GUN_MS) },
    });
    expect(computeMonthIndex(hBaslangic, simdi)).toBe(1); // vakum: kurulum gerçekten sıra 1

    await processMonthlySubscriptionGrants();

    expect(await paketSatirlari(h)).toEqual([
      { reason: 'FIRST_PURCHASE', monthIndex: 0 },
      { reason: 'MONTHLY_RENEWAL', monthIndex: 1 },
    ]);

    await kendiHesabiylaSil(h);

    const [arsiv] = await arsivSatirlari(OTX);
    expect({
      sonAy: arsiv.lastMonthlyIndex,
      capa: arsiv.grantAnchorAt,
      baslangic: arsiv.startsAt,
    }).toEqual({ sonAy: 1, capa: null, baslangic: hBaslangic });
  }, 60000);

  it('🔴 I aynı işlemi gönderir ve cron yeniden koşar — H\'ye verilmiş ayın paketi I\'ye İKİNCİ kez verilmez', async () => {
    const i = await kullanici('capa-i');

    await appleAl(i, M);

    const satir = await abonelikSatiri(OTX);
    // Çapa teslim edilmiş son ayın başına taşındı: o ay artık sıra 0.
    expect(satir!.grantAnchorAt).toEqual(addMonthsUTC(hBaslangic, 1));
    expect(computeMonthIndex(grantAnchorOf(satir!), new Date())).toBe(0);

    await processMonthlySubscriptionGrants();

    expect(await paketSatirlari(i)).toEqual([]);
    expect(await altin(i)).toBe(0);
  }, 60000);

  it('bir sonraki faturalama gününde sayaç sıra 1 üretir — yeni ödemenin paketi kaybolmaz', async () => {
    const satir = await abonelikSatiri(OTX);
    const sonrakiDonem = addMonthsUTC(grantAnchorOf(satir!), 1);
    expect(computeMonthIndex(grantAnchorOf(satir!), sonrakiDonem)).toBe(1);
  }, 30000);
});

describe('#382 · sınırlar', () => {
  it('hediye satırı (mağaza kimliği yok) arşivlenmez', async () => {
    const j = await kullanici('hediye-j');
    await prisma.userSubscription.create({
      data: { userId: j, subscriptionPlanId: planId, platform: 'APPLE', status: 'ACTIVE' },
    });
    const once = await prisma.subscriptionArchive.count();

    await kendiHesabiylaSil(j);

    expect(await prisma.user.count({ where: { id: j } })).toBe(0);
    expect(await prisma.subscriptionArchive.count()).toBe(once);
  }, 60000);

  it('BAŞKA SAĞLAYICI: aynı kimlik GOOGLE arşivindeyse APPLE aboneliği yepyeni sayılır ve ilk paketini alır', async () => {
    const M = makbuz('baska');
    await prisma.subscriptionArchive.create({
      data: {
        originalTransactionId: otxOf(M),
        latestTransactionId: islemOf(M),
        platform: 'GOOGLE',
        status: 'ACTIVE',
        startsAt: new Date(),
        isAutoRenewing: true,
        firstPurchaseGrantedAt: new Date(),
        reason: 'account_deleted',
      },
    });
    const k = await kullanici('baska-k');

    const res = await appleAl(k, M);

    expect(res.grant).not.toBeNull();
    expect(await paketSatirlari(k)).toEqual([{ reason: 'FIRST_PURCHASE', monthIndex: 0 }]);
    expect(baglandiBildirimleri()).toHaveLength(0);
    expect((await arsivSatirlari(otxOf(M)))[0].reboundAt).toBeNull();
  }, 60000);

  it('Google: arşiv "ilk paket hiç verilmedi" diyorsa geri yükleme paketi TESLİM eder — yalnız bir kez (6.34 korunur)', async () => {
    const jeton = makbuz('teslimsiz');
    const l = await kullanici('teslimsiz-l');
    // Satır var ama paket yok: ilk teslim yarıda kalmış (6.34'ün onardığı hâl).
    await prisma.userSubscription.create({
      data: {
        userId: l,
        subscriptionPlanId: planId,
        platform: 'GOOGLE',
        status: 'ACTIVE',
        originalTransactionId: otxOf(jeton),
        latestTransactionId: islemOf(jeton),
      },
    });
    await kendiHesabiylaSil(l);
    expect((await arsivSatirlari(otxOf(jeton))).map(x => x.firstPurchaseGrantedAt)).toEqual([null]);

    const m = await kullanici('teslimsiz-m');
    await googleGeriYukle(m, jeton);
    await googleGeriYukle(m, jeton);

    expect(await paketSatirlari(m)).toEqual([{ reason: 'FIRST_PURCHASE', monthIndex: 0 }]);
    expect(await altin(m)).toBe(ILK_PAKET_GOLD);
  }, 60000);

  it('🔴 BİTMİŞ aboneliğin eski işlemi yeniden sunulursa satır bitmiş hâliyle döner — rol yok, paket yok, bildirim yok', async () => {
    const M = makbuz('bitmis');
    const n = await kullanici('bitmis-n');
    await appleAl(n, M);
    await prisma.userSubscription.update({
      where: { originalTransactionId: otxOf(M) },
      data: { status: 'EXPIRED', expiresAt: new Date(Date.now() - GUN_MS) },
    });
    await kendiHesabiylaSil(n);
    const o = await kullanici('bitmis-o');

    const res = await appleAl(o, M);

    expect({ durum: res.status, paket: res.grant ?? null }).toEqual({ durum: 'EXPIRED', paket: null });
    expect(await prisma.userRole.count({ where: { userId: o } })).toBe(0);
    expect(await paketSatirlari(o)).toEqual([]);
    expect(await altin(o)).toBe(0);
    // "Aboneliğin bu hesapta geçerli" cümlesi burada yalan olurdu: bildirim yok.
    expect(baglandiBildirimleri()).toHaveLength(0);
    // Kayıt yine de kalır: bağlanma arşive damgalanır.
    expect((await arsivSatirlari(otxOf(M)))[0].reboundAt).toBeInstanceOf(Date);
  }, 60000);
});
