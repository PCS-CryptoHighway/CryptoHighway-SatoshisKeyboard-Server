/**
 * SEFER · YOLDAKİ PARÇA OYUNDAN ÇIKAMAZ — Blok 410b (DERSLER KARAR 126 b, 2026-10-23).
 *
 * Ölçüm 411 S1 (`OLCUM-411-KAZANIM-IZI-2026-10-23.md`): seferdeki kazanılmış teçhizat `transferUserItem` ile başka
 * oyuncuya geçti (A'nın adedi 0) ve `seferTopla` yine 1.100.000 P1X ödedi. Sefer kilidi yalnız equip yolundaydı;
 * «feragat» bir sözdü. KARAR 126 (b): seferdeki satır adedi azaltan her geçitte reddedilir (`SEFER_ACIK`) ve
 * `seferTopla` satır oyuncuda değilse ya da adedi < 1 ise ÖDEMEZ. Oran · formül değişmez; göç yok.
 *
 *  A1 transfer (hediye · takas · pazar teslimi geçidi) → SEFER_ACIK, adet yerinde
 *  A2 SK hediye (`hediyeGonder`, ayrı düşüm yolu) → SEFER_ACIK
 *  A3 ilan rezervasyonu: pazar ilanı (`createMarketDeployment` SELL) → SEFER_ACIK, rezervasyon yok
 *  A4 ilan rezervasyonu: eski vitrin (`reserveUserItemReservation`) → SEFER_ACIK
 *  A5 feda / yakma (`burnItem`) → SEFER_ACIK, satır silinmez (silinseydi Cascade seferi de silerdi)
 *  A6 tüketim (`consumeUserItemByCode`) → SEFER_ACIK (125 öncesi açılmış consumable seferi)
 *  A7 `seferTopla`: satır adedi 0 ise ÖDEMEZ (bakiye aynı), sefer kapanır, slot boşalır
 *  A8 GERİ TEPME YOK: sefer toplanınca aynı satır yeniden aktarılabilir; seferde olmayan satır baştan serbest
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
jest.mock('../../src/features/marketplace/deployment/market.deployment.queue', () => ({
  MARKET_ORDER_QUEUE_NAME: 'market-order-queue',
  marketOrderQueue: { add: jest.fn().mockResolvedValue(undefined) },
}));
jest.mock('../../src/core/config/redis', () => ({
  __esModule: true,
  default: { get: jest.fn(), set: jest.fn(), del: jest.fn(), isOpen: false },
  redisOptions: { url: 'redis://localhost:6379' },
  publisher: { publish: jest.fn().mockResolvedValue(1), setEx: jest.fn().mockResolvedValue('OK') },
  subscriber: { subscribe: jest.fn(), unsubscribe: jest.fn(), isOpen: false },
}));
jest.mock('../../src/features/notification/notification.queue', () => ({
  NOTIFICATION_QUEUE_NAME: 'notification-event-queue',
  notificationQueue: { add: jest.fn().mockResolvedValue(undefined) },
  sendNotificationEvent: jest.fn().mockResolvedValue(undefined),
  sendNotificationEventBulk: jest.fn().mockResolvedValue(undefined),
}));

import prisma from '../../src/core/config/db';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { seferGonder, seferTopla } from '../../src/features/sefer/sefer.service';
import {
  consumeUserItemByCode,
  reserveUserItemReservation,
  transferUserItem,
} from '../../src/features/user/item/user.item.service';
import { createMarketDeployment } from '../../src/features/marketplace/deployment/market.deployment.service';
import { __test_burnItem } from '../../src/features/refinement/refinement.service';
import { hediyeGonder } from '../../src/features/sk-buyume/hediye.service';

const T = Date.now();
const kullanicilar: string[] = [];
const itemler: string[] = [];
let OYUN = '';

async function oyuncu(ek: string): Promise<string> {
  const id = `s41b${ek}${T}`.slice(0, 20);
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

/** Kazanılmış teçhizat (APS_MASTER benzeri: oyunu olan, consumable olmayan) — seferde. */
async function seferdekiTechizat(ek: string) {
  const u = await oyuncu(ek);
  const item = await prisma.item.create({
    data: { name: `t41b${ek}${T}`, itemCode: `SEFER41B_${ek}_${T}`, gameId: OYUN, description: 'sefer 410b', imageUrl: '', status: 'ACTIVE' },
  });
  itemler.push(item.id);
  const row = await prisma.userItem.create({
    data: { userId: u, itemId: item.id, level: 0, quantity: 1, origin: 'EARNED', acquisition: 'EARNED_DROP' },
  });
  const s = await seferGonder(u, row.id, 4);
  return { u, item, row, seferId: s.seferId };
}

