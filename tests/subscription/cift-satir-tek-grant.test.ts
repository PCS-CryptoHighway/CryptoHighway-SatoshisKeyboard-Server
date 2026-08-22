/**
 * ÇİFT SATIR, TEK GRANT — ömürlük hediye + satın alınan abonelik (2026-08-22).
 *
 * ═══ KUSUR (prod ölçümüyle bulundu, hipotez DEĞİL) ═══════════════════════
 * Aylık grant cron'unun idempotency anahtarı `(subscriptionId, reason,
 * monthIndex)` — yani SATIR başına. Bir kullanıcının aynı anda birden fazla
 * ACTIVE satırı olabilir ve olur da:
 *
 *   · `early-user-reward.service` kurucu ödülü olarak ömürlük bir Basic satırı
 *     yazar — `originalTransactionId: null`, `expiresAt: null`.
 *   · `subscription-purchase.service` mevcut satırı YALNIZ
 *     `findUnique({ where: { originalTransactionId } })` ile arar. Hediye
 *     satırının o alanı null olduğu için **hiçbir zaman bulamaz** ve İKİNCİ
 *     bir satır yaratır.
 *   · Cron `status: ACTIVE` olan HER satırı tarar, kullanıcı başına
 *     tekilleştirmez ⇒ iki satır, iki ayrı grant, aynı ay.
 *
 * 🔴 PROD KANITI (salt-okur, 2026-08-22): 14 ACTIVE satır / 13 kullanıcı; biri
 * iki satırlı (HEDİYE Basic t1 + ÖDEMELİ Ultimate t4) ve `SubscriptionGrantLog`
 * o kullanıcı için `monthIndex=1, MONTHLY_RENEWAL` altında **2 KAYIT** taşıyor.
 *
 * ⚠ ÖLÇEK BUGÜN 1 KULLANICI, LAUNCH'TA SİSTEMATİK: ödül *"ilk 10.000
 * kullanıcıya ömür boyu Basic"*. O kohorttan abonelik satın alan HERKES iki
 * satırlı doğar.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 Bir kullanıcı bir ayda YALNIZ BİR aylık grant alır.
 * 2. 🔴 Grant EN YÜKSEK tier satırına gider (üst tier alt tier'ın verdiğini
 *    zaten kapsar); gölgede kalan satır grant almaz.
 * 3. 🔴 HEDİYE SATIRI SİLİNMEZ / EZİLMEZ — vaat *"ÖMÜR BOYU Basic"*. Üst tier
 *    süresi dolunca Basic yeniden seçilir ve grant almaya devam eder.
 * 4. 🔴 Seçim SAYFALAMADAN BAĞIMSIZ. Cron `orderBy: id` ile sayfalıyor; aynı
 *    kullanıcının iki satırı farklı sayfalara düşebilir. Seçim sayfa içinde
 *    yapılsaydı ikisi de sessizce geçerdi.
 * 5. 🔴 Tek satırlı kullanıcı ETKİLENMEZ — kapı yalnız fazlalığı keser.
 */
import prisma from '../../src/core/config/db';
import { processMonthlySubscriptionGrants } from '../../src/jobs/subscription-monthly-grant.job';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { seedGames, seedCategories, seedItems, seedMasterItems } from '../../src/seed/start';

const EK = `cift${Date.now()}`;
let roleId = '';
let planT1 = '';
let planT4 = '';
let spId = '';

/** Grant çapası `createdAt`; monthIndex >= 1 için satır geçmişte doğmalı. */
const GECMIS = new Date(Date.now() - 45 * 24 * 3600 * 1000);
const SIMDI = new Date();

async function kullaniciYap(ek: string): Promise<string> {
  const u = await prisma.user.create({
    data: {
      id: `${EK}${ek}`,
      email: `${EK}${ek}@t.local`,
      username: `${EK}${ek}`,
      identities: {},
      provider: 'password',
      platform: 'ios',
      status: 'ACTIVE',
    } as any,
  });
  return u.id;
}

async function satirYap(
  userId: string,
  planId: string,
  opts: { odemeli: boolean; expiresAt?: Date | null } = { odemeli: true },
): Promise<string> {
  const s = await prisma.userSubscription.create({
    data: {
      userId,
      subscriptionPlanId: planId,
      storeProductId: spId,
      platform: 'APPLE',
      status: 'ACTIVE',
      // ⚠ ÇAPA `startsAt` — `createdAt` DEĞİL (`month-index.ts#grantAnchorOf`).
      // İlk yazımda `createdAt` verilmişti: monthIndex 0 kaldı, cron her satırı
      // "ilk ay" diye atladı ve testler kusuru değil KENDİ KURULUMUNU ölçtü.
      startsAt: GECMIS,
      expiresAt: opts.expiresAt ?? null,
      ...(opts.odemeli ? { originalTransactionId: `tx.${userId}.${planId}` } : {}),
    } as any,
  });
  return s.id;
}

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await seedGames();
  await seedCategories();
  await seedItems();
  await seedMasterItems();

  const role = await prisma.role.findFirstOrThrow({ where: { name: 'USER' } });
  roleId = role.id;

  const sp = await prisma.storeProduct.create({
    data: {
      appleProductId: `test.${EK}`,
      googleProductId: `test.g.${EK}`,
      productType: 'SUBSCRIPTION',
      priceTier: 'test',
      defaultPrice: 0.99,
    } as any,
  });
  spId = sp.id;

  const p1 = await prisma.subscriptionPlan.create({
    data: { name: `Basic ${EK}`, duration: 'MONTHLY', roleToAssignId: roleId, tierLevel: 1 } as any,
  });
  const p4 = await prisma.subscriptionPlan.create({
    data: { name: `Ultimate ${EK}`, duration: 'MONTHLY', roleToAssignId: roleId, tierLevel: 4 } as any,
  });
  planT1 = p1.id;
  planT4 = p4.id;
}, 180000);

