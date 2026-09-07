import axios from 'axios';
import logger from '../core/config/logger';
import redisClient from '../core/config/redis';

// CoinGecko IDs to track
const AIMED_TECHNOLOGIES = ['bitcoin', 'ethereum', 'solana'];
const COINGECKO_TO_SYMBOL: Record<string, string> = {
  bitcoin: 'BTC',
  ethereum: 'ETH',
  solana: 'SOL',
};
const API_URL = 'https://api.coingecko.com/api/v3/simple/price';

// Tick retention süreleri (saniye)
const TICK_RETENTION = {
  '1s': 10 * 60, // 10 dakika (30s aralık × 20 tick = 10 dk)
  '1m': 2 * 60 * 60, // 2 saat
  '1h': 7 * 24 * 3600, // 7 gün
};

export const processCoinGeckoProxy = async () => {
  try {
    const ids = AIMED_TECHNOLOGIES.join(',');
    const { data } = await axios.get(API_URL, {
      params: { ids, vs_currencies: 'usd' },
      headers: { 'User-Agent': 'CryptoHighway-Server/Proxy' },
      timeout: 5000,
    });

    const now = Date.now();
    const currentMinuteSlot = Math.floor(now / 60_000);
    const currentHourSlot = Math.floor(now / 3_600_000);

    // 2026-05-03 — Live OHLC behavior (canlı son nokta + boundary'de yeni).
    // 1m: dakika içinde son tick'i sürekli replace (canlı kapanış), dakika
    //     boundary'sinde yeni tick ekle (yeni nokta) → kullanıcı her cron
    //     run'da chart'ın son noktasının hareket ettiğini görür.
    // 1h: aynı pattern — saat içinde son tick replace, saat boundary'de ekle.
    // Pre-pipeline read: her coin için son 1m & 1h tick'i oku, slot'unu çıkar.
    const lastTicksByCoin: Record<string, { last1m?: string; last1h?: string }> = {};
    for (const coin of AIMED_TECHNOLOGIES) {
      const symbol = COINGECKO_TO_SYMBOL[coin];
      const [last1m] = await redisClient.zRange(`market:ticks:${symbol}:1m`, -1, -1);
      const [last1h] = await redisClient.zRange(`market:ticks:${symbol}:1h`, -1, -1);
      lastTicksByCoin[coin] = { last1m, last1h };
    }

    const pipeline = redisClient.multi();
    // 🔴 NE YAZDIĞIMIZI SAYIYORUZ — sebebi aşağıdaki alarm bloğunda.
    const yazilan: string[] = [];

    for (const coin of AIMED_TECHNOLOGIES) {
      if (!data?.[coin]?.usd) continue;
      yazilan.push(COINGECKO_TO_SYMBOL[coin]);
      const price = data[coin].usd;
      const symbol = COINGECKO_TO_SYMBOL[coin];
      const tickValue = `${now}:${price}`;

      // Anlık fiyat cache
      pipeline.setEx(`proxy:price:${coin}`, 60, price.toString());

      // 1s: her cron run (30s) — son 10 dakika, raw stream
      pipeline.zAdd(`market:ticks:${symbol}:1s`, { score: now, value: tickValue });
      pipeline.zRemRangeByScore(`market:ticks:${symbol}:1s`, 0, now - TICK_RETENTION['1s'] * 1000);

      // 1m: aynı dakika ise son tick'i replace, yeni dakika ise append
      const last1m = lastTicksByCoin[coin].last1m;
      const last1mSlot = last1m ? Math.floor(parseInt(last1m.split(':')[0]) / 60_000) : -1;
      if (last1mSlot === currentMinuteSlot && last1m) {
        pipeline.zRem(`market:ticks:${symbol}:1m`, last1m);
      }
      pipeline.zAdd(`market:ticks:${symbol}:1m`, { score: now, value: tickValue });
      pipeline.zRemRangeByScore(`market:ticks:${symbol}:1m`, 0, now - TICK_RETENTION['1m'] * 1000);

      // 1h: aynı saat ise replace, yeni saat ise append
      const last1h = lastTicksByCoin[coin].last1h;
      const last1hSlot = last1h ? Math.floor(parseInt(last1h.split(':')[0]) / 3_600_000) : -1;
      if (last1hSlot === currentHourSlot && last1h) {
        pipeline.zRem(`market:ticks:${symbol}:1h`, last1h);
      }
      pipeline.zAdd(`market:ticks:${symbol}:1h`, { score: now, value: tickValue });
      pipeline.zRemRangeByScore(`market:ticks:${symbol}:1h`, 0, now - TICK_RETENTION['1h'] * 1000);
    }

    await pipeline.exec();

    // 🔴 SESSİZ KAYIP KAPANDI (2026-09-07) — "sıfır yazan koşu" ile "sağlıklı
    // koşu" LOGDA AYNI GÖRÜNÜYORDU. Sarmalayıcı (`scheduler.olcumlu`) yalnız
    // SÜRE ve KOŞUM sayar: `cron:coingecko.proxy.duration {durationMs, kosum}`.
    // Yani CoinGecko 200 döndürüp BOŞ gövde verse (`{}`), ya da üç coinden
    // ikisini atlasa, iş "başarıyla" biter, hiçbir satır düşmez ve operatör
    // yeşil bir kalp atışı görür. Oysa bedel `catch` bloğunun kendi yazdığı
    // bedelin AYNISIDIR: `proxy:price:*` 60 sn TTL ile boşalır, fiyat künyesi
    // FALLBACK'e düşer, MARKET emirleri 503 alır ve LIMIT emirleri dolmaz.
    //
    // ⚠ SEVİYE: kısmi düşüş de `error`. Bir coinin künyesi donduğunda O COİNİN
    //   ticareti durur; dosyanın kendi geçmişinde warn→error yükseltmesi
    //   ("ticaretin durduğu bir olay warn seviyesinde saklanamaz") aynı
    //   gerekçeyle alınmıştı. Kısmi düşüş sessiz bir tam düşüştür.
    if (yazilan.length === 0) {
      logger.error('cron:coingecko.proxy.bos — 200 alındı ama HİÇBİR fiyat yazılmadı', {
        beklenen: AIMED_TECHNOLOGIES.length,
        yazilan: 0,
        consequence: 'MARKET orders rejected (503), LIMIT fills paused while cache is empty',
      });
    } else if (yazilan.length < AIMED_TECHNOLOGIES.length) {
      logger.error('cron:coingecko.proxy.eksik — bazı coinlerin fiyatı GELMEDİ', {
        beklenen: AIMED_TECHNOLOGIES.length,
        yazilan,
        eksik: AIMED_TECHNOLOGIES.map(c => COINGECKO_TO_SYMBOL[c]).filter(
          sym => !yazilan.includes(sym),
        ),
        consequence: 'MARKET orders rejected (503), LIMIT fills paused while cache is empty',
      });
    }
  } catch (error: any) {
    // SEVİYE YÜKSELTİLDİ: warn → error (2026-08-12).
    //
    // Bu tur düşünce `proxy:price:*` 60 sn TTL'iyle boşalır ve fiyat künyesi
    // FALLBACK'e döner. ARTIK bunun görünür bir bedeli var: para hareketi
    // yapan yollar FALLBACK'te İŞLEM YAPMIYOR (54c7e7e) — yani oyuncular
    // MARKET emirlerinde 503 alıyor ve LIMIT emirleri dolmuyor.
    //
    // Ticaretin durduğu bir olay `warn` seviyesinde saklanamaz; ERROR tabanlı
    // takip bunu GÖRMELİ. Hangi kaynağın düştüğü de yazılır.
    logger.error("cron:coingecko.proxy.failed — fiyat künyesi FALLBACK'e düşecek", {
      message: error.message,
      consequence: 'MARKET orders rejected (503), LIMIT fills paused while cache is empty',
    });
  }
};
