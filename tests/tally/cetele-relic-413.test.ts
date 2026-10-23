/**
 * ÇETELE · RELIC AİLESİ CONSUMABLE SAYMAZ — Blok 413 (DERSLER KARAR 126 c).
 *
 * Ölçüm 411 §2 T1: satın alınmış 500 GOLD'un üstüne tek bir Basic düşüşü
 * GOLD satırını `EARNED_DROP` yaptı ve çetele «relic: GOLD» için 10 vuruş
 * yazdı. Yerelde aynısı H2O ile oldu (`relic:H2O`). Relic teçhizat ve kanıttır,
 * para birimi değil: `Item.consumable = true` kod relic vuruşu doğurmaz.
 *
 *  R1  T1 senaryosu (gerçek kod yolu): Basic GOLD düşüşü relic yazmaz.
 *  R2  kazanılmış consumable (EARNED_RANK H2O) relic yazmaz.
 *  R3  GERİ TEPME: kazanılmış teçhizat relic YAZAR (ters kural kırmızı).
 *  R4  YAZILMIŞ İZ DÜŞMEZ: önceden yazılmış `relic:H2O` izi okumada kalır.
 */
import prisma from '../../src/core/config/db';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { applyMutationTx } from '../../src/features/memoryCore/economy.service';
import { resolveDrop } from '../../src/features/lfa/lfa.drop';
import { cetelemiOku } from '../../src/features/tally/tally.service';
import { RELIC_VURUSU, vurusAnahtari } from '../../src/features/tally/tally.katalogu';

const KULLANICILAR: string[] = [];

async function kullanici(onek: string): Promise<string> {
  const id = `${onek}${Date.now()}${KULLANICILAR.length}`.slice(0, 24);
  await prisma.user.create({
    data: {
      id,
      username: id.toLowerCase(),
      email: `${id.toLowerCase()}@cryptohighway.com`,
      name: id,
      identities: { email: [`${id.toLowerCase()}@cryptohighway.com`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
    },
  });
  await createMemoryCore(id);
  await prisma.userMissionProgress.upsert({
    where: { userId: id },
    create: { userId: id, currentStreak: 1 },
    update: { currentStreak: 1 },
  });
  KULLANICILAR.push(id);
  return id;
}

async function esya(kod: string, consumable: boolean, status: 'ACTIVE' | 'INACTIVE' = 'ACTIVE') {
  return prisma.item.upsert({
    where: { itemCode: kod },
    create: { itemCode: kod, name: kod, description: 'blok 413', imageUrl: '', status, consumable },
    update: { status, consumable },
  });
}

const relicler = (o: Awaited<ReturnType<typeof cetelemiOku>>) =>
  o.events.filter(e => e.family === 'relic').map(e => e.subject);

afterAll(async () => {
  for (const u of KULLANICILAR) {
    await prisma.economyMutation.deleteMany({ where: { userId: u } });
    await prisma.userItem.deleteMany({ where: { userId: u } });
  }
  await prisma.$disconnect();
});

describe('Blok 413 · çetele relic ailesi consumable saymaz (KARAR 126 c)', () => {
  it('R1 · T1: satın alınmış GOLD + tek Basic GOLD düşüşü relic vuruşu YAZMAZ', async () => {
    const A = await kullanici('c413a');
    const gold = await esya('GOLD', true);
    // Basic havuzunu GOLD'a daralt (411 ile aynı kurulum): scroll'lar kapalı.
    await esya('REFINEMENT_BOOST_SCROLL', true, 'INACTIVE');
    await esya('REFINEMENT_COPY_SCROLL', true, 'INACTIVE');
    await prisma.userItem.create({
      data: { userId: A, itemId: gold.id, level: 0, quantity: 500, origin: 'PURCHASE', acquisition: 'PURCHASED_CASH' },
    });

    const once = await cetelemiOku(A);
    expect(relicler(once)).toEqual([]);

    const d = await resolveDrop(A, 'Basic');
    expect(d?.itemCode).toBe('GOLD');
    const satir = await prisma.userItem.findFirstOrThrow({ where: { userId: A, itemId: gold.id } });
    // Önkoşul: delik buradan doğuyordu — düşüş satırı kazanılmış yapar (bu blok onu değiştirmez).
    expect(satir.acquisition).toBe('EARNED_DROP');

    const sonra = await cetelemiOku(A);
    expect(relicler(sonra)).toEqual([]);
    expect(sonra.strokes).toBe(0);
    const iz = await prisma.economyMutation.count({
      where: { idempotencyKey: vurusAnahtari(A, 'relic', 'GOLD') },
    });
    expect(iz).toBe(0);
  });

  it('R2 · kazanılmış consumable (günlük kesim H2O, EARNED_RANK) relic YAZMAZ', async () => {
    const A = await kullanici('c413b');
    const h2o = await esya('H2O', true);
    await prisma.userItem.create({
      data: { userId: A, itemId: h2o.id, level: 0, quantity: 3, origin: 'EARNED', acquisition: 'EARNED_RANK' },
    });
    const o = await cetelemiOku(A);
    expect(relicler(o)).toEqual([]);
    expect(o.strokes).toBe(0);
  });

  it('R3 · GERİ TEPME: kazanılmış teçhizat relic YAZAR; satın alınmış teçhizat yazmaz', async () => {
    const A = await kullanici('c413c');
    const aps = await esya('APS_MASTER', false);
    const fire = await esya('FIRE_MASTER', false);
    await prisma.userItem.create({
      data: { userId: A, itemId: aps.id, level: 0, quantity: 1, origin: 'EARNED', acquisition: 'EARNED_DROP' },
    });
    await prisma.userItem.create({
      data: { userId: A, itemId: fire.id, level: 0, quantity: 1, origin: 'PURCHASE', acquisition: 'PURCHASED_GOLD' },
    });
    const o = await cetelemiOku(A);
    expect(relicler(o)).toEqual(['APS_MASTER']);
    expect(o.strokes).toBe(10);
    expect(RELIC_VURUSU).toBe(10);
  });

  it('R4 · YAZILMIŞ İZ DÜŞMEZ: önceden yazılmış relic:H2O izi okumada kalır (göç yok)', async () => {
    const A = await kullanici('c413d');
    await prisma.$transaction(async tx =>
      applyMutationTx(tx, {
        userId: A,
        kind: 'TALLY_MARK',
        source: 'GAMEPLAY',
        deltaGold: 0,
        idempotencyKey: vurusAnahtari(A, 'relic', 'H2O'),
        description: 'TALLY relic:H2O (+10)',
      }),
    );
    const o = await cetelemiOku(A);
    expect(relicler(o)).toEqual(['H2O']);
    expect(o.strokes).toBe(10);
    // Okuma izi silmez, ikinci okuma da aynı.
    expect((await cetelemiOku(A)).strokes).toBe(10);
  });
});
