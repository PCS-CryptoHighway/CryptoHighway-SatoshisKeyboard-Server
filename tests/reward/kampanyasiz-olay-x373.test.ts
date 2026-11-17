/**
 * X373 — ödül olayı geldiğinde bugün geçerli kampanya satırı YOKSA (2026-11-17)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * ═══ GÖRÜLEN ═════════════════════════════════════════════════════════════
 * Yerel canlı worker (`~/sk-data/log/api-orkestra-1116-0607.log`): test
 * hesabının her emrinde `[RewardWorker] job N failed … User campaign not found
 * yet, retrying...` — 500 sınıfı `INTERNAL_ERROR`, beş deneme (0-1-3-7-15 sn),
 * sonra iş düşer. Hesabın 7 günlük NEW_USER_DAILY penceresi 11-07'de bitmişti.
 * Resmi CH'de de aynı satır (`7dd13280`): üretimde penceresi biten herkes.
 *
 * ═══ DOĞRU DAVRANIŞ ══════════════════════════════════════════════════════
 *  K1 — pencere bitmiş: iş HATASIZ kapanır, ödül yazılmaz, uyarı kaydı
 *       `reward.process.no_campaign_for_user` · `CAMPAIGN_WINDOW_CLOSED`.
 *  K2 — misafir (B5: kampanya bağlanınca açılır): aynı, `GUEST`.
 *  K3 — kullanıcı satırı yok: aynı, `USER_NOT_FOUND`.
 *  K4 — aktif NEW_USER_DAILY kampanya yok: aynı, `NO_ACTIVE_CAMPAIGN`.
 *  Y1 — GERÇEK YARIŞ (misafir değil · aktif kampanya var · satır henüz yok,
 *       `USER_CREATED` işi koşmamış): yeniden deneme SÜRER (iş fırlatır),
 *       uyarı kaydı yok.
 *  Y2 — yarış çözülünce (USER_CREATED koştu) aynı olay ödülü YAZAR: ilerleme
 *       talep edilmiş, `DAILY_REWARD_CLAIM` hareketi, claim bildirimi.
 */
import prisma from '../../src/core/config/db';
import logger from '../../src/core/config/logger';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { sendNotificationEvent } from '../../src/features/notification/notification.queue';
import { handleRewardEvent } from '../../src/features/reward/reward.service';
import {
  YENIDEN_DENEME_UFKU_MS,
  rewardQueue,
  sendRewardEvent,
  userCreatedJobId,
} from '../../src/features/reward/reward.queue';
import { resetDatabase } from '../utils/resetDatabase';

jest.mock('../../src/features/notification/notification.queue', () => ({
  NOTIFICATION_QUEUE_NAME: 'notification-event-queue',
  notificationQueue: { add: jest.fn().mockResolvedValue(undefined) },
  sendNotificationEvent: jest.fn().mockResolvedValue(undefined),
  sendNotificationEventBulk: jest.fn().mockResolvedValue(undefined),
}));

const BITMIS = 'x373_window_closed_user_0001';
const MISAFIR = 'x373_guest_user_00000000001';
const YOK = 'x373_missing_user_0000000001';
const YARIS = 'x373_race_user_000000000001';
const YARIS_ILKN = 'x373_race_firstn_user_00001';
const ESKI = 'x373_pre_campaign_user_00001';
const ESKI_KUYRUKTA = 'x373_pre_campaign_queued_001';
const ESKI_YENI_BAGLI = 'x373_pre_campaign_linked_001';
const YENI_KAYIT = 'x373_send_event_user_000001';

const GUN = 24 * 60 * 60 * 1000;
const bugun = () => {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
};

let gunluk = '';

async function kullanici(id: string, isGuest: boolean, zaman: { createdAt?: Date; linkedAt?: Date } = {}) {
  await prisma.user.create({
    data: {
      ...zaman,
      id,
      username: id.slice(0, 20),
      email: null,
      isGuest,
      identities: { anonymous: [id] },
      provider: 'anonymous',
      platform: 'IOS',
      isVerified: false,
      status: 'ACTIVE',
      birthDate: new Date('2000-01-01'),
    },
  });
}

