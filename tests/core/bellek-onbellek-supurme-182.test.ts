/**
 * #182 · hiç küçülmeyen üç bellek Map'i: süpürme + 50.000 tavanı (DB yok; yalnız bellek).
 */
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
    __streakOnbellekYaz('a', '2026-11-18');
    __streakOnbellekYaz('b', '2026-11-19');
    __streakOnbellekSupur('2026-11-19');
    expect(__streakOnbellekBoyutu()).toBe(1);
    for (let i = 0; i < STREAK_ONBELLEK_TAVANI + 10; i++) __streakOnbellekYaz(`u${i}`, '2026-11-19');
    expect(__streakOnbellekBoyutu()).toBe(STREAK_ONBELLEK_TAVANI);
    __streakOnbellekSupur('2026-11-20');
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
