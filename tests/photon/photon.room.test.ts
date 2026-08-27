/**
 * PHOTON / MINERIFT — ÜRETİMDE KARANLIK YÜZEY
 *
 * src/app.ts, `/photon` router'ını LFA_ONLY_LAUNCH arkasında mount ETMİYOR
 * (gate varsayılan AÇIK; yalnız LFA_ONLY_LAUNCH=false ile kapanır). Sebep
 * app.ts'de yazılı: minerift reward ucu client-trusted — usdMultiplier
 * üst-sınırsız (sınırsız P1X mint) ve ApiKey rate-limit'i enforce edilmiyor
 * (audit CRITICAL). Launch'ta kapalı, post-launch server-authoritative
 * scoring + bounds + rate-limit sonrası açılacak.
 *
 * Bu paket, latent kodun ÇÜRÜMEMESİ için gate'i YALNIZCA bu jest modül
 * kaydında kapatır (process.env + lazy require). Üretim davranışı
 * değişmez. Paket YEŞİL olması, /photon'un güvenli olduğu anlamına
 * GELMEZ — yalnızca oda yaşam döngüsü sözleşmesinin korunduğunu gösterir.
 */
process.env.LFA_ONLY_LAUNCH = 'false';

import request from 'supertest';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import { seed } from '../seed/seed.start';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { photonSeed } from './seed/photon.start';

// Statik import hoisting'i app.ts'yi env atamasından ÖNCE değerlendirirdi;
// gate boot anında okunduğu için lazy require zorunlu.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const app = require('../../src/app').default;

type User = {
  idToken: string;
  localId: string;
};

let hostUser: User;
let participantUser1: User;
let participantUser2: User;

let API_KEY: string;
let adminUser: User;

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await photonSeed();
  // ⚠ BAYRAK TESTTE AÇIK — çünkü bu dosya SİSTEMİ ölçüyor. Kapalı hâli ayrı
  // bir dosyada çivili (`tests/photon/bayrak-kapisi.test.ts`). Clash emsali.
  await prisma.featureFlag.upsert({
    where: { key: 'PHOTON_ENABLED' },
    update: { enabled: true, rolloutPercent: 100 },
    create: { key: 'PHOTON_ENABLED', enabled: true, rolloutPercent: 100, description: 'test' },
  });
  hostUser = await signInTestUser('host@cryptohighway.com', 'Test1234!');
  participantUser1 = await signInTestUser('participant1@cryptohighway.com', 'Test1234!');
  participantUser2 = await signInTestUser('participant2@cryptohighway.com', 'Test1234!');
  adminUser = await signInTestUser('adminuser@cryptohighway.com', 'Test1234!');
  API_KEY = await createApiKey();
}, 60000);

const createApiKey = async () => {
  const response = await request(app)
    .post('/photon/key')
    .set('Authorization', `Bearer ${adminUser.idToken}`)
    .send({
      name: 'Test API Key',
      scopes: ['minerift:room:create', 'minerift:room:join', 'minerift:score:submit'],
      owner: 'test',
      rateLimitPerMin: 60,
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30),
    });
  return response.body.key;
};

const getRoomState = async (actor: User, photonRoomId: string) => {
  return await request(app)
    .get(`/photon/minerift/rooms/${photonRoomId}`)
    .set('Authorization', `Bearer ${actor.idToken}`)
    .set('x-api-key-minerift', API_KEY);
};

const getParticipantState = async (actor: User, photonRoomId: string) => {
  return await request(app)
    .get(`/photon/minerift/rooms/${photonRoomId}/participant`)
    .set('Authorization', `Bearer ${actor.idToken}`)
    .set('x-api-key-minerift', API_KEY);
};

/**
 * ⚠ ODALAR BURADA `PUBLIC` KURULUR — VE BU BİR GEVŞETME DEĞİL (2026-08-27).
 *
 * Oda varsayılanı `PRIVATE` oldu (davet kapısı, `oda-daveti.test.ts`).
 * Bu dosyanın ölçtüğü şey ise YAŞAM DÖNGÜSÜ: katıl · ayrıl · iptal · dolu ·
 * ekipman doğrulama. Odaları PRIVATE bırakırsam sekiz test 403'e düşer ve
 * hepsi AYNI sebebi ölçer — yani sekiz iddia bir tanesine çöker ve ekipman
 * doğrulaması gibi kapılar bir daha HİÇ koşmaz ([[feedback_vakum_basari]]:
 * kırmızı da yeşil kadar yanıltabilir).
 *
 * Gizlilik kapısı kendi süitinde ve **7 mutasyonla** çivili. Her test bir
 * şey ölçer.
 */
