import crypto from 'crypto';
import request from 'supertest';
import nacl from 'tweetnacl';
import bs58 from 'bs58';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import { seed } from '../seed/seed.start';
import { memoryCoreSeed } from './seed/memoryCore.start';
import { resetDatabase } from '../utils/resetDatabase';

type TestUser = {
  idToken: string;
  localId: string;
};

type ChallengeResponse = {
  challengeId: string;
  expiresAt: string;
  message: string;
};

const USER_1_ID = 'LYoOFYZey8YU7c7rIoGTCw5QpJU2';
const USER_2_ID = 'SAOjxilOfISjZa0peWdKGMsJVVf2';

let user1: TestUser;
let user2: TestUser;

const auth = (user: TestUser) => `Bearer ${user.idToken}`;

async function getMemoryCoreAndPoolsByUserId(userId: string) {
  const memoryCore = await prisma.memoryCore.findUnique({ where: { userId } });
  if (!memoryCore) throw new Error(`memoryCore not found for user ${userId}`);

  const pools = await prisma.memoryCorePoolBalance.findMany({
    where: { memoryCoreId: memoryCore.id },
  });

  return { memoryCore, pools };
}

async function createChallenge(user: TestUser, publicKey: string): Promise<ChallengeResponse> {
  const res = await request(app)
    .post('/memoryCores/solana/challenge')
    .set('Authorization', auth(user))
    .send({ publicKey });

  expect(res.status).toBe(201);
  return res.body.data;
}

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await memoryCoreSeed();

  user1 = await signInTestUser('user@cryptohighway.com', 'Test1234!');
  user2 = await signInTestUser('anotheruser@cryptohighway.com', 'Test1234!');
}, 60000);

describe('PATCH /memoryCores/mode', () => {
  it('user1 CROSS -> ISOLATED should move usdBalance to MAIN pool', async () => {
    const response = await request(app)
      .patch('/memoryCores/mode')
      .set('Authorization', auth(user1))
      .send({ mode: 'ISOLATED' });

    expect(response.status).toBe(200);
    expect(response.body.data.mode).toBe('ISOLATED');

    const { pools } = await getMemoryCoreAndPoolsByUserId(USER_1_ID);
    const main = pools.find(p => p.pool === 'MAIN');
    const activity = pools.find(p => p.pool === 'ACTIVITY');
    const terminal = pools.find(p => p.pool === 'TERMINAL');
    const market = pools.find(p => p.pool === 'MARKET');

    expect(Number(main?.usdBalance)).toBe(1000);
    expect(Number(activity?.usdBalance)).toBe(0);
    expect(Number(terminal?.usdBalance)).toBe(0);
    expect(Number(market?.usdBalance)).toBe(0);
  });

  it('user1 ISOLATED -> CROSS should consolidate pools', async () => {
    await request(app)
      .patch('/memoryCores/mode')
      .set('Authorization', auth(user1))
      .send({ mode: 'ISOLATED' })
      .expect(200);

    await request(app)
      .post('/memoryCores/pool-transfer')
      .set('Authorization', auth(user1))
      .send({ fromPool: 'MAIN', toPool: 'ACTIVITY', amount: 200 })
      .expect(200);

    const response = await request(app)
      .patch('/memoryCores/mode')
      .set('Authorization', auth(user1))
      .send({ mode: 'CROSS' });

    expect(response.status).toBe(200);
    expect(response.body.data.mode).toBe('CROSS');

    const { pools } = await getMemoryCoreAndPoolsByUserId(USER_1_ID);
    const main = pools.find(p => p.pool === 'MAIN');
    const activity = pools.find(p => p.pool === 'ACTIVITY');
    const terminal = pools.find(p => p.pool === 'TERMINAL');
    const market = pools.find(p => p.pool === 'MARKET');

    expect(Number(main?.usdBalance)).toBe(1000);
    expect(Number(main?.usdReserved)).toBe(0);
    expect(Number(activity?.usdBalance)).toBe(0);
    expect(Number(activity?.usdReserved)).toBe(0);
    expect(Number(terminal?.usdBalance)).toBe(0);
    expect(Number(terminal?.usdReserved)).toBe(0);
    expect(Number(market?.usdBalance)).toBe(0);
    expect(Number(market?.usdReserved)).toBe(0);
  });

  it('should return 400 for invalid mode body', async () => {
    const response = await request(app)
      .patch('/memoryCores/mode')
      .set('Authorization', auth(user1))
      .send({ mode: 'INVALID_MODE' });

    expect(response.status).toBe(400);
  });

  it('should return 401 without auth', async () => {
    const response = await request(app).patch('/memoryCores/mode').send({ mode: 'ISOLATED' });
    expect(response.status).toBe(401);
  });
});

