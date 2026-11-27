/**
 * E09 — App Store'daki 1.x istemcisi coin ağını GÖRMEZ; SK istemcisi hiçbir şey kaybetmez.
 *
 * KÖK: coin ağı (KARAR 25) adetleri telde METİN taşır. 1.x iOS aynı alanları sıkı
 * `Int` çözer (ch-repos/CryptoHighwayIOS 36f8aff3: `PairSnapshotData.swift`
 * `availableForSale: Int` · `PairSnapshotBids.quantity: Int` · `MarketQuoteData.swift`
 * `quantity: Int` · `MarketPlaceOrderData.swift` / `BuyAnItemData.swift` `quantity: Int`).
 * `GET /marketplace/pairs` coin çiftini 1.x'e de listeliyordu ⇒ oyuncu çifte dokununca
 * defter yanıtı bütünüyle düşüyordu. Ayıraç: `src/features/marketplace/eski-istemci.ts`.
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  U   ayıraç tablosu (DB'siz): 1.x build'leri eski; 2.0 build'leri, Android, web, UA'sız yeni.
 *  S   süzgeç sorguya girer (DB'siz, Prisma casusu): eski istemcide coin koşulu eklenir,
 *      yeni istemcide sorgu AYNEN eski sorgudur; coin ağında defter/tahmin 404.
 *  A   gerçek DB: 1.x UA'sıyla çift listesi coin çifti İÇERMEZ; coin ağında defter ve tahmin HTTP 404
 *      (gerçek yönlendirici, supertest); build 2001 defteri 200 alır.
 *  B   gerçek DB: 2.0 UA'sı ve UA'sız istek coin çiftini AYNEN görür (alan alan eşit); coin
 *      defteri/tahmini METİN adetle iner (SK davranışı değişmedi).
 *  C   genel ağda defter / tahmin / LIMIT emir / MARKET emir adetleri tamsayı.
 *  D   pozisyon listesi: CH_13 satırında `exitPrice` anahtarı YOK, kapanmış SK_1'de var.
 *  E   ödül önizlemesi: ödülsüz yanıtın şekli resmi sunucununkiyle aynı dört anahtar.
 *
 * A–E'nin 1.x UA'sıyla aldığı yanıtlar İDDİALARDAN ÖNCE `tools/e09/ornekler/`e yazılır (test düşse
 * de ölçüm dosyası durur); `bash tools/e09/coz.sh` onları 1.3'ün kendi modelleriyle çözer ve
 * çift listelerindeki coin çiftlerini sayar (hata = 0 ve coin çifti = 0 olmalı).
 *
 * U ve S veritabanı istemez:  jest tests/market/e09-eski-istemci.test.ts -t "DB'siz"
 */
process.env.LIQUIDATION_OBSERVE_ONLY_MS = '0';

const mockCanliTik: Record<string, { price: number; at: number } | undefined> = {};
jest.mock('../../src/features/marketplace/coin-fiyati', () => {
  const gercek = jest.requireActual('../../src/features/marketplace/coin-fiyati');
  return {
    ...gercek,
    coinFiyatKaynagi: (...a: unknown[]) =>
      a.length ? gercek.coinFiyatKaynagi(...a) : { olc: async (s: string) => mockCanliTik[s] ?? null },
  };
});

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

import { mkdirSync, readdirSync, unlinkSync, writeFileSync } from 'fs';
import { join } from 'path';

import { Decimal } from '@prisma/client/runtime/library';
import express from 'express';
import request from 'supertest';

import prisma from '../../src/core/config/db';
import errorMiddleware from '../../src/core/middlewares/error';
import { getRewardPreviewHandler } from '../../src/features/leaderboard/reward/leaderboard.reward.controller';
import { closeActiveMission } from '../../src/features/leverage/activeMission/activeMission.service';
import { getPositionsHandler } from '../../src/features/leverage/activeMission/activeMission.controller';
import { getQuotedPrice } from '../../src/features/leverage/data-provider/grid-feed.service';
import { createOrder } from '../../src/features/leverage/deployment/deployment.service';
import { coinTabaninaCevir } from '../../src/features/market/coin-birimi';
import {
  createMarketOrderHandler,
  marketBuyHandler,
} from '../../src/features/marketplace/deployment/market.deployment.controller';
import marketDeploymentRouter from '../../src/features/marketplace/deployment/market.deployment.route';
import { getMarketQuote, getMarketSnapshot } from '../../src/features/marketplace/deployment/market.deployment.service';
import { SK_ILK_BUILD, eskiIstemciMi, eskiIstemciUa } from '../../src/features/marketplace/eski-istemci';
import {
  listPairsForItemHandler,
  listTradePairsHandler,
  listTradeableItemsHandler,
} from '../../src/features/marketplace/pair/trade.pair.controller';
import { COIN_ITEM_CODE, COIN_PAIR_ID, seedCoinEsyalari } from '../../src/seed/coin-esyalari.seed';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { resetDatabase } from '../utils/resetDatabase';

