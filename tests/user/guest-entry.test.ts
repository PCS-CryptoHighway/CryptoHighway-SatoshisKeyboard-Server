import request from 'supertest';
import prisma from '../../src/core/config/db';
import app from '../../src/app';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { handleRewardEvent } from '../../src/features/reward/reward.service';
import redisClient from '../../src/core/config/redis';
import {
  seedGames,
  seedCategories,
  seedItems,
  seedMasterItems,
} from '../../src/seed/start';

/**
 * MİSAFİR S3 — YARATILIŞ + BAĞLAMA SÖZLEŞMESİ (MISAFIR_GIRIS_TASARIM §2.1/§2.2).
 *
 * Kilitlenen invariantlar:
 *  1. GUEST_ENABLED kapalı (default) → 403 GUEST_DISABLED — karanlık doğum.
 *  2. Flag açıkken anonim token → 201; kod adı SUNUCUDAN (6-20, harfle
 *     başlar, şema kuralına uyar), email null, isGuest true, USER rolü +
 *     MemoryCore var (tam oyuncu). Tekrar çağrı → 200 (idempotent).
 *  3. Yaş kapısı AYNI eşik: 17 altı → 403 AGE_REQUIREMENT_NOT_MET.
 *  4. E-postalı token misafir ucuna giremez → 400.
 *  5. KONTENJAN KORUMASI: misafir yaratılışı EarlyUserReward yazmaz.
 *  6. Bağlama atomik: ilk link isGuest→false + linkedAt + kontenjan yolları
 *     ANCAK O ZAMAN açılır; ikinci link alreadyLinked (çift ödül imkânsız);
 *     başkasının e-postası → 409 EMAIL_TAKEN.
 */

const ANON_UID = 'guest_anon_00000000000000001';
const ADULT_BIRTH = '2000-01-01';
const CHILD_BIRTH = '2015-01-01';

const guestPost = (uid: string, body: Record<string, unknown>) =>
  request(app)
    .post('/users/guest')
    .set('Authorization', `Bearer ${createMockAnonToken(uid)}`)
    .send({ platform: 'IOS', birthDate: ADULT_BIRTH, ...body });

async function enableGuestFlag() {
  await prisma.featureFlag.upsert({
    where: { key: 'GUEST_ENABLED' },
    update: { enabled: true, rolloutPercent: 100 },
    create: {
      key: 'GUEST_ENABLED',
      description: 'test',
      enabled: true,
      rolloutPercent: 100,
    },
  });
  // Flag cache'i düşür (60s Redis cache — ilk 403 çağrısı boş seti cache'ledi).
  try { await redisClient.del('feature-flags:all'); } catch { /* cache soft-dep */ }
}

beforeAll(async () => {
  // Pre-verify işareti (B2 kanıt yolu b) ve flag cache'i GERÇEK redis ister
  // (auth.test.ts deseni) — bağlantı burada açılır, afterAll kapatır.
  if (!redisClient.isOpen) {
    await redisClient.connect();
  }
  // Önceki koşunun flag cache'i (60sn TTL) taze DB'ye sızmasın — redis
  // artık GERÇEKTEN bağlı; bayat 'enabled' seti "karanlık doğum" testini
  // 201'e düşürür.
  await redisClient.del('feature-flags:all');
  await resetDatabase();
  // Test temel seed'i (roller + izinler — assignRole('USER') buna muhtaç).
  await seed();
  // Kanonik seed — link sonrası early-user grant'inin item'ları gerçek olsun.
  await seedGames();
  await seedCategories();
  await seedItems();
  await seedMasterItems();
}, 120000);

afterAll(async () => {
  if (redisClient.isOpen) {
    await redisClient.close();
  }
});

