/**
 * X325 (ii) — sunucu `UserNotificationPreference.locale/timezone` UYDURMAZ.
 *
 * Eskiden dört yer kendi değerini yazıyordu: hesap doğumu (`user.service`,
 * 'tr-TR'/'Europe/Istanbul'), `getUserNotificationPreference` (aynı),
 * `checkUserNotificationPreference` ('en-US'/'Etc/UTC') ve tohum. Hiçbiri
 * ölçülmüş değildi. Artık bilinmiyorsa yazılmaz: sütun NULL kalır.
 *
 * GET yanıt biçimi AYNI kalır (KARAR 149/151): iOS (bugünkü + App Store 1.3)
 * ve RN `locale`/`timezone`u `String` (non-optional) çözer. Dolgu yalnız
 * yanıttadır: dil ← Accept-Language, saat dilimi ← en son görülen etkin
 * cihaz, yoksa `Etc/UTC`. DB'ye yazılmaz.
 */
jest.mock('../../src/features/reward/reward.queue', () => ({
  REWARD_QUEUE_NAME: 'reward-event-queue',
  sendRewardEvent: jest.fn().mockResolvedValue(undefined),
}));

import fs from 'fs';
import path from 'path';
import express, { type NextFunction, type Request, type Response } from 'express';
import request from 'supertest';
import { NotificationTopic } from '@prisma/client';

import prisma from '../../src/core/config/db';
import errorMiddleware from '../../src/core/middlewares/error';
import { validator } from '../../src/core/middlewares/validator';
import { resolveLocale } from '../../src/middleware/resolveLocale';
import { createUser } from '../../src/features/user/user.service';
import {
  checkUserNotificationPreference,
  createOrUpdateUserNotificationPreference,
  getUserNotificationPreference,
} from '../../src/features/notification/preference/preference.service';
import { createUserNotificationPreferenceRequestSchema } from '../../src/features/notification/preference/preference.schema';
import {
  createOrUpdateUserNotificationPreferenceHandler,
  getUserNotificationPreferenceHandler,
} from '../../src/features/notification/preference/preference.controller';
import { createOrRefreshDeviceToken } from '../../src/features/notification/device/device.service';
import { resetDatabase } from '../utils/resetDatabase';

const KOK = path.join(__dirname, '../..');
const EK = `x325d${Date.now()}`;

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

const satir = (userId: string) => prisma.userNotificationPreference.findUnique({ where: { userId } });

/** Gerçek handler'lar; kimlik `x-test-uid` başlığından (izin katmanı bu süitin konusu değil). */
function uygulama() {
  const app = express();
  app.use(express.json());
  app.use(resolveLocale);
  app.use((req: Request, _res: Response, next: NextFunction) => {
    (req as unknown as { user: { uid: string } }).user = { uid: String(req.headers['x-test-uid']) };
    next();
  });
  app.get('/notifications/preferences', getUserNotificationPreferenceHandler as never);
  app.post(
    '/notifications/preferences',
    validator(createUserNotificationPreferenceRequestSchema),
    createOrUpdateUserNotificationPreferenceHandler as never,
  );
  app.use(errorMiddleware);
  return app;
}

