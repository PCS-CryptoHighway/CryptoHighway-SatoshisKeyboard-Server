/**
 * #533 · ABONELİK İŞLEM DEFTERİ — mekanizmanın kuralları (izole DB)
 *
 * `islem-tek-paket.test.ts` SÖZLEŞMEYİ ölçer («bir mağaza işlem kimliği en çok
 * bir paket üretir»; onarımdan önce kırmızıydı). Bu dosya onu ayakta tutan
 * mekanizmayı parça parça çiviler (`features/subscription/grant/islem-defteri.ts`):
 *
 *  · PAKET BAĞLANIR — verilen paket, verildiği transaction içinde mağaza
 *    işlemine bağlanır; paketi bağlı işlem `grantTierRewards`tan ikinci kez
 *    geçemez (ayrı sıra, ayrı yol, eşzamanlı çağrı).
 *  · GÖRÜLEN ≠ BAĞLI — değerlendirilip paketsiz geçen işlem "görüldü" diye
 *    yazılır. Satın alma ucu ona sonradan paket üretmez; yenileme bildirimi
 *    ise paketini verebilir (aylık paketin asıl yolu odur).
 *  · SATIRIN ESKİ SON İŞLEMİ deftere geçer (iki uçta da): defterden önce
 *    doğmuş satırların işlemleri de tanınır.
 *  · KİŞİSİZ ve KALICI — defter hesap kimliği taşımaz; hesap silinse de,
 *    abonelik devredilse de bir işlemin paketi bir kezdir.
 *
 * Ölçüm yolu `islem-tek-paket.test.ts` ile aynı: servis düzeyi, doğrulama
 * taklit, bildirim gerçek girişten, cron gerçek işle.
 */
import { NotificationTypeV2 } from '@apple/app-store-server-library';
import type { PaymentProvider, SubscriptionGrantReason } from '@prisma/client';
import prisma from '../../src/core/config/db';
import logger from '../../src/core/config/logger';
import { resetDatabase } from '../utils/resetDatabase';
import { setSecureContext } from '../../src/core/config/context';
import { deleteUser } from '../../src/features/user/user.service';
import { purchaseSubscription } from '../../src/features/subscription/subscription-purchase.service';
import { restoreSubscription } from '../../src/features/subscription/subscription-restore.service';
import { processAppleWebhook } from '../../src/features/subscription/subscription.service';
import { processMonthlySubscriptionGrants } from '../../src/jobs/subscription-monthly-grant.job';
import { grantTierRewards } from '../../src/features/subscription/grant/subscription-grant.service';
import {
  islemKaydi,
  islemePaketBagla,
  islemiGorulduYaz,
  paketiBagli,
  type MagazaIslemi,
} from '../../src/features/subscription/grant/islem-defteri';
import { TIER_GRANTS } from '../../src/features/subscription/grant/tier-grant.config';
import {
  addMonthsUTC,
  computeMonthIndex,
  grantAnchorOf,
} from '../../src/features/subscription/grant/month-index';
import { hesapJetonu } from '../../src/features/store-provider/hesap-jetonu';
import storeProviderService from '../../src/features/store-provider';
import * as jwsDogrulayici from '../../src/features/store-provider/apple.jws-verifier';
import * as bildirim from '../../src/features/notification/notification.service';

const EK = `d533${Date.now()}`;
const GUN_MS = 86_400_000;
const URUN = { apple: `test.a.${EK}`, google: `test.g.${EK}` } as const;
/** İkinci kademe — yalnız yükseltme paketinin deftere nasıl yazıldığını ölçmek için. */
const UST_URUN = { apple: `test.a.ust.${EK}`, google: `test.g.ust.${EK}` } as const;

type Yanit = { id: string; status: string; grant?: unknown };
type Paket = { reason: string; monthIndex: number; tierLevel: number };

let planId = '';
let urunId = '';

const ctxIle = <T>(userId: string, fn: () => Promise<T>): Promise<T> =>
  setSecureContext({ userId, roles: ['USER'], permissions: [] }, fn) as Promise<T>;

const ileride = (gun: number) => new Date(Date.now() + gun * GUN_MS);
const geride = (gun: number) => new Date(Date.now() - gun * GUN_MS);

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

type Islem = {
  kimlik: string;
  otx: string;
  sebep: 'PURCHASE' | 'RENEWAL';
  bitis: Date;
  /** Apple'ın imzaladığı ödeme jetonu (`appAccountToken`) — yalnız devir vakasında. */
  jeton?: string;
  /** Üst kademe ürünü (yoksa taban ürün). */
  ust?: boolean;
};

