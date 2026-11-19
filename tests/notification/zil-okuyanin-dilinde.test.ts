/**
 * X309 · ZİL OKUYANIN DİLİNDE (2026-11-16) — DERSLER KARAR 166 · `X309-MIMARI-NOTU-2026-11-16.md` § 4.1.
 *
 * 🔴 NEDEN VAR: zil satırı yazım anında tek dilde donuyordu: cihaz yoksa
 * Classic / Pro / SK sabit TR (`notification.service.ts`), Train sabit EN.
 * İzinsiz oyuncu, web oyuncusu ve herkesin ilk satırı yanlış dildeydi.
 *
 * NE ÇİVİLER
 *  A · saf seçici (K2): `textByLang[dil]` → `textByLang.en` → saklı metin; bozuk alan yok sayılır.
 *  B · cihazsız kullanıcı (gerçek `sendNotification`, gerçek şablon): satır iki dilli,
 *      saklı metin EN + Etc/UTC, `deviceTokenId` boş (K1 + K3).
 *  C · cihazlı kullanıcı: `title · body · locale` cihazın dili (push metni, K3), alan yine iki dilli.
 *  D · override'lı satır tek dillidir → alan yazılmaz (K1).
 *  E · liste ucu (gerçek `resolveLocale` + gerçek controller): tr → TR, en → EN, başlıksız → EN;
 *      alanı boş eski satır ve override'lı satır aynen; yanıt biçimi (anahtarlar) aynı.
 *  F · göç + taban yalnız ekler.
 */
import fs from 'fs';
import path from 'path';

import express from 'express';
import request from 'supertest';

import prisma from '../../src/core/config/db';
import { setSecureContext } from '../../src/core/config/context';
import errorMiddleware from '../../src/core/middlewares/error';
import { resolveLocale } from '../../src/middleware/resolveLocale';
import { sendNotification } from '../../src/features/notification/notification.service';
import {
  CIHAZSIZ_SAAT_DILIMI,
  CIHAZSIZ_YEREL,
  zilMetinleriKur,
  zilMetinleriOku,
  zilMetniSec,
} from '../../src/features/notification/delivery/delivery.text-by-lang';
import { createManyDeliveries } from '../../src/features/notification/delivery/delivery.service';
import { getUserNotificationsHandler } from '../../src/features/user/notification/user.notification.controller';
import { resetDatabase } from '../utils/resetDatabase';

const KOK = path.join(__dirname, '../..');
const UID = 'x309-cihazsiz';
const UID_CIHAZ = 'x309-cihazli';
const SABLON = 'test.x309.zil';

const EN = { title: 'Welcome aboard', body: 'Your 5 Gold is waiting.' };
const TR = { title: 'Aramıza hoş geldin', body: '5 Gold seni bekliyor.' };

async function kullanici(id: string) {
  await prisma.user.create({
    data: { id, username: id.replace(/-/g, '_'), email: null, isGuest: true, identities: { anonymous: [id] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
  });
}

/** Zil satırları (yazım sırası). */
const satirlar = (userId: string) => prisma.notificationDelivery.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });

beforeAll(async () => {
  await resetDatabase();
  await kullanici(UID);
  await kullanici(UID_CIHAZ);
  await prisma.notificationTemplate.create({
    data: {
      key: SABLON,
      title: 'Default title',
      body: 'Default body',
      variants: {
        create: [
          { locale: 'tr-TR', title: TR.title, body: '{{n}} Gold seni bekliyor.' },
          { locale: 'en-US', title: EN.title, body: 'Your {{n}} Gold is waiting.' },
        ],
      },
    },
  });
}, 90_000);

afterAll(async () => {
  await prisma.$disconnect();
});

// ═══ A · saf seçici ═══════════════════════════════════════════════════════

