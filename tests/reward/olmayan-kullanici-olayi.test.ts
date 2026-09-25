/**
 * USER_CREATED olayı, VAR OLMAYAN bir kullanıcı için gelirse (2026-09-26)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * ═══ GÖRÜLEN ═════════════════════════════════════════════════════════════
 * Yerel worker'da `UserRewardCampaign_userId_fkey` ihlali, her olay için beş
 * kez (1-2-4-8 sn geri çekilme). BullMQ'nun başarısız kümesindeki her olay bir
 * TEST fikstürüydü (`sk_cuzdan_guest_…`, `guest_anon_…`): testler kullanıcıyı
 * test veritabanında açıp olayı ortak kuyruğa atıyor, yerel worker olayı DEV
 * veritabanında işliyor — kullanıcı orada yok.
 *
 * ═══ KODDAKİ KUSUR ═══════════════════════════════════════════════════════
 * `handleUserCreated` kullanıcıyı okuyor ve `user?.isGuest === true` diye
 * soruyordu. Kullanıcı YOKSA `null?.isGuest` → `undefined` → "misafir değil"
 * dalına düşülüyor: kampanya satırı (FK ihlali), first-N kontenjanı ve erken
 * kullanıcı ödülü yolları, var olmayan bir hesap için açılıyordu. Yeniden
 * deneme hiçbir şeyi düzeltmez: olay kullanıcı COMMIT edildikten SONRA atılır,
 * yoksa ya silinmiştir ya da başka bir ortamın olayıdır.
 *
 * ═══ DOĞRU DAVRANIŞ ══════════════════════════════════════════════════════
 *  O1 — Hiçbir şey yazılmaz: kampanya satırı yok, ilerleme yok, sayaç ve
 *       first-N slotu yerinde, karşılama bildirimi yok.
 *  O2 — Sessiz değil: iş `USER_NOT_FOUND` sebebiyle BAŞARISIZ olur ve
 *       yeniden DENENMEZ (BullMQ `UnrecoverableError`); başarısız kümesinde
 *       sebebiyle görünür.
 *  O3 — Kontrol: var olan (misafir olmayan) kullanıcıda yol değişmedi.
 */
import { UnrecoverableError } from 'bullmq';

import prisma from '../../src/core/config/db';
import { sendNotificationEvent } from '../../src/features/notification/notification.queue';
import { handleRewardEvent } from '../../src/features/reward/reward.service';
import { resetDatabase } from '../utils/resetDatabase';

jest.mock('../../src/features/notification/notification.queue', () => ({
  NOTIFICATION_QUEUE_NAME: 'notification-event-queue',
  notificationQueue: { add: jest.fn().mockResolvedValue(undefined) },
  sendNotificationEvent: jest.fn().mockResolvedValue(undefined),
  sendNotificationEventBulk: jest.fn().mockResolvedValue(undefined),
}));

const YOK = 'reward_missing_user_000000001';
const VAR = 'reward_real_user_00000000001';

let gunluk = '';
let ilkN = '';

async function sayaclar() {
  const [g, n] = await Promise.all([
    prisma.rewardCampaign.findUniqueOrThrow({ where: { id: gunluk } }),
    prisma.rewardCampaign.findUniqueOrThrow({ where: { id: ilkN } }),
  ]);
  return { gunluk: g.currentParticipants, ilkN: n.currentParticipants };
}

beforeAll(async () => {
  await resetDatabase();
  gunluk = (
    await prisma.rewardCampaign.create({
      data: { name: 'TEST · New User Daily', type: 'NEW_USER_DAILY', isActive: true, durationDays: 7 } as never,
    })
  ).id;
  ilkN = (
    await prisma.rewardCampaign.create({
      data: { name: 'TEST · First N', type: 'FIRST_N_USERS', isActive: true, maxParticipants: 10_000 },
    })
  ).id;
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(() => jest.mocked(sendNotificationEvent).mockClear());

describe('USER_CREATED · kullanıcı yok', () => {
  it('O1+O2 — hiçbir şey yazılmaz; iş USER_NOT_FOUND ile yeniden denenmeden düşer', async () => {
    const once = await sayaclar();

    const hata = await handleRewardEvent({ type: 'USER_CREATED', userId: YOK }).then(
      () => null,
      (e: unknown) => e,
    );

    expect(hata).toBeInstanceOf(UnrecoverableError);
    expect((hata as Error).message).toContain('USER_NOT_FOUND');

    expect(await prisma.userRewardCampaign.count({ where: { userId: YOK } })).toBe(0);
    expect(await prisma.userRewardProgress.count({ where: { userId: YOK } })).toBe(0);
    expect(await sayaclar()).toEqual(once);
    expect(sendNotificationEvent).not.toHaveBeenCalled();
  });
});

describe('USER_CREATED · kullanıcı var (kontrol)', () => {
  it('O3 — misafir olmayan kullanıcıda kampanya açılır, karşılama gider', async () => {
    await prisma.user.create({
      data: {
        id: VAR,
        username: VAR.slice(0, 20),
        email: null,
        isGuest: false,
        identities: { anonymous: [VAR] },
        provider: 'anonymous',
        platform: 'IOS',
        isVerified: false,
        status: 'ACTIVE',
        birthDate: new Date('2000-01-01'),
      },
    });
    const once = await sayaclar();

    await handleRewardEvent({ type: 'USER_CREATED', userId: VAR });

    expect(await prisma.userRewardCampaign.count({ where: { userId: VAR, campaignId: gunluk } })).toBe(1);
    expect((await sayaclar()).gunluk).toBe(once.gunluk + 1);
    expect(sendNotificationEvent).toHaveBeenCalledWith(
      expect.objectContaining({ userId: VAR, templateKey: 'daily_reward_welcome' }),
    );
  });
});
