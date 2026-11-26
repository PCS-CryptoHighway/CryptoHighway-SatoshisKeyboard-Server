/**
 * #468 · Bekçi kurulumu Redis olayından BAĞIMSIZ yeniden denenir (`core/process/redis-hazir-kurulum`).
 *
 * #466 sonrası açık: kurulum yalnız `ready`de yeniden deneniyordu. Bekçi DB hatasıyla
 * düşer ve Redis bağlı kalırsa yeni `ready` gelmez → tasfiye bekçisi kapalı kalırdı.
 *  R1 — DB hatası → yeniden deneme zamanlanır (ready YOK) → DB düzelince kurulur; zamanlayıcı temizlenir.
 *  R2 — geri çekilme üstel büyür ve üst sınırda durur.
 *  R3 — Redis ready + zamanlayıcı aynı anda tetiklenir → TEK kurulum.
 *  R4 — durdur() bekleyen zamanlayıcıyı temizler; sonra hiçbir iş kurulmaz.
 *  R5 — ayrıntı: retrying (son hata zamanı + sonraki deneme) → up; kurulum yoksa null.
 *  R6 — Redis hazır değilken zamanlayıcı kurulmaz (ready bekler), düşen yokken boş tur zamanlanmaz.
 *  R7 — zamanlayıcı beklerken ready gelir ve kurulum başarır → bekleyen zamanlayıcı temizlenir.
 *  R8 — kur() beklerken durdur() → tur düşse de yeniden deneme zamanlanmaz (denetçi K4).
 *  R9 — yeniden deneme zamanlayıcısı süreci açık tutmaz: unref (hasRef false) (denetçi K5).
 */
import { EventEmitter } from 'events';
import {
  geriCekilmeMs,
  hazirKurulumIsAyrintisi,
  redisHazirOluncaKur,
} from '../../src/core/process/redis-hazir-kurulum';

class SahteIstemci extends EventEmitter {
  isReady = true;
  isOpen = true;
  connect = jest.fn(async () => undefined);
}

const sessizLog = () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() });
const GERI = { ilkMs: 1_000, ustMs: 8_000 };

/** Sahte saatte bekleyen mikro görevleri (await zinciri) boşalt. */
async function bosalt() {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-09-26T06:00:00.000Z'));
});
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