describe('PUT /memoryCores/distribution', () => {
  it('should set valid distribution percentages and return 200', async () => {
    const distributions = [
      { pool: 'MAIN', percentage: 40 },
      { pool: 'ACTIVITY', percentage: 30 },
      { pool: 'TERMINAL', percentage: 20 },
      { pool: 'MARKET', percentage: 10 },
    ];

    const response = await request(app)
      .put('/memoryCores/distribution')
      .set('Authorization', auth(user2))
      .send({ distributions });

    expect(response.status).toBe(200);
    expect(response.body.data.distributions).toEqual(distributions);

    const memoryCore = await prisma.memoryCore.findUnique({
      where: { userId: USER_2_ID },
      include: { distributions: true },
    });
    expect(memoryCore).toBeTruthy();

    const saved = memoryCore!.distributions.reduce<Record<string, number>>((acc, d) => {
      acc[d.pool] = d.percentage;
      return acc;
    }, {});

    expect(saved.MAIN).toBe(40);
    expect(saved.ACTIVITY).toBe(30);
    expect(saved.TERMINAL).toBe(20);
    expect(saved.MARKET).toBe(10);

    const { pools } = await getMemoryCoreAndPoolsByUserId(USER_2_ID);
    const main = pools.find(p => p.pool === 'MAIN');
    const activity = pools.find(p => p.pool === 'ACTIVITY');
    const terminal = pools.find(p => p.pool === 'TERMINAL');
    const market = pools.find(p => p.pool === 'MARKET');

    expect(Number(main?.usdBalance)).toBe(400);
    expect(Number(activity?.usdBalance)).toBe(300);
    expect(Number(terminal?.usdBalance)).toBe(200);
    expect(Number(market?.usdBalance)).toBe(100);
  });

  it("should return 400 when percentages don't sum to 100", async () => {
    const response = await request(app)
      .put('/memoryCores/distribution')
      .set('Authorization', auth(user2))
      .send({
        distributions: [
          { pool: 'MAIN', percentage: 40 },
          { pool: 'ACTIVITY', percentage: 30 },
          { pool: 'TERMINAL', percentage: 20 },
        ],
      });

    expect(response.status).toBe(400);
  });

  it('should return 401 without auth', async () => {
    const response = await request(app).put('/memoryCores/distribution').send({
      distributions: [
        { pool: 'MAIN', percentage: 100 },
        { pool: 'ACTIVITY', percentage: 0 },
        { pool: 'TERMINAL', percentage: 0 },
        { pool: 'MARKET', percentage: 0 },
      ],
    });

    expect(response.status).toBe(401);
  });
});