const appleSun = (userId: string, i: Islem) => {
  const urun = i.ust ? UST_URUN.apple : URUN.apple;
  jest.spyOn(storeProviderService, 'validate').mockResolvedValueOnce({
    success: true,
    isValid: true,
    transactionId: i.kimlik,
    originalTransactionId: i.otx,
    productId: urun,
    transactionReason: i.sebep,
    expiresAtMs: i.bitis.getTime(),
    appAccountToken: i.jeton,
    isTest: true,
  });
  return ctxIle(userId, () =>
    purchaseSubscription({ storeProductId: urun, receipt: `tx:${i.kimlik}`, provider: 'APPLE' }),
  ) as Promise<Yanit>;
};

type GoogleIslem = { kimlik: string; otx: string };

const googleDogrulamasi = (i: GoogleIslem) => ({
  success: true,
  isValid: true,
  transactionId: i.kimlik,
  originalTransactionId: i.otx,
  productId: URUN.google,
  isTest: true,
});

const googleGeriYukle = (userId: string, i: GoogleIslem) => {
  jest.spyOn(storeProviderService, 'validate').mockResolvedValueOnce(googleDogrulamasi(i));
  return ctxIle(userId, () =>
    restoreSubscription({ purchaseToken: `tx:${i.kimlik}`, productId: URUN.google }),
  ) as Promise<Yanit>;
};

const googleSun = (userId: string, i: GoogleIslem) => {
  jest.spyOn(storeProviderService, 'validate').mockResolvedValueOnce(googleDogrulamasi(i));
  return ctxIle(userId, () =>
    purchaseSubscription({ storeProductId: URUN.google, receipt: `tx:${i.kimlik}`, provider: 'GOOGLE' }),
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
    price: 990,
    currency: 'USD',
  } as never);
  return processAppleWebhook({ signedPayload: 'imzali-bildirim' });
};

const paketler = (userId: string): Promise<Paket[]> =>
  prisma.subscriptionGrantLog.findMany({
    where: { userId },
    select: { reason: true, monthIndex: true, tierLevel: true },
    orderBy: [{ grantedAt: 'asc' }, { monthIndex: 'asc' }],
  });

const altin = async (userId: string): Promise<number> =>
  (
    await prisma.userItem.findFirst({
      where: { userId, level: 0, item: { itemCode: 'GOLD' } },
      select: { quantity: true },
    })
  )?.quantity ?? 0;

const satir = (otx: string) =>
  prisma.userSubscription.findUniqueOrThrow({ where: { originalTransactionId: otx } });

const bitir = (otx: string) =>
  prisma.userSubscription.update({
    where: { originalTransactionId: otx },
    data: { status: 'EXPIRED', expiresAt: geride(1), isAutoRenewing: false },
  });

async function birAyEskit(otx: string): Promise<void> {
  const baslangic = new Date(addMonthsUTC(new Date(), -1).getTime() - 2 * GUN_MS);
  await prisma.userSubscription.update({
    where: { originalTransactionId: otx },
    data: { startsAt: baslangic },
  });
  expect(computeMonthIndex(baslangic, new Date())).toBe(1); // vakum
}

/** Defter satırı — karşılaştırılabilir hâli (kimlik ve anlar hariç). */
const defter = async (platform: PaymentProvider, kimlik: string) => {
  const k = await prisma.subscriptionTransactionLedger.findUnique({
    where: { platform_transactionId: { platform, transactionId: kimlik } },
  });
  if (!k) return null;
  return {
    otx: k.originalTransactionId,
    paket: k.grantReason === null ? null : `${k.grantReason}#${k.grantMonthIndex}·k${k.grantTierLevel}`,
    paketAni: k.grantedAt === null ? null : 'var',
    yol: k.source,
  };
};

/** Doğrudan `grantTierRewards` çağrıları için hazır abonelik satırı (mağaza kimlikli). */
async function hazirAbonelik(ad: string): Promise<{ userId: string; subId: string; otx: string }> {
  const userId = await kullanici(ad);
  const otx = `otx-${ad}-${EK}`;
  const sub = await prisma.userSubscription.create({
    data: {
      userId,
      subscriptionPlanId: planId,
      storeProductId: urunId,
      originalTransactionId: otx,
      latestTransactionId: `${ad}-ilk-${EK}`,
      platform: 'APPLE',
      status: 'ACTIVE',
      expiresAt: ileride(20),
    },
  });
  return { userId, subId: sub.id, otx };
}

const islemOf = (otx: string, kimlik: string, kaynak: MagazaIslemi['kaynak'] = 'webhook'): MagazaIslemi => ({
  platform: 'APPLE',
  transactionId: kimlik,
  originalTransactionId: otx,
  kaynak,
});

const aylikVer = (z: { userId: string; subId: string }, monthIndex: number, islem?: MagazaIslemi) =>
  prisma.$transaction(tx =>
    grantTierRewards(
      z.userId,
      1,
      { reason: 'MONTHLY_RENEWAL', subscriptionId: z.subId, monthIndex, islem },
      tx,
    ),
  );

