/**
 * Blok 326 (2026-10-15) — `Game.description` TR OYUNCUYA ULAŞIR.
 *
 * ESKİ KIRIK (ölçüldü): `content-translation.seed.ts` GAME_TR satırlarını
 * (`entityType: 'GAME'`, field `description`) `ContentTranslation`a yazıyordu
 * ama `GET /games` ve `GET /games/:id` onları hiç giydirmiyordu — `hydrateRows`
 * 'GAME' çağıranı 0. TR oyuncu (iOS `GamesService` → `GameModel.description`,
 * RN admin oyun listesi) EN kaynak metni alıyordu: "yazılır ama sunulmaz".
 *
 * Sözleşme (mevcut ITEM/MISSION kalıbı, `resolveLocale` → `req.locale`):
 *  G1 TR istekte liste ucu çeviriyi döner; name [K] EN kalır.
 *  G2 TR istekte detay ucu çeviriyi döner.
 *  G3 çevirisi olmayan oyun EN kaynağa düşer (boşluk değil).
 *  G4 EN istek değişmez (kaynak metin aynen, liste + detay).
 *  G5 zincir: `Accept-Language: tr-TR` başlığı → `resolveLocale` → handler → TR.
 *  G6 sayfalı liste: TR giydirme imleci (cursor) bozmaz — ikinci sayfa aynı.
 *
 * Mutasyon: `tools/nobet/game_aciklama_326_mutasyon.py` (hydrate çağrısı
 * kaldırılınca G1/G2/G5 kırmızı; handler locale geçirmezse G1/G2/G5 kırmızı).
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
import { getGameHandler, listGameHandler } from '../../src/features/game/game.controller';
import { resolveLocale } from '../../src/middleware/resolveLocale';
import { seedContentTranslations } from '../../src/seed/content-translation.seed';

const MINERIFT_EN = 'Break the rock. Keep the rhythm.';
const MINERIFT_TR = 'Taşı kır. Ritmi koru.'; // seed GAME_TR.MINERIFT
const LFA_EN = 'Laser Focus Again: hit for combo.';
const LFA_TR = 'Laser Focus Again — kombo için vur, laser geliştir, ödülünü topla!'; // seed GAME_TR.LFA
const BARE_EN = 'No translation exists for this game.';

let mineriftId = '';
let lfaId = '';
let bareId = '';

type Yanit = { status: number; body: any };

/** Express handler'ı gerçek imzasıyla koşar; `next(err)` testi düşürür. */
async function cagir(
  handler: (req: any, res: any, next: any) => Promise<void>,
  req: Record<string, unknown>,
): Promise<Yanit> {
  const out: Yanit = { status: 0, body: undefined };
  let hata: unknown;
  const res = {
    status(c: number) {
      out.status = c;
      return res;
    },
    json(b: unknown) {
      out.body = b;
      return res;
    },
  };
  await handler({ params: {}, query: {}, headers: {}, ...req }, res, (e: unknown) => {
    hata = e;
  });
  if (hata) throw hata;
  return out;
}

/** Gerçek ara katmandan geçirir (`Accept-Language` → `req.locale`). */
function basliktan(acceptLanguage: string, extra: Record<string, unknown>): Record<string, unknown> {
  const req: any = { params: {}, query: {}, headers: { 'accept-language': acceptLanguage }, ...extra };
  resolveLocale(req, {} as any, () => undefined);
  return req;
}

beforeAll(async () => {
  await resetDatabase();

  const mk = (name: string, gameCode: string, slug: string, description: string) =>
    prisma.game.create({
      data: { name, description, status: 'ACTIVE', icon: '', gameCode, slug },
      select: { id: true },
    });
  // Kanonik gameCode'lar: seed GAME_TR anahtarları (gerçek eşleme yolu).
  mineriftId = (await mk('MineRift', 'MINERIFT', 'minerift-326', MINERIFT_EN)).id;
  lfaId = (await mk('Laser Focus Again', 'LFA', 'lfa-326', LFA_EN)).id;
  bareId = (await mk('Bare Game', 'BARE_326', 'bare-326', BARE_EN)).id;

  // Gerçek seed fonksiyonu koşar — GAME çeviri satırları gameCode'dan çözülür.
  await seedContentTranslations();
  const satir = await prisma.contentTranslation.count({
    where: { entityType: 'GAME', locale: 'tr', entityId: { in: [mineriftId, lfaId] } },
  });
  expect(satir).toBe(2);
}, 90000);

