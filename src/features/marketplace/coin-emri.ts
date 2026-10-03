/**
 * COİN AĞI DALI — pazar yerinin (Item Terminal) coin rayı (M1-E D6 · KARAR 25 · G4)
 *
 * Coin ağı = `baseItem.coinSymbol` dolu olan `TechNetwork`. Veritabanı
 * trigger'ı bunu `minQuantityE8`ya bağlar (coin ⇔ E8 dolu), bu yüzden
 * `TechNetwork` satırı tek başına yeter: `techNetwork.minQuantityE8 != null`
 * coin ağıdır — ikinci sorgu yok, ikinci liste yok.
 *
 * Coin ağında adet `…E8` sütunlarında (taban birim, 1 coin = 10⁸), int4
 * sütunlar 0'a kilitli (DB CHECK). Girdi METİN ("0.5"), çıktı METİN
 * ("83.59107247"); genel ağlar bayt bayt aynı kalır (adet `number`).
 *
 * Tek dosya, tek karar: bu yardımcılar dışında kod "coin mi" diye sormaz.
 */
import type { MarketDeployment, MarketExchange, TechNetwork } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { HttpError } from '../../core/types/error';
import { sanalDolarMetni } from '../sk-cekirdek/para.rules';
import { ikiDilde, sayiDizesiMetni } from '../sk-cekirdek/sayi.rules';
import { coinTabaninaCevir, satirMiktari, tabandanCoinMetni, tabanUsdDegeri } from '../market/coin-birimi';
import { ILAN_EDILEN_COINLER, type IlanEdilenCoin } from '../market/coin-kapsami';
import { coinFiyatKaynagi, type CoinFiyatKaynagi } from './coin-fiyati';

export { coinTabaninaCevir, coinTutariP1x, tabandanCoinMetni } from '../market/coin-birimi';

/** Ağ coin ağı mı — DB kilidi `minQuantityE8`yı yalnız coin ağında doldurur. */
export const coinAgi = (ag: Pick<TechNetwork, 'minQuantityE8'>): boolean => ag.minQuantityE8 != null;

/** Emir coin emri mi — coin ağında E8 üçlüsü DB kilidiyle daima doludur. */
export const coinEmri = (emir: Pick<MarketDeployment, 'quantityE8'>): boolean => emir.quantityE8 != null;

/**
 * İstek gövdesindeki adet → coin ağında taban birim. Coin ağı METİN ister
 * ("0.5"); sayı gelirse 400 — tamsayı bir `number`ı "coin adedi" saymak
 * birimi ikinci kez tanımlamak olurdu (D6 tek biçim). Tavan 409 (`satirMiktari`).
 */
export function coinAdediniCoz(quantity: number | string, ag: Pick<TechNetwork, 'minQuantityE8'>): bigint {
  if (typeof quantity !== 'string') {
    throw new HttpError(
      400,
      'Coin quantity must be a decimal string (e.g. "0.5")',
      { quantity },
      'COIN_AMOUNT_INVALID',
    );
  }
  const taban = satirMiktari(coinTabaninaCevir(quantity));
  // KARAR 27 (b)(2) — `minQuantityE8` = Binance `LOT_SIZE.stepSize`: hem en
  // küçük adet hem ADIM. Adımın altı "asgari altı"; üstü ama tam katı değilse
  // hassasiyet hatası (COIN_PRECISION ailesi — bu coin o haneyi taşımaz).
  // Yuvarlanmaz: oyuncunun yazdığından başka bir miktar işlenmez.
  const adim = ag.minQuantityE8 ?? 1n;
  if (taban < adim) {
    throw new HttpError(
      400,
      `Minimum quantity is ${tabandanCoinMetni(adim)}`,
      { minimum: tabandanCoinMetni(adim) },
      'COIN_AMOUNT_BELOW_MINIMUM',
    );
  }
  if (taban % adim !== 0n) {
    throw new HttpError(
      400,
      `Quantity must be a multiple of ${tabandanCoinMetni(adim)}`,
      { step: tabandanCoinMetni(adim) },
      'COIN_PRECISION',
    );
  }
  return taban;
}