beforeAll(async () => {
  await resetDatabase();

  const kodlar = new Set<string>(['GOLD', 'REFINEMENT_BOOST_SCROLL', 'REFINEMENT_COPY_SCROLL']);
  for (const p of [TIER_GRANTS[1].firstGrant, TIER_GRANTS[1].monthly, TIER_GRANTS[2].firstGrant]) {
    for (const s of [...p.equipment, ...p.masters]) kodlar.add(s.itemCode);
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
      appleProductId: URUN.apple,
      googleProductId: URUN.google,
      productType: 'SUBSCRIPTION',
      priceTier: 'test',
      defaultPrice: 0.99,
    },
  });
  urunId = urun.id;
  const plan = await prisma.subscriptionPlan.create({
    data: {
      storeProductId: urun.id,
      name: `plan-${EK}`,
      duration: 'MONTHLY',
      tierLevel: 1,
      roleToAssignId: rol.id,
    },
  });
  planId = plan.id;

  const ustUrun = await prisma.storeProduct.create({
    data: {
      appleProductId: UST_URUN.apple,
      googleProductId: UST_URUN.google,
      productType: 'SUBSCRIPTION',
      priceTier: 'test',
      defaultPrice: 2.99,
    },
  });
  await prisma.subscriptionPlan.create({
    data: {
      storeProductId: ustUrun.id,
      name: `plan-ust-${EK}`,
      duration: 'MONTHLY',
      tierLevel: 2,
      roleToAssignId: rol.id,
    },
  });
}, 120000);

beforeEach(() => {
  jest.spyOn(bildirim, 'sendNotification').mockResolvedValue(undefined);
});
afterEach(() => jest.restoreAllMocks());

afterAll(async () => {
  await prisma.$disconnect();
});

describe('defter satırı — hangi yol ne yazar', () => {
  const otx = `otx-yaz-${EK}`;
  const t1: Islem = { kimlik: `yaz-t1-${EK}`, otx, sebep: 'PURCHASE', bitis: ileride(2) };
  const t2: Islem = { kimlik: `yaz-t2-${EK}`, otx, sebep: 'RENEWAL', bitis: ileride(30) };
  let u = '';

  it('🔴 ilk satın alma: işlem deftere PAKETİYLE girer (sebep · sıra · kademe · yol)', async () => {
    u = await kullanici('yaz');
    expect(await defter('APPLE', t1.kimlik)).toBeNull(); // vakum: önce yok

    await appleSun(u, t1);

    expect(await defter('APPLE', t1.kimlik)).toEqual({
      otx,
      paket: 'FIRST_PURCHASE#0·k1',
      paketAni: 'var',
      yol: 'purchase',
    });
  }, 60000);

  it('🔴 etkin abonelikte istemcinin sunduğu yenileme: "görüldü" — paketsiz', async () => {
    await birAyEskit(otx);

    const yanit = await appleSun(u, t2);

    expect(yanit.grant ?? null).toBeNull();
    expect(await defter('APPLE', t2.kimlik)).toEqual({ otx, paket: null, paketAni: null, yol: 'purchase' });
    // Bir önceki son işlemin kaydı aynen durur (paketi silinmez).
    expect((await defter('APPLE', t1.kimlik))!.paket).toBe('FIRST_PURCHASE#0·k1');
  }, 60000);

  it('🔴 GÖRÜLEN ≠ BAĞLI: bildirim o yenilemenin aylık paketini VERİR ve aynı satıra bağlar', async () => {
    const once = await prisma.subscriptionTransactionLedger.findUniqueOrThrow({
      where: { platform_transactionId: { platform: 'APPLE', transactionId: t2.kimlik } },
    });

    await appleYenilemeBildirimi({ otx, kimlik: t2.kimlik, odemeAni: new Date(), bitis: t2.bitis });

    expect(await paketler(u)).toEqual([
      { reason: 'FIRST_PURCHASE', monthIndex: 0, tierLevel: 1 },
      { reason: 'MONTHLY_RENEWAL', monthIndex: 1, tierLevel: 1 },
    ]);
    // İlk görüldüğü yol ve an korunur; paket SONRADAN bağlandı.
    expect(await defter('APPLE', t2.kimlik)).toEqual({
      otx,
      paket: 'MONTHLY_RENEWAL#1·k1',
      paketAni: 'var',
      yol: 'purchase',
    });
    const sonra = await prisma.subscriptionTransactionLedger.findUniqueOrThrow({
      where: { platform_transactionId: { platform: 'APPLE', transactionId: t2.kimlik } },
    });
    expect({ id: sonra.id, seenAt: sonra.seenAt }).toEqual({ id: once.id, seenAt: once.seenAt });
  }, 60000);

  it('aynı işlem bildirim yolundan BAŞKA bir sırayla yeniden gelse de ikinci paket çıkmaz', async () => {
    // Mekanizma ölçümü: sayaç bir ay SONRASI için başka bir sıra üretir (sıra
    // kilidi bunu yeni paket sanar); işlem aynı işlemdir, işlem kilidi tutar.
    const birAySonra = addMonthsUTC(new Date(), 1);
    await appleYenilemeBildirimi({ otx, kimlik: t2.kimlik, odemeAni: birAySonra, bitis: addMonthsUTC(birAySonra, 1) });

    expect((await paketler(u)).map(p => `${p.reason}#${p.monthIndex}`)).toEqual([
      'FIRST_PURCHASE#0',
      'MONTHLY_RENEWAL#1',
    ]);
    expect(await altin(u)).toBe(3000);
  }, 60000);

  it('istemcinin hiç sunmadığı yenileme: bildirim deftere "webhook" yoluyla, paketiyle yazar', async () => {
    const t3 = `yaz-t3-${EK}`;
    const birAySonra = addMonthsUTC(new Date(), 1);

    await appleYenilemeBildirimi({ otx, kimlik: t3, odemeAni: birAySonra, bitis: addMonthsUTC(birAySonra, 1) });

    expect(await defter('APPLE', t3)).toEqual({
      otx,
      paket: 'MONTHLY_RENEWAL#2·k1',
      paketAni: 'var',
      yol: 'webhook',
    });
  }, 60000);
});