describe('POST /users/guest — yaratılış', () => {
  it('flag kapalıyken 403 GUEST_DISABLED (karanlık doğum)', async () => {
    const res = await guestPost(ANON_UID, {});
    expect(res.status).toBe(403);
    expect(res.body.code ?? res.body.error?.code).toBe('GUEST_DISABLED');
  });

  it('flag açıkken misafir doğar: sunucu kod adı + tam oyuncu sözleşmesi', async () => {
    await enableGuestFlag();
    const res = await guestPost(ANON_UID, {});
    expect(res.status).toBe(201);

    const user = await prisma.user.findUnique({ where: { id: ANON_UID } });
    expect(user).not.toBeNull();
    expect(user!.isGuest).toBe(true);
    expect(user!.email).toBeNull();
    // Kod adı sözleşmesi: 6-20, harfle başlar, [a-zA-Z0-9_.]
    expect(user!.username).toMatch(/^[a-zA-Z][a-zA-Z0-9_.]{5,19}$/);

    // Tam oyuncu: USER rolü + MemoryCore.
    const role = await prisma.userRole.findFirst({ where: { userId: ANON_UID } });
    expect(role).not.toBeNull();
    const core = await prisma.memoryCore.findFirst({ where: { userId: ANON_UID } });
    expect(core).not.toBeNull();
  }, 30000);

  it('tekrar çağrı idempotent: 200 + aynı satır (kod adı DEĞİŞMEZ)', async () => {
    const before = await prisma.user.findUnique({ where: { id: ANON_UID } });
    const res = await guestPost(ANON_UID, {});
    expect(res.status).toBe(200);
    const after = await prisma.user.findUnique({ where: { id: ANON_UID } });
    expect(after!.username).toBe(before!.username);
  });

  it('yaş kapısı AYNI eşik: 17 altı 403 AGE_REQUIREMENT_NOT_MET', async () => {
    const res = await guestPost('guest_child_0000000000000001', { birthDate: CHILD_BIRTH });
    expect(res.status).toBe(403);
    expect(JSON.stringify(res.body)).toContain('AGE_REQUIREMENT_NOT_MET');
  });

  it("e-postalı token misafir ucuna giremez (400) — uç yalnız anonim oturum içindir", async () => {
    // E-postalı mock token'ın middleware'den geçmesi için kullanıcı mock
    // dünyasında var olmalı → doğrudan token üretimi yeterli (verify payload'ı okur).
    const { createMockIdToken } = await import('../../src/test-support/firebase-auth.mock');
    const res = await request(app)
      .post('/users/guest')
      .set('Authorization', `Bearer ${createMockIdToken('mail_user_000000000000000001', 'mailuser@cryptohighway.com')}`)
      .send({ platform: 'IOS', birthDate: ADULT_BIRTH });
    expect(res.status).toBe(400);
  });

  it('KONTENJAN KORUMASI: misafir yaratılışı firstN SLOTUNU YAKMAZ + EarlyUserReward yazmaz', async () => {
    // Kapının GERÇEK koruduğu şey firstN slotu: checkAndGrantFirstNUsersReward
    // e-postaya HİÇ bakmaz ve slotu geri almaz — misafirde çağrılsaydı 10.000
    // kontenjan misafirlerce yanardı. (earlyUserReward zaten çifte korumalı:
    // email null kendi kapısında döner; asıl mutasyon-duyarlı tanık SLOT'tur.)
    const campaign = await prisma.rewardCampaign.create({
      data: {
        name: 'first-n test',
        type: 'FIRST_N_USERS',
        isActive: true,
        maxParticipants: 10000,
      },
    });

    // Reward eventi kuyruğa async gider; sözleşmeyi doğrudan handler'da sına.
    await handleRewardEvent({ type: 'USER_CREATED', userId: ANON_UID } as never);

    const after = await prisma.rewardCampaign.findUnique({ where: { id: campaign.id } });
    expect(after!.currentParticipants).toBe(0); // slot YANMADI
    const early = await prisma.earlyUserReward.findFirst({ where: { userId: ANON_UID } });
    expect(early).toBeNull();
    // B5: kampanya musluğu da misafirde AÇILMAZ (processRewardTask talepsiz
    // P1X basar) — bağlanma anını bekler.
    const campaignRow = await prisma.userRewardCampaign.findFirst({ where: { userId: ANON_UID } });
    expect(campaignRow).toBeNull();
  }, 30000);
});

