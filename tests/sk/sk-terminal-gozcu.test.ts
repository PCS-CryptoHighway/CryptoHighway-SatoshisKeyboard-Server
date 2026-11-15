/**
 * SK terminali gözcüsü — `terminal.gozcu` (M1-D S1-c, 2026-09-27; not §4.4 · §4.5 · §7.2)
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  G1 — SL (long) ve TP (short): tetik fiyatında GERÇEK kapanış; ödeme =
 *       kuralın `closePosition` ödemesi (cent), tek `SK_POSITION_CLOSE`.
 *  G2 — trailing: çapa bellekte her tikte ilerler, DB'ye ≤ 1 yazma/s, bekleyen
 *       çapa ≤ 1 s'de yazılır; koşullu yazma geri almaz; yeniden başlatmada
 *       çapa DB'den; çapadan %trail düşüşte TRAILING_STOP.
 *  G3 — likidasyon: payout 0, costs.close dolu, net −teminat, bildirim.
 *  G4 — OFFLINE: `meta.ts` 6 s eski ya da yok ⇒ tetik YOK, çapa YOK; nabız
 *       `feed: offline`; geri gelince o anki tikle kapanır. Geçiş logu bir kez.
 *  G5 — boot gözlem penceresi: pencere içinde kapatmaz, sonra kapatır.
 *  G6 — olaylar: açılış CREATED · tetik UPDATED · kapanış CLOSED (+`skTrade`
 *       = imzalı karne, `craftedP1x` = net); gözcü değişimi DB'den okur.
 *  G7 — yarış: manuel uç önce kapattıysa gözcü ikinci kez ÖDEMEZ.
 *  G8 — bayraktan bağımsız: `SK_TERMINAL_ENABLED` kapalıyken de kapatır.
 *  G9 — kapanış anahtarı (S1-b.2 sapma iii): aynı `clientKey` 200, başka
 *       anahtar ya da anahtarsız kapanış ("hepsini kapat") 409.
 *
 * Redis tümüyle sahte (yayın ve nabız yakalanır; canlı kanala yazılmaz).
 * Fiyat kaynağı bellekte (terminalin `olc`/`son` sözleşmesi, `TAZE_MS` aynı).
 */
process.env.LIQUIDATION_OBSERVE_ONLY_MS = '0';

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
  subscriber: { subscribe: jest.fn().mockResolvedValue(undefined), unsubscribe: jest.fn().mockResolvedValue(undefined) },
}));

jest.mock('../../src/features/notification/notification.queue', () => ({
  NOTIFICATION_QUEUE_NAME: 'notification-event-queue',
  notificationQueue: { add: jest.fn().mockResolvedValue(undefined) },
  sendNotificationEvent: jest.fn().mockResolvedValue(undefined),
  sendNotificationEventBulk: jest.fn().mockResolvedValue(undefined),
}));

import prisma from '../../src/core/config/db';
import logger from '../../src/core/config/logger';
import { publisher } from '../../src/core/config/redis';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { sendNotificationEvent } from '../../src/features/notification/notification.queue';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import type { MarketId } from '../../src/features/sk-cekirdek/sk.config';
import { closePosition } from '../../src/features/sk-piyasa/perps.rules';
import { kapanisOdemesiAsagiP1x } from '../../src/features/sk-terminal/p1x';
import { satirdanPozisyon } from '../../src/features/sk-terminal/terminal.adapter';
import { TAZE_MS, type TerminalFiyatKaynagi } from '../../src/features/sk-terminal/terminal.fiyat';
import { SK_TERMINAL_HEARTBEAT_KEY, TerminalGozcusu } from '../../src/features/sk-terminal/terminal.gozcu';
import { SK_TERMINAL_BAYRAGI } from '../../src/features/sk-terminal/terminal.route';
import {
  pozisyonAc,
  pozisyonuKapatUc,
  sk1SatirlariniKapat,
  tetikleriGuncelle,
} from '../../src/features/sk-terminal/terminal.service';
import { resetDatabase } from '../utils/resetDatabase';

const yayin = publisher.publish as unknown as jest.Mock;
const nabizYaz = publisher.setEx as unknown as jest.Mock;