/** Uyarı kaydından bu işe ait `no_campaign_for_user` satırlarını süzer. */
function yoklukKayitlari(spy: jest.SpyInstance, userId: string) {
  return spy.mock.calls.filter(
    ([anahtar, meta]) => anahtar === 'reward.process.no_campaign_for_user' && meta?.userId === userId,
  );
}

async function hata(p: Promise<unknown>) {
  return p.then(
    () => null,
    (e: unknown) => e,
  );
}

let uyari: jest.SpyInstance;

beforeAll(async () => {
  await resetDatabase();
  gunluk = (
    await prisma.rewardCampaign.create({
      data: { name: 'TEST · X373 New User Daily', type: 'NEW_USER_DAILY', isActive: true, durationDays: 7 },
    })
  ).id;
  for (let dayIndex = 1; dayIndex <= 7; dayIndex++) {
    await prisma.rewardDailyTask.create({
      data: { campaignId: gunluk, dayIndex, taskType: 'LOGIN_ONCE', rewardUsd: 5 },
    });
  }

  // Penceresi bitmiş kullanıcı: 10 gün önce başlamış, 4 gün önce bitmiş.
  await kullanici(BITMIS, false);
  const bas = new Date(bugun().getTime() - 10 * GUN);
  const uc = await prisma.userRewardCampaign.create({
    data: {
      userId: BITMIS,
      campaignId: gunluk,
      status: 'ACTIVE',
      startDate: bas,
      endDate: new Date(bas.getTime() + 6 * GUN),
    },
  });
  await prisma.userRewardProgress.createMany({
    data: Array.from({ length: 7 }, (_, i) => ({
      userId: BITMIS,
      campaignId: gunluk,
      userCampaignId: uc.id,
      dayIndex: i + 1,
      date: new Date(bas.getTime() + i * GUN),
    })),
  });

  await kullanici(MISAFIR, true);
  await kullanici(YARIS, false);
  await createMemoryCore(YARIS);
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(() => {
  jest.mocked(sendNotificationEvent).mockClear();
  uyari = jest.spyOn(logger, 'warn');
});

afterEach(() => uyari.mockRestore());

describe('kampanya satırı hiçbir yeniden denemeyle doğmayacak → iş hatasız kapanır', () => {
  it('K1 — pencere bitmiş: ORDER_CREATED ve USER_LOGIN hatasız, ödül yok, CAMPAIGN_WINDOW_CLOSED kaydı', async () => {
    await expect(handleRewardEvent({ type: 'ORDER_CREATED', userId: BITMIS })).resolves.toBeUndefined();
    await expect(handleRewardEvent({ type: 'USER_LOGIN', userId: BITMIS })).resolves.toBeUndefined();

    const kayit = yoklukKayitlari(uyari, BITMIS);
    expect(kayit).toHaveLength(2);
    expect(kayit[0][1]).toEqual(
      expect.objectContaining({ reason: 'CAMPAIGN_WINDOW_CLOSED', taskType: 'CREATE_ORDER_AT_LEAST_N' }),
    );
    expect(kayit[1][1]).toEqual(expect.objectContaining({ reason: 'CAMPAIGN_WINDOW_CLOSED', taskType: 'LOGIN_ONCE' }));

    expect(await prisma.userRewardProgress.count({ where: { userId: BITMIS, claimedAt: { not: null } } })).toBe(0);
    expect(sendNotificationEvent).not.toHaveBeenCalled();
  });

  it('K2 — misafir: hatasız, kampanya satırı açılmaz (B5), GUEST kaydı', async () => {
    await expect(handleRewardEvent({ type: 'ORDER_CREATED', userId: MISAFIR })).resolves.toBeUndefined();

    expect(yoklukKayitlari(uyari, MISAFIR)[0]?.[1]).toEqual(expect.objectContaining({ reason: 'GUEST' }));
    expect(await prisma.userRewardCampaign.count({ where: { userId: MISAFIR } })).toBe(0);
    expect(sendNotificationEvent).not.toHaveBeenCalled();
  });

  it('K3 — kullanıcı satırı yok: hatasız, USER_NOT_FOUND kaydı', async () => {
    await expect(handleRewardEvent({ type: 'ORDER_CREATED', userId: YOK })).resolves.toBeUndefined();

    expect(yoklukKayitlari(uyari, YOK)[0]?.[1]).toEqual(expect.objectContaining({ reason: 'USER_NOT_FOUND' }));
    expect(await prisma.userRewardCampaign.count({ where: { userId: YOK } })).toBe(0);
  });

  it('K4 — aktif NEW_USER_DAILY kampanya yok: hatasız, NO_ACTIVE_CAMPAIGN kaydı', async () => {
    await prisma.rewardCampaign.update({ where: { id: gunluk }, data: { isActive: false } });
    try {
      await expect(handleRewardEvent({ type: 'ORDER_CREATED', userId: YARIS })).resolves.toBeUndefined();
      expect(yoklukKayitlari(uyari, YARIS)[0]?.[1]).toEqual(expect.objectContaining({ reason: 'NO_ACTIVE_CAMPAIGN' }));
      expect(await prisma.userRewardCampaign.count({ where: { userId: YARIS } })).toBe(0);
    } finally {
      await prisma.rewardCampaign.update({ where: { id: gunluk }, data: { isActive: true } });
    }
  });
});

describe('gerçek yarış → yeniden deneme sürer; çözülünce ödül yazılır', () => {
  it('Y1 — misafir değil + aktif kampanya + satır henüz yok: iş FIRLATIR (BullMQ yeniden dener), yokluk kaydı yok', async () => {
    const e = await hata(handleRewardEvent({ type: 'USER_LOGIN', userId: YARIS }));

    expect(e).not.toBeNull();
    // Worker'a giden: prismaProblems sarmalı (500), iç sebep `details.error`.
    const ic = (e as { details?: { error?: Error } }).details?.error;
    expect(ic?.message).toMatch(/not found yet/);
    expect(yoklukKayitlari(uyari, YARIS)).toHaveLength(0);
    expect(sendNotificationEvent).not.toHaveBeenCalled();
  });

  it('Y1b — yalnız FIRST_N satırı olan kullanıcı da yarışta sayılır (pencere kuralı yalnız NEW_USER_DAILY satırına bakar)', async () => {
    const ilkN = await prisma.rewardCampaign.create({
      data: { name: 'TEST · X373 First N', type: 'FIRST_N_USERS', isActive: true, maxParticipants: 10_000 },
    });
    await kullanici(YARIS_ILKN, false);
    await prisma.userRewardCampaign.create({
      data: { userId: YARIS_ILKN, campaignId: ilkN.id, status: 'COMPLETED', startDate: new Date(), endDate: new Date() },
    });

    const e = await hata(handleRewardEvent({ type: 'ORDER_CREATED', userId: YARIS_ILKN }));

    expect((e as { details?: { error?: Error } } | null)?.details?.error?.message).toMatch(/not found yet/);
    expect(yoklukKayitlari(uyari, YARIS_ILKN)).toHaveLength(0);
  });

  it('Y2 — USER_CREATED koşunca aynı olay ödülü yazar (ilerleme talep edildi, DAILY_REWARD_CLAIM, bildirim)', async () => {
    await handleRewardEvent({ type: 'USER_CREATED', userId: YARIS });
    expect(await prisma.userRewardCampaign.count({ where: { userId: YARIS, campaignId: gunluk } })).toBe(1);
    jest.mocked(sendNotificationEvent).mockClear();

    await expect(handleRewardEvent({ type: 'USER_LOGIN', userId: YARIS })).resolves.toBeUndefined();

    const gun1 = await prisma.userRewardProgress.findFirstOrThrow({
      where: { userId: YARIS, campaignId: gunluk, dayIndex: 1 },
    });
    expect(gun1.claimedAt).not.toBeNull();
    expect(gun1.claimedAmountUsd.toString()).toBe('5');
    const hareket = await prisma.memoryCoreTransaction.findMany({
      where: { memoryCore: { userId: YARIS }, referenceType: 'DAILY_REWARD_CLAIM' },
    });
    expect(hareket).toHaveLength(1);
    expect(hareket[0].amount.toString()).toBe('5');
    expect(sendNotificationEvent).toHaveBeenCalledWith(
      expect.objectContaining({ userId: YARIS, templateKey: 'daily_reward_claim' }),
    );
    expect(yoklukKayitlari(uyari, YARIS)).toHaveLength(0);
  });
});

/**
 * X373 ek — kampanyadan ÖNCE doğmuş, misafir olmayan kullanıcı (dev DB'de 12):
 * satır yok, aktif kampanya var. Satırı açan yol (`USER_CREATED` işi) çoktan
 * koştu ⇒ yeniden deneme satır doğurmaz. Yarış yalnız iş hâlâ kuyruktaysa ya
 * da kişi yeniden deneme ufku içinde doğduysa/bağlandıysa.
 */
describe('kampanyadan önce doğmuş kullanıcı · USER_CREATED yolu bitti mi?', () => {
  const eski = () => new Date(Date.now() - 2 * YENIDEN_DENEME_UFKU_MS);

  it('U0 — ufuk kuyruk ayarından: 5 deneme · üstel 1 sn → 1+2+4+8 bekleme + 16 pay = 31 000 ms', () => {
    expect(YENIDEN_DENEME_UFKU_MS).toBe(31_000);
  });

  it('L1 — ufuktan eski + USER_CREATED işi kuyrukta yok: hatasız, SIGNUP_PATH_DONE kaydı, satır açılmaz', async () => {
    await kullanici(ESKI, false, { createdAt: eski() });

    await expect(handleRewardEvent({ type: 'ORDER_CREATED', userId: ESKI })).resolves.toBeUndefined();

    expect(yoklukKayitlari(uyari, ESKI)[0]?.[1]).toEqual(expect.objectContaining({ reason: 'SIGNUP_PATH_DONE' }));
    expect(await prisma.userRewardCampaign.count({ where: { userId: ESKI } })).toBe(0);
    expect(sendNotificationEvent).not.toHaveBeenCalled();
  });

  it('L2 — ufuktan eski AMA USER_CREATED işi hâlâ kuyrukta (worker gecikmesi): yarış, iş FIRLATIR', async () => {
    await kullanici(ESKI_KUYRUKTA, false, { createdAt: eski() });
    const is = await rewardQueue.add(
      'reward-event',
      { type: 'USER_CREATED', userId: ESKI_KUYRUKTA },
      { jobId: userCreatedJobId(ESKI_KUYRUKTA) },
    );
    try {
      const e = await hata(handleRewardEvent({ type: 'ORDER_CREATED', userId: ESKI_KUYRUKTA }));
      expect((e as { details?: { error?: Error } } | null)?.details?.error?.message).toMatch(/not found yet/);
      expect(yoklukKayitlari(uyari, ESKI_KUYRUKTA)).toHaveLength(0);
    } finally {
      await is.remove();
    }
  });

  it('L3 — eski doğum ama ufuk içinde bağlanmış misafir (`linkedAt` taze): yarış, iş FIRLATIR', async () => {
    await kullanici(ESKI_YENI_BAGLI, false, { createdAt: eski(), linkedAt: new Date() });

    const e = await hata(handleRewardEvent({ type: 'USER_LOGIN', userId: ESKI_YENI_BAGLI }));

    expect((e as { details?: { error?: Error } } | null)?.details?.error?.message).toMatch(/not found yet/);
    expect(yoklukKayitlari(uyari, ESKI_YENI_BAGLI)).toHaveLength(0);
  });

  it('L4 — sendRewardEvent USER_CREATED işini sabit kimlikle koyar; öteki olaylar kimliksiz', async () => {
    const is = await sendRewardEvent({ type: 'USER_CREATED', userId: YENI_KAYIT });
    const oteki = await sendRewardEvent({ type: 'ORDER_CREATED', userId: YENI_KAYIT });
    try {
      expect(is.id).toBe(userCreatedJobId(YENI_KAYIT));
      expect(await rewardQueue.getJob(userCreatedJobId(YENI_KAYIT))).toBeTruthy();
      expect(oteki.id).not.toBe(userCreatedJobId(YENI_KAYIT));
      expect(userCreatedJobId('a:b')).not.toContain(':');
    } finally {
      await is.remove();
      await oteki.remove();
    }
  });
});
