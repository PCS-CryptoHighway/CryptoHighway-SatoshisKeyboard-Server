/**
 * THE ROAD BACKFILL — KURU KOŞU ÇİVİSİ (indeks:4.16, 2026-09-10)
 *
 * `scripts/backfill-streak-milestones.ts` PROD'A SATIR YAZAR ve bu yüzden
 * PARK-PROD'dur (T20: onay senin, akış benim). Betiğin sözü: "Varsayılan KURU
 * KOŞU — sayar, yazmaz; `--yaz` ile yazar; idempotent." Bu dosya o sözün ÜÇ
 * yarısını da betiği DİSKTEN çalıştırarak çiviler (import değil; `--yaz`
 * bayrağı argv'den okunuyor, gerçek koşum şekli budur):
 *
 *  K1 KURU: bayrak yokken `userStreakMilestone` satır sayısı DEĞİŞMEZ; çıktı
 *     `mod=KURU` der, planı sayar (planlanan=2: aday oyuncunun 7 ve 30'u),
 *     `yazılan=0`.
 *  K2 YAZ: `--yaz` ile aday oyuncuya 7 ve 30 yazılır — `retro=true`,
 *     `ceremonyShownAt` DOLU (40 günlük oyuncu 3 seremoni birden YEMEZ),
 *     `mutationId` null (para yok). Misafir ve kısa seri YAZILMAZ.
 *  K3 İDEMPOTENT: ikinci `--yaz` 0 yazar, exit 0 (skipDuplicates).
 *
 * Mutasyon: `tools/plan/kanit/mutasyon_backfill_kuru.py` — bayrak ters
 * çevrilince (KURU yazarsa) K1 kırmızı.
 *
 * ⚠ YALNIZ İZOLE/YEREL DB: `npm run test:izole -- tests/mission/backfill-kuru-kosu.test.ts`.
 *   Çocuk süreç DATABASE_URL'i ortamdan miras alır — test hangi DB'deyse betik de orada.
 */
import path from 'path';
import { spawnSync } from 'child_process';
import prisma from '../../src/core/config/db';
import { seedStreakMilestones } from '../../src/seed/streak-milestones.seed';
import { resetDatabase } from '../utils/resetDatabase';

const KOK = process.cwd();
const BETIK = 'scripts/backfill-streak-milestones.ts';
const TSX = path.join(KOK, 'node_modules/tsx/dist/cli.mjs');

function betigiKos(...args: string[]): { rc: number | null; out: string } {
  const r = spawnSync(process.execPath, [TSX, BETIK, ...args], {
    cwd: KOK,
    env: process.env,
    encoding: 'utf8',
    timeout: 120_000,
  });
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  // Kanıt satırı: betiğin kendi özeti (URL/sır taşımaz) — karneye geçer.
  const ozet = out.split('\n').find(l => l.includes('[road-backfill]')) ?? '(özet satırı yok)';
  // eslint-disable-next-line no-console
  console.log(`[backfill-kuru-kosu] args=${JSON.stringify(args)} exit=${r.status} → ${ozet}`);
  return { rc: r.status, out };
}

let seq = 0;
async function mkUser(tag: string, isGuest = false): Promise<string> {
  seq += 1;
  const id = `bkf${String(seq).padStart(3, '0')}${tag}`.slice(0, 40);
  await prisma.user.create({
    data: {
      id,
      username: id.toLowerCase(),
      email: `${id.toLowerCase()}@cryptohighway.com`,
      name: id,
      identities: { email: [`${id.toLowerCase()}@cryptohighway.com`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: !isGuest,
      status: 'ACTIVE',
      isGuest,
    },
  });
  return id;
}

async function ilerleme(userId: string, longestStreak: number): Promise<void> {
  await prisma.userMissionProgress.create({ data: { userId, currentStreak: longestStreak, longestStreak } });
}

const say = () => prisma.userStreakMilestone.count();
const satirlar = (userId: string) => prisma.userStreakMilestone.findMany({ where: { userId }, orderBy: { day: 'asc' } });

let ADAY = '';
let MISAFIR = '';
let KISA = '';

beforeAll(async () => {
  await resetDatabase();
  await seedStreakMilestones(prisma);
  await prisma.streakMilestoneDef.updateMany({ where: { day: { in: [7, 30] } }, data: { active: true } });
  ADAY = await mkUser('yol'); // longest 40 → 7 ve 30 (90 aktif değil)
  MISAFIR = await mkUser('gst', true); // longest 40 ama misafir → yazılmaz
  KISA = await mkUser('kisa'); // longest 3 → aday değil
  await ilerleme(ADAY, 40);
  await ilerleme(MISAFIR, 40);
  await ilerleme(KISA, 3);
}, 120_000);

afterAll(async () => {
  const ids = [ADAY, MISAFIR, KISA].filter(Boolean);
  await prisma.userStreakMilestone.deleteMany({ where: { userId: { in: ids } } });
  await prisma.userMissionProgress.deleteMany({ where: { userId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await prisma.streakMilestoneDef.updateMany({ data: { active: false } });
  await prisma.$disconnect();
});

describe('K1 — KURU KOŞU varsayılan: sayar, YAZMAZ', () => {
  it('bayrak yokken satır sayısı değişmez; çıktı mod=KURU · planlanan satır=2 · yazılan=0', async () => {
    const once = await say();
    const r = betigiKos();
    expect(r.rc).toBe(0);
    expect(r.out).toContain('mod=KURU');
    expect(r.out).toMatch(/aday kullanıcı=1\b/);
    expect(r.out).toMatch(/planlanan satır=2\b/);
    expect(r.out).toMatch(/yazılan=0\b/);
    expect(await say()).toBe(once);
    expect(await satirlar(ADAY)).toEqual([]);
  }, 120_000);
});

describe('K2/K3 — `--yaz` yazar, ikinci koşu 0 yazar', () => {
  it('K2: aday 7 ve 30 alır (retro=true · ceremonyShownAt dolu · mutationId null); misafir/kısa yazılmaz', async () => {
    const once = await say();
    const r = betigiKos('--yaz');
    expect(r.rc).toBe(0);
    expect(r.out).toContain('mod=YAZ');
    expect(r.out).toMatch(/yazılan=2\b/);
    expect(await say()).toBe(once + 2);
    const a = await satirlar(ADAY);
    expect(a.map(s => s.day)).toEqual([7, 30]);
    for (const s of a) {
      expect(s.retro).toBe(true);
      expect(s.ceremonyShownAt).not.toBeNull();
      expect(s.mutationId).toBeNull();
    }
    expect(await satirlar(MISAFIR)).toEqual([]);
    expect(await satirlar(KISA)).toEqual([]);
  }, 120_000);

  it('K3: ikinci `--yaz` idempotent — yazılan=0, exit 0, sayı sabit', async () => {
    const once = await say();
    const r = betigiKos('--yaz');
    expect(r.rc).toBe(0);
    expect(r.out).toMatch(/yazılan=0\b/);
    expect(await say()).toBe(once);
  }, 120_000);
});
