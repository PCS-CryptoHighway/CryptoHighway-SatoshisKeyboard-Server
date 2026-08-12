import request from 'supertest';
import app from '../../src/app';
import { seed } from '../seed/seed.start';
import { userSeed } from './seed/user.start';
import { createTestUser, signInTestUser } from '../../src/utils/firebaseRestApi';
import { resetDatabase } from '../utils/resetDatabase';
// İdempotent kaydın "ikinci satır YARATMADIĞINI" HTTP üzerinden değil, doğrudan
// veritabanından doğrulamak için.
import prisma from '../../src/core/config/db';
// Kayıt öncesi e-posta kanıtı Redis'te durur; kaydın onu gerçekten taşıdığını
// ölçmek için işareti testin kendisi kurar ve sonucunu okur.
import redisClient from '../../src/core/config/redis';
import { delCache, getCache, setCache } from '../../src/core/services/redis.service';
import { getPreVerifiedKey } from '../../src/utils/redisKey';

type TestUser = {
  idToken: string;
  localId: string;
};

const users: Record<string, TestUser> = {};

// 17+ yaş kapısı (App Store uyumu) — user.mapper.toCreateCommand birthDate
// olmadan 400 'Birth date is required' döner.
const ADULT_BIRTH_DATE = '1990-01-01';

const createdUser = {
  platform: 'IOS',
  // N-15 (2026-08-11): avatar artık SUNUCUDA doğrulanıyor — yalnız oyunun
  // kendi Firebase deposundaki `avatars/<kind>/` dosyaları. Eski fixture
  // (`https://example.com/avatar.png`) o kapıdan geçmiyor ve geçmemeli.
  avatarUrl: 'https://firebasestorage.googleapis.com/v0/b/cyriptohighway.firebasestorage.app/o/avatars%2Fhuman%2Fhuman_2.png?alt=media',
  username: 'createuser_' + Math.floor(Math.random() * 10000),
  name: 'createuser',
  birthDate: ADULT_BIRTH_DATE,
};

const createInvalidUser = {
  platform: 'TOASTER',
  avatarUrl: 'deneme',
  username: '1',
  name: 'createuser',
};

const updatedAvatar = 'https://firebasestorage.googleapis.com/v0/b/cyriptohighway.firebasestorage.app/o/avatars%2Fai%2Fai_1.png?alt=media';
// N-15 — dış URL artık 400 ile reddedilir; aşağıda ayrı iddia var.
const foreignAvatar = 'https://evil.example.com/tracker.png';

beforeAll(async () => {
  await resetDatabase();
  await createTestUser('createuser@cryptohighway.com', 'Test1234!');
  await createTestUser('createuser2@cryptohighway.com', 'Test1234!');
  await createTestUser('getuser2@cryptohighway.com', 'Test1234!');
  await seed();
  await userSeed();

  const userEmails = [
    'createuser@cryptohighway.com',
    'createuser2@cryptohighway.com',
    'getuser@cryptohighway.com',
    'getuser2@cryptohighway.com',
    'updateuser@cryptohighway.com',
    'deleteuser@cryptohighway.com',
    'user@cryptohighway.com',
  ];

  await Promise.all(
    userEmails.map(async email => {
      try {
        const user = await signInTestUser(email, 'Test1234!');
        users[email] = user; // { idToken, localId }
      } catch (err) {
        console.error(err);
      }
    }),
  );
}, 60000);

