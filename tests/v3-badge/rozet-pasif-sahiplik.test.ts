/**
 * ROZET PASİFİ: SAHİPLİK + SAHİP OLUNAN SEVİYE — KARAR 67 nöbeti (2026-10-08)
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * `selectBadgePassive` sahiplik sormuyordu: havuz = modüldeki BÜTÜN eşyalar.
 * Pasif `applyItemEffect(…, badge.paragon)` ile PARAGON (1000 + kuşanılı
 * seviyeler) seviyesinde uygulanıyordu → Omegatsu ×1000 (sahip lvl 10: ×10),
 * Prism ×1010 (×20), ULTIMATE %1060 (%70). Oyuncu sahip olmadığı bir eşyanın
 * 1000+ seviyeli gücünü rozetten alabiliyordu.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME (KARAR 67, `DERSLER.md`) ═══════════════════════════
 * 1. 🔴 Pasif adayı ve seçimi yalnız `quantity > 0` kopyası olan eşya;
 *    sunucu iki yerde sınar (seçim: `passive_not_owned` · etki: uyur).
 * 2. 🔴 Pasif etkisi sahip olunan EN YÜKSEK kopyanın seviyesiyle; paragon
 *    ve çerçeve aynen kalır; ayrı sayı tavanı yok.
 * 3. 🔴 Sahipsiz kalan pasif SİLİNMEZ: `selectedPassive` durur, etki 0
 *    (`DORMANT`), kopya edinilince kendiliğinden `ACTIVE`.
 * 4. Kod adları (`selectedPassive`, `paragon`, `UserBadge`) KALIR.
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

// Zil bildirimi: bu suitin konusu TESLİMAT değil "bir kez" kuralı — gönderim
// sayılır, cihaz/şablon katmanı (`tests/notification`) ayrı nöbettedir.
jest.mock('../../src/features/notification/notification.service', () => ({
  sendNotification: jest.fn().mockResolvedValue(undefined),
}));

import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import { getBadgeSlot, selectBadgePassive } from '../../src/features/v3-badge/badge.service';
import { LFAService, invalidateEquippedEffectsCache } from '../../src/features/lfa/lfa.service';
import { calculateItemStats } from '../../src/features/items/item.blueprint';
import { getLFAState, processBiologicalInput } from '../../src/features/lfa/lfa.redis';
import { sendNotification } from '../../src/features/notification/notification.service';
import { addUserItemByCode, consumeUserItemByCode } from '../../src/features/user/item/user.item.service';

const mockedState = getLFAState as jest.Mock;
const mockedInput = processBiologicalInput as jest.Mock;
const mockedSend = sendNotification as jest.Mock;
const LFA_SLOT = 1;

let seq = 0;
const uid = () => `rps${String(++seq).padStart(3, '0')}${Date.now() % 100000}`.slice(0, 30);

async function kur() {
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
  const core = await prisma.memoryCore.create({ data: { userId: id, p1xBalance: 0 } });
  await prisma.memoryCorePoolBalance.create({
    data: { memoryCoreId: core.id, pool: 'MAIN', p1xBalance: 0, p1xReserved: 0 },
  });
  return id;
}

/** LFA modülü ve eşyaları — havuz sınavı `item.game.slug === 'lfa'` ister. */
async function lfaOyunu() {
  let game = await prisma.game.findUnique({ where: { slug: 'lfa' } });
  if (!game) {
    game = await prisma.game.create({
      data: { name: 'LFA', slug: 'lfa', description: 'fixture', status: 'ACTIVE', icon: 'x', gameCode: 'LFA' },
    });
  }
  return game;
}

async function esya(itemCode: string) {
  const game = await lfaOyunu();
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
        gameId: game.id,
      },
    });
  } else if (item.gameId !== game.id) {
    item = await prisma.item.update({ where: { id: item.id }, data: { gameId: game.id } });
  }
  return item;
}

/** Sahip olunan kopya (kuşanılmaz). */
async function kopya(userId: string, itemCode: string, level: number, quantity = 1) {
  const item = await esya(itemCode);
  const ui = await prisma.userItem.create({ data: { userId, itemId: item.id, level, quantity } });
  invalidateEquippedEffectsCache(userId);
  return ui;
}

/** Kuşanılı kopya (slot 0..2). */
async function kusan(userId: string, itemCode: string, level: number, slot: number) {
  const ui = await kopya(userId, itemCode, level);
  await prisma.userItemEquipment.create({ data: { userId, userItemId: ui.id, gameSlug: 'lfa', slot } });
  invalidateEquippedEffectsCache(userId);
  return ui;
}

/** Üçlü set: APS 1 · FIRE 1 · PRISM 1 (paragon 1003). */
async function setKur(userId: string) {
  await kusan(userId, 'APS_MASTER', 1, 0);
  await kusan(userId, 'FIRE_MASTER', 1, 1);
  await kusan(userId, 'PRISM_REFRACTOR', 1, 2);
}

