/**
 * SEFER · YOL YALNIZ TEÇHİZAT ALIR (izin listesi) — Blok 410c (DERSLER KARAR 124 + 125, 2026-10-23).
 *
 * Ölçüm 416 §D-1/D-2 (`OLCUM-416-SEFER-KAYNAKLARI-2026-10-23.md`):
 *  D-1 `SK_COSMETIC` (Streak taşı · Train rozeti · Merge Fall · Royale kürsüsü) consumable DEĞİL → 125'ten sonra da
 *      sefere girer; `level` seri sayacıdır, kademe 10'dan sonra ×2'ye şişer.
 *  D-2 GOLD `consumable` iki tohumda çelişir: `master-items.seed.ts` false, `migrate-items.ts` true (ve oyun verir).
 * Kapı bayraklara değil teçhizatın TANIMINA bakar (fail-closed izin listesi): teçhizat = bir oyuna bağlı, kuşanma
 * yolunun kabul ettiği eşya (`equipUserItem` `item.game.slug`). Para birimi (`paraBirimiMi`) bayraktan bağımsız
 * tüketilen sayılır. Oran · formül değişmez; göç yok.
 *
 *  C1 saf kural: GOLD/H2O consumable=false + oyunlu → SEFER_TUKETILIR · scroll → SEFER_TUKETILIR ·
 *     SK_COSMETIC / tanınmayan oyunsuz kod → SEFER_TECHIZAT_DEGIL · oyunlu teçhizat → kabul
 *  C2 SK kozmetiği (seri 12, `EARNED_*`) → SEFER_TECHIZAT_DEGIL, sefer satırı yok
 *  C3 tanınmayan oyunsuz eşya → SEFER_TECHIZAT_DEGIL (fail-closed)
 *  C4 GOLD tohumu: `master-items.seed.ts` GOLD `consumable: true` (D-2)
 *  C5 geri tepme yok: kazanılmış oyun eşyası (Paragon level 10) yola çıkar, kademe PARAGON
 *  C6 ret metni tek kaynak: mesaj = `techizatDegilRetEn`; EN/TR baytları (onay 96)
 */
import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { seferGonder } from '../../src/features/sefer/sefer.service';
import { seferNesneRedi } from '../../src/features/sefer/sefer.hesap';
import { SEFER_METINLERI } from '../../src/features/sefer/sefer.icerik';

const T = Date.now();
const kullanicilar: string[] = [];
const itemler: string[] = [];
let OYUN = '';

async function oyuncu(ek: string): Promise<string> {
  const id = `s41c${ek}${T}`.slice(0, 20);
  await prisma.user.create({
    data: {
      id, username: id.toLowerCase(), email: `${id.toLowerCase()}@cryptohighway.com`, name: id,
      identities: { email: [`${id.toLowerCase()}@cryptohighway.com`] }, provider: 'password', platform: 'IOS',
      isVerified: true, status: 'ACTIVE',
    },
  });
  await createMemoryCore(id);
  await prisma.userMissionProgress.upsert({ where: { userId: id }, create: { userId: id, currentStreak: 1 }, update: { currentStreak: 1 } });
  kullanicilar.push(id);
  return id;
}

beforeAll(async () => {
  const oyun = await prisma.game.create({
    data: { name: `g41c${T}`, slug: `g41c${T}`, description: 'sefer 410c', status: 'ACTIVE', icon: '', gameCode: `G41C${T}` },
  });
  OYUN = oyun.id;
});

afterAll(async () => {
  await prisma.sefer.deleteMany({ where: { userId: { in: kullanicilar } } });
  await prisma.userItem.deleteMany({ where: { userId: { in: kullanicilar } } });
  await prisma.item.deleteMany({ where: { id: { in: itemler } } });
  await prisma.game.deleteMany({ where: { id: OYUN } });
  await prisma.$disconnect();
});

