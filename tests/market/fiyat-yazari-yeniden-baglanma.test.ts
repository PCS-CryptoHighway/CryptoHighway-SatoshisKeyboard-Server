/**
 * FİYAT YAZARI · REDIS KOPMASI VE SESSİZLİK (2026-09-28 olayı)
 *
 * ═══ OLAY ═════════════════════════════════════════════════════════════════
 * Ana yerel sunucuda `market:ticks:BTC:1s` 16:14'te durdu; süreç ayakta,
 * `/sk/time` 200, log "Binance WebSocket connected". Akış 18:06'da elle
 * yeniden başlatmayla döndü. İki kusur ölçüldü:
 *   1. `core/config/redis.ts` dev/test'te `reconnectStrategy: false` taşıyordu:
 *      bağlantı bir kez koptu mu istemci KAPANIR, her komut `The client is
 *      closed` ile düşer, süreç Redis'e bir daha yazamaz. `duplicate()` ile
 *      türeyen her istemci (subscriber, LFA havuzu, LFA kirası) aynı kaderi
 *      paylaşır.
 *   2. Binance soketi yarı açık kalınca `close` olayı hiç gelmiyor, yazar
 *      hiçbir satır yazmadan susuyordu.
 *
 * ═══ BU SÜİT NEYİ ÇİVİLİYOR ═══════════════════════════════════════════════
 *  R1 GERÇEK Redis'te: bağlantı sunucu tarafında öldürülür (`CLIENT KILL`) →
 *     istemci kendiliğinden yeniden bağlanır → yazar tik yazmaya devam eder.
 *     Mutasyon: strateji `false`a dönerse `ready` hiç gelmez, test KIRMIZI.
 *  R2 Geri çekilme sınırlı: 100 ms'den başlar, 5 sn'de durur, hep sayıdır
 *     (`false`/Error dönmez → deneme hiç bitmez).
 *  R3 Üretim satırı değişmedi: `isDev ? devYenidenBaglanmaMs : 1000`.
 *  S1–S3 Sessizlik hükmü ve bekçi eşiği okuyucuların OFFLINE eşiğine
 *     (`TAZE_MS`) bağlı; dört hâl (off · unknown · ok · stale) ayrık.
 *  B1–B2 Bekçi: sessiz açık soketi ATAR (yarı açık soket kendiliğinden
 *     kapanmaz), yazar susunca TEK alarm satırı, dönünce TEK dönüş satırı;
 *     eşik içinde hiçbir şey yapmaz.
 *
 * Canlı anahtarlara/kanala ASLA yazılmaz: yazar KENDİ önek ve kanalıyla
 * çağrılır (pub/sub db'den bağımsızdır — canlı kanal yerel sunucunun WS
 * istemcilerine düşerdi). Anahtarlar 120 sn TTL'lidir ve silinir.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import logger from '../../src/core/config/logger';
import redisClient, { devYenidenBaglanmaMs } from '../../src/core/config/redis';
import {
  __fiyatYazariSaatleriniKurTest,
  bekciTuru,
  fiyatYazariHukmu,
  flushPricesToRedis,
  tradeMesajiIsle,
  wsSessizMi,
  type FiyatHedefi,
} from '../../src/features/market/binance.service';
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat';

const EK = `test:fiyat-yazari:${process.pid}:${Date.now()}`;
const HEDEF: FiyatHedefi = { tikOnek: `${EK}:ticks`, proxyOnek: `${EK}:proxy`, kanal: `${EK}:kanal` };
const ANAHTARLAR = [
  `${HEDEF.tikOnek}:BTC:1s`,
  `${HEDEF.tikOnek}:BTC:1m`,
  `${HEDEF.tikOnek}:BTC:1h`,
  `${HEDEF.proxyOnek}:bitcoin`,
];
const TIK_1S = ANAHTARLAR[0];

/** Gerçek bir Binance `@trade` çerçevesinin yazarın okuduğu alanları. */
const btcTrade = (p: number) => JSON.stringify({ e: 'trade', s: 'BTCUSDT', p: p.toFixed(2) });

async function yazVeTemizlikKur(fiyat: number): Promise<boolean> {
  tradeMesajiIsle(btcTrade(fiyat));
  const yazdi = await flushPricesToRedis(HEDEF);
  for (const a of ANAHTARLAR) await redisClient.pExpire(a, 120_000).catch(() => undefined);
  return yazdi;
}

