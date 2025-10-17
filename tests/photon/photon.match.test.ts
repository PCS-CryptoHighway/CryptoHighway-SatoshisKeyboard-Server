import app from '../../src/app';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';
import { photonSeed } from './seed/photon.start';
import request from 'supertest';

type User = {
  idToken: string;
  localId: string;
};

let hostUser: User;
let participantUser1: User;
let participantUser2: User;

let gameId: string = 'game-1';
let API_KEY: string;
let adminUser: User;
let createdPhotonRoomIdForCleanup: string | null = null;

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await photonSeed();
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
      scopes: ['room:create', 'room:join', 'score:submit'],
      owner: 'test',
      rateLimitPerMin: 60,
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30),
    });
  console.log('API KEY -> ', response.body);
  return response.body.key;
};

const createRoom = async (actor: User, photonRoomId: string, items: string[] = []) => {
  const response = await request(app)
    .post('/photon/rooms')
    .set('Authorization', `Bearer ${actor.idToken}`)
    .set('x-api-key-minerift', API_KEY)
    .send({
      gameId: gameId,
      photonRoomId: photonRoomId,
      items: items,
    });
  expect(response.status).toBe(201);
  expect(response.body.data).toBeDefined();
  return response.body.data;
};

const getRoomState = async (actor: User, photonRoomId: string) => {
  return await request(app)
    .get(`/photon/rooms/${photonRoomId}`)
    .set('Authorization', `Bearer ${actor.idToken}`)
    .set('x-api-key-minerift', API_KEY);
};

const joinRoomRaw = async (actor: User, photonRoomId: string, items: string[] = []) => {
  return await request(app)
    .post(`/photon/rooms/${photonRoomId}/join`)
    .set('Authorization', `Bearer ${actor.idToken}`)
    .set('x-api-key-minerift', API_KEY)
    .send({ items });
};

const cancelRoomRaw = async (actor: User, photonRoomId: string) => {
  return request(app)
    .post(`/photon/rooms/${photonRoomId}/cancel`)
    .set('Authorization', `Bearer ${actor.idToken}`)
    .set('x-api-key-minerift', API_KEY);
};

afterEach(async () => {
  if (createdPhotonRoomIdForCleanup) {
    try {
      await cancelRoomRaw(hostUser, createdPhotonRoomIdForCleanup);
    } catch (error) {}
  }
  createdPhotonRoomIdForCleanup = null;
});

const createMatchRaw = async (actor: User, roomId: string) => {
  return await request(app)
    .post(`/photon/matches`)
    .set('Authorization', `Bearer ${actor.idToken}`)
    .set('x-api-key-minerift', API_KEY)
    .send({ roomId });
};

const finishMatchAndSubmitScoreRaw = async (
  actor: User,
  matchId: string,
  score: string,
  reward: string,
) => {
  return await request(app)
    .post(`/photon/matches/${matchId}/finish`)
    .set('Authorization', `Bearer ${actor.idToken}`)
    .set('x-api-key-minerift', API_KEY)
    .send({ score, reward });
};

const getUserWallet = async (user: User) => {
  const response = await request(app)
    .get(`/users/${user.localId}/wallet`)
    .set('Authorization', `Bearer ${user.idToken}`);
  expect(response.status).toBe(200);
  expect(response.body.data).toBeDefined();
  console.log('User Wallet', { user: user.localId, wallet: response.body.data });
  return response.body.data;
};

describe('Match Positive Scenarios', () => {
  it.only('match happy path', async () => {
    const room = await createRoom(hostUser, 'e2e-positive-create-match-1');
    createdPhotonRoomIdForCleanup = room.id;
    const participant1Join = await joinRoomRaw(participantUser1, room.photonRoomId);
    const participant2Join = await joinRoomRaw(participantUser2, room.photonRoomId);
    expect(participant1Join.status).toBe(200);
    expect(participant2Join.status).toBe(200);
    const match = await createMatchRaw(hostUser, room.id);
    expect(match.status).toBe(201);
    expect(match.body.data).toBeDefined();

    const finishMatchAndSubmitScore = await finishMatchAndSubmitScoreRaw(
      hostUser,
      match.body.data.id,
      '23',
      '100',
    );
    expect(finishMatchAndSubmitScore.status).toBe(200);
    expect(finishMatchAndSubmitScore.body.data).toBeDefined();

    const hostWallet = await getUserWallet(hostUser);
    expect(hostWallet.usdBalance).toBe('100');
    const participant1Wallet = await getUserWallet(participantUser1);
    expect(participant1Wallet.usdBalance).toBe('100');
    const participant2Wallet = await getUserWallet(participantUser2);
    expect(participant2Wallet.usdBalance).toBe('100');
  });
});

//TODO: Negative Scenarios
