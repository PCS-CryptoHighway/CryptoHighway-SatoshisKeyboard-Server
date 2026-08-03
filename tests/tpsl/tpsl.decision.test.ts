/**
 * TP/SL TEK KARAR NOKTASI — T14, T15, T16, T17.
 *
 * `decideTpSl` saf bir fonksiyondur ve HER İKİ değerlendirme döngüsü yalnız
 * onu çağırır (ham karşılaştırma yasağının TP/SL sürümü). Burada yön, tetik
 * eşitliği, ters yön güvenliği ve etiket kuralı pinlenir.
 */
import { Decimal } from '@prisma/client/runtime/library';

import { decideTpSl } from '../../src/features/leverage/activeMission/tp-sl.decision';
import logger from '../../src/core/config/logger';

const D = (v: number | string) => new Decimal(v);

describe('T14 — LONG take profit: eşitlikte tetikler, ALTINDA tetiklemez', () => {
  const base = {
    side: 'REINFORCE',
    takeProfit: D(101_000),
    stopLoss: null,
    pnlAtTick: D(10),
  };

  it('tick 100.999,99 ⇒ tetik YOK', () => {
    expect(decideTpSl({ ...base, tickPrice: D('100999.99') })).toEqual({ fire: false });
  });

  it('tick 101.000 (TAM eşitlik) ⇒ TAKE_PROFIT', () => {
    expect(decideTpSl({ ...base, tickPrice: D(101_000) })).toEqual({
      fire: true,
      closeReason: 'TAKE_PROFIT',
    });
  });

  it('tick 101.500 (boşluklu) ⇒ TAKE_PROFIT — karar TICK fiyatındandır', () => {
    expect(decideTpSl({ ...base, tickPrice: D(101_500) })).toEqual({
      fire: true,
      closeReason: 'TAKE_PROFIT',
    });
  });

  it('LONG stop loss: tick ≤ stopLoss', () => {
    const p = { side: 'REINFORCE', takeProfit: null, stopLoss: D(99_000), pnlAtTick: D(-10) };
    expect(decideTpSl({ ...p, tickPrice: D('99000.01') })).toEqual({ fire: false });
    expect(decideTpSl({ ...p, tickPrice: D(99_000) })).toEqual({
      fire: true,
      closeReason: 'STOP_LOSS',
    });
  });
});

describe('T15 — SHORT yönü LONG\'un TERSİDİR ve yanlış yönde tetiklenmez', () => {
  it('SHORT stop loss: tick ≥ stopLoss', () => {
    const p = { side: 'ATTACK', takeProfit: null, stopLoss: D(101_000), pnlAtTick: D(-10) };
    expect(decideTpSl({ ...p, tickPrice: D('100999.99') })).toEqual({ fire: false });
    expect(decideTpSl({ ...p, tickPrice: D(101_000) })).toEqual({
      fire: true,
      closeReason: 'STOP_LOSS',
    });
    // Fiyat AŞAĞI giderse (short'un lehine) stop TETİKLENMEZ.
    expect(decideTpSl({ ...p, tickPrice: D(50_000) })).toEqual({ fire: false });
  });

  it('SHORT take profit: tick ≤ takeProfit', () => {
    const p = { side: 'ATTACK', takeProfit: D(99_000), stopLoss: null, pnlAtTick: D(10) };
    expect(decideTpSl({ ...p, tickPrice: D('99000.01') })).toEqual({ fire: false });
    expect(decideTpSl({ ...p, tickPrice: D(99_000) })).toEqual({
      fire: true,
      closeReason: 'TAKE_PROFIT',
    });
    // Fiyat YUKARI giderse (short'un aleyhine) TP tetiklenmez.
    expect(decideTpSl({ ...p, tickPrice: D(150_000) })).toEqual({ fire: false });
  });

  it('LONG ile SHORT aynı girdilerde ZIT sonuç verir (aynalama)', () => {
    const tick = D(101_000);
    const long = decideTpSl({
      side: 'REINFORCE',
      takeProfit: D(101_000),
      stopLoss: null,
      tickPrice: tick,
      pnlAtTick: D(1),
    });
    const short = decideTpSl({
      side: 'ATTACK',
      takeProfit: D(101_000),
      stopLoss: null,
      tickPrice: tick.plus(1),
      pnlAtTick: D(1),
    });
    expect(long.fire).toBe(true);
    expect(short.fire).toBe(false);
  });
});

