/**
 * X111 (2026-11-10) · TOHUM SİNYALİ YAYINLANMAZ — «Development signal snapshot» Signal ekranında görünmesin.
 *
 * Ölçüm (11-10, salt okuma): Server kodu bu cümleyi 10-08'den beri üretmiyor (`seedSignals` kaldırıldı,
 * `tests/seed/tohum-gelistirici-cumlesi.test.ts` G1/G2). Ama dev DB `cryptohighway_sk` › `Mission` hâlâ tek satır taşıyor:
 * `seed-signal-1` · 2026-09-26 · «Development signal snapshot for integration tests.» (uydurma 0,72 / 0,68 / 0,55). Yerel API
 * (TF ve sim bu DB'den okur) en yeni satırı döndürdüğü için oyuncu o cümleyi görüyordu. Satırı silmek Reader'da; kod artık
 * `seed-` önekli satırı hiçbir okumada sinyal saymaz → gerçek sinyal yoksa 404 (dürüst boş hâl), varsa gerçek olan.
 *
 *   S1 yalnız tohum satırı: `getCurrentSignal` 404 · `reactToSignal(tohum)` 404 · operatör güncellemesi 404 · panel okuması 404
 *   S2 tohum satırı gerçek sinyalden YENİ olsa da: oyuncu ve panel gerçek sinyali görür, tohum cümlesi hiçbir cevapta yok
 *   S3 gerçek sinyale tepki çalışır (süzgeç gerçek satırı dışarıda bırakmaz)
 */
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import { setSecureContext } from '../../src/core/config/context';
import { getCurrentSignal, reactToSignal, updateCurrentSignal } from '../../src/features/mission/mission.service';
import { resetDatabase } from '../utils/resetDatabase';

const ANAHTAR = 'x111-panel-anahtari';
const TOHUM_CUMLESI = 'Development signal snapshot for integration tests.';
const UID = 'x111_user';

const olarak = <T>(roller: string[], fn: () => Promise<T>): Promise<T> =>
  setSecureContext({ userId: UID, roles: roller, permissions: [] } as never, fn) as Promise<T>;
const durum = async (p: Promise<unknown>) => p.then(() => 200, (e: { status?: number; statusCode?: number }) => e.status ?? e.statusCode ?? -1);

const satir = (fazla: Record<string, unknown>) => ({
  currentMarket: 'BULLISH', marketTrend: 'UPTREND', trendValue: 0.72, mediumTermProbability: 'HIGH', mtpiValue: 0.68,
  longTermProbability: 'MEDIUM', ltpiValue: 0.55, executeAllowed: false, executeRules: [], ...fazla,
});

beforeAll(async () => {
  await resetDatabase();
  process.env.ADMIN_API_SECRET = ANAHTAR;
  await prisma.user.create({ data: { id: UID, username: 'x111user', email: null, isGuest: true, identities: { anonymous: [UID] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE' } as never });
  await prisma.mission.create({ data: { id: 'seed-signal-1', description: TOHUM_CUMLESI, ...satir({}), createdAt: new Date('2026-09-26T20:13:42.929Z') } });
}, 90000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('X111 · tohum sinyali yayınlanmaz', () => {
  it('S1 yalnız tohum satırı: oyuncu 404 · tepki 404 · operatör güncellemesi 404 · panel 404', async () => {
    expect(await prisma.mission.count()).toBe(1); // vakum: tohum satırı gerçekten tabloda
    expect(await durum(olarak(['USER'], () => getCurrentSignal('en')))).toBe(404);
    expect(await durum(olarak(['USER'], () => reactToSignal(UID, 'seed-signal-1', '🔥')))).toBe(404);
    expect(await durum(olarak(['ADMIN'], () => updateCurrentSignal({ description: 'x' })))).toBe(404);
    const panel = await request(app).get('/admin/intel/current').set('X-Admin-Secret', ANAHTAR);
    expect(panel.status).toBe(404);
    expect(JSON.stringify(panel.body)).not.toContain(TOHUM_CUMLESI);
  });

  it('S2 tohum satırı gerçekten yeni olsa da oyuncu ve panel gerçek sinyali görür', async () => {
    const gercek = await prisma.mission.create({ data: { description: 'Basket leans to majors.', ...satir({}), createdAt: new Date('2026-09-20T00:00:00Z') }, select: { id: true } });
    const s = await olarak(['USER'], () => getCurrentSignal('en'));
    expect([s.id, s.description]).toEqual([gercek.id, 'Basket leans to majors.']);
    const panel = await request(app).get('/admin/intel/current').set('X-Admin-Secret', ANAHTAR);
    expect(panel.status).toBe(200);
    expect(JSON.stringify(panel.body)).toContain(gercek.id);
    expect(JSON.stringify(panel.body)).not.toContain(TOHUM_CUMLESI);
  });

  it('S3 gerçek sinyale tepki çalışır', async () => {
    const gercek = (await prisma.mission.findFirst({ where: { NOT: { id: 'seed-signal-1' } } }))!;
    expect(await durum(olarak(['USER'], () => reactToSignal(UID, gercek.id, '🔥')))).toBe(200);
  });
});
