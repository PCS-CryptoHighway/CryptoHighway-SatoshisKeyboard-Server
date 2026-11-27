/**
 * #533 [para] · BİR MAĞAZA İŞLEM KİMLİĞİ EN ÇOK BİR PAKET ÜRETİR
 *
 * ═══ KUSUR (sk-orkestra #533; kaynak #382 yan bulgusu, ölçüm `df0f9ff1`) ═══
 * Abonelik doğrulaması ESKİ işlemi yeniden kabul ediyor ve tekrar kapısı
 * yalnız SON işlem kimliğine bakıyor
 * (`subscription-purchase.service.ts` `existing.latestTransactionId ===
 * validationResult.transactionId`). Paketin kilidi ise ödemenin kimliği değil
 * bir SAYAÇ: yükseltme paketi `(abonelik, UPGRADE, sonSıra + 1)`, süresi geçmiş
 * dönüş paketi `(abonelik, MONTHLY_RENEWAL, sonSıra + 1)` anahtarıyla yazılır.
 * Sayaç her sunumda bir ilerlediği için AYNI işlem her sunulduğunda yeni bir
 * anahtar, yani yeni bir paket doğar:
 *     T_alt → T_üst → T_alt → T_üst …   her turda yeni UPGRADE paketi
 *     T1 → T2 → T1 → T2 …               her turda yeni MONTHLY_RENEWAL paketi
 * Hesap silmeye gerek yok; oyuncunun KENDİ iki eski işlemi yeter. Gold'un
 * nakit fiyatı var; yeniden üretilebilen paket bedava merdivendir.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 *  «Bir mağaza işlem kimliği en çok BİR paket üretir.» Hangi yoldan (satın
 *  alma ucu · geri yükleme ucu · Apple yenileme bildirimi), hangi sırayla,
 *  kaç kez, hangi hesaptan sunulursa sunulsun. Kodun kendi sözleşmesinin
 *  («paket sayısı = ödeme sayısı», `grant/month-index.ts`) işlem kimliğine
 *  bağlanmış hâlidir; emsal DERSLER KARAR 183 (a) · KARAR 129.
 *  Karşı yön de çivili: YENİ bir ödemenin paketi kaybolmaz (KARAR 19 b · c).
 *
 * ═══ ÖLÇÜM YOLU ══════════════════════════════════════════════════════════
 * Servis düzeyi, izole DB. Sağlayıcı doğrulaması taklit edilir
 * (`storeProviderService.validate` casusu): Apple'ın imzalı yükte verdiği
 * alanlar (`transactionId` · `originalTransactionId` · `transactionReason` ·
 * `expiresDate`) aynen kurulur — gerçek Apple eski bir işlemi de «geçerli»
 * döndürür (`apple.adapter.ts` `revocationDate` / `isUpgraded` okumaz).
 * Yenileme bildirimi gerçek yoldan girer (`processAppleWebhook`); yalnız imza
 * doğrulaması taklit edilir. Cron gerçek işle koşar.
 *
 * ⚠ Google: bugünkü gerçek adaptör aynı zincirde ayrı işlem kimliği DÖNDÜRMEZ
 * (`google.adapter.ts` `transactionId: data.orderId || purchaseToken`,
 * `originalTransactionId` yok). Geri yükleme ucu burada iki soruyla ölçülür:
 * (G1) uç tek başına paketi çoğaltıyor mu, (G2) geri yüklemenin teslim ettiği
 * işlem öteki uçtan yeniden paket üretiyor mu. G2 sağlayıcı zincir kimliği
 * verdiğinde erişilir; ölçüm taklit doğrulamayladır.
 */
