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

async function cleanupOpenOffersFor(auth: { idToken: string; localId: string }) {
  // sayfalı listeleme ile tüm OPEN teklifleri çekip sadece kendi oluşturduklarını iptal et
  let page = 1;
  const size = 50;

  while (true) {
    const listRes = await request(app)
      .get(`/offers?query=status==OPEN&page=${page}&size=${size}`)
      .set('Authorization', `Bearer ${auth.idToken}`);

    // Listeleme yetkisi yoksa çık (403) ya da beklenmedik durum
    if (listRes.status !== 200) break;

    const data: any[] = Array.isArray(listRes.body?.data) ? listRes.body.data : [];
    const mine = data.filter(o => o?.makerId === auth.localId);

    // Sadece kendi offer'larını iptal et
    await Promise.all(
      mine.map(o =>
        request(app)
          .delete(`/offers/${o.id}`)
          .set('Authorization', `Bearer ${auth.idToken}`)
          // 200/204 başarı; 400/409 vs. olursa da yola devam (aktif trade vb.)
          .then(() => void 0)
          .catch(() => void 0),
      ),
    );

    const totalPages = Number(listRes.body?.totalPages ?? 1);
    if (page >= totalPages) break;
    page += 1;
  }
}

async function cleanupAllOpenOffers() {
  await Promise.all([cleanupOpenOffersFor(user), cleanupOpenOffersFor(anotherUser)]);
}

async function getMyWallet(auth: { idToken: string; localId: string }) {
  const res = await request(app)
    .get(`/users/${auth.localId}/wallet`)
    .set('Authorization', `Bearer ${auth.idToken}`);
  expect(res.status).toBe(200);
  const payload: any = res.body?.data ?? res.body ?? {};
  const usd = Number(payload.usdBalance ?? payload.USD ?? payload.usd ?? 0);
  const pcs = Number(payload.pcsBalance ?? payload.PCS ?? payload.pcs ?? 0);
  return { raw: payload, usd, pcs };
}

describe('POST /offers (reserve via wallet endpoint)', () => {
  beforeAll(async () => {
    await cleanupAllOpenOffers();
  });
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
    const res = await createOfferAs(anotherUser, { fromAmount: '1', toAmount: '1000000001' });
    expect(res.status).toBe(400);
  });
});

