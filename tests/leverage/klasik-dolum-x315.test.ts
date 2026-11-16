/**
 * KARAR 162 (Server dilimi) — Classic «kapanış» sayısı = DOLUM (2026-11-16)
 * Ölçüm: TF-2017-kanit/AYRISTIRMA-X315-X316-X318-2026-11-16.md § X315 (seçenek A).
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  D1 elle (HTTP `/:id/close`): Classic DTO `exitPrice` = SK kapanış cevabının (`kapanisDto`)
 *     `exitPrice` = `trade_position_closed` bildiriminin `{{price}}`'ı (tek sayı); `closePrice` mark.
 *  D2 elle (WS `manualCloseSuccess` ham satırı, `closeActiveMission`): aynı ek alan, aynı sayı.
 *  D3 liste (GET): kapanmış SK_1'de `exitPrice`; açık SK_1'de ve SK_1 olmayan (CH_13) kapanmış
 *     satırda alan YOK; `closePrice` kolonu mark olarak aynen.
 *  D4 kâr al (gözcü): `trade_tp_hit` `{{price}}` = dolum = `kapanisDto.exitPrice`; `{{level}}` seviye.
 *  D5 zarar durdur (gözcü): `trade_sl_hit` aynı kural (short).
 *  D6 «hepsini kapat» (toplu): `trade_position_closed` `{{price}}` = dolum.
 *
 * X327 — kapanmış satırın likidasyon fiyatı her istekte yükseliyordu (`sanitizeMission` →
 * `sk1BantLikidasyonu` `Date.now()`; ödünç bugüne dek işliyordu; dev DB `d9d44e00`: 195,80 → 198,62 → 198,71).
 *  L1 kapanmış SK_1: iki farklı `now`da AYNI değer = kapanış anındaki değer; açık satır zamanla değişir.
 *  L2 uç (GET liste): kapanmış satırın `liquidationPrice`'ı 30 gün sonra aynı; açık satırınki yaklaşır.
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

jest.mock('../../src/features/leaderboard/leaderboard.queue', () => ({
  LEADERBOARD_QUEUE_NAME: 'leaderboard_entry',
  leaderboardQueue: { add: jest.fn().mockResolvedValue(undefined), addBulk: jest.fn().mockResolvedValue(undefined) },
}));

jest.mock('../../src/features/reward/reward.queue', () => ({
  sendRewardEvent: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../src/features/leverage/data-provider/grid-feed.service', () => ({
  getCurrentPrice: jest.fn(),
  getQuotedPrice: jest.fn(),
}));

jest.mock('../../src/features/tme/tme.service', () => ({
  tickTme: jest.fn().mockResolvedValue(undefined),
  openStandAttempt: jest.fn().mockResolvedValue(undefined),
  rollTmeDays: jest.fn().mockResolvedValue({ processed: 0, skipped: false }),
  isMovementCloseReason: (r: unknown) => r === 'MANUAL',
}));

/** Terminalin canlı tik kaynağı — bellekte (sözleşme ve `TAZE_MS` gerçek). */
const tikler = new Map<string, { price: number; at: number }>();
jest.mock('../../src/features/sk-terminal/terminal.fiyat', () => {
  const gercek = jest.requireActual('../../src/features/sk-terminal/terminal.fiyat');
  return {
    ...gercek,
    terminalFiyatKaynagi: () => ({
      async olc(sym: string, t: number) {
        const x = tikler.get(sym);
        return x && x.at <= t && t - x.at <= gercek.TAZE_MS ? x : null;
      },
      async son(sym: string) {
        return tikler.get(sym) ?? null;
      },
    }),
  };
});

import { Decimal } from '@prisma/client/runtime/library';