describe('A · zilMetniSec (K2) · zilMetinleriKur (K1)', () => {
  const satir = { title: 'saklı', body: 'saklı gövde', textByLang: { en: EN, tr: TR } };
  it('dilin metni; yoksa EN; alan yoksa saklı metin', () => {
    expect(zilMetniSec(satir, 'tr')).toEqual(TR);
    expect(zilMetniSec(satir, 'en')).toEqual(EN);
    expect(zilMetniSec({ ...satir, textByLang: { en: EN } }, 'tr')).toEqual(EN);
    expect(zilMetniSec({ title: 'saklı', body: 'saklı gövde', textByLang: null }, 'tr')).toEqual({ title: 'saklı', body: 'saklı gövde' });
    expect(zilMetniSec({ title: 'saklı', body: 'saklı gövde' }, 'en')).toEqual({ title: 'saklı', body: 'saklı gövde' });
  });
  it('bozuk alan yok sayılır (boş dize, dizi, eksik gövde)', () => {
    expect(zilMetinleriOku([EN])).toEqual({});
    expect(zilMetinleriOku({ tr: { title: '', body: 'x' }, en: { title: 'E' } })).toEqual({});
    expect(zilMetniSec({ title: 's', body: 'g', textByLang: { tr: { title: 1, body: 2 } } }, 'tr')).toEqual({ title: 's', body: 'g' });
  });
  it('iki dilden biri eksikse alan hiç kurulmaz', () => {
    expect(zilMetinleriKur((y) => (y === 'en-US' ? EN : TR))).toEqual({ en: EN, tr: TR });
    expect(zilMetinleriKur((y) => (y === 'en-US' ? EN : undefined))).toBeUndefined();
    expect(zilMetinleriKur((y) => (y === 'en-US' ? EN : { title: TR.title, body: '' }))).toBeUndefined();
  });
});

// ═══ B–D · üretici (gerçek sendNotification + gerçek şablon) ══════════════

describe('B · cihazsız kullanıcı: satır iki dilli, saklı metin EN + Etc/UTC, deviceTokenId boş', () => {
  it('karşılama satırı', async () => {
    await sendNotification({ userId: UID, topic: 'SYSTEM', templateKey: SABLON, data: { n: '5' } });
    const r = await satirlar(UID);
    expect(r).toHaveLength(1);
    const x = r[0]!;
    expect([x.title, x.body, x.locale, x.timezone, x.deviceTokenId]).toEqual([EN.title, EN.body, CIHAZSIZ_YEREL, CIHAZSIZ_SAAT_DILIMI, null]);
    expect([CIHAZSIZ_YEREL, CIHAZSIZ_SAAT_DILIMI]).toEqual(['en-US', 'Etc/UTC']);
    expect(x.textByLang).toEqual({ en: EN, tr: TR }); // değişken her dilde doldu
  }, 30_000);
});

describe('C · cihazlı kullanıcı: push metni cihazın dilinde (K3), alan yine iki dilli', () => {
  it('tr-TR cihaz', async () => {
    await prisma.deviceToken.create({ data: { id: 'x309-tr', userId: UID_CIHAZ, token: 'tok-x309-tr', platform: 'IOS', locale: 'tr-TR', timezone: 'Europe/Istanbul' } });
    await sendNotification({ userId: UID_CIHAZ, topic: 'SYSTEM', templateKey: SABLON, data: { n: '5' } });
    const [x] = await satirlar(UID_CIHAZ);
    expect([x!.title, x!.body, x!.locale, x!.timezone, x!.deviceTokenId]).toEqual([TR.title, TR.body, 'tr-TR', 'Europe/Istanbul', 'x309-tr']);
    expect(x!.textByLang).toEqual({ en: EN, tr: TR });
  }, 30_000);
});

describe('D · override tek dillidir → alan yazılmaz', () => {
  it('bodyOverride', async () => {
    await sendNotification({ userId: UID, topic: 'SYSTEM', templateKey: SABLON, bodyOverride: 'Özel gövde', data: { n: '5' } });
    const r = await satirlar(UID);
    expect(r).toHaveLength(2);
    expect([r[1]!.title, r[1]!.body, r[1]!.textByLang]).toEqual([EN.title, 'Özel gövde', null]);
  }, 30_000);
  it('zod alanı korur, biçimi bozuk alanı reddeder', async () => {
    await createManyDeliveries([{ userId: UID, title: 'Z', body: 'Z', textByLang: { en: EN, tr: TR }, dedupeKey: 'x309-zod' }]);
    expect((await prisma.notificationDelivery.findUnique({ where: { dedupeKey: 'x309-zod' } }))!.textByLang).toEqual({ en: EN, tr: TR });
    await expect(createManyDeliveries([{ userId: UID, title: 'Z', body: 'Z', textByLang: { en: EN }, dedupeKey: 'x309-zod-2' }])).rejects.toBeDefined();
    await prisma.notificationDelivery.delete({ where: { dedupeKey: 'x309-zod' } });
  }, 30_000);
});