const adet = async (id: string) => (await prisma.userItem.findUnique({ where: { id } }))?.quantity;
const bakiye = async (u: string) => (await prisma.memoryCore.findUnique({ where: { userId: u } }))?.p1xBalance.toString();

beforeAll(async () => {
  const oyun = await prisma.game.create({
    data: { name: `g41b${T}`, slug: `g41b${T}`, description: 'sefer 410b', status: 'ACTIVE', icon: '', gameCode: `G41B${T}` },
  });
  OYUN = oyun.id;
});

afterAll(async () => {
  await prisma.marketItemReservation.deleteMany({ where: { userId: { in: kullanicilar } } });
  await prisma.storeItem.deleteMany({ where: { sellerId: { in: kullanicilar } } });
  await prisma.marketDeployment.deleteMany({ where: { userId: { in: kullanicilar } } });
  await prisma.skGift.deleteMany({ where: { fromId: { in: kullanicilar } } });
  await prisma.sefer.deleteMany({ where: { userId: { in: kullanicilar } } });
  await prisma.userItem.deleteMany({ where: { userId: { in: kullanicilar } } });
  await prisma.techNetwork.deleteMany({ where: { baseItemId: { in: itemler } } });
  await prisma.item.deleteMany({ where: { id: { in: itemler } } });
  await prisma.game.deleteMany({ where: { id: OYUN } });
  await prisma.$disconnect();
});