/**
 * ASGARİ EMİR TUTARI (KARAR 27 (b)(1)): 500 P1X = 5 $ (100 P1X = 1 $, h.34).
 * Kaynak: Binance spot `exchangeInfo` `NOTIONAL.minNotional` = 5 USDT — beş
 * ilan edilen coinde aynı, 2026-09-29 00:31 UTC canlı okundu. Sayı uydurma
 * değil, gerçek mekânın filtresi; `tools/nobet/coin-filtre-nobeti.py` salt okur
 * denetler (sapma KIRMIZI, sessiz güncelleme yok).
 */
export const ASGARI_EMIR_P1X = 500;

/**
 * Kabulde asgari tutar: miktar × CANLI fiyat ≥ 500 P1X. Eşik kabul anında
 * ölçülür (coin adedine sabitlenmez); kısmi dolumdan artan küçük kalan
 * geçerlidir (gerçek borsa davranışı) — bu yüzden yalnız emir AÇILIRKEN
 * çağrılır, eşleşmede değil. Tik yoksa 409 `PRICE_OFFLINE`: yedek fiyat YOK.
 * Karşılaştırma kesin (yuvarlamasız) değerle: 4,99 $ reddedilir, 5,00 $ geçer.
 */
export async function coinAsgariTutariniDenetle(
  sembol: string,
  taban: bigint,
  kaynak: CoinFiyatKaynagi = coinFiyatKaynagi(),
  t = Date.now(),
): Promise<CoinReferansi> {
  if (!(ILAN_EDILEN_COINLER as readonly string[]).includes(sembol)) {
    throw new HttpError(409, 'Coin is not in the announced set', { sembol }, 'COIN_RAIL_NOT_OPEN');
  }
  const tik = await kaynak.olc(sembol as IlanEdilenCoin, t);
  if (!tik) {
    throw new HttpError(409, `${sembol} price is offline`, { sembol }, 'PRICE_OFFLINE');
  }
  const fiyatP1x = new Decimal(String(tik.price)).mul(100);
  const tutar = tabanUsdDegeri(taban, fiyatP1x);
  if (tutar.lt(ASGARI_EMIR_P1X)) {
    throw new HttpError(
      400,
      `Minimum order value is ${sanalDolarMetni(ASGARI_EMIR_P1X, 'en')}`,
      {
        minimumP1x: ASGARI_EMIR_P1X,
        notionalP1x: tutar.toDecimalPlaces(2, Decimal.ROUND_DOWN).toString(),
        priceP1x: fiyatP1x.toString(),
        priceAt: tik.at,
      },
      'COIN_NOTIONAL_BELOW_MINIMUM',
    );
  }
  return { fiyatP1x, at: tik.at };
}

/** Kabulde ölçülen canlı referans (P1X/coin) — asgari tutar ve bant AYNI tikten. */
export interface CoinReferansi {
  fiyatP1x: Decimal;
  at: number;
}

/**
 * FİYAT BANDI (plan §0.4 h.31 KARAR · kaynak izi `BA57ZPK3`) — Binance spot
 * `PERCENT_PRICE_BY_SIDE` süzgecinin dört çarpanı, canlı `exchangeInfo`
 * (BTCUSDT, 2026-09-25 02:57:57 UTC) ile birebir:
 *   alış (BUY)  : referans × 0,5 ≤ fiyat ≤ referans × 1,2
 *   satış (SELL): referans × 0,8 ≤ fiyat ≤ referans × 2
 * Sınırlar DAHİL (Binance "price <= …" / ">= …"). Referans = kabul anındaki
 * canlı Binance tiki (asgari tutarla aynı okuma; tik yoksa emir zaten 409
 * PRICE_OFFLINE — bant yedek fiyatla ASLA hesaplanmaz). Binance referansı
 * `avgPriceMins 5` ağırlıklı ortalamadır; tik kümesinde hacim yok, bu yüzden
 * referans son canlı tiktir (ekranda görünen = denetlenen sayı) — fark kayıtta.
 * Yalnız emir AÇILIRKEN (LIMIT fiyatı); defterde duran emir yeniden
 * denetlenmez (Binance da yalnız kabulde süzer). MARKET emrinin fiyatı yok,
 * dolumu defterdeki (bantlı) emirlerden gelir. Canlı fiyatsız eşyada bant YOK
 * (genel ağ bu yola girmez).
 */
