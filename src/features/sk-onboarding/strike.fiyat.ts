/**
 * Strike'ın canlı BTC fiyatı — "bu sayı ne zaman, nereden ölçüldü?"
 *
 * Kaynak: `binance.service` Binance trade akışını 500 ms'de bir
 * `market:ticks:BTC:1s` sıralı kümesine yazar (skor = flush anı ms, değer
 * `"<ms>:<fiyat>"`, 10 dk saklanır). Strike YALNIZ bunu okur:
 *   · `proxy:price:*` DEĞİL — o anahtar 60 sn TTL'le bayat değer taşır ve
 *     akış kapalıyken CoinGecko cron'u da yazar (`liquidation-price-source.ts`).
 *   · `grid-feed.getMidPrice` HİÇ — Redis boşken BTC = 50.000 uydurur
 *     (`FK6JTC1W`). Uydurma fiyatla strike açılmaz: fiyat yoksa `null`,
 *     uç 409 `PRICE_OFFLINE` döner (plan §0.3 "Her şey gerçek").
 *
 * TAZELİK: en son tik `TAZE_MS`ten eskiyse fiyat YOK sayılır. BTC'de işlem
 * saniyede defalarca akar; 500 ms'lik flush'ın 10 katı sessizlik akışın
 * durduğu demektir.
 *
 * Okuyucu Redis istemcisini ve anahtarı PARAMETRE alır: testler canlı
 * `market:ticks:*` anahtarına ASLA yazmaz (yerel sunucu aynı Redis'i okur),
 * kendi anahtarlarını kullanır.
 */
import redisClient from '../../core/config/redis';

export const BTC_TIK_ANAHTARI = 'market:ticks:BTC:1s';
export const TAZE_MS = 5_000;

export type OlculmusFiyat = { price: number; at: number };

/**
 * `t` anındaki fiyat = `[t - TAZE_MS, t]` aralığındaki SON tik. Açılış ve
 * manuel kapanış `t = şimdi` sorar; süre dolumu `t = endsAt` sorar — geç
 * işlense bile kapanış fiyatı süre dolduğu anın fiyatıdır.
 */
export interface StrikeFiyatKaynagi {
  olc(t: number): Promise<OlculmusFiyat | null>;
}

type ZRangeIstemcisi = Pick<typeof redisClient, 'zRange'>;

export function tikCoz(deger: string): OlculmusFiyat | null {
  const [ms, p] = deger.split(':');
  const at = Number(ms);
  const price = Number(p);
  if (!Number.isFinite(at) || !Number.isFinite(price) || price <= 0) return null;
  return { price, at };
}

/** `[t - TAZE_MS, t]` aralığındaki SON tik; yoksa null. */
async function sonTik(r: ZRangeIstemcisi, anahtar: string, t: number): Promise<OlculmusFiyat | null> {
  const [son] = await r.zRange(anahtar, t, t - TAZE_MS, { BY: 'SCORE', REV: true, LIMIT: { offset: 0, count: 1 } });
  return son ? tikCoz(son) : null;
}

export function redisFiyatKaynagi(r: ZRangeIstemcisi = redisClient, anahtar = BTC_TIK_ANAHTARI): StrikeFiyatKaynagi {
  return { olc: (t) => sonTik(r, anahtar, t) };
}

/**
 * "players live" — sıralama sahnesinin sayısı. Prototip sabit bir demo
 * değeri basıyordu (`DEMO.field.playersLive`); burada gerçek sayı:
 * WS sunucusunun kimliği doğrulanmış çevrimiçi oyuncu kümesi
 * (`wssOnline.ts` › `REDIS_ONLINE_SET`, açılışta sıfırlanır). Anahtar o
 * dosyadan İTHAL edilmez (soket modülünün bütün bağımlılık ağacı gelirdi);
 * eşitliği `tests/sk/sk-strike.test.ts` kaynak metinden ölçer.
 * Okunamazsa `null` — sayı uydurulmaz.
 */
export const CEVRIMICI_KUME = 'ws:online_users';

export async function canliOyuncuSayisi(
  r: Pick<typeof redisClient, 'sCard'> = redisClient,
  anahtar = CEVRIMICI_KUME,
): Promise<number | null> {
  try {
    return await r.sCard(anahtar);
  } catch {
    return null;
  }
}
