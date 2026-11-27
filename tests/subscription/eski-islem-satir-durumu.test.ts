/**
 * #535 · ESKİ İŞLEM SATIR DURUMUNU GERİ ÇEKMEZ (sk-orkestra #535, #533 yan bulgusu E1).
 *
 * #533 eski / tekrar sunulan mağaza işleminin PAKETİNİ kapattı; satırın DURUMU
 * (plan · rol · son işlem · bitiş · durum) yine o eski işleme göre yazılıyordu.
 * Ölçüldü (dala girmeyen 5a719d56): alt plana düşmüş abone eski ÜST plan
 * işlemini sundu → satır üst plana ve üst role döndü → sonraki ALT yenilemenin
 * bildirimi kademeyi satırdan okuyup üst kademenin aylık paketini verdi
 * (tierLevel 2 · +4000 Gold; olması gereken kademe 1 · 1500).
 *
 * Kural: defterin TANIDIĞI ve satırın bugünkü hâlinden ESKİ olan işlem
 * satırı geri yazmaz. Eski olduğu imzalı bitişten okunur: işlemin bitişi
 * satırın bitişinden önceyse işlem geçmiştir. Bildirimin önce teslim ettiği
 * yenileme istemciden sonradan sunulunca (aynı bitiş) satır yine ona göre
 * güncellenir — düşürme planı bu yoldan satıra iner (nöbet testi aşağıda).
 */
import { NotificationTypeV2 } from '@apple/app-store-server-library';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { setSecureContext } from '../../src/core/config/context';
import { purchaseSubscription } from '../../src/features/subscription/subscription-purchase.service';
import { processAppleWebhook } from '../../src/features/subscription/subscription.service';
import { TIER_GRANTS } from '../../src/features/subscription/grant/tier-grant.config';
import { addMonthsUTC, computeMonthIndex } from '../../src/features/subscription/grant/month-index';
import storeProviderService from '../../src/features/store-provider';
import * as jwsDogrulayici from '../../src/features/store-provider/apple.jws-verifier';
import * as bildirim from '../../src/features/notification/notification.service';

const EK = `ei535${Date.now()}`;
const GUN_MS = 86_400_000;
const ALT = { apple: `test.alt.${EK}`, google: `test.alt.${EK}.g`, tier: 1 } as const;
const UST = { apple: `test.ust.${EK}`, google: `test.ust.${EK}.g`, tier: 2 } as const;
type Urun = typeof ALT | typeof UST;
type Yanit = { id: string; status: string; grant?: unknown };

const rol: Record<number, string> = {};

const ctxIle = <T>(userId: string, fn: () => Promise<T>): Promise<T> =>
  setSecureContext({ userId, roles: ['USER'], permissions: [] }, fn) as Promise<T>;
const ileride = (gun: number) => new Date(Date.now() + gun * GUN_MS);
const geride = (gun: number) => new Date(Date.now() - gun * GUN_MS);

async function kullanici(ad: string): Promise<string> {
  const id = `${EK}-${ad}`;
  await prisma.user.create({
    data: { id, email: `${id}@t.local`, username: id, identities: {}, provider: 'password', platform: 'IOS', status: 'ACTIVE' },
  });
  return id;
}

type Islem = { kimlik: string; otx: string; urun: Urun; sebep: 'PURCHASE' | 'RENEWAL'; bitis: Date; alim?: Date };
const appleSun = (userId: string, i: Islem) => {
  jest.spyOn(storeProviderService, 'validate').mockResolvedValueOnce({
    success: true,
    isValid: true,
    transactionId: i.kimlik,
    originalTransactionId: i.otx,
    productId: i.urun.apple,
    transactionReason: i.sebep,
    expiresAtMs: i.bitis.getTime(),
    ...(i.alim ? { purchaseDateMs: i.alim.getTime() } : {}),
    isTest: true,
  });
  return ctxIle(userId, () =>
    purchaseSubscription({ storeProductId: i.urun.apple, receipt: `tx:${i.kimlik}`, provider: 'APPLE' }),
  ) as Promise<Yanit>;
};

const appleYenilemeBildirimi = (o: { otx: string; kimlik: string; odemeAni: Date; bitis: Date }) => {
  jest.spyOn(jwsDogrulayici, 'verifyAndDecodeNotification').mockResolvedValueOnce({
    notificationType: NotificationTypeV2.DID_RENEW,
    data: { signedTransactionInfo: 'imzali-islem' },
  } as never);
  jest.spyOn(jwsDogrulayici, 'verifyAndDecodeTransaction').mockResolvedValueOnce({
    originalTransactionId: o.otx,
    transactionId: o.kimlik,
    purchaseDate: o.odemeAni.getTime(),
    expiresDate: o.bitis.getTime(),
  } as never);
  return processAppleWebhook({ signedPayload: 'imzali-bildirim' });
};

