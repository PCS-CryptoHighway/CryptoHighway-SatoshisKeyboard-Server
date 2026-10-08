/**
 * SK EŞYA KİLİDİ + DOĞRU SK EŞYA DTO'SU — GERÇEK DB (S2-k, 2026-10-02)
 * Denetim `DENETIM-EKSILTME-2026-10-01.json` › S2-k (4) (5); prototip
 * `screens/Inventory.tsx` ("Standard and unconverted items … can't be sold" ·
 * "Trial keyboards can't be forged or traded" · klavye başlığı `tierName +plus`,
 * kozmetik `def.name` + nadirlik + "No. serial").
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  T1 — `transferUserItem` (hediye · takas · user store · v3-exchange'in ORTAK
 *       geçidi) SK klavye, deneme klavye ve Master'ı 409
 *       `SK_ITEM_NOT_TRANSFERABLE` ile reddeder; hiçbir şey kımıldamaz
 *       (`UserItem` adedi, `SkKeyboard.userId`).
 *  T2 — Yollar gerçekten o geçitten geçer: CH hediyesi (`sendGift`) gerçek
 *       çağrıyla 409, aynı yol sıradan eşyada açık (vakum); takas · user store ·
 *       v3-exchange kaynaklarında aktarım tek çağrı `transferUserItem(`.
 *  T3 — SK'nin kendi hediyesi (`/sk/gift`, emaneti kendi yazar) de 409.
 *  K1 — DERSLER KARAR 46: `SK_COSMETIC` aynı kilitte. Kazanılmış (`EARNED`)
 *       kozmetik `transferUserItem` · CH hediyesi · SK hediyesi yollarında 409;
 *       kozmetiğin kimliği (`cosmeticVariant`) ve adedi göndericide kalır,
 *       alıcıda satır doğmaz. Hata gövdesi EN + TR metni taşır.
 *  K2 — İlan noktaları (user store `createStoreItem` · v3-exchange
 *       `listObject`) aynı kapıyı ERKEN cevap olarak sorar: kozmetik ve
 *       klavye 409, ilan satırı yazılmaz; marketplace ilanı kaynakta aynı
 *       kapıyı çağırır (SK eşyası `level` = seri no ≥ 1 olduğundan o yolun
 *       `level: 0` süzgecine gerçek çağrıyla ulaşılamaz).
 *  E1 — CH envanter listesi SK satırlarında GERÇEK sayı: kademe/+ `SkKeyboard`dan
 *       (seri no DEĞİL), ad gerçek ("Satoshi's Keyboard Paragon +3"), Master
 *       ayrı tür, H2O birimiyle (centi değil), kozmetik adı + nadirlik; SK
 *       olmayan satırda alan YOK. Detay ucu aynı alanı taşır (ikiz ekran).
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { sendGift } from '../../src/features/gift/gift.service';
import { createStoreItem } from '../../src/features/store/item/store.item.service';
import { listObject } from '../../src/features/v3-exchange/exchange.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { SK_CUZDAN_BAYRAGI } from '../../src/features/sk/sk.kimlikli.route';
import { hediyeGonder } from '../../src/features/sk-buyume/hediye.service';
import { SK_AKTARILAMAZ_KODLAR, SK_AKTARIM_METNI, SK_AKTARIM_METNI_TR } from '../../src/features/sk-klavye/aktarim.rules';
import { klavyeYarat } from '../../src/features/sk-klavye/klavye.service';
import {
  addUserItemByCode,
  getUserItemById,
  getUserItems,
  transferUserItem,
} from '../../src/features/user/item/user.item.service';
import { createMockIdToken } from '../../src/test-support/firebase-auth.mock';
import { seedCategories, seedGames, seedItems, seedMasterItems } from '../../src/seed/start';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';

const A = 'sk_kilit_gonderen_0000000001';
const B = 'sk_kilit_alici_000000000001';
const KOD = 'SKT_KILIT_SIRADAN';
const KOK = join(__dirname, '../..');
const epostaOf = (uid: string) => `${uid.replace(/_/g, '.')}@test.local`;

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100, payload: null as never },
    create: { key, enabled, rolloutPercent: 100, description: 'test', payload: null as never },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* cache soft-dep */ }
}

async function kullanici(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id.slice(0, 20),
      email: epostaOf(id),
      identities: { email: [epostaOf(id)] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
      birthDate: new Date('1990-01-01'),
    },
  });
}

