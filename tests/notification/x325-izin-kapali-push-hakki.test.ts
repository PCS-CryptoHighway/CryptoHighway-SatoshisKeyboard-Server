/**
 * X325 (i) — bildirim iznini kapatan cihaz Train'in günlük push hakkını YAKMAZ.
 *
 * Kusur: izni sonradan kapatan oyuncunun cihaz satırı `enabled=true` kalıyor;
 * push yolu görünmeyen push'u SENT yazıyor ve Train'in günde 1 push hakkı o
 * görünmeyen push'a harcanıyor. Sunucu «izin kapandı»yı kendi başına
 * öğrenemez; istemci `DELETE /notifications/devices/:id` (→ `revokeDeviceToken`)
 * çağırır. Bu süit o çağrının ardından sunucunun doğru davrandığını çiviler.
 *
 * (a) revoke sonrası aksiyon olayı → zil var, push yok, `cihaz-yok`, hak 0.
 * (b) aynı gün ikinci aksiyon olayında da hak yanmamış.
 * (c) `sendNotification` cihazsız dala düşer; `processPushBatch` → IN_APP_ONLY.
 * (d) karşı test: revoke yoksa push:true ve hak 1 (bugünkü kusurun belgesi).
 * (e) süzgecin iki ayağı ayrı ayrı: `revokedAt` dolu / `enabled:false` tek başına `cihaz-yok`.
 *
 * Gerçek cihazda izin kapalıyken FCM'in ne döndüğü: ölçülemedi (cihaz gerekir).
 */
jest.mock('../../src/core/firebase/push.service', () => ({
  sendPushNotificationBatch: jest.fn(async (m: unknown[]) => m.map((_, i) => ({ success: true, messageId: `fcm-${i}` }))),
}));

import { NotificationTopic } from '@prisma/client';
import prisma from '../../src/core/config/db';
import {
  createOrRefreshDeviceToken,
  revokeDeviceToken,
} from '../../src/features/notification/device/device.service';
import { PUSH_ISARETI, bildir, bugunkuPushSayisi, type TrainBildirimi } from '../../src/features/sk-train/bildirim';
import { sendNotification } from '../../src/features/notification/notification.service';
import { processPushBatch } from '../../src/features/notification/push/push.service';
import { resetDatabase } from '../utils/resetDatabase';

const EK = `x325i${Date.now()}`;
const SABLON = `test.${EK}.zil`;
const AN = new Date();

async function kullanici(ad: string): Promise<string> {
  const id = `${EK}-${ad}`;
  await prisma.user.create({
    data: {
      id,
      username: id.replace(/-/g, '_'),
      email: null,
      isGuest: true,
      identities: { anonymous: [id] },
      provider: 'anonymous',
      platform: 'IOS',
      isVerified: false,
      status: 'ACTIVE',
      birthDate: new Date('2000-01-01'),
    },
  });
  return id;
}

const kaydet = (userId: string) =>
  createOrRefreshDeviceToken({
    userId,
    token: `${userId}-token`,
    platform: 'IOS',
    locale: 'tr-TR',
    timezone: 'Europe/Istanbul',
    appVersion: '2.0',
  });

const olay = (userId: string, ad: string): TrainBildirimi => ({
  userId,
  olay: `sinyal:${ad}`,
  aksiyon: true,
  konu: NotificationTopic.SIGNAL,
  metin: { en: { baslik: 'Train', govde: 'Act now' }, tr: { baslik: 'Train', govde: 'Şimdi' } },
});

const zilSatiri = (userId: string, ad: string) =>
  prisma.notificationDelivery.findFirstOrThrow({ where: { userId, dedupeKey: { endsWith: `:sinyal:${ad}` } } });