afterAll(async () => {
  await prisma.$disconnect();
});

/** O kullanıcının bu ay yazılmış MONTHLY_RENEWAL kayıtlarını sayar. */
async function ayGrantSayisi(userId: string): Promise<number> {
  return prisma.subscriptionGrantLog.count({
    where: { userId, reason: 'MONTHLY_RENEWAL' },
  });
}

describe('çift satır → tek grant', () => {
  it('🔴 VAKUM KORUMASI: tek satırlı kullanıcı grant ALIYOR (zemin gerçekten çalışıyor)', async () => {
    // Bu test olmadan sonrakiler yalancıdır: kapı HER ŞEYİ atlasaydı
    // "çift grant yok" iddiası da geçerdi ve cron sessizce ölürdü.
    const u = await kullaniciYap('tek');
    await satirYap(u, planT4, { odemeli: true });

    await processMonthlySubscriptionGrants(SIMDI);
    // ⚠ `r.granted`a BAKILMAZ: o sayaç seed'in kendi aboneliklerinden de şişer,
    // yani bu kullanıcı hiç grant almasa bile >0 dönebilirdi. İddia kullanıcıya
    // bağlanır, toplama değil.
    expect(await ayGrantSayisi(u)).toBe(1);
  }, 120000);

  it('🔴 HEDİYE + ÖDEMELİ aynı kullanıcıda → TEK grant, ve o EN YÜKSEK tier', async () => {
    const u = await kullaniciYap('cift');
    const hediyeId = await satirYap(u, planT1, { odemeli: false }); // lifetime Basic
    const odemeliId = await satirYap(u, planT4, { odemeli: true }); // Ultimate

    await processMonthlySubscriptionGrants(SIMDI);

    // Eski hâlde bu sayı 2'ydi — prod'da fiilen 2 olarak ölçüldü.
    expect(await ayGrantSayisi(u)).toBe(1);

    const log = await prisma.subscriptionGrantLog.findFirstOrThrow({
      where: { userId: u, reason: 'MONTHLY_RENEWAL' },
    });
    expect(log.subscriptionId).toBe(odemeliId); // t4 kazandı
    expect(log.subscriptionId).not.toBe(hediyeId);
  }, 120000);

  it('🔴 HEDİYE SATIRI HAYATTA — vaat "ömür boyu"; yalnız gölgede kaldı', async () => {
    const u = await kullaniciYap('yasa');
    const hediyeId = await satirYap(u, planT1, { odemeli: false });
    await satirYap(u, planT4, { odemeli: true });

    await processMonthlySubscriptionGrants(SIMDI);

    const hediye = await prisma.userSubscription.findUniqueOrThrow({ where: { id: hediyeId } });
    expect(hediye.status).toBe('ACTIVE');
    expect(hediye.expiresAt).toBeNull(); // lifetime bozulmadı
  }, 120000);

  it('🔴 ÜST TIER SÜRESİ DOLUNCA hediye Basic yeniden grant alır', async () => {
    const u = await kullaniciYap('duser');
    const hediyeId = await satirYap(u, planT1, { odemeli: false });
    // Ultimate satırı ACTIVE ama süresi GEÇMİŞ — ölü satır canlıyı gölgeleyemez.
    await satirYap(u, planT4, { odemeli: true, expiresAt: new Date(Date.now() - 3600_000) });

    await processMonthlySubscriptionGrants(SIMDI);

    expect(await ayGrantSayisi(u)).toBe(1);
    const log = await prisma.subscriptionGrantLog.findFirstOrThrow({
      where: { userId: u, reason: 'MONTHLY_RENEWAL' },
    });
    expect(log.subscriptionId).toBe(hediyeId);
  }, 120000);

  it('🔴 SEÇİM DETERMİNİSTİK — iki koşu aynı satırı seçer (yoksa ay içinde ikinci ödeme)', async () => {
    const u = await kullaniciYap('deter');
    await satirYap(u, planT4, { odemeli: true });
    await satirYap(u, planT4, { odemeli: false }); // AYNI tier, iki satır

    await processMonthlySubscriptionGrants(SIMDI);
    const ilk = await prisma.subscriptionGrantLog.findFirstOrThrow({
      where: { userId: u, reason: 'MONTHLY_RENEWAL' },
    });

    // İkinci koşu: idempotency aynı satırı gördüğü için yeni kayıt YAZMAMALI.
    await processMonthlySubscriptionGrants(SIMDI);
    expect(await ayGrantSayisi(u)).toBe(1);

    const son = await prisma.subscriptionGrantLog.findFirstOrThrow({
      where: { userId: u, reason: 'MONTHLY_RENEWAL' },
    });
    expect(son.subscriptionId).toBe(ilk.subscriptionId);
  }, 120000);
});
