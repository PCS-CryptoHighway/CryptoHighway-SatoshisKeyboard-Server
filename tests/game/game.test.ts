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
  game_code: 'GAME_006',
};

const createdGame2 = {
  name: 'Game 2',
  description: 'Description for Game 2',
  status: 'ACTIVE',
  icon: 'https://placehold.co/64x64?text=Game+2',
  game_code: 'GAME_007',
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

  it('shouldnt create game with dublicate GAME_CODE and return 409', async () => {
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

  it('should return 200 with id includes = items', async () => {
    const res = await request(app)
      .get('/games/get-game?includes=items')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('Game 3');
    expect(res.body.includes).toBeDefined();
    expect(res.body.includes.items).toBeDefined();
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
    expect(Array.isArray(res.body.items)).toBe(true);
  });

  it('should return 200 and game list with page and size query', async () => {
    const res = await request(app)
      .get('/games?page=1&size=5')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
    expect(res.body.page).toBe(1);
    expect(res.body.size).toBe(5);
    expect(res.body.totalItems).toBeGreaterThanOrEqual(5);
    expect(res.body.totalPages).toBeGreaterThanOrEqual(1);
    expect(typeof res.body.hasNextPage).toBe('boolean');
    expect(typeof res.body.hasPrevPage).toBe('boolean');
  });

  it('should return filtered and sorted games by query and sort with default page and size', async () => {
    const res = await request(app)
      .get('/games?query=name==Game 1&sort=(name) desc')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
    expect(res.body.page).toBe(1);
    expect(res.body.size).toBe(10);
    expect(res.body.totalItems).toBeGreaterThanOrEqual(1);

    expect(res.body.items[0].data.name).toBe('Game 1');
  });

  it('should return games filtered by search param with default page and size', async () => {
    const res = await request(app)
      .get('/games?search=Game')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
    expect(res.body.page).toBe(1);
    expect(res.body.size).toBe(10);

    res.body.items.forEach((category: any) => {
      expect(category.data.name).toBeDefined();
    });
  });

  it('returns games with permissions when includes=items', async () => {
    const res = await request(app)
      .get('/games?includes=items')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);

    expect(res.body).toHaveProperty('page');
    expect(res.body).toHaveProperty('size');
    expect(res.body).toHaveProperty('totalItems');
    expect(res.body).toHaveProperty('totalPages');
    expect(res.body).toHaveProperty('hasNextPage');
    expect(res.body).toHaveProperty('hasPrevPage');

    res.body.items.forEach((item: any) => {
      expect(item).toHaveProperty('includes');
      expect(item.includes).toHaveProperty('items');
    });
  });

  it('returns items with game id', async () => {
    const user = adminUser;
    const res = await request(app)
      .get('/games/game-1/items')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBe(3);
  });
});
