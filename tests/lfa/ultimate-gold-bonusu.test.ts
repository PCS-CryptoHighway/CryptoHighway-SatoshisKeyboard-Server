/**
 * ULTIMATE BONUSU GOLD'DUR, SANAL $ DEĞİL — KARAR 66 nöbeti (2026-10-08)
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * ULTIMATE_MASTER (Ultimate aboneliğinin ilk ödemede verdiği eşya, lvl 10)
 * `lfa.service.ts`te sanal $ ödemesini %70 çarpıyordu. Oyuncuya yedi yüzeyde
 * "sanal $ satılmaz, aboneliğe dahil değil" sözü verilmişti: söz harfiyen
 * tutuluyor, anlamca tutulmuyordu — para verince sanal $ %70 hızlı birikiyordu.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME (KARAR 66, `DERSLER.md`) ═══════════════════════════
 * 1. 🔴 Sanal $ ödemesi HAM: tüketilen combo kadar P1X, hiçbir çarpan yok.
 * 2. 🔴 ULTIMATE_MASTER bonusu aynı yüzdeyle GOLD: `floor(ham × p / 100)`,
 *    `ULTIMATE_GOLD_ORAN` sabitiyle (ölçek kararı gelirse tek satır).
 * 3. 🔴 P1X ve Gold AYNI transaction'da: biri düşerse ikisi de düşer.
 * 4. 🔴 Hiçbir yol sanal $ ödemesini yüzdeyle çarpmaz (kaynak taraması).
 * 5. Eşya kalır, statı işlenir ve görünür (eksiltme yok; `usdMultiplier` adı
 *    kalır — göç yok).
 */
jest.mock('bullmq', () => ({
  Queue: class {
    add = jest.fn().mockResolvedValue(undefined);
    addBulk = jest.fn().mockResolvedValue(undefined);
    close = jest.fn().mockResolvedValue(undefined);
  },
  Worker: class {
    on() {
      return this;
    }
    close = jest.fn().mockResolvedValue(undefined);
  },
}));

jest.mock('../../src/core/config/redis', () => ({
  __esModule: true,
  default: { get: jest.fn(), set: jest.fn(), del: jest.fn(), isOpen: false },
  redisOptions: { url: 'redis://localhost:6379' },
  publisher: { publish: jest.fn().mockResolvedValue(1), setEx: jest.fn().mockResolvedValue('OK') },
  subscriber: { subscribe: jest.fn(), unsubscribe: jest.fn(), isOpen: false },
}));

jest.mock('../../src/features/lfa/lfa.redis', () => ({
  getLFAState: jest.fn(),
  processBiologicalInput: jest.fn(),
}));

jest.mock('../../src/features/lfa/lfa.leaderboard', () => ({
  LFALeaderboardService: { updateScore: jest.fn().mockResolvedValue(undefined) },
}));

import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import {
  LFAService,
  ULTIMATE_GOLD_ORAN,
  ULTIMATE_GOLD_GUNLUK_TAVAN,
  utcGunBaslangici,
  invalidateEquippedEffectsCache,
} from '../../src/features/lfa/lfa.service';
import { DAL_KAYDI } from '../../src/features/items/kunye/kunye.katalog';
import * as ekonomi from '../../src/features/memoryCore/economy.service';
import { calculateItemStats } from '../../src/features/items/item.blueprint';
import { getLFAState, processBiologicalInput } from '../../src/features/lfa/lfa.redis';
import { gercekSaatte } from '../utils/gercek-saat';

const mockedState = getLFAState as jest.Mock;
const mockedInput = processBiologicalInput as jest.Mock;
const KAYNAK = path.join(process.cwd(), 'src/features/lfa/lfa.service.ts');

let seq = 0;
const uid = () => `ugb${String(++seq).padStart(3, '0')}${Date.now() % 100000}`.slice(0, 30);

