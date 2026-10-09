/**
 * `/sk/agent*` + SK·AI worker'ı — S6 · sk-ajan (2026-10-01)
 *
 * Kaynak: sk-prototype `sim/agent.ts:12-23,477-502` · `store/engine.ts:115-128,
 * 329-363` · `store/store.ts:1127-1141` · `components/layout/NoticeBell.tsx:5-27` ·
 * `screens/Streak.tsx:186-202`. Plan arşivi :236 `sk-ajan`, :244 S6.
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  J1  KAPALI DOĞAR: `SK_AJAN_ENABLED` kapalı → uçlar 404; şemsiye kapalı → 404;
 *      seed satırı kapalı; göç yalnız ekleme; bayrak kapalı kullanıcıya worker
 *      YAZMAZ (koşul PENDING kalır, mesaj 0, push 0).
 *  J2  KAPSAM + CRUD: Standard 1 izleme / 0 koşul (409 CONDITIONS_LOCKED);
 *      sınır aşımında HİÇBİR şey eklenmez (409 WATCH_LIMIT); Paragon 2 / 1
 *      (409 CONDITION_LIMIT); trial'ı biten Paragon = Standard; paralel iki
 *      koşul isteği sınırı aşamaz; unwatch · iptal (CANCELLED, silinmez) ·
 *      clear; 400 doğrulamaları.
 *  J3  HIZLI HAREKET EŞİĞİ: BTC 5 dk'da +%0,40 → mesaj; +%0,39 → yok; geçmiş
 *      < 60 sn → yok; bayat tik (OFFLINE) → yok; aynı hareket ikinci tikte
 *      yazılmaz; 5 dk sonra yeni hareket yeniden konuşur; izlemeyene yok.
 *  J4  KOŞUL: eşik kapsayıcı (≥ / ≤); tetik BİR KEZ (FIRED); İŞLEM AÇMAZ
 *      (ActiveMission sayısı aynı); OFFLINE'da tetik yok.
 *  J5  LİKİDASYON YAKIN: kalan yol %26 → yok, %24 → mesaj (zil); pozisyon
 *      başına tek mesaj (bellek sıfırlansa da DB tekilliği); opt-out → push
 *      YOK ama zilde var; opt-in → TEK push (`sk_liquidation_close`, TRADE).
 *  J6  KESİM: `sk:cutoff` karesi (gerçek abonelik) → ödül indi / ödül yok;
 *      tarama tekrar yazmaz; yönlü kare yok sayılır; push yalnız opt-in.
 *  J7  İLK 100: 100 → 101 düşüşü tek mesaj; ilk görülüşte 101 → yok; geri
 *      çıkıp yeniden düşünce ikinci olay; push yalnız opt-in.
 *  J8  AKIŞ + ZİL + TERCİH: DTO anahtarları, EN/TR metin, okundu, imleç;
 *      `sk:agent` dürtmesi yalnız sahibine; tercih kapalı doğar.
 *  J9  SAF: kapsam/eşik sayıları prototiple bayt-bayt; metinler; şablonlar.
 */
jest.mock('../../src/features/notification/notification.queue', () => ({
  NOTIFICATION_QUEUE_NAME: 'notification-event-queue',
  notificationQueue: { add: jest.fn().mockResolvedValue(undefined) },
  sendNotificationEvent: jest.fn().mockResolvedValue(undefined),
  sendNotificationEventBulk: jest.fn().mockResolvedValue(undefined),
}));

import { readFileSync } from 'fs';
import { join } from 'path';
import { Prisma } from '@prisma/client';
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { PHASE_FLAG_SEED, seedPhaseFlags } from '../../src/features/configuration/feature-flag.service';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { sendNotificationEvent } from '../../src/features/notification/notification.queue';
import { MARKET_BY_ID, type MarketId } from '../../src/features/sk-cekirdek/sk.config';
import { kaynakSok, kaynakTak, type LaneSource } from '../../src/features/sk-kesim/kesim.kaynak';
import { utcMidnight, type SkorSatiri } from '../../src/features/sk-kesim/kesim.rules';
import { klavyeYarat } from '../../src/features/sk-klavye/klavye.service';
import { markPosition, openPosition } from '../../src/features/sk-piyasa/perps.rules';
import { pozisyondanSatir } from '../../src/features/sk-terminal/terminal.adapter';
import { klasikSatirMi } from '../../src/features/sk-terminal/terminal.klasik.kapanis';
import { klasikSatiri } from '../../src/features/sk-terminal/terminal.klasik.rules';
import { VARSAYILAN_KLAVYE } from '../../src/features/sk-terminal/terminal.rules';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { SK_YAYIN_KANALI, yayinla } from '../../src/features/sk/sk.yayin';
import { NOTIFICATION_TEMPLATES } from '../../src/seed/notification-templates.data';
import { PUSH_SABLONU } from '../../src/features/sk-ajan/ajan.bildirim';
import { AjanIzleyici, ajanFiyatKaynagi, ajanHerhangiAcikMi, type AjanFiyatKaynagi } from '../../src/features/sk-ajan/ajan.izleyici';
import { SK_AJAN_BOARD_MS, SK_AJAN_FIYAT_MS, SK_AJAN_KESIM_MS, startSkAjanWorker } from '../../src/workers/sk-ajan.worker';
import {
  AGENT_SAYS,
  AGENT_SCOPE,
  LIKIDASYON_KALAN_PAY,
  WATCH_MOVE_PCT,
  WATCH_WINDOW_MS,
  bildirimMetni,
  conditionMet,
  ilkYuzdenDustuMu,
  likidasyonYakinMi,
  odulVarMi,
  watchMove,
} from '../../src/features/sk-ajan/ajan.rules';
import { SK_AJAN_BAYRAGI, ajanAcikMi } from '../../src/features/sk-ajan/ajan.service';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { resetDatabase } from '../utils/resetDatabase';
import { gercekSaatte } from '../utils/gercek-saat';

const A = 'sk_ajan_player_a_000000000001';
const B = 'sk_ajan_player_b_000000000001';
const C = 'sk_ajan_player_c_000000000001'; // bayrak dışı (allowlist'te değil)
const K = 'sk_ajan_klavyeli_000000000001'; // Paragon klavyeli

const tok = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;
const anahtarlar = (o: object) => Object.keys(o).sort();
const pushMock = sendNotificationEvent as jest.Mock;

async function bayrak(key: string, enabled: boolean, allow?: string[]) {
  const payload = allow ? ({ allowUserIds: allow } as Prisma.InputJsonValue) : Prisma.JsonNull;
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100, payload },
    create: { key, enabled, rolloutPercent: 100, description: 'test', payload },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* önbellek yumuşak bağımlılık */ }
}

/** Ajan bayrağı: dünyaya kapalı, A · B · K allowlist'te (C dışarıda). */
const ajanAc = () => bayrak(SK_AJAN_BAYRAGI, false, [A, B, K]);