describe('Blok 410b · yoldaki parça oyundan çıkamaz (KARAR 126 b)', () => {
  it('A1 transfer geçidi → SEFER_ACIK, adet yerinde', async () => {
    const { item, row } = await seferdekiTechizat('t');
    const b = await oyuncu('tb');
    await expect(
      prisma.$transaction((tx) => transferUserItem(tx as never, { fromUserItemId: row.id, toUserId: b, itemId: item.id, quantity: 1 })),
    ).rejects.toMatchObject({ code: 'SEFER_ACIK' });
    expect(await adet(row.id)).toBe(1);
  });

  it('A2 SK hediye → SEFER_ACIK', async () => {
    const { u, item, row } = await seferdekiTechizat('h');
    const b = await oyuncu('hb');
    // Arkadaşlık kapısı satırdan ÖNCE durur (`arkadasVeEngelsiz`) → iki yönlü arkadaşlık kurulur (sk-buyume emsali).
    await prisma.friend.createMany({ data: [{ ownerId: u, friendId: b }, { ownerId: b, friendId: u }], skipDuplicates: true });
    await expect(hediyeGonder(u, { toUserId: b, itemCode: item.itemCode, qty: 1 })).rejects.toMatchObject({ code: 'SEFER_ACIK' });
    expect(await adet(row.id)).toBe(1);
  });

  it('A3 pazar ilanı (SELL) → SEFER_ACIK, rezervasyon yok', async () => {
    const { u, item, row } = await seferdekiTechizat('m');
    const pair = await prisma.techNetwork.create({ data: { baseItemId: item.id, quoteAsset: 'P1X', status: 'ACTIVE', minQuantity: 1 } });
    await expect(
      createMarketDeployment({ userId: u, techNetworkId: pair.id, side: 'SELL', type: 'LIMIT', price: '5', quantity: 1 } as never),
    ).rejects.toMatchObject({ code: 'SEFER_ACIK' });
    expect(await prisma.marketItemReservation.count({ where: { userItemId: row.id } })).toBe(0);
  });

  it('A4 eski vitrin rezervasyonu → SEFER_ACIK', async () => {
    const { u, item, row } = await seferdekiTechizat('r');
    // Gerçek vitrin satırı (FK) — sahte kimlik rezervasyonu FK'de düşürür ve kapıyı ölçmez.
    const st = await prisma.storeItem.create({
      data: { userItemId: row.id, sellerId: u, currency: 'GOLD', price: 5, quantity: 1, itemId: item.id, name: item.name, description: 'sefer 410b', imageUrl: '' },
    });
    await expect(
      prisma.$transaction((tx) => reserveUserItemReservation(tx as never, { userItemId: row.id, storeItemId: st.id, quantity: 1 })),
    ).rejects.toMatchObject({ code: 'SEFER_ACIK' });
    expect(await prisma.userItemReservation.count({ where: { userItemId: row.id } })).toBe(0);
  });

  it('A5 feda / yakma → SEFER_ACIK, satır ve sefer yerinde', async () => {
    const { u, row, seferId } = await seferdekiTechizat('b');
    await expect(prisma.$transaction((tx) => __test_burnItem(tx, row.id, 1, u))).rejects.toMatchObject({ code: 'SEFER_ACIK' });
    expect(await adet(row.id)).toBe(1);
    expect(await prisma.sefer.count({ where: { id: seferId } })).toBe(1);
  });

  it('A6 tüketim → SEFER_ACIK (125 öncesi açılmış consumable seferi)', async () => {
    const u = await oyuncu('c');
    const gold = await prisma.item.upsert({
      where: { itemCode: 'GOLD' },
      create: { itemCode: 'GOLD', name: 'GOLD', description: 'sefer 410b', imageUrl: '', status: 'ACTIVE', consumable: true },
      update: {},
    });
    const row = await prisma.userItem.create({ data: { userId: u, itemId: gold.id, level: 0, quantity: 5, acquisition: 'EARNED_DROP' } });
    // 125 kapısı yeni consumable seferini açtırmaz; eski (üretimde ölçülmemiş) açık sefer doğrudan yazılır.
    await prisma.sefer.create({
      data: { userId: u, userItemId: row.id, saat: 4, donus: new Date(Date.now() + 4 * 3600_000), kirilim: {}, acikAnahtar: row.id },
    });
    await expect(prisma.$transaction((tx) => consumeUserItemByCode(tx as never, u, 'GOLD', 1))).rejects.toMatchObject({ code: 'SEFER_ACIK' });
    expect(await adet(row.id)).toBe(5);
  });

  it('A7 seferTopla: satır adedi 0 → ÖDEMEZ, sefer kapanır', async () => {
    const { u, row, seferId } = await seferdekiTechizat('p');
    // Sefer kapısının görmediği bir yol (ör. sistem iadesi) satırı boşaltmış olsun.
    await prisma.userItem.update({ where: { id: row.id }, data: { quantity: 0 } });
    const once = await bakiye(u);
    const s = await prisma.sefer.findUniqueOrThrow({ where: { id: seferId } });
    const sonuc = await seferTopla(u, seferId, new Date(s.donus.getTime() + 1000));
    expect(sonuc.odenenP1x).toBe(0);
    expect(sonuc.toplandi).toBe(false);
    expect(await bakiye(u)).toBe(once);
    const sonra = await prisma.sefer.findUniqueOrThrow({ where: { id: seferId } });
    expect(sonra.claimedAt).not.toBeNull();
    expect(sonra.acikAnahtar).toBeNull();
  });

  it('A8 geri tepme yok: toplanınca aynı satır yeniden aktarılır', async () => {
    const { u, item, row, seferId } = await seferdekiTechizat('g');
    const s = await prisma.sefer.findUniqueOrThrow({ where: { id: seferId } });
    const once = BigInt((await bakiye(u)) ?? '0');
    const topla = await seferTopla(u, seferId, new Date(s.donus.getTime() + 1000));
    expect(topla.toplandi).toBe(true);
    expect(BigInt((await bakiye(u)) ?? '0') - once).toBe(BigInt(topla.odenenP1x));
    const b = await oyuncu('gb');
    await prisma.$transaction((tx) => transferUserItem(tx as never, { fromUserItemId: row.id, toUserId: b, itemId: item.id, quantity: 1 }));
    expect(await adet(row.id)).toBe(0);
  });
});