/** `ready` gelene dek bekler; `ms` içinde gelmezse (ya da istemci kapanırsa) reddeder. */
function hazirOlmasiniBekle(ms: number): Promise<void> {
  return new Promise((coz, red) => {
    const zamanlayici = setTimeout(() => {
      temizle();
      red(new Error(`Redis istemcisi ${ms} ms içinde yeniden bağlanmadı (isOpen=${redisClient.isOpen})`));
    }, ms);
    const hazir = () => {
      temizle();
      coz();
    };
    const bitti = () => {
      temizle();
      red(new Error('Redis istemcisi KAPANDI (end) — yeniden bağlanma yok'));
    };
    function temizle() {
      clearTimeout(zamanlayici);
      redisClient.off('ready', hazir);
      redisClient.off('end', bitti);
    }
    redisClient.on('ready', hazir);
    redisClient.on('end', bitti);
  });
}

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del(ANAHTARLAR);
});

afterAll(async () => {
  if (redisClient.isReady) await redisClient.del(ANAHTARLAR);
});

describe('R · Redis kopması → yeniden bağlanma → tik yazımı sürer', () => {
  it('R1 sunucu bağlantıyı öldürür; istemci döner ve yazar yazmaya devam eder', async () => {
    // Önce: yazar gerçekten yazıyor (vakum koruması — hiç yazmayan yazar
    // "kopmadan sonra da yazdı" diyemez).
    expect(await yazVeTemizlikKur(64_000.5)).toBe(true);
    expect(await redisClient.zCard(TIK_1S)).toBe(1);

    const kimlik = String(await redisClient.sendCommand(['CLIENT', 'ID']));
    let kopusGoruldu = 0;
    const kopus = () => {
      kopusGoruldu++;
    };
    redisClient.on('error', kopus);

    const yenidenHazir = hazirOlmasiniBekle(8_000);
    // Sahip şimdiden bağlanır: arada bir `expect` düşerse bekleyen ret
    // sahipsiz kalıp jest sürecini çökertmesin (hata aşağıdaki `await`te okunur).
    yenidenHazir.catch(() => undefined);
    const katil = redisClient.duplicate();
    katil.on('error', () => undefined);
    await katil.connect();
    const oldurulen = await katil.sendCommand(['CLIENT', 'KILL', 'ID', kimlik]);
    await katil.close();
    // KANIT: gerçekten TEK bağlantı öldürüldü (0 dönseydi test hiçbir şey ölçmezdi).
    expect(Number(oldurulen)).toBe(1);

    await yenidenHazir;
    redisClient.off('error', kopus);
    expect(kopusGoruldu).toBeGreaterThanOrEqual(1);
    // Yeni soket, yeni bağlantı kimliği.
    expect(String(await redisClient.sendCommand(['CLIENT', 'ID']))).not.toBe(kimlik);

    // Sonra: aynı süreç, aynı istemci, yazım sürüyor.
    expect(await yazVeTemizlikKur(64_010.25)).toBe(true);
    const tikler = await redisClient.zRange(TIK_1S, 0, -1);
    expect(tikler).toHaveLength(2);
    expect(tikler[1].endsWith(':64010.25')).toBe(true);
  }, 15_000);

  it('R2 dev/test geri çekilmesi sınırlı ve SONSUZ: hep sayı, 100 ms → 5 sn tavan', () => {
    expect(devYenidenBaglanmaMs(0)).toBe(100);
    expect(devYenidenBaglanmaMs(1)).toBe(200);
    expect(devYenidenBaglanmaMs(5)).toBe(3_200);
    for (const n of [6, 10, 50, 1_000, 1e9]) {
      const ms = devYenidenBaglanmaMs(n);
      expect(typeof ms).toBe('number');
      expect(ms).toBe(5_000);
    }
  });

  it('R3 üretim satırı DEĞİŞMEDİ: sabit 1000 ms', () => {
    const kaynak = readFileSync(join(__dirname, '../../src/core/config/redis.ts'), 'utf8');
    expect(kaynak).toMatch(/reconnectStrategy:\s*isDev\s*\?\s*devYenidenBaglanmaMs\s*:\s*1000\s*,/);
    expect(kaynak).not.toMatch(/reconnectStrategy:\s*isDev\s*\?\s*false/);
  });
});

