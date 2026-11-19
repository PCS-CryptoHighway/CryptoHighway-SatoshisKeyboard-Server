/**
 * X326 — `data`sız şablon + `data`sız kampanya bütün partiyi 400'e düşürüyordu.
 *
 * Kök (taban db5b9b7c / d6b0b8a9):
 *   campaign.service.ts:158 `dataJson: campaign.data ?? content?.dataJson` (cihazlı satır)
 *   campaign.service.ts:198 `dataJson: campaign.data ?? fallback?.dataJson` (cihazsız satır)
 *   template.service.ts:167 `dataJson: Prisma.JsonValue | null` → şablonda `data` yoksa `null`.
 *   delivery.schema.ts:18 `dataJson: z.record(...).optional()` → çıplak `null` REDDEDİLİR;
 *   delivery.service.ts:39-44 tek geçersiz satır bütün partiyi düşürür → kampanya kimseye inmez.
 *
 * Onarım: değer yoksa alan HİÇ yazılmaz (`?? undefined`; KARAR 166 K1 «alan hiç
 * yazılmaz, çıplak null değil»). Şema gevşetilmez.
 *
 * Kalıp: `zil-okuyanin-dilinde.test.ts` (kullanıcı / cihaz / şablon) — kendi anahtarlarıyla.
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';

const UID_CIHAZSIZ = 'x326-cihazsiz';
const UID_CIHAZLI = 'x326-cihazli';
const K_EN = { title: 'Weekly recap', body: 'Your week on the highway.' };
const K_TR = { title: 'Haftalık özet', body: 'Otobandaki haftan.' };

async function kullanici(id: string) {
  await prisma.user.create({
    data: { id, username: id.replace(/-/g, '_'), email: null, isGuest: true, identities: { anonymous: [id] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
  });
  // Kampanya alıcıları tercih satırından seçilir (`getEligibleUserIdsForCampaign`).
  await prisma.userNotificationPreference.create({ data: { userId: id, pushEnabled: true, allowedTopics: ['SYSTEM'] } });
}

async function sablon(key: string, data?: Record<string, string>) {
  const t = await prisma.notificationTemplate.create({
    data: {
      key,
      title: 'Default',
      body: 'Default',
      ...(data ? { data } : {}),
      // Varyantlarda da `data` yok.
      variants: { create: [{ locale: 'tr-TR', ...K_TR }, { locale: 'en-US', ...K_EN }] },
    },
  });
  return t.id;
}

/** Kampanya modülü `await import` ile (kuyruk / zamanlayıcı bağımlılıkları üst düzeye sızmasın). */
async function calistir(templateId: string, veri: { data?: Record<string, string> } = {}) {
  const { executeNotificationCampaign } = await import('../../src/features/notification/campaign/campaign.service');
  const c = await prisma.notificationCampaign.create({
    data: { name: `x326-${Date.now()}-${Math.random()}`, includeTopics: ['SYSTEM'], templateId, ...veri },
  });
  await executeNotificationCampaign(c.id);
  const satirlar = await prisma.notificationDelivery.findMany({
    where: { campaignId: c.id, userId: { in: [UID_CIHAZSIZ, UID_CIHAZLI] } },
  });
  return {
    cihazsiz: satirlar.find((x) => x.userId === UID_CIHAZSIZ),
    cihazli: satirlar.find((x) => x.userId === UID_CIHAZLI),
  };
}

beforeAll(async () => {
  await resetDatabase();
  await kullanici(UID_CIHAZSIZ);
  await kullanici(UID_CIHAZLI);
  await prisma.deviceToken.create({
    data: { id: 'x326-tr', userId: UID_CIHAZLI, token: 'tok-x326-tr', platform: 'IOS', locale: 'tr-TR', timezone: 'Europe/Istanbul' },
  });
}, 180_000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('X326 — data\'sız şablon + data\'sız kampanya teslim edilir', () => {
  let r: Awaited<ReturnType<typeof calistir>>;
  beforeAll(async () => {
    r = await calistir(await sablon('test.x326.datasiz'));
  }, 60_000);

  it('(a1) cihazlı kullanıcının satırı var, deviceTokenId dolu', () => {
    expect(r.cihazli).toBeDefined();
    expect(r.cihazli!.deviceTokenId).toBe('x326-tr');
  });

  it('(a2) cihazsız kullanıcının satırı var, deviceTokenId null', () => {
    expect(r.cihazsiz).toBeDefined();
    expect(r.cihazsiz!.deviceTokenId).toBeNull();
  });

  it('(b) dataJson DB\'de SQL NULL (JSON null değil)', async () => {
    expect(r.cihazli!.dataJson).toBeNull();
    expect(r.cihazsiz!.dataJson).toBeNull();
    const ham = await prisma.$queryRaw<Array<{ sql_null: boolean }>>`
      SELECT ("dataJson" IS NULL) AS sql_null FROM "NotificationDelivery" WHERE id IN (${r.cihazli!.id}, ${r.cihazsiz!.id})`;
    expect(ham.map((x) => x.sql_null)).toEqual([true, true]);
  });

  it('(c) textByLang iki dilli', () => {
    for (const s of [r.cihazli!, r.cihazsiz!]) {
      expect(s.textByLang).toEqual({ en: K_EN, tr: K_TR });
    }
  });
});

describe('X326 — gerileme yok: data verildiğinde yazılır', () => {
  it('(d) kampanya data\'sı iki satır türüne de yazılır', async () => {
    const r = await calistir(await sablon('test.x326.datasiz-d'), { data: { kaynak: 'kampanya' } });
    expect(r.cihazli!.dataJson).toEqual({ kaynak: 'kampanya' });
    expect(r.cihazsiz!.dataJson).toEqual({ kaynak: 'kampanya' });
  }, 60_000);

  it('(e) şablonda data var, kampanyada yok → şablonunki yazılır', async () => {
    const r = await calistir(await sablon('test.x326.sablon-data', { kaynak: 'sablon' }));
    expect(r.cihazli!.dataJson).toEqual({ kaynak: 'sablon' });
    expect(r.cihazsiz!.dataJson).toEqual({ kaynak: 'sablon' });
  }, 60_000);
});