export const COIN_FIYAT_BANDI = {
  BUY: { alt: new Decimal('0.5'), ust: new Decimal('1.2') },
  SELL: { alt: new Decimal('0.8'), ust: new Decimal('2') },
} as const;

export const BANT_KAYNAK_IZI = 'BA57ZPK3';

export function coinFiyatBandiniDenetle(
  side: 'BUY' | 'SELL',
  fiyat: Decimal,
  referans: CoinReferansi,
): void {
  const bant = COIN_FIYAT_BANDI[side];
  const alt = referans.fiyatP1x.mul(bant.alt);
  const ust = referans.fiyatP1x.mul(bant.ust);
  if (fiyat.lt(alt) || fiyat.gt(ust)) {
    throw new HttpError(
      400,
      `${side === 'BUY' ? 'Buy' : 'Sell'} price must be between ${alt.toDecimalPlaces(2, Decimal.ROUND_UP).toString()} and ${ust.toDecimalPlaces(2, Decimal.ROUND_DOWN).toString()} (live price band)`,
      {
        side,
        minPriceP1x: alt.toString(),
        maxPriceP1x: ust.toString(),
        referencePriceP1x: referans.fiyatP1x.toString(),
        referenceAt: referans.at,
        sourceTrace: BANT_KAYNAK_IZI,
      },
      'COIN_PRICE_OUT_OF_BAND',
    );
  }
}

/** Genel ağda adet tamsayı `number` olmak zorunda; metin gelirse 400 (coin ağı değil). */
export function genelAdediCoz(quantity: number | string): number {
  if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1) {
    throw new HttpError(400, 'quantity must be a positive integer on this pair', { quantity }, 'VALIDATION_ERROR');
  }
  return quantity;
}

/** Bildirim/görünüm için emir adedi: coin emrinde metin, aksi hâlde sayı metni. */
export function emirMiktarMetni(emir: Pick<MarketDeployment, 'quantity' | 'quantityE8'>): string {
  return emir.quantityE8 != null ? tabandanCoinMetni(emir.quantityE8) : String(emir.quantity);
}

export function emirDolanMetni(emir: Pick<MarketDeployment, 'filledQuantity' | 'filledQuantityE8'>): string {
  return emir.filledQuantityE8 != null ? tabandanCoinMetni(emir.filledQuantityE8) : String(emir.filledQuantity);
}

/**
 * Bildirim yuvası (KARAR 52 i): adet cihazın dilinde — EN `1,234.5` · TR
 * `1.234,5`; dize bayt bayt korunur (float yok), yalnız ayraç değişir.
 */
export function emirMiktarYerel(emir: Pick<MarketDeployment, 'quantity' | 'quantityE8'>) {
  const dize = emirMiktarMetni(emir);
  return ikiDilde(dil => sayiDizesiMetni(dize, dil));
}

export function emirDolanYerel(emir: Pick<MarketDeployment, 'filledQuantity' | 'filledQuantityE8'>) {
  const dize = emirDolanMetni(emir);
  return ikiDilde(dil => sayiDizesiMetni(dize, dil));
}

/** Görünüm alanı: coin emrinde METİN, genel emirde SAYI (bayt bayt eski). */
export const gorunumAdedi = (sayi: number, e8: bigint | null | undefined): number | string =>
  e8 != null ? tabandanCoinMetni(e8) : sayi;

/** Dolum satırının adedi (görünüm): coin dolumunda metin. */
export const dolumAdedi = (d: Pick<MarketExchange, 'quantity' | 'quantityE8'>): number | string =>
  gorunumAdedi(d.quantity, d.quantityE8);