describe('defter satırı — satın alma ucunun öteki iki paketi', () => {
  it('🔴 yükseltme: paket yükseltme İŞLEMİNE bağlanır (UPGRADE · sıra · YENİ kademe)', async () => {
    const u = await kullanici('yaz-yukseltme');
    const otx = `otx-yy-${EK}`;
    await appleSun(u, { kimlik: `yy-alt-${EK}`, otx, sebep: 'PURCHASE', bitis: ileride(30) });

    const yanit = await appleSun(u, { kimlik: `yy-ust-${EK}`, otx, sebep: 'PURCHASE', bitis: ileride(30), ust: true });

    expect(yanit.grant ?? null).not.toBeNull(); // vakum: paket gerçekten verildi
    expect(await defter('APPLE', `yy-ust-${EK}`)).toEqual({ otx, paket: 'UPGRADE#1·k2', paketAni: 'var', yol: 'purchase' });
    // Alt planın işlemi kendi paketiyle durur.
    expect((await defter('APPLE', `yy-alt-${EK}`))!.paket).toBe('FIRST_PURCHASE#0·k1');
  }, 60000);

  it('🔴 süresi geçmiş dönüş: paket dönüş ÖDEMESİNE bağlanır (MONTHLY_RENEWAL · sıra · kademe)', async () => {
    const u = await kullanici('yaz-donus');
    const otx = `otx-yd0-${EK}`;
    await appleSun(u, { kimlik: `yd0-t1-${EK}`, otx, sebep: 'PURCHASE', bitis: ileride(2) });
    await bitir(otx);

    const yanit = await appleSun(u, { kimlik: `yd0-t2-${EK}`, otx, sebep: 'PURCHASE', bitis: ileride(30) });

    expect(yanit.grant ?? null).not.toBeNull(); // vakum
    expect(await defter('APPLE', `yd0-t2-${EK}`)).toEqual({
      otx,
      paket: 'MONTHLY_RENEWAL#1·k1',
      paketAni: 'var',
      yol: 'purchase',
    });
  }, 60000);
});

