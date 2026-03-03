import app from '../../src/app';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';
import { gameSeed } from './seed/game.start';
import request from 'supertest';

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
  await gameSeed();

  adminUser = await signInTestUser('adminuser@cryptohighway.com', 'Test1234!');
  user = await signInTestUser('user@cryptohighway.com', 'Test1234!');
}, 60000);

const createdGame = {
  name: 'Game 1',
  description: 'Description for Game 1',
  status: 'ACTIVE',
  icon: 'https://placehold.co/64x64?text=Game+1',
  gameCode: 'GAME_006',
};

const createdGame2 = {
  name: 'Game 2',
  description: 'Description for Game 2',
  status: 'ACTIVE',
  icon: 'https://placehold.co/64x64?text=Game+2',
  gameCode: 'GAME_007',
};

const createdGameInvalid = {
  status: 'Invalid',
};

const updatedGame = {
  name: 'Updated Game',
  description: 'Updated Game Description',
};

describe('POST /games', () => {
  it('should create game with authorized and return 201', async () => {
    const user = adminUser;

    const res = await request(app)
      .post('/games')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createdGame);

    expect(res.status).toBe(201);
    expect(res.body.name).toBe(createdGame.name);
  });

  it('shouldnt create game with dublicate gameCode and return 409', async () => {
    const user = adminUser;

    const res = await request(app)
      .post('/games')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createdGame);

    expect(res.status).toBe(409);
  });

  it('shouldnt create game if game is not valid', async () => {
    const user = adminUser;

    const res = await request(app)
      .post('/games')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createdGameInvalid);

    expect(res.status).toBe(400);
  });

  it('shouldnt create game and return 403 if user is unauthorized', async () => {
    const res = await request(app)
      .post('/games')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createdGame);

    expect(res.status).toBe(403);
  });
});

describe('PUT /games', () => {
  it('should update game and return 200', async () => {
    const user = adminUser;

    const resCreate = await request(app)
      .post('/games')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createdGame2);

    expect(resCreate.status).toBe(201);

    const resUpdate = await request(app)
      .put('/games/' + resCreate.body.id)
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(updatedGame);

    expect(resUpdate.status).toBe(200);
    expect(resUpdate.body.name).toBe(updatedGame.name);
    expect(resUpdate.body.icon).toBe(createdGame2.icon);
  });

  it('should return 404 if game is not found', async () => {
    const user = adminUser;

    const res = await request(app)
      .put('/games/' + 'deneme')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(updatedGame);

    expect(res.status).toBe(404);
  });

  it('should return 400 if game is not valid', async () => {
    const user = adminUser;

    const res = await request(app)
      .put('/games/' + 'update-game')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({ status: 'invalidData' });

    expect(res.status).toBe(400);
  });

  it('should return 403 if user is unauthorized', async () => {
    const res = await request(app)
      .put('/games/' + 'update-game')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(updatedGame);

    expect(res.status).toBe(403);
  });
});

describe('DELETE /games', () => {
  it('should delete game and return 204', async () => {
    const user = adminUser;

    const res = await request(app)
      .delete('/games/delete-game')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(204);

    const getRes = await request(app)
      .get('/games/delete-game')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(getRes.status).toBe(404);
  });

  it('shouldnt delete game and return 404 with invalid id', async () => {
    const user = adminUser;

    const res = await request(app)
      .delete('/games/deneme')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(404);
  });

  it('shouldnt delete game and return 403 with unauthz', async () => {
    const res = await request(app)
      .delete('/games/deneme')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(403);
  });
});

describe('GET /games', () => {
  it('should return 200 with id', async () => {
    const res = await request(app)
      .get('/games/get-game')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('Game 3');
    expect(res.body.includes).toBeUndefined();
  });

  it('should return 404 with not found id', async () => {
    const res = await request(app)
      .get('/games/deneme')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(404);
  });

  it('should return 200 and game list', async () => {
    const res = await request(app).get('/games').set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.limit).toBe(20);
    expect(res.body.cursor).toBeDefined();
  });

  it('should return 200 and game list', async () => {
    const res = await request(app)
      .get('/games?limit=2')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.limit).toBe(2);
    expect(res.body.data.length).toBe(2);
    expect(res.body.cursor).toBeDefined();
  });

  it('should return filtered and sorted games by query and sort', async () => {
    const res = await request(app)
      .get('/games?query=name==Game 1&sort=name:desc')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.limit).toBe(20);
    expect(res.body.cursor).toBeDefined();
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);

    res.body.data.forEach((game: any) => {
      expect(game.name).toBe('Game 1');
    });
  });

  it('should return games filtered by search param', async () => {
    const res = await request(app)
      .get('/games?search=Game 3')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);

    res.body.data.forEach((game: any) => {
      expect(game.name.includes('Game 3')).toBe(true);
    });
  });
});
