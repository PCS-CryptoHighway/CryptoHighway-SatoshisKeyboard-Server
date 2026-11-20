import WebSocket from 'ws';
import logger from '../../core/config/logger';
import redisClient from '../../core/config/redis';
import { TAZE_MS } from '../sk-onboarding/strike.fiyat';

const BINANCE_WS_URL = 'wss://stream.binance.com:9443/ws/btcusdt@trade/ethusdt@trade/solusdt@trade/jupusdt@trade/paxgusdt@trade';
/** Yalnız test (X418): sahte yerel WS sunucusu. Canlıda hep `BINANCE_WS_URL`. */
let akisUrl = BINANCE_WS_URL;

export const TICK_RETENTION = {
  '1s': 10 * 60,       // 10 dakika
  '1m': 2 * 60 * 60,   // 2 saat
  '1h': 7 * 24 * 3600, // 7 gün
};

const SYMBOL_MAP: Record<string, { coin: string; symbol: string }> = {
  BTCUSDT: { coin: 'bitcoin', symbol: 'BTC' },
  ETHUSDT: { coin: 'ethereum', symbol: 'ETH' },
  SOLUSDT: { coin: 'solana', symbol: 'SOL' },
  JUPUSDT: { coin: 'jupiter', symbol: 'JUP' },
  // Pro ETH pili [ETH · PAXG] (plan §0.3). `pax-gold` = CoinGecko kimliği;
  // grid-feed `proxy:price:pax-gold`u okur. Yedek fiyatı YOK: akış yoksa OFFLINE.
  PAXGUSDT: { coin: 'pax-gold', symbol: 'PAXG' },
};

/**
 * K163 (d): coin → Binance spot paritesi, canlı akışın KENDİ haritasından (ikinci liste yok). Akışta olmayan coin →
 * undefined: o coinin fiyatı da referansı da Binance'ten gelmez, `/market/tickers` açılış alanı taşımaz.
 */
/** #400 · canlı akışın sembolleri (BTC, ETH, …), aynı haritadan: WS açılış anlık görüntüsü bunları okur. */
export function binanceSembolleri(): string[] {
  return Object.values(SYMBOL_MAP).map(v => v.symbol);
}

export function binanceSpotParitesi(symbol: string): string | undefined {
  for (const [parite, v] of Object.entries(SYMBOL_MAP)) if (v.symbol === symbol) return parite;
  return undefined;
}

let ws: WebSocket | null = null;
const priceBuffer = new Map<string, number>();
let flushInterval: NodeJS.Timeout | null = null;

// ═══ SESSİZLİK BEKÇİSİ (2026-09-28 olayı) ══════════════════════════════════
//
// 🔴 OLAY: `market:ticks:BTC:1s` 16:14'te durdu, süreç ayaktaydı, `/sk/time`
// 200 dönüyordu, log "Binance WebSocket connected" diyordu; akış ancak 18:06'da
// elle yeniden başlatmayla döndü. Ölçülen: Mac 16:14:18'de kapak kapanınca
// uykuya girdi (`pmset -g log` › "Clamshell Sleep"); o andan 18:06'ya kadar
// logda NE Binance `close`/`error` NE Redis hatası NE "Failed to flush" var.
// Yani soket yarı açık (half-open) kaldı: karşı taraf bağlantıyı kapattı,
// uyuyan makine bunu duymadı, istemci hiç yazmadığı için de öğrenemedi —
// `close` olayı gelmeyince yeniden bağlanma dalı HİÇ koşmadı ve tampona fiyat
// düşmediği için flush sessizce boş döndü. Hata yok, tik yok, alarm yok.
//
// İKİ ÖNLEM, TEK EŞİK:
//   1. Soket `TAZE_MS`ten uzun süre tek mesaj getirmezse `terminate()` edilir;
//      `close` dalı 5 sn sonra yeniden bağlar. BTC'de işlem saniyede defalarca
//      akar — 5 sn sessizlik akışın ölü olduğu demektir.
//   2. Redis'e son başarılı tik yazımı `TAZE_MS`ten eskiyse TEK satır yüksek
//      sesli alarm (geçişte bir kez; dönüşte bir kez) ve `/health` ›
//      `metrics.price` `stale`.
//
// NEDEN `TAZE_MS` (5 sn): okuyucuların OFFLINE eşiği zaten bu sayıdır
// (`strike.fiyat.ts`, `terminal.fiyat.ts` "iki taraf tek sayı"). Eşik aşıldığı
// anda oyuncu OFFLINE görür; yazarın alarmı da aynı anda çalmalı — ne önce
// (yanlış alarm) ne sonra (sessiz kayıp). Uydurma ikinci bir sayı yok.
const BEKCI_TUR_MS = 1_000;
let akisBaslangicMs: number | null = null;
let sonMesajMs = 0;
let sonYazimMs: number | null = null;
let sessizAlarmda = false;
let bekci: NodeJS.Timeout | null = null;
/** X219: ortak kapanış akışı durdurduysa `close` yeniden bağlanmaz. */
let durduruldu = false;