describe('POST /users', () => {
  it('should create user with valid token', async () => {
    const user = users['createuser@cryptohighway.com'];
    const res = await request(app)
      .post('/users')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createdUser);

    console.log(res.body);
    expect(res.status).toBe(201);
    expect(res.body.data).toBeDefined();
    expect(res.body.data.email).toBe('createuser@cryptohighway.com');
    expect(res.body.data.id).toBe(user.localId);
    expect(res.body.data.platform).toBe(createdUser.platform);
    expect(res.body.data.provider).toBeDefined();
    expect(res.body.data.identities).toBeDefined();
    expect(res.body.data.avatarUrl).toBe(createdUser.avatarUrl);
    expect(res.body.data.username).toBe(createdUser.username);
    expect(res.body.data.name).toBe(createdUser.name);
    expect(res.body.data.lastLoginAt).toBeDefined();
  });

  it('should fail if token missing', async () => {
    const res = await request(app).post('/users').send(createdUser);
    console.log(res.body);
    expect(res.status).toBe(401);
  });

  it('should fail if token is invalid', async () => {
    const res = await request(app)
      .post('/users')
      .set('Authorization', 'Bearer fake.invalid.token')
      .send(createdUser);
    console.log(res.body);
    expect([400, 401]).toContain(res.status);
  });

  it('should fail if user is invalid', async () => {
    const user = users['createuser@cryptohighway.com'];
    const res = await request(app)
      .post('/users')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createInvalidUser);

    console.log(res.body);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Invalid enum value/i);
    expect(res.body.message).toMatch(/must start with a letter/i);
    expect(res.body.message).toMatch(/Invalid url/i);
  });

  // ─── İDEMPOTENT KAYIT (2026-08-05 canlı kayıt kilidi) ──────────────────────
  //
  // İlk istek sunucuda BAŞARIYLA tamamlanıp yanıtı istemciye ulaşmayabilir
  // (iOS 15 sn'de düşer, ağ kopar, uygulama arka plana atılır). Eskiden aynı
  // jetonla yapılan ikinci deneme P2002 → 409 "User already exists" alıyordu:
  // Firebase hesabı VAR, DB kaydı VAR, ama istemci kaydı tamamlanmış saymıyor.
  // Kullanıcı KALICI olarak kapıda kalıyordu — ve kayıt olamayan kullanıcı
  // hiçbir zaman ödeme yapamaz.
  it('aynı jetonla tekrar POST /users → 200 ve MEVCUT kayıt (idempotent)', async () => {
    const user = users['createuser@cryptohighway.com'];
    const res = await request(app)
      .post('/users')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createdUser);

    expect(res.status).toBe(200);
    expect(res.body.data).toBeDefined();
    expect(res.body.data.id).toBe(user.localId);
    expect(res.body.data.username).toBe(createdUser.username);
    // Gövde şekli 201 ile BİREBİR aynı olmalı; istemci iki yolu ayırt etmek
    // zorunda kalmasın.
    expect(res.body.data.email).toBe('createuser@cryptohighway.com');
  });

  it('idempotent tekrar yeni kayıt DOĞURMAZ: sayı ve doğum anı aynı kalır', async () => {
    const user = users['createuser@cryptohighway.com'];
    const before = await prisma.user.findUniqueOrThrow({ where: { id: user.localId } });
    const totalBefore = await prisma.user.count();

    const res = await request(app)
      .post('/users')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createdUser);

    expect(res.status).toBe(200);
    const totalAfter = await prisma.user.count();
    expect(totalAfter).toBe(totalBefore);

    // `createdAt` DEĞİŞMEMELİ: değişseydi kayıt yeniden yaratılmış (ya da
    // üzerine yazılmış) olurdu — idempotent DÖNÜŞ değil, sessiz bir tazeleme.
    const after = await prisma.user.findUniqueOrThrow({ where: { id: user.localId } });
    expect(after.createdAt.toISOString()).toBe(before.createdAt.toISOString());
  });

  it('tekrar denemede kullanıcı adı değişse bile MEVCUT kayıt döner', async () => {
    // Ayrım noktası gövdedeki alanlar değil, KAYDIN SAHİBİDİR: jetondaki uid
    // ile zaten bir satır varsa bu bir tekrar denemedir. Kullanıcı ikinci
    // denemede farklı bir isim yazmış olsa bile hesabı zaten doğmuştur.
    const user = users['createuser@cryptohighway.com'];
    const res = await request(app)
      .post('/users')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({ ...createdUser, username: 'retryname_' + Math.floor(Math.random() * 10000) });

    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(user.localId);
    // Kayıt İLK istekteki adıyla kalır; ikinci gövde onu EZMEZ.
    expect(res.body.data.username).toBe(createdUser.username);
  });

  it('should fail on duplicate username', async () => {
    const user = users['createuser2@cryptohighway.com'];
    const res = await request(app)
      .post('/users')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createdUser);
    console.log(res.body);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already exists/i);
  });

  // App Store uyum kapısı — birthDate ZORUNLU ve 17+ olmalı.
  it('birthDate yoksa 400', async () => {
    const user = users['createuser2@cryptohighway.com'];
    const { birthDate: _omit, ...withoutBirthDate } = createdUser;
    const res = await request(app)
      .post('/users')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({ ...withoutBirthDate, username: 'nobirth_' + Math.floor(Math.random() * 10000) });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/birth date is required/i);
  });

  it('17 yaşından küçükse 403', async () => {
    const user = users['createuser2@cryptohighway.com'];
    const minor = new Date();
    minor.setUTCFullYear(minor.getUTCFullYear() - 10);
    const res = await request(app)
      .post('/users')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({
        ...createdUser,
        username: 'minor_' + Math.floor(Math.random() * 10000),
        birthDate: minor.toISOString().slice(0, 10),
      });
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/17 years old/i);
  });

  // ─── E-POSTA DOĞRULAMASI KAYITTA KAYBOLMAMALI (2026-08-05 huni denetimi) ────
  //
  // Kod onayında yazılan "pre-verified" işareti, kaydın doğduğu an tüketilir.
  // İki sessiz kayıp buradaydı:
  //   1. Jetondaki `email_verified` iddiası bu noktada KAÇINILMAZ olarak eskidir
  //      (jeton, `emailVerified` yazılmadan önce üretilir), bu yüzden satır
  //      `isVerified=false` doğuyordu.
  //   2. İşaret, kayıt daha doğmadan siliniyordu; kayıt reddedilirse (yaş kapısı,
  //      kullanıcı adı çakışması, DB hatası) kanıt yanmış oluyordu.
  describe('pre-verified işareti kayda taşınır', () => {
    const PROVEN_EMAIL = 'preverified@cryptohighway.com';

    beforeAll(async () => {
      if (!redisClient.isOpen) await redisClient.connect();
      await createTestUser(PROVEN_EMAIL, 'Test1234!');
      users[PROVEN_EMAIL] = await signInTestUser(PROVEN_EMAIL, 'Test1234!');
    }, 30000);

    it('kanıt varken kayıt DOĞRULANMIŞ doğar ve işaret tüketilir', async () => {
      const user = users[PROVEN_EMAIL];
      const key = getPreVerifiedKey(PROVEN_EMAIL);
      await setCache(key, 'true', 300);

      const res = await request(app)
        .post('/users')
        .set('Authorization', `Bearer ${user.idToken}`)
        .send({
          ...createdUser,
          username: 'proven_' + Math.floor(Math.random() * 10000),
        });

      expect(res.status).toBe(201);
      // ASIL KANIT: jetonda `email_verified` YOK; doğruyu söyleyen tek şey işaret.
      expect(res.body.data.isVerified).toBe(true);
      // Tek kullanımlık: kayıt doğduğuna göre işaret artık yaşamamalı.
      expect(await getCache<string>(key)).toBeNull();
    });

    it('kayıt REDDEDİLİRSE kanıt yanmaz — düzeltip tekrar denenebilir', async () => {
      const user = users['createuser2@cryptohighway.com'];
      const email = 'createuser2@cryptohighway.com';
      const key = getPreVerifiedKey(email);
      await setCache(key, 'true', 300);

      // Yaş kapısı reddi: kullanıcı doğum tarihini yanlış girdi.
      const minor = new Date();
      minor.setUTCFullYear(minor.getUTCFullYear() - 10);
      const rejected = await request(app)
        .post('/users')
        .set('Authorization', `Bearer ${user.idToken}`)
        .send({
          ...createdUser,
          username: 'proofkeep_' + Math.floor(Math.random() * 10000),
          birthDate: minor.toISOString().slice(0, 10),
        });
      expect(rejected.status).toBe(403);

      // KANIT: işaret duruyor. Eski sırada silinmişti ve kullanıcı doğum
      // tarihini düzeltip tekrar denediğinde doğrulanmamış olarak doğuyordu.
      expect(await getCache<string>(key)).toBe('true');

      await delCache(key);
    });
  });
});

