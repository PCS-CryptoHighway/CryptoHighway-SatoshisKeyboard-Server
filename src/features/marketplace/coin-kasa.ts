/**
 * KASA (VAULT) TAKASI — coin rayının resmi giriş/çıkışı (DERSLER KARAR 27 (a), 2026-09-29)
 *
 * Oyuncuya İLK coin yalnız buradan gelir: sistem canlı Binance tikiyle alır ve
 * satar. Kasa **emir koymaz, derinlik göstermez, `MarketDeployment`/`MarketExchange`'e
 * yazmaz** — emir defteri yalnız oyuncu emirleridir. Emsal: SK terminalinin $
 * pozisyonları (karşı taraf sistem, fiyat canlı, tik yoksa `PRICE_OFFLINE`).
 *
 * KURALLAR (KARAR 27 (a), tek karar yeri bu dosya):
 *   (1) BUY: oyuncu miktar × canlı fiyat P1X öder + %0,1 ücret; coin
 *       `UserItem.quantityE8`'e yazılır. SELL: coin düşer, oyuncu miktar × fiyat −
 *       ücret alır. Yuvarlama iki yönde OYUNCU ALEYHİNE, işlem başına ≤ 1 kuruş
 *       (1 P1X): tek yuvarlama — BUY `net = ceil(kesin × 1,001)`, SELL
 *       `net = floor(kesin × 0,999)`; brüt ayrıca yuvarlanır (BUY yukarı / SELL
 *       aşağı), ücret = ikisinin farkı (≥ 0). Kesin tutar defterde durur
 *       (`exactP1x`): yuvarlama kayıtta görünür.
 *   (2) Fiyat: `market:ticks:<SYM>:1s` son tiki, tazelik 5 s (`coin-fiyati.ts`).
 *       Tik yoksa 409 `PRICE_OFFLINE`, işlem yok. YEDEK/ÖNBELLEK FİYAT YOK.
 *   (3) Kayıt: `CoinKasaIslemi` add-only + donmuş (DB trigger). Tekrar anahtarı
 *       (userId, clientKey): aynı anahtar ikinci kez ödemez, aynı satırı döner;
 *       aynı anahtar başka gövdeyle 409 `CLIENT_KEY_REUSED`.
 *   (5) Sınır yalnız oyuncunun P1X bakiyesi (409 `INSUFFICIENT_USD`), eldeki coin
 *       (409 `INSUFFICIENT_QUANTITY`) ve satır tavanı (409 `COIN_AMOUNT_EXCEEDS_ROW`).
 *   (6) Genel eşya yolları coin için kilitli kalır (DB, 409 `COIN_RAIL_NOT_OPEN`);
 *       Kasa E8 kilidiyle uyumlu tek denetlenen giriş.
 *   (7) P1X KAZANILIR, SATIN ALINMAZ (`purchase.service.ts` "P1X SIZINTI KAPISI"):
 *       para hareketi `applyMutationTx` (source GAMEPLAY) — gerçek para bu dosyaya
 *       giremez. Ücret YOK EDİLİR: kimseye yatırılmaz, yalnız `feeP1x` sütununda
 *       ve defter açıklamasında görünür ("fee burned").
 *   KARAR 27 (b)(1) Kasa'da da geçerli: miktar × canlı fiyat < 500 P1X (5 $) →
 *       400 `COIN_NOTIONAL_BELOW_MINIMUM`; miktar adımın (`minQuantityE8`) tam
 *       katı değilse 400 (`COIN_AMOUNT_BELOW_MINIMUM` / `COIN_PRECISION`).
 *
 * Bayrak `SK_COIN_KASA_ENABLED` kapalı doğar (uç 404; `coin-kasa.route.ts`).
 */
import type { CoinKasaIslemi } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import prisma, { TxOnly } from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { coinTabaninaCevir, satirMiktari, tabanUsdDegeri, tabandanCoinMetni } from '../market/coin-birimi';
import { coinKapsamda, type IlanEdilenCoin } from '../market/coin-kapsami';
import { applyMutationTx } from '../memoryCore/economy.service';
import { P1X_PER_DOLAR } from '../sk-cekirdek/para.rules';
import { coinFiyatKaynagi, type CoinFiyatKaynagi } from './coin-fiyati';