describe('POST /memoryCores/pool-transfer', () => {
  it('user2 (ISOLATED) MAIN->ACTIVITY transfer 100 should return 200', async () => {
    const before = await getMemoryCoreAndPoolsByUserId(USER_2_ID);
    const beforeMain = Number(before.pools.find(p => p.pool === 'MAIN')?.usdBalance ?? 0);
    const beforeActivity = Number(before.pools.find(p => p.pool === 'ACTIVITY')?.usdBalance ?? 0);

    const response = await request(app)
      .post('/memoryCores/pool-transfer')
      .set('Authorization', auth(user2))
      .send({ fromPool: 'MAIN', toPool: 'ACTIVITY', amount: 100 });

    expect(response.status).toBe(200);
    expect(response.body.data.fromPool).toBe('MAIN');
    expect(response.body.data.toPool).toBe('ACTIVITY');
    expect(response.body.data.amount).toBe('100');

    const { pools } = await getMemoryCoreAndPoolsByUserId(USER_2_ID);
    const main = pools.find(p => p.pool === 'MAIN');
    const activity = pools.find(p => p.pool === 'ACTIVITY');

    expect(Number(main?.usdBalance)).toBe(beforeMain - 100);
    expect(Number(activity?.usdBalance)).toBe(beforeActivity + 100);
  });

  it('user1 (CROSS) pool transfer should return 400 NOT_ISOLATED', async () => {
    await request(app)
      .patch('/memoryCores/mode')
      .set('Authorization', auth(user1))
      .send({ mode: 'CROSS' })
      .expect(200);

    const response = await request(app)
      .post('/memoryCores/pool-transfer')
      .set('Authorization', auth(user1))
      .send({ fromPool: 'MAIN', toPool: 'ACTIVITY', amount: 100 });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('NOT_ISOLATED');
  });

  it('same fromPool/toPool should return 400 SAME_POOL', async () => {
    const response = await request(app)
      .post('/memoryCores/pool-transfer')
      .set('Authorization', auth(user2))
      .send({ fromPool: 'MAIN', toPool: 'MAIN', amount: 100 });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('SAME_POOL');
  });

  it('insufficient pool balance should return 409', async () => {
    const response = await request(app)
      .post('/memoryCores/pool-transfer')
      .set('Authorization', auth(user2))
      .send({ fromPool: 'TERMINAL', toPool: 'MARKET', amount: 99999 });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe('INSUFFICIENT_USD');
  });

  it('should return 401 without auth', async () => {
    const response = await request(app)
      .post('/memoryCores/pool-transfer')
      .send({ fromPool: 'MAIN', toPool: 'ACTIVITY', amount: 100 });

    expect(response.status).toBe(401);
  });
});

describe('POST /memoryCores/solana/challenge', () => {
  it('should create challenge and return 201', async () => {
    const keypair = nacl.sign.keyPair();
    const publicKey = bs58.encode(keypair.publicKey);

    const response = await request(app)
      .post('/memoryCores/solana/challenge')
      .set('Authorization', auth(user1))
      .send({ publicKey });

    expect(response.status).toBe(201);
    expect(response.body.data.challengeId).toBeDefined();
    expect(response.body.data.expiresAt).toBeDefined();
    expect(response.body.data.message).toContain(publicKey);
  });

  it('should return 400 when publicKey is missing', async () => {
    const response = await request(app)
      .post('/memoryCores/solana/challenge')
      .set('Authorization', auth(user1))
      .send({});

    expect(response.status).toBe(400);
  });

  it('should return 401 without auth', async () => {
    const response = await request(app).post('/memoryCores/solana/challenge').send({
      publicKey: '5fN3hV2BVY7qg7F6j9E8Qz1r2Z7H5k9tV3j2F8u1w4mP',
    });
    expect(response.status).toBe(401);
  });
});