type Satir = Record<string, unknown>;

/** Mağazadaki 1.3 = build 397 (App Store Connect, 2026-11-19); URLSession varsayılan biçimi. */
const UA_13 = 'CryptoHighway/397 CFNetwork/1568.200.51 Darwin/24.1.0';
/** 1.3 kaynağının proje dosyasındaki build (ch-repos project.pbxproj: 64). */
const UA_13_KAYNAK = 'CryptoHighway/64 CFNetwork/1568.200.51 Darwin/24.1.0';
const UA_SK = 'CryptoHighway/2016 CFNetwork/3826.500.111 Darwin/25.0.0';
/** 2.0 hattının ilk build'i — eşiğin tam üstü. */
const UA_SK_ILK = 'CryptoHighway/2001 CFNetwork/3826.500.111 Darwin/25.0.0';

/**
 * HTTP yolu: gerçek yönlendirici (`/marketplace/snapshot/:id`, `/marketplace/market/quote`) +
 * gerçek doğrulayıcı + gerçek hata katmanı. Kimlik katmanı yerine yalnız `req.user` konur.
 */
const uygulama = express();
uygulama.use(express.json());
uygulama.use((req, _res, next) => {
  (req as unknown as { user: { uid: string } }).user = { uid: 'e09-http' };
  next();
});
uygulama.use('/marketplace', marketDeploymentRouter);
uygulama.use(errorMiddleware);

const defterIste = (agId: string, ua: string) => request(uygulama).get(`/marketplace/snapshot/${agId}`).set('User-Agent', ua);
const tahminIste = (agId: string, ua: string, adet: string) =>
  request(uygulama).get('/marketplace/market/quote').query({ techNetworkId: agId, side: 'BUY', quantity: adet }).set('User-Agent', ua);

/** `E09_ORNEK_DIZINI` verilirse örnekler oraya yazılır (mutasyon ölçümü çalışma ağacını kirletmesin). */
const ORNEK_DIZINI = process.env.E09_ORNEK_DIZINI || join(__dirname, '../../tools/e09/ornekler');
const ornekYaz = (ad: string, govde: unknown) => {
  mkdirSync(ORNEK_DIZINI, { recursive: true });
  writeFileSync(join(ORNEK_DIZINI, ad), JSON.stringify(govde, null, 2));
};

/** Express `res` yerine: durum + gövde, gövde TEL biçiminde (JSON gidiş-dönüşü). */
function resYakala() {
  const out: { status?: number; body?: Satir } = {};
  const res = {
    status(c: number) {
      out.status = c;
      return this;
    },
    json(b: Satir) {
      out.body = JSON.parse(JSON.stringify(b)) as Satir;
      return this;
    },
  };
  return { out, res: res as never };
}

/** Express `req` yerine: yalnız kontrolörlerin okuduğu alanlar; `get` başlığı büyük/küçük harf duyarsız verir. */
function istek(ua: string | undefined, ek: Satir = {}) {
  const headers: Record<string, string> = ua === undefined ? {} : { 'user-agent': ua };
  return { headers, get: (ad: string) => headers[ad.toLowerCase()], params: {}, query: {}, body: {}, ...ek } as never;
}

type Isleyici = (req: never, res: never, next: jest.Mock) => Promise<unknown>;
async function cagir(isleyici: Isleyici, req: never, durum = 200): Promise<Satir> {
  const { out, res } = resYakala();
  const next = jest.fn();
  await isleyici(req, res, next);
  expect(next).not.toHaveBeenCalled();
  expect(out.status).toBe(durum);
  return out.body!;
}

const tamsayi = (x: unknown) => typeof x === 'number' && Number.isInteger(x);

