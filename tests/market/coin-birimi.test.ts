/**
 * COIN EŞYASI BİRİMİ — D6 vektörleri (M1E-MIMARI-NOTU §9 D6; depolama KARAR 25).
 * Tek sabit 1e8 · metin ↔ taban birebir · 8 haneden fazla REDDEDİLİR ·
 * $ → coin AŞAĞI · dolum tutarı kuruşa YUKARI · BIGINT tavanı sessizce kesilmez.
 * Sayısal vektörler `vektorler/coin-e8.json` (T3) — sabit test fiyatı, ürün verisi değil.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { Decimal } from '@prisma/client/runtime/library';
import {
  COIN_UNIT_SCALE,
  SATIR_TAVANI,
  coinTabaninaCevir,
  coinTutari,
  satirMiktari,
  tabanUsdDegeri,
  tabandanCoinMetni,
  usdIleAlinanTaban,
} from '../../src/features/market/coin-birimi';
import { ILAN_EDILEN_COINLER } from '../../src/features/market/coin-kapsami';

type Vektor = {
  fiyat: Record<string, string>;
  metinTaban: Array<{ metin: string; taban: string }>;
  usdIleAlinan: Array<{ usd: string; coin: string; taban: string; metin: string }>;
  reddedilen: Array<{ taban?: string; metin?: string; kod: string; http: number }>;
  dolumTutari: Array<{ metin: string; coin: string; kesin: string; kurus: string }>;
  kismiDolum: { emir: string; dolumlar: string[]; adimlar: Array<{ filledE8: string; remainingE8: string }> };
};
const V: Vektor = JSON.parse(readFileSync(join(__dirname, 'vektorler/coin-e8.json'), 'utf-8'));

describe('D6 — tek sabit', () => {
  it('ölçek 1e8, BIGINT tavanı 9.223.372.036.854.775.807 (92,2 milyar coin)', () => {
    expect(COIN_UNIT_SCALE).toBe(100_000_000n);
    expect(SATIR_TAVANI).toBe(9_223_372_036_854_775_807n);
    expect(SATIR_TAVANI).toBe(2n ** 63n - 1n); // int8 — tavan sütunla aynı biçimde
    expect(tabandanCoinMetni(SATIR_TAVANI)).toBe('92233720368.54775807');
  });
});

describe('D6 — metin → taban (yuvarlama YOK)', () => {
  it.each([
    ['1', 100_000_000n],
    ['0.00000001', 1n],
    ['0.5', 50_000_000n],
    ['21.47483647', 2_147_483_647n],
    ['0012.3400', 1_234_000_000n],
    [' 3.1 ', 310_000_000n],
  ])('%s → %s', (metin, beklenen) => {
    expect(coinTabaninaCevir(metin)).toBe(beklenen);
  });

  it.each([
    ['0.000000001', 'COIN_PRECISION'],
    ['1.123456789', 'COIN_PRECISION'],
    ['0', 'COIN_AMOUNT_INVALID'],
    ['0.00000000', 'COIN_AMOUNT_INVALID'],
    ['-1', 'COIN_AMOUNT_INVALID'],
    ['1e-8', 'COIN_AMOUNT_INVALID'],
    ['1,5', 'COIN_AMOUNT_INVALID'],
    ['.5', 'COIN_AMOUNT_INVALID'],
    ['', 'COIN_AMOUNT_INVALID'],
  ])('%s → %s', (metin, kod) => {
    expect(() => coinTabaninaCevir(metin)).toThrow(expect.objectContaining({ code: kod }));
  });
});

describe('D6 — taban → ekran (8 hane, sondaki sıfır kırpılır)', () => {
  it.each([
    [100_000_000n, '1'],
    [1n, '0.00000001'],
    [50_000_000n, '0.5'],
    [2_147_483_647n, '21.47483647'],
    [0n, '0'],
    [-150_000_000n, '-1.5'],
  ])('%s → %s', (taban, metin) => {
    expect(tabandanCoinMetni(taban)).toBe(metin);
  });

  it('gidiş-dönüş birebir (1 … 1e8 örneklemi)', () => {
    for (const t of [1n, 7n, 99_999_999n, 100_000_001n, 123_456_789n, 2_147_483_647n]) {
      expect(coinTabaninaCevir(tabandanCoinMetni(t))).toBe(t);
    }
  });
});

describe('D6 — $ dönüşümü', () => {
  it('$ → coin AŞAĞI yuvarlanır (ödediğinden fazla coin yok)', () => {
    // $100 / $83.831,27 = 0,001192872…  → 119287 sat (aşağı)
    expect(usdIleAlinanTaban('100', '83831.27')).toBe(119_287n);
    expect(tabanUsdDegeri(119_287n, '83831.27').lte(new Decimal(100))).toBe(true);
    // $1 / $0,3281 = 3,04785126… JUP → 304785126 sat
    expect(usdIleAlinanTaban('1', '0.3281')).toBe(304_785_126n);
  });

  it('coin → $ kesin (Decimal, float yok)', () => {
    expect(tabanUsdDegeri(1n, '83831.27').toString()).toBe('0.0008383127');
    expect(tabanUsdDegeri(100_000_000n, '0.3281').toString()).toBe('0.3281');
  });

  it('canlı fiyat yoksa (0) dönüşüm yok — PRICE_OFFLINE', () => {
    expect(() => usdIleAlinanTaban('10', '0')).toThrow(expect.objectContaining({ code: 'PRICE_OFFLINE' }));
  });
});

describe('D6 — BIGINT sütunu: tavan sessizce kesilmez (KARAR 25)', () => {
  it('tavana kadar bigint döner (Number() yok), bir sat fazlası 409', () => {
    expect(satirMiktari(SATIR_TAVANI)).toBe(SATIR_TAVANI);
    expect(typeof satirMiktari(1n)).toBe('bigint');
    expect(satirMiktari(2_147_483_648n)).toBe(2_147_483_648n); // eski int4 tavanı + 1 artık sığar
    expect(() => satirMiktari(SATIR_TAVANI + 1n)).toThrow(expect.objectContaining({ code: 'COIN_AMOUNT_EXCEEDS_ROW' }));
    expect(() => satirMiktari(0n)).toThrow(expect.objectContaining({ code: 'COIN_AMOUNT_INVALID' }));
  });

  it('$10.000 sanal bakiye SOL ve JUP\'ta artık tek satıra SIĞAR', () => {
    for (const v of V.usdIleAlinan) {
      const taban = usdIleAlinanTaban(v.usd, V.fiyat[v.coin]);
      expect(taban).toBe(BigInt(v.taban));
      expect(satirMiktari(taban)).toBe(taban);
      expect(tabandanCoinMetni(taban)).toBe(v.metin);
    }
    expect(ILAN_EDILEN_COINLER.length).toBeGreaterThan(0);
  });
});

describe('T3 — vektör dosyası (coin-e8.json)', () => {
  it('metin ↔ taban birebir', () => {
    expect(V.metinTaban.length).toBeGreaterThan(0);
    for (const v of V.metinTaban) {
      expect(coinTabaninaCevir(v.metin)).toBe(BigInt(v.taban));
      expect(tabandanCoinMetni(BigInt(v.taban))).toBe(v.metin);
      expect(satirMiktari(BigInt(v.taban))).toBe(BigInt(v.taban));
    }
  });

  it('reddedilenler: 409 tavan · 400 hassasiyet', () => {
    for (const v of V.reddedilen) {
      const at = () => (v.taban ? satirMiktari(BigInt(v.taban)) : coinTabaninaCevir(v.metin!));
      expect(at).toThrow(expect.objectContaining({ code: v.kod, statusCode: v.http }));
    }
  });

  it('dolum tutarı kuruşa YUKARI (alıcı değerin altında ödemez; satıcı aynısını alır)', () => {
    for (const v of V.dolumTutari) {
      const taban = coinTabaninaCevir(v.metin);
      expect(tabanUsdDegeri(taban, V.fiyat[v.coin]).toString()).toBe(v.kesin);
      const tutar = coinTutari(taban, V.fiyat[v.coin]);
      expect(tutar.toString()).toBe(v.kurus);
      expect(tutar.decimalPlaces()).toBeLessThanOrEqual(2);
      expect(tutar.gte(new Decimal(v.kesin))).toBe(true);
      // korunum: alıcı −tutar, satıcı +tutar
      expect(tutar.neg().add(tutar).isZero()).toBe(true);
    }
    // tam kuruş yuvarlanmaz
    expect(coinTutari(100_000_000n, '119.63').toString()).toBe('119.63');
    expect(() => coinTutari(1n, '0')).toThrow(expect.objectContaining({ code: 'PRICE_OFFLINE' }));
  });

  it('kısmi dolum: her adımda filled + remaining = quantity (saf hesap)', () => {
    const emir = coinTabaninaCevir(V.kismiDolum.emir);
    let filled = 0n;
    V.kismiDolum.dolumlar.forEach((d, i) => {
      filled += coinTabaninaCevir(d);
      const remaining = emir - filled;
      expect(filled + remaining).toBe(emir);
      expect(filled.toString()).toBe(V.kismiDolum.adimlar[i].filledE8);
      expect(remaining.toString()).toBe(V.kismiDolum.adimlar[i].remainingE8);
    });
  });
});