// ═══ YENİDEN BAĞLANMA TEK YOLDAN (X418 · 2026-11-18 olayı) ════════════════
//
// 🔴 OLAY: 11-18 13:42:07 bekçi «SILENT … terminating to reconnect» yazdı ve
// `terminate()` etti; alarm satırı `ws=CLOSING` dedi. Sonra ~20 saat NE
// «closed. Reconnecting» NE «Starting» satırı: `close` olayı HİÇ gelmedi.
// `ws@8` `close`u yalnız soketin `close`u VE alıcının (`Receiver`,
// permessage-deflate açık — Binance müzakere ediyor, ölçüldü) `finish`i
// birlikte gelince yayar; ikisinden biri askıda kalınca soket CLOSING'de
// donar. Eski kodda yeniden bağlanmanın TEK tetiği o `close` dinleyicisiydi,
// bekçi yalnız OPEN sokete bakıyordu ve `startBinancePriceStream` `ws`
// null olmadıkça dönüyordu — üç kapı birden kapalı, akış sonsuza dek ölü.
//
// ONARIM: soketi bırakmak (`soketiBirak`) ve yeniden bağlanmayı planlamak
// (`yenidenBaglanmayiPlanla`) TEK yoldur; `close`, `error` ve bekçi aynı
// yoldan geçer ve hiçbiri `close` olayını BEKLEMEZ. Eski soketin dinleyicileri
// sökülür: geç gelen `close`/`error` yeni bağlantıya dokunamaz (ikinci
// bağlantı yok). Zamanlayıcı tek: planlıyken ikinci plan yapılmaz.
// Geri çekilme 5 sn'den başlar (eski sabit), her denemede ikiye katlanır,
// 60 sn'de durur; `open` sayacı sıfırlar.
const YENIDEN_ILK_MS = 5_000;
const YENIDEN_TAVAN_MS = 60_000;
const EL_SIKISMA_MS = 10_000;
/** Açık olmayan (CONNECTING/CLOSING/CLOSED) soket bundan uzun takılırsa bırakılır. */
export const ASKIDA_SOKET_MS = EL_SIKISMA_MS + TAZE_MS;
let yenidenZamanlayici: NodeJS.Timeout | null = null;
let yenidenDeneme = 0;

/** `n`. yeniden bağlanma denemesinin gecikmesi: 5 · 10 · 20 · 40 · 60 · 60 … sn. */
export function binanceYenidenBaglanmaMs(n: number): number {
  return Math.min(YENIDEN_ILK_MS * 2 ** Math.max(0, n), YENIDEN_TAVAN_MS);
}

/** #182: ±%30 jitter — aynı anda kopan süreçler aynı saniyede yeniden vurmasın. */
export const YENIDEN_JITTER = 0.3;
/** #182: el sıkışmada HTTP yanıtı (Binance 418 = IP yasağı, 429 = hız sınırı). */
export type BinanceSonHata = { status: number; retryAfterMs: number | null } | null;