describe('GET /users/:id', () => {
  it('should return auth users with valid token', async () => {
    const user = users['getuser@cryptohighway.com'];
    const before = Date.now();
    const res = await request(app)
      .get(`/users/${user.localId}`)
      .set('Authorization', `Bearer ${user.idToken}`);
    console.log(res.body);
    expect(res.status).toBe(200);
    expect(res.body.data).toBeDefined();
    expect(res.body.data.email).toBe('getuser@cryptohighway.com');
    expect(res.body.data.id).toBe(user.localId);
    expect(res.body.data.name).toBe('getuser');
  });

  it('should return 401 if auth token is missing', async () => {
    const user = users['getuser@cryptohighway.com'];
    const res = await request(app).get(`/users/${user.localId}`);
    console.log(res.body);
    expect(res.status).toBe(401);
  });

  it('should return 403 if user is not get own data', async () => {
    const user = users['user@cryptohighway.com'];
    const anotherUser = users['getuser@cryptohighway.com'];
    const res = await request(app)
      .get(`/users/${anotherUser.localId}`)
      .set('Authorization', `Bearer ${user.idToken}`);
    console.log(res.body);
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/Forbidden/i);
  });
});

describe('PUT /users', () => {
  it('should update user avatar with valid token and valid data', async () => {
    const user = users['updateuser@cryptohighway.com'];
    const res = await request(app)
      .put(`/users/${user.localId}`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({ avatarUrl: updatedAvatar });
    console.log(res.body);
    expect(res.status).toBe(201);
    expect(res.body.data).toBeDefined();
    expect(res.body.data.avatarUrl).toBe(updatedAvatar);
    expect(res.body.data.id).toBe(user.localId);
  });

  // N-15 (2026-08-11) — DIŞ AVATAR URL'İ REDDEDİLİR.
  // Eski hâlde `z.string().url()` geçen HER URL kabul ediliyor ve o alan
  // BAŞKA OYUNCULARA render ediliyordu (`bidderAvatarUrl`). Yani bir avatar
  // seçicisi gibi görünen alan, denetimsiz bir UGC enjeksiyon noktasıydı:
  // App Store 1.2 moderasyon riski + her görüntüleyenin IP'sini üçüncü tarafa
  // sızdıran dış istek.
  it('N-15: dış host avatarı 400 ile reddedilir (UGC kapısı kapalı)', async () => {
    const user = users['updateuser@cryptohighway.com'];
    const res = await request(app)
      .put(`/users/${user.localId}`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({ avatarUrl: foreignAvatar });
    expect(res.status).toBe(400);
    // Çıkmaz yok: hata ne yapılacağını söylüyor.
    expect(JSON.stringify(res.body)).toMatch(/avatar/i);
  });

  it('should return 400 if updated data is invalid', async () => {
    const user = users['updateuser@cryptohighway.com'];
    const res = await request(app)
      .put(`/users/${user.localId}`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({ avatarUrl: 'not-a-valid-url' });
    console.log(res.body);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Invalid url/i);
  });

  it('should return 401 if auth token is missing', async () => {
    const res = await request(app).put('/users/fake-id').send({ avatarUrl: updatedAvatar });
    console.log(res.body);
    expect(res.status).toBe(401);
  });

  it('should return 403 if user is not update own data', async () => {
    const user = users['getuser@cryptohighway.com'];
    const updatedUser = users['updateuser@cryptohighway.com'];
    const res = await request(app)
      .put(`/users/${updatedUser.localId}`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({ avatarUrl: updatedAvatar });
    console.log(res.body);
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/Forbidden/i);
  });
});

describe('DELETE /users', () => {
  it('should delete user and confirm deletion with GET', async () => {
    const user = users['deleteuser@cryptohighway.com'];
    const getBefore = await request(app)
      .get(`/users/${user.localId}`)
      .set('Authorization', `Bearer ${user.idToken}`);
    console.log('GetBeforeDelete -> ', getBefore.body);
    expect(getBefore.status).toBe(200);
    expect(getBefore.body.data).toBeDefined();
    expect(getBefore.body.data.id).toBe(user.localId);

    const del = await request(app)
      .delete(`/users/${user.localId}`)
      .set('Authorization', `Bearer ${user.idToken}`);
    console.log('Delete -> ', del.body);
    expect(del.status).toBe(204);
  });

  it('should return 403 if user not delete own data', async () => {
    const user = users['user@cryptohighway.com'];
    const deletedUser = users['getuser@cryptohighway.com'];
    const res = await request(app)
      .delete(`/users/${deletedUser.localId}`)
      .set('Authorization', `Bearer ${user.idToken}`);
    console.log(res.body);
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/Forbidden/i);
  });
});

describe('GET /users/:id/items', () => {
  it('shoult get user items and return 200', async () => {
    const user = users['getuser@cryptohighway.com'];

    const res = await request(app)
      .get(`/users/${user.localId}/items`)
      .set('Authorization', `Bearer ${user.idToken}`);
    console.log(res.body);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    for (const item of res.body.data) {
      expect(item.quantity).toBeGreaterThan(0);
      expect(item.availableQuantity).toBeDefined();
      expect(item.itemCode).toBeDefined();
      expect(typeof item.itemCode).toBe('string');
      expect(item.level).toBeDefined();
      expect(typeof item.level).toBe('number');
      expect(item.consumable).toBeDefined();
      expect(typeof item.consumable).toBe('boolean');
    }
  });
});

describe('GET /users/:id/memory-core', () => {
  it('shoult get user memoryCore and return 200', async () => {
    const user = users['getuser@cryptohighway.com'];

    const res = await request(app)
      .get(`/users/${user.localId}/memory-core`)
      .set('Authorization', `Bearer ${user.idToken}`);
    console.log(res.body);
    expect(res.status).toBe(200);
    expect(res.body).toBeDefined();
  });
});