describe('POST /users/me/link — kalıcı kimliğe geçiş', () => {
  const LINK_EMAIL = 'linkedguest@cryptohighway.com';

  const linkPost = (token: string) =>
    request(app).post('/users/me/link').set('Authorization', `Bearer ${token}`).send({});

  it('B2 KANIT ŞARTI: doğrulanmamış token + işaret yok → 403 EMAIL_PROOF_REQUIRED', async () => {
    const { createMockIdToken } = await import('../../src/test-support/firebase-auth.mock');
    // linkWithCredential gerçeği: taze bağlanmış e-posta email_verified=false
    // taşır. Posta kutusu kanıtı olmadan bağlama KABUL EDİLMEZ — uydurma
    // bir e-posta dizesi kontenjan yollarını açamaz.
    const res = await linkPost(createMockIdToken(ANON_UID, LINK_EMAIL, false));
    expect(res.status).toBe(403);
    expect(JSON.stringify(res.body)).toContain('EMAIL_PROOF_REQUIRED');
    const user = await prisma.user.findUnique({ where: { id: ANON_UID } });
    expect(user!.isGuest).toBe(true); // hiçbir şey yazılmadı
  });

  it('ilk link (kanıtlı): isGuest→false + linkedAt + kontenjan/kampanya ANCAK ŞİMDİ açılır', async () => {
    const { createMockIdToken } = await import('../../src/test-support/firebase-auth.mock');
    // Kanıt yolu (a): token email_verified=true (Apple/Google OAuth eşleniği).
    const token = createMockIdToken(ANON_UID, LINK_EMAIL, true);
    const res = await linkPost(token);
    expect(res.status).toBe(200);
    expect(res.body.data.linked).toBe(true);

    const user = await prisma.user.findUnique({ where: { id: ANON_UID } });
    expect(user!.isGuest).toBe(false);
    expect(user!.email).toBe(LINK_EMAIL);
    expect(user!.linkedAt).not.toBeNull();
    expect(user!.isVerified).toBe(true); // kanıtla bağlandı — satır gerçeği söyler

    // Kontenjan + kampanya yolları şimdi açıldı.
    const early = await prisma.earlyUserReward.findFirst({ where: { userId: ANON_UID } });
    expect(early).not.toBeNull();
    const campaignRow = await prisma.userRewardCampaign.findFirst({ where: { userId: ANON_UID } });
    expect(campaignRow).not.toBeNull();
  }, 30000);

  it('ikinci link idempotent: alreadyLinked + çift grant YOK', async () => {
    const { createMockIdToken } = await import('../../src/test-support/firebase-auth.mock');
    const res = await linkPost(createMockIdToken(ANON_UID, LINK_EMAIL, true));
    expect(res.status).toBe(200);
    expect(res.body.data.alreadyLinked).toBe(true);
    const earlyCount = await prisma.earlyUserReward.count({ where: { userId: ANON_UID } });
    expect(earlyCount).toBe(1);
  });

  it("başkasının e-postasına link 409 EMAIL_TAKEN (merge Faz 1'de yok)", async () => {
    await enableGuestFlag();
    const OTHER_GUEST = 'guest_anon_00000000000000002';
    await guestPost(OTHER_GUEST, {});
    const { createMockIdToken } = await import('../../src/test-support/firebase-auth.mock');
    const res = await linkPost(createMockIdToken(OTHER_GUEST, LINK_EMAIL, true));
    expect(res.status).toBe(409);
  }, 30000);

  it('B2 kanıt yolu (b): pre-verify işareti VARSA doğrulanmamış token bağlanır', async () => {
    // OTP akışının eşleniği: kod oyunda onaylandı → redis'te pre-verified
    // işareti. linkWithCredential token'ı hâlâ email_verified=false olsa da
    // posta kutusu kanıtı elimizde — bağlama akar, satır isVerified doğar.
    await enableGuestFlag();
    const MARKER_GUEST = 'guest_anon_00000000000000003';
    const MARKER_EMAIL = 'markerguest@cryptohighway.com';
    await guestPost(MARKER_GUEST, {});

    const { setCache } = await import('../../src/core/services/redis.service');
    const { getPreVerifiedKey } = await import('../../src/utils/redisKey');
    await setCache(getPreVerifiedKey(MARKER_EMAIL), 'true', 300);

    const { createMockIdToken } = await import('../../src/test-support/firebase-auth.mock');
    const res = await linkPost(createMockIdToken(MARKER_GUEST, MARKER_EMAIL, false));
    expect(res.status).toBe(200);
    expect(res.body.data.linked).toBe(true);
    const user = await prisma.user.findUnique({ where: { id: MARKER_GUEST } });
    expect(user!.isGuest).toBe(false);
    expect(user!.isVerified).toBe(true);
  }, 30000);
});