beforeAll(async () => {
  await resetDatabase();
  await prisma.role.upsert({ where: { name: 'USER' }, update: {}, create: { name: 'USER', status: 'ACTIVE' } });
}, 180_000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('X325 (ii) — sunucu yazımı uydurmaz', () => {
  it('(a) yeni hesap (createUser yolu) → tercih satırı locale=null, timezone=null', async () => {
    const id = `${EK}-hesap`;
    await createUser({
      id,
      email: `${id}@t.local`,
      provider: 'password',
      identities: {},
      platform: 'IOS',
      username: id.replace(/-/g, '_').slice(0, 20),
      status: 'ACTIVE',
      isVerified: false,
      birthDate: new Date('2000-01-01'),
    });
    // Tercih yazımı createUser içinde fire-and-forget — satır doğana dek bekle.
    let kayit = await satir(id);
    for (let i = 0; !kayit && i < 50; i++) {
      await new Promise((r) => setTimeout(r, 100));
      kayit = await satir(id);
    }
    expect(kayit).not.toBeNull();
    expect(kayit!.locale).toBeNull();
    expect(kayit!.timezone).toBeNull();
  }, 60_000);

  it('(b1) getUserNotificationPreference satır doğururken null yazar', async () => {
    const uid = await kullanici('get');
    await getUserNotificationPreference(uid);
    const kayit = await satir(uid);
    expect(kayit!.locale).toBeNull();
    expect(kayit!.timezone).toBeNull();
  }, 60_000);

  it('(b2) checkUserNotificationPreference satır doğururken null yazar', async () => {
    const uid = await kullanici('check');
    await checkUserNotificationPreference(uid, NotificationTopic.TRADE);
    const kayit = await satir(uid);
    expect(kayit!.locale).toBeNull();
    expect(kayit!.timezone).toBeNull();
  }, 60_000);

  it('(e) istemci POST değeri yazılır; sonraki iç upsert (locale\'siz) onu EZMEZ', async () => {
    const uid = await kullanici('post');
    const res = await request(uygulama())
      .post('/notifications/preferences')
      .set('x-test-uid', uid)
      .send({ pushEnabled: true, locale: 'tr-TR', timezone: 'America/New_York', allowedTopics: ['TRADE'] });
    expect(res.status).toBe(200);
    await createOrUpdateUserNotificationPreference({ userId: uid, pushEnabled: false, allowedTopics: ['TRADE'] });
    const kayit = await satir(uid);
    expect(kayit!.pushEnabled).toBe(false);
    expect(kayit!.locale).toBe('tr-TR');
    expect(kayit!.timezone).toBe('America/New_York');
  }, 60_000);

  it('(f) POST şeması locale olmadan 400 (istek sözleşmesi değişmedi)', async () => {
    const uid = await kullanici('post400');
    const res = await request(uygulama())
      .post('/notifications/preferences')
      .set('x-test-uid', uid)
      .send({ pushEnabled: true, timezone: 'Etc/UTC', allowedTopics: ['TRADE'] });
    expect(res.status).toBe(400);
    expect(await satir(uid)).toBeNull();
  }, 60_000);
});

describe('X325 (ii) — GET yanıt biçimi aynı, dolgu yalnız yanıtta', () => {
  it('(c1) Accept-Language tr-TR → tr-TR; cihazsız → Etc/UTC; iki alan da string', async () => {
    const uid = await kullanici('gettr');
    const res = await request(uygulama()).get('/notifications/preferences').set('x-test-uid', uid).set('Accept-Language', 'tr-TR');
    expect(res.status).toBe(200);
    expect(res.body.data.locale).toBe('tr-TR');
    expect(res.body.data.timezone).toBe('Etc/UTC');
    expect(typeof res.body.data.locale).toBe('string');
    expect(typeof res.body.data.timezone).toBe('string');
    // (d) GET sonrası DB satırı hâlâ null.
    const kayit = await satir(uid);
    expect(kayit!.locale).toBeNull();
    expect(kayit!.timezone).toBeNull();
  }, 60_000);

  it('(c2) Accept-Language en-US → en-US', async () => {
    const uid = await kullanici('geten');
    const res = await request(uygulama()).get('/notifications/preferences').set('x-test-uid', uid).set('Accept-Language', 'en-US');
    expect(res.body.data.locale).toBe('en-US');
  }, 60_000);

  it('(c3) başlıksız → en-US', async () => {
    const uid = await kullanici('getnone');
    const res = await request(uygulama()).get('/notifications/preferences').set('x-test-uid', uid);
    expect(res.status).toBe(200);
    expect(res.body.data.locale).toBe('en-US');
  }, 60_000);

  it('(c4) etkin cihaz varsa timezone cihazın değeri; DB yine null', async () => {
    const uid = await kullanici('getcihaz');
    await createOrRefreshDeviceToken({
      userId: uid,
      token: `${uid}-token`,
      platform: 'IOS',
      locale: 'tr-TR',
      timezone: 'Asia/Tokyo',
      appVersion: '2.0',
    });
    const res = await request(uygulama()).get('/notifications/preferences').set('x-test-uid', uid).set('Accept-Language', 'tr');
    expect(res.body.data.timezone).toBe('Asia/Tokyo');
    expect(res.body.data.locale).toBe('tr-TR');
    const kayit = await satir(uid);
    expect(kayit!.locale).toBeNull();
    expect(kayit!.timezone).toBeNull();
  }, 60_000);

  it('(c5) satırda gerçek değer varsa dolgu ona dokunmaz', async () => {
    const uid = await kullanici('getgercek');
    await createOrUpdateUserNotificationPreference({
      userId: uid,
      pushEnabled: true,
      locale: 'en-US',
      timezone: 'America/New_York',
      allowedTopics: ['TRADE'],
    });
    const res = await request(uygulama()).get('/notifications/preferences').set('x-test-uid', uid).set('Accept-Language', 'tr-TR');
    expect(res.body.data.locale).toBe('en-US');
    expect(res.body.data.timezone).toBe('America/New_York');
  }, 60_000);
});

describe('X325 (ii) — kaynak nöbeti (tohum koşulmaz; M9)', () => {
  it('tercih yazan dosyalarda sabit dil/saat dilimi yok', () => {
    const dosyalar = [
      'src/seed/start.ts',
      'src/features/user/user.service.ts',
      'src/features/notification/preference/preference.service.ts',
    ];
    for (const d of dosyalar) {
      const yorumsuz = fs
        .readFileSync(path.join(KOK, d), 'utf8')
        .split('\n')
        .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
        .join('\n');
      for (const sabit of ["'tr-TR'", "'Europe/Istanbul'", "'en-US'", "'Etc/UTC'"]) {
        expect({ dosya: d, sabit, var: yorumsuz.includes(sabit) }).toEqual({ dosya: d, sabit, var: false });
      }
    }
  });
});