/**
 * #182 N1 (alfa ONAY 11-20): `Retry-After` üst kıskacı. 2^31−1 ms üstü bir gecikme Node'da
 * `TimeoutOverflowWarning` ile 1 ms'ye düşer → bozuk/çok ileri bir başlık koruma dalını
 * anında yeniden bağlanma döngüsüne çevirirdi (denetçi ölçtü). En çok 24 saat.
 */
export const RETRY_AFTER_TAVAN_MS = 24 * 60 * 60 * 1000;

/**
 * #182 · gerçek bekleme (saf; `rastgele` ∈ [0, 1)). Tavan 60 sn KALIR (X418
 * tasarımı, alfa kararı 11-19): taban `binanceYenidenBaglanmaMs`, üstüne
 * ±%30 jitter, sonuç [1 sn, 60 sn]. 418/429'da ısrar yasağı uzatır →
 * max(`Retry-After`, 60 sn), en çok `RETRY_AFTER_TAVAN_MS` (24 sa).
 */
export function yenidenBaglanmaGecikmesi(deneme: number, sonHata: BinanceSonHata, rastgele: number): number {
  if (sonHata && (sonHata.status === 418 || sonHata.status === 429)) {
    return Math.min(RETRY_AFTER_TAVAN_MS, Math.max(sonHata.retryAfterMs ?? 0, YENIDEN_TAVAN_MS));
  }
  const taban = binanceYenidenBaglanmaMs(deneme);
  const carpan = 1 - YENIDEN_JITTER + 2 * YENIDEN_JITTER * Math.min(Math.max(rastgele, 0), 1);
  return Math.min(YENIDEN_TAVAN_MS, Math.max(1_000, Math.round(taban * carpan)));
}

/** `Retry-After` başlığı (saniye ya da HTTP tarihi) → ms; okunamazsa null. */
export function retryAfterMs(ham: string | string[] | undefined, simdi: number = Date.now()): number | null {
  const v = Array.isArray(ham) ? ham[0] : ham;
  if (v === undefined || v.trim() === '') return null;
  const sn = Number(v);
  if (Number.isFinite(sn) && sn >= 0) return Math.round(sn * 1000);
  const t = Date.parse(v);
  return Number.isFinite(t) ? Math.max(0, t - simdi) : null;
}
let sonHata: BinanceSonHata = null;

/** Açık soket `esikMs`ten uzun süredir tek mesaj getirmedi mi? */
export function wsSessizMi(simdi: number, sonMesaj: number, esikMs: number = TAZE_MS): boolean {
  return simdi - sonMesaj > esikMs;
}

export type FiyatYazariDurumu =
  | { status: 'off'; why: string }
  | { status: 'unknown'; why: string; thresholdMs: number }
  | { status: 'ok'; lastWriteAt: string; ageMs: number; thresholdMs: number }
  | { status: 'stale'; lastWriteAt: string | null; ageMs: number | null; thresholdMs: number };

/**
 * Yazarın hükmü — DÖRT hâl ayrı tutulur ("bakamadım" ile "temiz" aynı şekle
 * sahip olamaz):
 *   off     — akış bu süreçte hiç başlatılmadı (BINANCE_WS_ENABLED kapalı)
 *   unknown — başladı, henüz eşik kadar süre geçmedi ve ilk yazım yok (taze açılış)
 *   ok      — son yazım eşik içinde
 *   stale   — son yazım eşikten eski ya da eşik geçtiği hâlde hiç yazılmadı
 */
export function fiyatYazariHukmu(
  simdi: number,
  durum: { basladi: number | null; sonYazim: number | null },
  esikMs: number = TAZE_MS,
): FiyatYazariDurumu {
  if (durum.basladi === null) {
    return { status: 'off', why: 'Binance akışı bu süreçte başlatılmadı (BINANCE_WS_ENABLED != true)' };
  }
  if (durum.sonYazim === null) {
    return simdi - durum.basladi > esikMs
      ? { status: 'stale', lastWriteAt: null, ageMs: null, thresholdMs: esikMs }
      : { status: 'unknown', why: 'akış yeni başladı, henüz tik yazılmadı', thresholdMs: esikMs };
  }
  const yas = simdi - durum.sonYazim;
  const lastWriteAt = new Date(durum.sonYazim).toISOString();
  return yas > esikMs
    ? { status: 'stale', lastWriteAt, ageMs: yas, thresholdMs: esikMs }
    : { status: 'ok', lastWriteAt, ageMs: yas, thresholdMs: esikMs };
}