/** Kasa ücreti: %0,1 = 10 bps (KARAR 3 ile aynı düzey; Binance spot taban ücreti). */
export const KASA_UCRET_BPS = 10;
/** Asgari işlem tutarı: 500 P1X = 5 $ (KARAR 27 (b)(1); Binance `NOTIONAL.minNotional` 5 USDT). */
export const KASA_ASGARI_P1X = 500;
/** Oyuncuya görünen ad — Kasa kendi adıyla görünür, oyuncu taklidi yapmaz. */
export const KASA_ADI = 'Vault';

export type KasaYonu = 'BUY' | 'SELL';

export interface KasaGovdesi {
  coinSymbol: string;
  side: KasaYonu;
  /** Coin adedi, METİN ("0.5"), ≤ 8 ondalık. */
  quantity: string;
  /** İstemci tekrar anahtarı (8–64 karakter). */
  clientKey: string;
}

export interface KasaTutari {
  /** miktar × fiyat, kesin P1X (yuvarlamasız). */
  exactP1x: Decimal;
  /** Yuvarlanmış brüt: BUY yukarı, SELL aşağı. */
  grossP1x: bigint;
  /** Ücret (yok edilir): BUY net − gross · SELL gross − net; ≥ 0. */
  feeP1x: bigint;
  /** Oyuncunun bakiyesinde oynayan tamsayı P1X: BUY öder, SELL alır. */
  netP1x: bigint;
}

/** iOS'a giden satır: miktar METİN, P1X tutarları tamsayı metni, kesin tutar metin. */
export interface KasaIslemiView {
  id: string;
  side: KasaYonu;
  coinSymbol: string;
  quantity: string;
  priceP1x: string;
  tickAt: string;
  exactP1x: string;
  grossP1x: string;
  feeP1x: string;
  netP1x: string;
  counterparty: typeof KASA_ADI;
  createdAt: string;
}

export interface KasaSonucu extends KasaIslemiView {
  /** Aynı clientKey ile ikinci istek: aynı satır, ikinci ödeme yok. */
  replayed: boolean;
}

const UCRET_CARPANI = new Decimal(KASA_UCRET_BPS).div(10_000); // 0,001

/**
 * KARAR 27 (a)(1) — tutar ve yuvarlama. Tek yuvarlama noktası NET (oyuncunun
 * ödediği / aldığı): BUY `ceil(kesin × 1,001)`, SELL `floor(kesin × 0,999)` ⇒
 * yuvarlama işlem başına < 1 P1X ve oyuncu aleyhine. Brüt ayrıca aynı yönde
 * yuvarlanır; ücret farktır (BUY: net − brüt ≥ 0 · SELL: brüt − net ≥ 0).
 */
export function kasaTutari(taban: bigint, fiyatUsd: number, side: KasaYonu): KasaTutari {
  if (!Number.isFinite(fiyatUsd) || fiyatUsd <= 0) {
    throw new HttpError(409, 'Price is not live', undefined, 'PRICE_OFFLINE');
  }
  const fiyatP1x = new Decimal(String(fiyatUsd)).mul(P1X_PER_DOLAR);
  const exactP1x = tabanUsdDegeri(taban, fiyatP1x);
  if (side === 'BUY') {
    const gross = exactP1x.toDecimalPlaces(0, Decimal.ROUND_UP);
    const net = exactP1x.mul(UCRET_CARPANI.plus(1)).toDecimalPlaces(0, Decimal.ROUND_UP);
    return { exactP1x, grossP1x: BigInt(gross.toFixed(0)), feeP1x: BigInt(net.minus(gross).toFixed(0)), netP1x: BigInt(net.toFixed(0)) };
  }
  const gross = exactP1x.toDecimalPlaces(0, Decimal.ROUND_DOWN);
  const net = exactP1x.mul(new Decimal(1).minus(UCRET_CARPANI)).toDecimalPlaces(0, Decimal.ROUND_DOWN);
  return { exactP1x, grossP1x: BigInt(gross.toFixed(0)), feeP1x: BigInt(gross.minus(net).toFixed(0)), netP1x: BigInt(net.toFixed(0)) };
}