const paketler = (userId: string) =>
  prisma.subscriptionGrantLog.findMany({
    where: { userId },
    select: { reason: true, monthIndex: true, tierLevel: true },
    orderBy: [{ grantedAt: 'asc' }, { monthIndex: 'asc' }],
  });
const altin = async (userId: string): Promise<number> =>
  (await prisma.userItem.findFirst({ where: { userId, level: 0, item: { itemCode: 'GOLD' } }, select: { quantity: true } }))
    ?.quantity ?? 0;
const satir = (otx: string) =>
  prisma.userSubscription.findUniqueOrThrow({
    where: { originalTransactionId: otx },
    include: { subscriptionPlan: true },
  });
const rolVar = async (userId: string, tier: number) =>
  (await prisma.userRole.count({ where: { userId, roleId: rol[tier] } })) === 1;
async function birAyEskit(otx: string): Promise<void> {
  const baslangic = new Date(addMonthsUTC(new Date(), -1).getTime() - 2 * GUN_MS);
  await prisma.userSubscription.update({ where: { originalTransactionId: otx }, data: { startsAt: baslangic } });
  expect(computeMonthIndex(baslangic, new Date())).toBe(1);
}

beforeAll(async () => {
  await resetDatabase();
  const kodlar = new Set<string>(['GOLD', 'REFINEMENT_BOOST_SCROLL', 'REFINEMENT_COPY_SCROLL']);
  for (const t of [1, 2] as const) {
    for (const p of [TIER_GRANTS[t].firstGrant, TIER_GRANTS[t].monthly]) {
      for (const s of [...p.equipment, ...p.masters]) kodlar.add(s.itemCode);
    }
  }
  await prisma.item.createMany({
    data: [...kodlar].map(itemCode => ({ name: itemCode, itemCode, imageUrl: '', description: '', status: 'ACTIVE' })),
    skipDuplicates: true,
  });
  for (const u of [ALT, UST]) {
    const r = await prisma.role.create({ data: { name: `rol-${u.tier}-${EK}`, status: 'ACTIVE' } });
    rol[u.tier] = r.id;
    const urun = await prisma.storeProduct.create({
      data: { appleProductId: u.apple, googleProductId: u.google, productType: 'SUBSCRIPTION', priceTier: 'test', defaultPrice: 0.99 },
    });
    await prisma.subscriptionPlan.create({
      data: { storeProductId: urun.id, name: `plan-${u.apple}`, duration: 'MONTHLY', tierLevel: u.tier, roleToAssignId: r.id },
    });
  }
}, 120000);

beforeEach(() => {
  jest.spyOn(bildirim, 'sendNotification').mockResolvedValue(undefined);
});
afterEach(() => jest.restoreAllMocks());
afterAll(async () => {
  await prisma.$disconnect();
});