/** `/health` › `metrics.price` — bu sürecin yazarının şu anki hükmü. */
export function fiyatYazariDurumu(simdi: number = Date.now()): FiyatYazariDurumu {
  return fiyatYazariHukmu(simdi, { basladi: akisBaslangicMs, sonYazim: sonYazimMs });
}

/** Bekçinin gördüğü soket yüzü — testte sahte soket verilebilsin diye dar. */
type BekciSoketi = Pick<WebSocket, 'readyState' | 'terminate'>;

/**
 * Bekçinin bir turu (1 sn'de bir). Sessiz soketi atar; yazar hükmü `stale`e
 * GEÇTİĞİ turda tek alarm satırı, `ok`a döndüğü turda tek dönüş satırı yazar.
 */
export function bekciTuru(simdi: number = Date.now(), soket: BekciSoketi | null = ws) {
  if (soket && soket.readyState === WebSocket.OPEN && wsSessizMi(simdi, sonMesajMs)) {
    logger.error(
      `🚨 Binance WebSocket SILENT for ${simdi - sonMesajMs}ms (> ${TAZE_MS}ms OFFLINE threshold) — terminating to reconnect`,
    );
    soketiBirak(soket, 'silent');
  } else if (
    soket &&
    soket.readyState !== WebSocket.OPEN &&
    wsSessizMi(simdi, sonMesajMs, ASKIDA_SOKET_MS)
  ) {
    // X418: CONNECTING'de, CLOSING'de ya da CLOSED'da takılı soket (`close`
    // gelmedi) — beklemeden bırak, yeniden bağlan.
    const hal = ['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED'][soket.readyState];
    logger.error(`🚨 Binance WebSocket stuck in ${hal} for ${simdi - sonMesajMs}ms — dropping to reconnect`);
    soketiBirak(soket, `stuck in ${hal}`);
  }
  const h = fiyatYazariDurumu(simdi);
  if (h.status === 'stale' && !sessizAlarmda) {
    sessizAlarmda = true;
    logger.error(
      `🚨🚨 PRICE WRITER SILENT: last tick written ${h.lastWriteAt ?? 'never'} ` +
        `(${h.ageMs === null ? 'no write since stream start' : `${h.ageMs}ms ago`}) > ${TAZE_MS}ms OFFLINE threshold · ` +
        `ws=${soket ? ['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED'][soket.readyState] : 'none'} · ` +
        `redisReady=${redisClient.isReady} — clients see OFFLINE`,
    );
  } else if (h.status === 'ok' && sessizAlarmda) {
    sessizAlarmda = false;
    logger.warn(`✅ PRICE WRITER recovered: ticks flowing again (last write ${h.lastWriteAt}).`);
  }
}

/** Yalnız test: yazar saatlerini kurar (gerçek akış açılmadan bekçi sınansın). */
export function __fiyatYazariSaatleriniKurTest(d: {
  basladi: number | null;
  sonYazim: number | null;
  sonMesaj: number;
}) {
  akisBaslangicMs = d.basladi;
  sonYazimMs = d.sonYazim;
  sonMesajMs = d.sonMesaj;
  sessizAlarmda = false;
}

/** Yalnız test (X418): akışı sıfırdan kurar — yerel sahte sunucu URL'si, sayaçlar, bayrak. */
export function __binanceAkisiniKurTest(url: string = BINANCE_WS_URL) {
  akisUrl = url;
  durduruldu = false;
  yenidenDeneme = 0;
}

