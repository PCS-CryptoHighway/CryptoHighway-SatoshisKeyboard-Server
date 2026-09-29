/**
 * COIN EŞYASI BİRİMİ — TEK SABİT, TEK BİÇİM (M1E-MIMARI-NOTU §9 D6, KARAR 16;
 * plan §0.4 h.31 "kesirli adet inşaatçıda"; depolama KARAR 25).
 *
 * KURAL: bütün coinlerde adet = tamsayı × 10⁻⁸ (sat tabanı). Depoda TAMSAYI
 * taban birimi durur: coin eşyasının adedi `UserItem.quantityE8` ve kardeş
 * `…E8` sütunlarında (`BIGINT`, göç `20260928224700_coin_qty_e8`); eski `Int`
 * sütunlar coin satırında 0'a kilitlidir (DB CHECK + trigger). Ekranda 8
 * haneye kadar, sondaki sıfırlar kırpılır; JSON'da miktar METİNDİR
 * ("83.59107247"). Aynı şeye tek birim: coin başına ayrı ölçek YOK.
 *
 * TAVAN (ölçüldü, varsayılmadı): `BIGINT` = 9.223.372.036.854.775.807 taban
 * birim = 92.233.720.368,54775807 coin/satır. $10.000'la bu tavanı aşmak için
 * coin fiyatı $0,000000109'un altında olmalı. Bu dosya o sınırı SESSİZCE
 * KESMEZ: sığmayan miktar 409 `COIN_AMOUNT_EXCEEDS_ROW` ile reddedilir.
 * (Önceki tavan `int4` 21,47483647 coin idi; SOL ve JUP'ta $10.000 sığmıyordu —
 * `M1E-D6-COINS-DEPOLAMA.md` §1.)
 *
 * Kesir aritmetiği ASLA `number` ile yapılmaz: metin → BigInt, fiyat → Decimal.
 */
import { Decimal } from '@prisma/client/runtime/library';
import { HttpError } from '../../core/types/error';

/** 1 coin = 100.000.000 taban birim (sat). */
export const COIN_UNIT_SCALE = 100_000_000n;
export const COIN_ONDALIK = 8;

/** Depolama tavanı: Postgres `BIGINT` (`…E8` sütunları) — ölçüldü, varsayılmadı. */
export const SATIR_TAVANI = 9_223_372_036_854_775_807n;

const ONDALIK_DESEN = /^(\d+)(?:\.(\d+))?$/;

/**
 * Oyuncunun yazdığı ondalık coin miktarı → taban birim. 8 haneden fazla kesir
 * REDDEDİLİR (yuvarlanmaz: oyuncunun yazdığından başka bir miktar işlenmez).
 * Bilimsel gösterim, işaret, boşluk içi karakter kabul edilmez.
 */
export function coinTabaninaCevir(metin: string): bigint {
  const m = ONDALIK_DESEN.exec(metin.trim());
  if (!m) throw new HttpError(400, 'Coin amount must be a plain decimal number', { metin }, 'COIN_AMOUNT_INVALID');
  const tam = m[1];
  const kesir = m[2] ?? '';
  if (kesir.length > COIN_ONDALIK) {
    throw new HttpError(400, `Coin amounts have at most ${COIN_ONDALIK} decimals`, { metin }, 'COIN_PRECISION');
  }
  const taban = BigInt(tam) * COIN_UNIT_SCALE + BigInt((kesir + '0'.repeat(COIN_ONDALIK)).slice(0, COIN_ONDALIK));
  if (taban <= 0n) throw new HttpError(400, 'Coin amount must be positive', { metin }, 'COIN_AMOUNT_INVALID');
  return taban;
}

/** Taban birim → ekran metni: 8 haneye kadar, sondaki sıfırlar kırpılır ("1", "0.5", "0.00000001"). */
export function tabandanCoinMetni(taban: bigint): string {
  const negatif = taban < 0n;
  const mutlak = negatif ? -taban : taban;
  const tam = mutlak / COIN_UNIT_SCALE;
  const kesir = (mutlak % COIN_UNIT_SCALE).toString().padStart(COIN_ONDALIK, '0').replace(/0+$/, '');
  return `${negatif ? '-' : ''}${tam}${kesir ? `.${kesir}` : ''}`;
}