describe('#535 · eski işlem satır durumunu geri çekmez', () => {
  it('E1 · alt plana düşmüş abone eski ÜST plan işlemini sunar: plan · rol ALT kalır, sonraki alt yenileme ALT kademenin paketini alır', async () => {
    const u = await kullanici('e1');
    const otx = `otx-e1-${EK}`;
    const ustAlim: Islem = { kimlik: `e1-t1-${EK}`, otx, urun: UST, sebep: 'PURCHASE', bitis: ileride(2) };
    await appleSun(u, ustAlim); // 1. ödeme: üst plan
    await appleSun(u, { kimlik: `e1-t2-${EK}`, otx, urun: ALT, sebep: 'RENEWAL', bitis: ileride(30) }); // 2. ödeme: alta düştü
    await birAyEskit(otx);
    const once = { plan: (await satir(otx)).subscriptionPlan.tierLevel, ustRol: await rolVar(u, 2), altRol: await rolVar(u, 1) };
    expect(once).toEqual({ plan: 1, ustRol: false, altRol: true }); // vakum

    const yanit = await appleSun(u, ustAlim); // eski üst plan işlemi, aynı imzalı bitişle
    const s1 = await satir(otx);
    expect(yanit.grant ?? null).toBeNull();
    expect({
      plan: s1.subscriptionPlan.tierLevel,
      ustRol: await rolVar(u, 2),
      altRol: await rolVar(u, 1),
      son: s1.latestTransactionId,
    }).toEqual({ plan: 1, ustRol: false, altRol: true, son: `e1-t2-${EK}` });

    // 3. ödeme: Apple ALT planı yeniler ve bildirir (istemci sunmaz).
    const altinOnce = await altin(u);
    await appleYenilemeBildirimi({ otx, kimlik: `e1-t3-${EK}`, odemeAni: new Date(), bitis: ileride(60) });
    const son = await paketler(u);
    expect(son[son.length - 1]).toEqual({ reason: 'MONTHLY_RENEWAL', monthIndex: 1, tierLevel: 1 });
    expect((await altin(u)) - altinOnce).toBe(TIER_GRANTS[1].monthly.gold);
  }, 120000);

  it('aynı plan: eski işlem son işlemi ve bitişi geri çekmez', async () => {
    const u = await kullanici('ayni');
    const otx = `otx-ayni-${EK}`;
    const t1: Islem = { kimlik: `ayni-t1-${EK}`, otx, urun: ALT, sebep: 'PURCHASE', bitis: ileride(2) };
    await appleSun(u, t1);
    await appleSun(u, { kimlik: `ayni-t2-${EK}`, otx, urun: ALT, sebep: 'RENEWAL', bitis: ileride(32) });
    const once = await satir(otx);

    const yanit = await appleSun(u, t1);
    const sonra = await satir(otx);
    expect(yanit.grant ?? null).toBeNull();
    expect({ son: sonra.latestTransactionId, bitis: sonra.expiresAt?.toISOString(), durum: sonra.status }).toEqual({
      son: `ayni-t2-${EK}`,
      bitis: once.expiresAt?.toISOString(),
      durum: 'ACTIVE',
    });
  }, 120000);

  it('bitmiş abonelik: eski üst plan işlemi satırı canlandırmaz, üst rol vermez', async () => {
    const u = await kullanici('bitmis');
    const otx = `otx-bitmis-${EK}`;
    const ustAlim: Islem = { kimlik: `bitmis-t1-${EK}`, otx, urun: UST, sebep: 'PURCHASE', bitis: geride(40) };
    await appleSun(u, { ...ustAlim, bitis: ileride(2) });
    await appleSun(u, { kimlik: `bitmis-t2-${EK}`, otx, urun: ALT, sebep: 'RENEWAL', bitis: ileride(30) });
    // Alt plan dönemi bitti; abonelik kapandı (Apple EXPIRED).
    await prisma.userSubscription.update({
      where: { originalTransactionId: otx },
      data: { status: 'EXPIRED', expiresAt: geride(1), isAutoRenewing: false },
    });
    await prisma.userRole.deleteMany({ where: { userId: u, roleId: rol[1] } });

    const yanit = await appleSun(u, ustAlim); // ilk dönemin işlemi: bitişi geçmişte
    const s = await satir(otx);
    expect(yanit.grant ?? null).toBeNull();
    expect({ durum: s.status, plan: s.subscriptionPlan.tierLevel, ustRol: await rolVar(u, 2), son: s.latestTransactionId }).toEqual({
      durum: 'EXPIRED',
      plan: 1,
      ustRol: false,
      son: `bitmis-t2-${EK}`,
    });
  }, 120000);

  it('nöbet · bildirimin önce teslim ettiği düşürme yenilemesi istemciden sunulunca plan ALT\'a iner', async () => {
    const u = await kullanici('dusurme');
    const otx = `otx-dusurme-${EK}`;
    await appleSun(u, { kimlik: `dus-t1-${EK}`, otx, urun: UST, sebep: 'PURCHASE', bitis: ileride(1) });
    const bitis = ileride(31);
    await appleYenilemeBildirimi({ otx, kimlik: `dus-t2-${EK}`, odemeAni: new Date(), bitis });

    const yanit = await appleSun(u, { kimlik: `dus-t2-${EK}`, otx, urun: ALT, sebep: 'RENEWAL', bitis });
    const s = await satir(otx);
    expect(yanit.grant ?? null).toBeNull();
    expect({ plan: s.subscriptionPlan.tierLevel, ustRol: await rolVar(u, 2), altRol: await rolVar(u, 1), son: s.latestTransactionId }).toEqual({
      plan: 1,
      ustRol: false,
      altRol: true,
      son: `dus-t2-${EK}`,
    });
  }, 120000);
});

