/**
 * BLOK 359 — LASER PASİF HASADI OYUNCUNUN ETKİNLİK GEÇMİŞİNDE (2026-10-16)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Bulgu (web 358): `POST /v3/tycoon/overload` bakiyeye `LFA_HARVEST` yazar
 * (`v3-tycoon/tycoon.service.ts`, anahtar `tycoon:…`), ama `/sk/wallet`
 * `activity` yalnız `SK_*` türlerini okuduğu için hasat oyuncunun geçmişinde
 * görünmüyordu. CLAUDE.md kural 7 + DERSLER KARAR 112 ("LFA Laser" tek ürün):
 * bakiyeyi değiştiren gerçek hareket oyuncunun geçmişinde görünür.
 *
 *   H1 hasat sonrası `activity` en üstte `LFA_HARVEST` satırı: tutar = toplanan
 *      (P1X = cent), gold 0, items []; SK_* satırları aynen altta
 *   H2 (Blok 361, KARAR 115 ile BİLEREK TERS DÖNDÜ; 359'da "öneksiz tür görünmez"di):
 *      para taşıyan öneksiz ödül (`DAILY_RETURN_REWARD`) artık en üstte görünür
 *   H3 şeffaflık defteri kapsamı değişmedi (`sk-` öneki; hasat anahtarı `tycoon:`)
 *
 * BLOK 361 — KARAR 115 S1 (`KARAR-NOTU-CUZDAN-GECMISI-2026-10-16.md` §4 + §7 S1): filtre tür
 * listesinden PARA YÜKLEMİNE döner (`deltaP1x ≠ 0` ∨ `deltaGold ≠ 0` ∨ `deltaKeyUnits ≠ 0` ∨ eşya dolu);
 * iz türleri (`ETKINLIK_DISI_TURLERI`) adıyla dışarıda; `SK_*` satırları bugünkü gibi görünür
 * (eksiltme yok: `SK_PACK_OPEN` gold/H2O ile, `SK_LAUNCH_FEE`, `SK_GIFT_SEND`, `SK_TRIAL`,
 * likidasyon kapanışı defterde 0 taşır ve 361'den önce de listedeydi).
 *   H4 iz türü adıyla dışarıda — para taşısa bile (`TRIAL_GRANT` +1 gold) · gerçek iz (`TALLY_MARK` 0)
 *   H5 parasız öneksiz satır görünmez (`EVENT_REWARD` gold 0, items [])
 *   H6 parasız `SK_*` iz satırı görünür kalır (`SK_LAUNCH_FEE` deltaGold 0 — eksiltme yok)
 *   H7 yalnız eşya (`DAILY_RETURN_REWARD` H2O) ve yalnız KEYS (`ADMIN_ADJUSTMENT`) taşıyan satır görünür
 *   H8 yalnız gold taşıyan öneksiz satır görünür (`VIP_STIPEND`)
 * Enum bölümlemesi (DB'siz): `tests/sk/cuzdan-gecmisi-361.test.ts`.
 *
 * Mutasyon: `tools/nobet/cuzdan_hasat_mutasyon.py` (361: N1–N12 + C2; 359'un M1–M5'i bu kodla geçersiz, karne 361'inkiyle değişti).
 */
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { CUZDAN_MODUL_BAYRAGI, ETKINLIK_DISI_TURLERI } from '../../src/features/sk-cuzdan/cuzdan.service';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { SEFFAFLIK_ONEKI } from '../../src/features/sk-seffaflik/seffaflik.rules';
import { createMockAnonToken, createMockIdToken } from '../../src/test-support/firebase-auth.mock';
import { seedCategories, seedGames, seedItems, seedMasterItems } from '../../src/seed/start';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100, payload: null as never },
    create: { key, enabled, rolloutPercent: 100, description: 'test', payload: null as never },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* cache soft-dep */ }
}