async function bagla(uid: string) {
  const r = await request(app)
    .post('/sk/wallet/link')
    .set('Authorization', `Bearer ${createMockIdToken(uid, epostaOf(uid), true, 'apple.com')}`)
    .send({ provider: 'APPLE' });
  expect(r.status).toBe(201);
}

type Satir = { id: string; itemCode: string; level?: number; quantity: number; name: string; sk?: Record<string, unknown> };
async function envanter(uid: string): Promise<Satir[]> {
  return ((await getUserItems({ query: { limit: 100 } } as never, uid)) as { data: Satir[] }).data;
}

async function skSatiri(uid: string, kind: 'KEYBOARD' | 'MASTER') {
  const k = await prisma.skKeyboard.findFirstOrThrow({ where: { userId: uid, kind, trialEndsAt: null }, orderBy: { serial: 'asc' } });
  const ui = await prisma.userItem.findUniqueOrThrow({ where: { id: k.userItemId } });
  return { k, ui };
}

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await resetDatabase();
  await seed();
  await seedGames();
  await seedCategories();
  await seedItems();
  await seedMasterItems();
  await prisma.item.upsert({
    where: { itemCode: KOD },
    update: {},
    create: { itemCode: KOD, name: 'Kilit Sıradan', description: 'S2-k fixture', imageUrl: 'https://example.invalid/k.png', status: 'ACTIVE' } as never,
  });
  for (const id of [A, B]) await kullanici(id);
  await bayrak(SK_KAPI_BAYRAGI, true);
  await bayrak(SK_CUZDAN_BAYRAGI, true);
  for (const id of [A, B]) await bagla(id);
  await prisma.friend.create({ data: { ownerId: A, friendId: B } as never });
  await prisma.friend.create({ data: { ownerId: B, friendId: A } as never });
}, 120_000);

