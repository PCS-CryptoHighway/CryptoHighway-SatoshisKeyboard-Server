/**
 * PAKET SATIRINDA EŞYA ADI — KARAR 105 (c) · Blok 290 (L1) · gerçek DB
 *
 * Ölçülen kusur (Denetim 287 §B-2): `GET /purchases/packs/catalog` ve founder
 * teklifi `itemsJson` satırında yalnız `{itemCode, quantity, level}` gönderiyordu;
 * istemci adı koddan üretiyordu → "Itm 001", "Refinement Boost Scroll".
 *
 * Sözleşme (add-only):
 *   P1 katalog `itemsJson[i].name` = DB `Item.name` (eski alanlar bayt bayt aynı)
 *   P2 katalogda karşılığı olmayan kod → `name: null` (istemci `name ?? itemCode`;
 *      sunucu ad UYDURMAZ)
 *   P3 paketin üst düzey alanları değişmedi (select + `owned`)
 *   P4 founder teklifi `pack.items[i].name` aynı kaynaktan
 *   P5 rozet `activeBadge.displayName` = `Item.name + " Badge"` (koddan değil)
 */
jest.mock('../../src/features/v3-badge/badge.service', () => {
  const gercek = jest.requireActual('../../src/features/v3-badge/badge.service');
  return { ...gercek, getBadgeSlot: jest.fn() };
});

import request from 'supertest';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import app from '../../src/app';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';
import { purchaseSeed } from './seed/purchase.start';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import { getFounderOffer } from '../../src/features/store-offer/store-offer.service';
import { getBadgeSlot } from '../../src/features/v3-badge/badge.service';
import { getBadgeStatus } from '../../src/features/lfa/badge/badge.service';

const PACK_KEY = 'test_ad_290';
const KOD_YOK = 'ITM_290_KATALOGDA_YOK';
const ESYALAR = [
  { itemCode: 'AD290_BLADE', name: 'Chaos Blade 290' },
  { itemCode: 'AD290_SCROLL', name: 'Boost Scroll 290' },
  { itemCode: 'AD290_MASTER', name: 'Omegatsu Master 290' },
];
const ITEMS_JSON = [
  { itemCode: 'AD290_BLADE', quantity: 1, level: 0 },
  { itemCode: 'AD290_SCROLL', quantity: 3, level: 0 },
  { itemCode: KOD_YOK, quantity: 2, level: 0 },
];

let token = '';
let founderUser = '';

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await purchaseSeed();
  const kim = await signInTestUser('user@cryptohighway.com', 'Test1234!');
  token = kim.idToken;
  founderUser = kim.localId;

  for (const e of ESYALAR) {
    await prisma.item.upsert({
      where: { itemCode: e.itemCode },
      update: { name: e.name },
      create: {
        ...e,
        imageUrl: 'https://placehold.co/200x200?text=290',
        description: 'Blok 290 test eşyası',
        status: 'ACTIVE',
      },
    });
  }

  await prisma.packDefinition.upsert({
    where: { key: PACK_KEY },
    update: { active: true, itemsJson: ITEMS_JSON },
    create: {
      key: PACK_KEY,
      name: 'Ad 290 Test Pack',
      appleProductId: 'com.cryptohighway.test.pack.ad290',
      googleProductId: 'com.cryptohighway.test.pack.ad290',
      active: true,
      gold: 100,
      itemsJson: ITEMS_JSON,
      priceUsd: 2.99,
    },
  });
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

type Satir = { itemCode: string; quantity: number; level: number; name?: string | null };
type Paket = Record<string, unknown> & { key: string; itemsJson: Satir[] };

const katalogPaketi = async (): Promise<Paket> => {
  const res = await request(app).get('/purchases/packs/catalog').set('Authorization', `Bearer ${token}`);
  expect(res.status).toBe(200);
  const p = (res.body.data as Paket[]).find(x => x.key === PACK_KEY);
  expect(p).toBeDefined();
  return p as Paket;
};

describe('KARAR 105 (c) · paket satırında eşya adı', () => {
  it('P1 katalog itemsJson[i].name = DB Item.name; eski alanlar aynen', async () => {
    const p = await katalogPaketi();
    expect(p.itemsJson.slice(0, 2)).toEqual([
      { itemCode: 'AD290_BLADE', quantity: 1, level: 0, name: 'Chaos Blade 290' },
      { itemCode: 'AD290_SCROLL', quantity: 3, level: 0, name: 'Boost Scroll 290' },
    ]);
  });

  it('P2 katalogda olmayan kod → name null (ad uydurulmaz), eski alanlar aynen', async () => {
    const p = await katalogPaketi();
    expect(p.itemsJson[2]).toEqual({ itemCode: KOD_YOK, quantity: 2, level: 0, name: null });
  });

  it('P3 üst düzey alanlar değişmedi (select + owned)', async () => {
    const p = await katalogPaketi();
    expect(Object.keys(p).sort()).toEqual(
      ['key', 'appleProductId', 'googleProductId', 'name', 'description', 'gold', 'itemsJson',
        'founderWindowHours', 'owned'].sort(),
    );
    expect(p.name).toBe('Ad 290 Test Pack');
  });

  it('P4 founder teklifi pack.items[i].name aynı kaynaktan', async () => {
    await prisma.packDefinition.upsert({
      where: { key: 'genesis_founder' },
      update: { active: true, itemsJson: ITEMS_JSON, founderWindowHours: null },
      create: {
        key: 'genesis_founder',
        appleProductId: 'com.cryptohighway.pack.founder',
        googleProductId: 'com.cryptohighway.pack.founder',
        name: 'Genesis Founder Pack',
        gold: 5000,
        priceUsd: 4.99,
        active: true,
        founderWindowHours: null,
        itemsJson: ITEMS_JSON,
      },
    });
    await prisma.featureFlag.upsert({
      where: { key: 'OFFERS_ENABLED' },
      update: { enabled: true, rolloutPercent: 100 },
      create: { key: 'OFFERS_ENABLED', enabled: true, rolloutPercent: 100 },
    });
    await redisClient.del('feature-flags:all').catch(() => undefined);
    const offer = await getFounderOffer(founderUser);
    expect(offer.available).toBe(true);
    expect(offer.pack?.items).toEqual([
      { itemCode: 'AD290_BLADE', quantity: 1, level: 0, name: 'Chaos Blade 290' },
      { itemCode: 'AD290_SCROLL', quantity: 3, level: 0, name: 'Boost Scroll 290' },
      { itemCode: KOD_YOK, quantity: 2, level: 0, name: null },
    ]);
  });

  it('P5 rozet displayName = Item.name + " Badge" (koddan değil)', async () => {
    (getBadgeSlot as jest.Mock).mockResolvedValue({
      slot: 1, gameSlug: 'lfa-core', setComplete: true, paragon: 1030, frameLevel: 1,
      equippedItems: [], availablePassives: [], selectedPassive: 'AD290_MASTER',
      passives: {}, passiveLevel: 10, passiveState: 'ACTIVE',
    });
    const durum = await getBadgeStatus(founderUser);
    expect(durum.activeBadge?.displayName).toBe('Omegatsu Master 290 Badge');
    expect(durum.activeBadge?.itemCode).toBe('AD290_MASTER');
  });
});
