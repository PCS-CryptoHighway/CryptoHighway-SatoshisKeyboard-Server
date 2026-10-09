/**
 * S-06/S-07 (2026-08-15) — BACKEND İÇERİK i18n ZİNCİRİ.
 *
 * Ö-2 canlı kanıtının kapanışı: envanter içerik metni artık tek dilli
 * hardcoded değil — TR istekte ContentTranslation'dan giydirilir, EN
 * istekte kaynak metin sıfır maliyetle akar, çevirisiz satır EN'e düşer.
 *
 * Mutasyon kanıtları:
 * - user.item.service'teki hydrateRows çağrısı kaldırılırsa "TR istekte
 *   çeviri döner" testi kırılır (EN kaynak gelir).
 * - hydrateRows'un 'en' passthrough guard'ı kaldırılırsa EN testi yine
 *   yeşil kalır ama sorgu sayısı artar — bu yüzden EN passthrough ayrıca
 *   loadTranslations'ın boş dönmesiyle çivilenir.
 * - [K] yasası: name alanına çeviri YAZILSA bile hydrate onu uygulamaz
 *   (apply yalnız description işler) — name testi bunu çiviler.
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
  publisher: { publish: jest.fn() },
  subscriber: { subscribe: jest.fn(), unsubscribe: jest.fn() },
  redisOptions: { url: 'redis://localhost:6379' },
}));

import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { loadTranslations } from '../../src/core/i18n/content-hydrate';
import {
  getUserItems,
  getUserItemById,
  getUserGameItems,
} from '../../src/features/user/item/user.item.service';
import { seedContentTranslations } from '../../src/seed/content-translation.seed';

let userId = '';
let userItemId = '';
let translatedItemId = '';
let untranslatedItemId = '';
let klavyeUserItemId = '';

const LIST_QUERY = { query: { limit: 50 } } as never;

beforeAll(async () => {
  await resetDatabase();

  const user = await prisma.user.create({
    data: {
      id: 'i18n-user',
      email: 'i18n@cryptohighway.test',
      username: 'i18ntester',
      provider: 'password',
      platform: 'IOS',
      identities: {},
      status: 'ACTIVE',
    },
  });
  userId = user.id;

  // Dalga-2 kanıtı için oyun bağı (getUserGameItems slug ile filtreler).
  const game = await prisma.game.create({
    data: {
      name: 'Laser Focus Again',
      description: 'test',
      status: 'ACTIVE',
      icon: '',
      gameCode: 'LFA_I18N',
      slug: 'lfa-i18n',
    },
  });

  // Seed'in gerçek eşleme yolu (itemCode) test edilsin diye kanonik kod.
  const translated = await prisma.item.create({
    data: {
      name: 'Spear of Dawn',
      itemCode: 'ITM_011',
      imageUrl: '',
      description: 'A spear that carries the first light.',
      status: 'ACTIVE',
      gameId: game.id,
    },
  });
  translatedItemId = translated.id;

  const untranslated = await prisma.item.create({
    data: {
      name: 'Untranslated Relic',
      itemCode: 'ITM_NO_TR',
      imageUrl: '',
      description: 'No translation exists for this one.',
      status: 'ACTIVE',
    },
  });
  untranslatedItemId = untranslated.id;

  const ui = await prisma.userItem.create({
    data: { userId, itemId: translatedItemId, quantity: 2, level: 0 },
  });
  userItemId = ui.id;
  await prisma.userItem.create({
    data: { userId, itemId: untranslatedItemId, quantity: 1, level: 0 },
  });

  // Blok 166 (KARAR 57 d): Classic `KEYBOARD` cins adı TR'de "Klavye"; aynı oyunda
  // (crypto yuvası seed'de game-4; burada LFA_I18N yeter — ad oyundan bağımsız).
  const klavye = await prisma.item.create({
    data: {
      name: 'Keyboard',
      itemCode: 'KEYBOARD',
      imageUrl: '',
      description: 'Equip in slot 3 to unlock trading.',
      status: 'ACTIVE',
      gameId: game.id,
    },
  });
  const kui = await prisma.userItem.create({ data: { userId, itemId: klavye.id, quantity: 1, level: 9 } });
  klavyeUserItemId = kui.id;

  // Gerçek seed fonksiyonu koşar — çeviri satırları itemCode'dan çözülür.
  const summary = await seedContentTranslations();
  expect(summary.written).toBeGreaterThan(0);

  // [K] yasası çivisi için: name alanına BİLE çeviri yazılmış olsun —
  // hydrate onu UYGULAMAMALI (apply yalnız description işler).
  await prisma.contentTranslation.create({
    data: {
      entityType: 'ITEM',
      entityId: translatedItemId,
      locale: 'tr',
      field: 'name',
      value: 'Şafağın Mızrağı',
    },
  });
}, 90000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('içerik i18n — envanter uçları', () => {
  it("TR istekte description ÇEVİRİ döner; name [K] EN kalır", async () => {
    const page = await getUserItems(LIST_QUERY, userId, 'tr');
    const row = page.data.find(r => r.itemId === translatedItemId)!;
    expect(row.description).toBe('İlk ışığı taşıyan mızrak.');
    expect(row.name).toBe('Spear of Dawn'); // ad tek dilde yaşar
  });

  it('çevirisi olmayan satır EN kaynağa düşer (boşluk değil)', async () => {
    const page = await getUserItems(LIST_QUERY, userId, 'tr');
    const row = page.data.find(r => r.itemId === untranslatedItemId)!;
    expect(row.description).toBe('No translation exists for this one.');
  });

  it('EN istek passthrough — kaynak metin aynen, çeviri sorgusu sıfır', async () => {
    const page = await getUserItems(LIST_QUERY, userId, 'en');
    const row = page.data.find(r => r.itemId === translatedItemId)!;
    expect(row.description).toBe('A spear that carries the first light.');
    // passthrough guard çivisi: 'en' loadTranslations'tan boş harita döner
    const map = await loadTranslations('ITEM', 'en', [translatedItemId]);
    expect(map.size).toBe(0);
  });

  it('detay ucu da aynı sözleşmeyi taşır', async () => {
    const tr = await getUserItemById(undefined, userItemId, 'tr');
    expect(tr.description).toBe('İlk ışığı taşıyan mızrak.');
    const en = await getUserItemById(undefined, userItemId, 'en');
    expect(en.description).toBe('A spear that carries the first light.');
  });

  it('dalga-2: oyun teçhizat listesi (getUserGameItems) de TR konuşur', async () => {
    const rows = await getUserGameItems(userId, 'lfa-i18n', 'tr');
    const row = rows.find(r => r.itemCode === 'ITM_011')!;
    expect(row.description).toBe('İlk ışığı taşıyan mızrak.');
    expect(row.name).toBe('Spear of Dawn'); // [K] — ad tek dilde

    const enRows = await getUserGameItems(userId, 'lfa-i18n', 'en');
    expect(enRows.find(r => r.itemCode === 'ITM_011')!.description).toBe(
      'A spear that carries the first light.',
    );
  });

  it('seed idempotent — ikinci koşu satır çoğaltmaz, değer korunur', async () => {
    const before = await prisma.contentTranslation.count();
    await seedContentTranslations();
    const after = await prisma.contentTranslation.count();
    expect(after).toBe(before);
  });
});

describe('içerik i18n — Blok 166 cins ad (KARAR 57 d: eşya TR "klavye")', () => {
  it('liste · detay · oyun teçhizatı: Classic KEYBOARD TR "Klavye", EN "Keyboard"; özel ad [K] kalır', async () => {
    const tr = await getUserItems(LIST_QUERY, userId, 'tr');
    expect(tr.data.find(r => r.itemCode === 'KEYBOARD')!.name).toBe('Klavye');
    expect(tr.data.find(r => r.itemId === translatedItemId)!.name).toBe('Spear of Dawn');
    const en = await getUserItems(LIST_QUERY, userId, 'en');
    expect(en.data.find(r => r.itemCode === 'KEYBOARD')!.name).toBe('Keyboard');

    expect((await getUserItemById(undefined, klavyeUserItemId, 'tr')).name).toBe('Klavye');
    expect((await getUserItemById(undefined, klavyeUserItemId, 'en')).name).toBe('Keyboard');

    const oyun = await getUserGameItems(userId, 'lfa-i18n', 'tr');
    expect(oyun.find(r => r.itemCode === 'KEYBOARD')!.name).toBe('Klavye');
    expect(oyun.find(r => r.itemCode === 'ITM_011')!.name).toBe('Spear of Dawn');
    const oyunEn = await getUserGameItems(userId, 'lfa-i18n', 'en');
    expect(oyunEn.find(r => r.itemCode === 'KEYBOARD')!.name).toBe('Keyboard');
  });
});