describe('grantTierRewards — işlem kapısı (doğrudan)', () => {
  let z: { userId: string; subId: string; otx: string };
  const defterSayisi = () =>
    prisma.subscriptionTransactionLedger.count({ where: { originalTransactionId: z.otx } });
  const siraSayisi = (siralar: number[]) =>
    prisma.subscriptionGrantLog.count({
      where: { subscriptionId: z.subId, reason: 'MONTHLY_RENEWAL', monthIndex: { in: siralar } },
    });

  beforeAll(async () => {
    z = await hazirAbonelik('kapi');
  }, 60000);

  it('🔴 AYNI işlem, iki AYRI sıra: ikincisi `null` döner — sıra kilidi bunu tutamaz, işlem kilidi tutar', async () => {
    const x = islemOf(z.otx, `kapi-x-${EK}`);

    const ilk = await aylikVer(z, 5, x);
    const ikinci = await aylikVer(z, 6, x);

    expect(ilk).not.toBeNull(); // vakum: ilk paket gerçekten verildi
    expect(ikinci).toBeNull();
    expect(await siraSayisi([5, 6])).toBe(1);
    expect(await altin(z.userId)).toBe(1500);
    expect((await defter('APPLE', x.transactionId))!.paket).toBe('MONTHLY_RENEWAL#5·k1');
  }, 60000);

  it('🔴 sırası ZATEN verilmiş işlem (cron önce koşmuş): paket yok, işlem "görüldü" diye yazılır', async () => {
    expect(await aylikVer(z, 7)).not.toBeNull(); // cron: işlem kimliği taşımaz
    const y = islemOf(z.otx, `kapi-y-${EK}`);

    const sonuc = await aylikVer(z, 7, y);

    expect(sonuc).toBeNull();
    expect(await siraSayisi([7])).toBe(1);
    expect(await defter('APPLE', y.transactionId)).toEqual({ otx: z.otx, paket: null, paketAni: null, yol: 'webhook' });
  }, 60000);

  it('görülmüş ama paketsiz işlem bu kapıdan YENİ bir sırayla geçer ve paketi bağlanır (bildirimin yolu açık kalır)', async () => {
    const y = islemOf(z.otx, `kapi-y-${EK}`);

    const sonuc = await aylikVer(z, 8, y);

    expect(sonuc).not.toBeNull();
    expect((await defter('APPLE', y.transactionId))!.paket).toBe('MONTHLY_RENEWAL#8·k1');
    // Bağlandıktan sonra kapanır.
    expect(await aylikVer(z, 9, y)).toBeNull();
    expect(await siraSayisi([9])).toBe(0);
  }, 60000);

  it('işlemsiz çağrı (cron · hediye) deftere satır YAZMAZ ve defterden etkilenmez', async () => {
    const once = await defterSayisi();

    const sonuc = await aylikVer(z, 9);

    expect(sonuc).not.toBeNull();
    expect(await defterSayisi()).toBe(once);
  }, 60000);

  it('🔴 EŞZAMANLI: aynı işlem iki ayrı sırayla aynı anda — TEK paket', async () => {
    const w = islemOf(z.otx, `kapi-w-${EK}`);
    const once = await altin(z.userId);

    const sonuclar = await Promise.all([aylikVer(z, 20, w), aylikVer(z, 21, w)]);

    expect(sonuclar.filter(s => s !== null)).toHaveLength(1);
    expect(await siraSayisi([20, 21])).toBe(1);
    expect((await altin(z.userId)) - once).toBe(1500);
  }, 60000);

  it('başka sağlayıcının aynı kimlikli işlemi AYRI işlemdir (kilit sağlayıcı + işlem kimliği)', async () => {
    const kimlik = `kapi-ortak-${EK}`;
    const apple = islemOf(z.otx, kimlik);
    const google: MagazaIslemi = { ...apple, platform: 'GOOGLE' };

    expect(await aylikVer(z, 30, apple)).not.toBeNull();
    expect(await aylikVer(z, 31, google)).not.toBeNull();
    expect(await aylikVer(z, 32, apple)).toBeNull();
    expect(await aylikVer(z, 33, google)).toBeNull();
  }, 60000);
});

describe('defter yazıcıları — satır kuralları', () => {
  const otx = `otx-satir-${EK}`;
  const oku = (kimlik: string) =>
    prisma.subscriptionTransactionLedger.findUnique({
      where: { platform_transactionId: { platform: 'APPLE', transactionId: kimlik } },
    });
  const bagla = (i: MagazaIslemi, reason: SubscriptionGrantReason, monthIndex: number) =>
    prisma.$transaction(tx => islemePaketBagla(tx, i, { reason, monthIndex, tierLevel: 1 }));
  const gorulduYaz = (i: MagazaIslemi) => prisma.$transaction(tx => islemiGorulduYaz(tx, i));

  it('kayıt yokken bağlamak satırı paketiyle doğurur', async () => {
    const i = islemOf(otx, `satir-a-${EK}`, 'purchase');

    await bagla(i, 'UPGRADE', 3);

    const k = await oku(i.transactionId);
    expect(paketiBagli(k)).toBe(true);
    expect({ r: k!.grantReason, s: k!.grantMonthIndex, t: k!.grantTierLevel, yol: k!.source }).toEqual({
      r: 'UPGRADE',
      s: 3,
      t: 1,
      yol: 'purchase',
    });
    expect(k!.grantedAt).toBeInstanceOf(Date);
  }, 60000);

  it('"görüldü" satırı paketsizdir; bağlanınca ilk görülme anı ve yolu DEĞİŞMEZ', async () => {
    const i = islemOf(otx, `satir-b-${EK}`, 'rotation');
    await gorulduYaz(i);
    const gorulen = await oku(i.transactionId);
    expect(paketiBagli(gorulen)).toBe(false);
    expect({ r: gorulen!.grantReason, s: gorulen!.grantMonthIndex, t: gorulen!.grantTierLevel, an: gorulen!.grantedAt }).toEqual({
      r: null,
      s: null,
      t: null,
      an: null,
    });

    await bagla({ ...i, kaynak: 'webhook' }, 'MONTHLY_RENEWAL', 4);

    const bagli = await oku(i.transactionId);
    expect(paketiBagli(bagli)).toBe(true);
    expect({ id: bagli!.id, yol: bagli!.source, seenAt: bagli!.seenAt, r: bagli!.grantReason, s: bagli!.grantMonthIndex }).toEqual({
      id: gorulen!.id,
      yol: 'rotation',
      seenAt: gorulen!.seenAt,
      r: 'MONTHLY_RENEWAL',
      s: 4,
    });
  }, 60000);

  it('🔴 paketi bağlı satırın ÜSTÜNE YAZILMAZ: ikinci bağlama kaydı değiştirmez ve sessiz kalmaz', async () => {
    const i = islemOf(otx, `satir-a-${EK}`, 'purchase');
    const once = await oku(i.transactionId);
    const hata = jest.spyOn(logger, 'error');

    await bagla(i, 'MONTHLY_RENEWAL', 9);

    expect(await oku(i.transactionId)).toEqual(once);
    expect(hata.mock.calls.map(c => c[0])).toContain('subscription.ledger.secondGrantForTransaction');
  }, 60000);

  it('🔴 "görüldü" yazımı var olan satıra DOKUNMAZ: bağlı paket silinmez', async () => {
    const i = islemOf(otx, `satir-a-${EK}`, 'rotation');
    const once = await oku(i.transactionId);

    await gorulduYaz(i);

    expect(await oku(i.transactionId)).toEqual(once);
    expect(await prisma.subscriptionTransactionLedger.count({ where: { transactionId: i.transactionId } })).toBe(1);
  }, 60000);

  it('`islemKaydi` görülmemiş işlem için `null` döner; `paketiBagli(null)` yanlıştır', async () => {
    const k = await prisma.$transaction(tx => islemKaydi(tx, 'APPLE', `satir-yok-${EK}`));
    expect(k).toBeNull();
    expect(paketiBagli(k)).toBe(false);
  }, 60000);
});