describe("E09·U — ayıraç tablosu (DB'siz)", () => {
  it('eşik 2.0 hattının ilk build numarası', () => {
    expect(SK_ILK_BUILD).toBe(2001);
  });

  it.each([
    [UA_13, true],
    [UA_13_KAYNAK, true],
    ['CryptoHighway/1 CFNetwork/1 Darwin/1', true],
    ['CryptoHighway/2000 CFNetwork/1 Darwin/1', true],
    ['CryptoHighway/2000', true],
    ['  CryptoHighway/397 CFNetwork/1 Darwin/1  ', true],
    // build okunamıyor: 1.x sayılır (SK build'leri hep tamsayı ≥ 2001 yollar)
    ['CryptoHighway/1.3 CFNetwork/1 Darwin/1', true],
    ['CryptoHighway/ CFNetwork/1', true],
    ['CryptoHighway/2001 CFNetwork/1 Darwin/1', false],
    [UA_SK, false],
    ['CryptoHighway/2017 CFNetwork/1 Darwin/1', false],
    ['CryptoHighway/20160 CFNetwork/1 Darwin/1', false],
    ['okhttp/4.12.0', false],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15', false],
    ['CryptoHighwayApp/397 CFNetwork/1', false],
    ['SatoshisKeyboard/12 CFNetwork/1', false],
    ['cryptohighway/397 CFNetwork/1', false],
    ['', false],
  ])('%s → eski=%s', (ua, beklenen) => {
    expect(eskiIstemciUa(ua)).toBe(beklenen);
  });

  it('başlık yoksa / boşsa yeni (sunucu içi çağrı, test, bilinmeyen istemci eksilmez)', () => {
    expect(eskiIstemciUa(undefined)).toBe(false);
    expect(eskiIstemciUa(null)).toBe(false);
    expect(eskiIstemciMi({})).toBe(false);
    expect(eskiIstemciMi({ headers: {} })).toBe(false);
    expect(eskiIstemciMi({ get: () => undefined })).toBe(false);
  });

  it('istekten okur: Express `get` ya da ham başlık', () => {
    expect(eskiIstemciMi(istek(UA_13))).toBe(true);
    expect(eskiIstemciMi(istek(UA_SK))).toBe(false);
    expect(eskiIstemciMi({ headers: { 'user-agent': UA_13 } })).toBe(true);
    expect(eskiIstemciMi({ headers: { 'user-agent': [UA_13, UA_SK] } })).toBe(true);
    expect(eskiIstemciMi({ headers: { 'user-agent': UA_SK } })).toBe(false);
  });
});

