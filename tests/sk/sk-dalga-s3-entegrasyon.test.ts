/**
 * Server-3 dalgası — birleşim bağları (2026-10-02)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Dört dal (S2-b′ terminal ↔ klavye · S5-a′ LFK/LSA · S5-c′ M4 · S1-h30 Classic)
 * kendi başına yeşildi; birbirini görmeden yazıldıkları için "şu an hangi
 * klavye" ve "maçın kaldıracı" sorularına ayrı cevaplar veriyorlardı. Bu
 * süit birleşim satırlarını sabitler:
 *
 *  E1 — (a) LSA klavyesi = terminalin `kusanilmisKlavye`si: bayrak açıkken
 *       bitmiş deneme önce işlenir (`trialIsle`), oyuncunun kendi klavyesi
 *       gelir. Eski gövde (kendi okuması) varsayılan yuvayı verirdi.
 *  E2 — (a) terminal maç dalı FOCUS pozisyonu seansın DONMUŞ kaldıracıyla
 *       açılır; seans ortasında kuşanma değişse de.
 *  E3 — (b) düello kuruluşu S2-b′ bayrağına bağlı: kapalı → Fun 1,0× · 1 gold
 *       (bataryayı kaldıraçla alıp pozisyonu 1,0× açmak bedelsiz yük olurdu);
 *       açık → kuşanılı klavye.
 *  E4 — (b) düello pozisyonu tarafın anlık görüntü kaldıracıyla açılır;
 *       düello ortasında daha güçlü klavye kuşanmak kaldıracı büyütmez
 *       (batarya maç başında küçük kaldıraçla ödendi).
 *  E5 — S2-b′ × S1-h30: kuşanma ekranının "klavye başına tek açık" sayımı
 *       Classic'in SK_1 satırını (kaynak MARKETPLACE) saymaz — terminal
 *       açılışının yuva kuralıyla aynı (`source: 'SK_TERMINAL'`).
 *  E6 — (f) tek Daily Streak: maç pozisyonu açılışı seriyi AYRICA işlemez
 *       (maçın kendisi tek tetik — odak başlangıcı / düello-royale bitişi);
 *       maç dışı terminal açılışı işler (S2-b′). Açık maç pozisyonu klavye
 *       yuvasını doldurmaz: kuşanma ekranı "boş" derken terminal 409 vermez.
 *  E7 — (b) düello kuruluşu da biten denemeyi önce işler (`macKlavyesiHazirla`
 *       → `trialIsle`): kuşanılı deneme düştüyse oyuncunun kendi klavyesi.
 *  E8–E11 — (f) S1-h30: Classic SK_1 kapanışı 1.3'ün yan etkilerini korur
 *       (`terminal.klasik.kapanis`): elle tek kapanış seri günü (REACTION) +
 *       bildirim + TrueMind + Pro liderlik kaydı; TP bildirimi; "hepsini
 *       kapat" satır başına bildirim/liderlik, seri yok, TrueMind TEK tik;
 *       terminalin kendi satırı bunların hiçbirini almaz.
 */
import request from 'supertest';

import app from '../../src/app';
import { Prisma } from '@prisma/client';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { klavyeYarat } from '../../src/features/sk-klavye/klavye.service';
import { leverageOf } from '../../src/features/sk-klavye/keyboard.rules';
import { kusan, kusanmaDurumu, SK_TERMINAL_KLAVYE_BAYRAGI } from '../../src/features/sk-klavye/kusanma.service';
import { DEMO } from '../../src/features/sk-cekirdek/sk.config';
import { duelloKur } from '../../src/features/sk-arena/duel';
import { pozisyonAc } from '../../src/features/sk-terminal/terminal.service';
import { terminalFiyatKaynagi } from '../../src/features/sk-terminal/terminal.fiyat';
import { seedSkItems } from '../../src/seed/sk-items.seed';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { leaderboardQueue } from '../../src/features/leaderboard/leaderboard.queue';
import * as bildirim from '../../src/features/notification/notification.queue';
import * as seriKapisi from '../../src/features/mission/mission.progress.service';
import * as tme from '../../src/features/tme/tme.service';
import { closeActiveMission, closeAllActiveMissions } from '../../src/features/leverage/activeMission/activeMission.service';
import { pozisyonuKapat } from '../../src/features/sk-terminal/terminal.service';
import { klasikKapanisYanEtkileri } from '../../src/features/sk-terminal/terminal.klasik.kapanis';
import { pnlYuzdesi } from '../../src/features/leaderboard/pnl-yuzdesi';
import { resetDatabase } from '../utils/resetDatabase';