const G = 'b359-hasat-misafir-000001';
const EPOSTA = 'b359.hasat@privaterelay.appleid.com';
const anon = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;
const apple = (uid: string) => `Bearer ${createMockIdToken(uid, EPOSTA, true, 'apple.com')}`;
const SAAT_MS = 3_600_000;

const cuzdan = () => request(app).get('/sk/wallet').set('Authorization', anon(G));
type Satir = { kind: string; usdCents: number; gold: number; items: unknown[]; createdAt: string };

let toplanan = 0;

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await resetDatabase();
  await seed();
  await seedGames();
  await seedCategories();
  await seedItems();
  await seedMasterItems();
  await bayrak('GUEST_ENABLED', true);
  await bayrak(SK_KAPI_BAYRAGI, true);
  await bayrak(CUZDAN_MODUL_BAYRAGI, true);

  const g = await request(app).post('/users/guest').set('Authorization', anon(G)).send({ platform: 'IOS', birthDate: '2000-01-01' });
  expect(g.status).toBe(201);
  // Apple bağlama: h.34 paketi + G4 kiti (SK_* satırları) ve KARAR 54 hasat kapısı açılır.
  const l = await request(app).post('/sk/wallet/link').set('Authorization', apple(G)).send({ provider: 'APPLE' });
  expect(l.status).toBe(201);
}, 180_000);