async function hesapAc(id: string) {
  await prisma.user.create({
    data: { id, username: id.slice(0, 20), email: null, isGuest: true, identities: { anonymous: [id] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
  });
}

// ── Bellekte fiyat (terminalin `olc` sözleşmesi, TAZE_MS 5 sn) ────────────────
const tikler: Partial<Record<MarketId, { price: number; at: number }[]>> = {};
const tikEkle = (m: MarketId, price: number, at: number) => { (tikler[m] ??= []).push({ price, at }); (tikler[m] as { at: number }[]).sort((x, y) => x.at - y.at); };
const tikTemizle = () => { for (const k of Object.keys(tikler)) delete tikler[k as MarketId]; };
const fiyat: AjanFiyatKaynagi = {
  async olc(sym, t) {
    const a = (tikler[sym] ?? []).filter((x) => x.at <= t && x.at >= t - 5_000);
    return a.length ? a[a.length - 1]! : null;
  },
  async ilk(sym, from, to) {
    return (tikler[sym] ?? []).find((x) => x.at >= from && x.at <= to) ?? null;
  },
};
/** Pazar başına kilit: test saatine göre süresi dolar (üretimde Redis `SET NX PX`). */
let saat = 0;
const kilitler = new Map<string, number>();
const izleyiciKur = () =>
  new AjanIzleyici({
    fiyat,
    acikMi: ajanAcikMi,
    herhangiAcikMi: ajanHerhangiAcikMi,
    kilit: async (k, ms) => {
      const bitis = kilitler.get(k);
      if (bitis != null && bitis > saat) return false;
      kilitler.set(k, saat + ms);
      return true;
    },
  });

async function mesajlar(uid: string, kind?: string) {
  return prisma.skAgentMessage.findMany({ where: { userId: uid, ...(kind ? { kind: kind as never } : {}) }, orderBy: { createdAt: 'asc' } });
}

async function temizle() {
  await prisma.skAgentMessage.deleteMany({});
  await prisma.skAgentCondition.deleteMany({});
  await prisma.skAgentWatch.deleteMany({});
  await prisma.skAgentRank.deleteMany({});
  await prisma.skAgentPreference.deleteMany({});
  await prisma.activeMission.deleteMany({});
  await prisma.skCutoff.deleteMany({});
  tikTemizle();
  kilitler.clear();
  pushMock.mockClear();
}

/** Açık SK_1 pozisyonu: gerçek kural (`openPosition`) + gerçek satır eşlemesi (`pozisyondanSatir`). */
async function pozisyonAc(uid: string, m: MarketId, side: 'long' | 'short', mark: number, leverage: number, openedAt: number) {
  const id = `${uid}-${m}-${openedAt}-${side}`;
  const pos = openPosition({ id, market: MARKET_BY_ID[m], side, margin: 100, leverage, markPrice: mark, now: openedAt, keyboardId: VARSAYILAN_KLAVYE });
  const alanlar = pozisyondanSatir(pos, MARKET_BY_ID[m], `ck-${id}`);
  await prisma.activeMission.create({ data: { id, userId: uid, source: 'SK_TERMINAL', ...alanlar, feeSnapshot: alanlar.feeSnapshot as unknown as Prisma.InputJsonValue } });
  const liq = markPosition(pos, mark, openedAt).liqPrice;
  return { id, pos, liq };
}

const kareler: { type: string; payload: { tur: string; id?: string; kind?: string; notice?: boolean }; yon?: { to?: string[] } }[] = [];
let abone: ReturnType<typeof redisClient.duplicate> | null = null;

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  abone = redisClient.duplicate();
  await abone.connect();
  await abone.subscribe(SK_YAYIN_KANALI, (m) => kareler.push(JSON.parse(m)));
  await resetDatabase();
  for (const id of [A, B, C, K]) await hesapAc(id);
  await createMemoryCore(A);
  const game = await prisma.game.create({ data: { name: 'gskajan', slug: 'gskajan', description: 'ajan test', status: 'ACTIVE', icon: '', gameCode: 'GSKAJAN' } });
  for (const [itemCode, name] of [['SK_KEYBOARD', 'Keyboard'], ['SK_MASTER', 'Master']] as const) {
    await prisma.item.create({ data: { name, itemCode, gameId: game.id, description: 'ajan test', imageUrl: '', status: 'ACTIVE' } });
  }
  await bayrak(SK_KAPI_BAYRAGI, true);
}, 60_000);

