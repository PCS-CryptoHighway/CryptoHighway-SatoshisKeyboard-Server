/**
 * LİKİDASYON FİYAT KAYNAĞI — "hangi rakam gerçekten likide eder?"
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * DENETİM BULGUSU (2026-08-03, M3): ARAÇLAR CANLI YOLDAN FARKLI FİYAT OKUYORDU
 *
 * Aynı pozisyon için üç ayrı fiyat okuma biçimi vardı:
 *   • `liquidation.watcher`  → `market:price_update` Redis PUB/SUB akışı
 *                              (Binance stream'in o anki flush snapshot'ı)
 *   • `activeMission.worker` → `getCurrentPrice` → `proxy:price:*` Redis GET
 *   • denetim script'i       → `proxy:price:*` Redis GET
 *
 * `binance.service.flushPricesToRedis` her flush'ta AYNI `priceBuffer`'dan hem
 * `proxy:price:{coin}` anahtarını yazar hem `market:price_update` yayınlar —
 * yani değerler flush anında AYNIdır. Ama:
 *   • `proxy:price:*` TTL'i 60 sn'dir: akış duraksarsa anahtar 60 sn'ye kadar
 *     ESKİ değeri taşır, pub/sub ise hiç mesaj vermez,
 *   • `BINANCE_WS_ENABLED !== 'true'` iken `proxy:price:*`'ı 30 sn'de bir
 *     CoinGecko cron'u (`jobs/coingecko.proxy.job`) yazar ve
 *     `market:price_update` HİÇ yayınlanmaz — iki kaynak farklı borsadan
 *     beslenir.
 * Bu yüzden denetim script'inin bastığı rakam ile watcher'ın gerçekte
 * kullanacağı rakam ayrışabilir. Ayrışma SESSİZ kalmamalıdır.
 *
 * Bu modül iki kaynağı da okur, hangisinin kullanıldığını KÜNYELER ve aradaki
 * sapmayı ÖLÇER. Saf fonksiyonlar (parse/çözümleme/özet) I/O'suzdur; I/O yapan
 * iki fonksiyon istemciyi PARAMETRE olarak alır (test edilebilirlik + bu
 * modülün import edilmesi hiçbir bağlantı açmaz).
 *
 * UYDURMA FİYAT YOK: `grid-feed.service.getMidPrice` Redis boşsa sabit
 * FALLBACK_PRICES (BTC=50000) döner. Bu, grafik/quote için tolere edilebilir
 * ama LİKİDASYON kararı için ölümcüldür (uydurma fiyatla pozisyon kapatmak).
 * Buradaki okuyucular fiyat yoksa `null` döner — karar ölçülemez kalır.
 */
import { Decimal } from '@prisma/client/runtime/library';

/** Watcher'ın dinlediği kanal (`liquidation.watcher.PRICE_UPDATE_CHANNEL`). */
export const LIVE_PRICE_CHANNEL = 'market:price_update';

/** `binance.service` + `coingecko.proxy.job` bu anahtarı yazar, TTL 60 sn. */
export const proxyPriceKey = (coinId: string): string => `proxy:price:${coinId}`;

/** Taban sembol → proxy cache coin id (`grid-feed.service` ile aynı eşleme). */
export const COIN_ID: Record<string, string> = {
  BTC: 'bitcoin',
  ETH: 'ethereum',
  SOL: 'solana',
};

/** `liquidation.watcher.baseOf` ile birebir aynı — sembol → taban. */
const QUOTE_SUFFIXES = ['USDT', 'USD', 'P1X'] as const;
export const baseOf = (symbol: string): string | null => {
  const sym = symbol.toUpperCase();
  for (const q of QUOTE_SUFFIXES) {
    if (sym.endsWith(q)) return sym.slice(0, -q.length);
  }
  return null;
};

/** Fiyatın hangi yoldan geldiği — rapor künyesinde ZORUNLU alan. */
export type PriceSource =
  /** `market:price_update` — `liquidation.watcher`'ın gerçekte kullandığı akış. */
  | 'LIVE_STREAM'
  /** `proxy:price:*` — `activeMission.worker` (getCurrentPrice) ve operatör aracı. */
  | 'PROXY_CACHE';

export type ResolvedPrice = {
  base: string;
  /** Ölçümde KULLANILAN fiyat. */
  price: Decimal;
  source: PriceSource;
  /** Pub/sub akışından yakalanan fiyat (yakalanmadıysa null). */
  livePrice: Decimal | null;
  /** Redis cache'ten okunan fiyat (yoksa null). */
  cachePrice: Decimal | null;
  /** (cache − live) / live × 100. İki kaynaktan biri yoksa null. */
  deviationPct: number | null;
};

/**
 * Sapma bu yüzdeyi aşarsa rapor AÇIKÇA uyarır: denetimin rakamı ile canlı
 * likidasyonun rakamı aynı pozisyonu farklı tarafa düşürebilir.
 */
export const MAX_ACCEPTABLE_PRICE_DEVIATION_PCT = 0.5;

/**
 * `market:price_update` payload'ını çözer. Watcher'ın filtresiyle BİREBİR aynı:
 * sonlu ve pozitif olmayan fiyat ATILIR (bkz. liquidation.watcher.onPriceUpdate).
 */
export const parseLivePrices = (raw: string): Map<string, Decimal> => {
  const out = new Map<string, Decimal>();
  let evt: unknown;
  try {
    evt = JSON.parse(raw);
  } catch {
    return out;
  }
  const prices = (evt as { payload?: { prices?: Record<string, unknown> } } | null)?.payload?.prices;
  if (!prices || typeof prices !== 'object') return out;
  for (const [baseRaw, value] of Object.entries(prices)) {
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n) || n <= 0) continue;
    out.set(String(baseRaw).toUpperCase(), new Decimal(n));
  }
  return out;
};

