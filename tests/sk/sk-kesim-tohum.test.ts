/**
 * Kesim tohum nöbeti — `Item 'H2O'` yokken pencere ADIYLA düşer, sessizleşir,
 * tohum gelince öder (2026-10-02, `src/features/sk-kesim/kesim.tohum.ts`).
 *
 * Olay: dev DB M2 tohumunu almamıştı; 2026-09-29 penceresi `Item H2O not
 * found` ile her dakika düştü (iki günde 5.044 `error` satırı, defter
 * `meta.code` null). Tasarım — atlama yok, kısmi ödeme yok — DOĞRU kaldı.
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  T1  H2O yokken pencere ödemeden ÖNCE `SK_ITEM_NOT_SEEDED` ile düşer:
 *      defter FAILED + `meta.code`; `SkCutoff` 0; mutasyon 0; GOLD da ödenmez;
 *      `error` TEK kez; hata "loglandı" işaretli; durum `seed_missing`.
 *  T2  İkinci tick (1 dk sonra) yine düşer ama `error` YOK; yeniden alma
 *      `warn`u bir kez; üçüncü tick tamamen sessiz (warn da yok).
 *  T3  Bir saat sonra aynı düşüş yeniden `error` (saatte bir).
 *  T4  Açılış denetimi: eksik → TEK `sk.cutoff.seed_missing` (eksik + çözüm),
 *      hiçbir şey yazmaz; tam → `ok`.
 *  T5  Tohum gelince (H2O satırı) sıradaki tick pencereyi ÖDER: atlama yok,
 *      tek kayıt, H2O + gold, defter COMPLETED; ses belleği temizlenir.
 *  T6  Zamanlayıcı (`kesimTikHatasiniLogla`): servisin loglamadığı hata yazılır;
 *      servisin loglayıp fırlattığı düşüş ikinci kez `error` olmaz.
 */
import prisma from '../../src/core/config/db';
import logger from '../../src/core/config/logger';
import redisClient from '../../src/core/config/redis';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { DAY_MS, utcMidnight } from '../../src/features/sk-kesim/kesim.rules';
import { laneReward } from '../../src/features/sk-ilerleme/rewards.rules';
import { SAAT_OFSET_DEGISKENI } from '../../src/features/sk-kesim/kesim.saat';
import {
  KESIM_DEFTERI,
  KESIM_SESLI_ARALIK_MS,
  __kesimSesiniSifirla,
  bagimliliklariKur,
  bagimliliklariSifirla,
  kesimHatasiLoglandiMi,
  kesimTik,
  kesimTikHatasiniLogla,
} from '../../src/features/sk-kesim/kesim.service';
import {
  TOHUM_KOMUTU,
  __kesimTohumDurumunuSifirla,
  acilistaKesimTohumunuDenetle,
  kesimTohumDurumu,
} from '../../src/features/sk-kesim/kesim.tohum';
import { resetDatabase } from '../utils/resetDatabase';

const A = 'sk_kesim_tohum_player_a_0001';

const D0 = utcMidnight(Date.now());
/**
 * Kesim "şimdi"si = D0 + 1 gün + 1 dk + `ms` — MUTLAK an (Blok 136). Eskiden ofset gerçek
 * ana eklenirdi ("gerçek an + 1 gün + 1 dk + ms"): UTC 22:57'den sonra T5'in "şimdi"si
 * D0 + 2 güne taştı, ikinci pencere de kapandı (T5/T6 gece kırmızısı, Blok 125/128).
 */
const simdiyiKur = (ms: number) => { process.env[SAAT_OFSET_DEGISKENI] = String(D0 + DAY_MS + 60_000 + ms - Date.now()); };

async function defter() {
  return prisma.leaderboardRewardDistribution.findMany({ where: { leaderboardId: KESIM_DEFTERI }, orderBy: { periodStart: 'asc' } });
}
async function esya(uid: string, kod: 'GOLD' | 'H2O'): Promise<number> {
  const s = await prisma.userItem.findMany({ where: { userId: uid, item: { itemCode: kod } } });
  return s.reduce((n, r) => n + r.quantity, 0);
}
const mesajlar = (spy: jest.SpyInstance) => spy.mock.calls.map((c) => c[0]);