const createRoom = async (
  actor: User,
  photonRoomId: string,
  items: string[] = [],
  actorNumber = 1,
) => {
  const response = await request(app)
    .post('/photon/minerift/rooms')
    .set('Authorization', `Bearer ${actor.idToken}`)
    .set('x-api-key-minerift', API_KEY)
    .send({
      photonRoomId,
      items,
      actorNumber,
      visibility: 'PUBLIC',
    });
  expect(response.status).toBe(201);
  expect(response.body.data).toBeDefined();
  return response.body.data;
};

const joinRoomRaw = async (
  actor: User,
  photonRoomId: string,
  items: string[] = [],
  actorNumber = 2,
) => {
  return await request(app)
    .post(`/photon/minerift/rooms/${photonRoomId}/join`)
    .set('Authorization', `Bearer ${actor.idToken}`)
    .set('x-api-key-minerift', API_KEY)
    .send({ items, actorNumber });
};

const leaveRoomRaw = async (actor: User, photonRoomId: string) => {
  return await request(app)
    .post(`/photon/minerift/rooms/${photonRoomId}/leave`)
    .set('Authorization', `Bearer ${actor.idToken}`)
    .set('x-api-key-minerift', API_KEY);
};

const cancelRoomRaw = async (actor: User, photonRoomId: string) => {
  return request(app)
    .post(`/photon/minerift/rooms/${photonRoomId}/cancel`)
    .set('Authorization', `Bearer ${actor.idToken}`)
    .set('x-api-key-minerift', API_KEY);
};

let createdPhotonRoomIdForCleanup: string | null = null;

afterEach(async () => {
  if (createdPhotonRoomIdForCleanup) {
    try {
      await cancelRoomRaw(hostUser, createdPhotonRoomIdForCleanup);
    } catch (error) {}
  }
  createdPhotonRoomIdForCleanup = null;
});

describe('Room Lifecycle and Core Functionality', () => {
  it('should create a room, add the host as the first participant, then allow another user to join', async () => {
    const photonRoomId = 'e2e-lifecycle-room-1';

    const createdRoom = await createRoom(hostUser, photonRoomId, ['user-item-1', 'user-item-2']);
    createdPhotonRoomIdForCleanup = photonRoomId;
    expect(createdRoom.hostId).toBe(hostUser.localId);
    expect(createdRoom.photonRoomId).toBe(photonRoomId);

    const joinResponse = await joinRoomRaw(participantUser1, photonRoomId);
    expect(joinResponse.status).toBe(200);

    const roomState = await getRoomState(hostUser, photonRoomId);
    expect(roomState.status).toBe(200);
    expect(roomState.body.data.players.length).toBe(2);
  });

  it('should create a room, add the host as the first participant, then error if the user item quantity is 0', async () => {
    const photonRoomId = 'e2e-zero-quantity-item-room-1';
    const createdRoom = await createRoom(hostUser, photonRoomId);
    createdPhotonRoomIdForCleanup = photonRoomId;
    expect(createdRoom.hostId).toBe(hostUser.localId);
    expect(createdRoom.photonRoomId).toBe(photonRoomId);

    const joinResponse = await joinRoomRaw(participantUser1, photonRoomId, ['user-item-3']);
    expect(joinResponse.status).toBe(404);
  });

  it('should create a room, add the host as the first participant, then error if the user items category is same', async () => {
    const photonRoomId = 'e2e-category-duplicate-item-room-1';
    const createdRoom = await createRoom(hostUser, photonRoomId);
    createdPhotonRoomIdForCleanup = photonRoomId;
    expect(createdRoom.hostId).toBe(hostUser.localId);
    expect(createdRoom.photonRoomId).toBe(photonRoomId);

    const joinResponse = await joinRoomRaw(participantUser1, photonRoomId, [
      'user-item-4',
      'user-item-5',
    ]);
    expect(joinResponse.status).toBe(400);
  });

  it('should create a room, add the host as the first participant, then error if the user item gameId is not valid', async () => {
    const photonRoomId = 'e2e-game-id-not-valid-room-1';
    const createdRoom = await createRoom(hostUser, photonRoomId);
    createdPhotonRoomIdForCleanup = photonRoomId;
    expect(createdRoom.hostId).toBe(hostUser.localId);
    expect(createdRoom.photonRoomId).toBe(photonRoomId);

    const joinResponse = await joinRoomRaw(participantUser1, photonRoomId, ['user-item-6']);
    expect(joinResponse.status).toBe(400);
  });

  it('should allow a participant to leave, and then the host to cancel the room', async () => {
    const photonRoomId = 'e2e-leave-cancel-room-1';

    await createRoom(hostUser, photonRoomId);
    await joinRoomRaw(participantUser1, photonRoomId);
    createdPhotonRoomIdForCleanup = photonRoomId;

    const leaveResponse = await leaveRoomRaw(participantUser1, photonRoomId);
    expect(leaveResponse.status).toBe(204);

    const roomStateAfterLeave = await getRoomState(hostUser, photonRoomId);
    expect(roomStateAfterLeave.status).toBe(200);
    expect(roomStateAfterLeave.body.data.players.length).toBe(1);

    const cancelResponse = await cancelRoomRaw(hostUser, photonRoomId);
    expect(cancelResponse.status).toBe(204);

    const roomState = await getRoomState(hostUser, photonRoomId);
    expect(roomState.status).toBe(404);
  });

  it('should automatically cancel the room if the host is the last person to leave', async () => {
    const photonRoomId = 'e2e-host-last-leave-1';

    await createRoom(hostUser, photonRoomId);
    createdPhotonRoomIdForCleanup = photonRoomId;
    const leaveResponse = await leaveRoomRaw(hostUser, photonRoomId);
    expect(leaveResponse.status).toBe(204);

    const roomState = await getRoomState(hostUser, photonRoomId);
    expect(roomState.status).toBe(404);
  });

  it('should NOT cancel the room if the host leaves but other participants remain', async () => {
    const photonRoomId = 'e2e-host-leaves-not-empty-1';

    await createRoom(hostUser, photonRoomId);
    await joinRoomRaw(participantUser1, photonRoomId, [], 2);
    await joinRoomRaw(participantUser2, photonRoomId, [], 3);
    createdPhotonRoomIdForCleanup = photonRoomId;
    const leaveResponse = await leaveRoomRaw(hostUser, photonRoomId);
    expect(leaveResponse.status).toBe(204);

    const roomState = await getRoomState(hostUser, photonRoomId);
    expect(roomState.status).toBe(200);
    expect(roomState.body.data.players.length).toBe(2);
  });
});