// ═══ E · liste ucu (gerçek resolveLocale + gerçek controller) ═════════════

describe('E · GET /users/:id/notifications okuyanın dilinde; biçim aynı', () => {
  const app = express();
  app.use(resolveLocale);
  app.use((_req, _res, next) => void setSecureContext({ userId: UID, roles: ['USER'], permissions: [] }, async () => next()));
  app.get('/n', getUserNotificationsHandler as express.RequestHandler);
  app.use(errorMiddleware);

  beforeAll(async () => {
    // Alanı boş eski satır (inişten önce yazılmış; geri doldurma yok).
    await prisma.notificationDelivery.create({ data: { userId: UID, title: 'Eski TR başlık', body: 'Eski TR gövde', locale: 'tr-TR', timezone: 'Europe/Istanbul', createdAt: new Date('2026-10-01T00:00:00Z') /* #385: inişten önceki sabit an; S6 BLOK_GUNU öncesi */ } });
    // Push işçisinin cihazsız yolu (`push.service.ts` › markInAppDeliveriesAsSent) ile aynı.
    await prisma.notificationDelivery.updateMany({ where: { userId: UID }, data: { status: 'SENT', sentAt: new Date(), providerMsgId: 'IN_APP_ONLY' } });
  }, 30_000);

  const liste = async (dil?: string) => {
    const q = request(app).get('/n');
    const r = await (dil === undefined ? q : q.set('Accept-Language', dil));
    expect(r.status).toBe(200);
    const veri = r.body.data as Array<Record<string, unknown>>;
    return veri;
  };
  const metinler = (v: Array<Record<string, unknown>>) =>
    v.map((x) => [x.title, x.body]).sort((a, b) => String(a[1]).localeCompare(String(b[1])));

  it('tr → TR · en → EN · başlıksız → EN · tr-CY → TR · de → EN', async () => {
    const tr = metinler(await liste('tr-TR'));
    const en = metinler(await liste('en-US'));
    const yok = metinler(await liste());
    const trCy = metinler(await liste('tr-CY,en;q=0.8'));
    const de = metinler(await liste('de-DE'));
    const ESKI = ['Eski TR başlık', 'Eski TR gövde'];
    const OVERRIDE = [EN.title, 'Özel gövde'];
    expect(tr).toEqual(metinler([{ title: TR.title, body: TR.body }, { title: ESKI[0], body: ESKI[1] }, { title: OVERRIDE[0], body: OVERRIDE[1] }]));
    expect(en).toEqual(metinler([{ title: EN.title, body: EN.body }, { title: ESKI[0], body: ESKI[1] }, { title: OVERRIDE[0], body: OVERRIDE[1] }]));
    expect(yok).toEqual(en);
    expect(trCy).toEqual(tr);
    expect(de).toEqual(en);
  }, 30_000);

  it('yanıt biçimi aynı: anahtarlar ve sıraları değişmedi, textByLang istemciye gitmez', async () => {
    for (const x of await liste('tr-TR')) {
      expect(Object.keys(x)).toEqual(['id', 'title', 'body', 'deepLink', 'imageUrl', 'sentAt', 'openedAt', 'topic']);
    }
  }, 30_000);

  it('saklı sütunlar okumayla değişmez (push metni ve eski satır aynen)', async () => {
    const r = await satirlar(UID);
    expect(r.map((x) => [x.title, x.body])).toEqual([
      ['Eski TR başlık', 'Eski TR gövde'],
      [EN.title, EN.body],
      [EN.title, 'Özel gövde'],
    ]);
  }, 30_000);
});

// ═══ G · kampanya üreticisi (gerçek executeNotificationCampaign) ═════════