jest.mock('../../src/features/sk-onboarding/strike.fiyat', () => {
  const gercek = jest.requireActual('../../src/features/sk-onboarding/strike.fiyat');
  return { ...gercek, redisFiyatKaynagi: (r?: unknown) => gercek.redisFiyatKaynagi(r, `test:sk-dalga-s3:${process.pid}`) };
});
jest.mock('../../src/features/sk-terminal/terminal.fiyat', () => {
  const gercek = jest.requireActual('../../src/features/sk-terminal/terminal.fiyat');
  return { ...gercek, terminalFiyatKaynagi: (r?: unknown) => gercek.terminalFiyatKaynagi(r, `test:sk-dalga-s3:${process.pid}`) };
});
const TIK = (m: string) => `test:sk-dalga-s3:${process.pid}:${m}:1s`;
const kaynak = terminalFiyatKaynagi();

const hesap = (k: string) => `sk_dalga_s3_${k}_000000000001`;
const DENEME = hesap('deneme'); // E1
const ODAK = hesap('odak'); // E2
const KAPA = hesap('kapa'); // E3 bayrak kapalı (Paragon +3)
const KAPB = hesap('kapb'); // E3 bayrak kapalı rakip
const DA = hesap('duela'); // E4 Standard +0 kuşanılı başlar
const DB = hesap('duelb'); // E4 rakip
const KLASIK = hesap('klasik'); // E5
const SERI = hesap('seri'); // E6
const TA = hesap('triala'); // E7
const TB = hesap('trialb'); // E7 rakip
const CL1 = hesap('klasik1'); // E8 + E11
const CL2 = hesap('klasik2'); // E9
const CL3 = hesap('klasik3'); // E10
const HERKES = [DENEME, ODAK, KAPA, KAPB, DA, DB, KLASIK, SERI, TA, TB, CL1, CL2, CL3];

let anahtarNo = 0;

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100 },
    create: { key, enabled, rolloutPercent: 100, description: 'test' },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* önbellek yumuşak bağımlılık */ }
}

const tok = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;
const post = (yol: string, uid: string, body: object = {}) => request(app).post(yol).set('Authorization', tok(uid)).send(body);

async function hesapAc(id: string) {
  await prisma.user.create({
    data: {
      id, username: id.slice(0, 20), email: null, isGuest: true, identities: { anonymous: [id] },
      provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01'),
    },
  });
  await createMemoryCore(id);
}

const goldVer = (uid: string, n: number) => prisma.$transaction((tx) => addUserItemByCode(tx, uid, 'GOLD', n, 0, 'EARNED', 'UNKNOWN'));
const dolarVer = (uid: string, usd: number) =>
  applyMutation({ userId: uid, kind: 'GENERIC_REWARD', source: 'GAMEPLAY', deltaP1x: usd * 100, idempotencyKey: `test:sk-dalga-s3:${process.pid}:${uid}:${++anahtarNo}`, pool: 'MAIN' });

async function gold(uid: string): Promise<number> {
  const s = await prisma.userItem.findMany({ where: { userId: uid, item: { itemCode: 'GOLD' } } });
  return s.reduce((n, r) => n + r.quantity, 0);
}