afterAll(async () => {
  await prisma.$disconnect();
});

const byId = (rows: any[], id: string) => rows.find(r => r.id === id);

describe('Blok 326 — Game.description TR oyuncuya ulaşır', () => {
  it('G1 — TR istekte liste ucu çeviriyi döner; name [K] EN kalır', async () => {
    const r = await cagir(listGameHandler, { query: { limit: '50' }, locale: 'tr' });
    expect(r.status).toBe(200);
    expect(byId(r.body.data, mineriftId).description).toBe(MINERIFT_TR);
    expect(byId(r.body.data, lfaId).description).toBe(LFA_TR);
    expect(byId(r.body.data, mineriftId).name).toBe('MineRift'); // ad tek dilde
  });

  it('G2 — TR istekte detay ucu çeviriyi döner', async () => {
    const r = await cagir(getGameHandler, { params: { id: lfaId }, locale: 'tr' });
    expect(r.status).toBe(200);
    expect(r.body.data.description).toBe(LFA_TR);
    expect(r.body.data.name).toBe('Laser Focus Again');
  });

  it('G3 — çevirisi olmayan oyun EN kaynağa düşer (liste + detay)', async () => {
    const l = await cagir(listGameHandler, { query: { limit: '50' }, locale: 'tr' });
    expect(byId(l.body.data, bareId).description).toBe(BARE_EN);
    const d = await cagir(getGameHandler, { params: { id: bareId }, locale: 'tr' });
    expect(d.body.data.description).toBe(BARE_EN);
  });

  it('G4 — EN istek değişmez (liste + detay kaynak metin)', async () => {
    const l = await cagir(listGameHandler, { query: { limit: '50' }, locale: 'en' });
    expect(byId(l.body.data, mineriftId).description).toBe(MINERIFT_EN);
    expect(byId(l.body.data, lfaId).description).toBe(LFA_EN);
    const d = await cagir(getGameHandler, { params: { id: mineriftId }, locale: 'en' });
    expect(d.body.data.description).toBe(MINERIFT_EN);
    // Başlıksız istek de EN (resolveLocale varsayılanı).
    const b = await cagir(listGameHandler, basliktan('', { query: { limit: '50' } }));
    expect(byId(b.body.data, lfaId).description).toBe(LFA_EN);
  });

  it('G5 — Accept-Language: tr-TR → resolveLocale → handler → TR', async () => {
    const l = await cagir(listGameHandler, basliktan('tr-TR,tr;q=0.9', { query: { limit: '50' } }));
    expect(byId(l.body.data, mineriftId).description).toBe(MINERIFT_TR);
    const d = await cagir(getGameHandler, basliktan('tr', { params: { id: mineriftId } }));
    expect(d.body.data.description).toBe(MINERIFT_TR);
    const en = await cagir(getGameHandler, basliktan('en-US', { params: { id: mineriftId } }));
    expect(en.body.data.description).toBe(MINERIFT_EN);
  });

  it('G6 — sayfalı liste: TR giydirme imleci bozmaz (iki sayfa = tek sayfa)', async () => {
    const tek = await cagir(listGameHandler, { query: { limit: '50' }, locale: 'tr' });
    const s1 = await cagir(listGameHandler, { query: { limit: '2' }, locale: 'tr' });
    const s2 = await cagir(listGameHandler, {
      query: { limit: '2', cursor: s1.body.cursor },
      locale: 'tr',
    });
    const birlesik = [...s1.body.data, ...s2.body.data].map((g: any) => [g.id, g.description]);
    const beklenen = tek.body.data.slice(0, birlesik.length).map((g: any) => [g.id, g.description]);
    expect(birlesik).toEqual(beklenen);
    expect(birlesik.length).toBe(3);
  });
});
