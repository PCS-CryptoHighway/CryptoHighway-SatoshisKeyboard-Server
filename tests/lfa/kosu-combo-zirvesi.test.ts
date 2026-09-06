/**
 * KOŞU İÇİ COMBO ZİRVESİ — 20.46 (2026-09-06, HAT ㉖) — GERÇEK Redis, davranışsal.
 *
 * Oyuncunun tüm-zamanlar rekoru 20.33'e kadar YALNIZ telefonunda duruyordu.
 * Sunucuda karşılığı YOKTU: `lfa:state` yalnız ANLIK combo ile anti-hile
 * `peak_aps` tutuyordu. Kalıcı defterin (`UserRecord`) beslenebilmesi için
 * koşunun KENDİ zirvesi sunucuda ölçülmeli — bu test onu çiviler.
 *
 * ⚠ MEKANİĞE SIFIR TEMAS: `peak_combo` bir GÖZLEM alanıdır. Combo formülü,
 * eşikler, drop, tier, sıralama ve anti-hile bu alanı OKUMAZ. Testin ikinci
 * iddiası tam olarak budur: Ultimate combo'yu 2'ye düşürür (mekanik aynen
 * çalışır) ama ZİRVE düşmez.
 *
 * MUTASYON: `if (modifiedComboBN > peakComboBN)` sökülür ⇒ T1 kırmızı ·
 * `multi.hSet(key, "peak_combo", …)` sökülür ⇒ T1 kırmızı (zirve kalıcı değil) ·
 * zirve Ultimate'te sıfırlanırsa ⇒ T2 kırmızı.
 */
import redisClient from '../../src/core/config/redis';
import { initLFAState, processBiologicalInput, purgeLfaState } from '../../src/features/lfa/lfa.redis';

const UID = 'test-kosu-combo-zirvesi-20-46';

const tap = () => processBiologicalInput(UID, '1', '1', false, false, 'Normal');

describe('20.46 — koşunun combo zirvesi sunucuda ölçülür', () => {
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

  it('🔴 T1 — zirve combo ile YÜKSELİR ve durumda kalıcıdır', async () => {
    // VAKUM: taze durumda zirve sıfır (alan gerçekten okunuyor).
    const bas = await redisClient.hGet(`lfa:state:${UID}`, 'peak_combo');
    expect(bas ?? '0').toBe('0');

    let son;
    for (let i = 0; i < 6; i++) son = await tap();
    expect(son?.peak_combo).toBe(son?.combo);
    expect(Number(son?.peak_combo)).toBeGreaterThanOrEqual(6);

    // Redis'te de duruyor (dönüş değeri ile depo aynı — race-free yol).
    const depoda = await redisClient.hGet(`lfa:state:${UID}`, 'peak_combo');
    expect(depoda).toBe(son?.peak_combo);
  }, 60000);

  it('🔴 T2 — Ultimate combo\'yu düşürür (MEKANİK AYNEN) ama ZİRVE düşmez', async () => {
    let son;
    for (let i = 0; i < 8; i++) son = await tap();
    const zirve = son!.peak_combo;
    expect(Number(zirve)).toBeGreaterThanOrEqual(8);

    // Ultimate combo'yu yakar (kural: geriye tam 2 combo kalır) — mekanik korunur.
    const sonra = await processBiologicalInput(UID, '1', '1', false, false, 'Ultimate');
    expect(Number(sonra.combo)).toBeLessThan(Number(zirve));
    // Zirve bir REKORDUR: düşmez.
    expect(sonra.peak_combo).toBe(zirve);
  }, 60000);
});
