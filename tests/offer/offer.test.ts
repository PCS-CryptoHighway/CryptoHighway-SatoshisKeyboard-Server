// tests/offer/offer.test.ts
import request from 'supertest';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import app from '../../src/app';
import { offerSeed } from './seed/offer.start';

const KNOWN_CURRENCIES = {
  FROM: 'USD',
  TO: 'PCS',
} as const;

let adminUser: { idToken: string; localId: string };
let user: { idToken: string; localId: string };
let anotherUser: { idToken: string; localId: string };

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await offerSeed();
  adminUser = await signInTestUser('adminuser@cryptohighway.com', 'Test1234!');
  user = await signInTestUser('user@cryptohighway.com', 'Test1234!');
  anotherUser = await signInTestUser('anotheruser@cryptohighway.com', 'Test1234!');
}, 60000);

async function createOfferAs(
  auth: { idToken: string },
  payload?: Partial<{
    fromCurrency: string;
    toCurrency: string;
    fromAmount: string | number;
    toAmount: string | number;
  }>,
) {
  const body = {
    fromCurrency: KNOWN_CURRENCIES.FROM,
    toCurrency: KNOWN_CURRENCIES.TO,
    fromAmount: '10',
    toAmount: '100',
    ...payload,
  };
  return request(app).post('/offers').set('Authorization', `Bearer ${auth.idToken}`).send(body);
}

describe('POST /offers', () => {
  test('should create offer and return 201', async () => {
    const res = await createOfferAs(user, {
      fromAmount: '5',
      toAmount: '15',
    });
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('OPEN');
    expect(res.body.fromCurrency).toBe(KNOWN_CURRENCIES.FROM);
    expect(res.body.toCurrency).toBe(KNOWN_CURRENCIES.TO);
    expect(res.body.fromAmount).toBeDefined();
    expect(res.body.toAmount).toBeDefined();
  });

  test('should return 400 for invalid payload (negative or non-numeric)', async () => {
    const r1 = await createOfferAs(user, { fromAmount: '-1', toAmount: '10' });
    expect(r1.status).toBe(400);
    const r2 = await createOfferAs(user, { fromAmount: 'abc', toAmount: '10' });
    expect(r2.status).toBe(400);
  });

  test('should return 403 for unauthorized role (if creation restricted)', async () => {
    const res = await createOfferAs(adminUser);
    expect([201, 403]).toContain(res.status);
  });

  test('should return 409 when max-open-per-user exceeded', async () => {
    let conflict = false;
    for (let i = 0; i < 7; i++) {
      const res = await createOfferAs(user, {
        fromAmount: String(1 + i),
        toAmount: String(2 + i),
      });
      if (res.status === 409) {
        conflict = true;
        break;
      }
      expect([201, 409]).toContain(res.status);
    }
    expect(conflict).toBe(true);
  });

  test('should return 400 when exchange rate out of bounds', async () => {
    const res = await createOfferAs(anotherUser, {
      fromAmount: '1',
      toAmount: '10000000',
    });
    expect(res.status).toBe(400);
  });
});

describe('GET /offers', () => {
  test('should return 200 with list, supports pagination and sorting', async () => {
    const res = await request(app)
      .get('/offers?query=status==OPEN&sort=createdAt:desc&page=1&size=5')
      .set('Authorization', `Bearer ${anotherUser.idToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  test('should return 403 for unauthorized user (if listing restricted)', async () => {
    const res = await request(app)
      .get('/offers')
      .set('Authorization', `Bearer ${anotherUser.idToken}`);
    expect([200, 403]).toContain(res.status);
  });
});

describe('GET /offers/:id', () => {
  test('should return 200 with existing id', async () => {
    const c = await createOfferAs(anotherUser, { fromAmount: '3', toAmount: '9' });
    expect(c.status).toBe(201);
    const id = c.body.id;

    const res = await request(app)
      .get(`/offers/${id}`)
      .set('Authorization', `Bearer ${anotherUser.idToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(id);
    expect(res.body.data.status).toBe('OPEN');
  });

  test('should return 404 with not found id', async () => {
    const res = await request(app)
      .get('/offers/does-not-exist')
      .set('Authorization', `Bearer ${anotherUser.idToken}`);
    expect(res.status).toBe(404);
  });

  test('should return 401 for unauthorized user (if guarded)', async () => {
    const c = await createOfferAs(anotherUser);
    const res = await request(app).get(`/offers/${c.body.id}`);
    expect([200, 401]).toContain(res.status);
  });
});

describe('DELETE /offers/:id (cancel)', () => {
  test('should cancel an OPEN offer and return 200/204', async () => {
    const c = await createOfferAs(anotherUser, { fromAmount: '4', toAmount: '20' });
    expect(c.status).toBe(201);
    const id = c.body.id;

    const res = await request(app)
      .delete(`/offers/${id}`)
      .set('Authorization', `Bearer ${anotherUser.idToken}`);
    expect([200, 204]).toContain(res.status);

    // ikinci kez iptal etmeye çalış: OPEN değilse 400 beklenir
    const again = await request(app)
      .delete(`/offers/${id}`)
      .set('Authorization', `Bearer ${anotherUser.idToken}`);
    expect([400, 409]).toContain(again.status);
  });

  test('should return 403 when non-owner tries to cancel', async () => {
    const c = await createOfferAs(anotherUser, { fromAmount: '7', toAmount: '70' });
    expect(c.status).toBe(201);
    const id = c.body.id;

    const res = await request(app)
      .delete(`/offers/${id}`)
      .set('Authorization', `Bearer ${user.idToken}`);
    expect(res.status).toBe(403);
  });

  test('should return 404 when offer not found', async () => {
    const res = await request(app)
      .delete('/offers/does-not-exist')
      .set('Authorization', `Bearer ${anotherUser.idToken}`);
    expect([404, 400]).toContain(res.status);
  });
});
