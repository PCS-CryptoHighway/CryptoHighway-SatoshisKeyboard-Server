import prisma from '../../src/core/config/db';
import { tryGrantEarlyUserReward } from '../../src/features/reward/early-user-reward.service';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * Early-adopter reward — signup-kritik akışın regresyon testi (2026-07-05 spec).
 *
 * Kapsam:
 *  1. Taze kullanıcı → GOLD 3000 + FIRE_MASTER / KEYBOARD / REFINE_MASTER (qty 1, level 0).
 *  2. KEYBOARD auto-equip: userItemEquipment(gameSlug='crypto', slot=1) satırı,
 *     deployment.service resolveKeyboardMultiplier'ın aradığı query şekliyle bulunur
 *     → level 0 ⇒ leverage 1x, 403 KEYBOARD_REQUIRED yok.
 *  3. İdempotency: ikinci çağrı item/equipment duplicate etmez.
 */

const TEST_USER_ID = 'earlyRewardTestUser0001';
const TEST_EMAIL = 'earlyreward@cryptohighway.com';

// Grant'in ihtiyaç duyduğu item kayıtları (test DB'sinde base seed item içermez).
const ITEM_DEFS = [
  { id: 'test-item-gold', itemCode: 'GOLD', name: 'Gold' },
  { id: 'test-item-fire', itemCode: 'FIRE_MASTER', name: 'FireMaster' },
  { id: 'test-item-keyboard', itemCode: 'KEYBOARD', name: 'Keyboard' },
  { id: 'test-item-refine', itemCode: 'REFINE_MASTER', name: 'RefineMaster' },
];

beforeAll(async () => {
  await resetDatabase();

  for (const def of ITEM_DEFS) {
    await prisma.item.upsert({
      where: { itemCode: def.itemCode },
      update: {},
      create: {
        id: def.id,
        itemCode: def.itemCode,
        name: def.name,
        imageUrl: 'https://example.com/item.png',
        description: `${def.name} (test)`,
        status: 'ACTIVE',
        consumable: false,
      },
    });
  }

  await prisma.user.create({
    data: {
      id: TEST_USER_ID,
      username: 'earlyrewarduser',
      email: TEST_EMAIL,
      name: 'earlyrewarduser',
      identities: { email: [TEST_EMAIL] },
      provider: 'password',
      platform: 'IOS',
      avatarUrl: 'https://example.com/avatar.png',
      isVerified: true,
      status: 'ACTIVE',
    },
  });
}, 60000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('tryGrantEarlyUserReward — welcome set + keyboard auto-equip', () => {
  it('grants GOLD + FIRE_MASTER/KEYBOARD/REFINE_MASTER and auto-equips the keyboard at 1x', async () => {
    await tryGrantEarlyUserReward(TEST_USER_ID);

    // 1. Welcome item'ları (level 0, qty 1)
    const userItems = await prisma.userItem.findMany({
      where: { userId: TEST_USER_ID },
      include: { item: { select: { itemCode: true } } },
    });
    const byCode = new Map(userItems.map(ui => [ui.item.itemCode, ui]));

    expect(Number(byCode.get('GOLD')?.quantity)).toBe(3000);
    for (const code of ['FIRE_MASTER', 'KEYBOARD', 'REFINE_MASTER']) {
      expect(byCode.get(code)?.quantity).toBe(1);
      expect(byCode.get(code)?.level).toBe(0);
    }
    // Eski set artık grant edilmiyor
    expect(byCode.has('APS_MASTER')).toBe(false);
    expect(byCode.has('OMEGATSU_MASTER')).toBe(false);

    // 2. Keyboard auto-equip — resolveKeyboardMultiplier'ın query şekliyle birebir
    //    (deployment.service.ts: userId + gameSlug='crypto' + item.itemCode='KEYBOARD',
    //     slot filtresi YOK). Bulunmalı, slot=1, level 0 ⇒ leverage = 0 + 1 = 1x.
    const equipped = await prisma.userItemEquipment.findFirst({
      where: {
        userId: TEST_USER_ID,
        gameSlug: 'crypto',
        userItem: { item: { itemCode: 'KEYBOARD' } },
      },
      include: { userItem: true },
    });
    expect(equipped).not.toBeNull();
    expect(equipped?.slot).toBe(1);
    expect(equipped?.userItem.level).toBe(0);
    expect(equipped?.userItemId).toBe(byCode.get('KEYBOARD')?.id);

    // 3. İdempotency anchor
    const anchor = await prisma.earlyUserReward.findUnique({
      where: { userId: TEST_USER_ID },
    });
    expect(anchor).not.toBeNull();
    expect(anchor?.segment).toBe('GENERAL');
  }, 30000);

  it('is idempotent — second call does not duplicate items or equipment', async () => {
    await tryGrantEarlyUserReward(TEST_USER_ID);

    const keyboardItems = await prisma.userItem.findMany({
      where: { userId: TEST_USER_ID, item: { itemCode: 'KEYBOARD' } },
    });
    expect(keyboardItems).toHaveLength(1);
    expect(keyboardItems[0].quantity).toBe(1);

    const equipRows = await prisma.userItemEquipment.findMany({
      where: { userId: TEST_USER_ID, gameSlug: 'crypto' },
    });
    expect(equipRows).toHaveLength(1);

    const goldItem = await prisma.userItem.findFirst({
      where: { userId: TEST_USER_ID, item: { itemCode: 'GOLD' } },
    });
    expect(Number(goldItem?.quantity)).toBe(3000);
  }, 30000);
});