describe('satın alma ucu — görülen işlem ve sayaç', () => {
  it('🔴 satırın son işlemi BAŞKA bir yazıcıyla değişse de, bu uçta değerlendirilmiş işlem paket üretmez', async () => {
    const u = await kullanici('baska-yazici');
    const otx = `otx-by-${EK}`;
    await appleSun(u, { kimlik: `by-t1-${EK}`, otx, sebep: 'PURCHASE', bitis: ileride(2) });
    const t2: Islem = { kimlik: `by-t2-${EK}`, otx, sebep: 'RENEWAL', bitis: ileride(30) };
    await appleSun(u, t2);
    // Son işlem bu uçtan GEÇMEDEN değişti (ör. yönetici düzeltmesi): satırın
    // "eski son işlemi deftere geçer" yolu burada hiç koşmaz.
    await prisma.userSubscription.update({
      where: { originalTransactionId: otx },
      data: { latestTransactionId: `by-baska-${EK}` },
    });
    await bitir(otx);

    const yanit = await appleSun(u, { ...t2, bitis: geride(1) });

    expect(yanit.grant ?? null).toBeNull();
    expect(await paketler(u)).toEqual([{ reason: 'FIRST_PURCHASE', monthIndex: 0, tierLevel: 1 }]);
  }, 60000);

  it('🔴 süresi geçmiş abonelikte görülmüş işlem sayaç çapasını OYNATMAZ', async () => {
    const u = await kullanici('capa');
    const otx = `otx-capa-${EK}`;
    const t1: Islem = { kimlik: `capa-t1-${EK}`, otx, sebep: 'PURCHASE', bitis: ileride(2) };
    await appleSun(u, t1);
    await appleSun(u, { kimlik: `capa-t2-${EK}`, otx, sebep: 'RENEWAL', bitis: ileride(30) });
    await bitir(otx);
    expect((await satir(otx)).grantAnchorAt).toBeNull(); // vakum

    await appleSun(u, { ...t1, bitis: geride(31) });

    // Çapa kaysaydı sayaç bugün için verilmemiş bir sıra üretir, cron onu paket diye verirdi.
    expect((await satir(otx)).grantAnchorAt).toBeNull();
    expect(await paketler(u)).toEqual([{ reason: 'FIRST_PURCHASE', monthIndex: 0, tierLevel: 1 }]);
  }, 60000);

  it('🔴 EŞZAMANLI süresi geçmiş dönüş: aynı YENİ ödeme dört kez — TEK aylık paket, sayaç BİR kez ilerler', async () => {
    const u = await kullanici('yaris-donus');
    const otx = `otx-yd-${EK}`;
    await appleSun(u, { kimlik: `yd-t1-${EK}`, otx, sebep: 'PURCHASE', bitis: ileride(2) });
    await bitir(otx);
    const t2 = {
      success: true,
      isValid: true,
      transactionId: `yd-t2-${EK}`,
      originalTransactionId: otx,
      productId: URUN.apple,
      transactionReason: 'PURCHASE',
      expiresAtMs: ileride(30).getTime(),
      isTest: true,
    };
    jest.spyOn(storeProviderService, 'validate').mockResolvedValue(t2);

    const sonuclar = await Promise.allSettled(
      [1, 2, 3, 4].map(() =>
        ctxIle(u, () =>
          purchaseSubscription({ storeProductId: URUN.apple, receipt: `tx:${t2.transactionId}`, provider: 'APPLE' }),
        ),
      ),
    );

    expect(sonuclar.filter(s => s.status === 'rejected').map(s => String((s as PromiseRejectedResult).reason))).toEqual([]);
    expect(await paketler(u)).toEqual([
      { reason: 'FIRST_PURCHASE', monthIndex: 0, tierLevel: 1 },
      { reason: 'MONTHLY_RENEWAL', monthIndex: 1, tierLevel: 1 },
    ]);
    // Sayaç bugün tam verilen sırayı üretir (1); iki kez ilerleseydi 2 üretir,
    // cron da o "verilmemiş" sırayı paket diye verirdi.
    expect(computeMonthIndex(grantAnchorOf(await satir(otx)), new Date())).toBe(1);
    await processMonthlySubscriptionGrants();
    expect(await altin(u)).toBe(3000);
  }, 60000);
});