afterAll(async () => {
  kaynakSok('tradeAvg');
  if (abone?.isOpen) {
    await abone.unsubscribe(SK_YAYIN_KANALI);
    await abone.close();
  }
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

// ── J1 ───────────────────────────────────────────────────────────────────────
describe('J1 · kapalı doğar', () => {
  it('bayrak kapalı → uçlar 404; şemsiye kapalı → 404; seed kapalı; göç yalnız ekleme', async () => {
    await bayrak(SK_AJAN_BAYRAGI, false);
    for (const [yol, yontem] of [['/sk/agent', 'get'], ['/sk/agent/feed', 'get'], ['/sk/agent/notices', 'get'], ['/sk/agent/notify', 'get'], ['/sk/agent/watch', 'post'], ['/sk/agent/conditions', 'post']] as const) {
      const r = await (yontem === 'get' ? request(app).get(yol) : request(app).post(yol).send({})).set('Authorization', tok(A));
      expect({ yol, status: r.status }).toEqual({ yol, status: 404 });
    }
    await ajanAc();
    expect((await request(app).get('/sk/agent').set('Authorization', tok(A))).status).toBe(200);
    expect((await request(app).get('/sk/agent').set('Authorization', tok(C))).status).toBe(404);
    await bayrak(SK_KAPI_BAYRAGI, false);
    expect((await request(app).get('/sk/agent').set('Authorization', tok(A))).status).toBe(404);
    await bayrak(SK_KAPI_BAYRAGI, true);

    const tohum = PHASE_FLAG_SEED.find((f) => f.key === SK_AJAN_BAYRAGI);
    expect(tohum).toBeDefined();
    const yedek = await prisma.featureFlag.findUnique({ where: { key: SK_AJAN_BAYRAGI } });
    await prisma.featureFlag.delete({ where: { key: SK_AJAN_BAYRAGI } });
    await seedPhaseFlags();
    expect((await prisma.featureFlag.findUnique({ where: { key: SK_AJAN_BAYRAGI } }))?.enabled).toBe(false);
    if (yedek) await bayrak(SK_AJAN_BAYRAGI, yedek.enabled, [A, B, K]);

    const sql = readFileSync(join(__dirname, '../../prisma/migrations/20261011140000_sk_ajan/migration.sql'), 'utf8');
    expect(sql).not.toMatch(/\bDROP\b|\bALTER\s+COLUMN\b|\bRENAME\b|\bTRUNCATE\b|^\s*DELETE\b|\bUPDATE\s+"/im);
    expect(sql).not.toMatch(/ALTER TABLE "(?!SkAgent)/);
  });

  it('worker: bayrak kimseye açık değilse tik iş yapmaz; allowlist dışı kullanıcıya yazmaz', async () => {
    await temizle();
    await bayrak(SK_AJAN_BAYRAGI, false); // dünya kapalı, allowlist boş
    await prisma.skAgentCondition.create({ data: { userId: A, market: 'SOL', op: 'ABOVE', price: '100' } });
    await prisma.skAgentCondition.create({ data: { userId: C, market: 'SOL', op: 'ABOVE', price: '100' } });
    const t = Date.now();
    tikEkle('SOL', 150, t);
    const iz = izleyiciKur();
    expect(await iz.fiyatTik(new Date(t))).toEqual({ izleme: 0, kosul: 0, likidasyon: 0, offline: [] });
    expect(await prisma.skAgentCondition.count({ where: { status: 'PENDING' } })).toBe(2);

    await ajanAc(); // A açık, C değil
    const r = await iz.fiyatTik(new Date(t));
    expect(r.kosul).toBe(1);
    expect((await prisma.skAgentCondition.findFirst({ where: { userId: C } }))?.status).toBe('PENDING');
    expect(await mesajlar(C)).toHaveLength(0);
    expect(pushMock).not.toHaveBeenCalled();
  });
});

// ── J2 ───────────────────────────────────────────────────────────────────────
describe('J2 · kapsam ve CRUD', () => {
  beforeAll(async () => {
    await temizle();
    await ajanAc();
  });

  it('Standard: 1 izleme, sınır aşımında hiçbir şey eklenmez; koşul kilitli', async () => {
    const d = await request(app).get('/sk/agent').set('Authorization', tok(A));
    expect(d.status).toBe(200);
    expect(anahtarlar(d.body)).toEqual(['conditions', 'markets', 'notify', 'scope', 'tier', 'unread', 'watches']);
    expect(d.body).toMatchObject({ tier: 'standard', scope: AGENT_SCOPE.standard, watches: [], conditions: [], notify: { optIn: false }, unread: { feed: 0, notices: 0 }, markets: ['BTC', 'ETH', 'SOL', 'JUP'] });

    expect((await request(app).post('/sk/agent/watch').set('Authorization', tok(A)).send({ markets: ['SOL'] })).body).toEqual({ watches: ['SOL'], limit: 1 });
    const fazla = await request(app).post('/sk/agent/watch').set('Authorization', tok(A)).send({ markets: ['BTC'] });
    expect(fazla.status).toBe(409);
    expect(JSON.stringify(fazla.body)).toContain('WATCH_LIMIT');
    expect((await prisma.skAgentWatch.findMany({ where: { userId: A } })).map((w) => w.market)).toEqual(['SOL']);
    // Aynı pazar yeniden: sınırı aşmaz, tekil.
    expect((await request(app).post('/sk/agent/watch').set('Authorization', tok(A)).send({ markets: ['SOL'] })).status).toBe(200);

    const kilitli = await request(app).post('/sk/agent/conditions').set('Authorization', tok(A)).send({ market: 'SOL', op: 'above', price: 100, then: 'long' });
    expect(kilitli.status).toBe(409);
    expect(JSON.stringify(kilitli.body)).toContain('CONDITIONS_LOCKED');
    expect(await prisma.skAgentCondition.count({ where: { userId: A } })).toBe(0);
  });

  it('Paragon: 2 izleme / 1 koşul; ikinci koşul 409; paralel iki istek sınırı aşamaz; trial biterse Standard', async () => {
    const k = await prisma.$transaction((t) => klavyeYarat(t, K, { kind: 'KEYBOARD', tier: 'paragon', equipped: true, origin: 'EARNED', acquisition: 'UNKNOWN', sourceLabel: 'ajan testi' }));
    const d = await request(app).get('/sk/agent').set('Authorization', tok(K));
    expect(d.body).toMatchObject({ tier: 'paragon', scope: AGENT_SCOPE.paragon });
    expect((await request(app).post('/sk/agent/watch').set('Authorization', tok(K)).send({ markets: ['BTC', 'ETH'] })).body).toEqual({ watches: ['BTC', 'ETH'], limit: 2 });

    const [r1, r2] = await Promise.all([
      request(app).post('/sk/agent/conditions').set('Authorization', tok(K)).send({ market: 'SOL', op: 'above', price: 100, then: 'long' }),
      request(app).post('/sk/agent/conditions').set('Authorization', tok(K)).send({ market: 'BTC', op: 'below', price: 50_000 }),
    ]);
    expect([r1.status, r2.status].sort()).toEqual([201, 409]);
    expect(JSON.stringify([r1.body, r2.body])).toContain('CONDITION_LIMIT');
    expect(await prisma.skAgentCondition.count({ where: { userId: K, status: 'PENDING' } })).toBe(1);
    const yeni = (r1.status === 201 ? r1 : r2).body;
    expect(anahtarlar(yeni)).toEqual(['createdAt', 'firedAt', 'firedPrice', 'id', 'market', 'op', 'price', 'status', 'then']);

    await prisma.skKeyboard.update({ where: { id: k.id }, data: { trialEndsAt: new Date(Date.now() - 1_000) } });
    expect((await request(app).get('/sk/agent').set('Authorization', tok(K))).body).toMatchObject({ tier: 'standard', scope: AGENT_SCOPE.standard });
    await prisma.skKeyboard.update({ where: { id: k.id }, data: { trialEndsAt: null } });
  });

  it('unwatch · iptal (CANCELLED, silinmez) · clear · doğrulama', async () => {
    expect((await request(app).post('/sk/agent/unwatch').set('Authorization', tok(K)).send({ markets: ['BTC'] })).body).toEqual({ removed: 1, watches: ['ETH'] });
    expect((await request(app).post('/sk/agent/unwatch').set('Authorization', tok(K)).send({})).body).toEqual({ removed: 1, watches: [] });

    const c = await prisma.skAgentCondition.findFirstOrThrow({ where: { userId: K, status: 'PENDING' } });
    // Başkasının BEKLEYEN koşulu: 404 ve koşul DEĞİŞMEZ.
    expect((await request(app).delete(`/sk/agent/conditions/${c.id}`).set('Authorization', tok(A))).status).toBe(404);
    expect((await prisma.skAgentCondition.findUniqueOrThrow({ where: { id: c.id } })).status).toBe('PENDING');
    const iptal = await request(app).delete(`/sk/agent/conditions/${c.id}`).set('Authorization', tok(K));
    expect(iptal.status).toBe(200);
    expect(iptal.body.status).toBe('CANCELLED');
    expect(await prisma.skAgentCondition.count({ where: { id: c.id } })).toBe(1);
    expect((await request(app).delete('/sk/agent/conditions/yok').set('Authorization', tok(K))).status).toBe(404);
    // Başkasının koşulu: 404 (sızıntı yok).
    expect((await request(app).delete(`/sk/agent/conditions/${c.id}`).set('Authorization', tok(A))).status).toBe(404);

    await request(app).post('/sk/agent/conditions').set('Authorization', tok(K)).send({ market: 'JUP', op: 'below', price: 0.5 });
    expect((await request(app).post('/sk/agent/conditions/clear').set('Authorization', tok(K))).body).toEqual({ cleared: 1 });

    for (const govde of [{ market: 'DOGE', op: 'above', price: 1 }, { market: 'SOL', op: 'over', price: 1 }, { market: 'SOL', op: 'above', price: 0 }, { market: 'SOL', op: 'above', price: 1, then: 'up' }]) {
      expect((await request(app).post('/sk/agent/conditions').set('Authorization', tok(K)).send(govde)).status).toBe(400);
    }
    expect((await request(app).post('/sk/agent/watch').set('Authorization', tok(K)).send({ markets: ['DOGE'] })).status).toBe(400);
  });
});

// ── J3 ───────────────────────────────────────────────────────────────────────
describe('J3 · hızlı hareket eşiği', () => {
  const t0 = Date.parse('2026-10-01T12:00:00Z');
  beforeEach(async () => {
    await temizle();
    await ajanAc();
    await prisma.skAgentWatch.createMany({ data: [{ userId: A, market: 'BTC' }, { userId: B, market: 'ETH' }, { userId: C, market: 'BTC' }] });
  });

  it('+%0,40 / 5 dk → izleyene tek mesaj; ikinci tik yazmaz; izlemeyene yok', async () => {
    tikEkle('BTC', 100_000, t0 - 4 * 60_000);
    tikEkle('BTC', 100_400, t0);
    tikEkle('ETH', 4_000, t0 - 4 * 60_000);
    tikEkle('ETH', 4_000, t0);
    const iz = izleyiciKur();
    saat = t0;
    expect((await iz.fiyatTik(new Date(t0))).izleme).toBe(1);
    // Hareket sürüyor (+%0,60, eşiğin üstünde) ama pazar kilidi 5 dk: ikinci mesaj YOK.
    saat = t0 + 1_000;
    tikEkle('BTC', 100_600, t0 + 1_000);
    expect((await iz.fiyatTik(new Date(t0 + 1_000))).izleme).toBe(0);
    const m = await mesajlar(A, 'WATCH_MOVE');
    expect(m).toHaveLength(1);
    expect(m[0]!.data).toEqual({ market: 'BTC', pct: expect.closeTo(0.4, 9) });
    expect(m[0]!.notice).toBe(false);
    expect(await mesajlar(B)).toHaveLength(0);
    expect(await mesajlar(C)).toHaveLength(0); // bayrak dışı
    expect(pushMock).not.toHaveBeenCalled(); // hızlı hareket üç andan değil → push yok
  });

  it('+%0,39 → yok; geçmiş < 60 sn → yok; bayat tik → yok', async () => {
    tikEkle('BTC', 100_000, t0 - 4 * 60_000);
    tikEkle('BTC', 100_390, t0);
    const iz = izleyiciKur();
    saat = t0;
    expect((await iz.fiyatTik(new Date(t0))).izleme).toBe(0);

    tikTemizle();
    tikEkle('BTC', 100_000, t0 - 59_000);
    tikEkle('BTC', 101_000, t0);
    expect((await iz.fiyatTik(new Date(t0))).izleme).toBe(0);

    tikTemizle();
    tikEkle('BTC', 100_000, t0 - 4 * 60_000);
    tikEkle('BTC', 101_000, t0 - 6_000); // 6 sn bayat → OFFLINE
    const r = await iz.fiyatTik(new Date(t0));
    expect(r.izleme).toBe(0);
    expect(r.offline).toContain('BTC');
    expect(await mesajlar(A)).toHaveLength(0);
  });

  it('5 dk sonra yeni hareket yeniden konuşur (pazar kilidi süresi)', async () => {
    tikEkle('BTC', 100_000, t0 - 4 * 60_000);
    tikEkle('BTC', 99_500, t0);
    const iz = izleyiciKur();
    saat = t0;
    expect((await iz.fiyatTik(new Date(t0))).izleme).toBe(1);
    const t1 = t0 + WATCH_WINDOW_MS + 1_000;
    tikEkle('BTC', 99_500, t0 + 60_000);
    tikEkle('BTC', 101_000, t1);
    saat = t1;
    expect((await iz.fiyatTik(new Date(t1))).izleme).toBe(1);
    expect((await mesajlar(A, 'WATCH_MOVE')).map((x) => Math.sign((x.data as { pct: number }).pct))).toEqual([-1, 1]);
  });
});

// ── J4 ───────────────────────────────────────────────────────────────────────
describe('J4 · koşul', () => {
  const t0 = Date.parse('2026-10-01T13:00:00Z');
  beforeEach(async () => {
    await temizle();
    await ajanAc();
  });

  it('eşik kapsayıcı, tetik bir kez, işlem AÇMAZ', async () => {
    const c = await prisma.skAgentCondition.create({ data: { userId: A, market: 'SOL', op: 'ABOVE', price: '100', thenSide: 'long' } });
    const d = await prisma.skAgentCondition.create({ data: { userId: B, market: 'SOL', op: 'BELOW', price: '100' } });
    const iz = izleyiciKur();
    tikEkle('SOL', 99.99, t0);
    expect((await iz.fiyatTik(new Date(t0))).kosul).toBe(1); // B: 99.99 ≤ 100
    tikEkle('SOL', 100, t0 + 1_000);
    const islemOnce = await prisma.activeMission.count();
    expect((await iz.fiyatTik(new Date(t0 + 1_000))).kosul).toBe(1); // A: 100 ≥ 100
    expect((await iz.fiyatTik(new Date(t0 + 2_000))).kosul).toBe(0);
    expect(await prisma.activeMission.count()).toBe(islemOnce);

    const ca = await prisma.skAgentCondition.findUniqueOrThrow({ where: { id: c.id } });
    expect(ca.status).toBe('FIRED');
    expect(ca.firedPrice?.toNumber()).toBe(100);
    const m = await mesajlar(A, 'CONDITION_HIT');
    expect(m).toHaveLength(1);
    expect(m[0]!.data).toEqual({ conditionId: c.id, market: 'SOL', op: 'above', price: 100, now: 100, then: 'long' });
    expect((await prisma.skAgentCondition.findUniqueOrThrow({ where: { id: d.id } })).status).toBe('FIRED');
    expect(pushMock).not.toHaveBeenCalled();

    // Tetiklenmiş koşul iptal edilemez.
    const r = await request(app).delete(`/sk/agent/conditions/${c.id}`).set('Authorization', tok(A));
    expect(r.status).toBe(409);
  });

  it('OFFLINE (bayat tik) → koşul tetiklenmez', async () => {
    await prisma.skAgentCondition.create({ data: { userId: A, market: 'ETH', op: 'ABOVE', price: '1' } });
    tikEkle('ETH', 5_000, t0 - 5_001);
    const r = await izleyiciKur().fiyatTik(new Date(t0));
    expect(r).toMatchObject({ kosul: 0, offline: ['ETH'] });
    expect(await prisma.skAgentCondition.count({ where: { status: 'PENDING' } })).toBe(1);
  });
});

// ── J5 ───────────────────────────────────────────────────────────────────────
describe('J5 · likidasyon yakın (üç anın biri)', () => {
  const t0 = Date.parse('2026-10-01T14:00:00Z');
  beforeEach(async () => {
    await temizle();
    await ajanAc();
  });

  const fiyatPayda = (entry: number, liq: number, pay: number) => liq + pay * (entry - liq);

  it('kalan yol %26 → yok; %24 → zil mesajı; pozisyon başına TEK; opt-out → push YOK', async () => {
    const { id, pos, liq } = await pozisyonAc(A, 'BTC', 'long', 100_000, 10, t0);
    await pozisyonAc(C, 'BTC', 'long', 100_000, 10, t0); // bayrak dışı: aynı fiyatta yazılmaz
    const iz = izleyiciKur();
    tikEkle('BTC', fiyatPayda(pos.entryPrice, liq, 0.26), t0);
    expect((await iz.fiyatTik(new Date(t0))).likidasyon).toBe(0);
    tikEkle('BTC', fiyatPayda(pos.entryPrice, liq, 0.24), t0 + 500);
    expect((await iz.fiyatTik(new Date(t0 + 500))).likidasyon).toBe(1);
    tikEkle('BTC', fiyatPayda(pos.entryPrice, liq, 0.1), t0 + 1_000);
    expect((await iz.fiyatTik(new Date(t0 + 1_000))).likidasyon).toBe(0);
    // Bellek sıfırlansa (yeniden başlatma) da ikinci mesaj yok: DB tekilliği.
    expect((await izleyiciKur().fiyatTik(new Date(t0 + 1_000))).likidasyon).toBe(0);

    const m = await mesajlar(A, 'LIQUIDATION_CLOSE');
    expect(m).toHaveLength(1);
    expect(await mesajlar(C)).toHaveLength(0);
    expect(m[0]!).toMatchObject({ notice: true, eventKey: `liq:${id}`, pushedAt: null });
    expect(m[0]!.data).toMatchObject({ positionId: id, market: 'BTC', side: 'long', liq: expect.closeTo(liq, 2) });
    expect(pushMock).not.toHaveBeenCalled();

    const z = await request(app).get('/sk/agent/notices').set('Authorization', tok(A));
    expect(z.body.notices).toHaveLength(1);
    expect(z.body.notices[0]).toMatchObject({ kind: 'liquidation', title: { en: 'Liquidation is close · BTC LONG' }, read: false, pushed: false });
  });

  it('short pozisyon da (yön bağımsız); opt-in → TEK push, şablon + konu + veri', async () => {
    await prisma.skAgentPreference.create({ data: { userId: B, notifyOptIn: true } });
    const { id, pos, liq } = await pozisyonAc(B, 'ETH', 'short', 4_000, 20, t0);
    expect(liq).toBeGreaterThan(pos.entryPrice);
    const iz = izleyiciKur();
    tikEkle('ETH', fiyatPayda(pos.entryPrice, liq, 0.2), t0);
    expect((await iz.fiyatTik(new Date(t0))).likidasyon).toBe(1);
    expect((await izleyiciKur().fiyatTik(new Date(t0))).likidasyon).toBe(0);
    expect(pushMock).toHaveBeenCalledTimes(1);
    expect(pushMock.mock.calls[0]![0]).toMatchObject({ userId: B, topic: 'TRADE', templateKey: 'sk_liquidation_close', data: { market: 'ETH', side: 'SHORT' } });
    const m = await mesajlar(B, 'LIQUIDATION_CLOSE');
    expect(m[0]!.eventKey).toBe(`liq:${id}`);
    expect(m[0]!.pushedAt).not.toBeNull();
  });

  // DERSLER KARAR 45: Classic'te açılan SK_1 pozisyonu (h.30 tek defter) aynı ¾
  // kuralıyla uyarı alır; kanal SK·AI'nin kendisi, push yalnız oyuncunun
  // "three moments" anahtarıyla. Süzgeç bilerek YOK.
  it('KARAR 45 · Classic SK_1 satırı (MARKETPLACE, skMode null) da ¾ uyarısı alır; push yalnız opt-in ile', async () => {
    const classicAc = async (uid: string, m: MarketId, openedAt: number) => {
      const id = `classic-${uid}-${m}-${openedAt}`;
      const pos = openPosition({ id, market: MARKET_BY_ID[m], side: 'long', margin: 100, leverage: 10, markPrice: 100_000, now: openedAt, keyboardId: VARSAYILAN_KLAVYE });
      const alanlar = klasikSatiri(pos, MARKET_BY_ID[m]);
      const row = await prisma.activeMission.create({ data: { id, userId: uid, source: 'MARKETPLACE', ...alanlar, feeSnapshot: alanlar.feeSnapshot as unknown as Prisma.InputJsonValue } });
      expect(klasikSatirMi(row)).toBe(true);
      return { id, pos, liq: markPosition(pos, 100_000, openedAt).liqPrice };
    };
    const a = await classicAc(A, 'BTC', t0); // tercih yok → push yok
    await prisma.skAgentPreference.create({ data: { userId: B, notifyOptIn: true } });
    await classicAc(B, 'BTC', t0); // opt-in → tek push
    const iz = izleyiciKur();
    tikEkle('BTC', fiyatPayda(a.pos.entryPrice, a.liq, 0.24), t0);
    expect((await iz.fiyatTik(new Date(t0))).likidasyon).toBe(2);
    expect((await izleyiciKur().fiyatTik(new Date(t0))).likidasyon).toBe(0);

    const mA = await mesajlar(A, 'LIQUIDATION_CLOSE');
    expect(mA).toHaveLength(1);
    expect(mA[0]!).toMatchObject({ notice: true, eventKey: `liq:${a.id}`, pushedAt: null });
    const mB = await mesajlar(B, 'LIQUIDATION_CLOSE');
    expect(mB).toHaveLength(1);
    expect(mB[0]!.pushedAt).not.toBeNull();
    expect(pushMock).toHaveBeenCalledTimes(1);
    expect(pushMock.mock.calls[0]![0]).toMatchObject({ userId: B, templateKey: 'sk_liquidation_close' });

    // Süzgeç kaynakta da yok: izleyici yalnız `rulesVersion SK_1` + OPEN okur.
    const kaynak = readFileSync(join(__dirname, '../../src/features/sk-ajan/ajan.izleyici.ts'), 'utf8');
    expect(kaynak).toContain("prisma.activeMission.findMany({ where: { rulesVersion: 'SK_1', status: 'OPEN' } })");
  });
});

// ── J6 ───────────────────────────────────────────────────────────────────────
describe('J6 · kesim haberi (sk:cutoff aboneliği)', () => {
  const W = utcMidnight(Date.parse('2026-09-30T05:00:00Z'));
  const kayit = (uid: string, odul: boolean) =>
    prisma.skCutoff.create({
      data: {
        userId: uid, windowStart: new Date(W), cutoffAt: new Date(W + 86_400_000), lines: [],
        totalKey: odul ? 12_000_000n : 0n, h2oCenti: odul ? 400 : 0, goldPaid: odul ? 10 : 0, goldQty: odul ? '10' : '0',
        summary: odul ? '+0.12 KEYS · +4 H2O · +10 gold' : 'No rank in a paid top 100 this time.', digest: `d-${uid}`, paidAt: odul ? new Date() : null,
      },
    });

  beforeAll(async () => {
    await temizle();
    await ajanAc();
    await prisma.skAgentPreference.create({ data: { userId: A, notifyOptIn: true } });
    await kayit(A, true);
    await kayit(B, false);
    await kayit(C, true); // bayrak dışı
  });

  it('gerçek yayın (`yayinla sk:cutoff`) → abone izleyici yazar: ödül indi / ödül yok; push yalnız opt-in', async () => {
    const iz = izleyiciKur();
    const dinleyici = redisClient.duplicate();
    await dinleyici.connect();
    const islenen: Promise<boolean>[] = [];
    await dinleyici.subscribe(SK_YAYIN_KANALI, (m) => { islenen.push(iz.kanalMesaji(m)); });
    try {
      await yayinla('sk:cutoff', { windowStart: new Date(W).toISOString() });
      for (let i = 0; i < 50 && islenen.length === 0; i++) await new Promise((r) => setTimeout(r, 20));
      expect(await Promise.all(islenen)).toContain(true);
    } finally {
      await dinleyici.unsubscribe(SK_YAYIN_KANALI);
      await dinleyici.close();
    }
    const a = await mesajlar(A);
    expect(a.map((x) => x.kind)).toEqual(['CUTOFF_REWARD']);
    expect(a[0]!).toMatchObject({ notice: true, eventKey: `cutoff:${W}` });
    expect(a[0]!.data).toMatchObject({ keys: 0.12, h2o: 4, gold: 10 });
    expect((await mesajlar(B)).map((x) => x.kind)).toEqual(['CUTOFF_NONE']);
    expect(await mesajlar(C)).toHaveLength(0);
    expect(pushMock).toHaveBeenCalledTimes(1);
    expect(pushMock.mock.calls[0]![0]).toMatchObject({ userId: A, topic: 'SYSTEM', templateKey: 'sk_cutoff_reward', data: { summary: { 'en-US': '+0.1200 KEYS · +4 H2O · +10 gold', 'tr-TR': '+0,1200 KEYS · +4 H2O · +10 gold' } } });
  });

  it('yedek tarama aynı olayı yeniden yazmaz; yönlü/başka kare yok sayılır', async () => {
    const iz = izleyiciKur();
    expect(await iz.kesimTara(new Date())).toEqual({ odul: 0, bos: 0 });
    expect(await iz.kanalMesaji(JSON.stringify({ type: 'sk:update', payload: { tur: 'sk:cutoff', windowStart: new Date(W).toISOString() }, yon: { to: [A] } }))).toBe(false);
    expect(await iz.kanalMesaji(JSON.stringify({ type: 'sk:update', payload: { tur: 'sk:arcade' } }))).toBe(false);
    expect(await iz.kanalMesaji('bozuk')).toBe(false);
    expect(await prisma.skAgentMessage.count()).toBe(2);
    expect(pushMock).not.toHaveBeenCalled(); // yeni olay yok → yeni push yok
    const z = await request(app).get('/sk/agent/notices').set('Authorization', tok(B));
    expect(z.body.notices[0]).toMatchObject({ kind: 'reward', title: { en: 'Cutoff: no reward this time', tr: 'Kesim: bu kez ödül yok' }, body: { en: 'No rank in a paid top 100 this time.' } });
  });

  it('ödül satırı ödenmemişse (paidAt null) "ödül indi" denmez', async () => {
    await prisma.skAgentMessage.deleteMany({});
    await prisma.skCutoff.update({ where: { userId_windowStart: { userId: A, windowStart: new Date(W) } }, data: { paidAt: null } });
    await gercekSaatte(async () => { // Postgres now() ↔ süreç saati: kaydırmada ölçülmez (Blok 136)
      expect(await izleyiciKur().kesimTara(new Date())).toEqual({ odul: 0, bos: 2 });
      expect((await mesajlar(A)).map((x) => x.kind)).toEqual(['CUTOFF_NONE']);
    });
  });
});

// ── J7 ───────────────────────────────────────────────────────────────────────
describe('J7 · ilk 100\'den düşüş', () => {
  const t0 = Date.parse('2026-10-01T15:00:00Z');
  const W = utcMidnight(t0);
  let skorlar: SkorSatiri[] = [];
  const kaynak: LaneSource = { lane: 'tradeAvg', source: 'test:fixture:ajan', skorlar: async () => skorlar, enEskiKayit: async () => null };
  const doldurucu = Array.from({ length: 101 }, (_, i) => `sk_ajan_dolgu_${String(i).padStart(3, '0')}_0000001`);

  beforeAll(async () => {
    await temizle();
    await ajanAc();
    await prisma.user.createMany({
      data: doldurucu.map((id) => ({ id, username: id.slice(8, 28), email: null, isGuest: true, identities: { anonymous: [id] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') })),
    });
    await prisma.skAgentPreference.create({ data: { userId: A, notifyOptIn: true } });
    kaynakTak(kaynak);
  });
  afterAll(() => kaynakSok('tradeAvg'));

  /** Özel oyuncular tam istenen sıraya; kalan sıraları 100 doldurucu sırayla doldurur. */
  const kur = (ozel: Record<string, number>) => {
    const sira = new Map(Object.entries(ozel).map(([u, r]) => [r, u]));
    const toplam = 100 + sira.size;
    let d = 0;
    skorlar = Array.from({ length: toplam }, (_, i) => ({ userId: sira.get(i + 1) ?? doldurucu[d++]!, score: 10_000 - i }));
  };

  it('100 → 101 tek mesaj (+ opt-in push); ilk görülüşte 101 → yok; ikinci tik yazmaz', async () => {
    kur({ [A]: 100, [B]: 102, [C]: 98 });
    const iz = izleyiciKur();
    expect(await iz.boardTik(new Date(t0))).toMatchObject({ dusus: 0 });
    expect((await prisma.skAgentRank.findUniqueOrThrow({ where: { userId_lane_windowStart: { userId: A, lane: 'tradeAvg', windowStart: new Date(W) } } })).inTop).toBe(true);

    kur({ [A]: 101, [B]: 103, [C]: 102 });
    expect((await iz.boardTik(new Date(t0 + 10_000))).dusus).toBe(1); // C de düştü ama bayrak dışı
    expect((await iz.boardTik(new Date(t0 + 20_000))).dusus).toBe(0);
    const m = await mesajlar(A, 'RANK_DROPPED');
    expect(m).toHaveLength(1);
    expect(m[0]!.data).toEqual({ lane: 'tradeAvg', label: 'Craft · trade PnL average', windowStart: new Date(W).toISOString(), before: 100, after: 101 });
    expect(await mesajlar(B)).toHaveLength(0);
    expect(await mesajlar(C)).toHaveLength(0);
    expect((await prisma.skAgentRank.findUniqueOrThrow({ where: { userId_lane_windowStart: { userId: C, lane: 'tradeAvg', windowStart: new Date(W) } } })).inTop).toBe(false);
    expect(pushMock).toHaveBeenCalledTimes(1);
    expect(pushMock.mock.calls[0]![0]).toMatchObject({ userId: A, topic: 'SIGNAL', templateKey: 'sk_rank_dropped', data: { label: 'Craft · trade PnL average', before: '100', after: '101' } });
  });

  it('geri çıkıp (99) yeniden düşünce (101) ikinci olay; before = son görülen sıra', async () => {
    kur({ [A]: 99 });
    const iz = izleyiciKur();
    expect((await iz.boardTik(new Date(t0 + 30_000))).dusus).toBe(0);
    kur({ [A]: 101 });
    // 99 → 101 tek adımda: önceki görülen 99.
    expect((await iz.boardTik(new Date(t0 + 40_000))).dusus).toBe(1);
    const m = await mesajlar(A, 'RANK_DROPPED');
    expect(m.map((x) => [(x.data as { before: number }).before, (x.data as { after: number }).after])).toEqual([[100, 101], [99, 101]]);
  });

  it('iki worker aynı düşüşü farklı anlarda görür → TEK mesaj (geçiş `inTop = true` koşullu)', async () => {
    await prisma.skAgentMessage.deleteMany({ where: { kind: 'RANK_DROPPED' } });
    kur({ [A]: 100 });
    await izleyiciKur().boardTik(new Date(t0 + 50_000));
    kur({ [A]: 101 });
    const [r1, r2] = await Promise.all([izleyiciKur().boardTik(new Date(t0 + 60_000)), izleyiciKur().boardTik(new Date(t0 + 60_001))]);
    expect(r1.dusus + r2.dusus).toBe(1);
    expect(await mesajlar(A, 'RANK_DROPPED')).toHaveLength(1);
  });
});

// ── J8 ───────────────────────────────────────────────────────────────────────
describe('J8 · akış, zil, okundu, imleç, dürtme, tercih', () => {
  const t0 = Date.parse('2026-10-01T16:00:00Z');
  beforeAll(async () => {
    await temizle();
    await ajanAc();
  });

  it('akış DTO + EN/TR metin; zil yalnız üç an; okundu; imleç', async () => {
    kareler.length = 0;
    await prisma.skAgentWatch.create({ data: { userId: A, market: 'SOL' } });
    await prisma.skAgentCondition.create({ data: { userId: A, market: 'SOL', op: 'BELOW', price: '150', thenSide: 'short' } });
    const { pos, liq } = await pozisyonAc(A, 'BTC', 'long', 100_000, 10, t0);
    tikEkle('BTC', liq + 0.1 * (pos.entryPrice - liq), t0);
    tikEkle('SOL', 160, t0 - 4 * 60_000);
    tikEkle('SOL', 145, t0);
    saat = t0;
    const r = await izleyiciKur().fiyatTik(new Date(t0));
    expect(r).toMatchObject({ izleme: 1, kosul: 1, likidasyon: 1 });

    const f = await request(app).get('/sk/agent/feed').set('Authorization', tok(A));
    expect(f.status).toBe(200);
    expect(anahtarlar(f.body)).toEqual(['messages', 'nextCursor', 'unread']);
    expect(f.body.unread).toBe(3);
    expect(anahtarlar(f.body.messages[0])).toEqual(['createdAt', 'data', 'id', 'kind', 'notice', 'noticeKind', 'pushed', 'readAt', 'text']);
    const tur = Object.fromEntries(f.body.messages.map((m: { kind: string; text: { en: string; tr: string } }) => [m.kind, m.text]));
    expect(tur.WATCH_MOVE.en).toBe('SOL moved -9.38% in five minutes. Say "brief sol" for a reading.');
    expect(tur.CONDITION_HIT.en).toBe('SOL is below $150.000, now $145.000. I filled a SHORT on SOL. Press the key if you still want it.');
    expect(tur.CONDITION_HIT.tr).toBe('SOL $150,000 altında, şimdi $145,000. SOL için SHORT formunu doldurdum. Hâlâ istiyorsan tuşa sen bas.');
    expect(tur.LIQUIDATION_CLOSE.en).toMatch(/^Your BTC long is close to liquidation: \$9\d,\d{3}\.\d{2} against \$9\d,\d{3}\.\d{2}\. Say "close" and I arm the key\.$/);

    const z = await request(app).get('/sk/agent/notices').set('Authorization', tok(A));
    expect(z.body.notices.map((n: { kind: string }) => n.kind)).toEqual(['liquidation']);
    expect(anahtarlar(z.body.notices[0])).toEqual(['at', 'body', 'data', 'id', 'kind', 'pushed', 'read', 'title']);

    const s1 = await request(app).get('/sk/agent/feed?limit=2').set('Authorization', tok(A));
    expect(s1.body.messages).toHaveLength(2);
    const s2 = await request(app).get(`/sk/agent/feed?limit=2&cursor=${s1.body.nextCursor}`).set('Authorization', tok(A));
    expect(s2.body.messages).toHaveLength(1);
    expect(s2.body.nextCursor).toBeNull();
    expect(new Set([...s1.body.messages, ...s2.body.messages].map((m: { id: string }) => m.id)).size).toBe(3);
    expect((await request(app).get('/sk/agent/feed?cursor=yok').set('Authorization', tok(A))).status).toBe(400);
    // Başkasının imleci kendi akışında geçersiz.
    expect((await request(app).get(`/sk/agent/feed?cursor=${s1.body.nextCursor}`).set('Authorization', tok(B))).status).toBe(400);

    expect((await request(app).post('/sk/agent/notices/read').set('Authorization', tok(A))).body).toEqual({ read: 1 });
    expect((await request(app).get('/sk/agent').set('Authorization', tok(A))).body.unread).toEqual({ feed: 2, notices: 0 });
    expect((await request(app).post('/sk/agent/feed/read').set('Authorization', tok(A))).body).toEqual({ read: 2 });

    for (let i = 0; i < 50 && kareler.filter((k) => k.payload.tur === 'sk:agent').length < 3; i++) await new Promise((r2) => setTimeout(r2, 20));
    const dürt = kareler.filter((k) => k.payload.tur === 'sk:agent');
    expect(dürt).toHaveLength(3);
    for (const k of dürt) {
      expect(k.yon).toEqual({ to: [A] });
      expect(anahtarlar(k.payload)).toEqual(['at', 'id', 'kind', 'notice', 'tur']);
    }
  });

  it('tercih kapalı doğar; açılır; geçersiz gövde 400', async () => {
    expect((await request(app).get('/sk/agent/notify').set('Authorization', tok(B))).body).toEqual({ optIn: false, moments: ['liquidation', 'reward', 'dropped'] });
    expect((await request(app).put('/sk/agent/notify').set('Authorization', tok(B)).send({ optIn: true })).body.optIn).toBe(true);
    expect((await request(app).get('/sk/agent').set('Authorization', tok(B))).body.notify).toEqual({ optIn: true });
    expect((await request(app).put('/sk/agent/notify').set('Authorization', tok(B)).send({ optIn: 'yes' })).status).toBe(400);
  });

  it('hesap yok → 409 ACCOUNT_REQUIRED', async () => {
    const yok = 'sk_ajan_hesapsiz_00000000001';
    await bayrak(SK_AJAN_BAYRAGI, true);
    const r = await request(app).get('/sk/agent').set('Authorization', tok(yok));
    expect(r.status).toBe(409);
    expect(JSON.stringify(r.body)).toContain('ACCOUNT_REQUIRED');
    await ajanAc();
  });
});

// ── J9 ───────────────────────────────────────────────────────────────────────
describe('J9 · saf kurallar ve şablonlar', () => {
  it('kapsam ve eşikler prototiple bayt-bayt (agent.ts:15-23, :478)', () => {
    expect(AGENT_SCOPE).toEqual({
      standard: { watches: 1, conditions: 0, deep: false, crossMarket: false },
      paragon: { watches: 2, conditions: 1, deep: false, crossMarket: false },
      ancient: { watches: 3, conditions: 2, deep: true, crossMarket: false },
      legendary: { watches: 4, conditions: 3, deep: true, crossMarket: false },
      'ancient-legendary': { watches: 4, conditions: 5, deep: true, crossMarket: true },
      primal: { watches: 4, conditions: 8, deep: true, crossMarket: true },
      pal: { watches: 4, conditions: 12, deep: true, crossMarket: true },
    });
    expect(WATCH_MOVE_PCT).toEqual({ BTC: 0.4, ETH: 0.6, SOL: 0.8, JUP: 1.2 });
    expect(WATCH_WINDOW_MS).toBe(300_000);
    expect(LIKIDASYON_KALAN_PAY).toBe(0.25);
  });

  it('watchMove · conditionMet · likidasyonYakinMi · ilkYuzdenDustuMu sınırları', () => {
    const now = 1_000_000;
    expect(watchMove('ETH', [{ at: now - 120_000, price: 1_000 }, { at: now, price: 1_006 }], now)).toBeCloseTo(0.6, 9);
    expect(watchMove('ETH', [{ at: now - 120_000, price: 1_000 }, { at: now, price: 1_005.9 }], now)).toBeNull();
    expect(watchMove('JUP', [{ at: now - 300_001, price: 1 }, { at: now, price: 2 }], now)).toBeNull();
    expect(conditionMet({ op: 'above', price: 10 }, 10)).toBe(true);
    expect(conditionMet({ op: 'above', price: 10 }, 9.99)).toBe(false);
    expect(conditionMet({ op: 'below', price: 10 }, 10)).toBe(true);
    expect(conditionMet({ op: 'below', price: 10 }, 10.01)).toBe(false);
    expect(likidasyonYakinMi(100, 90, 92.4)).toBe(true);
    expect(likidasyonYakinMi(100, 90, 92.5)).toBe(false);
    expect(likidasyonYakinMi(100, 110, 107.6)).toBe(true);
    expect(likidasyonYakinMi(100, 100, 100)).toBe(false);
    expect(ilkYuzdenDustuMu(100, 101)).toBe(true);
    expect(ilkYuzdenDustuMu(101, 102)).toBe(false);
    expect(ilkYuzdenDustuMu(100, 100)).toBe(false);
    expect(ilkYuzdenDustuMu(null, 101)).toBe(false);
    expect(odulVarMi({ totalKeyUnits: 0, h2o: 0, gold: 1 })).toBe(true);
    expect(odulVarMi({ totalKeyUnits: 0, h2o: 1, gold: 0 })).toBe(true);
    expect(odulVarMi({ totalKeyUnits: 1, h2o: 0, gold: 0 })).toBe(true);
    expect(odulVarMi({ totalKeyUnits: 0, h2o: 0, gold: 0 })).toBe(false);
  });

  it('metinler: AGENT_SAYS EN aynen, zil satırları aynen', () => {
    expect(AGENT_SAYS.watchMove('BTC', 0.4).en).toBe('BTC moved +0.40% in five minutes. Say "brief btc" for a reading.');
    expect(AGENT_SAYS.rankDropped('trade PnL average', 100, 101).en).toBe('We slipped out of the top 100 on trade PnL average: #100 to #101. One good trade climbs back.');
    expect(AGENT_SAYS.liquidationClose('BTC', 'long', 91_000, 90_500).en).toBe('Your BTC long is close to liquidation: $91,000.00 against $90,500.00. Say "close" and I arm the key.');
    expect(AGENT_SAYS.conditionHit({ market: 'SOL', op: 'above', price: 100, then: null }, 101).en).toBe('SOL is above $100.000, now $101.000.');
    expect(bildirimMetni('LIQUIDATION_CLOSE', { positionId: 'p', market: 'BTC', side: 'short', price: 91_000, liq: 92_000 })).toEqual({
      title: { en: 'Liquidation is close · BTC SHORT', tr: 'Likidasyon yakın · BTC SHORT' },
      body: { en: 'Price $91,000.00, liquidation at $92,000.00.', tr: 'Fiyat $91.000,00, likidasyon $92.000,00.' },
    });
    expect(bildirimMetni('RANK_DROPPED', { lane: 'play', label: 'Play · cryptomarket', windowStart: 'w', before: 100, after: 101 })?.title.en).toBe('Out of the top 100 · Play · cryptomarket');
    expect(bildirimMetni('WATCH_MOVE', { market: 'BTC', pct: 1 })).toBeNull();
  });

  it('push şablonları seed\'de: dört anahtar, EN + TR, deepLink iOS kabul kümesinde, fiyatlı gövde "Live Data · Virtual $" (canlı dil, Reader 10-06)', () => {
    const IOS_KABUL = new Set(['/terminal', '/pro', '/lfa', '/friends', '/dm-inbox', '/activity', '/store', '/signals', '/market/deployments', '/inventory', '/invite']);
    for (const { templateKey } of Object.values(PUSH_SABLONU)) {
      const s = NOTIFICATION_TEMPLATES.find((t) => t.key === templateKey);
      expect(s).toBeDefined();
      expect(s!.variants.map((v) => v.locale).sort()).toEqual(['en-US', 'tr-TR']);
      expect(IOS_KABUL.has(s!.deepLink ?? '')).toBe(true);
      for (const v of s!.variants) if (v.body.includes('{{price}}')) expect(v.body.endsWith(v.locale === 'tr-TR' ? 'Canlı veri · Sanal $.' : 'Live Data · Virtual $.')).toBe(true);
    }
  });
});

// ── J10 ──────────────────────────────────────────────────────────────────────
describe('J10 · üretim fiyat okuyucusu ve worker ritmi', () => {
  const ONEK = `test:sk-ajan:${process.pid}:ticks`;
  afterAll(async () => {
    if (redisClient.isOpen) await redisClient.del(`${ONEK}:BTC:1s`);
  });

  it('ajanFiyatKaynagi: olc = [t−5 sn, t] içindeki SON tik (bayatsa null); ilk = aralıktaki İLK tik', async () => {
    const t = 1_790_000_000_000;
    const k = `${ONEK}:BTC:1s`;
    await redisClient.del(k);
    await redisClient.zAdd(k, [
      { score: t - 300_000, value: `${t - 300_000}:100000` },
      { score: t - 200_000, value: `${t - 200_000}:100100` },
      { score: t - 4_000, value: `${t - 4_000}:100400` },
    ]);
    const f = ajanFiyatKaynagi(redisClient, ONEK);
    expect(await f.olc('BTC', t)).toEqual({ price: 100_400, at: t - 4_000 });
    expect(await f.olc('BTC', t + 1_001)).toBeNull(); // son tik 5,001 sn önce → OFFLINE
    expect(await f.ilk('BTC', t - WATCH_WINDOW_MS, t)).toEqual({ price: 100_000, at: t - 300_000 });
    expect(await f.ilk('BTC', t - 250_000, t)).toEqual({ price: 100_100, at: t - 200_000 });
    expect(await f.olc('ETH', t)).toBeNull();
  });

  it('startSkAjanWorker: üç ritim (1 sn · 10 sn · 60 sn), meşgulken üst üste binmez, durdurulur', async () => {
    jest.useFakeTimers();
    try {
      let bekleyen: (() => void) | null = null;
      const iz = {
        fiyatTik: jest.fn(() => new Promise<Record<string, unknown>>((r) => { bekleyen = () => r({ izleme: 0 }); })),
        boardTik: jest.fn().mockResolvedValue({ dusus: 0 }),
        kesimTara: jest.fn().mockResolvedValue({ odul: 0 }),
        kanalMesaji: jest.fn().mockResolvedValue(false),
      } as unknown as AjanIzleyici;
      const dur = startSkAjanWorker(iz);
      expect([SK_AJAN_FIYAT_MS, SK_AJAN_BOARD_MS, SK_AJAN_KESIM_MS]).toEqual([1_000, 10_000, 60_000]);
      await jest.advanceTimersByTimeAsync(3_000);
      expect(iz.fiyatTik).toHaveBeenCalledTimes(1); // ilki bitmeden ikincisi başlamaz
      (bekleyen as unknown as () => void)();
      await jest.advanceTimersByTimeAsync(1_000);
      expect(iz.fiyatTik).toHaveBeenCalledTimes(2);
      await jest.advanceTimersByTimeAsync(56_000);
      expect(iz.boardTik).toHaveBeenCalledTimes(6);
      expect(iz.kesimTara).toHaveBeenCalledTimes(1);
      dur();
      const sayi = (iz.boardTik as jest.Mock).mock.calls.length;
      await jest.advanceTimersByTimeAsync(60_000);
      expect((iz.boardTik as jest.Mock).mock.calls.length).toBe(sayi);
    } finally {
      jest.useRealTimers();
    }
  });
});
