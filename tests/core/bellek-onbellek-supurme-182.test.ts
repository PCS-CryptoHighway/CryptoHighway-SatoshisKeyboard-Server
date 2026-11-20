/**
 * #182 · hiç küçülmeyen üç bellek Map'i: süpürme + 50.000 tavanı (DB yok; yalnız bellek).
 */
import fs from 'fs';
import path from 'path';
import {
  STREAK_ONBELLEK_TAVANI,
  __streakOnbellekBoyutu,
  __streakOnbellekSupur,
  __streakOnbellekYaz,
} from '../../src/features/mission/mission.progress.service';
import {
  EQUIPPED_CACHE_TAVANI,
  __equippedOnbellekBoyutu,
  __equippedOnbellekSupur,
  __equippedOnbellekYaz,
} from '../../src/features/lfa/lfa.service';
import {
  ORDER_CACHE_TAVANI,
  __orderOnbellekBoyutu,
  __orderOnbellekSupur,
  __orderOnbellekYaz,
  __resetOrderCache,
} from '../../src/features/orders/orders.service';

describe('#182 bellek önbellekleri', () => {
  it('tavanlar 50.000', () => {
    expect([STREAK_ONBELLEK_TAVANI, EQUIPPED_CACHE_TAVANI, ORDER_CACHE_TAVANI]).toEqual([50_000, 50_000, 50_000]);
  });

  it('dailyStreakFiredCache: bugünün anahtarı olmayan giriş süpürülür; tavan aşılmaz', () => {
    __streakOnbellekSupur('yok-gun'); // temiz başla
    __streakOnbellekYaz('a', '2026-09-18');
    __streakOnbellekYaz('b', '2026-09-19');
    __streakOnbellekSupur('2026-09-19');
    expect(__streakOnbellekBoyutu()).toBe(1);
    for (let i = 0; i < STREAK_ONBELLEK_TAVANI + 10; i++) __streakOnbellekYaz(`u${i}`, '2026-09-19');
    expect(__streakOnbellekBoyutu()).toBe(STREAK_ONBELLEK_TAVANI);
    __streakOnbellekSupur('2026-09-20');
    expect(__streakOnbellekBoyutu()).toBe(0);
  });

  it('equippedEffectsCache: süresi dolan giriş süpürülür; tavan aşılmaz', () => {
    __equippedOnbellekSupur(Number.MAX_SAFE_INTEGER);
    __equippedOnbellekYaz('a', { effects: {}, expiresAt: 1_000 });
    __equippedOnbellekYaz('b', { effects: {}, expiresAt: 5_000 });
    __equippedOnbellekSupur(2_000);
    expect(__equippedOnbellekBoyutu()).toBe(1);
    for (let i = 0; i < EQUIPPED_CACHE_TAVANI + 10; i++) __equippedOnbellekYaz(`u${i}`, { effects: {}, expiresAt: 9_000 });
    expect(__equippedOnbellekBoyutu()).toBe(EQUIPPED_CACHE_TAVANI);
    __equippedOnbellekSupur(10_000);
    expect(__equippedOnbellekBoyutu()).toBe(0);
  });

  it('orderCache: ORDER_CACHE_MS (5 dk) dolan giriş süpürülür; tavan aşılmaz; __resetOrderCache korunur', () => {
    __resetOrderCache();
    const t0 = 1_000_000;
    __orderOnbellekYaz('a', { order: null, joined: false, at: t0 });
    __orderOnbellekYaz('b', { order: null, joined: false, at: t0 + 4 * 60_000 });
    __orderOnbellekSupur(t0 + 5 * 60_000);
    expect(__orderOnbellekBoyutu()).toBe(1);
    for (let i = 0; i < ORDER_CACHE_TAVANI + 10; i++) __orderOnbellekYaz(`u${i}`, { order: null, joined: false, at: t0 });
    expect(__orderOnbellekBoyutu()).toBe(ORDER_CACHE_TAVANI);
    __resetOrderCache();
    expect(__orderOnbellekBoyutu()).toBe(0);
  });
});

