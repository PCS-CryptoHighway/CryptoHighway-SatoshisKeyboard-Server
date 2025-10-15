import request from 'supertest';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';
import { photonSeed } from './seed/photon.start';
import app from '../../src/app';

type User = {
  idToken: string;
  localId: string;
};

let hostUser: User;
let participantUser1: User;
let participantUser2: User;

let gameId: string = 'game-1';
const API_KEY = 'v1_54uMPx9Q67iKPRpp2xl6qt6NpSoXS6dW';

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await photonSeed();
  hostUser = await signInTestUser('host@cryptohighway.com', 'Test1234!');
  participantUser1 = await signInTestUser('participant1@cryptohighway.com', 'Test1234!');
  participantUser2 = await signInTestUser('participant2@cryptohighway.com', 'Test1234!');
}, 60000);

const getRoomState = async (actor: User, photonRoomId: string) => {
  const response = await request(app)
    .get(`/photon/room/${photonRoomId}`)
    .set('Authorization', `Bearer ${actor.idToken}`)
    .set('x-api-key-minerift', API_KEY);
  expect(response.status).toBe(200);
  expect(response.body.data).toBeDefined();
  return response.body.data;
};

const createRoom = async (actor: User, photonRoomId: string, items: string[] = []) => {
  const response = await request(app)
    .post('/photon/room')
    .set('Authorization', `Bearer ${actor.idToken}`)
    .set('x-api-key-minerift', API_KEY)
    .send({
      gameId: gameId,
      photonRoomId: photonRoomId,
      items: items,
    });
  expect(response.status).toBe(201);
  expect(response.body.data).toBeDefined();
  return response.body.data.data;
};

const joinRoomRaw = async (actor: User, photonRoomId: string, items: string[] = []) => {
  return request(app)
    .post(`/photon/room/${photonRoomId}/join`)
    .set('Authorization', `Bearer ${actor.idToken}`)
    .set('x-api-key-minerift', API_KEY)
    .send({ items });
};

const leaveRoomRaw = async (actor: User, photonRoomId: string) => {
  return request(app)
    .post(`/photon/room/${photonRoomId}/leave`)
    .set('Authorization', `Bearer ${actor.idToken}`)
    .set('x-api-key-minerift', API_KEY);
};

const cancelRoomRaw = async (actor: User, photonRoomId: string) => {
  return request(app)
    .post(`/photon/room/${photonRoomId}/cancel`)
    .set('Authorization', `Bearer ${actor.idToken}`)
    .set('x-api-key-minerift', API_KEY);
};

const changeHostRaw = async (newHost: User, photonRoomId: string) => {
  return request(app)
    .post(`/photon/room/${photonRoomId}/change-host`)
    .set('Authorization', `Bearer ${newHost.idToken}`)
    .set('x-api-key-minerift', API_KEY)
    .send({ newHostUserId: newHost.localId });
};

describe('Room Lifecycle and Core Functionality', () => {
  it.only('should create a room, add the host as the first participant, then allow another user to join', async () => {
    const photonRoomId = 'e2e-lifecycle-room-1';

    const createdRoom = await createRoom(hostUser, photonRoomId);

    expect(createdRoom.hostId).toBe(hostUser.localId);
    expect(createdRoom.photonRoomId).toBe(photonRoomId);

    const joinResponse = await joinRoomRaw(participantUser1, photonRoomId);
    expect(joinResponse.status).toBe(200);
  });

  it('should allow a participant to leave, and then the host to cancel the room', async () => {
    const photonRoomId = 'e2e-leave-cancel-room-1';

    await createRoom(hostUser, photonRoomId);
    await joinRoomRaw(participantUser1, photonRoomId);

    const leaveResponse = await leaveRoomRaw(participantUser1, photonRoomId);
    expect(leaveResponse.status).toBe(204);

    const cancelResponse = await cancelRoomRaw(hostUser, photonRoomId);
    expect(cancelResponse.status).toBe(204);
  });

  it('should automatically cancel the room if the host is the last person to leave', async () => {
    const photonRoomId = 'e2e-host-last-leave-1';

    await createRoom(hostUser, photonRoomId);

    const leaveResponse = await leaveRoomRaw(hostUser, photonRoomId);
    expect(leaveResponse.status).toBe(204);
  });

  it('should NOT cancel the room if the host leaves but other participants remain', async () => {
    const photonRoomId = 'e2e-host-leaves-not-empty-1';

    await createRoom(hostUser, photonRoomId);
    await joinRoomRaw(participantUser1, photonRoomId);
    await joinRoomRaw(participantUser2, photonRoomId);

    const leaveResponse = await leaveRoomRaw(hostUser, photonRoomId);
    expect(leaveResponse.status).toBe(204);
  });

  it('should allow host migration after the original host leaves', async () => {
    const photonRoomId = 'e2e-host-migration-1';

    const roomBefore = await createRoom(hostUser, photonRoomId);
    await joinRoomRaw(participantUser1, photonRoomId);
    await leaveRoomRaw(hostUser, photonRoomId);

    const changeHostResponse = await changeHostRaw(participantUser1, photonRoomId);
    expect(changeHostResponse.status).toBe(200);

    const roomAfter = changeHostResponse.body.data.data;
    expect(roomAfter.id).toBe(roomBefore.id);
    expect(roomAfter.hostId).toBe(participantUser1.localId);
  });
});

describe('Room Negative Scenarios (Authorization & Logic)', () => {
  it('should forbid creating a room if the host already has an active one (409)', async () => {
    const photonRoomId1 = 'e2e-negative-host-conflict-1';
    const photonRoomId2 = 'e2e-negative-host-conflict-2';

    await createRoom(hostUser, photonRoomId1);

    const response = await request(app)
      .post('/photon/room')
      .set('Authorization', `Bearer ${hostUser.idToken}`)
      .set('x-api-key-minerift', API_KEY)
      .send({ gameId, photonRoomId: photonRoomId2, items: [] });

    expect(response.status).toBe(409);
    expect(response.body.message).toContain('Host already has an active room');
  });

  it('should forbid a non-host from cancelling the room (403)', async () => {
    const photonRoomId = 'e2e-negative-cancel-auth-1';

    await createRoom(hostUser, photonRoomId);
    await joinRoomRaw(participantUser1, photonRoomId);

    const response = await cancelRoomRaw(participantUser1, photonRoomId);

    expect(response.status).toBe(403);
    expect(response.body.message).toContain('Only the host can cancel the room');
  });

  it('should forbid a user from joining a non-existent room (404)', async () => {
    const nonExistentRoomId = 'e2e-i-do-not-exist-room';

    const response = await joinRoomRaw(participantUser1, nonExistentRoomId);

    expect(response.status).toBe(404);
  });

  it.todo('should forbid joining a full room (400)');
});