describe('S · Yazar sessizliği — eşik okuyucuların OFFLINE eşiği', () => {
  const T0 = Date.UTC(2026, 8, 28, 13, 14, 0);

  it('S1 dört hâl ayrık: off · unknown · ok · stale', () => {
    expect(fiyatYazariHukmu(T0, { basladi: null, sonYazim: null }).status).toBe('off');
    expect(fiyatYazariHukmu(T0 + TAZE_MS, { basladi: T0, sonYazim: null }).status).toBe('unknown');
    expect(fiyatYazariHukmu(T0 + TAZE_MS + 1, { basladi: T0, sonYazim: null })).toEqual({
      status: 'stale',
      lastWriteAt: null,
      ageMs: null,
      thresholdMs: TAZE_MS,
    });
    expect(fiyatYazariHukmu(T0 + TAZE_MS, { basladi: T0, sonYazim: T0 })).toMatchObject({
      status: 'ok',
      ageMs: TAZE_MS,
    });
    expect(fiyatYazariHukmu(T0 + TAZE_MS + 1, { basladi: T0, sonYazim: T0 })).toMatchObject({
      status: 'stale',
      lastWriteAt: new Date(T0).toISOString(),
      ageMs: TAZE_MS + 1,
    });
  });

  it('S2 olayın kendisi: 16:14 son yazım, 18:05 ölçüm → stale, yaş gerçek', () => {
    const son = T0;
    const olcum = Date.UTC(2026, 8, 28, 15, 5, 0);
    const h = fiyatYazariHukmu(olcum, { basladi: son - 60_000, sonYazim: son });
    expect(h.status).toBe('stale');
    expect(h.status === 'stale' && h.ageMs).toBe(olcum - son);
  });

  it('S3 bekçi eşiği = OFFLINE eşiği (tek sayı, 5 sn)', () => {
    expect(TAZE_MS).toBe(5_000);
    expect(wsSessizMi(T0 + TAZE_MS, T0)).toBe(false);
    expect(wsSessizMi(T0 + TAZE_MS + 1, T0)).toBe(true);
  });
});

describe('B · Bekçi — sessiz soketi atar, tek satır alarm', () => {
  const T0 = Date.UTC(2026, 8, 28, 13, 14, 0);
  const acikSoket = () => ({ readyState: 1 as const, terminate: jest.fn() });

  afterEach(() => {
    __fiyatYazariSaatleriniKurTest({ basladi: null, sonYazim: null, sonMesaj: 0 });
    jest.restoreAllMocks();
  });

  it('B1 eşik aşılınca: soket atılır, alarm BİR kez (sonraki turlar tekrarlamaz)', () => {
    const hata = jest.spyOn(logger, 'error').mockImplementation(() => logger);
    __fiyatYazariSaatleriniKurTest({ basladi: T0 - 60_000, sonYazim: T0, sonMesaj: T0 });
    const soket = acikSoket();

    bekciTuru(T0 + TAZE_MS + 1, soket);
    expect(soket.terminate).toHaveBeenCalledTimes(1);
    const alarmlar = () =>
      hata.mock.calls.filter(c => String(c[0]).includes('PRICE WRITER SILENT'));
    expect(alarmlar()).toHaveLength(1);
    expect(String(alarmlar()[0][0])).toContain(`${TAZE_MS + 1}ms ago`);

    // Sonraki turlar alarmı TEKRARLAMAZ (log 1 sn'de bir dolmaz).
    bekciTuru(T0 + TAZE_MS + 1_001, null);
    bekciTuru(T0 + TAZE_MS + 2_001, null);
    expect(alarmlar()).toHaveLength(1);
  });

  it('B1b stale → ok geçişi: gerçek yazımdan sonra TEK dönüş satırı', async () => {
    const hata = jest.spyOn(logger, 'error').mockImplementation(() => logger);
    const uyari = jest.spyOn(logger, 'warn').mockImplementation(() => logger);
    __fiyatYazariSaatleriniKurTest({ basladi: T0 - 60_000, sonYazim: T0, sonMesaj: T0 });
    bekciTuru(T0 + TAZE_MS + 1, null);
    expect(hata.mock.calls.filter(c => String(c[0]).includes('PRICE WRITER SILENT'))).toHaveLength(1);

    // Yazar yeniden yazar (flush `sonYazimMs`i kendi `Date.now()`uyla ilerletir).
    const simdi = T0 + 30_000;
    jest.spyOn(Date, 'now').mockReturnValue(simdi);
    expect(await yazVeTemizlikKur(64_100)).toBe(true);
    bekciTuru(simdi + 100, null);
    bekciTuru(simdi + 200, null);
    expect(uyari.mock.calls.filter(c => String(c[0]).includes('PRICE WRITER recovered'))).toHaveLength(1);
  });

  it('B2 eşik içinde: soket atılmaz, alarm yok', () => {
    const hata = jest.spyOn(logger, 'error').mockImplementation(() => logger);
    __fiyatYazariSaatleriniKurTest({ basladi: T0 - 60_000, sonYazim: T0, sonMesaj: T0 });
    const soket = acikSoket();
    bekciTuru(T0 + TAZE_MS, soket);
    expect(soket.terminate).not.toHaveBeenCalled();
    expect(hata).not.toHaveBeenCalled();
  });
});

