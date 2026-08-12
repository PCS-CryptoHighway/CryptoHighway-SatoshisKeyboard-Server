import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { grantTierRewards } from '../../src/features/subscription/grant/subscription-grant.service';
import { TIER_GRANTS } from '../../src/features/subscription/grant/tier-grant.config';
import { SubscriptionGrantReason } from '@prisma/client';

/**
 * TESLİM TÖRENİ EKSİK-İDDİA EDİYORDU — sunucu ne verdiğini söylemiyordu.
 *
 * iOS `PackRevealPayload.forSubscription` grant'ı İSTEMCİ TARAFINDA temsilî
 * kuruyordu: her item `.standard` tier, adet 1. Sunucu ise Tier 3'te tüm
 * teçhizatı **seviye 10**, Tier 4'te ayrıca 4 master ve 20 boost parşömeni
 * veriyordu. İstemci gerçeği BİLEMEZDİ — satın alma yanıtı yalnız
 * `UserSubscription` satırını döndürüyordu, grant'ın içeriğini değil.
 *
 * Eksik-iddia da bir yanlış beyandır: ödeyen oyuncuya aldığından AZI gösterilir.
 * `grantTierRewards` artık FİİLEN uygulanan içeriğin özetini döner.
 *
 * Çivilenen iki invaryant:
 *   1. Özet, grant'ı uygulayan kodun okuduğu AYNI alanlardan doğar — yani
 *      `TIER_GRANTS` değişirse özet kendiliğinden doğru kalır (drift imkânsız).
 *   2. Hiçbir şey verilmediğinde (idempotent atlama) özet `null`'dır — istemci
 *      "teslim edildi" töreni gösteremez. Sahte tören de bir yalandır.
 */

const FIRST = 'grantsum-first';
const REPLAY = 'grantsum-replay';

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

const subIds: Record<string, string> = {};

beforeAll(async () => {
  await resetDatabase();

  // Grant'ın DOKUNDUĞU her itemCode gerçek bir Item satırı ister
  // (`addUserItemByCode` yoksa 404 atar). Kodlar config'ten TÜRETİLİR —
  // elle liste yazılsaydı config büyüdüğünde test sessizce eksik kalırdı.
  const codes = new Set<string>(['GOLD', 'REFINEMENT_BOOST_SCROLL', 'REFINEMENT_COPY_SCROLL']);
  for (const tier of [1, 2, 3, 4] as const) {
    for (const bundle of [TIER_GRANTS[tier].firstGrant, TIER_GRANTS[tier].monthly]) {
      for (const line of [...bundle.equipment, ...bundle.masters]) codes.add(line.itemCode);
    }
  }
  await prisma.item.createMany({
    data: [...codes].map(itemCode => ({
      name: itemCode,
      itemCode,
      imageUrl: '',
      description: '',
      status: 'ACTIVE',
    })),
    skipDuplicates: true,
  });

  const role = await prisma.role.create({ data: { name: 'grantsum-role', status: 'ACTIVE' } });
  const plan = await prisma.subscriptionPlan.create({
    data: { name: 'Grantsum Tier 4', tierLevel: 4, roleToAssignId: role.id },
  });
  for (const u of [FIRST, REPLAY]) {
    await makeUser(u);
    const sub = await prisma.userSubscription.create({
      data: {
        userId: u,
        subscriptionPlanId: plan.id,
        platform: 'APPLE',
        status: 'ACTIVE',
        expiresAt: null,
      },
    });
    subIds[u] = sub.id;
  }
}, 90000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('grant özeti — sunucu ne verdiğini söyler', () => {
  it('Tier 4 first-grant özeti config ile BİREBİR aynıdır (gold · p1x · her item kendi SEVİYESİYLE)', async () => {
    const expected = TIER_GRANTS[4].firstGrant;

    const summary = await prisma.$transaction(tx =>
      grantTierRewards(
        FIRST,
        4,
        {
          reason: SubscriptionGrantReason.FIRST_PURCHASE,
          subscriptionId: subIds[FIRST],
          monthIndex: 0,
        },
        tx,
      ),
    );

    expect(summary).not.toBeNull();
    expect(summary!.gold).toBe(expected.gold);
    expect(summary!.p1x).toBe(expected.p1x);

    // Parşömenler + teçhizat + master'ların TAMAMI — biri bile düşerse
    // oyuncu aldığından azını görür.
    const expectedCount =
      (expected.boostScrolls > 0 ? 1 : 0) +
      (expected.copyScrolls > 0 ? 1 : 0) +
      expected.equipment.length +
      expected.masters.length;
    expect(summary!.items).toHaveLength(expectedCount);

    // SEVİYE gerçeği: istemcinin uyduramayacağı tek alan. Tier 4 teçhizatı
    // seviye 10 veriyor; özet bunu taşımazsa tören yine `.standard` gösterir.
    for (const line of [...expected.equipment, ...expected.masters]) {
      const found = summary!.items.find(i => i.itemCode === line.itemCode);
      expect(found).toBeDefined();
      expect(found!.level).toBe(line.level);
      expect(found!.quantity).toBe(line.quantity);
    }

    // Adet gerçeği: Tier 4 boost parşömeni 20 adet — istemci "1" gösteriyordu.
    const boost = summary!.items.find(i => i.itemCode === 'REFINEMENT_BOOST_SCROLL');
    expect(boost!.quantity).toBe(expected.boostScrolls);
  }, 60000);

  it('İKİNCİ çağrı (aynı idempotency anahtarı) NULL döner — sahte tören yok', async () => {
    const ctx = {
      reason: SubscriptionGrantReason.FIRST_PURCHASE,
      subscriptionId: subIds[REPLAY],
      monthIndex: 0,
    };
    const first = await prisma.$transaction(tx => grantTierRewards(REPLAY, 4, ctx, tx));
    expect(first).not.toBeNull();

    // Replay: grant uygulanmaz → özet de olmamalı. `null` yerine bir özet
    // dönseydi, hiçbir şey verilmeyen oyuncuya teslim töreni oynatılırdı.
    const second = await prisma.$transaction(tx => grantTierRewards(REPLAY, 4, ctx, tx));
    expect(second).toBeNull();
  }, 60000);

  it('GOLD özet ITEM listesine girmez — tören onu ayrı amber count-up olarak basar', async () => {
    const summary = await prisma.$transaction(tx =>
      grantTierRewards(
        FIRST,
        4,
        {
          reason: SubscriptionGrantReason.MONTHLY_RENEWAL,
          subscriptionId: subIds[FIRST],
          monthIndex: 1,
        },
        tx,
      ),
    );
    expect(summary).not.toBeNull();
    expect(summary!.items.some(i => i.itemCode === 'GOLD')).toBe(false);
  }, 60000);
});
