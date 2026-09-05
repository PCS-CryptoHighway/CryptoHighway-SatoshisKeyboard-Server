/**
 * EŞZAMANLI TAP KAYBI — 20.38 (2026-09-06, HAT ⑳) — GERÇEK Redis, davranışsal.
 *
 * Ölçüldü (prod 26 saat, salt-okur): iki tap patlamasında 33 vuruş `LFA Race
 * Condition Tx Error` + `LFA Action Dropped` ile düştü (8/68 · 25/83 ≈ %12–30);
 * oyuncuya hiçbir şey söylenmedi. Mekanizma: `processBiologicalInput`ın WATCH/MULTI
 * döngüsü `multi.exec()`in `null` dönmesini bekliyordu; node-redis v5 çakışmada
 * `WatchError` FIRLATIR → catch onu "RETRY" saymıyor → 50'lik yeniden-deneme
 * sayacı 2026-04-11'den beri ÖLÜ bir düğmeydi. Per-user kuyruk da 2026-05-05'te
 * kaldırıldığı için (a052160) aynı kullanıcının eşzamanlı tap'leri ilk çarpışmada
 * düşüyordu: "4 taps → 1 registered" — oyun hız öğretiyor, sunucu hızlıyı sayıyordu.
 *
 * Bu test lokal Redis'e (`REDIS_URL` yoksa localhost:6379) gerçek WATCH çakışması
 * üretir: aynı kullanıcı için N tap `Promise.all` ile aynı anda → HEPSİ sayılmalı.
 *
 * MUTASYON: catch'ten `|| e instanceof WatchError` silinir ⇒ T1/T2 KIRMIZI
 * (yalnız ilk tap sayılır); `maxRetries = 1` ⇒ T2 KIRMIZI (25 eşzamanlı 1 denemeyle
 * bitmez). LFA mekaniği (combo formülü/eşikler) bu testte DEĞİŞMEZ; yalnız
 * "vuruş kaybolmaz" sözleşmesi sınanır.
 */
import redisClient from '../../src/core/config/redis';
import { initLFAState, processBiologicalInput, purgeLfaState } from '../../src/features/lfa/lfa.redis';

const UID = 'test-eszamanli-tap-20-38';
const KEY = `lfa:state:${UID}`;

const tap = () => processBiologicalInput(UID, '1', '1', false, false, 'Normal');

describe('20.38 — aynı kullanıcının eşzamanlı tap\'leri WATCH çakışmasında KAYBOLMAZ', () => {
  beforeAll(async () => {
    if (!redisClient.isOpen) await redisClient.connect();
  });

  beforeEach(async () => {
    await purgeLfaState(UID);
    await initLFAState(UID);
  });

  afterAll(async () => {
    await purgeLfaState(UID);
  });

  it('🔴 T1 — 10 eşzamanlı Normal tap → combo 10 (hiçbiri düşmez, hiçbiri fırlatmaz)', async () => {
    const sonuclar = await Promise.allSettled(Array.from({ length: 10 }, tap));
    const dusen = sonuclar.filter((s) => s.status === 'rejected');
    expect(dusen).toHaveLength(0);
    const durum = await redisClient.hGetAll(KEY);
    expect(durum.combo).toBe('10');
  });

  it('🔴 T2 — 25 eşzamanlı tap (dört-parmak patlaması) → combo 25', async () => {
    const sonuclar = await Promise.allSettled(Array.from({ length: 25 }, tap));
    expect(sonuclar.filter((s) => s.status === 'rejected')).toHaveLength(0);
    const durum = await redisClient.hGetAll(KEY);
    expect(durum.combo).toBe('25');
  }, 30_000);
});