/** Yalnız test (X418): o anki soket ve planlı yeniden bağlanma var mı. */
export function __binanceAkisDurumuTest(): { soket: WebSocket | null; planli: boolean; deneme: number } {
  return { soket: ws, planli: yenidenZamanlayici !== null, deneme: yenidenDeneme };
}

/**
 * Binance trade mesajını tampona işler. Soket dinleyicisi ve testler aynı
 * yolu kullanır (testte gerçek bir Binance çerçevesi beslenir).
 */
export function tradeMesajiIsle(data: WebSocket.RawData | string) {
  try {
    const parsed = JSON.parse(data.toString());
    if (parsed.e === 'trade' && parsed.s && parsed.p) {
      const symbol = parsed.s.toUpperCase(); // e.g. BTCUSDT
      const price = parseFloat(parsed.p);
      priceBuffer.set(symbol, price);
    }
  } catch (err) {
    logger.error('Error parsing Binance message', { error: String(err) });
  }
}

export function startBinancePriceStream() {
  if (ws || durduruldu) return;

  if (akisBaslangicMs === null) akisBaslangicMs = Date.now();
  if (!bekci) {
    bekci = setInterval(() => bekciTuru(), BEKCI_TUR_MS);
    bekci.unref();
  }

  logger.info('Starting Binance WebSocket stream for real-time prices...');
  // `handshakeTimeout`: uykudan dönüşte TCP el sıkışması da askıda kalabilir;
  // süre dolunca `error` → `soketiBirak` → yeniden bağlanma. El sıkışma da
  // askıda kalırsa bekçi `ASKIDA_SOKET_MS`te bırakır (sayaç bağlantı anından).
  const soket = new WebSocket(akisUrl, { handshakeTimeout: EL_SIKISMA_MS });
  ws = soket;
  sonMesajMs = Date.now();

  // Her dinleyici KENDİ soketine bağlıdır; bırakılmış soketin geç olayı yeni
  // bağlantıya dokunmaz (`soketiBirak` dinleyicileri söker, ayrıca `ws !== soket`).
  soket.on('open', () => {
    if (ws !== soket) return;
    logger.info('✅ Binance WebSocket connected.');
    sonMesajMs = Date.now();
    yenidenDeneme = 0;
    // Flush buffer to Redis every 500ms for high-frequency updates without overloading Redis
    if (flushInterval) clearInterval(flushInterval);
    flushInterval = setInterval(() => void flushPricesToRedis(), 500);
  });

  soket.on('message', (data: WebSocket.RawData) => {
    if (ws !== soket) return;
    sonMesajMs = Date.now();
    tradeMesajiIsle(data);
  });

  soket.on('close', () => soketiBirak(soket, 'closed'));

  // #182: el sıkışmada HTTP hata yanıtı (418/429 …) — ws bu dinleyici varken `error`
  // yaymaz; durum + `Retry-After` kaydedilir, soket tek yoldan bırakılır.
  soket.on('unexpected-response', (_req, res) => {
    if (ws !== soket) return;
    const status = res.statusCode ?? 0;
    sonHata = { status, retryAfterMs: retryAfterMs(res.headers['retry-after']) };
    logger.error('Binance WebSocket handshake rejected', { status, retryAfterMs: sonHata.retryAfterMs });
    res.resume();
    soketiBirak(soket, `HTTP ${status}`);
  });

  soket.on('error', (err) => {
    logger.error('Binance WebSocket error', { error: String(err) });
    soketiBirak(soket, 'error');
  });
}

/**
 * X418 · soketi bırakmanın TEK yolu. Canlı soketse: dinleyicileri söker (yerine
 * yutucu `error` — `terminate` el sıkışmada `error` yayar), atar, `ws`i boşaltır
 * ve yeniden bağlanmayı planlar — `close` olayını BEKLEMEZ. Bırakılmış/yabancı
 * soket (testte sahte soket) yalnız atılır.
 */
function soketiBirak(soket: BekciSoketi, sebep: string) {
  const canli = ws !== null && soket === ws;
  if (canli) {
    ws!.removeAllListeners();
    ws!.on('error', () => undefined);
  }
  try {
    soket.terminate();
  } catch (err) {
    logger.error('Binance WebSocket terminate failed', { error: String(err) });
  }
  if (!canli) return;
  cleanup();
  yenidenBaglanmayiPlanla(sebep);
}

