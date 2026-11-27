/**
 * #534 · AYLIK PAKET YOLLARI (sk-orkestra #534 · kaynak: #382 denetimi, denetci-3).
 *
 * Üç ayrı yol, üçü de izole DB'de ölçülmüştü; her biri ödemesiz bir aylık
 * paket (ya da ödemesiz canlı abonelik) üretiyordu:
 *
 *  A · silme → iade → yeni hesap: iade bildirimi canlı satır bulamayınca
 *      silme arşivine dokunmuyordu; arşiv ACTIVE kalıyor, aynı işlemi sunan
 *      yeni hesap CANLI abonelik + rol alıyordu (dönem sonu cron paketi).
 *  B · devir + eski sahibin silinmesi: grant defteri eski sahibin kimliğinde
 *      kalıp onunla siliniyordu; cron her yeni sahibe o ayın paketini yeniden
 *      veriyordu.
 *  C · cron gün çözünürlüğü: yenilemesi kapalı abonelik, dönem bitmeden
 *      (yenileme ödemesi yokken) o ayın paketini aldı.
 *
 * Ek nöbet: "geri alınmış grant da verildi sayılır" (`abonelik-arsivi.ts`) —
 * #382 denetiminde hiçbir testte çivili değildi.
 */
import { NotificationTypeV2 } from '@apple/app-store-server-library';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { setSecureContext } from '../../src/core/config/context';
import { deleteUser } from '../../src/features/user/user.service';
import { purchaseSubscription } from '../../src/features/subscription/subscription-purchase.service';
import { processAppleWebhook } from '../../src/features/subscription/subscription.service';
import { processMonthlySubscriptionGrants } from '../../src/jobs/subscription-monthly-grant.job';
import { TIER_GRANTS } from '../../src/features/subscription/grant/tier-grant.config';
import { addMonthsUTC, computeMonthIndex } from '../../src/features/subscription/grant/month-index';
import { hesapJetonu } from '../../src/features/store-provider/hesap-jetonu';
import storeProviderService from '../../src/features/store-provider';
import * as jwsDogrulayici from '../../src/features/store-provider/apple.jws-verifier';
import * as bildirim from '../../src/features/notification/notification.service';

const EK = `ap534${Date.now()}`;
const GUN_MS = 86_400_000;
const URUN = { apple: `test.a.${EK}`, google: `test.a.${EK}.g`, tier: 1 } as const;
const AYLIK_GOLD = TIER_GRANTS[1].monthly.gold;

let rolId = '';

const ctxIle = <T>(userId: string, fn: () => Promise<T>): Promise<T> =>
  setSecureContext({ userId, roles: ['USER'], permissions: [] }, fn) as Promise<T>;
const ileride = (gun: number) => new Date(Date.now() + gun * GUN_MS);

async function kullanici(ad: string): Promise<string> {
  const id = `${EK}-${ad}`;
  await prisma.user.create({
    data: { id, email: `${id}@t.local`, username: id, identities: {}, provider: 'password', platform: 'IOS', status: 'ACTIVE' },
  });
  return id;
}

type Islem = { kimlik: string; otx: string; sebep: 'PURCHASE' | 'RENEWAL'; bitis: Date; jetonSahibi?: string };
const appleSun = (userId: string, i: Islem) => {
  jest.spyOn(storeProviderService, 'validate').mockResolvedValueOnce({
    success: true,
    isValid: true,
    transactionId: i.kimlik,
    originalTransactionId: i.otx,
    productId: URUN.apple,
    transactionReason: i.sebep,
    expiresAtMs: i.bitis.getTime(),
    isTest: true,
    ...(i.jetonSahibi ? { appAccountToken: hesapJetonu(i.jetonSahibi) } : {}),
  });
  return ctxIle(userId, () =>
    purchaseSubscription({ storeProductId: URUN.apple, receipt: `tx:${i.kimlik}`, provider: 'APPLE' }),
  ) as Promise<{ id: string; status: string; grant?: unknown }>;
};

const appleIadeBildirimi = (otx: string, kimlik: string) => {
  jest.spyOn(jwsDogrulayici, 'verifyAndDecodeNotification').mockResolvedValueOnce({
    notificationType: NotificationTypeV2.REFUND,
    data: { signedTransactionInfo: 'imzali-islem' },
  } as never);
  jest.spyOn(jwsDogrulayici, 'verifyAndDecodeTransaction').mockResolvedValueOnce({
    originalTransactionId: otx,
    transactionId: kimlik,
    purchaseDate: Date.now() - GUN_MS,
    expiresDate: ileride(29).getTime(),
  } as never);
  return processAppleWebhook({ signedPayload: 'imzali-bildirim' });
};