describe('bildirim yolu — cron önce koştuysa', () => {
  it('🔴 o ayın paketini cron verdiyse bildirim işlemi "görüldü" yazar; satın alma ucu sonradan paket üretmez', async () => {
    const u = await kullanici('cron-once');
    const otx = `otx-co-${EK}`;
    await appleSun(u, { kimlik: `co-t1-${EK}`, otx, sebep: 'PURCHASE', bitis: ileride(2) });
    await birAyEskit(otx);
    // Cron yenilemeden ÖNCE koştu: o ayın paketi işlem kimliği olmadan verildi.
    await prisma.userSubscription.update({ where: { originalTransactionId: otx }, data: { expiresAt: ileride(1) } });
    await processMonthlySubscriptionGrants();
    const teslimEdilen = await paketler(u);
    expect(teslimEdilen.map(p => `${p.reason}#${p.monthIndex}`)).toEqual(['FIRST_PURCHASE#0', 'MONTHLY_RENEWAL#1']); // vakum

    // Sonra Apple yeniledi ve bildirdi; istemci bu işlemi hiç sunmadı.
    const t2 = `co-t2-${EK}`;
    await appleYenilemeBildirimi({ otx, kimlik: t2, odemeAni: new Date(), bitis: ileride(30) });
    expect(await paketler(u)).toEqual(teslimEdilen); // bildirim ikinci paketi vermedi
    expect(await defter('APPLE', t2)).toEqual({ otx, paket: null, paketAni: null, yol: 'webhook' });

    await bitir(otx);
    await appleSun(u, { kimlik: t2, otx, sebep: 'RENEWAL', bitis: geride(1) });

    expect(await paketler(u)).toEqual(teslimEdilen);
    expect(await altin(u)).toBe(3000);
  }, 60000);
});