describe('G · kampanya: iki dil her zaman çözülür; cihazsız satır EN + Etc/UTC; override tek dilli', () => {
  const SABLON_K = 'test.x309.kampanya';
  const K_EN = { title: 'Weekly recap', body: 'Your week on the highway.' };
  const K_TR = { title: 'Haftalık özet', body: 'Otobandaki haftan.' };
  let sablonId: string;
  beforeAll(async () => {
    const t = await prisma.notificationTemplate.create({
      data: {
        key: SABLON_K,
        title: 'Default',
        body: 'Default',
        // ⚠ ÖLÇÜLDÜ (X309, kapsam dışı → rapor): `data`sız şablon + `data`sız kampanya bugün
        // `dataJson: null` üretir ve zod (`delivery.schema.ts`) bütün partiyi 400 ile reddeder.
        data: { kaynak: 'x309' },
        variants: { create: [{ locale: 'tr-TR', ...K_TR }, { locale: 'en-US', ...K_EN }] },
      },
    });
    sablonId = t.id;
  }, 30_000);
  // Kampanya modülü yalnız burada yüklenir (kuyruk / zamanlayıcı bağımlılıkları öteki bölümlere sızmasın).
  const calistir = async (veri: { titleOverride?: string }) => {
    const { executeNotificationCampaign } = await import('../../src/features/notification/campaign/campaign.service');
    const c = await prisma.notificationCampaign.create({ data: { name: `x309-${Date.now()}`, includeTopics: ['SYSTEM'], templateId: sablonId, ...veri } });
    await executeNotificationCampaign(c.id);
    return prisma.notificationDelivery.findMany({ where: { campaignId: c.id } });
  };

  it('override yok: cihazsız EN + Etc/UTC, cihazlı TR (push metni); ikisi de iki dilli', async () => {
    const r = await calistir({});
    const cihazsiz = r.find((x) => x.userId === UID)!;
    const cihazli = r.find((x) => x.userId === UID_CIHAZ)!;
    expect([cihazsiz.title, cihazsiz.body, cihazsiz.locale, cihazsiz.timezone, cihazsiz.deviceTokenId]).toEqual([K_EN.title, K_EN.body, 'en-US', 'Etc/UTC', null]);
    expect([cihazli.title, cihazli.locale, cihazli.deviceTokenId]).toEqual([K_TR.title, 'tr-TR', 'x309-tr']);
    expect(cihazsiz.textByLang).toEqual({ en: K_EN, tr: K_TR });
    expect(cihazli.textByLang).toEqual({ en: K_EN, tr: K_TR });
  }, 60_000);

  it('titleOverride: satırlarda alan yazılmaz', async () => {
    const r = await calistir({ titleOverride: 'Tek dilli başlık' });
    expect(r.length).toBeGreaterThanOrEqual(2);
    expect(r.every((x) => x.title === 'Tek dilli başlık' && x.textByLang === null)).toBe(true);
  }, 60_000);
});

// ═══ F · göç + taban yalnız ekler ═════════════════════════════════════════

describe('F · göç ve 0_baseline aynası', () => {
  const GOC = path.join(KOK, 'prisma/migrations/20261116120000_notification_delivery_text_by_lang/migration.sql');
  const TABAN = path.join(KOK, 'prisma/migrations/0_baseline/migration.sql');

  it('göçün tek ifadesi: nullable sütun ekler (IF NOT EXISTS); silme / daraltma / veri yazımı yok', () => {
    const ifadeler = fs
      .readFileSync(GOC, 'utf8')
      .split('\n')
      .filter((s) => !s.trim().startsWith('--'))
      .join('\n')
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);
    expect(ifadeler).toEqual(['ALTER TABLE "NotificationDelivery" ADD COLUMN IF NOT EXISTS "textByLang" JSONB']);
  });

  it('taban NotificationDelivery tablosu şemanın her sütununu taşır (textByLang dahil, NOT NULL değil)', () => {
    const taban = fs.readFileSync(TABAN, 'utf8');
    const blok = /CREATE TABLE "NotificationDelivery" \(([\s\S]*?)\n\);/.exec(taban)![1]!;
    const sutunlar = [...blok.matchAll(/^\s+"(\w+)"\s/gm)].map((m) => m[1]);
    expect(blok).toMatch(/^\s+"textByLang" JSONB,$/m);
    const sema = fs.readFileSync(path.join(KOK, 'prisma/schema.prisma'), 'utf8');
    const model = /^model NotificationDelivery \{([\s\S]*?)^\}/m.exec(sema)![1]!;
    const skaler = [...model.matchAll(/^\s+(\w+)\s+(String|Int|DateTime|Json|DeliveryStatus|NotificationTopic)\??\s/gm)].map((m) => m[1]);
    expect(skaler.length).toBeGreaterThan(20); // vakum
    expect([...sutunlar].sort()).toEqual([...skaler].sort());
  });
});