/** Tek zamanlayıcı: planlıyken ya da akış durdurulmuşken yeni plan yok. */
function yenidenBaglanmayiPlanla(sebep: string) {
  if (durduruldu || yenidenZamanlayici) return;
  const gecikme = yenidenBaglanmaGecikmesi(yenidenDeneme, sonHata, Math.random());
  sonHata = null;
  yenidenDeneme++;
  logger.warn(`Binance WebSocket ${sebep}. Reconnecting in ${gecikme / 1000}s...`);
  yenidenZamanlayici = setTimeout(() => {
    yenidenZamanlayici = null;
    startBinancePriceStream();
  }, gecikme);
}

/** X219 · API ortak kapanışı: akış kapanır, yeniden bağlanmaz; bekçi ve flush durur (son flush koşar). */
export async function stopBinancePriceStream(): Promise<void> {
  durduruldu = true;
  if (bekci) clearInterval(bekci);
  bekci = null;
  if (yenidenZamanlayici) clearTimeout(yenidenZamanlayici);
  yenidenZamanlayici = null;
  const acik = ws;
  if (flushInterval) clearInterval(flushInterval);
  flushInterval = null;
  if (acik) {
    acik.removeAllListeners('close');
    acik.close();
    ws = null;
  }
  await flushPricesToRedis();
}

function cleanup() {
  if (flushInterval) clearInterval(flushInterval);
  flushInterval = null;
  ws = null;
}

/**
 * Redis Pub/Sub channel — `market:price_update`. Her flush'ta o ankı taze
 * fiyatları yayınlar; `wssOnline.ts` subscriber'ı dinler ve tüm bağlı
 * client'lara fanout eder. iOS RealTimeService.swift line 755-760 zaten
 * `market:price_update` topic'i parse etmek üzere abone.
 *
 * Eski `startMarketPricePush()` 5sn snapshot broadcast yerine, her flush'ta
 * (500ms cadence + sadece yeni trade geldiyse) saliesine push.
 */
const MARKET_PRICE_UPDATE_CHANNEL = 'market:price_update';

/**
 * Yazımın hedef anahtarları. Canlıda sabit; testler KENDİ önek ve kanalını
 * verir — canlı `market:ticks:*`/`proxy:price:*` anahtarlarına ve
 * `market:price_update` kanalına (pub/sub db'den bağımsızdır, yerel sunucunun
 * WS istemcilerine düşerdi) ASLA yazmaz.
 */
export type FiyatHedefi = { tikOnek: string; proxyOnek: string; kanal: string };
export const CANLI_FIYAT_HEDEFI: FiyatHedefi = {
  tikOnek: 'market:ticks',
  proxyOnek: 'proxy:price',
  kanal: MARKET_PRICE_UPDATE_CHANNEL,
};

