import app from '../../src/app';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';
import { friendSeed } from './seed/friend.start';
import request from 'supertest';

let requester: {
  idToken: string;
  localId: string;
};

let acceptedUser: {
  idToken: string;
  localId: string;
};

let rejectedUser: {
  idToken: string;
  localId: string;
};

let user3: {
  idToken: string;
  localId: string;
};

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await friendSeed();

  requester = await signInTestUser('user1@cryptohighway.com', 'Test1234!');
  acceptedUser = await signInTestUser('user4@cryptohighway.com', 'Test1234!');
  rejectedUser = await signInTestUser('user5@cryptohighway.com', 'Test1234!');
  user3 = await signInTestUser('user3@cryptohighway.com', 'Test1234!');
}, 60000);

const createFriendRequest = async (
  requester: { idToken: string; localId: string },
  username: string,
) => {
  const res = await request(app)
    .post('/friends/requests')
    .set('Authorization', `Bearer ${requester.idToken}`)
    .send({
      username: username,
    });
  return res;
};

const acceptFriendRequest = async (
  addressee: { idToken: string; localId: string },
  requestId: string,
) => {
  const res = await request(app)
    .post(`/friends/requests/${requestId}/accept`)
    .set('Authorization', `Bearer ${addressee.idToken}`);
  return res;
};

const rejectFriendRequest = async (
  addressee: { idToken: string; localId: string },
  requestId: string,
) => {
  const res = await request(app)
    .post(`/friends/requests/${requestId}/reject`)
    .set('Authorization', `Bearer ${addressee.idToken}`);
  return res;
};

const listFriendRequests = async (requester: { idToken: string; localId: string }) => {
  const res = await request(app)
    .get(`/friends/requests`)
    .set('Authorization', `Bearer ${requester.idToken}`);
  return res;
};

const listFriend = async (owner: { idToken: string; localId: string }) => {
  const res = await request(app).get(`/friends`).set('Authorization', `Bearer ${owner.idToken}`);
  return res;
};

describe('Friend Happy Path', () => {
  it('should create a friend request and accept it', async () => {
    const createFriendRequestRes = await createFriendRequest(requester, 'user4');
    expect(createFriendRequestRes.status).toBe(201);
    const requestId = createFriendRequestRes.body.data.id;
    expect(requestId).toBeDefined();
    const acceptFriendRequestRes = await acceptFriendRequest(acceptedUser, requestId);
    expect(acceptFriendRequestRes.status).toBe(200);
    expect(acceptFriendRequestRes.body.data.status).toBe('ACCEPTED');
  });

  it('should create a friend request and reject it', async () => {
    const createFriendRequestRes = await createFriendRequest(requester, 'user5');
    expect(createFriendRequestRes.status).toBe(201);
    expect(createFriendRequestRes.status).toBe(201);
    const requestId = createFriendRequestRes.body.data.id;
    const rejectFriendRequestRes = await rejectFriendRequest(rejectedUser, requestId);
    expect(rejectFriendRequestRes.status).toBe(200);
    expect(rejectFriendRequestRes.body.data.status).toBe('REJECTED');
  });

  it('should list friend requests', async () => {
    const listedFriendRequests = await listFriendRequests(requester);
    console.log({ friendRequests: listedFriendRequests.body });
    expect(listedFriendRequests.status).toBe(200);
  });

  it('should list friend', async () => {
    const listedFriend = await listFriend(requester);
    console.log({ friendRequests: listedFriend.body });
    expect(listedFriend.status).toBe(200);
  });

  it('should create a friend request and accept it when the addressee already has a pending friend request', async () => {
    const createFriendRequestRes = await createFriendRequest(user3, 'user1');
    expect(createFriendRequestRes.status).toBe(201);
    expect(createFriendRequestRes.body.data.status).toBe('ACCEPTED');
  });
});