async function tikYaz(market: string, price: number, at = Date.now()) {
  await redisClient.zAdd(TIK(market), { score: at, value: `${at}:${price}` });
  await redisClient.pExpire(TIK(market), 120_000);
}

const klavye = (uid: string, g: { tier: 'standard' | 'paragon' | 'ancient'; plus: number; equipped?: boolean; trialEndsAt?: Date | null }) =>
  prisma.$transaction((tx) =>
    klavyeYarat(tx, uid, {
      kind: 'KEYBOARD', tier: g.tier, plus: g.plus, equipped: g.equipped ?? true, trialEndsAt: g.trialEndsAt ?? null,
      origin: 'EARNED', acquisition: 'UNKNOWN', sourceLabel: 'sk-dalga-s3',
    }),
  );

const ac = (uid: string, matchId: string | undefined, market = 'BTC') =>
  pozisyonAc(uid, { marketId: market, side: 'long', margin: 100, mode: 'fun', clientKey: `s3-${++anahtarNo}`, ...(matchId ? { matchId } : {}) } as never, kaynak, new Date());

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await resetDatabase();
  const game = await prisma.game.create({ data: { name: 'gskdalgas3', slug: 'gskdalgas3', description: 'dalga s3 test', status: 'ACTIVE', icon: '', gameCode: 'GSKDALGAS3' } });
  await prisma.item.create({ data: { name: 'Gold', itemCode: 'GOLD', gameId: game.id, description: 'dalga s3 test', imageUrl: '', status: 'ACTIVE' } });
  await seedSkItems(prisma);
  for (const id of HERKES) {
    await hesapAc(id);
    await goldVer(id, 50);
    await dolarVer(id, 5_000);
  }
  await bayrak(SK_KAPI_BAYRAGI, true);
  await bayrak('SK_LFK_ENABLED', true);
  await bayrak(SK_TERMINAL_KLAVYE_BAYRAGI, false);
}, 60_000);

afterAll(async () => {
  if (redisClient.isOpen) {
    for (const m of ['BTC', 'ETH', 'SOL', 'JUP']) await redisClient.del(TIK(m));
    await redisClient.close();
  }
  await prisma.$disconnect();
});

describe('E1 · (a) LSA klavyesi = terminalin kuşanma cevabı', () => {
  it('bayrak açık + kuşanılı deneme bitmiş + kendi klavyesi → deneme EMBER, seans KENDİ klavyesiyle (Standard +2)', async () => {
    await bayrak(SK_TERMINAL_KLAVYE_BAYRAGI, true);
    try {
      await tikYaz('BTC', 100_000);
      const baslangic = new Date(Date.now() - DEMO.trial.durationMs - 3_600_000);
      await prisma.skWallet.create({ data: { userId: DENEME, trialStartedAt: baslangic } });
      const bitis = new Date(baslangic.getTime() + DEMO.trial.durationMs);
      const deneme = await klavye(DENEME, { tier: 'paragon', plus: 0, trialEndsAt: bitis });
      const kendi = await klavye(DENEME, { tier: 'standard', plus: 2, equipped: false });
      const r = await post('/sk/lfk/focus/start', DENEME, { durationS: 60, market: 'BTC' });
      expect(r.status).toBe(201);
      const kaldirac = leverageOf('standard', 2);
      expect([r.body.data.leverage, r.body.data.keyboardId]).toEqual([kaldirac, kendi.id]);
      const [d, k] = await Promise.all([
        prisma.skKeyboard.findUniqueOrThrow({ where: { id: deneme.id } }),
        prisma.skKeyboard.findUniqueOrThrow({ where: { id: kendi.id } }),
      ]);
      expect([d.status, d.equipped, k.equipped]).toEqual(['EMBER', false, true]);
    } finally {
      await bayrak(SK_TERMINAL_KLAVYE_BAYRAGI, false);
    }
  });
});

