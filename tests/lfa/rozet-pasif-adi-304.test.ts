/**
 * ROZET PASİF EŞYA ADI — KARAR 105 · Blok 304 · gerçek DB
 *
 * Ölçülen eksik: `GET /lfa/badge` `activeBadge` içinde pasifin yalnız KODUNU
 * (`itemCode: "OMEGATSU_MASTER"`) ve rozet adını (`displayName: "<ad> Badge"`)
 * veriyordu; pasif eşyanın KATALOG ADI ayrı alan değildi. İstemci "Pasif:
 * <ad>" yazmak için ya `displayName`den " Badge" kesecek ya da koddan ad
 * üretecekti — KARAR 105: istemci ad ÜRETMEZ. `lfa/badge/badge.service.ts`
 * adı zaten katalogdan okuyordu (Blok 290), ama yanıta koymuyordu.
 *
 * Sözleşme (add-only):
 *   R1 ACTIVE pasif: `activeBadge.passiveName` = DB `Item.name` (rozet eki yok)
 *   R2 UYUYAN pasif (kopya yok, DORMANT): ad YİNE gelir — uyku sahipliği
 *      sorar, katalogu değil
 *   R3 katalogda karşılığı olmayan kod: `passiveName: null` (sunucu ad
 *      UYDURMAZ; koddan geri düşüş yok) — `displayName` eski hâliyle kalır
 *   R4 eski sekiz alan aynen + yalnız `passiveName` eklendi (anahtar kümesi
 *      birebir, değerler eski kuralla)
 *   R5 set tamam değilse `activeBadge` yine `null` (değişmedi)
 *   R6 HTTP kontrolcüsü `{ data: { activeBadge: { passiveName } } }` geçirir
 *   R7 vitrin (`getShowcase`) rozeti aynı alanı taşır (aynı nesneyi yayar)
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

// Uyku zili bu suitin konusu değil (`tests/v3-badge/rozet-pasif-sahiplik`).
jest.mock('../../src/features/notification/notification.service', () => ({
  sendNotification: jest.fn().mockResolvedValue(undefined),
}));

import prisma from '../../src/core/config/db';
import { getBadgeStatus } from '../../src/features/lfa/badge/badge.service';
import { getBadgeStatusHandler } from '../../src/features/lfa/lfa.controller';
import { getShowcase } from '../../src/features/showcase/showcase.service';

const LFA_SLOT = 1;
const SET = ['R304_SET_A', 'R304_SET_B', 'R304_SET_C'];
const PASIF = 'R304_PASIF_MASTER';
const PASIF_ADI = 'Rozet Pasif 304 Master';
const KATALOGDA_YOK = 'R304_KATALOGDA_YOK';
const ESKI_ALANLAR = [
  'setId',
  'itemCode',
  'displayName',
  'description',
  'passives',
  'passiveLevel',
  'passiveState',
];

let seq = 0;
/** Tip bağımsız okuma: nöbet alanın TİP beyanına değil YANITA bakar (tip T1'de). */
const rozet = (d: { activeBadge: unknown }) => d.activeBadge as Record<string, unknown> | null;

const uid = () => `r304u${String(++seq).padStart(2, '0')}${Date.now() % 100000}`;

async function lfaOyunu() {
  return prisma.game.upsert({
    where: { slug: 'lfa' },
    update: {},
    create: { name: 'LFA', slug: 'lfa', description: 'fixture', status: 'ACTIVE', icon: 'x', gameCode: 'LFA' },
  });
}

async function esya(itemCode: string, name: string) {
  const game = await lfaOyunu();
  return prisma.item.upsert({
    where: { itemCode },
    update: { name, gameId: game.id },
    create: {
      itemCode,
      name,
      imageUrl: 'https://example.com/r304.png',
      consumable: false,
      description: `Blok 304 fixture ${itemCode}`,
      status: 'ACTIVE',
      gameId: game.id,
    },
  });
}

async function kullanici() {
  const id = uid();
  await prisma.user.create({
    data: {
      id,
      username: id.toLowerCase(),
      email: `${id.toLowerCase()}@cryptohighway.test`,
      name: id,
      identities: {},
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
    },
  });
  return id;
}

async function kopya(userId: string, itemCode: string, level: number, quantity = 1) {
  const item = await prisma.item.findUniqueOrThrow({ where: { itemCode } });
  return prisma.userItem.create({ data: { userId, itemId: item.id, level, quantity } });
}

/** Üçlü set kuşanılı (seviye 1+2+3 → paragon 1006, çerçeve 1). */
async function setKur(userId: string, adet = 3) {
  for (let i = 0; i < adet; i += 1) {
    const ui = await kopya(userId, SET[i], i + 1);
    await prisma.userItemEquipment.create({ data: { userId, userItemId: ui.id, gameSlug: 'lfa', slot: i } });
  }
}

/** Seçimi doğrudan yazar (seçim sınavı KARAR 67'nin konusu; burada okuma). */
async function pasifSec(userId: string, itemCode: string) {
  await prisma.userBadge.create({ data: { userId, slot: LFA_SLOT, paragon: 1006, selectedPassive: itemCode } });
}