describe('#468 zamanlı yeniden deneme', () => {
  it('R1 DB hatası → ready gelmeden yeniden denenir → DB düzelince kurulur, zamanlayıcı temizlenir', async () => {
    const ist = new SahteIstemci();
    let dbVar = false;
    const bekci = jest.fn(async () => {
      if (!dbVar) throw new Error('P1001 db yok');
    });
    const k = redisHazirOluncaKur({ istemci: ist, isler: [{ ad: 'liquidationWatcher', kur: bekci }], logger: sessizLog(), yenidenDeneme: GERI });
    await k.tur();
    expect(bekci).toHaveBeenCalledTimes(1);
    expect(k.durum()).toEqual({ liquidationWatcher: 'bekliyor' });
    expect(jest.getTimerCount()).toBe(1);

    await jest.advanceTimersByTimeAsync(1_000); // 2. deneme, hâlâ DB yok
    expect(bekci).toHaveBeenCalledTimes(2);
    expect(jest.getTimerCount()).toBe(1);

    dbVar = true;
    await jest.advanceTimersByTimeAsync(2_000); // 3. deneme (geri çekilme 2 sn)
    expect(bekci).toHaveBeenCalledTimes(3);
    expect(k.durum()).toEqual({ liquidationWatcher: 'kuruldu' });
    expect(jest.getTimerCount()).toBe(0);

    await jest.advanceTimersByTimeAsync(120_000);
    expect(bekci).toHaveBeenCalledTimes(3);
  });

  it('R2 geri çekilme üstel büyür, üst sınırda durur', async () => {
    expect([1, 2, 3, 4, 5, 9, 60].map((n) => geriCekilmeMs(n, GERI))).toEqual([1_000, 2_000, 4_000, 8_000, 8_000, 8_000, 8_000]);
    expect(geriCekilmeMs(1)).toBe(1_000);
    expect(geriCekilmeMs(50)).toBe(60_000);

    const ist = new SahteIstemci();
    const zamanlar: number[] = [];
    const bekci = jest.fn(async () => {
      zamanlar.push(Date.now());
      throw new Error('db yok');
    });
    redisHazirOluncaKur({ istemci: ist, isler: [{ ad: 'liquidationWatcher', kur: bekci }], logger: sessizLog(), yenidenDeneme: GERI });
    await bosalt();
    await jest.advanceTimersByTimeAsync(1_000 + 2_000 + 4_000 + 8_000 + 8_000);
    const araliklar = zamanlar.slice(1).map((z, i) => z - zamanlar[i]);
    expect(araliklar).toEqual([1_000, 2_000, 4_000, 8_000, 8_000]);
  });

  it('R3 Redis ready + zamanlayıcı aynı anda → tek kurulum', async () => {
    const ist = new SahteIstemci();
    let cagri = 0;
    let bitir: () => void = () => {};
    const bekci = jest.fn(() => {
      cagri += 1;
      if (cagri === 1) return Promise.reject(new Error('db yok'));
      return new Promise<void>((c) => (bitir = c));
    });
    const k = redisHazirOluncaKur({ istemci: ist, isler: [{ ad: 'liquidationWatcher', kur: bekci }], logger: sessizLog(), yenidenDeneme: GERI });
    await bosalt();
    expect(bekci).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(1);

    // Zamanlayıcı ateşlenir ve AYNI anda Redis ready gelir.
    jest.advanceTimersByTime(1_000);
    ist.emit('ready');
    ist.emit('ready');
    await bosalt();
    expect(bekci).toHaveBeenCalledTimes(2);
    expect(k.durum()).toEqual({ liquidationWatcher: 'kuruluyor' });
    bitir();
    await k.tur();
    ist.emit('ready');
    await bosalt();
    await jest.advanceTimersByTimeAsync(60_000);
    expect(bekci).toHaveBeenCalledTimes(2);
    expect(k.durum()).toEqual({ liquidationWatcher: 'kuruldu' });
    expect(jest.getTimerCount()).toBe(0);
  });

  it('R4 durdur() bekleyen yeniden denemeyi temizler', async () => {
    const ist = new SahteIstemci();
    const bekci = jest.fn(async () => {
      throw new Error('db yok');
    });
    const k = redisHazirOluncaKur({ istemci: ist, isler: [{ ad: 'liquidationWatcher', kur: bekci }], logger: sessizLog(), yenidenDeneme: GERI });
    await bosalt();
    expect(jest.getTimerCount()).toBe(1);
    k.durdur();
    expect(jest.getTimerCount()).toBe(0);
    await jest.advanceTimersByTimeAsync(60_000);
    expect(bekci).toHaveBeenCalledTimes(1);
  });

  it('R5 ayrıntı: retrying + son hata zamanı + sonraki deneme → up', async () => {
    const ist = new SahteIstemci();
    let dbVar = false;
    const bekci = jest.fn(async () => {
      if (!dbVar) throw new Error('postgres://gizli@host/db baglanamadi');
    });
    const k = redisHazirOluncaKur({ istemci: ist, isler: [{ ad: 'liquidationWatcher', kur: bekci }], logger: sessizLog(), yenidenDeneme: GERI });
    await bosalt();
    const a = k.ayrinti('liquidationWatcher');
    expect(a).toEqual({
      status: 'retrying',
      attempts: 1,
      lastErrorAt: '2026-09-26T06:00:00.000Z',
      nextRetryAt: '2026-09-26T06:00:01.000Z',
    });
    expect(JSON.stringify(a)).not.toContain('gizli'); // hata metni basılmaz
    expect(hazirKurulumIsAyrintisi('liquidationWatcher')).toEqual(a);
    expect(hazirKurulumIsAyrintisi('yokIs')).toBeNull();

    dbVar = true;
    await jest.advanceTimersByTimeAsync(1_000);
    expect(k.ayrinti('liquidationWatcher')).toEqual({ status: 'up', attempts: 0, lastErrorAt: null, nextRetryAt: null });
  });

  it('R6 Redis hazır değilken zamanlayıcı kurulmaz; ready gelince kurulur', async () => {
    const ist = new SahteIstemci();
    ist.isReady = false;
    const bekci = jest.fn(async () => undefined);
    const k = redisHazirOluncaKur({ istemci: ist, isler: [{ ad: 'liquidationWatcher', kur: bekci }], logger: sessizLog(), yenidenDeneme: GERI });
    await bosalt();
    expect(jest.getTimerCount()).toBe(0);
    expect(k.ayrinti('liquidationWatcher')).toMatchObject({ status: 'waiting', attempts: 0 });
    ist.isReady = true;
    ist.emit('ready');
    await bosalt();
    expect(bekci).toHaveBeenCalledTimes(1);
    expect(k.ayrinti('liquidationWatcher')).toMatchObject({ status: 'up' });
  });

  it('R7 zamanlayıcı beklerken ready ile kurulursa bekleyen zamanlayıcı temizlenir', async () => {
    const ist = new SahteIstemci();
    let dbVar = false;
    const bekci = jest.fn(async () => {
      if (!dbVar) throw new Error('db yok');
    });
    const k = redisHazirOluncaKur({ istemci: ist, isler: [{ ad: 'liquidationWatcher', kur: bekci }], logger: sessizLog(), yenidenDeneme: GERI });
    await bosalt();
    expect(jest.getTimerCount()).toBe(1);
    dbVar = true;
    ist.emit('ready');
    await bosalt();
    expect(k.durum()).toEqual({ liquidationWatcher: 'kuruldu' });
    expect(jest.getTimerCount()).toBe(0);
    await jest.advanceTimersByTimeAsync(60_000);
    expect(bekci).toHaveBeenCalledTimes(2);
  });

  it('R8 kur() beklerken durdur() → tur bitince yeniden deneme zamanlanmaz', async () => {
    const ist = new SahteIstemci();
    let reddet: (e: Error) => void = () => {};
    const bekci = jest.fn(() => new Promise<void>((_c, r) => (reddet = r)));
    const k = redisHazirOluncaKur({ istemci: ist, isler: [{ ad: 'liquidationWatcher', kur: bekci }], logger: sessizLog(), yenidenDeneme: GERI });
    await bosalt();
    expect(bekci).toHaveBeenCalledTimes(1);
    k.durdur();
    reddet(new Error('db yok'));
    await k.tur();
    await bosalt();
    expect(jest.getTimerCount()).toBe(0);
    await jest.advanceTimersByTimeAsync(60_000);
    expect(bekci).toHaveBeenCalledTimes(1);
  });

  it('R9 yeniden deneme zamanlayıcısı unref — süreci açık tutmaz', async () => {
    jest.useRealTimers();
    const casus = jest.spyOn(global, 'setTimeout');
    const ist = new SahteIstemci();
    const k = redisHazirOluncaKur({
      istemci: ist,
      isler: [{ ad: 'liquidationWatcher', kur: async () => { throw new Error('db yok'); } }],
      logger: sessizLog(),
      yenidenDeneme: { ilkMs: 54_321, ustMs: 54_321 },
    });
    try {
      await k.tur();
      const i = casus.mock.calls.findIndex((c) => c[1] === 54_321);
      expect(i).toBeGreaterThanOrEqual(0);
      const zamanlayici = casus.mock.results[i].value as NodeJS.Timeout;
      expect(zamanlayici.hasRef()).toBe(false);
    } finally {
      k.durdur();
      casus.mockRestore();
    }
  });
});