describe('E2 · (a) FOCUS maç pozisyonu seansın donmuş kaldıracıyla', () => {
  it('Paragon +3 ile başlayan seans 2,3×; ortada Standard +0 kuşanılsa da pozisyon 2,3×; maç dışı pozisyon kuşanılı klavyeden', async () => {
    await bayrak(SK_TERMINAL_KLAVYE_BAYRAGI, true);
    try {
      await tikYaz('BTC', 100_000);
      await klavye(ODAK, { tier: 'paragon', plus: 3 });
      const zayif = await klavye(ODAK, { tier: 'standard', plus: 0, equipped: false });
      const s = await post('/sk/lfk/focus/start', ODAK, { durationS: 60, market: 'BTC' });
      expect([s.status, s.body.data.leverage]).toEqual([201, leverageOf('paragon', 3)]);
      await kusan(ODAK, zayif.id);
      const p = await ac(ODAK, s.body.data.sessionId);
      expect(p.dto.leverage).toBe(leverageOf('paragon', 3));
      const disari = await ac(ODAK, undefined);
      expect(disari.dto.leverage).toBe(leverageOf('standard', 0));
    } finally {
      await bayrak(SK_TERMINAL_KLAVYE_BAYRAGI, false);
    }
  });
});

describe('E3 · (b) düello kuruluşu S2-b′ bayrağına bağlı', () => {
  it('bayrak kapalı → Paragon +3 kuşanılı oyuncu Fun 1,0× · 1 gold öder; pozisyon 1,0×', async () => {
    await tikYaz('BTC', 100_000);
    await klavye(KAPA, { tier: 'paragon', plus: 3 });
    const g0 = await gold(KAPA);
    const d = await duelloKur({ userId: KAPA, elo: 1200 }, { userId: KAPB, elo: 1200 }, 60, 'BTC', new Date());
    const benA = d.aUserId === KAPA;
    expect([benA ? d.aTier : d.bTier, Number(benA ? d.aLeverage : d.bLeverage), benA ? d.aBatteryGold : d.bBatteryGold]).toEqual([null, 1, 1]);
    expect(await gold(KAPA)).toBe(g0 - 1);
    expect((await ac(KAPA, d.id)).dto.leverage).toBe(1);
  });
});

describe('E4 · (b) düello pozisyonu anlık görüntü kaldıracıyla', () => {
  it('Standard +0 ile kurulan düelloda Paragon +3 kuşanmak kaldıracı büyütmez; rakip kendi görüntüsünde', async () => {
    await bayrak(SK_TERMINAL_KLAVYE_BAYRAGI, true);
    try {
      await tikYaz('BTC', 100_000);
      await klavye(DA, { tier: 'standard', plus: 0 });
      const guclu = await klavye(DA, { tier: 'paragon', plus: 3, equipped: false });
      await klavye(DB, { tier: 'paragon', plus: 3 });
      const gA = await gold(DA);
      const d = await duelloKur({ userId: DA, elo: 1200 }, { userId: DB, elo: 1200 }, 60, 'BTC', new Date());
      const benA = d.aUserId === DA;
      expect(Number(benA ? d.aLeverage : d.bLeverage)).toBe(leverageOf('standard', 0));
      expect(Number(benA ? d.bLeverage : d.aLeverage)).toBe(leverageOf('paragon', 3));
      expect(await gold(DA)).toBe(gA - 1);
      await kusan(DA, guclu.id);
      expect((await ac(DA, d.id)).dto.leverage).toBe(leverageOf('standard', 0));
      expect((await ac(DB, d.id)).dto.leverage).toBe(leverageOf('paragon', 3));
      // Maç dışı açılış yeni kuşanılı klavyeden (S2-b′ değişmedi).
      expect((await ac(DA, undefined)).dto.leverage).toBe(leverageOf('paragon', 3));
    } finally {
      await bayrak(SK_TERMINAL_KLAVYE_BAYRAGI, false);
    }
  });
});