// ═══ #182 · Binance yeniden bağlanma gecikmesi (saf; tavan 60 sn — alfa kararı 11-19) ═══
import http from 'http';
import { AddressInfo } from 'net';
import {
  RETRY_AFTER_TAVAN_MS,
  YENIDEN_JITTER,
  __binanceAkisDurumuTest,
  __binanceAkisiniKurTest,
  retryAfterMs,
  startBinancePriceStream,
  stopBinancePriceStream,
  yenidenBaglanmaGecikmesi,
} from '../../src/features/market/binance.service';

describe('#182 yenidenBaglanmaGecikmesi (saf)', () => {
  it('N1 · Retry-After 24 sa ile kıskaçlanır; Node zamanlayıcı sınırını (2^31−1 ms) asla aşmaz', () => {
    expect(RETRY_AFTER_TAVAN_MS).toBe(86_400_000);
    expect(yenidenBaglanmaGecikmesi(0, { status: 429, retryAfterMs: 2_147_484_000 }, 0.5)).toBe(86_400_000);
    expect(yenidenBaglanmaGecikmesi(0, { status: 418, retryAfterMs: 99_999_999_999_000 }, 0.5)).toBe(86_400_000);
    expect(yenidenBaglanmaGecikmesi(0, { status: 429, retryAfterMs: 259_200_000 }, 0.5)).toBe(86_400_000); // 3 gün → 24 sa
    expect(yenidenBaglanmaGecikmesi(0, { status: 429, retryAfterMs: 120_000 }, 0.5)).toBe(120_000); // sınır altı aynen
    expect(yenidenBaglanmaGecikmesi(0, { status: 429, retryAfterMs: null }, 0.5)).toBe(60_000);
    expect(RETRY_AFTER_TAVAN_MS).toBeLessThan(2 ** 31 - 1);
  });

  it('jitter yokken (rastgele 0.5) dizi 5 · 10 · 20 · 40 · 60 · 60 sn (X418 tabanı)', () => {
    expect([0, 1, 2, 3, 4, 5, 9].map((n) => yenidenBaglanmaGecikmesi(n, null, 0.5))).toEqual([5_000, 10_000, 20_000, 40_000, 60_000, 60_000, 60_000]);
  });

  it('±%30 jitter aralığı; sonuç asla 60 sn tavanını aşmaz', () => {
    expect(YENIDEN_JITTER).toBe(0.3);
    expect(yenidenBaglanmaGecikmesi(0, null, 0)).toBe(3_500);
    expect(yenidenBaglanmaGecikmesi(0, null, 0.999999)).toBe(6_500);
    expect(yenidenBaglanmaGecikmesi(2, null, 0)).toBe(14_000);
    expect(yenidenBaglanmaGecikmesi(2, null, 0.999999)).toBe(26_000);
    for (let n = 0; n < 12; n++) {
      for (const r of [0, 0.25, 0.5, 0.75, 0.999999]) {
        const g = yenidenBaglanmaGecikmesi(n, null, r);
        expect(g).toBeLessThanOrEqual(60_000);
        expect(g).toBeGreaterThanOrEqual(1_000);
      }
    }
    expect(yenidenBaglanmaGecikmesi(5, null, 0)).toBe(42_000); // tavanda aşağı jitter
  });

  it('418/429 → max(Retry-After, 60 sn); öteki HTTP durumu normal geri çekilme', () => {
    expect(yenidenBaglanmaGecikmesi(0, { status: 429, retryAfterMs: null }, 0.5)).toBe(60_000);
    expect(yenidenBaglanmaGecikmesi(0, { status: 418, retryAfterMs: 120_000 }, 0.5)).toBe(120_000);
    expect(yenidenBaglanmaGecikmesi(0, { status: 429, retryAfterMs: 5_000 }, 0.5)).toBe(60_000);
    expect(yenidenBaglanmaGecikmesi(0, { status: 503, retryAfterMs: 120_000 }, 0.5)).toBe(5_000);
  });

  it('Retry-After: saniye, HTTP tarihi, boş/bozuk', () => {
    expect(retryAfterMs('120')).toBe(120_000);
    expect(retryAfterMs(['30'])).toBe(30_000);
    const simdi = Date.parse('2026-11-19T12:00:00Z');
    expect(retryAfterMs('Thu, 19 Nov 2026 12:02:00 GMT', simdi)).toBe(120_000);
    expect(retryAfterMs(undefined)).toBeNull();
    expect(retryAfterMs('')).toBeNull();
    expect(retryAfterMs('yarin')).toBeNull();
  });
});