let gameId = '';

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await resetDatabase();
  await prisma.user.create({
    data: { id: A, username: A.slice(0, 20), email: null, isGuest: true, identities: { anonymous: [A] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
  });
  await createMemoryCore(A);
  const game = await prisma.game.create({ data: { name: 'gskt', slug: 'gskt', description: 'kesim tohum test', status: 'ACTIVE', icon: '', gameCode: 'GSKT' } });
  gameId = game.id;
  // YALNIZ GOLD: H2O satırı bilerek yok (olayın dev DB'si).
  await prisma.item.create({ data: { name: 'Gold', itemCode: 'GOLD', gameId, description: 'kesim tohum test', imageUrl: '', status: 'ACTIVE' } });
  // A, D0'da play kulvarının tek oyuncusu → 1. sıra, H2O + gold ödülü.
  const closedAt = new Date(D0 + 3_600_000);
  await prisma.activeMission.create({
    data: {
      userId: A, symbol: 'BTC', side: 'REINFORCE', powerMultiplier: 1,
      deploymentIndex: '100000', energyP1x: '10000', baseEnergy: '10000',
      status: 'CLOSED', closedAt, openedAt: new Date(closedAt.getTime() - 60_000),
      rulesVersion: 'SK_1', skMode: 'FUN', payoutP1x: '12000',
    },
  });
  bagimliliklariKur({ solFiyat: { olc: async (t) => ({ price: 150, at: t }) } });
  __kesimSesiniSifirla();
  __kesimTohumDurumunuSifirla();
}, 60_000);