/** (cache − live) / live × 100. Kaynaklardan biri yoksa ölçüm YOK ⇒ null. */
export const priceDeviationPct = (
  live: Decimal | null,
  cache: Decimal | null,
): number | null => {
  if (!live || !cache || live.isZero()) return null;
  return Number(cache.minus(live).div(live).mul(100).toFixed(4));
};

/**
 * KAYNAK SEÇİMİ: canlı akış varsa O kullanılır — çünkü `liquidation.watcher`
 * (kapatma yetkisi olan yol) tam olarak onu görür. Akış sessizse cache'e
 * düşülür ve bu DÜŞÜŞ künyeye yazılır; sessiz düşüş yasak.
 */
export const resolvePrice = (
  base: string,
  live: Decimal | null,
  cache: Decimal | null,
): ResolvedPrice | null => {
  const price = live ?? cache;
  if (!price) return null;
  return {
    base,
    price,
    source: live ? 'LIVE_STREAM' : 'PROXY_CACHE',
    livePrice: live,
    cachePrice: cache,
    deviationPct: priceDeviationPct(live, cache),
  };
};

export type PriceSourceReport = {
  /** Canlı akıştan ölçülen taban sayısı. */
  liveBases: number;
  /** Cache'e düşülen taban sayısı (canlı akış sessizdi). */
  cacheBases: number;
  /** Hiçbir kaynaktan fiyat gelmeyen tabanlar. */
  missingBases: string[];
  /** İki kaynağın da olduğu tabanlarda gözlenen en büyük |sapma| (%). */
  maxAbsDeviationPct: number | null;
  /** Sapmanın ölçülebildiği taban sayısı. */
  comparedBases: number;
  /** true ⇒ ölçüm, canlı likidasyon kaynağıyla birebir aynı akıştan. */
  matchesLiquidationSource: boolean;
  /** true ⇒ sapma kabul sınırının altında (veya ölçülemedi). */
  deviationOk: boolean;
};

export const summarizePriceSources = (params: {
  resolved: ResolvedPrice[];
  missingBases: string[];
}): PriceSourceReport => {
  const { resolved, missingBases } = params;
  const liveBases = resolved.filter(r => r.source === 'LIVE_STREAM').length;
  const cacheBases = resolved.filter(r => r.source === 'PROXY_CACHE').length;
  const deviations = resolved
    .map(r => r.deviationPct)
    .filter((d): d is number => d !== null)
    .map(d => Math.abs(d));
  const maxAbsDeviationPct = deviations.length ? Math.max(...deviations) : null;
  return {
    liveBases,
    cacheBases,
    missingBases,
    maxAbsDeviationPct,
    comparedBases: deviations.length,
    // Tek bir taban bile cache'ten geldiyse ölçüm canlı yoldan AYRIŞMIŞTIR.
    matchesLiquidationSource: cacheBases === 0 && liveBases > 0,
    deviationOk:
      maxAbsDeviationPct === null || maxAbsDeviationPct <= MAX_ACCEPTABLE_PRICE_DEVIATION_PCT,
  };
};

/* ───────────────────────────────────────────────────────────────────────────
 * I/O — istemciler PARAMETRE olarak gelir (modül import'u bağlantı AÇMAZ).
 * ─────────────────────────────────────────────────────────────────────────── */

export type PriceCacheReader = {
  get(key: string): Promise<string | null>;
};

export type PriceStreamSubscriber = {
  subscribe(channel: string, listener: (message: string) => void): Promise<unknown>;
  unsubscribe(channel: string): Promise<unknown>;
};

/** `proxy:price:*` — worker'ın ve operatör aracının kaynağı. Fallback YOK. */
export const readProxyCachePrices = async (params: {
  client: PriceCacheReader;
  bases: string[];
}): Promise<Map<string, Decimal>> => {
  const out = new Map<string, Decimal>();
  for (const base of params.bases) {
    const coinId = COIN_ID[base];
    if (!coinId) continue;
    const cached = await params.client.get(proxyPriceKey(coinId));
    if (!cached) continue;
    const n = parseFloat(cached);
    if (!Number.isFinite(n) || n <= 0) continue;
    out.set(base, new Decimal(n));
  }
  return out;
};

/**
 * `market:price_update` — WATCHER'IN KAYNAĞI. Kanal pub/sub olduğu için tek bir
 * "oku" çağrısı yoktur: belirtilen süre boyunca DİNLENİR ve her taban için en
 * son gelen tick tutulur (watcher da her tick'te en son fiyatla karar verir).
 * Akış kapalıysa (BINANCE_WS_ENABLED != true) süre boyunca hiç mesaj gelmez ve
 * boş dönülür — bu bir hata değil, RAPORLANMASI gereken bir durumdur.
 */
export const collectLiveStreamPrices = async (params: {
  subscriber: PriceStreamSubscriber;
  listenMs: number;
}): Promise<{ prices: Map<string, Decimal>; ticks: number }> => {
  const prices = new Map<string, Decimal>();
  let ticks = 0;
  if (params.listenMs <= 0) return { prices, ticks };

  const listener = (raw: string) => {
    const parsed = parseLivePrices(raw);
    if (!parsed.size) return;
    ticks++;
    parsed.forEach((value, base) => prices.set(base, value));
  };

  await params.subscriber.subscribe(LIVE_PRICE_CHANNEL, listener);
  try {
    await new Promise<void>(resolve => setTimeout(resolve, params.listenMs));
  } finally {
    try {
      await params.subscriber.unsubscribe(LIVE_PRICE_CHANNEL);
    } catch {
      /* bağlantı zaten kapalı olabilir — dinleme sona erdi, sonuç geçerli. */
    }
  }
  return { prices, ticks };
};
