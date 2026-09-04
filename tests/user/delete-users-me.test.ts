import fs from 'fs';
import path from 'path';
import request from 'supertest';
import prisma from '../../src/core/config/db';
import app from '../../src/app';
import { resetDatabase } from '../utils/resetDatabase';
import { createMockIdToken, deletedMockUids } from '../../src/test-support/firebase-auth.mock';

/**
 * `DELETE /users/me` — ROUTE SIRASI NÖBETİ (F18.2, 2026-09-04).
 *
 * Uç 2026-08-29'da doğdu (Apple 5.1.1(v): kimlik JETONDAN) ve bugün hiçbir
 * istemci çağırmıyor (iOS ve RN `/users/{uid}`). Sırası yalnız bir YORUMLA
 * korunuyordu: `router.delete('/me')` `'/:id'` kayıtlarından ÖNCE durmak
 * zorunda — Express ilk eşleşeni alır; ters sırada `/users/me` `id = "me"`
 * olarak `/:id`'ye düşer, servis `"me" !== ctx.userId` deyip 403 verir ve uç
 * SESSİZCE ölür. Yorum bir alet değildir; bu süit aleti.
 *
 * MUTASYON KANITI: `router.delete('/me', …)` satırı `/:id` kayıtlarının
 * ALTINA taşınınca test 1 (204 → 403) ve test 3 (statik sıra) kırmızı.
 */

const EK = `dme${Date.now()}`;
const UID = `${EK}-me`;
const EMAIL = `${UID}@t.local`;

beforeAll(async () => {
  await resetDatabase();
  await prisma.user.create({
    data: {
      id: UID,
      email: EMAIL,
      username: UID.slice(0, 20),
      identities: {},
      provider: 'password',
      platform: 'ios',
      status: 'ACTIVE',
    } as never,
  });
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('DELETE /users/me — kimlik jetondan, sıra /:id önünde', () => {
  it('🔴 VAKUM: satır gerçekten var ve Firebase defteri bu uid için boş', async () => {
    expect(await prisma.user.count({ where: { id: UID } })).toBe(1);
    expect(deletedMockUids).not.toContain(UID);
  });

  it('🔴 jetonun sahibi kendi hesabını /me ile siler → 204; DB satırı ve Firebase hesabı gider', async () => {
    const res = await request(app)
      .delete('/users/me')
      .set('Authorization', `Bearer ${createMockIdToken(UID, EMAIL, true)}`);
    // Ters sırada burası 403 olur (`/:id` "me"yi yakalar, servis sahiplik der).
    expect({ status: res.status, body: res.body }).toEqual({ status: 204, body: {} });
    expect(await prisma.user.count({ where: { id: UID } })).toBe(0);
    expect(deletedMockUids.filter(u => u === UID)).toEqual([UID]);
  }, 60000);

  it("🔴 STATİK SIRA: `router.delete('/me')` `/:id` kayıtlarından ÖNCE yazılı", () => {
    const kaynak = fs.readFileSync(
      path.join(process.cwd(), 'src/features/user/user.route.ts'),
      'utf-8',
    );
    const me = kaynak.indexOf("router.delete('/me'");
    const id = kaynak.indexOf("router.delete('/:id'");
    // VAKUM: ikisi de gerçekten var — biri yoksa `-1 < x` sessizce yeşil olurdu.
    expect({ meVar: me >= 0, idVar: id >= 0 }).toEqual({ meVar: true, idVar: true });
    expect(me).toBeLessThan(id);
  });
});