beforeAll(async () => {
  for (const kod of SET) await esya(kod, `Set ${kod}`);
  await esya(PASIF, PASIF_ADI);
  // KATALOGDA_YOK bilerek yaratılmaz.
  expect(await prisma.item.findUnique({ where: { itemCode: KATALOGDA_YOK } })).toBeNull();
}, 30000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('Blok 304 · rozet pasif eşya adı (activeBadge.passiveName)', () => {
  it('R1 ACTIVE pasif: passiveName = Item.name (rozet eki yok)', async () => {
    const u = await kullanici();
    await setKur(u);
    await kopya(u, PASIF, 4);
    await pasifSec(u, PASIF);
    const d = await getBadgeStatus(u);
    expect(rozet(d)?.passiveState).toBe('ACTIVE'); // vakum: gerçekten aktif
    expect(rozet(d)?.passiveLevel).toBe(4);
    expect(rozet(d)?.passiveName).toBe(PASIF_ADI);
  }, 30000);

  it('R2 UYUYAN pasif (sahip olunmayan): passiveName yine katalog adı', async () => {
    const u = await kullanici();
    await setKur(u);
    await pasifSec(u, PASIF); // hiç kopya yok
    const d = await getBadgeStatus(u);
    expect(rozet(d)?.passiveState).toBe('DORMANT'); // vakum
    expect(rozet(d)?.passiveLevel).toBeNull();
    expect(rozet(d)?.passiveName).toBe(PASIF_ADI);

    // adet 0 kopya (satılmış/yakılmış) da uyku; ad yine gelir.
    const u2 = await kullanici();
    await setKur(u2);
    await kopya(u2, PASIF, 9, 0);
    await pasifSec(u2, PASIF);
    const d2 = await getBadgeStatus(u2);
    expect(rozet(d2)?.passiveState).toBe('DORMANT');
    expect(rozet(d2)?.passiveName).toBe(PASIF_ADI);
  }, 30000);

  it('R3 katalogda olmayan kod: passiveName null, displayName eski geri düşüşle', async () => {
    const u = await kullanici();
    await setKur(u);
    await pasifSec(u, KATALOGDA_YOK);
    const d = await getBadgeStatus(u);
    expect(d.activeBadge).not.toBeNull(); // vakum
    expect(rozet(d)).toHaveProperty('passiveName', null);
    expect(rozet(d)?.itemCode).toBe(KATALOGDA_YOK);
    expect(rozet(d)?.displayName).toBe(`${KATALOGDA_YOK} Badge`);
  }, 30000);

  it('R4 eski alanlar aynen + yalnız passiveName eklendi', async () => {
    const u = await kullanici();
    await setKur(u);
    await kopya(u, PASIF, 4);
    await pasifSec(u, PASIF);
    const d = await getBadgeStatus(u);
    const b = rozet(d) as Record<string, unknown>;
    expect(Object.keys(b).sort()).toEqual([...ESKI_ALANLAR, 'passiveName'].sort());
    expect(b.setId).toBe('LFA_CORE_SET');
    expect(b.itemCode).toBe(PASIF);
    expect(b.displayName).toBe(`${PASIF_ADI} Badge`);
    expect(b.description).toBe('Paragon 1006 — Frame Level 1');
    expect(b.passives).toEqual({}); // blueprint'siz kod → stat yok
    expect(d.setComplete).toBe(true);
    expect(d.equippedCount).toBe(3);
    expect(d.requiredCount).toBe(3);
    expect(Object.keys(d).sort()).toEqual(['activeBadge', 'equippedCount', 'requiredCount', 'setComplete', 'setItems']);
  }, 30000);

  it('R5 set tamam değilse activeBadge null', async () => {
    const u = await kullanici();
    await setKur(u, 2);
    await pasifSec(u, PASIF);
    const d = await getBadgeStatus(u);
    expect(d.setComplete).toBe(false);
    expect(d.activeBadge).toBeNull();
  }, 30000);

  it('R6 HTTP kontrolcüsü passiveName geçirir', async () => {
    const u = await kullanici();
    await setKur(u);
    await pasifSec(u, PASIF); // uyuyan pasif
    let govde: { data: { activeBadge: Record<string, unknown> | null } } | undefined;
    const res = {
      json(b: typeof govde) {
        govde = b;
        return this;
      },
    };
    const next = jest.fn();
    await getBadgeStatusHandler({ user: { uid: u } } as never, res as never, next);
    expect(next).not.toHaveBeenCalled();
    expect(govde?.data.activeBadge?.passiveName).toBe(PASIF_ADI);
    expect(govde?.data.activeBadge?.passiveState).toBe('DORMANT');
    expect(Array.isArray(govde?.data.activeBadge?.passives)).toBe(true); // eski dönüşüm aynen
  }, 30000);

  it('R7 vitrin rozeti aynı alanı taşır', async () => {
    const u = await kullanici();
    await setKur(u);
    await kopya(u, PASIF, 2);
    await pasifSec(u, PASIF);
    const v = await getShowcase(u);
    expect((v.badge as Record<string, unknown>).passiveName).toBe(PASIF_ADI);
  }, 30000);
});
