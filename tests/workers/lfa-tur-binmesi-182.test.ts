/**
 * #182 · LFA decay (500 ms) / fire (100 ms) turları BİNMEZ; fire hataları sessiz değil.
 * Redis ve kira modülü mock'tur (DB/Redis yok).
 */
const sMembers = jest.fn();
const evalFn = jest.fn();
jest.mock('../../src/core/config/redis', () => ({
  __esModule: true,
  default: { sMembers: (...a: unknown[]) => sMembers(...a), eval: (...a: unknown[]) => evalFn(...a), hmGet: jest.fn().mockResolvedValue(['0', '0']), hSet: jest.fn(), sRem: jest.fn(), publish: jest.fn().mockResolvedValue(0) },
}));
jest.mock('../../src/workers/lfa-watch-lease', () => ({ createLFAWatchLease: () => ({ run: jest.fn() }) }));

import logger from '../../src/core/config/logger';
import { lfaDecayAtlananTur, lfaDecayTuru } from '../../src/workers/lfa-decay.worker';
import { __lfaFireSifirla, lfaFireAtlananTur, lfaFireUyar, startLFAFireWorker } from '../../src/workers/lfa-fire.worker';

const ertelenmis = <T>() => {
  let coz!: (v: T) => void;
  const p = new Promise<T>((c) => (coz = c));
  return { p, coz };
};

describe('#182 decay turu binmez', () => {
  beforeEach(() => {
    sMembers.mockReset();
    evalFn.mockReset();
  });

  it('yavaş tur sürerken ikinci tur girmez; bayrak finally ile bırakılır', async () => {
    const yavas = ertelenmis<unknown>();
    sMembers.mockResolvedValue(['u1']);
    evalFn.mockReturnValueOnce(yavas.p).mockResolvedValue([0]);
    const atlananOnce = lfaDecayAtlananTur();
    const t1 = lfaDecayTuru();
    await new Promise((r) => setImmediate(r));
    await lfaDecayTuru(); // binmeye çalışan tur
    expect(lfaDecayAtlananTur()).toBe(atlananOnce + 1);
    expect(sMembers).toHaveBeenCalledTimes(1);
    yavas.coz([0]);
    await t1;
    await lfaDecayTuru(); // bayrak bırakıldı → yeni tur girer
    expect(sMembers).toHaveBeenCalledTimes(2);
  });

  it('tur hata atsa da bayrak bırakılır', async () => {
    sMembers.mockRejectedValueOnce(new Error('redis yok')).mockResolvedValue([]);
    await lfaDecayTuru();
    await lfaDecayTuru();
    expect(sMembers).toHaveBeenCalledTimes(2);
  });
});

describe('#182 fire turu binmez + hata görünür', () => {
  let warn: jest.SpyInstance;
  beforeEach(() => {
    jest.useFakeTimers();
    sMembers.mockReset();
    __lfaFireSifirla();
    warn = jest.spyOn(logger, 'warn').mockImplementation(() => logger);
  });
  afterEach(() => {
    warn.mockRestore();
    jest.useRealTimers();
  });

  it('yavaş tur sürerken 100 ms tick yeni tur başlatmaz', async () => {
    const yavas = ertelenmis<string[]>();
    sMembers.mockReturnValueOnce(yavas.p).mockResolvedValue([]);
    const durdur = startLFAFireWorker();
    try {
      await jest.advanceTimersByTimeAsync(100);
      await jest.advanceTimersByTimeAsync(300);
      expect(sMembers).toHaveBeenCalledTimes(1);
      expect(lfaFireAtlananTur()).toBeGreaterThanOrEqual(2);
      yavas.coz([]);
      await jest.advanceTimersByTimeAsync(100);
      expect(sMembers).toHaveBeenCalledTimes(2);
    } finally {
      durdur();
    }
  });

  it('tur hatası logger.warn yazar; aynı olay dakikada en çok 1 satır', async () => {
    sMembers.mockRejectedValue(new Error('redis koptu'));
    const durdur = startLFAFireWorker();
    try {
      await jest.advanceTimersByTimeAsync(500);
      const satirlar = warn.mock.calls.filter((c) => c[0] === 'lfa.fire.tur_hatasi');
      expect(satirlar).toHaveLength(1);
      expect(satirlar[0][1]).toMatchObject({ error: 'redis koptu' });
    } finally {
      durdur();
    }
  });

  it('L6 · söndürme yolunun catch\'i de görünür: süresi dolmuş yığında hSet reddi → `lfa.fire.sonme_hatasi` + userId (denetçi-2 RET 11afe586)', async () => {
    const redis = jest.requireMock('../../src/core/config/redis').default as { hmGet: jest.Mock; hSet: jest.Mock };
    redis.hmGet.mockResolvedValueOnce(['3', '1']); // 3 yığın, damga 1 ms → çoktan doldu
    redis.hSet.mockRejectedValueOnce(new Error('hset koptu'));
    sMembers.mockResolvedValueOnce(['u-sonme']).mockResolvedValue([]);
    const durdur = startLFAFireWorker();
    try {
      await jest.advanceTimersByTimeAsync(100);
      await jest.advanceTimersByTimeAsync(100);
      const satirlar = warn.mock.calls.filter((c) => c[0] === 'lfa.fire.sonme_hatasi');
      expect(satirlar).toHaveLength(1);
      expect(satirlar[0][1]).toMatchObject({ userId: 'u-sonme', error: 'hset koptu' });
      expect(redis.hSet).toHaveBeenCalledWith('lfa:state:u-sonme', { fire_stacks: '0', fire_aps_accumulator: '0', fire_last_stack_ts: '0' });
    } finally {
      durdur();
      redis.hSet.mockReset();
    }
  });

  it('lfaFireUyar: 60 sn sonra yeniden yazar', () => {
    lfaFireUyar('x.olay', 'u1', new Error('a'), 1_000);
    lfaFireUyar('x.olay', 'u1', new Error('b'), 30_000);
    lfaFireUyar('x.olay', 'u1', new Error('c'), 61_000);
    expect(warn.mock.calls.filter((c) => c[0] === 'x.olay')).toHaveLength(2);
  });
});