// ── Bellek fiyat kaynağı (terminal sözleşmesi) ───────────────────────────────
const tikler = new Map<MarketId, { price: number; at: number }>();
const kaynak: TerminalFiyatKaynagi = {
  async olc(sym, t) {
    const x = tikler.get(sym);
    return x && x.at <= t && t - x.at <= TAZE_MS ? x : null;
  },
  async son(sym) {
    return tikler.get(sym) ?? null;
  },
};

let seq = 0;
async function oyuncu(): Promise<string> {
  const id = `sk_gozcu_${process.pid}_${String(++seq).padStart(3, '0')}`;
  await prisma.user.create({
    data: {
      id, username: id.slice(-20), email: null, isGuest: true, identities: { anonymous: [id] },
      provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01'),
    },
  });
  await createMemoryCore(id); // MAIN 30 $
  await prisma.$transaction((tx) => addUserItemByCode(tx, id, 'GOLD', 5, 0, 'EARNED', 'UNKNOWN'));
  return id;
}

type Tetik = { tp?: number | null; sl?: number | null; trailPct?: number | null };
async function ac(uid: string, side: 'long' | 'short', t: Tetik = {}, now = Date.now()) {
  tikler.set('BTC', { price: 100, at: now });
  const { dto } = await pozisyonAc(uid, { marketId: 'BTC', side, margin: 10, mode: 'fun', clientKey: `open-${uid}-${now}`, ...t }, kaynak, new Date(now));
  return prisma.activeMission.findUniqueOrThrow({ where: { id: dto.id } });
}

const satir = (id: string) => prisma.activeMission.findUniqueOrThrow({ where: { id } });
const kapanisSayisi = (id: string) => prisma.economyMutation.count({ where: { idempotencyKey: `sk-pos-close:${id}` } });
const olaylar = (type: string, id: string) =>
  yayin.mock.calls
    .filter((c) => c[0] === 'activeMissions:change')
    .map((c) => JSON.parse(c[1] as string))
    .filter((e) => e.type === type && e.payload.id === id);

/**
 * Kuralın beklenen ödemesi (cent) — satırdan kurulan pozisyonla. X263 (KARAR 160 a):
 * eskiden `Math.round` (en yakın cent) idi; ödeme artık cent'e AŞAĞI
 * (`kapanisOdemesiAsagiP1x`) — G1'in tam eşitliği bu kuralı çiviler.
 */
async function beklenenOdeme(id: string, price: number, now: number, reason: 'stop-loss' | 'take-profit' | 'trailing-stop' | 'liquidation') {
  const r = await satir(id);
  return kapanisOdemesiAsagiP1x(closePosition(satirdanPozisyon(r), price, now, reason).payout);
}

function sonNabiz() {
  const n = nabizYaz.mock.calls.filter((c) => c[0] === SK_TERMINAL_HEARTBEAT_KEY);
  return JSON.parse(n[n.length - 1][2] as string);
}

let g: TerminalGozcusu;

beforeAll(async () => {
  await resetDatabase();
  const game = await prisma.game.create({
    data: { name: 'gskg', slug: 'gskg', description: 'watcher test', status: 'ACTIVE', icon: '', gameCode: 'GSKG' },
  });
  await prisma.item.create({
    data: { name: 'Gold', itemCode: 'GOLD', gameId: game.id, description: 'watcher test', imageUrl: '', status: 'ACTIVE' },
  });
}, 120_000);

beforeEach(() => {
  g = new TerminalGozcusu();
  tikler.clear();
});

afterEach(() => g.durdur());

afterAll(async () => {
  delete process.env.LIQUIDATION_OBSERVE_ONLY_MS;
  await prisma.$disconnect();
});