describe('T16 — çözülemeyen yön: KAPANIŞ YOK, `error` log', () => {
  it('bozuk side ⇒ { fire: false } + error', () => {
    const spy = jest.spyOn(logger, 'error').mockImplementation(() => undefined as never);
    const out = decideTpSl({
      side: 'LONG', // donuk TEL kelimesi — DB enum'u DEĞİL
      takeProfit: D(1),
      stopLoss: null,
      tickPrice: D(100),
      pnlAtTick: D(1),
      positionId: 'p1',
    });
    expect(out).toEqual({ fire: false });
    expect(spy).toHaveBeenCalledWith('tpsl.decide.unresolved_direction', expect.any(Object));
    spy.mockRestore();
  });

  it('TP/SL kurulmamışsa yön hiç sorgulanmaz (log da yok)', () => {
    const spy = jest.spyOn(logger, 'error').mockImplementation(() => undefined as never);
    expect(
      decideTpSl({
        side: 'WAT',
        takeProfit: null,
        stopLoss: null,
        tickPrice: D(100),
        pnlAtTick: D(0),
      }),
    ).toEqual({ fire: false });
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('T17 — TP ve SL AYNI tick\'te: savunma dalı (mimaride erişilemez)', () => {
  /* Bantlar girişle KESİN ayrık olduğu için tek anlık tick fiyatıyla ikisi
   * birden aşılamaz — bu dal ancak doğrulamanın izin vermeyeceği bir satır
   * elle kurulursa çalışır. Yine de etiket kuralı pinlenir: para İKİ DALDA DA
   * AYNIDIR (closePrice = tick), fark sadece etikettir; zararlı bir kapanışa
   * "TAKE_PROFIT" demek yeni bir yalan olurdu. */
  const crossing = {
    side: 'REINFORCE',
    takeProfit: D(100),
    stopLoss: D(200), // geçersiz kurulum: doğrulama bunu ASLA yazdırmaz
    tickPrice: D(150),
  };

  it('pnl ≥ 0 ⇒ TAKE_PROFIT', () => {
    expect(decideTpSl({ ...crossing, pnlAtTick: D(5) })).toEqual({
      fire: true,
      closeReason: 'TAKE_PROFIT',
    });
  });

  it('pnl < 0 ⇒ STOP_LOSS', () => {
    expect(decideTpSl({ ...crossing, pnlAtTick: D(-5) })).toEqual({
      fire: true,
      closeReason: 'STOP_LOSS',
    });
  });

  it('GEÇERLİ bir bantla (SL < E < TP) ikisi birden ASLA aşılamaz', () => {
    const valid = { side: 'REINFORCE', takeProfit: D(110), stopLoss: D(90) };
    for (const price of [1, 50, 89.999999, 90, 100, 110, 500, 10_000]) {
      const out = decideTpSl({
        ...valid,
        tickPrice: D(price),
        pnlAtTick: D(price).minus(100),
      });
      if (out.fire) {
        // Tetiklenen taraf fiyatın hangi yanda olduğuyla BİREBİR uyumlu.
        expect(out.closeReason).toBe(price >= 110 ? 'TAKE_PROFIT' : 'STOP_LOSS');
      }
    }
  });
});

describe('pub/sub string alanları — Decimal olmayan girdi patlamaz', () => {
  it('string seviye Decimal\'e çevrilir (hydrate atlansa bile karar ÜRETİLİR)', () => {
    expect(
      decideTpSl({
        side: 'REINFORCE',
        takeProfit: '101000',
        stopLoss: null,
        tickPrice: D(101_000),
        pnlAtTick: D(1),
      }),
    ).toEqual({ fire: true, closeReason: 'TAKE_PROFIT' });
  });

  it('çöp değer sessizce YOK sayılır (kapanış üretmez)', () => {
    expect(
      decideTpSl({
        side: 'REINFORCE',
        takeProfit: 'abc',
        stopLoss: null,
        tickPrice: D(101_000),
        pnlAtTick: D(1),
      }),
    ).toEqual({ fire: false });
  });
});