const sil = (userId: string) => ctxIle(userId, () => deleteUser(userId));
const altin = async (userId: string): Promise<number> =>
  (await prisma.userItem.findFirst({ where: { userId, level: 0, item: { itemCode: 'GOLD' } }, select: { quantity: true } }))
    ?.quantity ?? 0;
const aylikPaketler = (userId: string) =>
  prisma.subscriptionGrantLog.findMany({ where: { userId, reason: 'MONTHLY_RENEWAL' }, select: { monthIndex: true } });
const satir = (otx: string) => prisma.userSubscription.findUniqueOrThrow({ where: { originalTransactionId: otx } });
const rolVar = async (userId: string) => (await prisma.userRole.count({ where: { userId, roleId: rolId } })) === 1;
async function birAyEskit(otx: string): Promise<void> {
  const baslangic = new Date(addMonthsUTC(new Date(), -1).getTime() - 2 * GUN_MS);
  await prisma.userSubscription.update({ where: { originalTransactionId: otx }, data: { startsAt: baslangic, grantAnchorAt: null } });
  expect(computeMonthIndex(baslangic, new Date())).toBe(1);
}

beforeAll(async () => {
  await resetDatabase();
  const kodlar = new Set<string>(['GOLD', 'REFINEMENT_BOOST_SCROLL', 'REFINEMENT_COPY_SCROLL']);
  for (const p of [TIER_GRANTS[1].firstGrant, TIER_GRANTS[1].monthly]) {
    for (const s of [...p.equipment, ...p.masters]) kodlar.add(s.itemCode);
  }
  await prisma.item.createMany({
    data: [...kodlar].map(itemCode => ({ name: itemCode, itemCode, imageUrl: '', description: '', status: 'ACTIVE' })),
    skipDuplicates: true,
  });
  const r = await prisma.role.create({ data: { name: `rol-${EK}`, status: 'ACTIVE' } });
  rolId = r.id;
  const urun = await prisma.storeProduct.create({
    data: { appleProductId: URUN.apple, googleProductId: URUN.google, productType: 'SUBSCRIPTION', priceTier: 'test', defaultPrice: 0.99 },
  });
  await prisma.subscriptionPlan.create({
    data: { storeProductId: urun.id, name: `plan-${EK}`, duration: 'MONTHLY', tierLevel: 1, roleToAssignId: r.id },
  });
}, 120000);

beforeEach(() => {
  jest.spyOn(bildirim, 'sendNotification').mockResolvedValue(undefined);
});
afterEach(() => jest.restoreAllMocks());
afterAll(async () => {
  await prisma.$disconnect();
});

describe('#534 A · silme → iade → yeni hesap', () => {
  it('iade bildirimi canlı satır yokken arşivi CANCELED yazar: yeni hesap aynı işlemle canlı abonelik ve rol almaz', async () => {
    const a = await kullanici('a-eski');
    const otx = `otx-a-${EK}`;
    const t1: Islem = { kimlik: `a-t1-${EK}`, otx, sebep: 'PURCHASE', bitis: ileride(29) };
    await appleSun(a, t1);
    await sil(a);
    await appleIadeBildirimi(otx, t1.kimlik); // canlı satır yok: abonelik silinen hesabın arşivinde

    const arsiv = await prisma.subscriptionArchive.findMany({ where: { originalTransactionId: otx }, select: { status: true } });
    expect(arsiv.map(x => x.status)).toEqual(['CANCELED']);

    const b = await kullanici('a-yeni');
    const yanit = await appleSun(b, t1);
    const s = await satir(otx);
    expect({ durum: s.status, rol: await rolVar(b), paket: yanit.grant ?? null }).toEqual({ durum: 'CANCELED', rol: false, paket: null });

    const altinOnce = await altin(b);
    await processMonthlySubscriptionGrants(new Date(s.expiresAt!.getTime() - 3_600_000)); // dönemin son saati
    expect((await altin(b)) - altinOnce).toBe(0);
  }, 120000);
});

