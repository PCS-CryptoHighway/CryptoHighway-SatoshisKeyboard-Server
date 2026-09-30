/**
 * FİYAT PROXY CRON'U — TEK KÖR GÖZETİMSİZ İŞ (2026-09-07)
 *
 * ═══ NASIL BULUNDU ═══════════════════════════════════════════════════════
 * PK-guvenlik-03 *"8 gözetimsiz işten biri tamamen kör"* diyordu ve adres
 * olarak aylık grant cron'unu gösteriyordu. Ölçüm o adresi ÇÜRÜTTÜ (grant
 * işinin 3 test dosyası var, 4/4 yeşil) ama İDDİAYI DOĞRULADI: 11 zamanlı
 * işin tam 1'i test dosyasına hiç dokunulmamış — ve o iş **fiyat proxy'si**.
 *
 * ═══ KAPATILAN SESSİZ KAYIP ══════════════════════════════════════════════
 * `scheduler.olcumlu` yalnız SÜRE ve KOŞUM sayar:
 *     cron:coingecko.proxy.duration { durationMs: 12, kosum: 480 }
 * Bu satır ÜÇ ayrı olay için AYNIDIR:
 *     (1) üç coinin fiyatı da yazıldı        → sağlıklı
 *     (2) CoinGecko 200 + BOŞ gövde (`{}`)   → HİÇBİR fiyat yazılmadı
 *     (3) üç coinden yalnız biri geldi       → iki coin dondu
 * (2) ve (3)'ün bedeli, `catch` bloğunun kendi yazdığı bedelin AYNISIDIR:
 * `proxy:price:*` 60 sn TTL ile boşalır → MARKET emirleri 503, LIMIT
 * emirleri dolmaz. Yani ticaret durur ve operatör YEŞİL bir kalp atışı görür.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 Sıfır yazan koşu ALARM basar (`cron:coingecko.proxy.bos`).
 * 2. 🔴 Kısmi koşu ALARM basar ve EKSİK OLANI ADIYLA yazar.
 * 3. 🔴 Alarm `consequence` taşır — "hata var" değil "ticaret durdu" der.
 * 4. 🔴 Sağlıklı koşu SESSİZDİR (alarm gürültü yapmaz — yoksa susturulur).
 * 5. 🔴 Aynı dakika içindeki ikinci koşu 1m serisine YENİ NOKTA EKLEMEZ,
 *       son noktayı DEĞİŞTİRİR (canlı kapanış); dakika sınırında EKLER.
 *       §5 saati sabitler (jest fake timers, yalnız `Date`): duvar saatine
 *       bağlı hâli dakika sınırında kırmızı yanıyordu.
 * 6. 🔴 Ağ patlarsa iş FIRLATMAZ (cron ölmez) ama `failed` alarmı basar.
 *
 * ⚠ VAKUM KAPISI: §5 boş sette de "1 tick" görebilirdi. Bu yüzden her
 *   iddiadan önce zemin ölçülür (§0) ve sayılar FARK olarak okunur
 *   ([[feedback_vakum_basari]] — boş kümede her iddia doğrudur).
 * ⚠ Bu süit GERÇEK Redis kullanır (localhost:6379) ve yalnız kendi
 *   anahtarlarını siler; başka süitin verisine dokunmaz.
 */
import axios from 'axios';
import redisClient from '../../src/core/config/redis';
import logger from '../../src/core/config/logger';
import { processCoinGeckoProxy } from '../../src/jobs/coingecko.proxy.job';

jest.mock('axios');
const axiosGet = axios.get as jest.Mock;

const SEMBOLLER = ['BTC', 'ETH', 'SOL'];
const ANAHTARLAR = SEMBOLLER.flatMap(s => [
  `market:ticks:${s}:1s`,
  `market:ticks:${s}:1m`,
  `market:ticks:${s}:1h`,
]).concat(['proxy:price:bitcoin', 'proxy:price:ethereum', 'proxy:price:solana']);

const TAM_CEVAP = {
  bitcoin: { usd: 60000 },
  ethereum: { usd: 3000 },
  solana: { usd: 150 },
};

const temizle = async () => {
  for (const a of ANAHTARLAR) await redisClient.del(a).catch(() => undefined);
};