describe('GET /offers', () => {
  beforeAll(async () => {
    await cleanupAllOpenOffers();
  });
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
  beforeAll(async () => {
    await cleanupAllOpenOffers();
  });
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
  beforeAll(async () => {
    await cleanupAllOpenOffers();
  });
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

// --- helpers ---
async function acceptOfferAs(auth: { idToken: string }, offerId: string) {
  return request(app)
    .post(`/offers/${offerId}/accept`)
    .set('Authorization', `Bearer ${auth.idToken}`)
    .send();
}

// --- tests ---
describe('POST /offers/:id/accept', () => {
  beforeAll(async () => {
    await cleanupAllOpenOffers();
  });
  test('başarılı kabul: maker tekrar çekilmez; taker öder ve alır', async () => {
    // maker: user, taker: anotherUser
    const makerBefore = await getMyWallet(user);
    const takerBefore = await getMyWallet(anotherUser);

    // Maker 6 USD -> 60 PCS teklif açsın (1:10 örnek, seed kurallarına uygun küçük değer)
    const createRes = await createOfferAs(user, {
      fromAmount: '6',
      toAmount: '60',
      fromCurrency: KNOWN_CURRENCIES.FROM,
      toCurrency: KNOWN_CURRENCIES.TO,
    });
    expect(createRes.status).toBe(201);
    const id = createRes.body.id;

    const makerMid = await getMyWallet(user);
    expect(makerMid.usd).toBe(makerBefore.usd - 6);

    // Accept
    const acceptRes = await acceptOfferAs(anotherUser, id);
    expect([200, 201]).toContain(acceptRes.status);
    expect(acceptRes.body?.status ?? acceptRes.body?.data?.status ?? 'COMPLETED').toBe('COMPLETED');

    // Bakiye kontrolleri
    const makerAfter = await getMyWallet(user);
    const takerAfter = await getMyWallet(anotherUser);

    // maker 'fromCurrency' USD tekrar çekilmemeli (mid ile aynı kalmalı)
    expect(makerAfter.usd).toBe(makerMid.usd);
    // maker 'toCurrency' PCS kazanmalı
    expect(makerAfter.pcs).toBe(makerBefore.pcs + 60);

    // taker PCS öder, USD alır
    expect(takerAfter.pcs).toBe(takerBefore.pcs - 60);
    expect(takerAfter.usd).toBe(takerBefore.usd + 6);

    // Offer durumu FILLED olmalı
    const getRes = await request(app)
      .get(`/offers/${id}`)
      .set('Authorization', `Bearer ${anotherUser.idToken}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.status).toBe('FILLED');
  });

  test('aynı offer ikinci kez kabul edilemez (idempotency/concurrency)', async () => {
    const createRes = await createOfferAs(user, { fromAmount: '2', toAmount: '20' });
    expect(createRes.status).toBe(201);
    const id = createRes.body.id;

    const [r1, r2] = await Promise.all([
      acceptOfferAs(anotherUser, id),
      acceptOfferAs(anotherUser, id),
    ]);

    const statuses = [r1.status, r2.status];
    // Birisi başarılı (200/201), diğeri 409 olmalı
    expect(statuses.some(s => s === 200 || s === 201)).toBe(true);
    expect(statuses.some(s => s === 409)).toBe(true);
  });

  test('kullanıcı kendi offerını kabul edemez → 409', async () => {
    const createRes = await createOfferAs(user, { fromAmount: '3', toAmount: '30' });
    expect(createRes.status).toBe(201);
    const id = createRes.body.id;

    const acceptRes = await acceptOfferAs(user, id);
    expect(acceptRes.status).toBe(409);
  });

  test('coin içeren kabul desteklenmiyor → 422', async () => {
    // USD -> USDT (toCurrency coin) teklifi oluştur (create izin veriyorsa)
    const createRes = await createOfferAs(user, {
      fromAmount: '2',
      toAmount: '2',
      fromCurrency: 'USD',
      toCurrency: 'USDT',
    });

    // create başarısız olursa (kurallar el vermezse) bu test anlamsız;
    // başarıyla oluşursa accept'in 422 dönmesi gerekir.
    if (createRes.status === 201) {
      const id = createRes.body.id;
      const acceptRes = await acceptOfferAs(anotherUser, id);
      expect(acceptRes.status).toBe(422);
    } else {
      // Eğer create 4xx verdiyse bu akışta accept aşamasına geçemeyiz.
      // Yine de mevcut davranış "coin settlement not supported" ilkesine uygun.
      expect([400, 403, 409, 422]).toContain(createRes.status);
    }
  });

  test('yetersiz taker bakiyesi → 409 ve hiçbir tarafın bakiyesi kalıcı değişmez', async () => {
    const takerBefore = await getMyWallet(anotherUser);
    const makerBeforePre = await getMyWallet(user);

    const fromAmountNum = Math.min(Math.max(1, makerBeforePre.usd), 5);
    expect(fromAmountNum).toBeGreaterThan(0);
    const fromAmount = String(fromAmountNum);

    const toAmount = String((takerBefore.pcs || 0) + 1);

    const createRes = await createOfferAs(user, {
      fromCurrency: 'USD',
      toCurrency: 'PCS',
      fromAmount,
      toAmount,
    });
    expect(createRes.status).toBe(201);
    const id = createRes.body.id;

    const makerBefore = await getMyWallet(user);

    const acceptRes = await acceptOfferAs(anotherUser, id);
    expect(acceptRes.status).toBe(409);

    const takerAfter = await getMyWallet(anotherUser);
    const makerAfter = await getMyWallet(user);

    expect(takerAfter.pcs).toBe(takerBefore.pcs);
    expect(takerAfter.usd).toBe(takerBefore.usd);

    expect(makerAfter.usd).toBe(makerBefore.usd);
    expect(makerAfter.pcs).toBe(makerBefore.pcs);

    const offerGet = await request(app)
      .get(`/offers/${id}`)
      .set('Authorization', `Bearer ${anotherUser.idToken}`);
    expect(offerGet.status).toBe(200);
    expect(offerGet.body.data.status).toBe('OPEN');
  });

  test('olmayan offer id → 404/400', async () => {
    const res = await request(app)
      .post('/offers/does-not-exist/accept')
      .set('Authorization', `Bearer ${anotherUser.idToken}`)
      .send();
    expect([404, 400]).toContain(res.status);
  });

  test('auth yoksa 401', async () => {
    const created = await createOfferAs(user, { fromAmount: '1', toAmount: '10' });
    expect(created.status).toBe(201);
    const res = await request(app).post(`/offers/${created.body.id}/accept`).send();
    expect([401, 403]).toContain(res.status);
  });

  test('aynı anda 2 accept çağrısı: biri kazanır (200/201), diğeri 409', async () => {
    const makerBefore = await getMyWallet(user);
    const takerBefore = await getMyWallet(anotherUser);

    const createRes = await createOfferAs(user, { fromAmount: '6', toAmount: '60' });
    expect(createRes.status).toBe(201);
    const id = createRes.body.id;

    // aynı anda ateşle
    const [r1, r2] = await Promise.all([
      acceptOfferAs(anotherUser, id),
      acceptOfferAs(anotherUser, id),
    ]);

    // tam olarak bir tanesi başarılı olmalı
    const ok = [r1.status, r2.status].filter(s => s === 200 || s === 201).length;
    const ko = [r1.status, r2.status].filter(s => s === 409).length;
    expect(ok).toBe(1);
    expect(ko).toBe(1);

    // Offer artık FILLED
    const getRes = await request(app)
      .get(`/offers/${id}`)
      .set('Authorization', `Bearer ${anotherUser.idToken}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.status).toBe('FILLED');

    // Bakiye değişimleri yalnızca bir kez uygulanmış olmalı
    const makerAfter = await getMyWallet(user);
    const takerAfter = await getMyWallet(anotherUser);
    expect(makerAfter.usd).toBe(makerBefore.usd - 6); // create'de rezerv
    expect(makerAfter.pcs).toBe(makerBefore.pcs + 60); // accept'te tek sefer credit
    expect(takerAfter.pcs).toBe(takerBefore.pcs - 60); // tek sefer debit
    expect(takerAfter.usd).toBe(takerBefore.usd + 6); // tek sefer credit
  });

  test('yüksek eşzamanlılık: 10 paralel accept → tam 1 başarı, 9 adet 409', async () => {
    const makerBefore = await getMyWallet(user);
    const takerBefore = await getMyWallet(anotherUser);

    const createRes = await createOfferAs(user, { fromAmount: '6', toAmount: '60' });
    expect(createRes.status).toBe(201);
    const id = createRes.body.id;

    const attempts = 10;
    const results = await Promise.allSettled(
      Array.from({ length: attempts }, () => acceptOfferAs(anotherUser, id)),
    );

    const statuses = results
      .map(r => (r.status === 'fulfilled' ? r.value.status : 0))
      .filter(Boolean);

    const ok = statuses.filter(s => s === 200 || s === 201).length;
    const ko = statuses.filter(s => s === 409).length;

    expect(ok).toBe(1);
    expect(ko).toBe(attempts - 1);

    // Offer FILLED kaldı mı?
    const getRes = await request(app)
      .get(`/offers/${id}`)
      .set('Authorization', `Bearer ${anotherUser.idToken}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.status).toBe('FILLED');

    // Bakiye tek kez oynamış olmalı
    const makerAfter = await getMyWallet(user);
    const takerAfter = await getMyWallet(anotherUser);
    expect(makerAfter.usd).toBe(makerBefore.usd - 6);
    expect(makerAfter.pcs).toBe(makerBefore.pcs + 60);
    expect(takerAfter.pcs).toBe(takerBefore.pcs - 60);
    expect(takerAfter.usd).toBe(takerBefore.usd + 6);
  });
});