async function kur(bakiye = 0) {
  const id = uid();
  await prisma.user.create({
    data: {
      id,
      username: id.toLowerCase(),
      email: `${id.toLowerCase()}@cryptohighway.com`,
      name: id,
      identities: { email: [`${id.toLowerCase()}@cryptohighway.com`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
    },
  });
  const core = await prisma.memoryCore.create({ data: { userId: id, p1xBalance: bakiye } });
  await prisma.memoryCorePoolBalance.create({
    data: { memoryCoreId: core.id, pool: 'MAIN', p1xBalance: bakiye, p1xReserved: 0 },
  });
  return id;
}

async function esyaVarEt(itemCode: string) {
  let item = await prisma.item.findFirst({ where: { itemCode } });
  if (!item) {
    item = await prisma.item.create({
      data: {
        name: itemCode,
        imageUrl: 'https://example.com/i.png',
        itemCode,
        consumable: false,
        description: `lfa fixture ${itemCode}`,
        status: 'ACTIVE',
      },
    });
  }
  return item;
}

/** Eşyayı LFA slotunda kuşandırır; önbelleği tazeler. */
async function kusan(userId: string, itemCode: string, level: number, slot = 0) {
  const item = await esyaVarEt(itemCode);
  const ui = await prisma.userItem.create({ data: { userId, itemId: item.id, level, quantity: 1 } });
  await prisma.userItemEquipment.create({ data: { userId, userItemId: ui.id, gameSlug: 'lfa', slot } });
  invalidateEquippedEffectsCache(userId);
  return ui;
}

async function p1x(userId: string) {
  const core = await prisma.memoryCore.findUniqueOrThrow({ where: { userId }, include: { poolBalances: true } });
  return Number(core.poolBalances.find(p => p.pool === 'MAIN')!.p1xBalance);
}

async function gold(userId: string) {
  const gold = await prisma.item.findUnique({ where: { itemCode: 'GOLD' } });
  if (!gold) return 0;
  const agg = await prisma.userItem.aggregate({ where: { userId, itemId: gold.id }, _sum: { quantity: true } });
  return agg._sum.quantity ?? 0;
}

const durum = { combo: '1000', score: '1000', fire_stacks: '0', omegatsu_end_ts: '0' };

/** Ultimate: combo tüketilir (`consumed_combo`), ödeme bu sayıdan türer. */
function ultimateTuketir(consumed: string) {
  mockedInput.mockResolvedValue({ ...durum, combo: '0', consumed_combo: consumed });
}

beforeAll(async () => {
  await esyaVarEt('GOLD');
});

beforeEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
  mockedState.mockResolvedValue(durum);
  ultimateTuketir('1000');
});

afterAll(async () => {
  await prisma.$disconnect();
});

const YUZDE_LVL10 = calculateItemStats('ULTIMATE_MASTER', 10)!.usdMultiplier; // 70
const beklenenGold = (ham: number, yuzde: number) => Math.floor((ham * yuzde) / 100 * ULTIMATE_GOLD_ORAN);