describe("E09·S — süzgeç sorguya girer (DB'siz, Prisma casusu)", () => {
  const COIN_KOSULU = { minQuantityE8: null, baseItem: { coinSymbol: null } };
  let findMany: jest.SpyInstance;

  beforeEach(() => {
    findMany = jest.spyOn(prisma.techNetwork, 'findMany').mockResolvedValue([] as never);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  const kosul = () => (findMany.mock.calls[0][0] as { where: Satir }).where;

  it('çift listesi: 1.x → coin koşulu; 2.0 ve UA\'sız → sorgu aynen eski sorgu', async () => {
    await cagir(listTradePairsHandler as unknown as Isleyici, istek(UA_13));
    expect(kosul()).toEqual({ status: 'ACTIVE', ...COIN_KOSULU });
    for (const ua of [UA_SK, undefined, 'okhttp/4.12.0']) {
      findMany.mockClear();
      await cagir(listTradePairsHandler as unknown as Isleyici, istek(ua));
      expect(kosul()).toEqual({ status: 'ACTIVE' });
    }
  });

  it('eşya çiftleri: 1.x → coin koşulu; 2.0 → aynen', async () => {
    await cagir(listPairsForItemHandler as unknown as Isleyici, istek(UA_13, { params: { itemId: 'i1' } }));
    expect(kosul()).toEqual({ baseItemId: 'i1', status: 'ACTIVE', ...COIN_KOSULU });
    findMany.mockClear();
    await cagir(listPairsForItemHandler as unknown as Isleyici, istek(UA_SK, { params: { itemId: 'i1' } }));
    expect(kosul()).toEqual({ baseItemId: 'i1', status: 'ACTIVE' });
  });

  it('takas edilebilir eşyalar: 1.x → coin koşulu; 2.0 → aynen', async () => {
    await cagir(listTradeableItemsHandler as unknown as Isleyici, istek(UA_13));
    expect(kosul()).toEqual({ status: 'ACTIVE', ...COIN_KOSULU });
    findMany.mockClear();
    await cagir(listTradeableItemsHandler as unknown as Isleyici, istek(UA_SK));
    expect(kosul()).toEqual({ status: 'ACTIVE' });
  });

  it('zincir: işleyici → sorgu koşulu → 1.3 çift listesi örneği (E09_ORNEK_DIZINI verilirse yazılır)', async () => {
    // Veritabanı yerine koşulu UYGULAYAN bir yanıtlayıcı: coin koşulu sorguda yoksa coin çifti de döner.
    const ag = (id: string, coin: string | null) => ({
      id, baseItemId: `esya-${id}`, quoteAsset: 'P1X', quoteItemId: null, status: 'ACTIVE', minQuantity: 1,
      minQuantityE8: coin ? 100_000n : null, lastPrice: null, volume24h: new Decimal(0), priceChange24h: new Decimal(0),
      high24h: null, low24h: null, quoteItem: null,
      baseItem: { id: `esya-${id}`, name: coin ?? 'Demir', imageUrl: '', itemCode: coin ? `COIN_${coin}` : 'DEMIR', coinSymbol: coin },
    });
    findMany.mockImplementation((async (arg: { where: Satir }) =>
      [ag('ag-genel', null), ag('ag-sol', 'SOL')].filter((a) => !('minQuantityE8' in arg.where) || a.minQuantityE8 === null)) as never);

    const eski = await cagir(listTradePairsHandler as unknown as Isleyici, istek(UA_13));
    if (process.env.E09_ORNEK_DIZINI) ornekYaz('pairs-ch13-dbsiz.json', eski); // iddiadan ÖNCE
    const yeni = await cagir(listTradePairsHandler as unknown as Isleyici, istek(UA_SK_ILK));
    expect((yeni.data as Satir[]).map((p) => p.id)).toEqual(['ag-genel', 'ag-sol']);
    expect((eski.data as Satir[]).map((p) => p.id)).toEqual(['ag-genel']);
  });

  describe('coin ağında defter ve tahmin', () => {
    const coinAgiSatiri = {
      id: 'ag-coin', status: 'ACTIVE', quoteAsset: 'P1X', minQuantity: 1, minQuantityE8: 100_000n,
      lastPrice: null, volume24h: new Decimal(0), priceChange24h: new Decimal(0), high24h: null, low24h: null,
      baseItem: { name: 'Solana', coinSymbol: 'SOL' },
    };
    const genelAgSatiri = { ...coinAgiSatiri, id: 'ag-genel', minQuantityE8: null, baseItem: { name: 'Demir', coinSymbol: null } };
    let groupBy: jest.SpyInstance;

    beforeEach(() => {
      groupBy = jest.spyOn(prisma.marketDeployment, 'groupBy').mockResolvedValue([] as never);
    });

    it('1.x: defter 404, deftere hiç bakılmaz; 2.0: METİN adetle iner (değişmedi)', async () => {
      jest.spyOn(prisma.techNetwork, 'findUnique').mockResolvedValue(coinAgiSatiri as never);
      await expect(getMarketSnapshot('ag-coin', true)).rejects.toMatchObject({ statusCode: 404 });
      expect(groupBy).not.toHaveBeenCalled();

      for (const bayrak of [false, undefined]) {
        const s = await getMarketSnapshot('ag-coin', bayrak);
        expect(s).toMatchObject({ coinSymbol: 'SOL', availableForSale: '0', availableForBuy: '0', bids: [], asks: [] });
      }
    });

    it('1.x: genel ağın defteri aynen iner, adetler tamsayı', async () => {
      jest.spyOn(prisma.techNetwork, 'findUnique').mockResolvedValue(genelAgSatiri as never);
      const eski = await getMarketSnapshot('ag-genel', true);
      const yeni = await getMarketSnapshot('ag-genel');
      expect(eski).toEqual(yeni);
      expect(eski).toMatchObject({ coinSymbol: null, availableForSale: 0, availableForBuy: 0 });
    });

    it('HTTP: 1.x UA coin ağında defter 404; build 2001 ve 2016 → 200, METİN adet', async () => {
      jest.spyOn(prisma.techNetwork, 'findUnique').mockResolvedValue(coinAgiSatiri as never);
      for (const ua of [UA_13, UA_13_KAYNAK]) {
        const r = await defterIste('ag-coin', ua);
        expect(r.status).toBe(404);
      }
      expect(groupBy).not.toHaveBeenCalled();
      for (const ua of [UA_SK_ILK, UA_SK, 'okhttp/4.12.0']) {
        const r = await defterIste('ag-coin', ua);
        expect(r.status).toBe(200);
        expect(r.body.data).toMatchObject({ coinSymbol: 'SOL', availableForSale: '0', availableForBuy: '0' });
      }
    });

    it('HTTP: 1.x UA genel ağda defter 200, 2.0 ile aynı gövde', async () => {
      jest.spyOn(prisma.techNetwork, 'findUnique').mockResolvedValue(genelAgSatiri as never);
      const eski = await defterIste('ag-genel', UA_13);
      const yeni = await defterIste('ag-genel', UA_SK_ILK);
      expect(eski.status).toBe(200);
      expect(eski.body).toEqual(yeni.body);
      expect(eski.body.data).toMatchObject({ coinSymbol: null, availableForSale: 0, availableForBuy: 0 });
    });

    it('HTTP: 1.x UA coin ağında tahmin 404; build 2001 → 404 DEĞİL (bugünkü yanıtı aynen)', async () => {
      const tx = { techNetwork: { findUnique: jest.fn().mockResolvedValue(coinAgiSatiri) } };
      jest.spyOn(prisma, '$transaction').mockImplementation(((fn: (t: unknown) => unknown) => fn(tx)) as never);
      expect((await tahminIste('ag-coin', UA_13, '1')).status).toBe(404);
      // 2.0: adet metin olarak geçer (#383) — 404 DEĞİL; tx sahte olduğundan defter okuması 500'e düşse de kod 404/400 olmaz.
      const yeni = await tahminIste('ag-coin', UA_SK_ILK, '1');
      expect(yeni.status).not.toBe(404);
      expect(JSON.stringify(yeni.body)).not.toContain('COIN_AMOUNT_INVALID');
    });

    it('1.x: coin ağında tahmin 404 (2.0 aynı çağrıda 404 almaz)', async () => {
      const tx = { techNetwork: { findUnique: jest.fn().mockResolvedValue(coinAgiSatiri) } };
      jest.spyOn(prisma, '$transaction').mockImplementation(((fn: (t: unknown) => unknown) => fn(tx)) as never);
      await expect(getMarketQuote('ag-coin', 'BUY', 1, null, true)).rejects.toMatchObject({ statusCode: 404 });
      // 2.0: 404 değil — coin ağı sayıyı reddeder (400, coin adedi metin ister); davranış değişmedi.
      await expect(getMarketQuote('ag-coin', 'BUY', 1, null)).rejects.toMatchObject({ statusCode: 400, code: 'COIN_AMOUNT_INVALID' });
      await expect(getMarketQuote('ag-coin', 'BUY', 1, null, false)).rejects.toMatchObject({ statusCode: 400 });
    });
  });
});

describe('E09·DB — gerçek test veritabanı', () => {
  const mockedQuoted = getQuotedPrice as jest.Mock;
  let seq = 0;
  let kbItemId = '';
  let solPair: { id: string };
  let solItem: { id: string };
  let genelPair: { id: string };
  let genelItem: { id: string };

  /**
   * Pazar yeri oyuncusu — BAĞLI hesap (emsal: tests/marketplace/coin-rayi.test.ts `mkUser` + `mkCore`).
   * Pazar emri misafire kapalıdır (`assertLinkedAccount`, 403 ACCOUNT_LINK_REQUIRED); 1.3 oyuncusu da
   * emri bağlı hesapla verir.
   */
  async function pazarOyuncusu(bakiye = 1_000_000): Promise<string> {
    const id = `e09p${process.pid}x${String(++seq).padStart(3, '0')}`;
    await prisma.user.create({
      data: {
        id,
        username: id.toLowerCase(),
        email: `${id.toLowerCase()}@cryptohighway.com`,
        name: id,
        identities: { email: [`${id.toLowerCase()}@cryptohighway.com`] },
        provider: 'password',
        platform: 'IOS',
        isVerified: true,
        status: 'ACTIVE',
      },
    });
    const core = await prisma.memoryCore.create({ data: { userId: id, p1xBalance: bakiye } });
    await prisma.memoryCorePoolBalance.create({ data: { memoryCoreId: core.id, pool: 'MAIN', p1xBalance: bakiye, p1xReserved: 0 } });
    return id;
  }

  /** Kaldıraç oyuncusu — klavyeli (emsal: tests/leverage/klasik-dolum-x315.test.ts `oyuncu`); yalnız D kullanır. */
  async function oyuncu(bakiye = 1_000_000): Promise<string> {
    const id = `e09_${process.pid}_${String(++seq).padStart(3, '0')}`;
    await prisma.user.create({
      data: {
        id, username: id.slice(-20), email: null, isGuest: true, identities: { anonymous: [id] },
        provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01'),
      },
    });
    const core = await prisma.memoryCore.create({ data: { userId: id, p1xBalance: bakiye, strategyMode: 'BARBELL' } });
    await prisma.memoryCorePoolBalance.create({ data: { memoryCoreId: core.id, pool: 'MAIN', p1xBalance: bakiye, p1xReserved: 0 } });
    await prisma.$transaction((tx) => addUserItemByCode(tx, id, 'GOLD', 5, 0, 'EARNED', 'UNKNOWN'));
    const ui = await prisma.userItem.create({ data: { userId: id, itemId: kbItemId, level: 4, quantity: 1 } });
    await prisma.userItemEquipment.create({ data: { userId: id, userItemId: ui.id, gameSlug: 'crypto', slot: 0 } });
    return id;
  }

  const tikVer = (price: number, sym = 'BTC') => tikler.set(sym, { price, at: Date.now() });

  beforeAll(async () => {
    mkdirSync(ORNEK_DIZINI, { recursive: true });
    for (const ad of readdirSync(ORNEK_DIZINI).filter((x) => x.endsWith('.json'))) unlinkSync(join(ORNEK_DIZINI, ad));
    await resetDatabase();
    const game = await prisma.game.create({
      data: { name: 'ge09', slug: 'ge09', description: 'e09 test', status: 'ACTIVE', icon: '', gameCode: 'GE09' },
    });
    await prisma.item.create({
      data: { name: 'Gold', itemCode: 'GOLD', gameId: game.id, description: 'e09 test', imageUrl: '', status: 'ACTIVE' },
    });
    const kb = await prisma.item.create({
      data: { name: 'KB e09', itemCode: 'KEYBOARD', consumable: false, description: 'e09 klavye', imageUrl: '', status: 'ACTIVE' },
    });
    kbItemId = kb.id;

    await seedCoinEsyalari(prisma);
    solItem = await prisma.item.findUniqueOrThrow({ where: { itemCode: COIN_ITEM_CODE('SOL') } });
    solPair = await prisma.techNetwork.findUniqueOrThrow({ where: { id: COIN_PAIR_ID('SOL') } });

    genelItem = await prisma.item.create({
      data: { name: 'E09 Demir', itemCode: 'E09_DEMIR', consumable: false, description: 'e09 genel eşya', imageUrl: '', status: 'ACTIVE' },
    });
    genelPair = await prisma.techNetwork.create({
      data: { baseItemId: genelItem.id, quoteAsset: 'P1X', status: 'ACTIVE', minQuantity: 1 },
    });

    // Defterler: genel ağda 5 adet satış + 2 adet alış; coin ağında 0,5 SOL satış.
    mockCanliTik.SOL = { price: 119.63, at: Date.now() };
    const satici = await pazarOyuncusu();
    await prisma.userItem.create({ data: { userId: satici, itemId: genelItem.id, level: 0, quantity: 10 } });
    await prisma.userItem.create({
      data: { userId: satici, itemId: solItem.id, level: 0, quantity: 0, quantityE8: coinTabaninaCevir('2') },
    });
    const emir = (govde: Satir, ua?: string) =>
      cagir(createMarketOrderHandler as unknown as Isleyici, istek(ua, { user: { uid: satici }, body: govde }), 201);
    await emir({ techNetworkId: genelPair.id, side: 'SELL', type: 'LIMIT', price: '40', quantity: 5 });
    await emir({ techNetworkId: solPair.id, side: 'SELL', type: 'LIMIT', price: '11963', quantity: '0.5' });
    const alici = await pazarOyuncusu();
    await cagir(
      createMarketOrderHandler as unknown as Isleyici,
      istek(undefined, { user: { uid: alici }, body: { techNetworkId: genelPair.id, side: 'BUY', type: 'LIMIT', price: '30', quantity: 2 } }),
      201,
    );
  }, 120_000);

  beforeEach(() => {
    tikler.clear();
    mockedQuoted.mockReset();
    mockCanliTik.SOL = { price: 119.63, at: Date.now() };
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  const ciftler = async (ua: string | undefined) =>
    (await cagir(listTradePairsHandler as unknown as Isleyici, istek(ua))).data as Satir[];

  describe('A — 1.x istemcisi coin ağını görmez', () => {
    it.each([UA_13, UA_13_KAYNAK])('çift listesi coin çifti içermez, genel çift durur (%s)', async (ua) => {
      const govde = await cagir(listTradePairsHandler as unknown as Isleyici, istek(ua));
      if (ua === UA_13) ornekYaz('pairs-ch13.json', govde); // iddialardan ÖNCE: test düşse de ölçüm dosyası durur
      const liste = govde.data as Satir[];
      expect(liste.map((p) => p.id)).toContain(genelPair.id); // vakum değil
      expect(liste.filter((p) => p.coinSymbol != null || p.minQuantityCoin != null)).toEqual([]);
      expect(liste.map((p) => p.id)).not.toContain(solPair.id);
      // 1.3 `PairData`: zorunlu String / Int alanlar
      for (const p of liste) {
        for (const k of ['id', 'baseItemId', 'baseItemName', 'baseItemImageUrl', 'quoteAsset', 'status', 'volume24h', 'priceChange24h']) {
          expect(typeof p[k]).toBe('string');
        }
        expect(tamsayi(p.minQuantity)).toBe(true);
      }
    });

    it('eşya çiftleri ve takas edilebilir eşyalar da coin içermez', async () => {
      const coinIcin = await cagir(listPairsForItemHandler as unknown as Isleyici, istek(UA_13, { params: { itemId: solItem.id } }));
      const genelIcin = await cagir(listPairsForItemHandler as unknown as Isleyici, istek(UA_13, { params: { itemId: genelItem.id } }));
      ornekYaz('pairs-ch13-esya-coin.json', coinIcin); // süzgeç varken boş liste; kalkarsa coin çifti taşır
      ornekYaz('pairs-ch13-esya.json', genelIcin);
      expect(coinIcin.data).toEqual([]);
      expect((genelIcin.data as Satir[]).map((p) => p.id)).toEqual([genelPair.id]);

      const esyalar = (await cagir(listTradeableItemsHandler as unknown as Isleyici, istek(UA_13))).data as Satir[];
      expect(esyalar.map((e) => e.id)).toContain(genelItem.id);
      expect(esyalar.filter((e) => e.coinSymbol != null)).toEqual([]);
    });

    it('HTTP: coin ağında defter ve tahmin 404 (UA 397 ve 64); build 2001 defteri 200 alır', async () => {
      // 1.3 coin ağında 200 alırsa o gövdeyi ÇÖZMEYE çalışır: gövde ölçüme girer (coz.sh orada düşer).
      const defter13 = await defterIste(solPair.id, UA_13);
      if (defter13.status === 200) ornekYaz('snapshot-coin-ch13.json', defter13.body);
      const tahmin13 = await tahminIste(solPair.id, UA_13, '1');
      if (tahmin13.status === 200) ornekYaz('quote-coin-ch13.json', tahmin13.body);
      expect([defter13.status, tahmin13.status]).toEqual([404, 404]);
      expect((await defterIste(solPair.id, UA_13_KAYNAK)).status).toBe(404);
      expect((await tahminIste(solPair.id, UA_13_KAYNAK, '1')).status).toBe(404);
      const sk = await defterIste(solPair.id, UA_SK_ILK);
      expect(sk.status).toBe(200);
      expect(sk.body.data).toMatchObject({ coinSymbol: 'SOL', availableForSale: '0.5' });
      expect((await tahminIste(solPair.id, UA_SK_ILK, '1')).status).not.toBe(404);
    });

    it('HTTP: genel ağda defter ve tahmin 1.x ile 2.0 için aynı gövde', async () => {
      const d13 = await defterIste(genelPair.id, UA_13);
      const dSk = await defterIste(genelPair.id, UA_SK_ILK);
      expect([d13.status, dSk.status]).toEqual([200, 200]);
      expect(d13.body).toEqual(dSk.body);
      const t13 = await tahminIste(genelPair.id, UA_13, '2');
      const tSk = await tahminIste(genelPair.id, UA_SK_ILK, '2');
      expect([t13.status, tSk.status]).toEqual([200, 200]);
      expect(t13.body).toEqual(tSk.body);
    });
  });

  describe('B — SK istemcisi hiçbir şey kaybetmez', () => {
    it('2.0 UA\'sı ve UA\'sız istek coin çiftini AYNEN görür; 1.x listesi = o liste − coin çiftleri', async () => {
      const uasiz = await ciftler(undefined);
      const sk = await ciftler(UA_SK);
      const android = await ciftler('okhttp/4.12.0');
      expect(sk).toEqual(uasiz);
      expect(android).toEqual(uasiz);
      const sol = sk.find((p) => p.id === solPair.id)!;
      expect(sol).toMatchObject({ coinSymbol: 'SOL', minQuantityCoin: '0.001', quoteAsset: 'P1X' });
      expect(sk.filter((p) => p.coinSymbol != null).length).toBeGreaterThanOrEqual(5); // BTC·ETH·SOL·JUP·PAXG

      const eski = await ciftler(UA_13);
      expect(eski).toEqual(sk.filter((p) => p.coinSymbol == null)); // genel çiftler alan alan aynı, sıra aynı
    });

    it('coin defteri ve tahmini METİN adetle iner (1.3 çözemez: tools/e09/kirik ile aynı şekil)', async () => {
      const s = await getMarketSnapshot(solPair.id);
      expect(s).toMatchObject({ coinSymbol: 'SOL', availableForSale: '0.5', availableForBuy: '0' });
      expect(s.asks).toEqual([{ price: '11963', quantity: '0.5', orderCount: 1 }]);
      const q = await getMarketQuote(solPair.id, 'BUY', '0.5', null);
      expect(q).toMatchObject({ quantity: '0.5', availableQuantity: '0.5' });
      expect(q.fills.every((f) => typeof f.quantity === 'string')).toBe(true);
    });
  });

  describe('C — genel ağda adetler tamsayı', () => {
    it('defter', async () => {
      const yanit = await defterIste(genelPair.id, UA_13);
      ornekYaz('snapshot-genel.json', yanit.body);
      expect(yanit.status).toBe(200);
      const govde = yanit.body as { data: Satir };
      const s = govde.data;
      expect(s).toMatchObject({ techNetworkId: genelPair.id, availableForSale: 5, availableForBuy: 2, coinSymbol: null });
      expect(tamsayi(s.availableForSale) && tamsayi(s.availableForBuy)).toBe(true);
      const seviyeler = [...(s.bids as Satir[]), ...(s.asks as Satir[])];
      expect(seviyeler).toHaveLength(2);
      for (const sv of seviyeler) {
        expect(typeof sv.price).toBe('string');
        expect(tamsayi(sv.quantity) && tamsayi(sv.orderCount)).toBe(true);
      }
    });

    it('tahmin', async () => {
      const yanit = await tahminIste(genelPair.id, UA_13, '2');
      ornekYaz('quote-genel.json', yanit.body);
      expect(yanit.status).toBe(200);
      const govde = yanit.body as { data: Satir };
      const q = govde.data;
      expect(q).toMatchObject({ techNetworkId: genelPair.id, side: 'BUY', quantity: 2, availableQuantity: 2 });
      expect(tamsayi(q.quantity) && tamsayi(q.availableQuantity)).toBe(true);
      expect((q.fills as Satir[]).length).toBeGreaterThan(0);
      for (const f of q.fills as Satir[]) expect(tamsayi(f.quantity)).toBe(true);
      for (const k of ['estimatedPrice', 'estimatedTotal']) expect(typeof q[k]).toBe('string');
    });

    it('LIMIT emir (1.3 `createOrder` gövdesi) ve MARKET alım (1.3 `buyAnItem` gövdesi)', async () => {
      const u = await pazarOyuncusu();
      await prisma.userItem.create({ data: { userId: u, itemId: genelItem.id, level: 0, quantity: 3 } });
      const limit = await cagir(
        createMarketOrderHandler as unknown as Isleyici,
        istek(UA_13, {
          user: { uid: u },
          body: { techNetworkId: genelPair.id, side: 'SELL', type: 'LIMIT', price: '45', quantity: 1, expiresAt: new Date(Date.now() + 3_600_000).toISOString() },
        }),
        201,
      );
      const market = await cagir(
        marketBuyHandler as unknown as Isleyici,
        istek(UA_13, { user: { uid: u }, body: { techNetworkId: genelPair.id, quantity: 1 } }),
        201,
      );
      ornekYaz('emir-limit-genel.json', limit);
      ornekYaz('emir-market-genel.json', market);
      for (const d of [limit.data as Satir, market.data as Satir]) {
        for (const k of ['quantity', 'filledQuantity', 'remainingQty']) expect(tamsayi(d[k])).toBe(true);
        for (const k of ['id', 'userId', 'techNetworkId', 'side', 'type', 'status', 'createdAt']) expect(typeof d[k]).toBe('string');
      }
      expect(typeof (limit.data as Satir).price).toBe('string'); // 1.3 `MarketPlaceOrderData.price: String`
    });
  });

  describe('D — pozisyon listesi', () => {
    it('CH_13 satırında exitPrice anahtarı YOK; kapanmış SK_1 satırında var (ek alan)', async () => {
      const u = await oyuncu(10_000);
      tikVer(100);
      await createOrder({ userId: u, symbol: 'BTCUSDT', side: 'REINFORCE', type: 'MARKET', mode: 'MARKET', baseEnergy: '1000', source: 'MARKETPLACE' });
      const sk1 = await prisma.activeMission.findFirstOrThrow({ where: { userId: u }, orderBy: { openedAt: 'desc' } });
      expect(sk1.rulesVersion).toBe('SK_1');
      tikVer(104);
      await closeActiveMission({ positionId: sk1.id, userId: u, closeReason: 'MANUAL' });

      const ch13 = (durum: 'OPEN') =>
        prisma.activeMission.create({
          data: {
            userId: u, symbol: 'BTCUSDT', side: 'REINFORCE', powerMultiplier: 10, deploymentIndex: new Decimal(100),
            energyP1x: new Decimal(1_000), baseEnergy: new Decimal(100), status: durum, mode: 'MARKET', source: 'MARKETPLACE',
          },
        });
      const chAcik = await ch13('OPEN');
      const chKapali = await ch13('OPEN');
      expect(chAcik.rulesVersion).toBe('CH_13');
      mockedQuoted.mockResolvedValue({ price: new Decimal(101), source: 'PROXY' });
      await closeActiveMission({ positionId: chKapali.id, userId: u, closeReason: 'MANUAL' });
      tikVer(104);

      // 1.3 `PositionsService`: kapanmışlar `query=status==CLOSED`; varsayılan liste açıklar.
      const listele = (query: Record<string, string>) =>
        cagir(getPositionsHandler as unknown as Isleyici, istek(UA_13, { user: { uid: u }, query: { limit: '50', ...query } }));
      const kapali = await listele({ query: 'status==CLOSED' });
      const acik = await listele({});
      ornekYaz('pozisyon-kapali.json', kapali);
      ornekYaz('pozisyon-acik.json', acik);
      const bul = (govde: Satir, id: string) => (govde.data as Satir[]).find((x) => x.id === id)!;

      expect(typeof bul(kapali, sk1.id).exitPrice).toBe('string');
      expect('exitPrice' in bul(kapali, chKapali.id)).toBe(false);
      expect('exitPrice' in bul(acik, chAcik.id)).toBe(false);
      expect(bul(kapali, chKapali.id).closePrice).toBe('101');

      // 1.3 `Position`: zorunlu alanlar ve türleri
      for (const p of [...(kapali.data as Satir[]), ...(acik.data as Satir[])]) {
        for (const k of ['id', 'userId', 'symbol', 'side', 'entryPrice', 'sizeUsd', 'marginUsd', 'pnlUsd', 'status', 'openedAt', 'mode', 'source']) {
          expect(typeof p[k]).toBe('string');
        }
        expect(tamsayi(p.fee)).toBe(true);
        expect(typeof p.actioned).toBe('boolean');
      }
      expect(tamsayi(kapali.count) && tamsayi(acik.count)).toBe(true);
    });
  });

  describe('E — ödül önizlemesi', () => {
    it('ödülsüz yanıt: resmi sunucunun dört anahtarı, başka anahtar yok', async () => {
      const { out, res } = resYakala();
      const next = jest.fn();
      await getRewardPreviewHandler(
        istek(UA_13, { query: { leaderboardId: 'streak', periodType: 'DAILY' }, locale: 'en' }),
        res,
        next,
      );
      expect(next).not.toHaveBeenCalled();
      expect(out.status).toBe(200);
      expect(out.body).toEqual({ data: { leaderboardId: 'streak', periodType: 'DAILY', active: false, tiers: [] } });
    });
  });
});