describe('POST /memoryCores/solana/link', () => {
  it('should verify signature, link memoryCore and return 200', async () => {
    const keypair = nacl.sign.keyPair();
    const publicKey = bs58.encode(keypair.publicKey);

    const challenge = await createChallenge(user1, publicKey);
    const msgBytes = new TextEncoder().encode(challenge.message);
    const signature = Buffer.from(nacl.sign.detached(msgBytes, keypair.secretKey)).toString(
      'base64',
    );

    const response = await request(app)
      .post('/memoryCores/solana/link')
      .set('Authorization', auth(user1))
      .send({
        challengeId: challenge.challengeId,
        publicKey,
        signature,
        provider: 'PHANTOM',
      });

    expect(response.status).toBe(200);
    expect(response.body.data.linked).toBe(true);
    expect(response.body.data.memoryCore.solanaPublicKey).toBe(publicKey);
    expect(response.body.data.memoryCore.solanaProvider).toBe('PHANTOM');
    expect(response.body.data.memoryCore.solanaLinkStatus).toBe('VERIFIED');
    expect(response.body.data.memoryCore.solanaLinkedAt).toBeDefined();

    const memoryCore = await prisma.memoryCore.findUnique({ where: { userId: USER_1_ID } });
    expect(memoryCore?.solanaPublicKey).toBe(publicKey);
    expect(memoryCore?.solanaLinkStatus).toBe('VERIFIED');

    const usedChallenge = await prisma.memoryCoreLinkChallenge.findUnique({
      where: { id: challenge.challengeId },
    });
    expect(usedChallenge?.usedAt).not.toBeNull();
  });

  it('expired challenge should return 410', async () => {
    const keypair = nacl.sign.keyPair();
    const publicKey = bs58.encode(keypair.publicKey);
    const challenge = await createChallenge(user1, publicKey);

    await prisma.memoryCoreLinkChallenge.update({
      where: { id: challenge.challengeId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const msgBytes = new TextEncoder().encode(challenge.message);
    const signature = Buffer.from(nacl.sign.detached(msgBytes, keypair.secretKey)).toString(
      'base64',
    );

    const response = await request(app)
      .post('/memoryCores/solana/link')
      .set('Authorization', auth(user1))
      .send({
        challengeId: challenge.challengeId,
        publicKey,
        signature,
      });

    expect(response.status).toBe(410);
    expect(response.body.message).toBe('challenge_expired_or_not_found');
  });

  it('invalid challengeId should return 410', async () => {
    const keypair = nacl.sign.keyPair();
    const publicKey = bs58.encode(keypair.publicKey);

    const response = await request(app)
      .post('/memoryCores/solana/link')
      .set('Authorization', auth(user1))
      .send({
        challengeId: crypto.randomUUID(),
        publicKey,
        signature: Buffer.from('x'.repeat(64)).toString('base64'),
      });

    expect(response.status).toBe(410);
    expect(response.body.message).toBe('challenge_expired_or_not_found');
  });

  it('publicKey mismatch should return 400', async () => {
    const keypairA = nacl.sign.keyPair();
    const keypairB = nacl.sign.keyPair();

    const publicKeyA = bs58.encode(keypairA.publicKey);
    const publicKeyB = bs58.encode(keypairB.publicKey);
    const challenge = await createChallenge(user1, publicKeyA);

    const response = await request(app)
      .post('/memoryCores/solana/link')
      .set('Authorization', auth(user1))
      .send({
        challengeId: challenge.challengeId,
        publicKey: publicKeyB,
        signature: Buffer.from('y'.repeat(64)).toString('base64'),
      });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('public_key_mismatch');
  });

  it('invalid signature should return 400', async () => {
    const keypair = nacl.sign.keyPair();
    const publicKey = bs58.encode(keypair.publicKey);
    const challenge = await createChallenge(user1, publicKey);

    const response = await request(app)
      .post('/memoryCores/solana/link')
      .set('Authorization', auth(user1))
      .send({
        challengeId: challenge.challengeId,
        publicKey,
        signature: Buffer.from('invalid-signature').toString('base64').padEnd(44, 'A'),
      });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('invalid_signature');
  });

  it('should return 401 without auth', async () => {
    const keypair = nacl.sign.keyPair();
    const publicKey = bs58.encode(keypair.publicKey);

    const response = await request(app).post('/memoryCores/solana/link').send({
      challengeId: crypto.randomUUID(),
      publicKey,
      signature: Buffer.from('z'.repeat(64)).toString('base64'),
    });

    expect(response.status).toBe(401);
  });
});