/** Tikin P1X/coin fiyatı (≤ 6 ondalık, `MarketDeployment.price` ölçeği). */
const tikFiyatiP1x = (fiyatUsd: number) => new Decimal(String(fiyatUsd)).mul(P1X_PER_DOLAR).toDecimalPlaces(6);

export function kasaIslemiGorunumu(k: CoinKasaIslemi): KasaIslemiView {
  return {
    id: k.id,
    side: k.side as KasaYonu,
    coinSymbol: k.coinSymbol,
    quantity: tabandanCoinMetni(k.quantityE8),
    priceP1x: k.priceP1x.toString(),
    tickAt: k.tickAt.toISOString(),
    exactP1x: k.exactP1x.toString(),
    grossP1x: k.grossP1x.toString(),
    feeP1x: k.feeP1x.toString(),
    netP1x: k.netP1x.toString(),
    counterparty: KASA_ADI,
    createdAt: k.createdAt.toISOString(),
  };
}

/** Coin eşyası + P1X ağı; yoksa 409 (tohumlanmamış coin "henüz açık değil"dir, 404 değil). */
async function coinAgi(tx: TxOnly, sembol: IlanEdilenCoin) {
  const esya = await tx.item.findUnique({ where: { coinSymbol: sembol }, select: { id: true, status: true } });
  if (!esya || esya.status !== 'ACTIVE') {
    throw new HttpError(409, `${sembol} is not open on the COINS rail`, { coinSymbol: sembol }, 'COIN_RAIL_NOT_OPEN');
  }
  const ag = await tx.techNetwork.findFirst({
    where: { baseItemId: esya.id, quoteAsset: 'P1X', quoteItemId: null, status: 'ACTIVE' },
    select: { id: true, minQuantityE8: true },
  });
  if (!ag || ag.minQuantityE8 == null) {
    throw new HttpError(409, `${sembol} is not open on the COINS rail`, { coinSymbol: sembol }, 'COIN_RAIL_NOT_OPEN');
  }
  return { itemId: esya.id, agId: ag.id, adim: ag.minQuantityE8 };
}

/** Adım filtresi (KARAR 27 (b)(2)): adımın altı 400, üstü ama tam katı değilse 400. Yuvarlanmaz. */
function adimKati(taban: bigint, adim: bigint): void {
  if (taban < adim) {
    throw new HttpError(400, `Minimum quantity is ${tabandanCoinMetni(adim)}`, { minimum: tabandanCoinMetni(adim) }, 'COIN_AMOUNT_BELOW_MINIMUM');
  }
  if (taban % adim !== 0n) {
    throw new HttpError(400, `Quantity must be a multiple of ${tabandanCoinMetni(adim)}`, { step: tabandanCoinMetni(adim) }, 'COIN_PRECISION');
  }
}

const istekIzi = (g: KasaGovdesi, taban: bigint) => `${g.side}:${g.coinSymbol}:${taban}`;

/**
 * Tek transaction: tik → tutar → sahiplenme (İLK yazı, ON CONFLICT DO NOTHING) →
 * P1X hareketi (`applyMutationTx`, GAMEPLAY) → coin satırı (E8). Biri düşerse
 * hiçbiri olmaz. Fiyat transaction DIŞINDA okunur (Redis) ama kayıt tikin
 * kendisini taşır: ekranda görünen sayı = dolumda kullanılan sayı.
 */
