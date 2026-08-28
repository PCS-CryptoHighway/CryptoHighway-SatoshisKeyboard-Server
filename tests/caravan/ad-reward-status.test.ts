import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { getAdPlacementStatuses } from '../../src/features/caravan/ad-reward/caravan.ad-reward.service';

/**
 * BLOKER-3 — KART CAP'İ BİLMEDEN ÇİZİLİYORDU.
 *
 * Cap, kalan hak ve abone-bastırma YALNIZ SSV yolunda, yani ödül ANINDA
 * değerlendiriliyordu ve sonucu kimse istemciye söylemiyordu. Ray
 * "200 Gold — izle kazan" kartını cap dolmuşken de, abone-bastırma
 * altındayken de çiziyordu: oyuncu reklamı izliyor, hiçbir şey almıyor.
 * Ölçülen tek şey oyuncunun boşa harcadığı dikkatti (kesinlik eşiği 0).
 *
 * Çivilenen invaryant: **durum ucu ile grant yolu AYNI kapıları okur.**
 * Biri değişip diğeri kalırsa kart yine yalan söyler — ve bu testler kırılır.
 */

const FRESH = 'adst-fresh';
const CAPPED = 'adst-capped';
const SUBSCRIBER = 'adst-subscriber';

async function makeUser(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20),
      email: `${id}@cryptohighway.test`,
      provider: 'password',
      platform: 'IOS',
      identities: {},
      status: 'ACTIVE',
    },
  });
}

/** Grant yolunun bıraktığı izin aynısı: source AD_SSV + refId = placement. */
async function seedWatch(userId: string, placementCode: string, createdAt: Date) {
  await prisma.economyMutation.create({
    data: {
      userId,
      kind: 'AD_REWARD',
      source: 'AD_SSV',
      refId: placementCode,
      idempotencyKey: `test:${userId}:${placementCode}:${createdAt.getTime()}`,
      deltaGold: 0,
      createdAt,
    },
  });
}

const NOW = new Date(Date.UTC(2026, 7, 12, 12, 0, 0));
const YESTERDAY = new Date(Date.UTC(2026, 7, 11, 23, 59, 0));

beforeAll(async () => {
  await resetDatabase();
  // ⚠ ADS_ENABLED ZEMİNE ALINDI (2026-08-28). Bu süitin konusu cap /
  // abone-bastırma / grant yolu — BAYRAK DEĞİL. Bayrak açılmazsa
  // `getAdPlacementStatuses` boş liste döner ve süit sessizce KONUSUNU
  // değiştirir. (Bayrak kapısının kendi nöbeti: tests/caravan/ads-bayrak-kapisi.)
  await prisma.featureFlag.upsert({
    where: { key: 'ADS_ENABLED' },
    update: { enabled: true, rolloutPercent: 100 },
    create: { key: 'ADS_ENABLED', description: 'test', enabled: true, rolloutPercent: 100 },
  });
  for (const u of [FRESH, CAPPED, SUBSCRIBER]) await makeUser(u);

  // daily_wheel cap = 1 → bugün bir kez izlenmiş
  await seedWatch(CAPPED, 'daily_wheel', new Date(Date.UTC(2026, 7, 12, 1, 0, 0)));
  // DÜN izlenmiş — bugünkü hakkı ETKİLEMEMELİ (UTC gün penceresi)
  await seedWatch(FRESH, 'daily_wheel', YESTERDAY);

  const role = await prisma.role.create({ data: { name: 'adst-role', status: 'ACTIVE' } });
  const plan = await prisma.subscriptionPlan.create({
    data: { name: 'Adst Tier 1', tierLevel: 1, roleToAssignId: role.id },
  });
  await prisma.userSubscription.create({
    data: {
      userId: SUBSCRIBER,
      subscriptionPlanId: plan.id,
      platform: 'APPLE',
      status: 'ACTIVE',
      expiresAt: null,
    },
  });
}, 90000);

afterAll(async () => {
  await prisma.$disconnect();
});

function pick(list: Awaited<ReturnType<typeof getAdPlacementStatuses>>, code: string) {
  const p = list.find(x => x.code === code);
  expect(p).toBeDefined();
  return p!;
}

describe('reklam rayı durum ucu — kart artık sayıyı biliyor', () => {
  it('TEMİZ oyuncu: tam hak, bastırma yok, kart çizilebilir', async () => {
    const s = await getAdPlacementStatuses(FRESH, NOW);
    const wheel = pick(s, 'daily_wheel');
    expect(wheel.rewardGold).toBe(200);
    expect(wheel.dailyCap).toBe(1);
    // DÜNKÜ izleme bugünü etkilemez — pencere UTC günüdür.
    expect(wheel.usedToday).toBe(0);
    expect(wheel.remainingToday).toBe(1);
    expect(wheel.suppressed).toBe(false);
    expect(wheel.available).toBe(true);
  }, 30000);

  it('CAP DOLMUŞ: kalan hak 0 ve kart çizilemez', async () => {
    const s = await getAdPlacementStatuses(CAPPED, NOW);
    const wheel = pick(s, 'daily_wheel');
    expect(wheel.usedToday).toBe(1);
    expect(wheel.remainingToday).toBe(0);
    // Eski hâlde kart yine çizilir, oyuncu izler, hiçbir şey almazdı.
    expect(wheel.available).toBe(false);
  }, 30000);

  it('ABONE: currency ödüllü placement bastırılır, kart çizilemez', async () => {
    const s = await getAdPlacementStatuses(SUBSCRIBER, NOW);
    const double = pick(s, 'reward_double'); // subscriberSuppressed + rewardGold>0
    expect(double.suppressed).toBe(true);
    expect(double.available).toBe(false);
  }, 30000);

  it('ABONE: gameplay-only placement bastırılmaz ve kart çizilebilir', async () => {
    const s = await getAdPlacementStatuses(SUBSCRIBER, NOW);
    const revive = pick(s, 'lfa_revive');
    expect(revive.suppressed).toBe(false);
    expect(revive.available).toBe(true);
  }, 30000);

  // KAPSAM İTİRAFI (mutasyonla ölçüldü, 2026-08-12): `suppressed` ifadesindeki
  // `rewardGold > 0` koşulu bugün HİÇBİR testle çivilenemiyor — onu tetiklemek
  // için `subscriberSuppressed: true` VE `rewardGold: 0` olan bir placement
  // gerekir, tabloda öyle bir satır yok. Koşul silinse bu dosya YEŞİL kalır.
  //
  // Yine de duruyor çünkü grant yolundaki kapının BİREBİR aynısı
  // (`caravan.ad-reward.service.ts:221-222`); ikisinin ayrışması bu ucun
  // varlık sebebini çürütür. Tabloya öyle bir placement eklenirse buraya bir
  // vaka eklenmelidir. Yanlış sebeple geçen bir testi doğruymuş gibi
  // bırakmak, testsizlikten kötüdür.

  it('ABONE OLMAYAN: aynı placement bastırılmaz (aşırı-bastırma yok)', async () => {
    const s = await getAdPlacementStatuses(FRESH, NOW);
    expect(pick(s, 'reward_double').suppressed).toBe(false);
  }, 30000);
});