describe('KARAR 66 — Ultimate bonusu Gold, sanal $ ham', () => {
  it('🔴 VAKUM: yüzde gerçekten 70 ve Gold eşyası zeminde var', async () => {
    expect(YUZDE_LVL10).toBe(70);
    expect(await prisma.item.findUnique({ where: { itemCode: 'GOLD' } })).not.toBeNull();
  });

  it('🔴 G1 ULTIMATE_MASTER YOKKEN: 1000 combo → +1000 P1X, Gold 0, goldEarned "0"', async () => {
    const u = await kur();
    const r = await LFAService.handleAction(u, { action: 'Ultimate' } as never);
    expect(r?.p1xEarned).toBe('1000');
    expect(r?.goldEarned).toBe('0');
    expect(await p1x(u)).toBe(1000);
    expect(await gold(u)).toBe(0);
  }, 30000);

  it('🔴 G2 ULTIMATE_MASTER lvl 10 KUŞANILI: P1X HAM (+1000), Gold +700, tek mutasyon kaydı', async () => {
    const u = await kur();
    await kusan(u, 'ULTIMATE_MASTER', 10);
    const r = await LFAService.handleAction(u, { action: 'Ultimate' } as never);
    // Kusurlu hâlde P1X 1700 olurdu — sanal $ çarpılıyordu.
    expect(r?.p1xEarned).toBe('1000');
    expect(await p1x(u)).toBe(1000);
    expect(r?.goldEarned).toBe(String(beklenenGold(1000, YUZDE_LVL10)));
    expect(await gold(u)).toBe(700);
    const kayit = await prisma.economyMutation.findMany({ where: { userId: u, kind: 'LFA_ULTIMATE_GOLD' } });
    expect(kayit).toHaveLength(1);
    expect(kayit[0].source).toBe('GAMEPLAY');
    expect(kayit[0].deltaGold).toBe(700);
    expect(Number(kayit[0].deltaP1x)).toBe(0);
  }, 30000);

  it('🔴 G3 AŞAĞI YUVARLAMA: 15 combo × %70 = 10,5 → 10 Gold; P1X 15', async () => {
    const u = await kur();
    await kusan(u, 'ULTIMATE_MASTER', 10);
    ultimateTuketir('15');
    const r = await LFAService.handleAction(u, { action: 'Ultimate' } as never);
    expect(r?.p1xEarned).toBe('15');
    expect(r?.goldEarned).toBe('10');
    expect(await gold(u)).toBe(10);
  }, 30000);

  it('🔴 G4 ROZET PASİFİ olarak ULTIMATE (sahip lvl 10, kuşanılı değil): yine Gold, yine ham P1X', async () => {
    const u = await kur();
    // Set: üç başka eşya kuşanılı; ULTIMATE sahip olunan ama kuşanılmamış kopya.
    await kusan(u, 'APS_MASTER', 1, 0);
    await kusan(u, 'FIRE_MASTER', 1, 1);
    await kusan(u, 'OMEGATSU_MASTER', 1, 2);
    const ult = await esyaVarEt('ULTIMATE_MASTER');
    await prisma.userItem.create({ data: { userId: u, itemId: ult.id, level: 10, quantity: 1 } });
    await prisma.userBadge.create({ data: { userId: u, slot: 1, paragon: 1003, selectedPassive: 'ULTIMATE_MASTER' } });
    invalidateEquippedEffectsCache(u);

    const r = await LFAService.handleAction(u, { action: 'Ultimate' } as never);
    expect(r?.p1xEarned).toBe('1000');
    expect(await p1x(u)).toBe(1000);
    // KARAR 67 ile pasif, paragon (1003 → %1063) değil sahip olunan seviye
    // (10 → %70) ile çalışır; C2'de nöbeti ayrıca kurulur. Burada yalnız
    // "Gold öder, sanal $ çarpmaz" sözü ölçülür.
    expect(Number(r?.goldEarned)).toBeGreaterThan(0);
    expect(await gold(u)).toBe(Number(r?.goldEarned));
  }, 30000);

  it('🔴 G5 ATOMİKLİK: Gold adımı iki kez düşerse P1X de ÖDENMEZ (yarım ödeme yok)', async () => {
    const u = await kur();
    await kusan(u, 'ULTIMATE_MASTER', 10);
    jest.spyOn(ekonomi, 'applyMutationTx').mockRejectedValue(new Error('gold down'));
    const r = await LFAService.handleAction(u, { action: 'Ultimate' } as never);
    expect(r?.p1xEarned).toBe('0');
    expect(r?.goldEarned).toBe('0');
    expect(await p1x(u)).toBe(0);
    expect(await gold(u)).toBe(0);
  }, 30000);

  it('🔴 G5b DAYANIKLILIK: ilk deneme düşer, ikincisi P1X + Gold\'u BİRLİKTE öder', async () => {
    const u = await kur();
    await kusan(u, 'ULTIMATE_MASTER', 10);
    const gercek = ekonomi.applyMutationTx;
    jest
      .spyOn(ekonomi, 'applyMutationTx')
      .mockRejectedValueOnce(new Error('gold hiccup'))
      .mockImplementation(gercek);
    const r = await LFAService.handleAction(u, { action: 'Ultimate' } as never);
    expect(r?.p1xEarned).toBe('1000');
    expect(r?.goldEarned).toBe('700');
    expect(await p1x(u)).toBe(1000);
    expect(await gold(u)).toBe(700);
  }, 30000);

  // ─── KARAR 68 · GÜNLÜK TAVAN ────────────────────────────────────────────
  it('🔴 T1 TAVAN: 2000 combo lvl 10 → bonus 1400, ödenen 1000, goldBonusTavan; aynı gün ikinci → 0, yine tavan', async () => {
    const u = await kur();
    await kusan(u, 'ULTIMATE_MASTER', 10);
    ultimateTuketir('2000');
    const r1 = await LFAService.handleAction(u, { action: 'Ultimate' } as never);
    expect(r1?.p1xEarned).toBe('2000'); // sanal $ ham, tavandan etkilenmez
    expect(r1?.goldEarned).toBe(String(ULTIMATE_GOLD_GUNLUK_TAVAN));
    expect(r1?.goldBonusTavan).toBe(true);
    expect(await gold(u)).toBe(1000);
    const r2 = await LFAService.handleAction(u, { action: 'Ultimate' } as never);
    expect(r2?.p1xEarned).toBe('2000');
    await gercekSaatte(async () => { // Postgres now() ↔ süreç saati: kaydırmada ölçülmez (Blok 136)
      expect(r2?.goldEarned).toBe('0');
      expect(r2?.goldBonusTavan).toBe(true);
      expect(await gold(u)).toBe(1000);
    });
    // Tavan altı ödemede bayrak false.
    const v = await kur();
    await kusan(v, 'ULTIMATE_MASTER', 10);
    ultimateTuketir('100');
    const r3 = await LFAService.handleAction(v, { action: 'Ultimate' } as never);
    expect(r3?.goldEarned).toBe('70');
    expect(r3?.goldBonusTavan).toBe(false);
  }, 30000);

  it('🔴 T2 ORTAK TAVAN: kuşanılı 700 öder, sonra rozet pasifi aynı gün yalnız kalan 300\'ü alır', async () => {
    const u = await kur();
    const ui = await kusan(u, 'ULTIMATE_MASTER', 10);
    expect((await LFAService.handleAction(u, { action: 'Ultimate' } as never))?.goldEarned).toBe('700');
    // Kuşanımı kaldır, üçlü set + ULTIMATE rozet pasifi (sahip olunan lvl 10 kopya).
    await prisma.userItemEquipment.deleteMany({ where: { userId: u } });
    await kusan(u, 'APS_MASTER', 1, 0);
    await kusan(u, 'FIRE_MASTER', 1, 1);
    await kusan(u, 'OMEGATSU_MASTER', 1, 2);
    await prisma.userBadge.create({ data: { userId: u, slot: 1, paragon: 1003, selectedPassive: 'ULTIMATE_MASTER' } });
    invalidateEquippedEffectsCache(u);
    void ui;
    const r = await LFAService.handleAction(u, { action: 'Ultimate' } as never);
    await gercekSaatte(async () => { // Postgres now() ↔ süreç saati: kaydırmada ölçülmez (Blok 136)
      expect(r?.goldEarned).toBe('300');
      expect(r?.goldBonusTavan).toBe(true);
      expect(await gold(u)).toBe(1000);
    });
  }, 30000);

  it('🔴 T3 GÜN DÖNÜMÜ: dünkü ödemeler bugünün tavanını doldurmaz (UTC)', async () => {
    const u = await kur();
    await kusan(u, 'ULTIMATE_MASTER', 10);
    ultimateTuketir('2000');
    expect((await LFAService.handleAction(u, { action: 'Ultimate' } as never))?.goldEarned).toBe('1000');
    // Defteri düne taşı (UTC gün başlangıcının 1 sn öncesi).
    const dun = new Date(utcGunBaslangici().getTime() - 1000);
    await prisma.economyMutation.updateMany({ where: { userId: u, kind: 'LFA_ULTIMATE_GOLD' }, data: { createdAt: dun } });
    const r = await LFAService.handleAction(u, { action: 'Ultimate' } as never);
    expect(r?.goldEarned).toBe('1000');
    expect(r?.goldBonusTavan).toBe(true); // 1400 > 1000, yine kesildi
    expect(await gold(u)).toBe(2000);
  }, 30000);

  it('🔴 T4 METİN: künye cümlesi tavanı sabitle AYNI sayıyla yazar (iki dil)', () => {
    const dal = DAL_KAYDI.ULTIMATE_MASTER;
    expect(ULTIMATE_GOLD_GUNLUK_TAVAN).toBe(1000);
    expect(dal.sablonEN).toContain('up to 1,000 Gold a day');
    expect(dal.sablonTR).toContain('günde en çok 1.000 Gold');
  });

  it('🔴 G6 KAYNAK: sanal $ ödemesini çarpan HİÇBİR yol kalmadı', () => {
    const kaynak = fs
      .readFileSync(KAYNAK, 'utf-8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .map(l => (l.indexOf('//') >= 0 ? l.slice(0, l.indexOf('//')) : l))
      .join('\n');
    expect(kaynak).not.toMatch(/p1xBonusPercent/);
    expect(kaynak).toMatch(/const earnedAmount = hamOdul\.toFixed\(0\);/);
    expect(kaynak).not.toMatch(/hamOdul\.mul\(100/);
    // Gold bonusu TEK sabitten ölçeklenir (ölçek kararı gelirse tek satır).
    expect(kaynak).toMatch(/export const ULTIMATE_GOLD_ORAN = 1;/);
    // KARAR 68: tavan tek sabit, defter penceresi UTC günü, bayrak yanıtta.
    expect(kaynak).toMatch(/export const ULTIMATE_GOLD_GUNLUK_TAVAN = 1_000;/);
    expect(kaynak).toMatch(/createdAt: \{ gte: utcGunBaslangici\(\) \}/);
    expect(kaynak).toMatch(/Math\.min\(goldBonus, kalanHak\)/);
    expect(kaynak).toMatch(/kind: 'LFA_ULTIMATE_GOLD'/);
    expect(kaynak).toMatch(/source: 'GAMEPLAY'/);
  });
});