describe('geri yükleme ucu — defter', () => {
  it('🔴 geri yükleme satırın ESKİ son işlemini deftere yazar (defterden önce doğmuş satır)', async () => {
    const u = await kullanici('g-eski');
    const otx = `otx-ge-${EK}`;
    const eski: GoogleIslem = { kimlik: `ge-eski-${EK}`, otx };
    await prisma.userSubscription.create({
      data: {
        userId: u,
        subscriptionPlanId: planId,
        storeProductId: urunId,
        originalTransactionId: otx,
        latestTransactionId: eski.kimlik,
        platform: 'GOOGLE',
        status: 'ACTIVE',
        expiresAt: ileride(20),
      },
    });

    await googleGeriYukle(u, { kimlik: `ge-yeni-${EK}`, otx });

    expect(await defter('GOOGLE', eski.kimlik)).toEqual({ otx, paket: null, paketAni: null, yol: 'rotation' });
    // Satırın paketi yoktu: geri yükleme onu TESLİM eder (6.34) ve geri yüklenen işleme bağlar.
    expect(await defter('GOOGLE', `ge-yeni-${EK}`)).toEqual({
      otx,
      paket: 'FIRST_PURCHASE#0·k1',
      paketAni: 'var',
      yol: 'restore',
    });

    await bitir(otx);
    await googleSun(u, eski);

    expect(await paketler(u)).toEqual([{ reason: 'FIRST_PURCHASE', monthIndex: 0, tierLevel: 1 }]);
  }, 60000);

  it('🔴 arşiv kapısından paketsiz geçen işlem de deftere düşer; satın alma ucundan sunulunca paket üretmez', async () => {
    // Defterden ÖNCE silinmiş bir hesabın arşivi: ilk paket verilmişti, işlemin defter kaydı yok.
    const otx = `otx-ga-${EK}`;
    const j1: GoogleIslem = { kimlik: `ga-j1-${EK}`, otx };
    await prisma.subscriptionArchive.create({
      data: {
        originalTransactionId: otx,
        latestTransactionId: j1.kimlik,
        platform: 'GOOGLE',
        subscriptionPlanId: planId,
        tierLevel: 1,
        status: 'ACTIVE',
        startsAt: geride(10),
        expiresAt: ileride(20),
        isAutoRenewing: true,
        firstPurchaseGrantedAt: geride(10),
        reason: 'account_deleted',
      },
    });
    const u = await kullanici('g-arsiv');

    await googleGeriYukle(u, j1);

    expect(await paketler(u)).toEqual([]); // #382: ilk paket ikinci kez verilmez
    expect(await defter('GOOGLE', j1.kimlik)).toEqual({ otx, paket: null, paketAni: null, yol: 'restore' });

    // Satırın son işlemi bu uçlardan GEÇMEDEN değişir (ör. yönetici düzeltmesi:
    // "eski son işlem deftere geçer" yolu koşmaz), abonelik biter ve j1 satın
    // alma ucundan sunulur. Onu tanıtan tek kayıt arşiv kapısının yazdığıdır.
    await prisma.userSubscription.update({
      where: { originalTransactionId: otx },
      data: { latestTransactionId: `ga-baska-${EK}` },
    });
    await bitir(otx);
    await googleSun(u, j1);

    expect(await paketler(u)).toEqual([]);
    expect(await altin(u)).toBe(0);
  }, 60000);
});

describe('kişisiz ve kalıcı', () => {
  it('🔴 hesap silinince defter satırları YAŞAR ve hiçbir alanında hesap kimliği yoktur', async () => {
    const u = await kullanici('silinen');
    const otx = `otx-sil-${EK}`;
    await appleSun(u, { kimlik: `sil-t1-${EK}`, otx, sebep: 'PURCHASE', bitis: ileride(2) });
    await appleSun(u, { kimlik: `sil-t2-${EK}`, otx, sebep: 'RENEWAL', bitis: ileride(30) });

    await ctxIle(u, () => deleteUser(u));

    expect(await prisma.user.count({ where: { id: u } })).toBe(0); // vakum: hesap gerçekten gitti
    expect(await prisma.subscriptionGrantLog.count({ where: { userId: u } })).toBe(0); // paket defteri cascade ile gitti
    const kalan = await prisma.subscriptionTransactionLedger.findMany({
      where: { originalTransactionId: otx },
      orderBy: { seenAt: 'asc' },
    });
    expect(kalan.map(k => [k.transactionId, k.grantReason])).toEqual([
      [`sil-t1-${EK}`, 'FIRST_PURCHASE'],
      [`sil-t2-${EK}`, null],
    ]);
    expect(JSON.stringify(kalan)).not.toContain(u);
  }, 60000);

  it('🔴 abonelik başka hesaba DEVREDİLSE de eski sahibin işlemleri yeni sahibe paket üretmez; yeni ödeme paketini alır', async () => {
    const a = await kullanici('devir-a');
    const b = await kullanici('devir-b');
    const otx = `otx-devir-${EK}`;
    const t1: Islem = { kimlik: `devir-t1-${EK}`, otx, sebep: 'PURCHASE', bitis: ileride(30) };
    await appleSun(a, t1);

    // B aynı mağaza hesabıyla YENİ ödeme yapar: jeton B'yi gösterir, satır B'ye geçer (21.301).
    const yeni = await appleSun(b, {
      kimlik: `devir-t2-${EK}`,
      otx,
      sebep: 'PURCHASE',
      bitis: ileride(30),
      jeton: hesapJetonu(b),
    });
    expect((await satir(otx)).userId).toBe(b); // vakum: devir gerçekleşti
    expect(yeni.grant ?? null).not.toBeNull();
    // #534 B — aboneliğin grant defteri satırla birlikte B'ye geçer: A'nın
    // ilk paketinin kaydı artık B'nin kimliğinde (içerik A'da kaldı; Gold
    // yalnız B'nin kendi ödemesinin paketi).
    const devir = [
      { reason: 'FIRST_PURCHASE', monthIndex: 0, tierLevel: 1 },
      { reason: 'MONTHLY_RENEWAL', monthIndex: 1, tierLevel: 1 },
    ];
    expect(await paketler(b)).toEqual(devir);
    expect(await paketler(a)).toEqual([]);

    // B, A'nın eski işlemini sunar.
    await appleSun(b, t1);

    expect(await paketler(b)).toEqual(devir);
    expect(await altin(b)).toBe(1500);
  }, 60000);
});
