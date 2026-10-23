/**
 * KARAR 129 (Blok 423, `OLCUM-422-GOLD-SAYAC-2026-10-23.md`) — ZİNCİRİ YALNIZ
 * LFA OMEGATSU SAYAR.
 *
 * ═══ NEDEN ═══════════════════════════════════════════════════════════════
 *  `recordActivity('EXECUTE')` LFA'dan başka on bir SK yolundan da çağrılıyordu
 *  (amaç tek Daily Streak'ti). Her çağrı dört "zincir" sayacını birden artırdı.
 *  Ölçüm 422: nakitle alınmış GOLD ile 100 paket → sayaçlar 100, WHAT REMAINS
 *  CHAINS_50 +500 Gold, Daily Challenge +50 P1X, günlük seri +1.000 P1X —
 *  tek zincir atılmadan. Nakit → P1X yolu: "P1X satılmaz" (Compliance §19.7).
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  Z1 — IAP GOLD → paket açılışları: dört zincir sayacı 0, seri İLERLEMEZ
 *       (paket satın almadır, oyun eylemi değil — KARAR 129 b), seri ödülü yok.
 *  Z2 — Aynı oyuncu CHAINS_50 toplayamaz (Gold değişmez).
 *  Z3 — Aynı oyuncu Daily Challenge claim edemez (P1X değişmez).
 *  Z4 — GERİ TEPME: LFA Omegatsu (`zincir: true`) → dört sayaç +1, seri 1,
 *       günün ilk zinciri seri ödülünü öder.
 *  Z5 — SK eylemi (varsayılan): seri ve seri ödülü AYNEN; zincir sayaçları 0.
 *  Z6 — Yazılmış değer silinmez: SK eylemi eski total/longest'i düşürmez.
 *  Z7 — Kaynak nöbeti: `zincir: true` yalnız `lfa.socket.ts`'te; paket servisi
 *       `recordActivity` çağırmaz.
 */
import fs from 'fs';
import path from 'path';

import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { claimDailyReward, getTodayChallenge } from '../../src/features/daily-challenge/daily-challenge.service';
import { basamakTopla } from '../../src/features/defter/defter.service';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { recordActivity } from '../../src/features/mission/mission.progress.service';
import { paketAc } from '../../src/features/sk-paket/paket.service';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { seedCategories, seedGames, seedItems, seedMasterItems } from '../../src/seed/start';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';

const ALICI = 'zincir423_alici_0000000000001';
const LFA = 'zincir423_lfa_000000000000001';
const SK = 'zincir423_sk_0000000000000001';
const ESKI = 'zincir423_eski_00000000000001';

async function kullanici(id: string) {
  await prisma.user.create({
    data: {
      id, username: id.slice(0, 20), email: `${id}@test.local`, identities: { email: [`${id}@test.local`] },
      provider: 'password', platform: 'IOS', isVerified: true, isGuest: false, status: 'ACTIVE',
      birthDate: new Date('1990-01-01'),
    },
  });
  await createMemoryCore(id);
  await prisma.skWallet.create({ data: { userId: id, provider: 'APPLE', connectedAt: new Date() } });
}

async function gold(uid: string): Promise<number> {
  const s = await prisma.userItem.findMany({ where: { userId: uid, level: 0, item: { itemCode: 'GOLD' } } });
  return s.reduce((t, r) => t + r.quantity, 0);
}
async function p1x(uid: string): Promise<number> {
  const m = await prisma.memoryCore.findUnique({ where: { userId: uid }, select: { p1xBalance: true } });
  return Number(m?.p1xBalance ?? 0);
}
const seriOdulu = (uid: string) =>
  prisma.economyMutation.count({ where: { userId: uid, kind: 'STREAK_DAILY_REWARD' } });

let acilis = 0;

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await resetDatabase();
  await seed();
  await seedGames();
  await seedCategories();
  await seedItems();
  await seedMasterItems();
  for (const u of [ALICI, LFA, SK, ESKI]) await kullanici(u);
  // Nakitle alınmış GOLD (IAP kökeni) — günün hedefini aşacak kadar paket.
  acilis = Math.max(50, (await getTodayChallenge()).modifier.targetScore);
  await prisma.$transaction((tx) => addUserItemByCode(tx, ALICI, 'GOLD', acilis * 130, 0, 'PURCHASE', 'UNKNOWN'));
  for (let i = 0; i < acilis; i++) {
    await paketAc(ALICI, { openingId: `z423-${String(i).padStart(6, '0')}`, packId: 'scroll', currency: 'gold' });
  }
}, 300_000);

