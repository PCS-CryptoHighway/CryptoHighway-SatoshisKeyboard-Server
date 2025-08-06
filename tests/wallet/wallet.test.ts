import app from '../../src/app';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';
import { walletSeed } from './seed/wallet.start';
import request = require('supertest');

let adminUser: {
  idToken: string;
  localId: string;
};
let user: {
  idToken: string;
  localId: string;
};

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await walletSeed();

  adminUser = await signInTestUser('adminuser@cryptohighway.com', 'Test1234!');
  user = await signInTestUser('user@cryptohighway.com', 'Test1234!');
}, 60000);

const createdWallet = {};
const createdInvalidWallet = { solanaWalletAddress: 'invalidaddress' };

const updatedWallet = {};
const updatedInvalidWallet = { solanaWalletAddress: 'invalidaddress' };

describe('POST /wallets', () => {
  it('should create wallet with authorized and return 201', async () => {
    const user = adminUser;

    const res = await request(app)
      .post('/wallets')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createdWallet);

    expect(res.status).toBe(201);
    expect(res.body.solanaWalletAddress).toBeNull();
  });

  it('shouldnt create wallet if wallet is not valid', async () => {
    const user = adminUser;

    const res = await request(app)
      .post('/wallets')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createdInvalidWallet);

    expect(res.status).toBe(400);
  });

  it('shouldnt create wallet and return 409 if user is duplicated', async () => {
    const user = adminUser;
    const res = await request(app)
      .post('/wallets')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createdWallet);

    expect(res.status).toBe(409);
  });
});
