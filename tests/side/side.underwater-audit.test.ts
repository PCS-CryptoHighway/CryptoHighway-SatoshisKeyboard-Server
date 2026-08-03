/**
 * DENETİM SCRIPT'İ — YANLIŞ GÜVENCE VERMEZ.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * DENETİM BULGUSU (2026-08-03, B3)
 *
 * `scripts/audit-underwater-positions.ts` fiyatı Redis'ten okur
 * (`proxy:price:*`, TTL 60 sn). Binance/proxy akışı duraksarsa anahtarlar
 * expire olur. Eski sürüm bu pozisyonları sessizce `skipped` sayıyor ve
 * "toplu likidasyon riski YOK" basıyordu — script'in KÖRLÜĞÜ, operatöre
 * GÜVENCE gibi görünüyordu. En kötü hâli: tüm fiyatlar düşerse rapor
 * "0 AT_RISK" der, operatör deploy eder, ilk tick'te yığın likide olur.
 *
 * Bu dosya pinler:
 *   • fiyatı/PnL'i olmayan pozisyon ASLA `HEALTHY` sayılmaz → `PRICE_MISSING`,
 *   • kapsama eşiğin altına düşerse özet `coverageOk=false` ve exit kodu 2,
 *   • exit kodu 0 yalnız kapsama yeterliyken döner,
 *   • eşik birleştirmesinin canlı etkisi RAKAMLA raporlanır.
 */

import { Decimal } from '@prisma/client/runtime/library';

import {
  EXIT_LOW_COVERAGE,
  EXIT_OK,
  MIN_PRICE_COVERAGE,
  classifyPosition,
  summarize,
} from '../../scripts/audit-underwater-positions.core';
import {
  LIQUIDATION_THRESHOLD_RATIO,
  PREVIOUS_WATCHER_THRESHOLD_RATIO,
} from '../../src/features/leverage/activeMission/liquidation.safety';
import {
  LIVE_PRICE_CHANNEL,
  MAX_ACCEPTABLE_PRICE_DEVIATION_PCT,
  baseOf,
  collectLiveStreamPrices,
  parseLivePrices,
  priceDeviationPct,
  readProxyCachePrices,
  resolvePrice,
  summarizePriceSources,
} from '../../src/features/leverage/activeMission/liquidation-price-source';

const D = (n: number | string) => new Decimal(n);

const base = (over: Partial<Parameters<typeof classifyPosition>[0]> = {}) => ({
  id: 'pos-1',
  userId: 'user-1',
  symbol: 'BTCUSDT',
  side: 'REINFORCE',
  baseEnergy: D(100),
  deploymentIndex: D(100),
  price: D(90) as Decimal | null,
  pnl: D(-50) as Decimal | null,
  ...over,
});