afterAll(async () => {
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('KARAR 129 · zinciri yalnız LFA Omegatsu sayar', () => {
  it('Z1 · IAP GOLD ile paket: zincir sayaçları 0, seri ilerlemez, seri ödülü yok', async () => {
    expect(await gold(ALICI)).toBeLessThan(acilis * 130); // paketler gerçekten açıldı
    const p = await prisma.userMissionProgress.findUnique({ where: { userId: ALICI } });
    expect(p?.totalExecutions ?? 0).toBe(0);
    expect(p?.dailyChainCount ?? 0).toBe(0);
    expect(p?.currentChainCount ?? 0).toBe(0);
    expect(p?.longestChainCount ?? 0).toBe(0);
    expect(p?.currentStreak ?? 0).toBe(0);
    expect(await seriOdulu(ALICI)).toBe(0);
  });

  it('Z2 · zincirsiz oyuncu WHAT REMAINS CHAINS_50 toplayamaz', async () => {
    const once = await gold(ALICI);
    await basamakTopla(ALICI, 'CHAINS_50').catch(() => undefined);
    expect(await gold(ALICI)).toBe(once);
  });

  it('Z3 · zincirsiz oyuncu Daily Challenge claim edemez', async () => {
    const once = await p1x(ALICI);
    const r = await claimDailyReward(ALICI);
    expect(r.success).toBe(false);
    expect(await p1x(ALICI)).toBe(once);
  });

  it('Z4 · geri tepme: LFA Omegatsu zinciri sayar, seri ilerler, seri ödülü öder', async () => {
    const r = await recordActivity(LFA, 'EXECUTE', 1, undefined, { zincir: true });
    expect(r.isFirstChainOfDay).toBe(true);
    const p = await prisma.userMissionProgress.findUniqueOrThrow({ where: { userId: LFA } });
    expect([p.totalExecutions, p.dailyChainCount, p.currentChainCount, p.longestChainCount]).toEqual([1, 1, 1, 1]);
    expect(p.currentStreak).toBe(1);
    expect(await seriOdulu(LFA)).toBe(1);
    await recordActivity(LFA, 'EXECUTE', 1, undefined, { zincir: true });
    const p2 = await prisma.userMissionProgress.findUniqueOrThrow({ where: { userId: LFA } });
    expect([p2.totalExecutions, p2.dailyChainCount, p2.currentChainCount, p2.longestChainCount]).toEqual([2, 2, 2, 2]);
    expect(await seriOdulu(LFA)).toBe(1); // günde bir kez
  });

  it('Z5 · SK eylemi: seri ve seri ödülü aynen, zincir sayaçları 0', async () => {
    const r = await recordActivity(SK, 'EXECUTE');
    expect(r.isFirstChainOfDay).toBe(true);
    await recordActivity(SK, 'EXECUTE');
    const p = await prisma.userMissionProgress.findUniqueOrThrow({ where: { userId: SK } });
    expect(p.currentStreak).toBe(1);
    expect([p.totalExecutions, p.dailyChainCount, p.currentChainCount, p.longestChainCount]).toEqual([0, 0, 0, 0]);
    expect(await seriOdulu(SK)).toBe(1);
  });

  it('Z6 · yazılmış değer silinmez: SK eylemi eski sayaçları düşürmez', async () => {
    await prisma.userMissionProgress.create({
      data: { userId: ESKI, totalExecutions: 40, longestChainCount: 12, currentChainCount: 7 },
    });
    await recordActivity(ESKI, 'EXECUTE');
    const p = await prisma.userMissionProgress.findUniqueOrThrow({ where: { userId: ESKI } });
    expect(p.totalExecutions).toBe(40);
    expect(p.longestChainCount).toBe(12);
    expect(p.currentChainCount).toBe(7);
  });

  it('Z7 · kaynak: zincir yalnız lfa.socket.ts açar; paket servisi seri çağırmaz', () => {
    const kok = path.join(__dirname, '../../src');
    const dosyalar: string[] = [];
    const gez = (d: string) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const y = path.join(d, e.name);
        if (e.isDirectory()) gez(y);
        else if (y.endsWith('.ts')) dosyalar.push(y);
      }
    };
    gez(kok);
    const acanlar = dosyalar
      .filter((f) => /recordActivity\([^)]*\{\s*zincir:\s*true\s*\}\s*\)/.test(fs.readFileSync(f, 'utf8')))
      .map((f) => path.relative(kok, f));
    expect(acanlar).toEqual(['features/lfa/lfa.socket.ts']);
    const paket = fs.readFileSync(path.join(kok, 'features/sk-paket/paket.service.ts'), 'utf8');
    expect(paket).not.toMatch(/recordActivity\(/);
  });
});