describe('G1 — SL ve TP gerçek kapanış', () => {
  it('long SL 95: 96 açık kalır, 94,9 STOP_LOSS; ödeme kuralın ödemesi, tek kapanış', async () => {
    const u = await oyuncu();
    const r = await ac(u, 'long', { sl: 95 });
    g.ekle(r);
    const t0 = Date.now();
    await g.tik({ BTC: 96 }, t0, t0);
    expect((await satir(r.id)).status).toBe('OPEN');

    const t1 = t0 + 500;
    const beklenen = await beklenenOdeme(r.id, 94.9, t1, 'stop-loss');
    await g.tik({ BTC: 94.9 }, t1, t1);
    const s = await satir(r.id);
    expect(s.status).toBe('CLOSED');
    expect(s.closeReason).toBe('STOP_LOSS');
    expect(Number(s.payoutP1x)).toBe(beklenen);
    expect(await kapanisSayisi(r.id)).toBe(1);
    expect(g.izlenenSayisi).toBe(0);
  });

  it('short TP 90: 89 TAKE_PROFIT', async () => {
    const u = await oyuncu();
    const r = await ac(u, 'short', { tp: 90 });
    g.ekle(r);
    const t = Date.now();
    await g.tik({ BTC: 91 }, t, t);
    expect((await satir(r.id)).status).toBe('OPEN');
    await g.tik({ BTC: 89 }, t + 500, t + 500);
    const s = await satir(r.id);
    expect(s.closeReason).toBe('TAKE_PROFIT');
    expect(await kapanisSayisi(r.id)).toBe(1);
  });

  it('başka pazarın fiyatı tetiklemez (BTC pozisyonu, yalnız ETH tiki)', async () => {
    const u = await oyuncu();
    const r = await ac(u, 'long', { sl: 95 });
    g.ekle(r);
    const t = Date.now();
    await g.tik({ ETH: 1 }, t, t);
    expect((await satir(r.id)).status).toBe('OPEN');
  });
});

describe('G2 — trailing çapası', () => {
  it('bellekte her tikte ilerler, DB ≤ 1/s, bekleyen ≤ 1 s içinde yazılır, düşüşte TRAILING_STOP', async () => {
    const u = await oyuncu();
    const r = await ac(u, 'long', { trailPct: 5 });
    expect(Number(r.trailAnchor)).toBe(Number(r.deploymentIndex)); // açılış çapası = giriş (kaymalı)
    g.ekle(r);
    const t0 = Date.now();

    await g.tik({ BTC: 110 }, t0, t0);
    expect(g.izlenenPozisyon(r.id)?.trailAnchor).toBe(110);
    expect(Number((await satir(r.id)).trailAnchor)).toBe(110);

    await g.tik({ BTC: 112 }, t0 + 400, t0 + 400);
    expect(g.izlenenPozisyon(r.id)?.trailAnchor).toBe(112);
    expect(Number((await satir(r.id)).trailAnchor)).toBe(110); // ≤ 1 yazma/s

    await g.tik({ BTC: 111 }, t0 + 1_100, t0 + 1_100); // çapa ilerlemedi ama bekleyen yazılır
    expect(Number((await satir(r.id)).trailAnchor)).toBe(112);

    // Yeniden başlatma: yeni gözcü çapayı DB'den alır.
    const yeni = new TerminalGozcusu();
    yeni.ekle(await satir(r.id));
    expect(yeni.izlenenPozisyon(r.id)?.trailAnchor).toBe(112);

    // 112 × 0,95 = 106,4 → 106,5 açık, 106,3 kapanır.
    await g.tik({ BTC: 106.5 }, t0 + 1_600, t0 + 1_600);
    expect((await satir(r.id)).status).toBe('OPEN');
    await g.tik({ BTC: 106.3 }, t0 + 2_100, t0 + 2_100);
    const s = await satir(r.id);
    expect(s.closeReason).toBe('TRAILING_STOP');
    expect(await kapanisSayisi(r.id)).toBe(1);
  });

  it('koşullu yazma: DB çapası daha ilerideyse geç kalan yazma onu GERİ ALMAZ', async () => {
    const u = await oyuncu();
    const r = await ac(u, 'long', { trailPct: 5 });
    g.ekle(r);
    await prisma.activeMission.update({ where: { id: r.id }, data: { trailAnchor: '120' } });
    const t = Date.now();
    await g.tik({ BTC: 110 }, t, t);
    expect(Number((await satir(r.id)).trailAnchor)).toBe(120);
  });

  it('short: çapa yalnız aşağı iner', async () => {
    const u = await oyuncu();
    const r = await ac(u, 'short', { trailPct: 5 });
    g.ekle(r);
    const t = Date.now();
    await g.tik({ BTC: 95 }, t, t);
    await g.tik({ BTC: 97 }, t + 1_100, t + 1_100);
    expect(g.izlenenPozisyon(r.id)?.trailAnchor).toBe(95);
    expect(Number((await satir(r.id)).trailAnchor)).toBe(95);
  });
});

