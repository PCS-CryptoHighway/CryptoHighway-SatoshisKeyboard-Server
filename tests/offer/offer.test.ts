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

async function getMyWallet(auth: { idToken: string }) {
  const res = await request(app)
    .get('/users/me/wallet')
    .set('Authorization', `Bearer ${auth.idToken}`);
  expect(res.status).toBe(200);
  const payload: any = res.body?.data ?? res.body ?? {};
  const usd = Number(payload.usdBalance ?? payload.USD ?? payload.usd ?? 0);
  const pcs = Number(payload.pcsBalance ?? payload.PCS ?? payload.pcs ?? 0);
  return { raw: payload, usd, pcs };
}

describe('POST /offers (reserve via wallet endpoint)', () => {
  test('in-game USD→PCS offer: USD rezerv edilir', async () => {
    const before = await getMyWallet(user);

    const res = await createOfferAs(user, { fromAmount: '5', toAmount: '15' });
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('OPEN');
    expect(res.body.fundingStatus).toBe('FUNDED');

    const after = await getMyWallet(user);
    expect(after.usd).toBe(before.usd - 5);
    expect(after.pcs).toBe(before.pcs);
  });

  test('yetersiz bakiye: fakir kullanıcı 409 alır ve bakiye değişmez', async () => {
    const before = await getMyWallet(anotherUser);

    const res = await createOfferAs(anotherUser, { fromAmount: '100001', toAmount: '9000' });
    expect(res.status).toBe(409);

    const after = await getMyWallet(anotherUser);
    expect(after.usd).toBe(before.usd);
    expect(after.pcs).toBe(before.pcs);
  });

  test('geçersiz payload (negatif / non-numeric) → 400', async () => {
    const r1 = await createOfferAs(user, { fromAmount: '-1', toAmount: '10' });
    expect(r1.status).toBe(400);
    const r2 = await createOfferAs(user, { fromAmount: 'abc', toAmount: '10' });
    expect(r2.status).toBe(400);
  });

  test('coin offer: cüzdan değişmez; ya 201 (PENDING_FUNDS) ya da 422 (wallet.addr yok)', async () => {
    const before = await getMyWallet(user);

    const res = await createOfferAs(user, {
      fromCurrency: 'USDT',
      toCurrency: 'PCS',
      fromAmount: '12',
      toAmount: '120',
    });

    if (res.status === 201) {
      expect(res.body.fundingStatus).toBe('PENDING_FUNDS');
      expect(res.body.escrowRef).toBeTruthy();
    } else {
      expect(res.status).toBe(422);
    }

    const after = await getMyWallet(user);
    expect(after.usd).toBe(before.usd);
    expect(after.pcs).toBe(before.pcs);
  });

  test('rol bazlı kısıt varsa 403 (değilse 201)', async () => {
    const res = await createOfferAs(adminUser);
    expect([201, 403]).toContain(res.status);
  });

  test('max-open-per-user aşıldığında 409', async () => {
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

  test('kuralsız uç oran (rate out of bounds) → 400', async () => {
    const res = await createOfferAs(anotherUser, { fromAmount: '1', toAmount: '10001' });
    expect(res.status).toBe(400);
  });
});

describe('GET /offers', () => {
  test('listeleme 200 döner; sayfalama/sıralama çalışır', async () => {
    const res = await request(app)
      .get('/offers?query=status==OPEN&sort=createdAt:desc&page=1&size=5')
      .set('Authorization', `Bearer ${anotherUser.idToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  test('listeleme yetkisi yoksa 403 (aksi 200)', async () => {
    const res = await request(app)
      .get('/offers')
      .set('Authorization', `Bearer ${anotherUser.idToken}`);
    expect([200, 403]).toContain(res.status);
  });
});

describe('GET /offers/:id', () => {
  test('mevcut id ile 200', async () => {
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

  test('olmayan id ile 404', async () => {
    const res = await request(app)
      .get('/offers/does-not-exist')
      .set('Authorization', `Bearer ${anotherUser.idToken}`);
    expect(res.status).toBe(404);
  });

  test('auth yoksa 401 (ya da açık ise 200)', async () => {
    const c = await createOfferAs(adminUser);
    const res = await request(app).get(`/offers/${c.body.id}`);
    expect([200, 401]).toContain(res.status);
  });
});

describe('DELETE /offers/:id (cancel + refund via wallet endpoint)', () => {
  test('OPEN in-game offer iptal: rezerv edilen USD iade edilir', async () => {
    const before = await getMyWallet(anotherUser);

    const created = await createOfferAs(anotherUser, { fromAmount: '4', toAmount: '20' });
    expect(created.status).toBe(201);
    const id = created.body.id;

    const mid = await getMyWallet(anotherUser);
    expect(mid.usd).toBe(before.usd - 4);

    const delRes = await request(app)
      .delete(`/offers/${id}`)
      .set('Authorization', `Bearer ${anotherUser.idToken}`);
    expect([200, 204]).toContain(delRes.status);

    const after = await getMyWallet(anotherUser);
    expect(after.usd).toBe(before.usd);

    const again = await request(app)
      .delete(`/offers/${id}`)
      .set('Authorization', `Bearer ${anotherUser.idToken}`);
    expect([400, 409]).toContain(again.status);
  });

  test('başkasının offerını iptal etmeye çalışma → 403', async () => {
    const c = await createOfferAs(anotherUser, { fromAmount: '7', toAmount: '70' });
    expect(c.status).toBe(201);
    const id = c.body.id;

    const res = await request(app)
      .delete(`/offers/${id}`)
      .set('Authorization', `Bearer ${user.idToken}`);
    expect(res.status).toBe(403);
  });

  test('olmayan offer id → 404/400', async () => {
    const res = await request(app)
      .delete('/offers/does-not-exist')
      .set('Authorization', `Bearer ${anotherUser.idToken}`);
    expect([404, 400]).toContain(res.status);
  });
});