describe('E5 · S2-b′ × S1-h30: Classic SK_1 satırı klavye yuvasını doldurmaz', () => {
  it('terminal satırı yuvayı doldurur; aynı satır Classic kaynağına dönünce (MARKETPLACE, skMode null) yuva boş', async () => {
    await bayrak(SK_TERMINAL_KLAVYE_BAYRAGI, true);
    try {
      await tikYaz('BTC', 100_000);
      const p = await ac(KLASIK, undefined);
      expect((await kusanmaDurumu(KLASIK)).openPositionId).toBe(p.dto.id);
      await prisma.activeMission.update({ where: { id: p.dto.id }, data: { source: 'MARKETPLACE', skMode: null } });
      expect((await kusanmaDurumu(KLASIK)).openPositionId).toBeNull();
      // Terminal açılışı da aynı kuralla: varsayılan yuvada yeni pozisyon açılır.
      const yeni = await ac(KLASIK, undefined);
      expect((await kusanmaDurumu(KLASIK)).openPositionId).toBe(yeni.dto.id);
    } finally {
      await bayrak(SK_TERMINAL_KLAVYE_BAYRAGI, false);
    }
  });
});

describe('E6 · (f) tek Daily Streak — maç pozisyonu seriyi ayrıca işlemez', () => {
  it('odak başlangıcı +1; seans içi pozisyon +0; maç dışı terminal açılışı +1', async () => {
    await tikYaz('BTC', 100_000);
    // KARAR 129: SK eylemi zincir saymaz; seri çağrısının tanığı XP_EXECUTE (10) adımı.
    const execs = async () => ((await prisma.userMissionProgress.findUnique({ where: { userId: SERI } }))?.signalXp ?? 0) / 10;
    const e0 = await execs();
    const s = await post('/sk/lfk/focus/start', SERI, { durationS: 60, market: 'BTC' });
    expect(s.status).toBe(201);
    expect(await execs()).toBe(e0 + 1);
    const mp = await ac(SERI, s.body.data.sessionId);
    expect(await execs()).toBe(e0 + 1);
    // Maç pozisyonu açıkken yuva maç dışı açılışa boş (iki kural aynı cevabı verir).
    expect((await kusanmaDurumu(SERI)).openPositionId).toBeNull();
    const dp = await ac(SERI, undefined);
    expect(await execs()).toBe(e0 + 2);
    expect((await kusanmaDurumu(SERI)).openPositionId).toBe(dp.dto.id);
    expect(mp.dto.id).not.toBe(dp.dto.id);
  });
});

describe('E7 · (b) düello kuruluşu biten denemeyi önce işler', () => {
  it('kuşanılı deneme bitmiş + kendi Standard +2 → düello görüntüsü Standard +2, deneme EMBER', async () => {
    await bayrak(SK_TERMINAL_KLAVYE_BAYRAGI, true);
    try {
      await tikYaz('BTC', 100_000);
      const baslangic = new Date(Date.now() - DEMO.trial.durationMs - 3_600_000);
      await prisma.skWallet.create({ data: { userId: TA, trialStartedAt: baslangic } });
      const deneme = await klavye(TA, { tier: 'paragon', plus: 0, trialEndsAt: new Date(baslangic.getTime() + DEMO.trial.durationMs) });
      await klavye(TA, { tier: 'standard', plus: 2, equipped: false });
      const d = await duelloKur({ userId: TA, elo: 1200 }, { userId: TB, elo: 1200 }, 60, 'BTC', new Date());
      const benA = d.aUserId === TA;
      expect([benA ? d.aTier : d.bTier, benA ? d.aPlus : d.bPlus, Number(benA ? d.aLeverage : d.bLeverage)]).toEqual(['standard', 2, leverageOf('standard', 2)]);
      expect((await prisma.skKeyboard.findUniqueOrThrow({ where: { id: deneme.id } })).status).toBe('EMBER');
    } finally {
      await bayrak(SK_TERMINAL_KLAVYE_BAYRAGI, false);
    }
  });
});