let hataCagrilari: Array<{ msg: string; meta: any }> = [];
let errorSpy: jest.SpyInstance;

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
});

beforeEach(async () => {
  await temizle();
  hataCagrilari = [];
  errorSpy = jest.spyOn(logger, 'error').mockImplementation(((msg: any, meta: any) => {
    hataCagrilari.push({ msg: String(msg), meta });
    return logger;
  }) as any);
});

/** Fake timers YALNIZ `Date`i sahteler; kalanı gerçek kalır (Redis soketi, pipeline). */
const saatiSabitle = (now: number) =>
  jest.useFakeTimers({
    now,
    doNotFake: [
      'hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame',
      'requestIdleCallback', 'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval',
      'clearInterval', 'setTimeout', 'clearTimeout',
    ],
  });

afterEach(async () => {
  jest.useRealTimers();
  errorSpy.mockRestore();
  axiosGet.mockReset();
  await temizle();
});

afterAll(async () => {
  await temizle();
  if (redisClient.isOpen) await redisClient.quit().catch(() => undefined);
});

describe('fiyat proxy cron — sessiz koşu yok', () => {
  it('§0 · ZEMİN: sağlıklı koşu ÜÇ coini de yazar ve SESSİZDİR', async () => {
    axiosGet.mockResolvedValue({ data: TAM_CEVAP });
    await processCoinGeckoProxy();

    for (const s of SEMBOLLER) {
      // vakum: seri gerçekten yazıldı mı — bu olmadan §5 boş sette "doğru" olurdu
      expect(await redisClient.zCard(`market:ticks:${s}:1s`)).toBe(1);
      expect(await redisClient.zCard(`market:ticks:${s}:1m`)).toBe(1);
      expect(await redisClient.zCard(`market:ticks:${s}:1h`)).toBe(1);
    }
    expect(await redisClient.get('proxy:price:bitcoin')).toBe('60000');
    // §4 · sağlıklı koşu alarm basmaz
    expect(hataCagrilari).toEqual([]);
  });

  it('§1 · 200 + BOŞ gövde: HİÇBİR fiyat yazılmaz ve ALARM basar', async () => {
    axiosGet.mockResolvedValue({ data: {} });
    await processCoinGeckoProxy();

    for (const s of SEMBOLLER) {
      expect(await redisClient.zCard(`market:ticks:${s}:1s`)).toBe(0);
    }
    const bos = hataCagrilari.filter(h => h.msg.includes('coingecko.proxy.bos'));
    expect(bos).toHaveLength(1);
    // §3 · alarm SEBEBİ değil BEDELİ söyler
    expect(String(bos[0].meta.consequence)).toContain('MARKET orders rejected');
    expect(bos[0].meta.yazilan).toBe(0);
  });

  it('§1b · gövde HİÇ yoksa (data undefined) da aynı alarm basar', async () => {
    axiosGet.mockResolvedValue({ data: undefined });
    await processCoinGeckoProxy();
    expect(hataCagrilari.filter(h => h.msg.includes('coingecko.proxy.bos'))).toHaveLength(1);
  });

  it('§2 · KISMİ cevap: gelen yazılır, EKSİK OLAN ADIYLA alarma girer', async () => {
    axiosGet.mockResolvedValue({ data: { bitcoin: { usd: 60000 } } });
    await processCoinGeckoProxy();

    expect(await redisClient.zCard('market:ticks:BTC:1s')).toBe(1);
    expect(await redisClient.zCard('market:ticks:ETH:1s')).toBe(0);
    expect(await redisClient.zCard('market:ticks:SOL:1s')).toBe(0);

    const eksik = hataCagrilari.filter(h => h.msg.includes('coingecko.proxy.eksik'));
    expect(eksik).toHaveLength(1);
    expect(eksik[0].meta.eksik).toEqual(['ETH', 'SOL']); // adıyla, sayıyla değil
    expect(eksik[0].meta.yazilan).toEqual(['BTC']);
    expect(String(eksik[0].meta.consequence)).toContain('LIMIT fills paused');
  });

  it('§2b · `usd` alanı olmayan coin GELMİŞ SAYILMAZ (dolu alan ≠ doğru değer)', async () => {
    axiosGet.mockResolvedValue({
      data: { bitcoin: { usd: 60000 }, ethereum: {}, solana: { usd: null } },
    });
    await processCoinGeckoProxy();

    expect(await redisClient.zCard('market:ticks:ETH:1s')).toBe(0);
    expect(await redisClient.zCard('market:ticks:SOL:1s')).toBe(0);
    const eksik = hataCagrilari.filter(h => h.msg.includes('coingecko.proxy.eksik'));
    expect(eksik).toHaveLength(1);
    expect(eksik[0].meta.eksik).toEqual(['ETH', 'SOL']);
  });

  it('§5 · aynı dakika içinde ikinci koşu 1m serisine NOKTA EKLEMEZ', async () => {
    // Saat SABİT (2026-09-30 onarımı): iki koşu duvar saatiyle koşunca, ilk
    // koşu dakikanın son anına düştüğünde ikincisi yeni dakikaya geçiyor ve
    // §5 kırmızı yanıyordu (davranış doğru, varsayım yanlış). Yalnız `Date`
    // sahtelenir — Redis istemcisinin zamanlayıcıları gerçek kalır. İki koşu
    // bu dakikanın 15. ve 45. saniyesinde (cron aralığı 30 sn).
    const dakika = Math.floor(Date.now() / 60_000) * 60_000;
    saatiSabitle(dakika + 15_000);
    axiosGet.mockResolvedValue({ data: TAM_CEVAP });
    await processCoinGeckoProxy();
    const ilk1s = await redisClient.zCard('market:ticks:BTC:1s');
    const ilk1m = await redisClient.zCard('market:ticks:BTC:1m');
    expect(ilk1s).toBe(1);
    expect(ilk1m).toBe(1);

    jest.setSystemTime(dakika + 45_000);
    axiosGet.mockResolvedValue({ data: { ...TAM_CEVAP, bitcoin: { usd: 61000 } } });
    await processCoinGeckoProxy();

    // 1s HAM akış: her koşu yeni nokta
    expect(await redisClient.zCard('market:ticks:BTC:1s')).toBe(2);
    // 1m CANLI KAPANIŞ: nokta sayısı AYNI, değer TAZE
    expect(await redisClient.zCard('market:ticks:BTC:1m')).toBe(1);
    const [son1m] = await redisClient.zRange('market:ticks:BTC:1m', -1, -1);
    expect(son1m.split(':')[1]).toBe('61000');
  });

  it('§5b · dakika SINIRI aşılmışsa 1m serisine YENİ NOKTA eklenir', async () => {
    // Zemine, GEÇEN dakikaya ait bir tick koy — sınır aşımını Date.now()'a
    // dokunmadan kurar (donmuş saat kurmak testi kırılgan yapardı).
    const geceDakika = Date.now() - 90_000;
    await redisClient.zAdd('market:ticks:BTC:1m', {
      score: geceDakika,
      value: `${geceDakika}:59000`,
    });
    expect(await redisClient.zCard('market:ticks:BTC:1m')).toBe(1); // vakum

    axiosGet.mockResolvedValue({ data: TAM_CEVAP });
    await processCoinGeckoProxy();

    expect(await redisClient.zCard('market:ticks:BTC:1m')).toBe(2);
    const hepsi = await redisClient.zRange('market:ticks:BTC:1m', 0, -1);
    expect(hepsi[0]).toContain('59000'); // eski nokta DURUYOR
    expect(hepsi[1]).toContain('60000'); // yeni nokta EKLENDİ
  });

  it('§6 · ağ patlarsa iş FIRLATMAZ ama `failed` alarmı basar', async () => {
    axiosGet.mockRejectedValue(new Error('ECONNRESET'));
    await expect(processCoinGeckoProxy()).resolves.toBeUndefined();

    const dusen = hataCagrilari.filter(h => h.msg.includes('coingecko.proxy.failed'));
    expect(dusen).toHaveLength(1);
    expect(String(dusen[0].meta.consequence)).toContain('MARKET orders rejected');
    // Ve düşen koşu SIFIR alarmıyla ÇİFTLENMEZ — tek olay, tek satır.
    expect(hataCagrilari.filter(h => h.msg.includes('coingecko.proxy.bos'))).toHaveLength(0);
  });
});