beforeAll(async () => {
  await resetDatabase();
  await prisma.notificationTemplate.create({
    data: {
      key: SABLON,
      title: 'Default title',
      body: 'Default body',
      variants: {
        create: [
          { locale: 'tr-TR', title: 'Başlık', body: 'Gövde' },
          { locale: 'en-US', title: 'Title', body: 'Body' },
        ],
      },
    },
  });
}, 180_000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('X325 (i) — izin kapandı (revoke) → Train push hakkı yanmaz', () => {
  let uid: string;

  beforeAll(async () => {
    uid = await kullanici('revoke');
    const d = await kaydet(uid);
    // İstemcinin «izin kapandı» çağrısı.
    await revokeDeviceToken(d.id, uid, 'permission_denied');
  });

  it('(a) aksiyon olayı → zil var, push yok, neden cihaz-yok; hak 0', async () => {
    const s = await bildir(olay(uid, 'a1'), AN);
    expect(s).toEqual({ zil: true, push: false, neden: 'cihaz-yok' });
    const satir = await zilSatiri(uid, 'a1');
    expect(satir.deviceTokenId).toBeNull();
    expect((satir.dataJson as Record<string, unknown>)[PUSH_ISARETI]).toBeUndefined();
    expect(await bugunkuPushSayisi(prisma, uid, AN)).toBe(0);
  }, 60_000);

  it('(b) aynı gün ikinci aksiyon olayında da hak yanmamış', async () => {
    const s = await bildir(olay(uid, 'a2'), AN);
    expect(s.push).toBe(false);
    expect(s.neden).toBe('cihaz-yok');
    expect(await bugunkuPushSayisi(prisma, uid, AN)).toBe(0);
  }, 60_000);

  it('(c) sendNotification cihazsız dala düşer; processPushBatch → IN_APP_ONLY', async () => {
    await sendNotification({ userId: uid, topic: NotificationTopic.SYSTEM, templateKey: SABLON });
    const satir = await prisma.notificationDelivery.findFirstOrThrow({
      where: { userId: uid, dedupeKey: null },
      orderBy: { createdAt: 'desc' },
    });
    expect(satir.deviceTokenId).toBeNull();
    // Train satırları (a1, a2) da kuyrukta; hepsi cihazsız → IN_APP_ONLY.
    await processPushBatch();
    const sonra = await prisma.notificationDelivery.findUniqueOrThrow({ where: { id: satir.id } });
    expect(sonra.providerMsgId).toBe('IN_APP_ONLY');
  }, 60_000);
});

describe('X325 (i) — karşı test: revoke YOKSA hak yanar (bugünkü kusur)', () => {
  it('(d) izin kapalı ama cihaz satırı etkin → push:true, hak 1', async () => {
    const uid = await kullanici('revokesiz');
    await kaydet(uid);
    const s = await bildir(olay(uid, 'd1'), AN);
    expect(s).toEqual({ zil: true, push: true });
    expect(await bugunkuPushSayisi(prisma, uid, AN)).toBe(1);
  }, 60_000);
});

describe('X325 (i) — etkin cihaz süzgecinin iki ayağı ayrı ayrı', () => {
  it('(e1) enabled:true ama revokedAt dolu → cihaz-yok', async () => {
    const uid = await kullanici('revokedat');
    const d = await kaydet(uid);
    await prisma.deviceToken.update({ where: { id: d.id }, data: { enabled: true, revokedAt: new Date() } });
    const s = await bildir(olay(uid, 'e1'), AN);
    expect(s.neden).toBe('cihaz-yok');
    expect(await bugunkuPushSayisi(prisma, uid, AN)).toBe(0);
  }, 60_000);

  it('(e2) enabled:false ve revokedAt null → cihaz-yok', async () => {
    const uid = await kullanici('disabled');
    const d = await kaydet(uid);
    await prisma.deviceToken.update({ where: { id: d.id }, data: { enabled: false, revokedAt: null } });
    const s = await bildir(olay(uid, 'e2'), AN);
    expect(s.neden).toBe('cihaz-yok');
    expect(await bugunkuPushSayisi(prisma, uid, AN)).toBe(0);
  }, 60_000);
});