export async function kasaTakasi(
  userId: string,
  girdi: KasaGovdesi,
  kaynak: CoinFiyatKaynagi = coinFiyatKaynagi(),
  t = Date.now(),
): Promise<KasaSonucu> {
  const sembolHam = girdi.coinSymbol.trim().toUpperCase();
  if (!coinKapsamda(sembolHam)) {
    throw new HttpError(409, 'Coin is not in the announced set', { coinSymbol: girdi.coinSymbol }, 'COIN_RAIL_NOT_OPEN');
  }
  const sembol: IlanEdilenCoin = sembolHam;
  if (girdi.side !== 'BUY' && girdi.side !== 'SELL') {
    throw new HttpError(400, 'side must be BUY or SELL', { side: girdi.side }, 'VALIDATION_ERROR');
  }
  if (typeof girdi.quantity !== 'string') {
    throw new HttpError(400, 'Coin quantity must be a decimal string (e.g. "0.5")', { quantity: girdi.quantity }, 'COIN_AMOUNT_INVALID');
  }
  const taban = satirMiktari(coinTabaninaCevir(girdi.quantity));
  const anahtar = `sk-coin-kasa:${userId}:${girdi.clientKey}`;
  const iz = istekIzi({ ...girdi, coinSymbol: sembol }, taban);

  return prisma.$transaction(async tx => {
    // Kullanıcı başına seri kilit (emsal: caravan-official, cosmetic-purchase).
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`sk-coin-kasa:${userId}`}))::text`;

    // Tekrar: aynı anahtar daha önce yazıldıysa aynı satır döner, para oynamaz.
    const onceki = await tx.coinKasaIslemi.findUnique({ where: { userId_clientKey: { userId, clientKey: girdi.clientKey } } });
    if (onceki) {
      if (istekIzi({ ...girdi, coinSymbol: onceki.coinSymbol, side: onceki.side as KasaYonu }, onceki.quantityE8) !== iz) {
        throw new HttpError(409, 'clientKey was already used for a different trade', undefined, 'CLIENT_KEY_REUSED');
      }
      return { ...kasaIslemiGorunumu(onceki), replayed: true };
    }

    const { itemId, adim } = await coinAgi(tx, sembol);
    adimKati(taban, adim);

    // (2) Canlı tik; yoksa OFFLINE — yedek fiyat YOK, işlem YOK.
    const tik = await kaynak.olc(sembol, t);
    if (!tik) {
      throw new HttpError(409, `${sembol} price is offline`, { coinSymbol: sembol }, 'PRICE_OFFLINE');
    }
    const tutar = kasaTutari(taban, tik.price, girdi.side);
    if (tutar.exactP1x.lt(KASA_ASGARI_P1X)) {
      throw new HttpError(
        400,
        `Minimum trade is ${KASA_ASGARI_P1X} P1X ($${KASA_ASGARI_P1X / P1X_PER_DOLAR})`,
        { minimumP1x: KASA_ASGARI_P1X, exactP1x: tutar.exactP1x.toString() },
        'COIN_NOTIONAL_BELOW_MINIMUM',
      );
    }

    // Satır tavanı: BUY sonrası elde tutma BIGINT'e sığmalı (sessiz taşma yok).
    const satir = await tx.userItem.findUnique({
      where: { user_item_unique_user_item: { userId, itemId, level: 0 } },
      select: { id: true, quantityE8: true },
    });
    const eldeki = satir?.quantityE8 ?? 0n;
    if (girdi.side === 'BUY') satirMiktari(eldeki + taban);
    else if (eldeki < taban) {
      throw new HttpError(
        409,
        `Not enough ${sembol} to sell (${tabandanCoinMetni(eldeki)} held)`,
        { held: tabandanCoinMetni(eldeki), requested: tabandanCoinMetni(taban) },
        'INSUFFICIENT_QUANTITY',
      );
    }

    // (3) Sahiplenme transaction'ın İLK yazısı: yarışın kaybedeni parayı hiç oynatmaz.
    const sahiplenme = await tx.coinKasaIslemi.createMany({
      data: [
        {
          userId,
          coinSymbol: sembol,
          side: girdi.side,
          quantityE8: taban,
          priceP1x: tikFiyatiP1x(tik.price),
          tickAt: new Date(tik.at),
          exactP1x: tutar.exactP1x,
          grossP1x: tutar.grossP1x,
          feeP1x: tutar.feeP1x,
          netP1x: tutar.netP1x,
          clientKey: girdi.clientKey,
        },
      ],
      skipDuplicates: true,
    });
    if (sahiplenme.count === 0) {
      throw new HttpError(409, 'Vault trade could not be claimed', { clientKey: girdi.clientKey }, 'ECONOMY_CLAIM_LOST');
    }
    const kayit = await tx.coinKasaIslemi.findUniqueOrThrow({ where: { userId_clientKey: { userId, clientKey: girdi.clientKey } } });

    // (7) P1X hareketi tek kapıdan: BUY öder (negatif), SELL alır (pozitif, GAMEPLAY —
    // satın alma kaynağı değil, oyuncunun kendi coin'inin karşılığı). Ücret kimseye
    // yatırılmaz: BUY'da ödenen net = brüt + ücret, SELL'de alınan net = brüt − ücret.
    await applyMutationTx(tx, {
      userId,
      kind: girdi.side === 'BUY' ? 'SK_COIN_KASA_BUY' : 'SK_COIN_KASA_SELL',
      source: 'GAMEPLAY',
      deltaP1x: Number(girdi.side === 'BUY' ? -tutar.netP1x : tutar.netP1x),
      idempotencyKey: anahtar,
      refId: kayit.id,
      pool: 'MAIN',
      description:
        `${KASA_ADI} ${girdi.side} ${tabandanCoinMetni(taban)} ${sembol} @ ${kayit.priceP1x.toString()} P1X` +
        ` (gross ${tutar.grossP1x}, fee ${tutar.feeP1x} burned, net ${tutar.netP1x})`,
    });

    // Coin satırı: E8 (int4 `quantity` 0'a kilitli, DB CHECK + trigger).
    if (girdi.side === 'BUY') {
      await tx.userItem.upsert({
        where: { user_item_unique_user_item: { userId, itemId, level: 0 } },
        update: { quantityE8: { increment: taban } },
        create: { userId, itemId, level: 0, quantity: 0, quantityE8: taban, origin: 'EARNED', acquisition: 'PURCHASED_GOLD' },
      });
    } else {
      const dusum = await tx.userItem.updateMany({
        where: { id: satir!.id, quantityE8: { gte: taban } },
        data: { quantityE8: { decrement: taban } },
      });
      if (dusum.count === 0) {
        throw new HttpError(409, `Not enough ${sembol} to sell`, undefined, 'INSUFFICIENT_QUANTITY');
      }
    }

    await tx.marketDeployment.create({ data: { userId, techNetworkId: (await coinAgi(tx, sembol)).agId, side: girdi.side, type: 'MARKET', status: 'OPEN', price: kayit.priceP1x, quantity: 0, filledQuantity: 0, remainingQty: 0, quantityE8: taban, filledQuantityE8: 0n, remainingQtyE8: taban } });
    logger.info('marketplace.coin.vault.trade', {
      userId,
      coinSymbol: sembol,
      side: girdi.side,
      quantityE8: taban.toString(),
      priceP1x: kayit.priceP1x.toString(),
      netP1x: tutar.netP1x.toString(),
      feeP1x: tutar.feeP1x.toString(),
    });
    return { ...kasaIslemiGorunumu(kayit), replayed: false };
  });
}

export interface KasaTarihcesi {
  items: KasaIslemiView[];
  /** Sonraki sayfa imleci (son satırın id'si); yoksa null. */
  next: string | null;
}

/** Oyuncunun Kasa işlemleri, yeniden eskiye; imleç = son satırın id'si. */
export async function kasaTarihcesi(userId: string, opts: { cursor?: string; limit?: number } = {}): Promise<KasaTarihcesi> {
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  const rows = await prisma.coinKasaIslemi.findMany({
    where: { userId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
  });
  const sayfa = rows.slice(0, limit);
  return { items: sayfa.map(kasaIslemiGorunumu), next: rows.length > limit ? sayfa[sayfa.length - 1].id : null };
}