/** Taban birimin $ karşılığı (kesin, yuvarlamasız Decimal; ekran yuvarlaması istemcide). */
export function tabanUsdDegeri(taban: bigint, fiyatUsd: Decimal | string | number): Decimal {
  return new Decimal(taban.toString()).mul(new Decimal(fiyatUsd)).div(COIN_UNIT_SCALE.toString());
}

/**
 * DOLUM TUTARI (KARAR 25(d)): taban birim × fiyat → sanal $, KURUŞA YUKARI.
 * Alıcı değerin altında ödemez; satıcı aynı tutarı alır; toplam sıfır (korunum
 * T4). 0,5 SOL @ $119,63 = $59,815 → $59,82 · 0,12345679 SOL = $14,769… → $14,77.
 * Yukarı yuvarlama kuruşun altındaki kesri alıcıya yükler, sistemde para basmaz.
 */
export function coinTutari(taban: bigint, fiyatUsd: Decimal | string | number): Decimal {
  if (taban <= 0n) throw new HttpError(400, 'Coin amount must be positive', undefined, 'COIN_AMOUNT_INVALID');
  const fiyat = new Decimal(fiyatUsd);
  if (!fiyat.gt(0)) throw new HttpError(409, 'Price is not live', undefined, 'PRICE_OFFLINE');
  return tabanUsdDegeri(taban, fiyat).toDecimalPlaces(2, Decimal.ROUND_UP);
}

/**
 * DOLUM TUTARI, DEFTER BİRİMİNDE: taban birim × P1X fiyatı (P1X/coin) → TAMSAYI
 * P1X, YUKARI. 100 P1X = 1 $ (h.34) ⇒ 1 P1X = 1 kuruş ⇒ "kuruşa yukarı" =
 * "tam P1X'e yukarı": `coinTutariP1x(t, f×100) = coinTutari(t, f) × 100`.
 * Pazar yeri fiyatı P1X/coin tutar (`MarketDeployment.price`, ≤ 6 ondalık);
 * coin ağında birim fiyat tamsayı P1X olmak ZORUNDA DEĞİLDİR (JUP $0,3283 =
 * 32,83 P1X) — bütünlük toplamda: rezerv ve dolum daima tamsayı P1X.
 */
export function coinTutariP1x(taban: bigint, fiyatP1x: Decimal | string | number): Decimal {
  if (taban <= 0n) throw new HttpError(400, 'Coin amount must be positive', undefined, 'COIN_AMOUNT_INVALID');
  const fiyat = new Decimal(fiyatP1x);
  if (!fiyat.gt(0)) throw new HttpError(409, 'Price is not live', undefined, 'PRICE_OFFLINE');
  return tabanUsdDegeri(taban, fiyat).toDecimalPlaces(0, Decimal.ROUND_UP);
}

/**
 * $ tutarıyla alınabilecek taban birim — AŞAĞI yuvarlanır: oyuncuya ödediğinden
 * fazla coin verilmez (kalan kesir $ tarafında kalır).
 */
export function usdIleAlinanTaban(usd: Decimal | string | number, fiyatUsd: Decimal | string | number): bigint {
  const fiyat = new Decimal(fiyatUsd);
  if (!fiyat.gt(0)) throw new HttpError(409, 'Price is not live', undefined, 'PRICE_OFFLINE');
  const taban = new Decimal(usd).mul(COIN_UNIT_SCALE.toString()).div(fiyat).floor();
  return BigInt(taban.toFixed(0));
}

/**
 * Taban birimi `…E8` sütununa yazılabilir değere çevirir (bigint, `Number()`
 * YOK — 2^53 üstü sessiz hassasiyet kaybıdır). Sığmıyorsa 409 — asla kesilmez,
 * sarılmaz (int8 taşması sessiz veri kaybıdır).
 */
export function satirMiktari(taban: bigint): bigint {
  if (taban <= 0n) throw new HttpError(400, 'Coin amount must be positive', undefined, 'COIN_AMOUNT_INVALID');
  if (taban > SATIR_TAVANI) {
    throw new HttpError(
      409,
      `This amount is larger than one inventory row can hold (${tabandanCoinMetni(SATIR_TAVANI)} coins)`,
      { taban: taban.toString(), tavan: SATIR_TAVANI.toString() },
      'COIN_AMOUNT_EXCEEDS_ROW',
    );
  }
  return taban;
}