import prisma from '../../src/core/config/db';
import { subscriber } from '../../src/core/config/redis';
import {
  addOrder,
  closeActiveMission,
  closeAllActiveMissions,
  sk1BantLikidasyonu,
} from '../../src/features/leverage/activeMission/activeMission.service';
import { closePositionHandler, getPositionsHandler } from '../../src/features/leverage/activeMission/activeMission.controller';
import { parseUpdateTpSlBody } from '../../src/features/leverage/activeMission/activeMission.schema';
import { __resetObserveWindowForTests } from '../../src/features/leverage/activeMission/liquidation.safety';
import { liquidationWatcher, startLiquidationWatcher } from '../../src/features/leverage/activeMission/liquidation.watcher';
import { getQuotedPrice } from '../../src/features/leverage/data-provider/grid-feed.service';
import { createOrder } from '../../src/features/leverage/deployment/deployment.service';
import { sendNotificationEvent } from '../../src/features/notification/notification.queue';
import { ikiDilde, sayiDizesiMetni } from '../../src/features/sk-cekirdek/sayi.rules';
import { sk1LikidasyonFiyati } from '../../src/features/sk-terminal/terminal.klasik.rules';
import { terminalGozcusu } from '../../src/features/sk-terminal/terminal.gozcu';
import { kapanisDto } from '../../src/features/sk-terminal/terminal.service';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { resetDatabase } from '../utils/resetDatabase';

const mockedQuoted = getQuotedPrice as jest.Mock;
const mockedSubscribe = subscriber.subscribe as unknown as jest.Mock;
const mockedBildirim = sendNotificationEvent as unknown as jest.Mock;
const handlers = new Map<string, (raw: string) => unknown>();

let seq = 0;
let kbItemId = '';

async function oyuncu(klavyeSeviyesi = 4, bakiye = 10_000): Promise<string> {
  const id = `x315_${process.pid}_${String(++seq).padStart(3, '0')}`;
  await prisma.user.create({
    data: {
      id, username: id.slice(-20), email: null, isGuest: true, identities: { anonymous: [id] },
      provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01'),
    },
  });
  const core = await prisma.memoryCore.create({ data: { userId: id, p1xBalance: bakiye, strategyMode: 'BARBELL' } });
  await prisma.memoryCorePoolBalance.create({ data: { memoryCoreId: core.id, pool: 'MAIN', p1xBalance: bakiye, p1xReserved: 0 } });
  await prisma.$transaction((tx) => addUserItemByCode(tx, id, 'GOLD', 5, 0, 'EARNED', 'UNKNOWN'));
  const ui = await prisma.userItem.create({ data: { userId: id, itemId: kbItemId, level: klavyeSeviyesi, quantity: 1 } });
  await prisma.userItemEquipment.create({ data: { userId: id, userItemId: ui.id, gameSlug: 'crypto', slot: 0 } });
  return id;
}

const emir = (userId: string, patch: Record<string, unknown> = {}) => ({
  userId, symbol: 'BTCUSDT', side: 'REINFORCE', type: 'MARKET', mode: 'MARKET', baseEnergy: '1000', source: 'MARKETPLACE', ...patch,
});
const tikVer = (price: number, sym = 'BTC') => tikler.set(sym, { price, at: Date.now() });
const satir = (id: string) => prisma.activeMission.findUniqueOrThrow({ where: { id } });
const tekSatir = (userId: string) => prisma.activeMission.findFirstOrThrow({ where: { userId }, orderBy: { openedAt: 'desc' } });

async function klasikAc(userId: string, patch: Record<string, unknown> = {}, price = 100) {
  tikVer(price);
  await createOrder(emir(userId, patch));
  return tekSatir(userId);
}

function ch13Ac(userId: string, symbol = 'BTCUSDT') {
  return prisma.activeMission.create({
    data: {
      userId, symbol, side: 'REINFORCE', powerMultiplier: 10, deploymentIndex: new Decimal(100), energyP1x: new Decimal(1_000),
      baseEnergy: new Decimal(100), status: 'OPEN', mode: 'MARKET', source: 'MARKETPLACE',
    },
  });
}

function resYakala() {
  const out: { status?: number; body?: Record<string, unknown> } = {};
  const res = {
    status(c: number) { out.status = c; return this; },
    json(b: Record<string, unknown>) { out.body = b; return this; },
  };
  return { out, res: res as never };
}