afterAll(async () => {
  delete process.env[SAAT_OFSET_DEGISKENI];
  bagimliliklariSifirla();
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

afterEach(() => jest.restoreAllMocks());

describe('kesim tohumu: eşya yokken adıyla düş, sessizleş, tohumla öde', () => {
  it('T1 · H2O yok → SK_ITEM_NOT_SEEDED, ödeme yok, defter kodlu, error tek kez', async () => {
    const error = jest.spyOn(logger, 'error');
    const goldOnce = await esya(A, 'GOLD');
    simdiyiKur(0);
    let yakalanan: unknown = null;
    await kesimTik().catch((e) => { yakalanan = e; });
    expect(yakalanan).toMatchObject({ code: 'SK_ITEM_NOT_SEEDED', statusCode: 500, details: { eksik: ['H2O'], cozum: TOHUM_KOMUTU } });
    expect(kesimHatasiLoglandiMi(yakalanan)).toBe(true);

    const d = await defter();
    expect(d.map((x) => [x.periodStart.getTime(), x.status])).toEqual([[D0, 'FAILED']]);
    expect(d[0]!.meta).toMatchObject({ code: 'SK_ITEM_NOT_SEEDED' });
    expect(await prisma.skCutoff.count()).toBe(0);
    expect(await prisma.economyMutation.count({ where: { kind: 'SK_CUTOFF_REWARD' } })).toBe(0);
    expect(await esya(A, 'GOLD')).toBe(goldOnce); // GOLD satırı var ama o da ödenmedi: kısmi ödeme yok

    expect(mesajlar(error).filter((m) => m === 'sk.cutoff.window_failed')).toHaveLength(1);
    expect(kesimTohumDurumu()).toMatchObject({ status: 'seed_missing', eksik: ['H2O'], cozum: TOHUM_KOMUTU });
  });

  it('T2 · ikinci tick yine düşer ama error yok; yeniden alma warn bir kez; üçüncü tick tamamen sessiz', async () => {
    const error = jest.spyOn(logger, 'error');
    const warn = jest.spyOn(logger, 'warn');
    simdiyiKur(60_000);
    await expect(kesimTik()).rejects.toMatchObject({ code: 'SK_ITEM_NOT_SEEDED' });
    expect(mesajlar(error)).not.toContain('sk.cutoff.window_failed');
    expect(mesajlar(warn).filter((m) => m === 'sk.cutoff.window_reclaimed')).toHaveLength(1);

    error.mockClear();
    warn.mockClear();
    simdiyiKur(120_000);
    await expect(kesimTik()).rejects.toMatchObject({ code: 'SK_ITEM_NOT_SEEDED' });
    expect(mesajlar(error)).not.toContain('sk.cutoff.window_failed');
    expect(mesajlar(warn)).not.toContain('sk.cutoff.window_reclaimed');
    expect((await defter())[0]!.status).toBe('FAILED');
  });

  it('T3 · bir saat sonra aynı düşüş yeniden error', async () => {
    const error = jest.spyOn(logger, 'error');
    simdiyiKur(KESIM_SESLI_ARALIK_MS + 60_000);
    await expect(kesimTik()).rejects.toMatchObject({ code: 'SK_ITEM_NOT_SEEDED' });
    expect(mesajlar(error).filter((m) => m === 'sk.cutoff.window_failed')).toHaveLength(1);
  });

  it('T4 · açılış denetimi: eksik → tek seed_missing satırı, hiçbir şey yazmaz', async () => {
    const error = jest.spyOn(logger, 'error');
    const itemOnce = await prisma.item.count();
    __kesimTohumDurumunuSifirla();
    expect(kesimTohumDurumu()).toEqual({ status: 'unknown' });
    const d = await acilistaKesimTohumunuDenetle(new Date('2026-10-02T20:00:00Z'));
    expect(d).toEqual({ status: 'seed_missing', eksik: ['H2O'], cozum: TOHUM_KOMUTU, ranAt: '2026-10-02T20:00:00.000Z' });
    expect(error.mock.calls.filter((c) => (c[0] as unknown) === 'sk.cutoff.seed_missing')).toEqual([['sk.cutoff.seed_missing', { eksik: ['H2O'], cozum: TOHUM_KOMUTU }]]);
    expect(await prisma.item.count()).toBe(itemOnce);
  });

  it('T5 · tohum gelince sıradaki tick pencereyi öder: atlama yok, tek kayıt, defter COMPLETED', async () => {
    await prisma.item.create({ data: { name: 'H2O', itemCode: 'H2O', gameId, description: 'kesim tohum test', imageUrl: '', status: 'ACTIVE' } });
    const error = jest.spyOn(logger, 'error');
    simdiyiKur(KESIM_SESLI_ARALIK_MS + 120_000);
    const r = await kesimTik();
    expect(r.islenen.map((p) => p.windowStart)).toEqual([D0]);
    expect((await defter()).map((x) => [x.periodStart.getTime(), x.status])).toEqual([[D0, 'COMPLETED']]);
    const k = await prisma.skCutoff.findMany({ where: { userId: A } });
    expect(k).toHaveLength(1);
    expect(k[0]!.h2oCenti).toBe(Math.round(Math.round(laneReward(1, 1_000) * 100) / 100 * 100));
    expect(await esya(A, 'H2O')).toBe(k[0]!.h2oCenti);
    expect(k[0]!.goldPaid).toBeGreaterThan(0);
    expect(mesajlar(error)).not.toContain('sk.cutoff.window_failed');
    expect(kesimTohumDurumu()).toMatchObject({ status: 'ok' });

    const ok = await acilistaKesimTohumunuDenetle(new Date('2026-10-02T21:00:00Z'));
    expect(ok).toEqual({ status: 'ok', ranAt: '2026-10-02T21:00:00.000Z' });
  });

  it('T6 · zamanlayıcı: servisin loglamadığı hata yazılır, logladığı ikinci kez yazılmaz', async () => {
    expect(kesimHatasiLoglandiMi(new Error('pencere sorgusu düştü'))).toBe(false);
    expect(kesimHatasiLoglandiMi('dize')).toBe(false);
    expect(kesimHatasiLoglandiMi(null)).toBe(false);

    const error = jest.spyOn(logger, 'error');
    kesimTikHatasiniLogla(new Error('pencere sorgusu düştü'));
    expect(error.mock.calls).toEqual([['cron:sk.cutoff.tick.failed', { error: 'pencere sorgusu düştü' }]]);

    // Servisin loglayıp fırlattığı düşüş: H2O satırını geçici sök, tick'i düşür.
    error.mockClear();
    await prisma.item.update({ where: { itemCode: 'H2O' }, data: { itemCode: 'H2O_GECICI' } });
    await prisma.activeMission.create({
      data: {
        userId: A, symbol: 'BTC', side: 'REINFORCE', powerMultiplier: 1,
        deploymentIndex: '100000', energyP1x: '10000', baseEnergy: '10000',
        status: 'CLOSED', closedAt: new Date(D0 + DAY_MS + 3_600_000), openedAt: new Date(D0 + DAY_MS + 3_540_000),
        rulesVersion: 'SK_1', skMode: 'FUN', payoutP1x: '11000',
      },
    });
    simdiyiKur(DAY_MS);
    let dusus: unknown = null;
    await kesimTik().catch((e) => { dusus = e; });
    expect(dusus).toMatchObject({ code: 'SK_ITEM_NOT_SEEDED' });
    expect(mesajlar(error).filter((m) => m === 'sk.cutoff.window_failed')).toHaveLength(1);
    error.mockClear();
    kesimTikHatasiniLogla(dusus);
    expect(mesajlar(error)).toEqual([]);
    await prisma.item.update({ where: { itemCode: 'H2O_GECICI' }, data: { itemCode: 'H2O' } });
  });
});
