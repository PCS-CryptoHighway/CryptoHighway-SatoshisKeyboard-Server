/**
 * COIN EŞYASI BİRİMİ — TEK SABİT, TEK BİÇİM (M1E-MIMARI-NOTU §9 D6, KARAR 16;
 * plan §0.4 h.31 "kesirli adet inşaatçıda").
 *
 * KURAL: bütün coinlerde adet = tamsayı × 10⁻⁸ (sat tabanı). Depoda TAMSAYI
 * taban birimi durur (`Item.quantity` tamsayı kalır, şema değişmez); ekranda
 * 8 haneye kadar, sondaki sıfırlar kırpılır; $ karşılığı istemcide
 * `SKSanalDolar`. Aynı şeye tek birim: coin başına ayrı ölçek YOK.
 *
 * ⚠ ÖLÇÜLDÜ (2026-09-28 18:45 UTC, Binance spot): `UserItem.quantity` ve
 * `MarketDeployment.quantity/remainingQty` Postgres `Int` (int4, tavan
 * 2.147.483.647). 1e8 tabanında bir satıra en çok 21,47483647 coin sığar:
 * BTC ≈ $1,80 M · ETH ≈ $57.760 · PAXG ≈ $89.080 · SOL ≈ $2.569 · JUP ≈ $7,05.
 * Başlangıç sanal bakiyesi $10.000 olduğundan SOL ve JUP'ta tavan GERÇEKTEN
 * aşılır. Bu dosya o sınırı SESSİZCE KESMEZ: sığmayan miktar 409
 * `COIN_AMOUNT_EXCEEDS_ROW` ile reddedilir (taşma/yuvarlama ile eksik teslim
 * yok). Kalıcı çözüm (BigInt sütun ailesi ya da başka biçim) bir şema/mimari
 * kararıdır — DURUM'da açık madde.
 *
 * Kesir aritmetiği ASLA `number` ile yapılmaz: metin → BigInt, fiyat → Decimal.
 */
import { Decimal } from '@prisma/client/runtime/library';
import { HttpError } from '../../core/types/error';

/** 1 coin = 100.000.000 taban birim (sat). */
export const COIN_UNIT_SCALE = 100_000_000n;
export const COIN_ONDALIK = 8;

/** Bugünkü depolama tavanı (Postgres int4) — ölçüldü, varsayılmadı. */
export const SATIR_TAVANI = 2_147_483_647n;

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
 * Taban birimi bugünkü `Int` sütununa yazılabilir sayıya çevirir. Sığmıyorsa
 * 409 — asla kesilmez, sarılmaz (int4 taşması sessiz veri kaybıdır).
 */
export function satirMiktari(taban: bigint): number {
  if (taban <= 0n) throw new HttpError(400, 'Coin amount must be positive', undefined, 'COIN_AMOUNT_INVALID');
  if (taban > SATIR_TAVANI) {
    throw new HttpError(
      409,
      `This amount is larger than one inventory row can hold (${tabandanCoinMetni(SATIR_TAVANI)} coins)`,
      { taban: taban.toString(), tavan: SATIR_TAVANI.toString() },
      'COIN_AMOUNT_EXCEEDS_ROW',
    );
  }
  return Number(taban);
}