// Denetçi-2 RET 11afe586 · M7–M12: yardımcılar korunuyordu, onları ÜRETİMDE çağıran satırlar değil.
const UC = [
  { dosya: 'src/features/mission/mission.progress.service.ts', harita: 'dailyStreakFiredCache', yazici: '__streakOnbellekYaz', supur: '__streakOnbellekSupur' },
  { dosya: 'src/features/lfa/lfa.service.ts', harita: 'equippedEffectsCache', yazici: 'equippedOnbellekYaz', supur: '__equippedOnbellekSupur' },
  { dosya: 'src/features/orders/orders.service.ts', harita: 'orderCache', yazici: '__orderOnbellekYaz', supur: '__orderOnbellekSupur' },
] as const;
const yorumsuz = (f: string) =>
  fs.readFileSync(path.join(__dirname, '../..', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

describe('#182 bellek önbellekleri · üretim bağlantısı (M7–M12)', () => {
  it.each(UC)('$harita: tek `.set(` tavanlı yazıcının içinde; üretim yazımı yazıcıdan geçer (M7–M9)', ({ dosya, harita, yazici }) => {
    const m = yorumsuz(dosya);
    const setler = [...m.matchAll(new RegExp(`\\b${harita}\\.set\\(`, 'g'))].map((x) => x.index!);
    expect(setler).toHaveLength(1);
    const bas = m.indexOf(`function ${yazici}(`);
    expect(bas).toBeGreaterThan(-1);
    const bitis = m.indexOf('\n}', bas);
    expect(setler[0]).toBeGreaterThan(bas);
    expect(setler[0]).toBeLessThan(bitis);
    // yazıcı tanımı dışında en az bir üretim çağrısı var
    const cagrilar = [...m.matchAll(new RegExp(`\\b${yazici}\\(`, 'g'))].filter((x) => x.index! < bas || x.index! > bitis);
    expect(cagrilar.length).toBeGreaterThanOrEqual(1);
  });

  it.each(UC)('$harita: dakikalık süpürme zamanlayıcısı modül yüklenince kurulur ve çalışır (M10–M12, sahte saat)', ({ dosya, supur }) => {
    expect(yorumsuz(dosya)).toMatch(new RegExp(`setInterval\\(\\(\\) => ${supur}\\(\\), 60_000\\)\\.unref`));
  });

  it('davranış: modül yeniden yüklenip 60 sn ilerleyince bayat girişler zamanlayıcıyla süpürülür (üç Map)', () => {
    jest.useFakeTimers({ now: new Date('2026-09-20T12:00:00.000Z') });
    try {
      jest.isolateModules(() => {
        const ms = require('../../src/features/mission/mission.progress.service');
        const lfa = require('../../src/features/lfa/lfa.service');
        const ord = require('../../src/features/orders/orders.service');
        ms.__streakOnbellekYaz('dun', '2026-09-19');
        ms.__streakOnbellekYaz('bugun', '2026-09-20');
        lfa.__equippedOnbellekYaz('bitti', { effects: {}, expiresAt: Date.now() + 30_000 });
        lfa.__equippedOnbellekYaz('suruyor', { effects: {}, expiresAt: Date.now() + 10 * 60_000 });
        ord.__orderOnbellekYaz('eski', { order: null, joined: false, at: Date.now() - 4 * 60_000 - 30_000 });
        ord.__orderOnbellekYaz('taze', { order: null, joined: false, at: Date.now() });
        expect([ms.__streakOnbellekBoyutu(), lfa.__equippedOnbellekBoyutu(), ord.__orderOnbellekBoyutu()]).toEqual([2, 2, 2]);
        jest.advanceTimersByTime(59_000);
        expect([ms.__streakOnbellekBoyutu(), lfa.__equippedOnbellekBoyutu(), ord.__orderOnbellekBoyutu()]).toEqual([2, 2, 2]);
        jest.advanceTimersByTime(1_000); // 60. sn: zamanlayıcılar koşar
        expect([ms.__streakOnbellekBoyutu(), lfa.__equippedOnbellekBoyutu(), ord.__orderOnbellekBoyutu()]).toEqual([1, 1, 1]);
      });
    } finally {
      jest.useRealTimers();
    }
  });
});