describe('G3 — likidasyon', () => {
  it('payout 0 · costs.close dolu · net −teminat · bildirim', async () => {
    const u = await oyuncu();
    const r = await ac(u, 'long');
    g.ekle(r);
    const t = Date.now();
    await g.tik({ BTC: 0.1 }, t, t);
    const s = await satir(r.id);
    expect(s.closeReason).toBe('LIQUIDATION');
    expect(Number(s.payoutP1x)).toBe(0);
    expect(Number(s.costCloseP1x)).toBeGreaterThan(0);
    expect(Number(s.craftedP1x)).toBe(-Number(s.baseEnergy));
    expect(sendNotificationEvent).toHaveBeenCalledWith(expect.objectContaining({ userId: u, templateKey: 'mission_failed' }));
  });
});

describe('G4 — OFFLINE (tek sayı: 5 s)', () => {
  it('meta.ts 6 s eski ya da yok: tetik yok, çapa yok; geri gelince o anki tikle kapanır', async () => {
    const u = await oyuncu();
    const r = await ac(u, 'long', { sl: 95, trailPct: 5 });
    g.ekle(r);
    const now = Date.now();
    await g.tik({ BTC: 50 }, now - (TAZE_MS + 1_000), now);
    await g.tik({ BTC: 200 }, null, now);
    expect((await satir(r.id)).status).toBe('OPEN');
    const acilisCipasi = Number(r.trailAnchor);
    expect(g.izlenenPozisyon(r.id)?.trailAnchor).toBe(acilisCipasi);
    expect(Number((await satir(r.id)).trailAnchor)).toBe(acilisCipasi);
    expect(g.besleme).toBe('offline');

    // Tam 5 s canlıdır (sınır dahil).
    await g.tik({ BTC: 99 }, now - TAZE_MS, now);
    expect(g.besleme).toBe('live');
    expect((await satir(r.id)).status).toBe('OPEN');

    await g.tik({ BTC: 94 }, now + 500, now + 500);
    expect((await satir(r.id)).closeReason).toBe('STOP_LOSS');
  });

  it('nabız: {ts, feed, open}; olay gelmese de 5 s sonra offline; geçiş logu bir kez', async () => {
    const warn = jest.spyOn(logger, 'warn');
    const t = Date.now();
    await g.tik({ BTC: 100 }, t, t);
    let son = sonNabiz();
    expect(son).toEqual({ ts: t, feed: 'live', open: 0 });

    g.nabiz(t + TAZE_MS + 1);
    g.nabiz(t + TAZE_MS + 2_001);
    await g.tik({ BTC: 100 }, t - 10_000, t + TAZE_MS + 3_000);
    son = sonNabiz();
    expect(son.feed).toBe('offline');
    expect(warn.mock.calls.filter((c) => (c as unknown[])[0] === 'sk-terminal:feed.offline')).toHaveLength(1);
    warn.mockRestore();
  });
});

describe('G5 — boot gözlem penceresi', () => {
  it('pencere içinde kapatmaz, pencere bitince taze tikle kapatır', async () => {
    const u = await oyuncu();
    const r = await ac(u, 'long', { sl: 95 });
    const t = Date.now();
    g.baslat({ startedAt: t, windowMs: 60_000 });
    g.ekle(r);
    await g.tik({ BTC: 90 }, t + 1_000, t + 1_000);
    expect((await satir(r.id)).status).toBe('OPEN');
    await g.tik({ BTC: 90 }, t + 61_000, t + 61_000);
    expect((await satir(r.id)).closeReason).toBe('STOP_LOSS');
  });
});