describe('Blok 410c · yol yalnız teçhizat alır (KARAR 124 + 125)', () => {
  it('C1 saf kural: para birimi bayraktan bağımsız tüketilir; oyunsuz eşya teçhizat değildir', () => {
    expect(seferNesneRedi({ itemCode: 'GOLD', consumable: false, gameId: 'lfa-core' })).toBe('SEFER_TUKETILIR');
    expect(seferNesneRedi({ itemCode: 'GOLD', consumable: false, gameId: null })).toBe('SEFER_TUKETILIR');
    expect(seferNesneRedi({ itemCode: 'H2O', consumable: false, gameId: null })).toBe('SEFER_TUKETILIR');
    expect(seferNesneRedi({ itemCode: 'REFINEMENT_BOOST_SCROLL', consumable: true, gameId: 'lfa-core' })).toBe('SEFER_TUKETILIR');
    expect(seferNesneRedi({ itemCode: 'SK_COSMETIC', consumable: false, gameId: null })).toBe('SEFER_TECHIZAT_DEGIL');
    expect(seferNesneRedi({ itemCode: 'YENI_BIR_SEY', consumable: false, gameId: null })).toBe('SEFER_TECHIZAT_DEGIL');
    expect(seferNesneRedi({ itemCode: 'ITM_001', consumable: false, gameId: 'lfa' })).toBeNull();
  });

  it('C2 SK kozmetiği (seri 12) → SEFER_TECHIZAT_DEGIL, sefer satırı yok', async () => {
    const u = await oyuncu('k');
    const koz = await prisma.item.upsert({
      where: { itemCode: 'SK_COSMETIC' },
      create: { itemCode: 'SK_COSMETIC', name: 'SK Cosmetic', description: 'sefer 410c', imageUrl: '', status: 'ACTIVE', consumable: false },
      update: {},
    });
    expect(koz.gameId).toBeNull();
    // Kozmetiğin `level`i seri sayacıdır (`seri.service.ts`): 12 → kapı olmasa PARAGON ×2.
    const row = await prisma.userItem.create({ data: { userId: u, itemId: koz.id, level: 12, quantity: 1, acquisition: 'EARNED_QUEST' } });
    await expect(seferGonder(u, row.id, 4)).rejects.toMatchObject({ code: 'SEFER_TECHIZAT_DEGIL' });
    expect(await prisma.sefer.count({ where: { userId: u } })).toBe(0);
  });

  it('C3 tanınmayan oyunsuz eşya → SEFER_TECHIZAT_DEGIL (fail-closed)', async () => {
    const u = await oyuncu('y');
    const item = await prisma.item.create({
      data: { name: `y41c${T}`, itemCode: `OYUNSUZ41C_${T}`, description: 'sefer 410c', imageUrl: '', status: 'ACTIVE' },
    });
    itemler.push(item.id);
    const row = await prisma.userItem.create({ data: { userId: u, itemId: item.id, level: 0, quantity: 1, acquisition: 'EARNED_DROP' } });
    await expect(seferGonder(u, row.id, 4)).rejects.toMatchObject({ code: 'SEFER_TECHIZAT_DEGIL' });
  });

  it('C4 GOLD tohumu consumable: true (master-items.seed.ts, D-2)', () => {
    const kaynak = fs.readFileSync(path.resolve(__dirname, '../../src/seed/master-items.seed.ts'), 'utf8');
    const m = /itemCode:\s*'GOLD'[^}]*?consumable:\s*(true|false)/s.exec(kaynak);
    expect(m?.[1]).toBe('true');
  });

  it('C5 geri tepme yok: kazanılmış oyun eşyası (Paragon level 10) yola çıkar', async () => {
    const u = await oyuncu('t');
    const item = await prisma.item.create({
      data: { name: `t41c${T}`, itemCode: `SEFER41C_${T}`, gameId: OYUN, description: 'sefer 410c', imageUrl: '', status: 'ACTIVE' },
    });
    itemler.push(item.id);
    const row = await prisma.userItem.create({ data: { userId: u, itemId: item.id, level: 10, quantity: 1, acquisition: 'EARNED_RANK' } });
    const s = await seferGonder(u, row.id, 4);
    expect(s.kirilim.kademe).toBe('PARAGON');
  });

  it('C6 ret metni tek kaynak: mesaj = techizatDegilRetEn; EN/TR baytları (onay 96)', async () => {
    expect(SEFER_METINLERI.techizatDegilRetEn).toBe('The road takes only gear.');
    expect(SEFER_METINLERI.techizatDegilRetTr).toBe('Yol yalnız teçhizat alır.');
    const u = await oyuncu('m');
    const item = await prisma.item.create({
      data: { name: `m41c${T}`, itemCode: `OYUNSUZ41CM_${T}`, description: 'sefer 410c', imageUrl: '', status: 'ACTIVE' },
    });
    itemler.push(item.id);
    const row = await prisma.userItem.create({ data: { userId: u, itemId: item.id, level: 0, quantity: 1, acquisition: 'EARNED_DROP' } });
    await expect(seferGonder(u, row.id, 4)).rejects.toMatchObject({ message: SEFER_METINLERI.techizatDegilRetEn });
  });
});