async function kapanmasiniBekle(id: string, tur = 80) {
  for (let i = 0; i < tur; i++) {
    const r = await satir(id);
    if (r.status === 'CLOSED') return r;
    await new Promise((r2) => setTimeout(r2, 25));
  }
  return satir(id);
}

/** Bildirim fiyatı: 2 hane, iki dilli harita (`terminal.klasik.kapanis.ts` › `fiyat` ile aynı biçim). */
const bildirimFiyati = (n: number) => ikiDilde((dil) => sayiDizesiMetni(n.toFixed(2), dil));
const bildirim = (userId: string, templateKey: string) =>
  mockedBildirim.mock.calls.map((c) => c[0] as { userId: string; templateKey: string; data: Record<string, unknown> }).filter((x) => x.userId === userId && x.templateKey === templateKey);

const tazele = () => (liquidationWatcher as unknown as { loadOpenMissions: () => Promise<void> }).loadOpenMissions();
const fiyatVer = (prices: Record<string, number>) =>
  handlers.get('market:price_update')!(
    JSON.stringify({ version: 'v1', type: 'MARKET_PRICE_UPDATE', payload: { prices }, meta: { ts: new Date().toISOString(), source: 'test' } }),
  );

beforeAll(async () => {
  await resetDatabase();
  const game = await prisma.game.create({
    data: { name: 'gx315', slug: 'gx315', description: 'x315 test', status: 'ACTIVE', icon: '', gameCode: 'GX315' },
  });
  await prisma.item.create({
    data: { name: 'Gold', itemCode: 'GOLD', gameId: game.id, description: 'x315 test', imageUrl: '', status: 'ACTIVE' },
  });
  const kb = await prisma.item.create({
    data: { name: 'KB x315', itemCode: 'KEYBOARD', consumable: false, description: 'x315 klavye', imageUrl: '', status: 'ACTIVE' },
  });
  kbItemId = kb.id;
  __resetObserveWindowForTests();
  await startLiquidationWatcher();
  for (const c of mockedSubscribe.mock.calls) handlers.set(c[0] as string, c[1] as (raw: string) => unknown);
}, 120_000);

beforeEach(() => {
  tikler.clear();
  mockedQuoted.mockReset();
  mockedBildirim.mockClear();
});

afterAll(async () => {
  terminalGozcusu.durdur();
  delete process.env.LIQUIDATION_OBSERVE_ONLY_MS;
  await prisma.$disconnect();
});