async function gold(userId: string) {
  const g = await prisma.item.findUnique({ where: { itemCode: 'GOLD' } });
  if (!g) return 0;
  const agg = await prisma.userItem.aggregate({ where: { userId, itemId: g.id }, _sum: { quantity: true } });
  return agg._sum.quantity ?? 0;
}

const durum = { combo: '1000', score: '1000', fire_stacks: '0', omegatsu_end_ts: '0' };

beforeAll(async () => {
  await esya('GOLD');
  await esya('ULTIMATE_MASTER');
  await esya('OMEGATSU_MASTER');
  await esya('ATACK_MASTER');
});

beforeEach(() => {
  jest.clearAllMocks();
  mockedState.mockResolvedValue(durum);
  mockedInput.mockResolvedValue({ ...durum, combo: '0', consumed_combo: '1000' });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('KARAR 67 — rozet pasifi sahiplik + sahip olunan seviye', () => {
  it('🔴 VAKUM: set kurulunca paragon 1003 ve çerçeve 1 (eski kural dokunulmadı)', async () => {
    const u = await kur();
    await setKur(u);
    const s = await getBadgeSlot(u, LFA_SLOT);
    expect(s.setComplete).toBe(true);
    expect(s.paragon).toBe(1003);
    expect(s.frameLevel).toBe(1);
    expect(s.selectedPassive).toBeNull();
    expect(s.passiveLevel).toBeNull();
    expect(s.passiveState).toBeNull();
  }, 30000);

  it('🔴 S1 availablePassives yalnız SAHİP OLUNAN havuz eşyaları (kuşanılı hariç)', async () => {
    const u = await kur();
    await setKur(u);
    await kopya(u, 'OMEGATSU_MASTER', 4);
    await kopya(u, 'ULTIMATE_MASTER', 10, 0); // quantity 0 — satılmış/yakılmış kopya
    const s = await getBadgeSlot(u, LFA_SLOT);
    // Kusurlu hâlde ULTIMATE ve ATACK da listelenirdi (modülün bütün eşyaları).
    expect(s.availablePassives).toEqual(['OMEGATSU_MASTER']);
  }, 30000);

  it('🔴 S2 sahipsiz eşya seçilemez: 400 passive_not_owned, UserBadge doğmaz', async () => {
    const u = await kur();
    await setKur(u);
    await expect(selectBadgePassive(u, LFA_SLOT, 'ULTIMATE_MASTER')).rejects.toMatchObject({
      statusCode: 400,
      message: 'passive_not_owned',
    });
    expect(await prisma.userBadge.findUnique({ where: { userId_slot: { userId: u, slot: LFA_SLOT } } })).toBeNull();
    // quantity 0 kopya da sahiplik sayılmaz.
    await kopya(u, 'ULTIMATE_MASTER', 10, 0);
    await expect(selectBadgePassive(u, LFA_SLOT, 'ULTIMATE_MASTER')).rejects.toMatchObject({ message: 'passive_not_owned' });
  }, 30000);

  it('🔴 S3 pasif seviyesi = sahip olunan EN YÜKSEK kopya (3 ve 7 → 7), paragon değil', async () => {
    const u = await kur();
    await setKur(u);
    await kopya(u, 'OMEGATSU_MASTER', 3);
    await kopya(u, 'OMEGATSU_MASTER', 7);
    const s = await selectBadgePassive(u, LFA_SLOT, 'OMEGATSU_MASTER');
    expect(s.selectedPassive).toBe('OMEGATSU_MASTER');
    expect(s.passiveLevel).toBe(7);
    expect(s.passiveState).toBe('ACTIVE');
    expect(s.paragon).toBe(1003); // rütbe aynen
    expect(s.passives).toEqual(calculateItemStats('OMEGATSU_MASTER', 7));
    // Kusurlu hâlde stat paragon 1003 ile hesaplanırdı.
    expect(s.passives).not.toEqual(calculateItemStats('OMEGATSU_MASTER', 1003));
  }, 30000);

  it('🔴 S3b LFA etkisi de sahip olunan seviyeyle: ULTIMATE pasifi lvl 10 → %70 Gold, %1063 değil', async () => {
    const u = await kur();
    await setKur(u);
    await kopya(u, 'ULTIMATE_MASTER', 10);
    await selectBadgePassive(u, LFA_SLOT, 'ULTIMATE_MASTER');
    invalidateEquippedEffectsCache(u);
    const r = await LFAService.handleAction(u, { action: 'Ultimate' } as never);
    expect(r?.p1xEarned).toBe('1000');
    expect(r?.goldEarned).toBe('700'); // paragon 1003 → %1063 → 10.630 olurdu
    expect(await gold(u)).toBe(700);
  }, 30000);

  it('🔴 S4 kopya gidince pasif UYUR: seçim durur, passives null, DORMANT, LFA etkisi 0', async () => {
    const u = await kur();
    await setKur(u);
    const ui = await kopya(u, 'ULTIMATE_MASTER', 10);
    await selectBadgePassive(u, LFA_SLOT, 'ULTIMATE_MASTER');
    // Satış / yakma: adet 0 (satır silinmez — envanterin kendi kuralı).
    await prisma.userItem.update({ where: { id: ui.id }, data: { quantity: 0 } });
    invalidateEquippedEffectsCache(u);

    const s = await getBadgeSlot(u, LFA_SLOT);
    expect(s.selectedPassive).toBe('ULTIMATE_MASTER'); // silinmedi
    expect(s.passiveState).toBe('DORMANT');
    expect(s.passiveLevel).toBeNull();
    expect(s.passives).toBeNull();
    expect(s.paragon).toBe(1003); // rütbe ve çerçeve kalır
    expect(s.frameLevel).toBe(1);

    const r = await LFAService.handleAction(u, { action: 'Ultimate' } as never);
    expect(r?.p1xEarned).toBe('1000');
    expect(r?.goldEarned).toBe('0'); // uyuyan pasif Gold ödemez
    expect(await gold(u)).toBe(0);
  }, 30000);

  it('🔴 S6 kopya geri gelince pasif kendiliğinden UYANIR (yeniden seçim gerekmez)', async () => {
    const u = await kur();
    await setKur(u);
    const ui = await kopya(u, 'ULTIMATE_MASTER', 10);
    await selectBadgePassive(u, LFA_SLOT, 'ULTIMATE_MASTER');
    await prisma.userItem.update({ where: { id: ui.id }, data: { quantity: 0 } });
    invalidateEquippedEffectsCache(u);
    expect((await getBadgeSlot(u, LFA_SLOT)).passiveState).toBe('DORMANT');

    // Yeniden edinim: daha düşük seviyeli (lvl 4) bir kopya — pasif 4'te uyanır.
    await kopya(u, 'ULTIMATE_MASTER', 4);
    const s = await getBadgeSlot(u, LFA_SLOT);
    expect(s.passiveState).toBe('ACTIVE');
    expect(s.passiveLevel).toBe(4);
    expect(s.passives).toEqual(calculateItemStats('ULTIMATE_MASTER', 4));
    const r = await LFAService.handleAction(u, { action: 'Ultimate' } as never);
    expect(r?.goldEarned).toBe('400'); // 20 + 4×5 = %40
  }, 30000);

  it('🔴 S5 uyuyan pasif BİR KEZ bildirilir (zil); uyanıp yeniden kaybolunca yeniden bir kez', async () => {
    const u = await kur();
    await setKur(u);
    const ui = await kopya(u, 'OMEGATSU_MASTER', 5);
    await selectBadgePassive(u, LFA_SLOT, 'OMEGATSU_MASTER');
    expect(mockedSend).not.toHaveBeenCalled();

    await prisma.userItem.update({ where: { id: ui.id }, data: { quantity: 0 } });
    invalidateEquippedEffectsCache(u);
    await getBadgeSlot(u, LFA_SLOT); // ilk görüş → bildirim
    await getBadgeSlot(u, LFA_SLOT); // ikinci görüş → yok
    await LFAService.handleAction(u, { action: 'Normal' } as never); // LFA yolu → yok
    expect(mockedSend).toHaveBeenCalledTimes(1);
    // `item` = oyuncuya görünen ad (`Item.name`; tohumlu DB'de "Omegatsu Master",
    // çıplak zeminde fixture adı) — kod değil.
    const omegatsu = await prisma.item.findFirstOrThrow({ where: { itemCode: 'OMEGATSU_MASTER' }, select: { name: true } });
    expect(mockedSend.mock.calls[0][0]).toMatchObject({
      userId: u,
      topic: 'SYSTEM',
      templateKey: 'lfa_badge_passive_dormant',
      data: { item: omegatsu.name, itemCode: 'OMEGATSU_MASTER' },
    });
    const b1 = await prisma.userBadge.findUniqueOrThrow({ where: { userId_slot: { userId: u, slot: LFA_SLOT } } });
    expect(b1.dormantNoticedAt).not.toBeNull();
    expect(b1.selectedPassive).toBe('OMEGATSU_MASTER');

    // Uyanış: işaret silinir; yeniden kayıp → yeniden BİR bildirim.
    const ui2 = await kopya(u, 'OMEGATSU_MASTER', 2);
    expect((await getBadgeSlot(u, LFA_SLOT)).passiveState).toBe('ACTIVE');
    const b2 = await prisma.userBadge.findUniqueOrThrow({ where: { userId_slot: { userId: u, slot: LFA_SLOT } } });
    expect(b2.dormantNoticedAt).toBeNull();
    await prisma.userItem.update({ where: { id: ui2.id }, data: { quantity: 0 } });
    invalidateEquippedEffectsCache(u);
    await getBadgeSlot(u, LFA_SLOT);
    await getBadgeSlot(u, LFA_SLOT);
    expect(mockedSend).toHaveBeenCalledTimes(2);
  }, 30000);

  it('🔴 S7 envanter kavşakları önbelleği düşürür: kazanım uyandırır, tüketim uyutur (30 sn beklemeden)', async () => {
    const u = await kur();
    await setKur(u);
    await kopya(u, 'ULTIMATE_MASTER', 10);
    await selectBadgePassive(u, LFA_SLOT, 'ULTIMATE_MASTER');
    // 100 combo: günlük tavanın (KARAR 68, 1.000 Gold) altında kalsın — bu
    // testin konusu önbellek, tavan değil (`ultimate-gold-bonusu` T1–T3).
    mockedInput.mockResolvedValue({ ...durum, combo: '0', consumed_combo: '100' });
    // Önbelleği ısıt: pasif ACTIVE, %70 Gold.
    expect((await LFAService.handleAction(u, { action: 'Ultimate' } as never))?.goldEarned).toBe('70');
    // Tüketim kavşağı (satış/yakma ile aynı yol) — elle geçersizleme YOK.
    await consumeUserItemByCode(prisma, u, 'ULTIMATE_MASTER', 1, 10);
    expect((await LFAService.handleAction(u, { action: 'Ultimate' } as never))?.goldEarned).toBe('0');
    // Kazanım kavşağı — elle geçersizleme YOK; lvl 4 kopya → %40.
    await addUserItemByCode(prisma, u, 'ULTIMATE_MASTER', 1, 4, 'EARNED', 'EARNED_DROP');
    expect((await LFAService.handleAction(u, { action: 'Ultimate' } as never))?.goldEarned).toBe('40');
  }, 30000);

  it('🔴 GÖÇ: `dormantNoticedAt` yalnız ekler ve `0_baseline` aynası aynı sütunu taşır', () => {
    const goc = fs.readFileSync(
      path.join(process.cwd(), 'prisma/migrations/20261011220000_sk_rozet_pasif_uyku/migration.sql'),
      'utf-8',
    );
    const kod = goc.split('\n').filter(l => !l.trim().startsWith('--')).join('\n');
    expect(kod).toMatch(/ALTER TABLE "UserBadge" ADD COLUMN IF NOT EXISTS "dormantNoticedAt" TIMESTAMP\(3\);/);
    expect(kod).not.toMatch(/\bDROP\b|\bRENAME\b|\bALTER\s+COLUMN\b|\bSET\s+NOT\s+NULL\b|\bDELETE\s+FROM\b|\bUPDATE\s+"/i);
    const taban = fs.readFileSync(path.join(process.cwd(), 'prisma/migrations/0_baseline/migration.sql'), 'utf-8');
    const tablo = taban.slice(taban.indexOf('CREATE TABLE "UserBadge" ('), taban.indexOf('CONSTRAINT "UserBadge_pkey"'));
    expect(tablo).toContain('"dormantNoticedAt" TIMESTAMP(3),');
    const sema = fs.readFileSync(path.join(process.cwd(), 'prisma/schema.prisma'), 'utf-8');
    expect(sema).toMatch(/model UserBadge \{[\s\S]*dormantNoticedAt DateTime\?[\s\S]*@@unique\(\[userId, slot\]\)/);
  });

  it('🔴 KAYNAK: etki yolu paragon ile ÇAĞRILMIYOR; iki sınav da envanteri okuyor', () => {
    const oku = (p: string) =>
      fs
        .readFileSync(path.join(process.cwd(), p), 'utf-8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .split('\n')
        .map(l => (l.indexOf('//') >= 0 ? l.slice(0, l.indexOf('//')) : l))
        .join('\n');
    const lfa = oku('src/features/lfa/lfa.service.ts');
    const badge = oku('src/features/v3-badge/badge.service.ts');
    expect(lfa).not.toMatch(/applyItemEffect\(effects, badge\.selectedPassive, badge\.paragon\)/);
    expect(lfa).toMatch(/sahipOlunanEnYuksekSeviye\(userId, badge\.selectedPassive\)/);
    expect(badge).toMatch(/sahipOlunanKodlar\(userId, gameSlug\)/);
    expect(badge).toMatch(/calculateItemStats\(selectedPassive, passiveLevel\)/);
    expect(badge).not.toMatch(/calculateItemStats\(selectedPassive, paragon\)/);
    expect(badge).toMatch(/'passive_not_owned'/);
  });
});