describe('#534 B · devir + eski sahibin silinmesi', () => {
  it('devirde grant defteri yeni sahibe geçer: eski sahip silinince cron o ayın paketini yeni sahibe yeniden vermez', async () => {
    const a = await kullanici('b-eski');
    const otx = `otx-b-${EK}`;
    await appleSun(a, { kimlik: `b-t1-${EK}`, otx, sebep: 'PURCHASE', bitis: ileride(2) });
    await birAyEskit(otx);
    await prisma.userSubscription.update({ where: { originalTransactionId: otx }, data: { expiresAt: ileride(29) } });
    await processMonthlySubscriptionGrants(); // A: 1. ay paketi
    expect((await aylikPaketler(a)).map(p => p.monthIndex)).toEqual([1]);

    // Aynı Apple kimliğiyle B hesabından ödeme: satır B'ye devredilir (imzalı hesap jetonu).
    const b = await kullanici('b-yeni');
    await appleSun(b, { kimlik: `b-t2-${EK}`, otx, sebep: 'RENEWAL', bitis: ileride(30), jetonSahibi: b });
    expect((await satir(otx)).userId).toBe(b);
    await sil(a);

    const altinOnce = await altin(b);
    await processMonthlySubscriptionGrants();
    const toplam = await prisma.subscriptionGrantLog.count({
      where: { subscriptionId: (await satir(otx)).id, reason: 'MONTHLY_RENEWAL', monthIndex: 1 },
    });
    expect({ altinFarki: (await altin(b)) - altinOnce, birinciAyPaketi: toplam }).toEqual({ altinFarki: 0, birinciAyPaketi: 1 });
  }, 120000);
});

describe('#534 C · cron dönemin ödemesini görmeden sıra ilerletmez', () => {
  // Dönem bugün, cron'dan birkaç saat SONRA biter (aynı UTC günü içinde):
  // gün çözünürlüğündeki sayaç bugün sıra 1 üretir. Saatler gerçek saate göre
  // kurulur — cron'un satır seçimi (`secGrantSatirlari`) gerçek saati okur.
  const cronAni = new Date();
  const gunSonu = Date.UTC(cronAni.getUTCFullYear(), cronAni.getUTCMonth(), cronAni.getUTCDate() + 1) - 60_000;
  const fark = Math.max(60_000, Math.min(11 * 3_600_000, gunSonu - cronAni.getTime()));
  const baslangic = new Date(addMonthsUTC(cronAni, -1).getTime() + fark);
  const kur = async (ad: string, bitisAyi: number) => {
    const u = await kullanici(ad);
    const otx = `otx-${ad}-${EK}`;
    await appleSun(u, { kimlik: `${ad}-t1-${EK}`, otx, sebep: 'PURCHASE', bitis: ileride(29) });
    await prisma.userSubscription.update({
      where: { originalTransactionId: otx },
      data: { startsAt: baslangic, grantAnchorAt: null, expiresAt: addMonthsUTC(baslangic, bitisAyi), isAutoRenewing: bitisAyi > 1 },
    });
    expect(computeMonthIndex(baslangic, cronAni)).toBe(1); // vakum: sayaç bugün sıra 1 üretir
    return u;
  };

  it('yenilemesi kapalı abonelik dönem bitmeden (aynı gün, saatler önce) aylık paket almaz', async () => {
    const u = await kur('c-yenilemesiz', 1);
    const altinOnce = await altin(u);
    await processMonthlySubscriptionGrants(cronAni);
    expect({ altinFarki: (await altin(u)) - altinOnce, paket: (await aylikPaketler(u)).length }).toEqual({ altinFarki: 0, paket: 0 });
  }, 120000);

  it('nöbet · yenileme ödemesi görülmüş (bitiş yeni döneme taşınmış) abonelik o ayın paketini alır', async () => {
    const u = await kur('c-yenilenmis', 2);
    const altinOnce = await altin(u);
    await processMonthlySubscriptionGrants(cronAni);
    expect({ altinFarki: (await altin(u)) - altinOnce, paket: (await aylikPaketler(u)).map(p => p.monthIndex) }).toEqual({
      altinFarki: AYLIK_GOLD,
      paket: [1],
    });
  }, 120000);
});

describe('#534 ek nöbet · geri alınmış grant da verildi sayılır', () => {
  it('ilk paketi geri alınmış (iade) abonelik arşive "ilk paket verildi" diye düşer', async () => {
    const u = await kullanici('ek');
    const otx = `otx-ek-${EK}`;
    await appleSun(u, { kimlik: `ek-t1-${EK}`, otx, sebep: 'PURCHASE', bitis: ileride(29) });
    await prisma.subscriptionGrantLog.updateMany({
      where: { subscriptionId: (await satir(otx)).id, reason: 'FIRST_PURCHASE' },
      data: { revokedAt: new Date() },
    });
    await sil(u);
    const arsiv = await prisma.subscriptionArchive.findMany({
      where: { originalTransactionId: otx },
      select: { firstPurchaseGrantedAt: true },
    });
    expect(arsiv).toHaveLength(1);
    expect(arsiv[0].firstPurchaseGrantedAt).not.toBeNull();
  }, 120000);
});