afterAll(async () => {
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('Blok 359 · Laser pasif hasadı /sk/wallet etkinliğinde', () => {
  it('H1 · hasat sonrası en üst satır LFA_HARVEST; tutar toplanan, SK_* satırları aynen', async () => {
    const once = await cuzdan();
    expect(once.status).toBe(200);
    const onceTurler = once.body.activity.map((x: Satir) => x.kind);
    expect(onceTurler).toEqual(['SK_STARTER_KIT', 'SK_STARTER_PACK']);

    // cüzdan 2 saat önce doğdu → gerçek uçtan gerçek toplama
    await prisma.memoryCore.update({ where: { userId: G }, data: { createdAt: new Date(Date.now() - 2 * SAAT_MS), lastTycoonClaimAt: null } });
    const t = await request(app).post('/v3/tycoon/overload').set('Authorization', anon(G)).send({});
    expect([t.status, t.body.data.claimed]).toEqual([200, true]);
    toplanan = Number(t.body.data.amount);
    expect(toplanan).toBeGreaterThan(0);

    const sonra = await cuzdan();
    expect(sonra.status).toBe(200);
    expect(sonra.body.activity.map((x: Satir) => x.kind)).toEqual(['LFA_HARVEST', ...onceTurler]);
    const h: Satir = sonra.body.activity[0];
    expect({ usdCents: h.usdCents, gold: h.gold, items: h.items }).toEqual({ usdCents: Math.round(toplanan), gold: 0, items: [] });
    // satır bakiyeyle tutarlı: bakiye tam bu kadar arttı
    expect(sonra.body.balances.usdCents - once.body.balances.usdCents).toBe(Math.round(toplanan));
    // SK_* satırları bayt bayt aynı (DTO add-only: alan kümesi değişmedi)
    expect(sonra.body.activity.slice(1)).toEqual(once.body.activity);
    expect(Object.keys(h).sort()).toEqual(Object.keys(once.body.activity[0]).sort());
  });

  it('H2 · para taşıyan öneksiz ödül görünür (359 kuralı bilerek ters döndü, KARAR 115)', async () => {
    const once = (await cuzdan()).body.activity.map((x: Satir) => x.kind);
    await applyMutation({
      userId: G,
      kind: 'DAILY_RETURN_REWARD',
      source: 'GAMEPLAY',
      deltaP1x: 1,
      idempotencyKey: `b359-test-daily-return:${G}`,
    });
    const r = await cuzdan();
    expect(r.body.activity.map((x: Satir) => x.kind)).toEqual(['DAILY_RETURN_REWARD', ...once]);
    expect(r.body.activity[0]).toMatchObject({ usdCents: 1, gold: 0, items: [] });
    expect(await prisma.economyMutation.count({ where: { userId: G, kind: 'DAILY_RETURN_REWARD' } })).toBe(1);
  });

  it('H3 · şeffaflık defteri kapsamı aynen: hasat anahtarı sk- öneki taşımaz', async () => {
    expect(SEFFAFLIK_ONEKI).toBe('sk-');
    const hasat = await prisma.economyMutation.findFirstOrThrow({ where: { userId: G, kind: 'LFA_HARVEST' } });
    expect(hasat.idempotencyKey.startsWith('tycoon:')).toBe(true);
    expect(hasat.idempotencyKey.startsWith(SEFFAFLIK_ONEKI)).toBe(false);
  });
});

describe('Blok 361 · KARAR 115 S1: para yüklemi + adıyla iz listesi', () => {
  const turler = async () => (await cuzdan()).body.activity.map((x: Satir) => x.kind);
  const yaz = (kind: Parameters<typeof applyMutation>[0]['kind'], ek: Partial<Parameters<typeof applyMutation>[0]>, anahtar: string) =>
    applyMutation({ userId: G, kind, source: 'GAMEPLAY', idempotencyKey: `b361-test-${anahtar}:${G}`, ...ek });

  it('H4 · iz türü adıyla dışarıda: TALLY_MARK (0) ve para taşıyan TRIAL_GRANT (+1 gold) görünmez', async () => {
    expect(ETKINLIK_DISI_TURLERI).toContain('TALLY_MARK');
    expect(ETKINLIK_DISI_TURLERI).toContain('TRIAL_GRANT');
    const once = await turler();
    await yaz('TALLY_MARK', { deltaGold: 0 }, 'tally');
    await yaz('TRIAL_GRANT', { deltaGold: 1 }, 'trial');
    expect(await turler()).toEqual(once);
    expect(await prisma.economyMutation.count({ where: { userId: G, kind: { in: ['TALLY_MARK', 'TRIAL_GRANT'] } } })).toBe(2);
  });

  it('H5 · parasız öneksiz satır görünmez (EVENT_REWARD gold 0, items [])', async () => {
    const once = await turler();
    await yaz('EVENT_REWARD', { deltaGold: 0, items: [] }, 'event-bos');
    expect(await turler()).toEqual(once);
  });

  it('H6 · parasız SK_* iz satırı görünür kalır (SK_LAUNCH_FEE deltaGold 0 — eksiltme yok)', async () => {
    const once = await turler();
    await yaz('SK_LAUNCH_FEE', { deltaGold: 0, pool: 'MAIN' }, 'launch');
    const r = await cuzdan();
    expect(r.body.activity.map((x: Satir) => x.kind)).toEqual(['SK_LAUNCH_FEE', ...once]);
    expect(r.body.activity[0]).toMatchObject({ usdCents: 0, gold: 0, items: [] });
  });

  it('H7 · yalnız eşya (H2O) ve yalnız KEYS taşıyan öneksiz satır görünür', async () => {
    const once = await turler();
    await yaz('DAILY_RETURN_REWARD', { deltaGold: 0, items: [{ itemCode: 'H2O', quantity: 100 }] }, 'daily-return-h2o');
    expect(await turler()).toEqual(['DAILY_RETURN_REWARD', ...once]);
    await yaz('ADMIN_ADJUSTMENT', { source: 'SYSTEM', deltaKeyUnits: 1n }, 'keys');
    expect(await turler()).toEqual(['ADMIN_ADJUSTMENT', 'DAILY_RETURN_REWARD', ...once]);
  });

  it('H8 · yalnız gold taşıyan öneksiz satır görünür (VIP_STIPEND +5 gold)', async () => {
    const once = await turler();
    await yaz('VIP_STIPEND', { source: 'SUBSCRIPTION', deltaGold: 5 }, 'vip');
    const r = await cuzdan();
    expect(r.body.activity.map((x: Satir) => x.kind)).toEqual(['VIP_STIPEND', ...once]);
    expect(r.body.activity[0]).toMatchObject({ usdCents: 0, gold: 5 });
  });
});
