/**
 * `sk_h2o_daily` ÖDÜLLÜ REKLAM → H2O (M2 · S2-e, `M2-MIMARI-NOTU.md` §3.5 · §4.6)
 * + E2/E3 (IOS `docs/reklam-adaptoru.md` §2, orkestra kararı)
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  R1 — KAPALI DOĞAR (E3): `ADS_ENABLED` açık ama `SK_ADS_ENABLED` kapalıyken
 *       durum ucu `sk_h2o_daily`yi LİSTELEMEZ (CH yerleşimleri durur) ve SSV
 *       callback ödül VERMEZ. VAKUM: şemsiye + bayrak (allowUserIds) açılınca
 *       satır gelir: rewardH2o 2 · rewardGold 0 · dailyCap 3 · available.
 *  R2 — SSV → H2O: callback `custom_data=<uid>:sk_h2o_daily` → UserItem(H2O)
 *       +200 centi (2 H2O × 100), köken EARNED, `EconomyMutation` AD_REWARD ·
 *       AD_SSV · refId sk_h2o_daily · itemsJson H2O; Gold DÜŞMEZ.
 *  R3 — IDEMPOTENT + CAP: aynı transaction ikinci kez → miktar aynı; günde 3'ten
 *       sonrası ödül vermez, durum `remainingToday 0 · available false`.
 *  R4 — E2 `ad_unit` izin listesi: liste doluyken yabancı ad_unit ödül almaz,
 *       listedeki alır; liste boş + production → ödül YOK (fail-closed);
 *       liste boş + test → bugünkü davranış (ödül var, uyarı logu).
 *  R5 — E3 kaynak çivisi: bastırma ve `available` Gold'a değil "currency"ye
 *       bakar (`currencyVeriyor`), iki yolda da; `rewardH2o` add-only (CH
 *       yerleşimleri yazmaz).
 */
import fs from 'fs';
import path from 'path';

import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import {
  AD_PLACEMENTS,
  adUnitIzinliMi,
  getAdPlacementStatuses,
  processAdReward,
} from '../../src/features/caravan/ad-reward/caravan.ad-reward.service';
import { SK_ADS_BAYRAGI, SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { seedCategories, seedGames, seedItems, seedMasterItems } from '../../src/seed/start';
import { resetDatabase } from '../utils/resetDatabase';

const KOK = path.resolve(__dirname, '..', '..');
const U = 'sk_h2o_ad_user_000000000001';
const NOW = new Date(Date.UTC(2026, 8, 28, 12, 0, 0));

async function bayrak(key: string, enabled: boolean, payload?: unknown) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100, payload: (payload ?? null) as never },
    create: { key, enabled, rolloutPercent: 100, description: 'test', payload: (payload ?? null) as never },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* cache soft-dep */ }
}

async function h2o(uid: string) {
  const r = await prisma.userItem.findMany({ where: { userId: uid, item: { itemCode: 'H2O' } } });
  return { toplam: r.reduce((n, x) => n + x.quantity, 0), satirlar: r };
}
async function gold(uid: string) {
  const r = await prisma.userItem.aggregate({ where: { userId: uid, item: { itemCode: 'GOLD' } }, _sum: { quantity: true } });
  return r._sum.quantity ?? 0;
}
const ssv = (tx: string, extra: Record<string, string> = {}) =>
  processAdReward({ transaction_id: tx, custom_data: `${U}:sk_h2o_daily`, ...extra } as never, NOW);