describe('KARAR 162 · Classic kapanış = dolum (tek sayı)', () => {
  it('D1 · elle (HTTP): DTO exitPrice = SK kapanış cevabı exitPrice = bildirim {{price}}; closePrice mark', async () => {
    const u = await oyuncu();
    const r = await klasikAc(u);
    tikVer(103);
    const { out, res } = resYakala();
    await closePositionHandler({ user: { uid: u }, params: { id: r.id } } as never, res, jest.fn());
    expect(out.status).toBe(200);
    const dto = out.body!.data as Record<string, unknown>;
    const s = await satir(r.id);
    const sk = kapanisDto(s);
    expect(typeof dto.exitPrice).toBe('string');
    expect(Number(dto.exitPrice)).toBe(sk.exitPrice); // aynı işlem, tek sayı
    expect(sk.exitPrice).toBeLessThan(103); // LONG çıkışı mark'ın altında doldu (kayma)
    expect(Number(s.closePrice)).toBe(103); // kolon ve anlamı (mark tiki) değişmedi
    expect(Number(dto.closePrice)).toBe(103);
    const b = bildirim(u, 'trade_position_closed');
    expect(b).toHaveLength(1);
    expect(b[0].data.price).toEqual(bildirimFiyati(sk.exitPrice));
    expect(b[0].data.price).not.toEqual(bildirimFiyati(103)); // eskiden mark basıyordu (103.00)
  });

  it('D2 · elle (WS ham satırı): closeActiveMission cevabı aynı exitPrice ek alanını taşır', async () => {
    const u = await oyuncu();
    const r = await klasikAc(u);
    tikVer(97);
    const ham = (await closeActiveMission({ positionId: r.id, userId: u, closeReason: 'MANUAL' })) as unknown as Record<string, unknown>;
    const sk = kapanisDto(await satir(r.id));
    expect(Number(ham.exitPrice)).toBe(sk.exitPrice);
    expect(Number(ham.closePrice)).toBe(97);
    expect(bildirim(u, 'trade_position_closed')[0].data.price).toEqual(bildirimFiyati(sk.exitPrice));
  });

  it('D3 · liste: kapanmış SK_1 → exitPrice; açık SK_1 ve SK_1 olmayan kapanmış satır → alan YOK', async () => {
    const u = await oyuncu();
    const kapali = await klasikAc(u);
    tikVer(104);
    await closeActiveMission({ positionId: kapali.id, userId: u, closeReason: 'MANUAL' });
    const acik = await klasikAc(u);
    const ch = await ch13Ac(u);
    mockedQuoted.mockResolvedValue({ price: new Decimal(101), source: 'PROXY' });
    await closeActiveMission({ positionId: ch.id, userId: u, closeReason: 'MANUAL' });
    tikVer(104);
    const listele = async (query: Record<string, string>) => {
      const { out, res } = resYakala();
      await getPositionsHandler({ user: { uid: u }, query: { limit: '50', ...query } } as never, res, jest.fn());
      return out.body!.data as Array<Record<string, unknown>>;
    };
    // iOS `PositionsService`: kapanmışlar `query=status==CLOSED`; varsayılan liste açıklar
    const liste = [...(await listele({ query: 'status==CLOSED' })), ...(await listele({}))];
    const bul = (id: string) => liste.find((x) => x.id === id)!;
    expect(Number(bul(kapali.id).exitPrice)).toBe(kapanisDto(await satir(kapali.id)).exitPrice);
    expect(Number(bul(kapali.id).closePrice)).toBe(104);
    expect('exitPrice' in bul(acik.id)).toBe(false);
    expect((await satir(ch.id)).status).toBe('CLOSED');
    expect('exitPrice' in bul(ch.id)).toBe(false); // 1.3 satırı: istemci closePrice'a düşer
    expect(Number(bul(ch.id).closePrice)).toBe(101);
  });

  it('D4 · kâr al (gözcü): trade_tp_hit {{price}} = dolum = kapanisDto.exitPrice; {{level}} seviye', async () => {
    const u = await oyuncu();
    const r = await klasikAc(u);
    await addOrder(r.id, u, parseUpdateTpSlBody({ takeProfitPrice: '104.5000' }));
    await tazele();
    expect(terminalGozcusu.izlenenPozisyon(r.id)?.tp).toBeCloseTo(104.5, 6);
    tikVer(106);
    await fiyatVer({ BTC: 106 });
    const s = await kapanmasiniBekle(r.id);
    expect(s.closeReason).toBe('TAKE_PROFIT');
    const sk = kapanisDto(s);
    const b = bildirim(u, 'trade_tp_hit');
    expect(b).toHaveLength(1);
    expect(b[0].data.price).toEqual(bildirimFiyati(sk.exitPrice));
    expect(b[0].data.level).toEqual(bildirimFiyati(104.5));
    expect(Number(s.closePrice)).not.toBe(sk.exitPrice);
  });

  it('D5 · zarar durdur (gözcü, short): trade_sl_hit {{price}} = dolum', async () => {
    const u = await oyuncu();
    const r = await klasikAc(u, { side: 'ATTACK' });
    await addOrder(r.id, u, parseUpdateTpSlBody({ stopLossPrice: '103.0000' }));
    await tazele();
    expect(terminalGozcusu.izlenenPozisyon(r.id)?.sl).toBeCloseTo(103, 6);
    tikVer(104);
    await fiyatVer({ BTC: 104 });
    const s = await kapanmasiniBekle(r.id);
    expect(s.closeReason).toBe('STOP_LOSS');
    const sk = kapanisDto(s);
    expect(sk.exitPrice).toBeGreaterThan(Number(s.closePrice)); // SHORT çıkışı mark'ın üstünde
    const b = bildirim(u, 'trade_sl_hit');
    expect(b).toHaveLength(1);
    expect(b[0].data.price).toEqual(bildirimFiyati(sk.exitPrice));
  });

  it('D6 · hepsini kapat (toplu): trade_position_closed {{price}} = dolum', async () => {
    const u = await oyuncu();
    const r = await klasikAc(u);
    tikVer(102);
    await closeAllActiveMissions(u, undefined, 'MARKETPLACE');
    const s = await satir(r.id);
    expect(s.status).toBe('CLOSED');
    const b = bildirim(u, 'trade_position_closed');
    expect(b).toHaveLength(1);
    expect(b[0].data.price).toEqual(bildirimFiyati(kapanisDto(s).exitPrice));
  });
});

