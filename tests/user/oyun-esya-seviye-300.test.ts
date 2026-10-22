/**
 * OYUN EŞYA LİSTESİ SATIR SEVİYESİ — KARAR 106 K2 · Blok 300 · gerçek DB
 *
 * Ölçülen eksik (Mimari 298 §2 "Uçlar"): `GET /users/:id/items/game/:gameSlug`
 * sahip olunan eşyaları `{id, name, description, imageUrl, metadata, itemCode,
 * categoryId, availableQuantity, equippedCount}` ile veriyordu; `level` yoktu.
 * `UserItem` `@@unique([userId, itemId, level])` ⇒ aynı `itemCode` farklı
 * seviyede AYRI SATIRDIR; RN Classic LFA'nın "sahip ama kuşanılmamış" kartı
 * seviyeyi bu uçtan okuyamıyordu (kuşanılı uç `level` taşır, bu uç taşımıyordu).
 *
 * Sözleşme (add-only):
 *   L1 kuşanılmamış satırda `level` = DB `UserItem.level` (null DEĞİL, uydurma değil)
 *   L2 aynı kod iki seviyede iki satır; her satır KENDİ seviyesini taşır (id ↔ level)
 *   L3 seviye 0 satırı `0` döner (sayı; null/undefined değil)
 *   L4 kuşanılı satır da `level` taşır ve kuşanılı uçla AYNI değeri verir
 *   L5 eski dokuz alan aynen + yalnız `level` eklendi (anahtar kümesi birebir)
 *   L6 HTTP kontrolcüsü `{ data: [...] }` içinde `level`i geçirir
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import {
  getUserGameItems,
  getEquippedGameItems,
} from '../../src/features/user/item/user.item.service';
import { getUserGameItemsHandler } from '../../src/features/user/item/user.item.controller';

const OYUN = 'lfa-300';
const ESKI_ALANLAR = [
  'id',
  'name',
  'description',
  'imageUrl',
  'metadata',
  'itemCode',
  'categoryId',
  'availableQuantity',
  'equippedCount',
];

let userId = '';
let apsL0 = '';
let apsL12 = '';
let fireL7 = '';
let omegaL3Kusanili = '';
let ateskodId = '';

beforeAll(async () => {
  await resetDatabase();

  const user = await prisma.user.create({
    data: {
      id: 'seviye-300-user',
      email: 'seviye300@cryptohighway.test',
      username: 'seviye300',
      provider: 'password',
      platform: 'IOS',
      identities: {},
      status: 'ACTIVE',
    },
  });
  userId = user.id;

  const game = await prisma.game.create({
    data: {
      name: 'Laser Focus Again 300',
      description: 'test',
      status: 'ACTIVE',
      icon: '',
      gameCode: 'LFA_300',
      slug: OYUN,
    },
  });

  const esya = (itemCode: string, name: string) =>
    prisma.item.create({
      data: {
        itemCode,
        name,
        imageUrl: 'https://placehold.co/200x200?text=300',
        description: `${name} — Blok 300 test eşyası`,
        status: 'ACTIVE',
        gameId: game.id,
        metadata: { blok: 300 },
      },
    });
  const aps = await esya('APS_MASTER', 'APS Master');
  const fire = await esya('FIRE_MASTER', 'Fire Master');
  const omega = await esya('OMEGATSU_MASTER', 'Omegatsu Master');
  ateskodId = fire.id;

  apsL0 = (await prisma.userItem.create({ data: { userId, itemId: aps.id, quantity: 1, level: 0 } })).id;
  apsL12 = (await prisma.userItem.create({ data: { userId, itemId: aps.id, quantity: 2, level: 12 } })).id;
  fireL7 = (await prisma.userItem.create({ data: { userId, itemId: fire.id, quantity: 1, level: 7 } })).id;
  omegaL3Kusanili = (
    await prisma.userItem.create({ data: { userId, itemId: omega.id, quantity: 1, level: 3 } })
  ).id;
  await prisma.userItemEquipment.create({
    data: { userId, userItemId: omegaL3Kusanili, gameSlug: OYUN, slot: 1 },
  });
}, 90000);

afterAll(async () => {
  await prisma.$disconnect();
});

const satir = async (id: string) => {
  const rows = await getUserGameItems(userId, OYUN, 'en');
  const r = rows.find(x => x.id === id);
  expect(r).toBeDefined(); // vakum: satır gerçekten listede
  return r as unknown as Record<string, unknown>;
};

describe('Blok 300 · oyun eşya listesi satır seviyesi (add-only)', () => {
  it('L1 kuşanılmamış satırda level = DB UserItem.level (7)', async () => {
    const r = await satir(fireL7);
    expect(r.equippedCount).toBe(0);
    expect(r.level).toBe(7);
    const db = await prisma.userItem.findUniqueOrThrow({ where: { id: fireL7 }, select: { level: true } });
    expect(r.level).toBe(db.level);
  });

  it('L2 aynı kod iki seviyede iki satır; her satır kendi seviyesini taşır', async () => {
    const rows = await getUserGameItems(userId, OYUN, 'en');
    const aps = rows.filter(x => x.itemCode === 'APS_MASTER') as unknown as Array<Record<string, unknown>>;
    expect(aps).toHaveLength(2);
    const harita = new Map(aps.map(x => [x.id, x.level]));
    expect(harita.get(apsL0)).toBe(0);
    expect(harita.get(apsL12)).toBe(12);
  });

  it('L3 seviye 0 satırı sayı 0 döner (null/undefined değil)', async () => {
    const r = await satir(apsL0);
    expect(r).toHaveProperty('level');
    expect(typeof r.level).toBe('number');
    expect(r.level).toBe(0);
  });

  it('L4 kuşanılı satır da level taşır; kuşanılı uçla aynı değer', async () => {
    const r = await satir(omegaL3Kusanili);
    expect(r.equippedCount).toBe(1);
    expect(r.level).toBe(3);
    const kusanili = await getEquippedGameItems(userId, OYUN);
    const k = kusanili.find(x => x.id === omegaL3Kusanili);
    expect(k).toBeDefined();
    expect(k!.level).toBe(r.level);
  });

  it('L5 eski dokuz alan aynen, yalnız level eklendi', async () => {
    const r = await satir(fireL7);
    expect(Object.keys(r).sort()).toEqual([...ESKI_ALANLAR, 'level'].sort());
    expect(r.name).toBe('Fire Master');
    expect(r.itemCode).toBe('FIRE_MASTER');
    expect(r.description).toBe('Fire Master — Blok 300 test eşyası');
    expect(r.imageUrl).toBe('https://placehold.co/200x200?text=300');
    expect(r.metadata).toEqual({ blok: 300 });
    expect(r.categoryId).toBeNull();
    expect(r.availableQuantity).toBe(1);
    expect(r.equippedCount).toBe(0);
    expect(ateskodId).not.toBe('');
  });

  it('L6 HTTP kontrolcüsü data[] içinde level geçirir', async () => {
    let govde: { data: Array<Record<string, unknown>> } | undefined;
    let durum = 0;
    const res = {
      status(k: number) {
        durum = k;
        return this;
      },
      json(b: { data: Array<Record<string, unknown>> }) {
        govde = b;
        return this;
      },
    };
    const next = jest.fn();
    await getUserGameItemsHandler(
      { params: { id: userId, gameSlug: OYUN }, locale: 'en' } as never,
      res as never,
      next,
    );
    expect(next).not.toHaveBeenCalled();
    expect(durum).toBe(200);
    const satirlar = govde!.data;
    expect(satirlar).toHaveLength(4);
    const seviyeler = Object.fromEntries(satirlar.map(x => [x.id as string, x.level]));
    expect(seviyeler).toEqual({ [apsL0]: 0, [apsL12]: 12, [fireL7]: 7, [omegaL3Kusanili]: 3 });
  });
});