import { NotificationTypeV2 } from '@apple/app-store-server-library';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { setSecureContext } from '../../src/core/config/context';
import { deleteUser } from '../../src/features/user/user.service';
import { purchaseSubscription } from '../../src/features/subscription/subscription-purchase.service';
import { restoreSubscription } from '../../src/features/subscription/subscription-restore.service';
import { processAppleWebhook } from '../../src/features/subscription/subscription.service';
import { processMonthlySubscriptionGrants } from '../../src/jobs/subscription-monthly-grant.job';
import { TIER_GRANTS } from '../../src/features/subscription/grant/tier-grant.config';
import {
  addMonthsUTC,
  computeMonthIndex,
  grantAnchorOf,
} from '../../src/features/subscription/grant/month-index';
import storeProviderService from '../../src/features/store-provider';
import * as jwsDogrulayici from '../../src/features/store-provider/apple.jws-verifier';
import * as bildirim from '../../src/features/notification/notification.service';

const EK = `i533${Date.now()}`;
const GUN_MS = 86_400_000;

/** İki kademe: yükseltme yönü ancak iki ayrı kademeyle ölçülür. */
const ALT = { apple: `test.alt.${EK}`, google: `test.alt.${EK}.g`, tier: 1 } as const;
const UST = { apple: `test.ust.${EK}`, google: `test.ust.${EK}.g`, tier: 2 } as const;
type Urun = typeof ALT | typeof UST;

// Paket içerikleri config'ten okunur; eşikler aşağıda LİTERAL de iddia edilir.
const ALT_ILK = TIER_GRANTS[1].firstGrant.gold;
const ALT_AYLIK = TIER_GRANTS[1].monthly.gold;
const UST_ILK = TIER_GRANTS[2].firstGrant.gold;

type Paket = { reason: string; monthIndex: number; tierLevel: number };
type Yanit = { id: string; status: string; grant?: unknown };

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

/** Mağaza işlemi: Apple'ın imzalı yükte verdiği alanlar. */
type Islem = {
  /** `transactionId` */
  kimlik: string;
  /** `originalTransactionId` — aboneliğin kimliği */
  otx: string;
  urun: Urun;
  /** `transactionReason` */
  sebep: 'PURCHASE' | 'RENEWAL';
  /** `expiresDate` — bu işlemin satın aldığı dönemin sonu */
  bitis: Date;
};

const appleDogrulamasi = (i: Islem) => ({
  success: true,
  isValid: true,
  transactionId: i.kimlik,
  originalTransactionId: i.otx,
  productId: i.urun.apple,
  transactionReason: i.sebep,
  expiresAtMs: i.bitis.getTime(),
  isTest: true,
});

/** `/subscriptions/purchase` (Apple): oyuncu bir işlemi sunar. */
const appleSun = (userId: string, i: Islem) => {
  jest.spyOn(storeProviderService, 'validate').mockResolvedValueOnce(appleDogrulamasi(i));
  return ctxIle(userId, () =>
    purchaseSubscription({ storeProductId: i.urun.apple, receipt: `tx:${i.kimlik}`, provider: 'APPLE' }),
  ) as Promise<Yanit>;
};

/** Google işlemi: adaptörün verdiği alanlar (sebep ve bitiş YOK). */
type GoogleIslem = { kimlik: string; otx: string; urun: Urun };

const googleDogrulamasi = (i: GoogleIslem) => ({
  success: true,
  isValid: true,
  transactionId: i.kimlik,
  originalTransactionId: i.otx,
  productId: i.urun.google,
  isTest: true,
});

/** `/subscriptions/restore` (Google): oyuncu bir jetonu geri yükler. */
const googleGeriYukle = (userId: string, i: GoogleIslem) => {
  jest.spyOn(storeProviderService, 'validate').mockResolvedValueOnce(googleDogrulamasi(i));
  return ctxIle(userId, () =>
    restoreSubscription({ purchaseToken: `tx:${i.kimlik}`, productId: i.urun.google }),
  ) as Promise<Yanit>;
};

/** `/subscriptions/purchase` (Google): aynı uç, öteki sağlayıcı. */
const googleSun = (userId: string, i: GoogleIslem) => {
  jest.spyOn(storeProviderService, 'validate').mockResolvedValueOnce(googleDogrulamasi(i));
  return ctxIle(userId, () =>
    purchaseSubscription({ storeProductId: i.urun.google, receipt: `tx:${i.kimlik}`, provider: 'GOOGLE' }),
  ) as Promise<Yanit>;
};

