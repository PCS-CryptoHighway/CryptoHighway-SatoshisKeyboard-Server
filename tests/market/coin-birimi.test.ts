/**
 * COIN EŞYASI BİRİMİ — D6 vektörleri (M1E-MIMARI-NOTU §9 D6).
 * Tek sabit 1e8 · metin ↔ taban birebir · 8 haneden fazla REDDEDİLİR ·
 * $ → coin AŞAĞI · int4 tavanı sessizce kesilmez.
 */
import { Decimal } from '@prisma/client/runtime/library';
import {
  COIN_UNIT_SCALE,
  SATIR_TAVANI,
  coinTabaninaCevir,
  satirMiktari,
  tabanUsdDegeri,
  tabandanCoinMetni,
  usdIleAlinanTaban,
} from '../../src/features/market/coin-birimi';
import { ILAN_EDILEN_COINLER } from '../../src/features/market/coin-kapsami';

describe('D6 — tek sabit', () => {
  it('ölçek 1e8, int4 tavanı 2.147.483.647', () => {
    expect(COIN_UNIT_SCALE).toBe(100_000_000n);
    expect(SATIR_TAVANI).toBe(2_147_483_647n);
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

describe('D6 — bugünkü Int sütunu: tavan sessizce kesilmez', () => {
  it('tavana kadar yazılır, bir sat fazlası 409', () => {
    expect(satirMiktari(2_147_483_647n)).toBe(2_147_483_647);
    expect(() => satirMiktari(2_147_483_648n)).toThrow(expect.objectContaining({ code: 'COIN_AMOUNT_EXCEEDS_ROW' }));
    expect(() => satirMiktari(0n)).toThrow(expect.objectContaining({ code: 'COIN_AMOUNT_INVALID' }));
  });

  it('ölçülen sonuç: $10.000 sanal bakiye SOL ve JUP\'ta tek satıra SIĞMAZ (açık madde)', () => {
    // Fiyatlar 2026-09-28 18:45 UTC Binance spot ölçümü (coin-birimi.ts başlığı).
    const olcum = { SOL: '119.62', JUP: '0.3281', BTC: '83831.27' };
    expect(() => satirMiktari(usdIleAlinanTaban('10000', olcum.SOL))).toThrow(
      expect.objectContaining({ code: 'COIN_AMOUNT_EXCEEDS_ROW' }),
    );
    expect(() => satirMiktari(usdIleAlinanTaban('10000', olcum.JUP))).toThrow(
      expect.objectContaining({ code: 'COIN_AMOUNT_EXCEEDS_ROW' }),
    );
    expect(satirMiktari(usdIleAlinanTaban('10000', olcum.BTC))).toBeGreaterThan(0);
    // Birim kuralı bütün ilan edilmiş coinlere aynı: coin başına ölçek yok.
    expect(ILAN_EDILEN_COINLER.length).toBeGreaterThan(0);
  });
});