afterAll(async () => {
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('SK eşya aktarım kilidi', () => {
  it('T1 · transferUserItem: klavye · deneme · Master 409 SK_ITEM_NOT_TRANSFERABLE, hiçbir şey kımıldamaz', async () => {
    expect([...SK_AKTARILAMAZ_KODLAR].sort()).toEqual(['SK_COSMETIC', 'SK_KEYBOARD', 'SK_MASTER']);
    const deneme = await prisma.$transaction((tx) =>
      klavyeYarat(tx, A, {
        kind: 'KEYBOARD', tier: 'paragon', plus: 30, trialEndsAt: new Date(Date.now() + 3_600_000),
        origin: 'EARNED', acquisition: 'UNKNOWN', sourceLabel: 'test trial',
      }),
    );
    const adaylar = [await skSatiri(A, 'KEYBOARD'), await skSatiri(A, 'MASTER'), {
      k: await prisma.skKeyboard.findUniqueOrThrow({ where: { id: deneme.id } }),
      ui: await prisma.userItem.findUniqueOrThrow({ where: { id: deneme.userItemId } }),
    }];
    for (const { k, ui } of adaylar) {
      expect(ui.origin).toBe('EARNED'); // kökeni kazanılmış — eski PURCHASE kapısı bunları DURDURMUYORDU
      const aliciOnce = await prisma.userItem.findMany({ where: { userId: B, itemId: ui.itemId }, select: { id: true, level: true, quantity: true } });
      await expect(
        prisma.$transaction((tx) => transferUserItem(tx, { fromUserItemId: ui.id, toUserId: B, itemId: ui.itemId, quantity: 1 })),
      ).rejects.toMatchObject({ statusCode: 409, code: 'SK_ITEM_NOT_TRANSFERABLE' });
      expect((await prisma.userItem.findUniqueOrThrow({ where: { id: ui.id } })).quantity).toBe(1);
      expect((await prisma.skKeyboard.findUniqueOrThrow({ where: { id: k.id } })).userId).toBe(A);
      expect(await prisma.userItem.findMany({ where: { userId: B, itemId: ui.itemId }, select: { id: true, level: true, quantity: true } })).toEqual(aliciOnce);
    }
  });

  it('T2 · CH hediyesi gerçek çağrıyla 409; aynı yol sıradan eşyada açık; takas · store · exchange aynı geçitten', async () => {
    const { ui } = await skSatiri(A, 'KEYBOARD');
    await expect(sendGift({ fromUserId: A, toUserId: B, userItemId: ui.id, quantity: 1 })).rejects.toMatchObject({
      statusCode: 409,
      code: 'SK_ITEM_NOT_TRANSFERABLE',
    });
    // Vakum: yol gerçekten açık — sıradan, kazanılmış eşya geçer.
    const siradan = await prisma.$transaction((tx) => addUserItemByCode(tx, A, KOD, 1, 0, 'EARNED', 'UNKNOWN'));
    await expect(sendGift({ fromUserId: A, toUserId: B, userItemId: siradan.id, quantity: 1 })).resolves.toMatchObject({ toUserId: B });

    // Takas (kabul), user store (satış), v3-exchange (satış): eşya YALNIZ ortak geçitten taşınır.
    for (const dosya of ['barter/barter.service.ts', 'user/store/user.store.service.ts', 'v3-exchange/exchange.service.ts', 'gift/gift.service.ts']) {
      const kaynak = readFileSync(join(KOK, 'src/features', dosya), 'utf8');
      expect([dosya, (kaynak.match(/await transferUserItem\(tx,/g) ?? []).length]).toEqual([dosya, 1]);
      expect([dosya, /userItem\.(update|upsert|create)\(/.test(kaynak)]).toEqual([dosya, false]);
    }
  });

  it('T3 · SK hediyesi (/sk/gift emaneti) klavye ve Master için 409', async () => {
    for (const kod of ['SK_KEYBOARD', 'SK_MASTER']) {
      const { ui } = await skSatiri(A, kod === 'SK_KEYBOARD' ? 'KEYBOARD' : 'MASTER');
      await expect(hediyeGonder(A, { toUserId: B, itemCode: kod, qty: 1, level: ui.level })).rejects.toMatchObject({
        statusCode: 409,
        code: 'SK_ITEM_NOT_TRANSFERABLE',
      });
      expect((await prisma.userItem.findUniqueOrThrow({ where: { id: ui.id } })).quantity).toBe(1);
    }
    expect(await prisma.skGift.count({ where: { fromId: A } })).toBe(0);
  });
});

describe('SK kozmetik kilidi (DERSLER KARAR 46)', () => {
  async function kozmetikVer(uid: string, seri: number, varyant: string) {
    const ui = await prisma.$transaction((tx) => addUserItemByCode(tx, uid, 'SK_COSMETIC', 1, seri, 'EARNED', 'UNKNOWN'));
    await prisma.userItem.update({ where: { id: ui.id }, data: { cosmeticVariant: varyant } });
    return ui;
  }

  it('K1 · kazanılmış kozmetik üç aktarım yolunda 409; kimlik ve adet göndericide, alıcıda satır yok; EN + TR metin', async () => {
    const ui = await kozmetikVer(A, 41, 'caps-genesis');
    const aliciOnce = await prisma.userItem.count({ where: { userId: B, item: { itemCode: 'SK_COSMETIC' } } });
    const hata = { statusCode: 409, code: 'SK_ITEM_NOT_TRANSFERABLE' };

    await expect(
      prisma.$transaction((tx) => transferUserItem(tx, { fromUserItemId: ui.id, toUserId: B, itemId: ui.itemId, quantity: 1 })),
    ).rejects.toMatchObject({ ...hata, istemciyeAcik: true, details: { itemCode: 'SK_COSMETIC', en: SK_AKTARIM_METNI, tr: SK_AKTARIM_METNI_TR } }); // KARAR 85 c: düz
    await expect(sendGift({ fromUserId: A, toUserId: B, userItemId: ui.id, quantity: 1 })).rejects.toMatchObject(hata);
    await expect(hediyeGonder(A, { toUserId: B, itemCode: 'SK_COSMETIC', qty: 1, level: 41 })).rejects.toMatchObject(hata);

    const sonra = await prisma.userItem.findUniqueOrThrow({ where: { id: ui.id } });
    expect([sonra.userId, sonra.quantity, sonra.cosmeticVariant]).toEqual([A, 1, 'caps-genesis']);
    expect(await prisma.userItem.count({ where: { userId: B, item: { itemCode: 'SK_COSMETIC' } } })).toBe(aliciOnce);
    expect(await prisma.skGift.count({ where: { fromId: A } })).toBe(0);
    expect(SK_AKTARIM_METNI).toMatch(/cosmetics/);
    expect(SK_AKTARIM_METNI_TR).toMatch(/kozmetik/);
  });

  it('K2 · ilan noktaları erken 409: user store + v3-exchange kozmetik ve klavye; marketplace kaynakta aynı kapı', async () => {
    const kozmetik = await kozmetikVer(A, 42, 'caps-genesis');
    const { ui: klavye } = await skSatiri(A, 'KEYBOARD');
    const hata = { statusCode: 409, code: 'SK_ITEM_NOT_TRANSFERABLE' };
    const ilanOnce = [await prisma.storeItem.count(), await prisma.exchangeOrder.count()];
    for (const ui of [kozmetik, klavye]) {
      await expect(createStoreItem({ userItemId: ui.id, sellerId: A, price: '100', quantity: 1 })).rejects.toMatchObject(hata);
      await expect(listObject(A, ui.id, 100)).rejects.toMatchObject(hata);
    }
    expect([await prisma.storeItem.count(), await prisma.exchangeOrder.count()]).toEqual(ilanOnce);
    // Vakum: aynı iki ilan yolu sıradan, kazanılmış eşyada bu kapıya takılmaz.
    const siradan = await prisma.$transaction((tx) => addUserItemByCode(tx, A, KOD, 1, 0, 'EARNED', 'UNKNOWN'));
    await expect(listObject(A, siradan.id, 100)).resolves.toBeTruthy();

    const pazar = readFileSync(join(KOK, 'src/features/marketplace/deployment/market.deployment.service.ts'), 'utf8');
    expect((pazar.match(/skAktarimKapisi\(userItem\.item\.itemCode\)/g) ?? []).length).toBe(1);
  });
});

describe('CH envanter DTO — SK satırlarının gerçek hâli', () => {
  it('E1 · kademe/+ seri no DEĞİL; ad gerçek; Master ayrı; H2O birimiyle; kozmetik adı + nadirlik; detay ikizi', async () => {
    // Seri no ile kademe/+ birbirinden AYRI seçilir: seri 3+ bir Standard +0 ve bir Paragon +3.
    const standart = await prisma.$transaction((tx) =>
      klavyeYarat(tx, B, { kind: 'KEYBOARD', tier: 'standard', plus: 0, origin: 'EARNED', acquisition: 'UNKNOWN', sourceLabel: 'test' }),
    );
    const paragon = await prisma.$transaction((tx) =>
      klavyeYarat(tx, B, { kind: 'KEYBOARD', tier: 'paragon', plus: 3, origin: 'EARNED', acquisition: 'UNKNOWN', sourceLabel: 'test' }),
    );
    // Seri no (= `level`) ile + ayrı: Standard +0 seri ≥ 3, Paragon +3 seri ≠ 3.
    expect(standart.serial).toBeGreaterThan(2);
    expect(paragon.serial).not.toBe(3);
    const kozmetik = await prisma.$transaction((tx) => addUserItemByCode(tx, B, 'SK_COSMETIC', 1, 9, 'EARNED', 'UNKNOWN'));
    await prisma.userItem.update({ where: { id: kozmetik.id }, data: { cosmeticVariant: 'caps-genesis' } });

    const satirlar = await envanter(B);
    const bul = (id: string) => satirlar.find((s) => s.id === id)!;

    const p = bul(paragon.userItemId);
    expect(p.level).toBe(paragon.serial);
    expect(p.name).toBe("Satoshi's Keyboard Paragon +3");
    expect(p.sk).toMatchObject({
      kind: 'KEYBOARD', keyboardId: paragon.id, tier: 'paragon', plus: 3, leverage: 2.3,
      serial: paragon.serial, season: 1, trial: false, status: 'ACTIVE', legend: false, transferable: false,
    });
    const s = bul(standart.userItemId);
    expect(s.sk).toMatchObject({ kind: 'KEYBOARD', tier: 'standard', plus: 0, leverage: 1, serial: standart.serial });
    expect(s.name).toBe("Satoshi's Keyboard Standard +0");

    const master = satirlar.find((x) => x.itemCode === 'SK_MASTER')!;
    expect(master.sk).toMatchObject({ kind: 'MASTER', tier: 'standard', plus: 0 });
    expect(master.name).toBe('Quantum Reforge Master Standard +0');

    const h2o = satirlar.find((x) => x.itemCode === 'H2O')!;
    expect(h2o.quantity).toBe(4_000); // centi (tamsayı sözleşmesi yerinde)
    expect(h2o.sk).toEqual({ kind: 'CURRENCY', unit: 'H2O', amount: 40, unitScale: 100 });

    const c = bul(kozmetik.id);
    expect(c.name).toBe('Genesis Block');
    expect(c.sk).toEqual({ kind: 'COSMETIC', cosmeticId: 'caps-genesis', name: 'Genesis Block', rarity: 'relic', cosmeticKind: 'keycaps', serial: 9, transferable: false });

    const gold = satirlar.find((x) => x.itemCode === 'GOLD')!;
    expect('sk' in gold).toBe(false);

    const detay = await getUserItemById(undefined, paragon.userItemId);
    expect(detay.sk).toEqual(p.sk);
    expect(detay.name).toBe(p.name);
  });
});