/**
 * Apple `DID_RENEW` bildirimi — gerçek giriş (`processAppleWebhook`); yalnız
 * imza doğrulaması taklit edilir. Aylık paketi yenilemeye bu yol verir.
 */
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

/** Abonelik bitti: Apple'ın EXPIRED bildirimi (Google'da tür 13) satırı bu hâlde bırakır. */
const bitir = (otx: string) =>
  prisma.userSubscription.update({
    where: { originalTransactionId: otx },
    data: { status: 'EXPIRED', expiresAt: geride(1), isAutoRenewing: false },
  });

/** Abonelik bir aydan iki gün önce başlamış olsun: sayaç bugün sıra 1 üretir. */
async function birAyEskit(otx: string): Promise<void> {
  const baslangic = new Date(addMonthsUTC(new Date(), -1).getTime() - 2 * GUN_MS);
  await prisma.userSubscription.update({
    where: { originalTransactionId: otx },
    data: { startsAt: baslangic },
  });
  expect(computeMonthIndex(baslangic, new Date())).toBe(1); // vakum: kurulum gerçekten sıra 1
}

beforeAll(async () => {
  await resetDatabase();

  // Grant'ın dokunduğu her itemCode gerçek bir Item satırı ister; kodlar
  // config'ten TÜRETİLİR (emsal `grant-summary.test.ts`).
  const kodlar = new Set<string>(['GOLD', 'REFINEMENT_BOOST_SCROLL', 'REFINEMENT_COPY_SCROLL']);
  for (const t of [1, 2] as const) {
    for (const p of [TIER_GRANTS[t].firstGrant, TIER_GRANTS[t].monthly]) {
      for (const s of [...p.equipment, ...p.masters]) kodlar.add(s.itemCode);
    }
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
  for (const u of [ALT, UST]) {
    const urun = await prisma.storeProduct.create({
      data: {
        appleProductId: u.apple,
        googleProductId: u.google,
        productType: 'SUBSCRIPTION',
        priceTier: 'test',
        defaultPrice: 0.99,
      },
    });
    await prisma.subscriptionPlan.create({
      data: {
        storeProductId: urun.id,
        name: `plan-${u.apple}`,
        duration: 'MONTHLY',
        tierLevel: u.tier,
        roleToAssignId: rol.id,
      },
    });
  }
}, 120000);

// Bildirim servisi gözetlenir, gerçek gönderim yapılmaz (emsal
// `silinen-hesap-abonelik-arsivi.test.ts`): yanıttan sonra süren yazım
// `$disconnect`e yetişmezse süiti düşürür.
beforeEach(() => {
  jest.spyOn(bildirim, 'sendNotification').mockResolvedValue(undefined);
});
afterEach(() => jest.restoreAllMocks());

afterAll(async () => {
  await prisma.$disconnect();
});

describe('VAKUM — zemin ve eşikler', () => {
  it('paket içerikleri sıfır değil ve iki kademe ayrışıyor (yoksa "paket artmadı" boşluğa bakar)', () => {
    expect({ ALT_ILK, ALT_AYLIK, UST_ILK }).toEqual({ ALT_ILK: 1500, ALT_AYLIK: 1500, UST_ILK: 4000 });
  });

  it('iki plan gerçekten kuruldu', async () => {
    const planlar = await prisma.subscriptionPlan.findMany({
      where: { name: { endsWith: EK } },
      select: { tierLevel: true },
      orderBy: { tierLevel: 'asc' },
    });
    expect(planlar.map(p => p.tierLevel)).toEqual([1, 2]);
  });
});

describe('#533 · Apple satın alma ucu: kendi iki işlemini dönüşümlü sunan hesap', () => {
  it('🔴 H1 · alt plan işlemi ↔ üst plan işlemi: her turda YENİ yükseltme paketi çıkmaz', async () => {
    const u = await kullanici('h1');
    const otx = `otx-h1-${EK}`;
    const tAlt: Islem = { kimlik: `h1-alt-${EK}`, otx, urun: ALT, sebep: 'PURCHASE', bitis: ileride(30) };
    const tUst: Islem = { kimlik: `h1-ust-${EK}`, otx, urun: UST, sebep: 'PURCHASE', bitis: ileride(30) };

    await appleSun(u, tAlt);
    await appleSun(u, tUst);
    // Vakum: iki GERÇEK ödemenin iki paketi teslim edildi.
    const ilkTur = await paketler(u);
    expect(ilkTur).toEqual([
      { reason: 'FIRST_PURCHASE', monthIndex: 0, tierLevel: 1 },
      { reason: 'UPGRADE', monthIndex: 1, tierLevel: 2 },
    ]);
    expect(await altin(u)).toBe(5500);

    // Aynı iki işlem, yeni ödeme yok.
    const yanitlar: Yanit[] = [];
    for (let tur = 0; tur < 3; tur++) {
      yanitlar.push(await appleSun(u, tAlt));
      yanitlar.push(await appleSun(u, tUst));
    }

    expect(await paketler(u)).toEqual(ilkTur);
    expect(await altin(u)).toBe(5500);
    // Teslim töreni de çıkmaz: yanıt paket özeti taşımaz.
    expect(yanitlar.map(y => y.grant ?? null)).toEqual([null, null, null, null, null, null]);
  }, 120000);

  it('🔴 H2 · aynı plan, T1 (PURCHASE) ↔ T2 (RENEWAL): her turda YENİ aylık paket çıkmaz', async () => {
    const u = await kullanici('h2');
    const otx = `otx-h2-${EK}`;
    const t1: Islem = { kimlik: `h2-t1-${EK}`, otx, urun: ALT, sebep: 'PURCHASE', bitis: ileride(30) };
    const t2: Islem = { kimlik: `h2-t2-${EK}`, otx, urun: ALT, sebep: 'RENEWAL', bitis: ileride(60) };

    await appleSun(u, t1);
    await appleSun(u, t2);
    const once = await paketler(u);
    expect(once).toEqual([{ reason: 'FIRST_PURCHASE', monthIndex: 0, tierLevel: 1 }]);

    await appleSun(u, t1);
    await appleSun(u, t2);
    await appleSun(u, t1);
    await appleSun(u, t2);
    await appleSun(u, t1);

    expect(await paketler(u)).toEqual(once);
    expect(await altin(u)).toBe(1500);
  }, 120000);

  it('🔴 BİTMİŞ ABONELİK · paketi teslim edilmiş iki eski işlem dönüşümlü sunulur: aylık paket çıkmaz', async () => {
    const u = await kullanici('bitmis');
    const otx = `otx-bitmis-${EK}`;
    const t1: Islem = { kimlik: `bitmis-t1-${EK}`, otx, urun: ALT, sebep: 'PURCHASE', bitis: ileride(2) };
    const t2: Islem = { kimlik: `bitmis-t2-${EK}`, otx, urun: ALT, sebep: 'RENEWAL', bitis: ileride(30) };

    await appleSun(u, t1); // 1. ödeme → ilk paket
    await birAyEskit(otx);
    await appleSun(u, t2); // 2. ödeme (yenileme) istemciden de geldi: bu yoldan paket üretmez
    await processMonthlySubscriptionGrants(); // 2. ödemenin paketini cron verdi
    const teslimEdilen = await paketler(u);
    expect(teslimEdilen).toEqual([
      { reason: 'FIRST_PURCHASE', monthIndex: 0, tierLevel: 1 },
      { reason: 'MONTHLY_RENEWAL', monthIndex: 1, tierLevel: 1 },
    ]);

    // Oyuncu ödemeyi bıraktı; abonelik bitti. İki işlemin de dönemi geçmişte.
    await bitir(otx);
    const eskiT1: Islem = { ...t1, bitis: geride(31) };
    const eskiT2: Islem = { ...t2, bitis: geride(1) };
    for (let tur = 0; tur < 2; tur++) {
      await appleSun(u, eskiT1);
      await appleSun(u, eskiT2);
    }

    // İki ödeme, iki paket — sunum sayısı değil ödeme sayısı.
    expect(await paketler(u)).toEqual(teslimEdilen);
    expect(await altin(u)).toBe(3000);
  }, 120000);

  it('🔴 ALT PLANA DÜŞMÜŞ ABONELİK · üst planın eski YENİLEME işlemi yeniden sunulur: yükseltme paketi çıkmaz', async () => {
    const u = await kullanici('dusmus');
    const otx = `otx-dusmus-${EK}`;
    // Üst planla başladı (1. ödeme), üst planda yeniledi (2. ödeme), dönem
    // sonunda alt plana düştü (3. ödeme). Yenilemelerin aylık paketini
    // bildirim / cron verir; satın alma ucundan paket çıkmaz.
    await appleSun(u, { kimlik: `dusmus-t1-${EK}`, otx, urun: UST, sebep: 'PURCHASE', bitis: ileride(2) });
    const ustYenileme: Islem = { kimlik: `dusmus-t2-${EK}`, otx, urun: UST, sebep: 'RENEWAL', bitis: ileride(30) };
    const altYenileme: Islem = { kimlik: `dusmus-t3-${EK}`, otx, urun: ALT, sebep: 'RENEWAL', bitis: ileride(60) };
    await appleSun(u, ustYenileme);
    await appleSun(u, altYenileme);
    const once = await paketler(u);
    expect(once).toEqual([{ reason: 'FIRST_PURCHASE', monthIndex: 0, tierLevel: 2 }]); // vakum

    // Satır alt planda; üst planın eski yenilemesi "alttan üste geçiş" gibi görünür.
    await appleSun(u, ustYenileme);
    await appleSun(u, altYenileme);
    await appleSun(u, ustYenileme);

    expect(await paketler(u)).toEqual(once);
    expect(await altin(u)).toBe(4000);
  }, 120000);

  it('🔴 DEFTERDEN ÖNCE DOĞMUŞ SATIR · eski "son işlem" araya yenisi girdikten sonra yeniden sunulur: paket çıkmaz', async () => {
    // Satır bu kapıdan önce doğmuş (ya da başka bir yazıcıdan gelmiş) olsun:
    // son işlemi var, o işlemin hiçbir kaydı yok.
    const u = await kullanici('eski-satir');
    const otx = `otx-eski-${EK}`;
    const plan = await prisma.subscriptionPlan.findFirstOrThrow({ where: { name: `plan-${ALT.apple}` } });
    await prisma.userSubscription.create({
      data: {
        userId: u,
        subscriptionPlanId: plan.id,
        storeProductId: plan.storeProductId,
        originalTransactionId: otx,
        latestTransactionId: `eski-son-${EK}`,
        platform: 'APPLE',
        status: 'ACTIVE',
        expiresAt: ileride(20),
      },
    });
    const eskiSon: Islem = { kimlik: `eski-son-${EK}`, otx, urun: ALT, sebep: 'PURCHASE', bitis: ileride(20) };
    const yenileme: Islem = { kimlik: `eski-yeni-${EK}`, otx, urun: ALT, sebep: 'RENEWAL', bitis: ileride(50) };

    await appleSun(u, yenileme); // yenileme: paket bu yoldan çıkmaz, son işlem artık bu
    expect(await paketler(u)).toEqual([]);

    await appleSun(u, eskiSon); // satırın ESKİ son işlemi: zaten işlenmişti
    await appleSun(u, yenileme);
    await appleSun(u, eskiSon);

    expect(await paketler(u)).toEqual([]);
    expect(await altin(u)).toBe(0);
  }, 120000);

  it('🔴 EŞZAMANLI · aynı yeni işlem aynı anda dört kez sunulur: TEK paket', async () => {
    const u = await kullanici('yaris');
    const otx = `otx-yaris-${EK}`;
    await appleSun(u, { kimlik: `yaris-alt-${EK}`, otx, urun: ALT, sebep: 'PURCHASE', bitis: ileride(30) });
    const tUst: Islem = { kimlik: `yaris-ust-${EK}`, otx, urun: UST, sebep: 'PURCHASE', bitis: ileride(30) };

    jest.spyOn(storeProviderService, 'validate').mockResolvedValue(appleDogrulamasi(tUst));
    const sonuclar = await Promise.allSettled(
      [1, 2, 3, 4].map(() =>
        ctxIle(u, () =>
          purchaseSubscription({ storeProductId: UST.apple, receipt: `tx:${tUst.kimlik}`, provider: 'APPLE' }),
        ),
      ),
    );

    // Hiçbiri düşmez (ödenmiş işlem 5xx almaz) ve yükseltme paketi BİR kez yazılır.
    expect(sonuclar.filter(s => s.status === 'rejected').map(s => String((s as PromiseRejectedResult).reason))).toEqual([]);
    expect(await paketler(u)).toEqual([
      { reason: 'FIRST_PURCHASE', monthIndex: 0, tierLevel: 1 },
      { reason: 'UPGRADE', monthIndex: 1, tierLevel: 2 },
    ]);
    expect(await altin(u)).toBe(5500);
    const paketliYanit = sonuclar.filter(
      s => s.status === 'fulfilled' && (s.value as Yanit).grant != null,
    );
    expect(paketliYanit).toHaveLength(1);
  }, 120000);
});

describe('#533 · Apple yenileme bildirimi ↔ satın alma ucu: tek ödeme iki yoldan iki paket almaz', () => {
  it('🔴 bildirimin teslim ettiği yenileme, abonelik bitince satın alma ucunda yeniden sunulur: paket çıkmaz', async () => {
    const u = await kullanici('bildirim-once');
    const otx = `otx-bo-${EK}`;
    const t1: Islem = { kimlik: `bo-t1-${EK}`, otx, urun: ALT, sebep: 'PURCHASE', bitis: ileride(2) };
    await appleSun(u, t1);
    await birAyEskit(otx);

    // 2. ödeme: Apple yeniledi ve BİLDİRDİ; uygulama kapalıydı, istemci sunmadı.
    const t2Kimlik = `bo-t2-${EK}`;
    await appleYenilemeBildirimi({ otx, kimlik: t2Kimlik, odemeAni: new Date(), bitis: ileride(30) });
    const teslimEdilen = await paketler(u);
    expect(teslimEdilen).toEqual([
      { reason: 'FIRST_PURCHASE', monthIndex: 0, tierLevel: 1 },
      { reason: 'MONTHLY_RENEWAL', monthIndex: 1, tierLevel: 1 },
    ]);

    await bitir(otx);
    await appleSun(u, { kimlik: t2Kimlik, otx, urun: ALT, sebep: 'RENEWAL', bitis: geride(1) });
    await appleSun(u, { ...t1, bitis: geride(31) });
    await appleSun(u, { kimlik: t2Kimlik, otx, urun: ALT, sebep: 'RENEWAL', bitis: geride(1) });

    expect(await paketler(u)).toEqual(teslimEdilen);
    expect(await altin(u)).toBe(3000);
  }, 120000);

  it('🔴 süresi geçmiş dönüş ödemesini önce istemci sunar, bildirim sonra gelir: TEK paket', async () => {
    const u = await kullanici('istemci-once');
    const otx = `otx-io-${EK}`;
    await appleSun(u, { kimlik: `io-t1-${EK}`, otx, urun: ALT, sebep: 'PURCHASE', bitis: ileride(2) });
    await bitir(otx);

    // Apple ödemeyi kurtardı (yenileme işlemi). İstemci onu bildirimden ÖNCE sunuyor.
    const t3: Islem = { kimlik: `io-t3-${EK}`, otx, urun: ALT, sebep: 'RENEWAL', bitis: ileride(29) };
    const yanit = await appleSun(u, t3);
    expect(yanit.grant ?? null).not.toBeNull(); // vakum: ödemenin paketi teslim edildi
    const teslimEdilen = await paketler(u);
    expect(teslimEdilen).toEqual([
      { reason: 'FIRST_PURCHASE', monthIndex: 0, tierLevel: 1 },
      { reason: 'MONTHLY_RENEWAL', monthIndex: 1, tierLevel: 1 },
    ]);

    // Bildirim gecikmeli geliyor; Apple'ın ödeme anı istemcinin sunumundan
    // birkaç gün önce. Sayaç o an için BAŞKA bir sıra üretir (vakum aşağıda):
    // sıra kilidi bu ikinci teslimi tutamaz, işlem kimliği tutar.
    const capa = grantAnchorOf(await satir(otx));
    const odemeAni = [1, 2, 3, 4, 5]
      .map(gun => geride(gun))
      .find(an => computeMonthIndex(capa, an) === 0);
    expect(odemeAni).toBeDefined();
    await appleYenilemeBildirimi({ otx, kimlik: t3.kimlik, odemeAni: odemeAni!, bitis: t3.bitis });

    expect(await paketler(u)).toEqual(teslimEdilen);
    expect(await altin(u)).toBe(3000);
  }, 120000);
});

describe('#533 · silinen hesabın eski işlemi yeni hesapta paket üretmez (#382 arşiv yolu)', () => {
  it('🔴 abonelik bitmiş, hesap silinmiş; yeni hesap silinen hesabın SON OLMAYAN eski işlemini sunar: paket çıkmaz', async () => {
    const a = await kullanici('arsiv-a');
    const otx = `otx-arsiv-${EK}`;
    const t1: Islem = { kimlik: `arsiv-t1-${EK}`, otx, urun: ALT, sebep: 'PURCHASE', bitis: ileride(2) };
    const t2: Islem = { kimlik: `arsiv-t2-${EK}`, otx, urun: ALT, sebep: 'RENEWAL', bitis: ileride(30) };
    await appleSun(a, t1);
    await appleSun(a, t2);
    expect(await paketler(a)).toEqual([{ reason: 'FIRST_PURCHASE', monthIndex: 0, tierLevel: 1 }]); // vakum
    await bitir(otx);
    await ctxIle(a, () => deleteUser(a));
    expect(await prisma.userSubscription.count({ where: { originalTransactionId: otx } })).toBe(0); // vakum

    // Aynı mağaza hesabı, yeni oyun hesabı; sunulan işlem arşivdeki SON işlem değil.
    const b = await kullanici('arsiv-b');
    await appleSun(b, { ...t1, bitis: geride(31) });
    await appleSun(b, { ...t2, bitis: geride(1) });
    await appleSun(b, { ...t1, bitis: geride(31) });

    expect(await paketler(b)).toEqual([]);
    expect(await altin(b)).toBe(0);
  }, 120000);
});

describe('#533 · Google geri yükleme ucu', () => {
  const otx = `otx-g-${EK}`;
  const j1: GoogleIslem = { kimlik: `g-j1-${EK}`, otx, urun: ALT };
  const j2: GoogleIslem = { kimlik: `g-j2-${EK}`, otx, urun: ALT };
  let u = '';

  it('G1 · uç tek başına: iki işlem dönüşümlü geri yüklenir, ilk paket BİR kez', async () => {
    u = await kullanici('google');

    await googleGeriYukle(u, j1);
    expect(await paketler(u)).toEqual([{ reason: 'FIRST_PURCHASE', monthIndex: 0, tierLevel: 1 }]); // vakum
    await googleGeriYukle(u, j2);
    await googleGeriYukle(u, j1);
    await googleGeriYukle(u, j2);

    expect(await paketler(u)).toEqual([{ reason: 'FIRST_PURCHASE', monthIndex: 0, tierLevel: 1 }]);
    expect(await altin(u)).toBe(1500);
  }, 120000);

  it('🔴 G2 · geri yüklemenin paketini teslim ettiği işlem, abonelik bitince satın alma ucundan sunulur: paket çıkmaz', async () => {
    expect((await satir(otx)).latestTransactionId).toBe(j2.kimlik); // vakum: son işlem j2, j1 "eski"
    await bitir(otx);

    await googleSun(u, j1);

    expect(await paketler(u)).toEqual([{ reason: 'FIRST_PURCHASE', monthIndex: 0, tierLevel: 1 }]);
    expect(await altin(u)).toBe(1500);
  }, 120000);
});

describe('#533 · karşı iddia: YENİ ödemenin paketi kaybolmaz (ödenen teslim edilir)', () => {
  const ikiYukseltme: Paket[] = [
    { reason: 'FIRST_PURCHASE', monthIndex: 0, tierLevel: 1 },
    { reason: 'UPGRADE', monthIndex: 1, tierLevel: 2 },
    { reason: 'UPGRADE', monthIndex: 2, tierLevel: 2 },
  ];

  /** alt al → üste yükselt → (istenirse eski iki işlemi yeniden sun) → dönem sonu alta düş → YENİ ödemeyle yükselt */
  async function ikinciYukseltme(ad: string, eskileriYenidenSun: boolean) {
    const u = await kullanici(ad);
    const otx = `otx-${ad}-${EK}`;
    const tAlt: Islem = { kimlik: `${ad}-alt-${EK}`, otx, urun: ALT, sebep: 'PURCHASE', bitis: ileride(30) };
    const tUst: Islem = { kimlik: `${ad}-ust-${EK}`, otx, urun: UST, sebep: 'PURCHASE', bitis: ileride(30) };
    await appleSun(u, tAlt);
    await appleSun(u, tUst);
    if (eskileriYenidenSun) {
      await appleSun(u, tAlt);
      await appleSun(u, tUst);
    }
    await appleSun(u, { kimlik: `${ad}-alt2-${EK}`, otx, urun: ALT, sebep: 'RENEWAL', bitis: ileride(60) });
    const yanit = await appleSun(u, { kimlik: `${ad}-ust2-${EK}`, otx, urun: UST, sebep: 'PURCHASE', bitis: ileride(60) });
    return { u, yanit };
  }

  it('düşürmeden sonra YENİ işlemle ikinci yükseltme kendi paketini alır', async () => {
    const { u, yanit } = await ikinciYukseltme('yy', false);

    expect(yanit.grant ?? null).not.toBeNull();
    expect(await paketler(u)).toEqual(ikiYukseltme);
    expect(await altin(u)).toBe(9500);
  }, 120000);

  it('🔴 eski işlemler araya girse de sonuç aynı: iki yükseltme ödemesi, iki yükseltme paketi', async () => {
    const { u, yanit } = await ikinciYukseltme('yz', true);

    expect(yanit.grant ?? null).not.toBeNull();
    expect(await paketler(u)).toEqual(ikiYukseltme);
    expect(await altin(u)).toBe(9500);
  }, 120000);

  it('süresi geçmiş abonelikte YENİ ödeme aylık paketini alır; ardından gelen YENİ yenileme bildirimi de', async () => {
    const u = await kullanici('yeni-donus');
    const otx = `otx-yd-${EK}`;
    const t1: Islem = { kimlik: `yd-t1-${EK}`, otx, urun: ALT, sebep: 'PURCHASE', bitis: ileride(2) };
    await appleSun(u, t1);
    await bitir(otx);

    const donus = await appleSun(u, { kimlik: `yd-t2-${EK}`, otx, urun: ALT, sebep: 'PURCHASE', bitis: ileride(30) });
    expect(donus.grant ?? null).not.toBeNull();
    expect(await paketler(u)).toEqual([
      { reason: 'FIRST_PURCHASE', monthIndex: 0, tierLevel: 1 },
      { reason: 'MONTHLY_RENEWAL', monthIndex: 1, tierLevel: 1 },
    ]);

    // Bir ay sonra Apple yeniler ve bildirir: yeni işlem, yeni paket.
    const birAySonra = addMonthsUTC(new Date(), 1);
    await appleYenilemeBildirimi({
      otx,
      kimlik: `yd-t3-${EK}`,
      odemeAni: birAySonra,
      bitis: addMonthsUTC(birAySonra, 1),
    });

    expect(await paketler(u)).toEqual([
      { reason: 'FIRST_PURCHASE', monthIndex: 0, tierLevel: 1 },
      { reason: 'MONTHLY_RENEWAL', monthIndex: 1, tierLevel: 1 },
      { reason: 'MONTHLY_RENEWAL', monthIndex: 2, tierLevel: 1 },
    ]);
    expect(await altin(u)).toBe(4500);
  }, 120000);
});