describe('X327 · kapanmış satırın likidasyon fiyatı kapanış anında donar', () => {
  const GUN = 86_400_000;

  it('L1 · kapanmış SK_1: iki farklı now → aynı değer (= kapanış anı); açık satır zamanla değişir', async () => {
    const u = await oyuncu(4, 30_000); // iki açılış Barbell %10 risk tavanına sığsın
    const acik = await klasikAc(u);
    const kapanacak = await klasikAc(u);
    tikVer(101);
    await closeActiveMission({ positionId: kapanacak.id, userId: u, closeReason: 'MANUAL' });
    const k = await satir(kapanacak.id);
    const kapanisAni = k.closedAt!.getTime();
    const beklenen = sk1LikidasyonFiyati(k, kapanisAni);
    const simdi = Date.now();
    expect(sk1BantLikidasyonu(k, simdi)).toBe(beklenen);
    expect(sk1BantLikidasyonu(k, simdi + 30 * GUN)).toBe(beklenen);
    expect(sk1BantLikidasyonu(k)).toBe(beklenen);
    // eski davranış (now'a kadar ödünç) kapanmış satırda farklı sayı verirdi — testin ayırt ettiğinin kanıtı
    expect(sk1LikidasyonFiyati(k, simdi + 30 * GUN)).not.toBe(beklenen);
    const a = await satir(acik.id);
    expect(sk1BantLikidasyonu(a, simdi + 30 * GUN)).not.toBe(sk1BantLikidasyonu(a, simdi));
    expect(sk1BantLikidasyonu(a, simdi + 30 * GUN)).toBe(sk1LikidasyonFiyati(a, simdi + 30 * GUN));
  });

  it('L2 · uç (GET liste): kapanmış satır 30 gün sonra aynı liquidationPrice; açık satırınki LONG\'da yükselir', async () => {
    const u = await oyuncu(4, 30_000); // iki açılış Barbell %10 risk tavanına sığsın
    const acik = await klasikAc(u);
    const kapanacak = await klasikAc(u);
    tikVer(101);
    await closeActiveMission({ positionId: kapanacak.id, userId: u, closeReason: 'MANUAL' });
    const listele = async (query: Record<string, string>) => {
      const { out, res } = resYakala();
      await getPositionsHandler({ user: { uid: u }, query: { limit: '50', ...query } } as never, res, jest.fn());
      return out.body!.data as Array<Record<string, unknown>>;
    };
    const oku = async () => {
      const l = [...(await listele({ query: 'status==CLOSED' })), ...(await listele({}))];
      return { kapali: Number(l.find((x) => x.id === kapanacak.id)!.liquidationPrice), acik: Number(l.find((x) => x.id === acik.id)!.liquidationPrice) };
    };
    const simdi = Date.now();
    const once = await oku();
    const saat = jest.spyOn(Date, 'now').mockReturnValue(simdi + 30 * GUN);
    try {
      tikVer(101); // açık satırın pnl'i için taze tik (mock'lu saatle)
      const sonra = await oku();
      expect(sonra.kapali).toBe(once.kapali);
      expect(once.kapali).toBeCloseTo(sk1LikidasyonFiyati(await satir(kapanacak.id), (await satir(kapanacak.id)).closedAt!.getTime()), 4);
      expect(sonra.acik).toBeGreaterThan(once.acik); // ödünç işledikçe LONG likidasyonu yaklaşır (yükselir)
    } finally {
      saat.mockRestore();
    }
  });
});