describe('G6 — olaylar ve değişim', () => {
  it('açılış CREATED · tetik UPDATED (gözcü DB\'den okur) · kapanış CLOSED + skTrade', async () => {
    const u = await oyuncu();
    const r = await ac(u, 'long');
    expect(olaylar('CREATED', r.id)).toHaveLength(1);

    await g.olay('CREATED', r.id);
    expect(g.izlenenPozisyon(r.id)?.sl).toBeNull();

    tikler.set('BTC', { price: 100, at: Date.now() });
    await tetikleriGuncelle(u, r.id, { sl: 97 }, kaynak);
    expect(olaylar('UPDATED', r.id)).toHaveLength(1);
    await g.olay('UPDATED', r.id);
    expect(g.izlenenPozisyon(r.id)?.sl).toBe(97);

    const t = Date.now();
    await g.tik({ BTC: 96 }, t, t);
    const s = await satir(r.id);
    expect(s.closeReason).toBe('STOP_LOSS');
    expect(Number(s.craftedP1x)).toBe(Number(s.payoutP1x) - Number(s.baseEnergy));

    const [kapanis] = olaylar('CLOSED', r.id);
    expect(kapanis.payload.status).toBe('CLOSED');
    expect(kapanis.payload.skTrade).toEqual(expect.objectContaining({ id: r.id, reason: 'stop-loss', payoutUsd: Number(s.payoutP1x) / 100 }));
    expect(Object.keys(kapanis.payload.skTrade)).toEqual(
      expect.arrayContaining(['signature', 'signatureKeyId', 'signatureVersion', 'costs', 'pnlNetUsd']),
    );

    await g.olay('CLOSED', r.id);
    expect(g.izlenenPozisyon(r.id)).toBeUndefined();
  });
});

describe('G7 — manuel uçla yarış', () => {
  it('manuel önce kapattıysa gözcü ikinci kez ödemez', async () => {
    const u = await oyuncu();
    const r = await ac(u, 'long', { sl: 95 });
    g.ekle(r);
    tikler.set('BTC', { price: 94, at: Date.now() });
    await pozisyonuKapatUc(u, r.id, `close-${r.id}`, kaynak);
    const t = Date.now();
    await g.tik({ BTC: 94 }, t, t);
    const s = await satir(r.id);
    expect(s.closeReason).toBe('MANUAL');
    expect(await kapanisSayisi(r.id)).toBe(1);
    expect(g.izlenenSayisi).toBe(0);
  });
});

describe('G8 — bayraktan bağımsız', () => {
  it('SK_TERMINAL_ENABLED kapalıyken de tetik kapatır', async () => {
    await prisma.featureFlag.upsert({
      where: { key: SK_TERMINAL_BAYRAGI },
      update: { enabled: false },
      create: { key: SK_TERMINAL_BAYRAGI, enabled: false, rolloutPercent: 100, description: 'test' },
    });
    const u = await oyuncu();
    const r = await ac(u, 'long', { sl: 95 });
    g.ekle(r);
    const t = Date.now();
    await g.tik({ BTC: 94 }, t, t);
    expect((await satir(r.id)).closeReason).toBe('STOP_LOSS');
  });
});

describe('G9 — kapanış anahtarı (sapma iii kapandı)', () => {
  it('aynı clientKey 200 aynı karne; başka anahtar 409', async () => {
    const u = await oyuncu();
    const r = await ac(u, 'long');
    tikler.set('BTC', { price: 101, at: Date.now() });
    const a = await pozisyonuKapatUc(u, r.id, 'close-key-A1', kaynak);
    const b = await pozisyonuKapatUc(u, r.id, 'close-key-A1', kaynak);
    expect(b).toEqual(a);
    await expect(pozisyonuKapatUc(u, r.id, 'close-key-B2', kaynak)).rejects.toMatchObject({ statusCode: 409, code: 'POSITION_STATE_CHANGED' });
    expect(await kapanisSayisi(r.id)).toBe(1);
  });

  it('"hepsini kapat" MANUAL yazar ama anahtarsızdır: terminal tekrarı 409 {reason: MANUAL}', async () => {
    const u = await oyuncu();
    const r = await ac(u, 'long');
    tikler.set('BTC', { price: 101, at: Date.now() });
    const { kapanan } = await sk1SatirlariniKapat([r], kaynak);
    expect(kapanan).toHaveLength(1);
    expect((await satir(r.id)).closeReason).toBe('MANUAL');
    await expect(pozisyonuKapatUc(u, r.id, `close-${r.id}`, kaynak)).rejects.toMatchObject({
      statusCode: 409,
      code: 'POSITION_STATE_CHANGED',
      details: { positionId: r.id, reason: 'MANUAL' },
    });
  });
});