// ═══ #182 · 418/429 ÜRETİM BAĞLANTISI (denetçi-2 RET 11afe586 · B7 plan satırı · B8 sonHata · B9 durum kaydı) ═══
// Yerel HTTP sunucusu el sıkışmayı reddeder; gerçek `ws` + `startBinancePriceStream`. Redis/DB istemez
// (testi denetçinin ölçüm testinden aynen alındı).
describe('#182 418/429 üretim yolu (gerçek ws, yerel sunucu)', () => {
  let sunucu: http.Server;
  let istek = 0;
  let durum = 429;
  let basliklar: Record<string, string> = {};
  let warn: jest.SpyInstance;
  const bekle = (kosul: () => boolean, ms: number) =>
    new Promise<void>((coz, red) => {
      const bitis = Date.now() + ms;
      const tur = setInterval(() => {
        if (kosul()) { clearInterval(tur); coz(); } else if (Date.now() > bitis) { clearInterval(tur); red(new Error('plan yok')); }
      }, 20);
    });
  const planSatiri = () => warn.mock.calls.map((c) => String(c[0])).find((s) => s.includes('Reconnecting in')) ?? '';

  beforeEach(async () => {
    jest.spyOn(logger, 'info').mockImplementation(() => logger);
    warn = jest.spyOn(logger, 'warn').mockImplementation(() => logger);
    jest.spyOn(logger, 'error').mockImplementation(() => logger);
    istek = 0;
    sunucu = http.createServer((_q, res) => { istek++; res.writeHead(durum, basliklar); res.end('hayir'); });
    await new Promise<void>((coz) => sunucu.listen(0, '127.0.0.1', () => coz()));
    __binanceAkisiniKurTest(`ws://127.0.0.1:${(sunucu.address() as AddressInfo).port}`);
  });
  afterEach(async () => {
    await stopBinancePriceStream();
    await new Promise<void>((coz) => sunucu.close(() => coz()));
    __binanceAkisiniKurTest();
    jest.restoreAllMocks();
  });

  it('429 + Retry-After: 120 → tek plan, 120 sn; 2 sn içinde ikinci istek yok', async () => {
    durum = 429; basliklar = { 'Retry-After': '120' };
    startBinancePriceStream();
    await bekle(() => __binanceAkisDurumuTest().planli, 5_000);
    expect(__binanceAkisDurumuTest().soket).toBeNull();
    expect(planSatiri()).toContain('HTTP 429');
    expect(planSatiri()).toContain('Reconnecting in 120s');
    await new Promise((r) => setTimeout(r, 2_000));
    expect(istek).toBe(1);
  }, 15_000);

  it('418 başlıksız → 60 sn', async () => {
    durum = 418; basliklar = {};
    startBinancePriceStream();
    await bekle(() => __binanceAkisDurumuTest().planli, 5_000);
    expect(planSatiri()).toContain('Reconnecting in 60s');
  }, 15_000);
});
