/**
 * REWARDS KARTI AÇIKLAMASI — `/rewards/campaigns/active` oyuncuya P1X yazmaz.
 *
 * iOS K1–K4 bulgusu (2026-10-02): kart *"Ten P1X a day for your first seven
 * days."* okuyordu (tohum → `RewardCampaign.description` → uç → `RewardsView`
 * `campaign.description`, istemcide çeviri yok). Uç artık kayıtlı kampanyanın
 * açıklamasını içerik kaynağından (`src/content/odul-kampanya`) ve kampanyanın
 * KENDİ sayılarından (görevlerin tek günlük ödülü × süre) kurar.
 *
 * ⚠ Satır bilerek ESKİ metinle kurulur: canlı/dev DB tohum yeniden koşana dek
 *   o metni taşır; uç onu oyuncuya geçirmemeli.
 */
import prisma from '../../src/core/config/db';
import { getActiveRewardCampaignsForPlayer } from '../../src/features/reward/campaign/reward.campaign.service';

const ID = 'reward-campaign-new-user-daily';
const ESKI = 'Ten P1X a day for your first seven days. Earned by coming back — there is nothing to buy here.';
const P1X = /(?<![A-Za-z0-9_-])p1x(?![A-Za-z0-9_-])/i;

async function kur(gorevOdulleri: number[], aciklama: string | null = ESKI) {
  await prisma.rewardCampaign.deleteMany({ where: { id: ID } });
  await prisma.rewardCampaign.create({
    data: {
      id: ID,
      name: 'New User Daily Starter',
      type: 'NEW_USER_DAILY',
      isActive: true,
      durationDays: gorevOdulleri.length,
      totalPotentialRewardUsd: gorevOdulleri.reduce((a, b) => a + b, 0),
      description: aciklama,
      rewards: [{ currency: 'P1X', amount: 10 }],
      dailyTasks: {
        create: gorevOdulleri.map((r, i) => ({ dayIndex: i + 1, taskType: 'LOGIN_ONCE' as const, rewardUsd: r })),
      },
    },
  });
}

async function kart(locale?: string) {
  const liste = await getActiveRewardCampaignsForPlayer(locale);
  return liste.find(k => k.id === ID);
}

afterAll(async () => {
  await prisma.rewardCampaign.deleteMany({ where: { id: ID } });
});

describe('Rewards kartı açıklaması — P1X adı görünmez, sayı sanal $', () => {
  it('🔴 eski DB metni (Ten P1X …) oyuncuya GİTMEZ: EN kart $0.10 × 7 gün yazar', async () => {
    await kur([10, 10, 10, 10, 10, 10, 10]);
    const k = await kart('en');
    expect(k?.description).toBe(
      '$0.10 a day in virtual $ for your first 7 days. Earned by coming back — there is nothing to buy here.',
    );
    expect(k?.description).not.toMatch(P1X);
    expect(k?.name).toBe('New User Daily Starter');
  });

  it('TR onaylı (KARAR 23 · ayrı tur) → TR oyuncu TR okur; locale yoksa EN', async () => {
    await kur([10, 10, 10, 10, 10, 10, 10]);
    const en = await kart('en');
    expect((await kart('tr'))?.description).toBe(
      'İlk 7 gün boyunca her gün sanal $ olarak $0.10. Geri gelerek kazanılır — burada satın alınacak bir şey yok.',
    );
    expect((await kart(undefined))?.description).toBe(en?.description);
  });

  it('sayı kampanyanın KENDİ satırından: 25 P1X × 3 gün → $0.25 · 3 days', async () => {
    await kur([25, 25, 25]);
    expect((await kart('en'))?.description).toMatch(/^\$0\.25 a day in virtual \$ for your first 3 days\./);
  });

  it('günlük ödül tek değilse sayı UYDURULMAZ: DB metni olduğu gibi kalır', async () => {
    await kur([10, 20], 'Tohumun yazdığı metin.');
    expect((await kart('en'))?.description).toBe('Tohumun yazdığı metin.');
  });

  it('iç alan sızmaz: `dailyTasks` yanıtta yok (iOS DTO sözleşmesi aynı)', async () => {
    await kur([10, 10]);
    const k = await kart('en');
    expect(k && 'dailyTasks' in k).toBe(false);
  });
});
