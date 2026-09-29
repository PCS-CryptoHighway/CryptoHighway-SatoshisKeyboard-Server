/**
 * PAXG AKIŞI — Pro ETH pili [ETH · PAXG] (plan §0.3; M1E-MIMARI-NOTU §2.2, E-S).
 *
 * Üç iddia, üçü de DAVRANIŞLA ölçülür:
 *   A1 Binance tikinden `market:price_update` yayınına PAXG gider; tik geçmişi
 *      (`market:ticks:PAXG:*`) ve Pro fiyat önbelleği (`proxy:price:pax-gold`)
 *      yazılır. (Akış adresinin kapsamla birebirliği `coin-kapsami.test.ts`te.)
 *   A2 Pro (grid-feed) PAXG'yi üç sonekle tanır; canlı fiyat varsa `PROXY`,
 *      yoksa `OFFLINE` (fiyat `null`) — yedek/uydurma fiyat YOK. Classic
 *      üçlünün `FALLBACK` davranışı değişmedi.
 *   A3 Pro piyasa listesi YALNIZ EKLENİR: Classic üçlü aynı sırayla başta,
 *      PAXG sonda; JUP Pro'ya girmez (yalnız SK terminali).
 *
 * Canlı Redis'e YAZILMAZ: redis modülü sahte; yerel sunucu aynı Redis'i okur.
 */
import { EventEmitter } from 'events';

const pipelineCalls: Array<[string, unknown[]]> = [];
const publishCalls: Array<[string, string]> = [];
const store = new Map<string, string>();

jest.mock('../../src/core/config/redis', () => {
  const pipe: Record<string, unknown> = {};
  for (const op of ['setEx', 'zAdd', 'zRemRangeByScore', 'zRem']) {
    pipe[op] = (...args: unknown[]) => {
      pipelineCalls.push([op, args]);
      return pipe;
    };
  }
  pipe.exec = async () => [];
  return {
    __esModule: true,
    default: {
      get: jest.fn(async (k: string) => store.get(k) ?? null),
      zRange: jest.fn(async () => []),
      multi: () => pipe,
      publish: jest.fn(async (ch: string, msg: string) => {
        publishCalls.push([ch, msg]);
        return 1;
      }),
      isOpen: false,
    },
  };
});

class SahteSoket extends EventEmitter {
  static son: SahteSoket | null = null;
  constructor(public url: string) {
    super();
    SahteSoket.son = this;
  }
  close() {
    /* yeniden bağlanma bu testte sürülmez */
  }
}
jest.mock('ws', () => ({ __esModule: true, default: SahteSoket }));

import { startBinancePriceStream } from '../../src/features/market/binance.service';
import { getQuotedPrice } from '../../src/features/leverage/data-provider/grid-feed.service';
import {
  CLASSIC_COINLER,
  ILAN_EDILEN_COINLER,
  PRO_COINLER,
  proKapsamda,
} from '../../src/features/market/coin-kapsami';

describe('A1 — Binance PAXG tiki yayına ve Pro önbelleğine gider', () => {
  beforeAll(() => jest.useFakeTimers());
  afterAll(() => jest.useRealTimers());

  it('paxgusdt@trade tiki → market:price_update.prices.PAXG + ticks + proxy:price:pax-gold', async () => {
    startBinancePriceStream();
    const soket = SahteSoket.son!;
    expect(soket.url).toContain('paxgusdt@trade');
    soket.emit('open');
    soket.emit('message', Buffer.from(JSON.stringify({ e: 'trade', s: 'PAXGUSDT', p: '2651.25' })));

    await jest.advanceTimersByTimeAsync(600);

    expect(pipelineCalls).toEqual(
      expect.arrayContaining([
        ['setEx', ['proxy:price:pax-gold', 60, '2651.25']],
        ['zAdd', ['market:ticks:PAXG:1s', expect.objectContaining({ value: expect.stringMatching(/:2651\.25$/) })]],
      ]),
    );
    const yayin = publishCalls.find(([ch]) => ch === 'market:price_update');
    expect(yayin).toBeDefined();
    const olay = JSON.parse(yayin![1]);
    expect(olay.type).toBe('MARKET_PRICE_UPDATE');
    expect(olay.payload.prices).toEqual({ PAXG: 2651.25 });
    expect(typeof olay.meta.ts).toBe('string');
  });
});

describe('A2 — Pro fiyat künyesi: PAXG canlıysa PROXY, değilse OFFLINE (uydurma yok)', () => {
  beforeEach(() => store.clear());

  it.each(['PAXGUSDT', 'PAXGUSD', 'paxgp1x'])('%s canlı fiyatla PROXY', async sym => {
    store.set('proxy:price:pax-gold', '2651.25');
    const q = await getQuotedPrice(sym);
    expect(q.source).toBe('PROXY');
    expect(q.price?.toString()).toBe('2651.25');
  });

  it('PAXG akışı yokken OFFLINE ve fiyat null — yer tutucu sayı YOK', async () => {
    const q = await getQuotedPrice('PAXGUSDT');
    expect(q).toEqual({ source: 'OFFLINE', price: null });
  });

  it('Classic üçlünün davranışı DEĞİŞMEDİ: akış yokken FALLBACK (çağıranlar işlem yapmaz)', async () => {
    const q = await getQuotedPrice('BTCUSDT');
    expect(q.source).toBe('FALLBACK');
  });

  it('JUP Pro fiyat yolunda tanınmaz (yalnız SK terminali)', async () => {
    await expect(getQuotedPrice('JUPUSDT')).rejects.toThrow(/Unknown symbol/);
  });
});

describe('A3 — Pro piyasa listesi add-only', () => {
  it('Classic üçlü aynı sırayla başta, PAXG sonda; hepsi ilan edilmiş', () => {
    expect([...PRO_COINLER]).toEqual([...CLASSIC_COINLER, 'PAXG']);
    for (const c of PRO_COINLER) expect(ILAN_EDILEN_COINLER as readonly string[]).toContain(c);
    expect(proKapsamda(' paxg ')).toBe(true);
    expect(proKapsamda('JUP')).toBe(false);
    expect(proKapsamda('DOGE')).toBe(false);
  });
});