describe('#535 tur 2 · defterin TANIMADIĞI eski işlem (defterden önce doğmuş satır)', () => {
  it('🔴 alt plana düşmüş abone defterde kaydı olmayan eski ÜST plan işlemini sunar: satır geri çekilmez, sonraki yenileme +1500 (4000 değil)', async () => {
    const u = await kullanici('tanimsiz');
    const otx = `otx-tanimsiz-${EK}`;
    const ustAlim: Islem = { kimlik: `tn-t1-${EK}`, otx, urun: UST, sebep: 'PURCHASE', bitis: ileride(2), alim: geride(29) };
    await appleSun(u, ustAlim); // 1. ödeme: üst plan (29 gün önce)
    await appleSun(u, { kimlik: `tn-t2-${EK}`, otx, urun: ALT, sebep: 'RENEWAL', bitis: ileride(32), alim: ileride(2) }); // 2. ödeme: alta düştü
    await birAyEskit(otx);
    // Defter inişten ÖNCE doğmuş satırı taklit eder: eski işlemin kaydı yok.
    await prisma.subscriptionTransactionLedger.deleteMany({ where: { transactionId: ustAlim.kimlik } });
    expect(await prisma.subscriptionTransactionLedger.count({ where: { transactionId: ustAlim.kimlik } })).toBe(0); // vakum

    const yanit = await appleSun(u, ustAlim); // StoreKit geçmişinden imzalı eski üst plan işlemi
    const s1 = await satir(otx);
    expect(yanit.grant ?? null).toBeNull();
    expect({ plan: s1.subscriptionPlan.tierLevel, ustRol: await rolVar(u, 2), son: s1.latestTransactionId }).toEqual({
      plan: 1,
      ustRol: false,
      son: `tn-t2-${EK}`,
    });

    const altinOnce = await altin(u);
    await appleYenilemeBildirimi({ otx, kimlik: `tn-t3-${EK}`, odemeAni: new Date(), bitis: ileride(62) });
    expect((await altin(u)) - altinOnce).toBe(TIER_GRANTS[1].monthly.gold);
  }, 120000);

  it('🔴 aynısı, satırda son alım anı da yok (sütundan önce doğmuş satır): aylık bitişten geri sayılır, satır geri çekilmez', async () => {
    const u = await kullanici('tanimsiz-eski');
    const otx = `otx-tanimsiz-eski-${EK}`;
    const ustAlim: Islem = { kimlik: `tne-t1-${EK}`, otx, urun: UST, sebep: 'PURCHASE', bitis: ileride(2), alim: geride(29) };
    await appleSun(u, ustAlim);
    await appleSun(u, { kimlik: `tne-t2-${EK}`, otx, urun: ALT, sebep: 'RENEWAL', bitis: ileride(32), alim: ileride(2) });
    // Defterden ve son alım sütunundan önce doğmuş satırı taklit eder (ham SQL:
    // sütun onarımdan önce yoktur).
    await prisma.subscriptionTransactionLedger.deleteMany({ where: { transactionId: ustAlim.kimlik } });
    await prisma.$executeRawUnsafe(
      `DO $$ BEGIN IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'UserSubscription' AND column_name = 'latestPurchaseAt') THEN UPDATE "UserSubscription" SET "latestPurchaseAt" = NULL WHERE "originalTransactionId" = '${otx}'; END IF; END $$;`,
    );

    const yanit = await appleSun(u, ustAlim);
    const s1 = await satir(otx);
    expect(yanit.grant ?? null).toBeNull();
    expect({ plan: s1.subscriptionPlan.tierLevel, ustRol: await rolVar(u, 2), son: s1.latestTransactionId }).toEqual({
      plan: 1,
      ustRol: false,
      son: `tne-t2-${EK}`,
    });
  }, 120000);

  it('nöbet · uzun dönemli satırdan (bitişi aylarca ileride) yeni alımlı yükseltme: bitişi satırdan önce olsa da plan yükselir, paket verilir', async () => {
    const u = await kullanici('uzun');
    const otx = `otx-uzun-${EK}`;
    await appleSun(u, { kimlik: `uz-t1-${EK}`, otx, urun: ALT, sebep: 'PURCHASE', bitis: ileride(30), alim: geride(30) });
    // Satırın ödenmiş bitişi aylarca ileride (yıllık dönem benzeri).
    await prisma.userSubscription.update({ where: { originalTransactionId: otx }, data: { expiresAt: ileride(330) } });

    const yanit = await appleSun(u, { kimlik: `uz-t2-${EK}`, otx, urun: UST, sebep: 'PURCHASE', bitis: ileride(30), alim: new Date() });
    const s = await satir(otx);
    expect(yanit.grant ?? null).not.toBeNull();
    expect({ plan: s.subscriptionPlan.tierLevel, ustRol: await rolVar(u, 2), son: s.latestTransactionId }).toEqual({
      plan: 2,
      ustRol: true,
      son: `uz-t2-${EK}`,
    });
  }, 120000);

  it('nöbet · alım anı bilinmeyen (imzasız tarih) tanınmayan yükseltme eskisi gibi işlenir', async () => {
    const u = await kullanici('tarihsiz');
    const otx = `otx-tarihsiz-${EK}`;
    await appleSun(u, { kimlik: `ts-t1-${EK}`, otx, urun: ALT, sebep: 'PURCHASE', bitis: ileride(30) });
    const yanit = await appleSun(u, { kimlik: `ts-t2-${EK}`, otx, urun: UST, sebep: 'PURCHASE', bitis: ileride(30) });
    expect(yanit.grant ?? null).not.toBeNull();
    expect((await satir(otx)).subscriptionPlan.tierLevel).toBe(2);
  }, 120000);
});
