import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import {
  seedGames,
  seedCategories,
  seedItems,
  seedMasterItems,
} from '../../src/seed/start';
import {
  tryGrantEarlyUserReward,
  hashEmailForAnchor,
} from '../../src/features/reward/early-user-reward.service';

/**
 * MİSAFİR B3 — ERKEN-KULLANICI KİMLİK ÇAPASI.
 *
 * Açık: EarlyUserReward userId'ye Cascade'li → hesabını silen kullanıcı
 * e-postasını serbest bırakıp AYNI kimlikle yeniden doğunca hediye (3000
 * GOLD + 3 master + ömürlük Basic + 10.000'lik kontenjandan slot) İKİNCİ
 * kez veriliyordu. Çapa (EarlyUserGrantAnchor) İLİŞKİSİZDİR: silinmeden
 * sağ çıkar; ödül hesap başına değil KİMLİK başına bir kezdir.
 */

const FIRST_ID = 'anchor_life_000000000000001';
const REBORN_ID = 'anchor_life_000000000000002';
const EMAIL = 'anchorlife@cryptohighway.com';

async function createVerifiedUser(id: string, email: string, username: string) {
  await prisma.user.create({
    data: {
      id,
      email,
      username,
      provider: 'password',
      identities: { email: [email] },
      platform: 'IOS',
      status: 'ACTIVE',
      isVerified: true,
      birthDate: new Date('2000-01-01'),
    },
  });
}

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await seedGames();
  await seedCategories();
  await seedItems();
  await seedMasterItems();
}, 120000);

describe('EarlyUserGrantAnchor — kimlik başına bir kez', () => {
  it('grant, hesap çapası + kimlik çapasını AYNI anda yazar', async () => {
    await createVerifiedUser(FIRST_ID, EMAIL, 'anchor_player_1');
    await tryGrantEarlyUserReward(FIRST_ID);

    const reward = await prisma.earlyUserReward.findUnique({ where: { userId: FIRST_ID } });
    expect(reward).not.toBeNull();
    const anchor = await prisma.earlyUserGrantAnchor.findUnique({
      where: { emailHash: hashEmailForAnchor(EMAIL) },
    });
    expect(anchor).not.toBeNull();
    expect(anchor!.segment).toBe(reward!.segment);
  }, 30000);

  it('hesap silinince çapa SAĞ KALIR (ilişkisiz tablo — Cascade yok)', async () => {
    await prisma.user.delete({ where: { id: FIRST_ID } });
    // Hesap çapası cascade ile öldü…
    const reward = await prisma.earlyUserReward.findFirst({ where: { userId: FIRST_ID } });
    expect(reward).toBeNull();
    // …kimlik çapası duruyor.
    const anchor = await prisma.earlyUserGrantAnchor.findUnique({
      where: { emailHash: hashEmailForAnchor(EMAIL) },
    });
    expect(anchor).not.toBeNull();
  });

  it('AYNI e-postayla yeniden doğan hesap hediyeyi İKİNCİ kez alamaz', async () => {
    await createVerifiedUser(REBORN_ID, EMAIL, 'anchor_player_2');
    await tryGrantEarlyUserReward(REBORN_ID);

    const reward = await prisma.earlyUserReward.findFirst({ where: { userId: REBORN_ID } });
    expect(reward).toBeNull(); // grant YOK — kimlik tüketilmiş
    // Gold da düşmedi/verilmedi: hediye içeriği yazılmadı.
    const gold = await prisma.item.findUnique({ where: { itemCode: 'GOLD' }, select: { id: true } });
    const goldRow = await prisma.userItem.findUnique({
      where: { user_item_unique_user_item: { userId: REBORN_ID, itemId: gold!.id, level: 0 } },
    });
    expect(goldRow).toBeNull();
  }, 30000);

  it('BÜYÜK/küçük harf ve boşluk çapayı delmez (normalizasyon tek kaynak)', async () => {
    expect(hashEmailForAnchor('  AnchorLife@CryptoHighway.COM  ')).toBe(hashEmailForAnchor(EMAIL));
  });

  it('farklı kimlik etkilenmez: taze e-posta grant almaya devam eder', async () => {
    const FRESH_ID = 'anchor_life_000000000000003';
    await createVerifiedUser(FRESH_ID, 'freshanchor@cryptohighway.com', 'anchor_player_3');
    await tryGrantEarlyUserReward(FRESH_ID);
    const reward = await prisma.earlyUserReward.findUnique({ where: { userId: FRESH_ID } });
    expect(reward).not.toBeNull();
  }, 30000);
});
