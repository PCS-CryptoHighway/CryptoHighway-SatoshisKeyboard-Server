/**
 * #400 · WS açılışında son fiyat anlık görüntüsü (TF 2017, iOS #381).
 *
 * Sorun: canlı fiyat çerçevesi yalnız Binance flush'ında (≈500 ms, yalnız yeni
 * işlem geldiyse) gider. Sessiz sembolde yeni bağlanan istemci ilk fiyatı
 * saniyelerce göremez; PİYASALAR rozeti BAĞLANIYOR'da kalır.
 *
 * Çözüm: bağlantı kabul edilince her sembolün SON tiki (`market:ticks:<SYM>:1s`,
 * skor = flush anı — sunucunun tazelik saati, `terminal.fiyat.ts` ile aynı kaynak)
 * mevcut çerçeve biçimiyle gider; add-only `payload.asOf` sembol başına epoch ms.
 * Bayat fiyat bayat damgasıyla gider: tazeliği istemci okur, uydurma yok.
 *
 * Sözleşme (alfa, #400 yorumu): `asOf` YALNIZ `{ SEMBOL: <ms> }`; çerçeve düzeyinde
 * null ya da tek ISO metin YASAK. Fiyatı olmayan sembol iki alanda da yoktur.
 * 1.x istemcisine (`eskiIstemciUa`) gitmez: `asOf` okumadığı için bayat fiyatı
 * 5 sn «CANLI» gösterirdi (alfa kararı, #196 E09 eşiği).
 */
import redisClient from '../core/config/redis';
import { tikCoz } from '../features/sk-onboarding/strike.fiyat';
import { binanceSembolleri } from '../features/market/binance.service';

export const ANLIK_TIK_ONEKI = 'market:ticks';
/** Anlık görüntü okuması bundan uzun sürerse çerçeve gönderilmez (canlı akış sürer). */
export const ANLIK_BUTCE_MS = 100;

export type FiyatAnlikKaresi = {
  type: 'market:price_update';
  payload: { prices: Record<string, number>; asOf: Record<string, number> };
};

type ZRangeIstemcisi = Pick<typeof redisClient, 'zRange'>;

/** Her sembolün son tiki; hiç fiyat yoksa null (boş çerçeve gönderilmez). */
export async function fiyatAnlikKaresi(
  r: ZRangeIstemcisi = redisClient,
  semboller: string[] = binanceSembolleri(),
  onek: string = ANLIK_TIK_ONEKI,
): Promise<FiyatAnlikKaresi | null> {
  const okunan = await Promise.all(
    semboller.map(async sym => {
      const [son] = await r.zRange(`${onek}:${sym}:1s`, -1, -1);
      return [sym, son ? tikCoz(son) : null] as const;
    }),
  );
  const prices: Record<string, number> = {};
  const asOf: Record<string, number> = {};
  for (const [sym, tik] of okunan) {
    if (!tik) continue;
    prices[sym] = tik.price;
    asOf[sym] = tik.at;
  }
  if (Object.keys(prices).length === 0) return null;
  return { type: 'market:price_update', payload: { prices, asOf } };
}

/** Bütçe içinde okunursa kare, aşılır ya da okuma düşerse null. */
export async function butceliFiyatAnlikKaresi(
  okuyucu: () => Promise<FiyatAnlikKaresi | null> = () => fiyatAnlikKaresi(),
  butceMs: number = ANLIK_BUTCE_MS,
): Promise<FiyatAnlikKaresi | null> {
  let zamanlayici: NodeJS.Timeout | undefined;
  const sure = new Promise<null>(c => {
    zamanlayici = setTimeout(() => c(null), butceMs);
  });
  try {
    return await Promise.race([okuyucu().catch(() => null), sure]);
  } finally {
    if (zamanlayici) clearTimeout(zamanlayici);
  }
}