const ORTAM = { ...process.env };
afterEach(() => {
  process.env.ADMOB_REWARDED_AD_UNITS = ORTAM.ADMOB_REWARDED_AD_UNITS;
  process.env.NODE_ENV = ORTAM.NODE_ENV;
  if (ORTAM.ADMOB_REWARDED_AD_UNITS === undefined) delete process.env.ADMOB_REWARDED_AD_UNITS;
});

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await resetDatabase();
  await prisma.user.create({
    data: { id: U, username: 'skh2oad', email: `${U}@cryptohighway.test`, provider: 'password', platform: 'IOS', identities: {}, status: 'ACTIVE' },
  });
  await seedGames();
  await seedCategories();
  await seedItems(); // GOLD (CH yerleşimleri Gold verir)
  await seedMasterItems(); // SK eşyaları (H2O)
  await bayrak('ADS_ENABLED', true);
  delete process.env.ADMOB_REWARDED_AD_UNITS;
}, 120_000);

afterAll(async () => {
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('sk_h2o_daily — H2O ödüllü reklam', () => {
  it('R1 · kapalı doğar: SK_ADS_ENABLED kapalıyken listede yok, callback ödül vermez; açınca satır gelir', async () => {
    await bayrak(SK_KAPI_BAYRAGI, false);
    await bayrak(SK_ADS_BAYRAGI, false);
    const kapali = await getAdPlacementStatuses(U, NOW);
    expect(kapali.length).toBeGreaterThan(0); // CH yerleşimleri durur
    expect(kapali.find((p) => p.code === 'sk_h2o_daily')).toBeUndefined();
    expect(kapali.every((p) => p.rewardH2o === 0)).toBe(true);
    await expect(ssv('tx-sk-kapali')).resolves.toBeUndefined();
    expect((await h2o(U)).toplam).toBe(0);

    await bayrak(SK_KAPI_BAYRAGI, true);
    expect((await getAdPlacementStatuses(U, NOW)).find((p) => p.code === 'sk_h2o_daily')).toBeUndefined();

    await bayrak(SK_ADS_BAYRAGI, false, { allowUserIds: [U] });
    const acik = await getAdPlacementStatuses(U, NOW);
    const s = acik.find((p) => p.code === 'sk_h2o_daily');
    expect(s).toMatchObject({ rewardH2o: 2, rewardGold: 0, dailyCap: 3, usedToday: 0, remainingToday: 3, suppressed: false, available: true });
  }, 60_000);

  it('R2 · SSV → H2O: +200 centi EARNED, AD_REWARD · AD_SSV kaydı, Gold düşmez', async () => {
    const goldOnce = await gold(U);
    await ssv('tx-sk-1');
    const sonra = await h2o(U);
    expect(sonra.toplam).toBe(200);
    expect(sonra.satirlar.every((x) => x.origin === 'EARNED')).toBe(true);
    expect(await gold(U)).toBe(goldOnce);
    const m = await prisma.economyMutation.findUnique({ where: { idempotencyKey: 'ad:tx-sk-1' } });
    expect(m).toMatchObject({ kind: 'AD_REWARD', source: 'AD_SSV', refId: 'sk_h2o_daily', deltaGold: 0 });
    expect(m!.itemsJson).toEqual([{ itemCode: 'H2O', quantity: 200 }]);
  }, 60_000);

  it('R3 · idempotent + günlük 3: tekrar aynı tx → aynı; 4. izleme ödül vermez', async () => {
    await ssv('tx-sk-1');
    expect((await h2o(U)).toplam).toBe(200);
    await ssv('tx-sk-2');
    await ssv('tx-sk-3');
    expect((await h2o(U)).toplam).toBe(600);
    const dolu = (await getAdPlacementStatuses(U, NOW)).find((p) => p.code === 'sk_h2o_daily')!;
    expect(dolu).toMatchObject({ usedToday: 3, remainingToday: 0, available: false });
    await ssv('tx-sk-4');
    expect((await h2o(U)).toplam).toBe(600);
  }, 60_000);
});

describe('E2 · SSV ad_unit izin listesi', () => {
  const YENI = 'sk_h2o_ad_user_000000000002';
  beforeAll(async () => {
    await prisma.user.create({
      data: { id: YENI, username: 'skh2oad2', email: `${YENI}@cryptohighway.test`, provider: 'password', platform: 'IOS', identities: {}, status: 'ACTIVE' },
    });
    await bayrak(SK_ADS_BAYRAGI, false, { allowUserIds: [U, YENI] });
  });
  const ssv2 = (tx: string, extra: Record<string, string> = {}) =>
    processAdReward({ transaction_id: tx, custom_data: `${YENI}:daily_wheel`, ...extra } as never, NOW);

  it('liste doluyken yabancı ad_unit ödül almaz (kırmızı→yeşil), listedeki alır', async () => {
    process.env.ADMOB_REWARDED_AD_UNITS = 'unit-a, unit-b';
    expect(adUnitIzinliMi('unit-x')).toEqual({ izinli: false, sebep: 'ad_unit.rejected' });
    expect(adUnitIzinliMi(undefined)).toEqual({ izinli: false, sebep: 'ad_unit.rejected' });
    expect(adUnitIzinliMi('unit-b')).toEqual({ izinli: true });

    const goldOnce = await gold(YENI);
    await ssv2('tx-au-yabanci', { ad_unit: 'unit-x' });
    expect(await gold(YENI)).toBe(goldOnce);
    expect(await prisma.economyMutation.count({ where: { userId: YENI, source: 'AD_SSV' } })).toBe(0);

    await ssv2('tx-au-izinli', { ad_unit: 'unit-a' });
    expect(await gold(YENI)).toBe(goldOnce + 200);
  }, 60_000);

  it('liste BOŞ + production → fail-closed; liste boş + test → bugünkü davranış', async () => {
    delete process.env.ADMOB_REWARDED_AD_UNITS;
    process.env.NODE_ENV = 'production';
    expect(adUnitIzinliMi('unit-a')).toEqual({ izinli: false, sebep: 'allowlist.missing' });
    process.env.NODE_ENV = 'test';
    expect(adUnitIzinliMi('unit-a')).toEqual({ izinli: true, sebep: 'allowlist.unchecked' });
    expect(adUnitIzinliMi(undefined)).toEqual({ izinli: true, sebep: 'allowlist.unchecked' });
  });

  it('kaynak çivisi: izin kapısı imzadan SONRA, ödülden ÖNCE; env adı sabit', () => {
    const src = fs.readFileSync(path.join(KOK, 'src/features/caravan/ad-reward/caravan.ad-reward.service.ts'), 'utf8');
    const govde = src.slice(src.indexOf('export async function processAdReward'));
    const izin = govde.indexOf('adUnitIzinliMi(ad_unit)');
    const odul = govde.indexOf('processPlacementAdReward(userId, placement');
    expect(izin).toBeGreaterThan(0);
    expect(izin).toBeLessThan(odul);
    expect(src).toContain("process.env.ADMOB_REWARDED_AD_UNITS");
    expect(fs.readFileSync(path.join(KOK, '.env.example'), 'utf8')).toContain('ADMOB_REWARDED_AD_UNITS=');
  });
});

describe('E3 · kaynak çivisi — bastırma/available currency\'ye bakar, rewardH2o add-only', () => {
  it('iki yol da `currencyVeriyor` sorar; CH yerleşimleri rewardH2o yazmaz', () => {
    const src = fs.readFileSync(path.join(KOK, 'src/features/caravan/ad-reward/caravan.ad-reward.service.ts'), 'utf8');
    expect((src.match(/currencyVeriyor\(p(lacement)?\)/g) ?? []).length).toBe(2); // durum ucu + grant yolu
    expect(src).not.toMatch(/subscriberSuppressed && p\.rewardGold > 0/);
    for (const [code, p] of Object.entries(AD_PLACEMENTS)) {
      if (!code.startsWith('sk_')) expect(p.rewardH2o).toBeUndefined();
    }
    expect(AD_PLACEMENTS.sk_h2o_daily).toMatchObject({ rewardH2o: 2, rewardGold: 0, dailyCap: 3 });
  });
});