describe('E8–E11 · (f) Classic SK_1 kapanışı 1.3 yan etkilerini korur', () => {
  let lb: jest.SpyInstance;
  let bild: jest.SpyInstance;
  let seri: jest.SpyInstance;
  let tik: jest.SpyInstance;
  beforeEach(() => {
    lb = jest.spyOn(leaderboardQueue, 'add').mockImplementation(async () => ({}) as never);
    bild = jest.spyOn(bildirim, 'sendNotificationEvent').mockImplementation(async () => undefined as never);
    seri = jest.spyOn(seriKapisi, 'recordActivity');
    tik = jest.spyOn(tme, 'tickTme').mockImplementation(async () => undefined as never);
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(async () => {
    await leaderboardQueue.close();
    await bildirim.notificationQueue.close();
  });

  /** Terminal satırı açılır, Classic satırına çevrilir (S1-h30 `klasikSatir`: MARKETPLACE · skMode null · MARKET). */
  async function klasikAc(uid: string, ek: { takeProfit?: string } = {}) {
    const p = await ac(uid, undefined);
    await prisma.activeMission.update({ where: { id: p.dto.id }, data: { source: 'MARKETPLACE', skMode: null, keyboardRef: null, mode: 'MARKET', ...ek } });
    return p.dto.id as string;
  }
  const lbKayitlari = (id: string) => lb.mock.calls.filter(([, d]) => (d as { positionId?: string }).positionId === id);
  const bildirimler = (uid: string, sablon: string) => bild.mock.calls.filter(([d]) => d.userId === uid && d.templateKey === sablon);
  const seriCagrilari = (uid: string) => seri.mock.calls.filter(([u, t]) => u === uid && t === 'REACTION');
  const tikler = (uid: string) => tik.mock.calls.filter(([u, k]) => u === uid && k === 'POSITION_CLOSE');

  it('E8 · Classic elle tek kapanış: REACTION + trade_position_closed + TrueMind + Pro liderlik kaydı (net %)', async () => {
    await tikYaz('BTC', 100_000);
    const id = await klasikAc(CL1);
    seri.mockClear();
    await tikYaz('BTC', 101_000);
    const r = await closeActiveMission({ positionId: id, userId: CL1, closeReason: 'MANUAL' });
    expect(r).toBeTruthy();
    const satir = await prisma.activeMission.findUniqueOrThrow({ where: { id } });
    expect(seriCagrilari(CL1)).toHaveLength(1);
    expect(bildirimler(CL1, 'trade_position_closed')).toHaveLength(1);
    expect(tikler(CL1)).toEqual([[CL1, 'POSITION_CLOSE']]);
    const k = lbKayitlari(id);
    expect(k).toHaveLength(1);
    expect(k[0]![1]).toMatchObject({ kind: 'MARKET', userId: CL1, positionId: id });
    expect((k[0]![1] as { pnlPercent: string }).pnlPercent).toBe(pnlYuzdesi(satir.craftedP1x, satir.baseEnergy));
  });

  it('E9 · Classic TP kapanışı: trade_tp_hit (seviyeyle) + liderlik; seri ve TrueMind yok', async () => {
    await tikYaz('BTC', 100_000);
    const id = await klasikAc(CL2, { takeProfit: '105000.000000' });
    const k = await pozisyonuKapat(id, 105_000, new Date(), 'take-profit');
    expect(k).toBeTruthy();
    const b = bildirimler(CL2, 'trade_tp_hit');
    expect(b).toHaveLength(1);
    // KARAR 52 (i): fiyat yuvası iki dilli harita, her dil kendi ayracıyla.
    // KARAR 162 (a)+(e): `{{price}}` artık DOLUM (mark 105.000 × (1 − 1 bp) = 104.989,50; SK kapanış
    // cevabının `exitPrice`'ı); eskiden mark (105.000,00) basıyordu. `{{level}}` seviye, değişmedi.
    const seviye = { 'en-US': '105,000.00', 'tr-TR': '105.000,00' };
    const dolum = { 'en-US': '104,989.50', 'tr-TR': '104.989,50' };
    expect(b[0]![0].data).toMatchObject({ symbol: 'BTC', price: dolum, level: seviye });
    expect(lbKayitlari(id)).toHaveLength(1);
    expect(seriCagrilari(CL2)).toHaveLength(0);
    expect(tikler(CL2)).toHaveLength(0);
  });

  it('E10 · "hepsini kapat": iki Classic satırı → satır başına bildirim + liderlik, seri yok, TrueMind TEK tik (hacim 2)', async () => {
    await tikYaz('BTC', 100_000);
    await tikYaz('ETH', 3_000);
    const a = await klasikAc(CL3);
    const p = await ac(CL3, undefined, 'ETH'); // Classic satırı yuvayı doldurmaz (E5) → ikinci açılış, o da Classic'e
    await prisma.activeMission.update({ where: { id: p.dto.id }, data: { source: 'MARKETPLACE', skMode: null, keyboardRef: null, mode: 'MARKET' } });
    seri.mockClear();
    const kapanan = await closeAllActiveMissions(CL3, undefined, 'MARKETPLACE');
    expect(kapanan).toHaveLength(2);
    expect(bildirimler(CL3, 'trade_position_closed')).toHaveLength(2);
    expect(lbKayitlari(a)).toHaveLength(1);
    expect(lbKayitlari(p.dto.id)).toHaveLength(1);
    // DENETIM-FLOAT A: toplu yol da tekil kuralla, saklanmış satırdan (2 haneye kırpmadan).
    const topluIsler = new Map([a, p.dto.id].map((id) => [id, lbKayitlari(id)[0]![1] as { pnlPercent: string }]));
    for (const id of [a, p.dto.id]) {
      const satir = await prisma.activeMission.findUniqueOrThrow({ where: { id } });
      expect(topluIsler.get(id)!.pnlPercent).toBe(pnlYuzdesi(satir.craftedP1x, satir.baseEnergy));
      // Tekil = toplu: aynı satır iki biçimle aynı işi üretir.
      lb.mockClear();
      // `liquidation`: yan etkisi yalnız liderlik işi (bildirim/seri dalları `manual`/TP/SL'ye ait).
      // Gerçek satır + yüzdesi 2 haneyi aşan ekonomi (−12.3456789 %): eski toplu yol 2 haneye kırpıyordu.
      for (const r of [satir, { ...satir, craftedP1x: new Prisma.Decimal('-123.456789'), baseEnergy: new Prisma.Decimal('1000') }]) {
        lb.mockClear();
        klasikKapanisYanEtkileri(r, 'liquidation', 100_000, true);
        klasikKapanisYanEtkileri(r, 'liquidation', 100_000, false);
        const [t, s] = lbKayitlari(id).map(([, d]) => d);
        expect(t).toEqual(s);
        expect((t as { pnlPercent: string }).pnlPercent).toBe(pnlYuzdesi(r.craftedP1x, r.baseEnergy));
      }
    }
    expect(seriCagrilari(CL3)).toHaveLength(0);
    expect(tikler(CL3)).toEqual([[CL3, 'POSITION_CLOSE', { volume: 2, crestSteps: 1 }]]);
  });

  it('E11 · terminalin kendi satırı (SK_TERMINAL) elle kapanınca 1.3 yan etkisi almaz', async () => {
    await tikYaz('BTC', 100_000);
    const p = await ac(CL1, undefined);
    seri.mockClear();
    const k = await pozisyonuKapat(p.dto.id, 100_000, new Date(), 'manual');
    expect(k).toBeTruthy();
    expect(lbKayitlari(p.dto.id)).toHaveLength(0);
    expect(bildirimler(CL1, 'trade_position_closed')).toHaveLength(0);
    expect(seriCagrilari(CL1)).toHaveLength(0);
    expect(tikler(CL1)).toHaveLength(0);
  });
});