describe('Friend Negative Path', () => {
  let user1: { idToken: string; localId: string }; // requester (user1)
  let user2: { idToken: string; localId: string }; // already friend with user1
  let user3: { idToken: string; localId: string }; // pending request target from user1
  let user6: { idToken: string; localId: string }; // random third user

  beforeAll(async () => {
    await resetDatabase();
    await seed();
    await friendSeed();
    user1 = await signInTestUser('user1@cryptohighway.com', 'Test1234!');
    user2 = await signInTestUser('user2@cryptohighway.com', 'Test1234!');
    user3 = await signInTestUser('user3@cryptohighway.com', 'Test1234!');
    user6 = await signInTestUser('user6@cryptohighway.com', 'Test1234!');
  });

  it('should NOT allow sending a friend request to an already-friend user', async () => {
    // Seed: user1 <-> user2 are already friends
    const res = await request(app)
      .post('/friends/requests')
      .set('Authorization', `Bearer ${user1.idToken}`)
      .send({ username: 'user2' });

    // Beklenti: 409 Conflict veya 400 Bad Request
    expect([409, 400]).toContain(res.status);
    expect(res.body).not.toHaveProperty('data');
  });

  it('should NOT allow sending a duplicate friend request while one is PENDING', async () => {
    // Seed: user1 -> user3 is already PENDING
    const res = await request(app)
      .post('/friends/requests')
      .set('Authorization', `Bearer ${user1.idToken}`)
      .send({ username: 'user3' });

    // Beklenti: 409 Conflict
    expect([409, 400]).toContain(res.status);
    expect(res.body).not.toHaveProperty('data');
  });

  it('should NOT allow sending a friend request to self', async () => {
    const res = await request(app)
      .post('/friends/requests')
      .set('Authorization', `Bearer ${user1.idToken}`)
      .send({ username: 'user1' });

    expect([400, 422]).toContain(res.status);
    expect(res.body).not.toHaveProperty('data');
  });

  it('should NOT allow sending a friend request to a non-existing username', async () => {
    const res = await request(app)
      .post('/friends/requests')
      .set('Authorization', `Bearer ${user1.idToken}`)
      .send({ username: 'no_such_user_999' });

    expect([404, 400]).toContain(res.status);
    expect(res.body).not.toHaveProperty('data');
  });

  it('should NOT allow the requester to ACCEPT their own outgoing request', async () => {
    // Yeni bir pending request üretelim: user1 -> user5
    const createRes = await request(app)
      .post('/friends/requests')
      .set('Authorization', `Bearer ${user1.idToken}`)
      .send({ username: 'user5' });
    expect(createRes.status).toBe(201);

    const reqId = createRes.body.data.id as string;

    // Aynı isteği requester (user1) kabul etmeye çalışsın
    const acceptRes = await request(app)
      .post(`/friends/requests/${reqId}/accept`)
      .set('Authorization', `Bearer ${user1.idToken}`);

    expect([403, 401]).toContain(acceptRes.status);
    expect(acceptRes.body).not.toHaveProperty('data');
  });

  it('should NOT allow a third-party user to ACCEPT someone else’s request', async () => {
    // Yeni pending: user1 -> user4
    const createRes = await request(app)
      .post('/friends/requests')
      .set('Authorization', `Bearer ${user1.idToken}`)
      .send({ username: 'user4' });
    expect(createRes.status).toBe(201);
    const reqId = createRes.body.data.id as string;

    // Alakasız user6 kabul etmeye çalışsın
    const acceptRes = await request(app)
      .post(`/friends/requests/${reqId}/accept`)
      .set('Authorization', `Bearer ${user6.idToken}`);

    expect([403, 401]).toContain(acceptRes.status);
    expect(acceptRes.body).not.toHaveProperty('data');
  });

  it('should NOT allow a third-party user to REJECT someone else’s request', async () => {
    // Yeni pending: user1 -> user6
    const createRes = await request(app)
      .post('/friends/requests')
      .set('Authorization', `Bearer ${user1.idToken}`)
      .send({ username: 'user6' });
    expect(createRes.status).toBe(201);
    const reqId = createRes.body.data.id as string;

    // Alakasız user2 reddetmeye çalışsın
    const rejectRes = await request(app)
      .post(`/friends/requests/${reqId}/reject`)
      .set('Authorization', `Bearer ${user2.idToken}`);

    expect([403, 401]).toContain(rejectRes.status);
    expect(rejectRes.body).not.toHaveProperty('data');
  });

  it('should NOT allow ACCEPT on a non-existing request id', async () => {
    const acceptRes = await request(app)
      .post(`/friends/requests/00000000-0000-0000-0000-000000000000/accept`)
      .set('Authorization', `Bearer ${user1.idToken}`);

    expect([404, 400]).toContain(acceptRes.status);
    expect(acceptRes.body).not.toHaveProperty('data');
  });

  it('should NOT allow REJECT on a non-existing request id', async () => {
    const rejectRes = await request(app)
      .post(`/friends/requests/00000000-0000-0000-0000-000000000000/reject`)
      .set('Authorization', `Bearer ${user1.idToken}`);

    expect([404, 400]).toContain(rejectRes.status);
    expect(rejectRes.body).not.toHaveProperty('data');
  });

  it('should NOT allow ACCEPT twice (idempotency - second attempt fails)', async () => {
    // user2 -> user4 pending
    const createRes = await request(app)
      .post('/friends/requests')
      .set('Authorization', `Bearer ${user2.idToken}`)
      .send({ username: 'user4' });
    expect(createRes.status).toBe(201);
    const reqId = createRes.body.data.id as string;

    // Doğru addressee kabul etsin
    const first = await request(app)
      .post(`/friends/requests/${reqId}/accept`)
      .set('Authorization', `Bearer ${acceptedUser.idToken}`); // from happy path scope
    expect(first.status).toBe(200);

    // İkinci kez kabul denemesi
    const second = await request(app)
      .post(`/friends/requests/${reqId}/accept`)
      .set('Authorization', `Bearer ${acceptedUser.idToken}`);
    expect([409, 400]).toContain(second.status);
  });

  it('should NOT allow REJECT after ACCEPT (finalized request cannot change)', async () => {
    // user2 -> user5 pending
    const createRes = await request(app)
      .post('/friends/requests')
      .set('Authorization', `Bearer ${user2.idToken}`)
      .send({ username: 'user5' });
    expect(createRes.status).toBe(201);
    const reqId = createRes.body.data.id as string;

    // user5 kabul etsin
    const acceptRes = await request(app)
      .post(`/friends/requests/${reqId}/accept`)
      .set('Authorization', `Bearer ${rejectedUser.idToken}`); // user5 oturumu
    expect(acceptRes.status).toBe(200);

    // Sonrasında reddetme denemesi
    const rejectRes = await request(app)
      .post(`/friends/requests/${reqId}/reject`)
      .set('Authorization', `Bearer ${rejectedUser.idToken}`);
    expect([409, 400]).toContain(rejectRes.status);
  });

  it('should NOT allow ACCEPT after REJECT (finalized request cannot change)', async () => {
    // user2 -> user6 pending
    const createRes = await request(app)
      .post('/friends/requests')
      .set('Authorization', `Bearer ${user2.idToken}`)
      .send({ username: 'user6' });
    expect(createRes.status).toBe(201);
    const reqId = createRes.body.data.id as string;

    // user6 önce reddetsin
    const rejectRes = await request(app)
      .post(`/friends/requests/${reqId}/reject`)
      .set('Authorization', `Bearer ${user6.idToken}`);
    expect(rejectRes.status).toBe(200);

    // sonra kabul etmeye çalışsın → reddedilmiş isteğe tekrar ACCEPT denemesi
    const acceptRes = await request(app)
      .post(`/friends/requests/${reqId}/accept`)
      .set('Authorization', `Bearer ${user6.idToken}`);
    expect([409, 400]).toContain(acceptRes.status);
  });

  it('should NOT allow actions without Authorization header', async () => {
    const createRes = await request(app).post('/friends/requests').send({ username: 'user2' });

    expect([401, 403]).toContain(createRes.status);

    const listReqRes = await request(app).get('/friends/requests');
    expect([401, 403]).toContain(listReqRes.status);

    const listFriendRes = await request(app).get('/friends');
    expect([401, 403]).toContain(listFriendRes.status);
  });
});