describe('Room Negative Scenarios (Authorization & Logic)', () => {
  it('should forbid creating a room if the host already has an active one (409)', async () => {
    const photonRoomId1 = 'e2e-negative-host-conflict-1';
    const photonRoomId2 = 'e2e-negative-host-conflict-2';

    await createRoom(hostUser, photonRoomId1);
    createdPhotonRoomIdForCleanup = photonRoomId1;
    const response = await request(app)
      .post('/photon/minerift/rooms')
      .set('Authorization', `Bearer ${hostUser.idToken}`)
      .set('x-api-key-minerift', API_KEY)
      .send({ photonRoomId: photonRoomId2, items: [], actorNumber: 1 });

    expect(response.status).toBe(409);
    expect(response.body.message).toContain('Host already has an active room');
  });

  it('should forbid a non-host from cancelling the room (403)', async () => {
    const photonRoomId = 'e2e-negative-cancel-auth-1';

    await createRoom(hostUser, photonRoomId);
    await joinRoomRaw(participantUser1, photonRoomId);
    createdPhotonRoomIdForCleanup = photonRoomId;
    const response = await cancelRoomRaw(participantUser1, photonRoomId);

    expect(response.status).toBe(403);
    expect(response.body.message).toContain('Only the host can cancel the room');
  });

  it('should forbid a user from joining a non-existent room (404)', async () => {
    const nonExistentRoomId = 'e2e-i-do-not-exist-room';
    const response = await joinRoomRaw(participantUser1, nonExistentRoomId);

    expect(response.status).toBe(404);
  });

  it("shouldn't allow a user to join a room that they are already in (409)", async () => {
    const photonRoomId = 'e2e-negative-join-conflict-1';
    const room = await createRoom(hostUser, photonRoomId);
    await joinRoomRaw(participantUser1, photonRoomId);
    createdPhotonRoomIdForCleanup = room.photonRoomId;
    const response = await joinRoomRaw(participantUser1, room.photonRoomId);
    expect(response.status).toBe(409);
    expect(response.body.message).toContain('Participant already exists');
  });

  it('should forbid joining a full room (400)', async () => {
    const photonRoomId = 'photon-full-room-1';
    await joinRoomRaw(participantUser1, photonRoomId, [], 2);
    const response = await joinRoomRaw(participantUser2, photonRoomId, [], 3);
    expect(response.status).toBe(400);
    expect(response.body.message).toContain('Room is full.');
  });
});