/** Tamponu Redis'e yazar; yazdıysa `true` (tampon boşsa ya da yazım düştüyse `false`). */
export async function flushPricesToRedis(hedef: FiyatHedefi = CANLI_FIYAT_HEDEFI): Promise<boolean> {
  if (priceBuffer.size === 0) return false;
  const { tikOnek, proxyOnek, kanal } = hedef;

  // Capture flush snapshot — buffer.clear() öncesinde fanout için saklanır.
  const snapshot: Record<string, number> = {};

  try {
    const now = Date.now();
    const currentMinuteSlot = Math.floor(now / 60_000);
    const currentHourSlot = Math.floor(now / 3_600_000);

    // 2026-05-03 — Live last-point update (canlı son nokta + boundary'de yeni).
    // 500ms flush cadence ile her cycle'da 1m & 1h key'lerinin son tick
    // slot'una bakılır:
    //   • Aynı dakika/saat slot ise → son tick'i zRem + zAdd (replace, fiyat
    //     değişimi son nokta'da görünür → chart canlı hareket eder)
    //   • Yeni dakika/saat slot ise → yeni tick append (yeni nokta açılır)
    // Pre-pipeline read: aktif buffer'daki coin'lerin son 1m/1h tick'leri.
    const lastTicksBySymbol: Record<string, { last1m?: string; last1h?: string }> = {};
    for (const [binanceSymbol] of priceBuffer.entries()) {
      const mapping = SYMBOL_MAP[binanceSymbol];
      if (!mapping) continue;
      const { symbol } = mapping;
      const [last1m] = await redisClient.zRange(`${tikOnek}:${symbol}:1m`, -1, -1);
      const [last1h] = await redisClient.zRange(`${tikOnek}:${symbol}:1h`, -1, -1);
      lastTicksBySymbol[symbol] = { last1m, last1h };
    }

    const pipeline = redisClient.multi();

    for (const [binanceSymbol, price] of priceBuffer.entries()) {
      const mapping = SYMBOL_MAP[binanceSymbol];
      if (!mapping) continue;

      const { coin, symbol } = mapping;
      const tickValue = `${now}:${price}`;

      // Snapshot: iOS payload format (`{ BTC: 78500.5, ETH: 3200.1, SOL: 190.2 }`).
      snapshot[symbol] = price;

      // 1. Update proxy current price (Zero Latency Grid Feed will read this)
      pipeline.setEx(`${proxyOnek}:${coin}`, 60, price.toString());

      // 2. Tick history — sorted set (score = timestamp ms, value = "timestamp:price")
      // 1s: her flush (500ms) — son 10 dakika, raw stream
      pipeline.zAdd(`${tikOnek}:${symbol}:1s`, { score: now, value: tickValue });
      pipeline.zRemRangeByScore(`${tikOnek}:${symbol}:1s`, 0, now - TICK_RETENTION['1s'] * 1000);

      // 1m: aynı dakika ise son tick'i replace, yeni dakika ise append
      const last1m = lastTicksBySymbol[symbol]?.last1m;
      const last1mSlot = last1m ? Math.floor(parseInt(last1m.split(':')[0]) / 60_000) : -1;
      if (last1mSlot === currentMinuteSlot && last1m) {
        pipeline.zRem(`${tikOnek}:${symbol}:1m`, last1m);
      }
      pipeline.zAdd(`${tikOnek}:${symbol}:1m`, { score: now, value: tickValue });
      pipeline.zRemRangeByScore(`${tikOnek}:${symbol}:1m`, 0, now - TICK_RETENTION['1m'] * 1000);

      // 1h: aynı saat ise replace, yeni saat ise append
      const last1h = lastTicksBySymbol[symbol]?.last1h;
      const last1hSlot = last1h ? Math.floor(parseInt(last1h.split(':')[0]) / 3_600_000) : -1;
      if (last1hSlot === currentHourSlot && last1h) {
        pipeline.zRem(`${tikOnek}:${symbol}:1h`, last1h);
      }
      pipeline.zAdd(`${tikOnek}:${symbol}:1h`, { score: now, value: tickValue });
      pipeline.zRemRangeByScore(`${tikOnek}:${symbol}:1h`, 0, now - TICK_RETENTION['1h'] * 1000);
    }

    await pipeline.exec();
    // Clear buffer after successful flush
    priceBuffer.clear();
    if (Object.keys(snapshot).length > 0) sonYazimMs = now;

    // Saliesine fanout — Redis Pub/Sub kanalına publish et. wssOnline.ts
    // subscriber'ı dinler ve tüm client'lara WS frame olarak iletir.
    if (Object.keys(snapshot).length > 0) {
      const event = JSON.stringify({
        version: 'v1',
        type: 'MARKET_PRICE_UPDATE',
        payload: { prices: snapshot },
        meta: { ts: new Date(now).toISOString(), source: 'binance-stream' },
      });
      await redisClient.publish(kanal, event);
    }
    return true;
  } catch (err) {
    logger.error('Failed to flush Binance prices to Redis', { error: String(err) });
    return false;
  }
}