// ─────────────────────────────────────────────────────────────────────────────
describe('A1 — FİYATSIZ POZİSYON "HEALTHY" DEĞİLDİR', () => {
  it('fiyat yoksa PRICE_MISSING (HEALTHY DEĞİL)', () => {
    const row = classifyPosition(base({ price: null, pnl: null }));
    expect(row.bucket).toBe('PRICE_MISSING');
    expect(row.bucket).not.toBe('HEALTHY');
    expect(row.reason).toBe('NO_PRICE');
  });

  it('sembol tanınmıyorsa PRICE_MISSING (sessizce atlanmaz)', () => {
    const row = classifyPosition(base({ price: null, pnl: null, reason: 'UNKNOWN_SYMBOL' }));
    expect(row.bucket).toBe('PRICE_MISSING');
    expect(row.reason).toBe('UNKNOWN_SYMBOL');
  });

  it('PnL hesabı patlarsa PRICE_MISSING (fiyat VARSA bile)', () => {
    const row = classifyPosition(base({ price: D(90), pnl: null, reason: 'PNL_ERROR' }));
    expect(row.bucket).toBe('PRICE_MISSING');
    expect(row.reason).toBe('PNL_ERROR');
  });

  it('ölçülemeyen satır fiyat/pnl uydurmaz ("-" basar), zarar% sıralamayı kirletmez', () => {
    const row = classifyPosition(base({ price: null, pnl: null }));
    expect(row.price).toBe('-');
    expect(row.pnl).toBe('-');
    expect(row.lossPct).toBe(-1);
  });

  it('ölçülebilen pozisyonlar doğru sınıflanır', () => {
    expect(classifyPosition(base({ pnl: D(-10) })).bucket).toBe('HEALTHY');
    expect(classifyPosition(base({ pnl: D(-85) })).bucket).toBe('NEAR');
    expect(classifyPosition(base({ pnl: D(-100) })).bucket).toBe('AT_RISK');
    expect(classifyPosition(base({ pnl: D(-250) })).bucket).toBe('AT_RISK');
    // Birleştirilmiş eşik: %99,6 zarar artık AT_RISK DEĞİL.
    expect(classifyPosition(base({ pnl: D('-99.6') })).bucket).toBe('NEAR');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('A2 — DÜŞÜK FİYAT KAPSAMASI = SIFIRDAN FARKLI EXIT KODU', () => {
  const rows = (measured: number, missing: number) => [
    ...Array.from({ length: measured }, (_, i) =>
      classifyPosition(base({ id: `ok-${i}`, pnl: D(-10) })),
    ),
    ...Array.from({ length: missing }, (_, i) =>
      classifyPosition(base({ id: `nx-${i}`, price: null, pnl: null })),
    ),
  ];

  const run = (measured: number, missing: number) =>
    summarize({
      rows: rows(measured, missing),
      openPositions: measured + missing,
      missingPriceBases: missing ? ['BTC'] : [],
      atRiskAtPreviousRatio: 0,
    });

  it('TÜM fiyatlar düştüğünde rapor "sağlıklı" DEMEZ ve exit 2 döner', () => {
    const s = run(0, 40);
    expect(s.healthy).toBe(0);
    expect(s.priceMissing).toBe(40);
    expect(s.priceCoverage).toBe(0);
    expect(s.coverageOk).toBe(false);
    expect(s.exitCode).toBe(EXIT_LOW_COVERAGE);
    expect(s.exitCode).not.toBe(EXIT_OK);
  });

  it('kapsama eşiğin ALTINDA ⇒ exit 2', () => {
    const s = run(89, 11); // %89
    expect(s.priceCoverage).toBeLessThan(MIN_PRICE_COVERAGE);
    expect(s.coverageOk).toBe(false);
    expect(s.exitCode).toBe(EXIT_LOW_COVERAGE);
  });

  it('kapsama eşiğe TAM eşit ⇒ kabul (exit 0)', () => {
    const s = run(90, 10); // %90
    expect(s.priceCoverage).toBe(MIN_PRICE_COVERAGE);
    expect(s.coverageOk).toBe(true);
    expect(s.exitCode).toBe(EXIT_OK);
  });

  it('tam kapsama ⇒ exit 0', () => {
    const s = run(100, 0);
    expect(s.priceCoverage).toBe(1);
    expect(s.exitCode).toBe(EXIT_OK);
  });

  it('açık pozisyon yoksa kapsama sorunu yoktur (exit 0)', () => {
    const s = run(0, 0);
    expect(s.priceCoverage).toBe(1);
    expect(s.exitCode).toBe(EXIT_OK);
  });

  it('AT_RISK sayısı exit kodunu ETKİLEMEZ — o operatör kararı, doğruluk sorunu değil', () => {
    const s = summarize({
      rows: [classifyPosition(base({ pnl: D(-500) }))],
      openPositions: 1,
      missingPriceBases: [],
      atRiskAtPreviousRatio: 1,
    });
    expect(s.atRisk).toBe(1);
    expect(s.exitCode).toBe(EXIT_OK);
  });

  it('PRICE_MISSING satırları `measured` sayısına GİRMEZ', () => {
    const s = run(30, 70);
    expect(s.measured).toBe(30);
    expect(s.openPositions).toBe(100);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('A3 — EŞİK BİRLEŞTİRMESİNİN CANLI ETKİSİ ÖLÇÜLEBİLİR', () => {
  it('özet, tek eşiği ve ölçüm için eski oranı birlikte raporlar', () => {
    const s = summarize({
      rows: [],
      openPositions: 0,
      missingPriceBases: [],
      atRiskAtPreviousRatio: 0,
    });
    expect(s.thresholdRatio).toBe(LIQUIDATION_THRESHOLD_RATIO);
    expect(s.thresholdRatio).toBe(1);
    expect(s.previousWatcherThresholdRatio).toBe(PREVIOUS_WATCHER_THRESHOLD_RATIO);
  });

  it('thresholdDelta = eski oranla likide olacak − yeni oranla likide olacak', () => {
    // 3 pozisyon %99,6 zararda: eski watcher oranıyla AT_RISK, yeni oranla DEĞİL.
    const measured = [0, 1, 2].map(i => classifyPosition(base({ id: `n-${i}`, pnl: D('-99.6') })));
    const s = summarize({
      rows: measured,
      openPositions: 3,
      missingPriceBases: [],
      atRiskAtPreviousRatio: 3,
    });
    expect(s.atRisk).toBe(0);
    expect(s.thresholdDelta).toBe(3); // birleştirme 3 pozisyonu likidasyondan kurtardı
  });

  it('rapor salt-okunur olduğunu künyesinde taşır', () => {
    const s = summarize({ rows: [], openPositions: 0, missingPriceBases: [], atRiskAtPreviousRatio: 0 });
    expect(s.readOnly).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
/**
 * A4 — FİYAT KAYNAĞI: DENETİM, CANLI LİKİDASYONUN GÖRDÜĞÜ RAKAMI ÖLÇER
 *
 * DENETİM BULGUSU (2026-08-03, M3): script fiyatı `proxy:price:*` cache'inden
 * okuyordu; canlı likidasyonu tetikleyen `liquidation.watcher` ise fiyatı
 * `market:price_update` pub/sub akışından alır. Normalde aynı Binance flush'ı
 * ikisini de yazar, ama cache TTL'i 60 sn'dir ve `BINANCE_WS_ENABLED != true`
 * iken cache'i CoinGecko cron'u besler, kanal ise HİÇ yayın yapmaz. Yani
 * script'in rakamı watcher'ın yapacağıyla örtüşmeyebilirdi — SESSİZCE.
 *
 * Bu blok pinler:
 *   • canlı akış varsa ölçüm ONDAN yapılır (watcher ile aynı kaynak),
 *   • akış sessizse cache'e düşülür ama künye `PROXY_CACHE` der ve
 *     `matchesLiquidationSource=false` olur (rapor "yaklaşık" uyarısı basar),
 *   • iki kaynak da varsa aradaki sapma RAKAMLA ölçülür,
 *   • hiçbir kaynak yoksa fiyat uydurulmaz (null ⇒ PRICE_MISSING).
 */
describe('A4 — FİYAT KAYNAĞI CANLI LİKİDASYONLA HİZALI VE KÜNYELİ', () => {
  const evt = (prices: Record<string, unknown>) =>
    JSON.stringify({ version: 'v1', type: 'MARKET_PRICE_UPDATE', payload: { prices } });

  it('watcher ile AYNI kanal adı kullanılır', () => {
    expect(LIVE_PRICE_CHANNEL).toBe('market:price_update');
  });

  it('akış payload\'ı watcher ile AYNI filtreyle çözülür (sonlu ve pozitif)', () => {
    const parsed = parseLivePrices(evt({ btc: 70000, ETH: 3200, SOL: 0, XRP: 'abc', DOGE: -5 }));
    expect(parsed.get('BTC')!.toString()).toBe('70000');
    expect(parsed.get('ETH')!.toString()).toBe('3200');
    expect(parsed.has('SOL')).toBe(false);
    expect(parsed.has('XRP')).toBe(false);
    expect(parsed.has('DOGE')).toBe(false);
  });

  it('bozuk JSON çökertmez, boş döner', () => {
    expect(parseLivePrices('{bozuk').size).toBe(0);
    expect(parseLivePrices('null').size).toBe(0);
    expect(parseLivePrices(JSON.stringify({ payload: {} })).size).toBe(0);
  });

  it('CANLI AKIŞ varsa ölçüm ondan yapılır — cache DEĞİL', () => {
    const r = resolvePrice('BTC', D(70000), D(69000))!;
    expect(r.source).toBe('LIVE_STREAM');
    expect(r.price.toString()).toBe('70000');
  });

  it('akış sessizse cache\'e düşülür ve bu KÜNYEYE yazılır', () => {
    const r = resolvePrice('BTC', null, D(69000))!;
    expect(r.source).toBe('PROXY_CACHE');
    expect(r.price.toString()).toBe('69000');
    const s = summarizePriceSources({ resolved: [r], missingBases: [] });
    expect(s.matchesLiquidationSource).toBe(false); // rapor "YAKLAŞIKTIR" der
  });

  it('hiçbir kaynak yoksa fiyat UYDURULMAZ (null ⇒ PRICE_MISSING)', () => {
    expect(resolvePrice('BTC', null, null)).toBeNull();
    const row = classifyPosition(base({ price: null, pnl: null }));
    expect(row.bucket).toBe('PRICE_MISSING');
  });

  it('iki kaynak arasındaki sapma RAKAMLA ölçülür', () => {
    expect(priceDeviationPct(D(100), D(101))).toBe(1);
    expect(priceDeviationPct(D(100), D(99.5))).toBe(-0.5);
    expect(priceDeviationPct(D(100), D(100))).toBe(0);
    expect(priceDeviationPct(null, D(100))).toBeNull();
    expect(priceDeviationPct(D(100), null)).toBeNull();
    expect(priceDeviationPct(D(0), D(100))).toBeNull();
  });

  it('sapma sınırı aşılırsa özet `deviationOk=false` der', () => {
    const ok = summarizePriceSources({
      resolved: [resolvePrice('BTC', D(100), D('100.4'))!],
      missingBases: [],
    });
    expect(ok.maxAbsDeviationPct).toBeLessThanOrEqual(MAX_ACCEPTABLE_PRICE_DEVIATION_PCT);
    expect(ok.deviationOk).toBe(true);

    const bad = summarizePriceSources({
      resolved: [resolvePrice('BTC', D(100), D(102))!, resolvePrice('ETH', D(100), D('100.1'))!],
      missingBases: [],
    });
    expect(bad.maxAbsDeviationPct).toBe(2);
    expect(bad.deviationOk).toBe(false);
    expect(bad.comparedBases).toBe(2);
  });

  it('TÜM tabanlar canlı akıştan geldiyse ölçüm canlı yolla BİREBİR aynıdır', () => {
    const s = summarizePriceSources({
      resolved: [resolvePrice('BTC', D(70000), D(70000))!, resolvePrice('ETH', D(3200), null)!],
      missingBases: [],
    });
    expect(s.liveBases).toBe(2);
    expect(s.cacheBases).toBe(0);
    expect(s.matchesLiquidationSource).toBe(true);
  });

  it('hiç fiyat yoksa "canlı yolla aynı" İDDİA EDİLMEZ', () => {
    const s = summarizePriceSources({ resolved: [], missingBases: ['BTC', 'ETH'] });
    expect(s.matchesLiquidationSource).toBe(false);
    expect(s.missingBases).toEqual(['BTC', 'ETH']);
  });

  it('sembol → taban çevrimi watcher ile aynı', () => {
    expect(baseOf('BTCUSDT')).toBe('BTC');
    expect(baseOf('ethusd')).toBe('ETH');
    expect(baseOf('SOLP1X')).toBe('SOL');
    expect(baseOf('WEIRD')).toBeNull();
  });

  it('canlı akış dinleyicisi kanala abone olur, süre sonunda aboneliği bırakır', async () => {
    let listener: ((m: string) => void) | null = null;
    const subscribe = jest.fn(async (_ch: string, l: (m: string) => void) => {
      listener = l;
      // İlk tick'ler dinleme süresi içinde gelir.
      setTimeout(() => l(evt({ BTC: 70000, ETH: 3000 })), 5);
      setTimeout(() => l(evt({ BTC: 70500 })), 10); // en SON tick geçerlidir
    });
    const unsubscribe = jest.fn(async () => undefined);

    const out = await collectLiveStreamPrices({
      subscriber: { subscribe, unsubscribe },
      listenMs: 60,
    });

    expect(subscribe).toHaveBeenCalledWith(LIVE_PRICE_CHANNEL, expect.any(Function));
    expect(unsubscribe).toHaveBeenCalledWith(LIVE_PRICE_CHANNEL);
    expect(listener).not.toBeNull();
    expect(out.ticks).toBe(2);
    expect(out.prices.get('BTC')!.toString()).toBe('70500');
    expect(out.prices.get('ETH')!.toString()).toBe('3000');
  });

  it('akış hiç yayın yapmazsa boş döner (hata değil, RAPORLANACAK durum)', async () => {
    const out = await collectLiveStreamPrices({
      subscriber: { subscribe: jest.fn(async () => undefined), unsubscribe: jest.fn(async () => undefined) },
      listenMs: 20,
    });
    expect(out.ticks).toBe(0);
    expect(out.prices.size).toBe(0);
  });

  it('cache okuyucusu geçersiz/eksik değerde fiyat UYDURMAZ (fallback yok)', async () => {
    const store: Record<string, string> = {
      'proxy:price:bitcoin': '70000.5',
      'proxy:price:ethereum': '0',
      'proxy:price:solana': 'not-a-number',
    };
    const out = await readProxyCachePrices({
      client: { get: async (k: string) => store[k] ?? null },
      bases: ['BTC', 'ETH', 'SOL', 'XRP'],
    });
    expect(out.get('BTC')!.toString()).toBe('70000.5');
    expect(out.has('ETH')).toBe(false);
    expect(out.has('SOL')).toBe(false);
    expect(out.has('XRP')).toBe(false); // tanınmayan taban ⇒ anahtar bile yok
  });
});
