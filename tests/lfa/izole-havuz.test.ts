/**
 * İZOLE BAĞLANTI HAVUZU (indeks:20.41)
 *
 * 🔴 NİYE BU TEST VAR: bir havuzun VAR OLMASI, GERÇEKTEN YENİDEN KULLANDIĞI
 * anlamına gelmez. Her kiralamada yeni bağlantı açan bir "havuz" da derlenir,
 * testleri geçer ve hiçbir şey kazandırmaz — adı havuz, kendisi değil
 * ([[feedback_var_olmak_anlamli_degil]]). Bu yüzden ölçülen şey yalnız
 * davranış değil havuzun BOYU: iade sonrası bağlantı havuzda DURUYOR mu.
 *
 * ⚠ VE İZOLASYON KORUNUYOR MU: eşzamanlı tap'ler hâlâ AYRI bağlantı almalı.
 * Havuz WATCH izolasyonunu bozarsa 2026-04-11'in "4 tap → 1 kaydedildi"
 * kusuru geri gelir; o kusur `eszamanli-tap-kaybi.test.ts`te ayrıca çivili,
 * burada havuzun onu BOZMADIĞI gösterilir.
 *
 * ⚠ VE BOŞALTMA: ilk denemede havuz jest sürecini ayakta tutmuştu (6,5 s →
 * 600 s+) çünkü boşaltma hiçbir yerden çağrılmıyordu. Son sınav onu çivileme.
 */
import redisClient from '../../src/core/config/redis';
import {
  processBiologicalInput,
  initLFAState,
  izoleHavuzBoyu,
  izoleHavuzuBosalt,
} from '../../src/features/lfa/lfa.redis';

const KULLANICI = 'havuz-testi-kullanici';

const tap = () =>
  processBiologicalInput(KULLANICI, '1', '1', false, false, 'Normal');

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
});

beforeEach(async () => {
  await izoleHavuzuBosalt();
  await initLFAState(KULLANICI);
});

afterAll(async () => {
  await izoleHavuzuBosalt();
});

describe('İZOLE HAVUZ — 20.41', () => {
  it('🔴 VAKUM: havuz başlangıçta BOŞ (ölçüm sıfırdan başlıyor)', () => {
    expect(izoleHavuzBoyu()).toBe(0);
  });

  it('bir tap sonrası bağlantı İADE EDİLİR (havuz boyu 1)', async () => {
    await tap();
    expect(izoleHavuzBoyu()).toBe(1);
  });

  it('ARDIŞIK 12 tap havuzu BÜYÜTMEZ — aynı bağlantı yeniden kullanılır', async () => {
    for (let i = 0; i < 12; i++) await tap();
    // 12 tap → 12 yeni bağlantı DEĞİL: sıralı olduğu için tek bağlantı döner.
    expect(izoleHavuzBoyu()).toBe(1);
  });

  it('EŞZAMANLI tap AYRI bağlantı alır (izolasyon) ama tavanı aşmaz', async () => {
    await Promise.all(Array.from({ length: 6 }, () => tap()));
    expect(izoleHavuzBoyu()).toBeGreaterThanOrEqual(2);
    expect(izoleHavuzBoyu()).toBeLessThanOrEqual(8);
  });

  /**
   * KİRLİ WATCH — havuzun en tehlikeli kenarı.
   *
   * A kullanıcısının tap'i bağlantıyı A'nın anahtarına WATCH bırakarak iade
   * ederse, o bağlantıyı kiralayan B'nin `exec()`i A'nın anahtarı DEĞİŞTİĞİNDE
   * iptal olur. B hiçbir şey yapmamıştır ama tap'i düşer — 2026-04-11'in
   * "4 tap → 1 kaydedildi" kusurunun tam şekli. Bu test o senaryoyu sürer.
   *
   * ⚠ DÜRÜST SINIR — BU TEST `unwatch()` SATIRINI ÇİVİLEMEZ VE ÇİVİLEYEMEZ.
   * Mutasyon denendi (MH2b: `await c.unwatch()` sökülür) ve KAÇTI. Sebep
   * ARAŞTIRILDI ve meşru çıktı: Redis'te **`EXEC` zaten WATCH'u temizler**,
   * `!data` dalı da açıkça `unwatch()` çağırıyor. Yani NORMAL yolda iade
   * edilen bağlantı ZATEN temizdir; `izoleIade`deki `unwatch()` yalnız
   * İSTİSNA YOLU için bir emniyet kemeridir (ör. 50 deneme tükenip döngüden
   * atılmak). O yol bu testle sürülmüyor.
   *
   * Yani: mutasyonun kaçması burada bir KUSUR DEĞİL, KAPSAM BİLGİSİDİR —
   * "test o yola ULAŞMIYOR" ([[feedback_mutasyon_yesil_kalirsa]]). Emniyet
   * kemeri sökülmedi: bedeli iade başına tek round-trip, karşılığı istisna
   * yolunda kirli bağlantı riskinin sıfırlanması.
   */
  it('KİRLİ WATCH havuza girmez — başkasının anahtarı B nin tap ini düşürmez', async () => {
    const A = 'havuz-kirli-a';
    const B = 'havuz-kirli-b';
    await izoleHavuzuBosalt();
    await initLFAState(A);
    await initLFAState(B);

    // A tap atar → bağlantı havuza döner (temizlenmiş olmalı).
    await processBiologicalInput(A, '1', '1', false, false, 'Normal');
    expect(izoleHavuzBoyu()).toBe(1);

    // A nın anahtarı DIŞARIDAN değişir. Bağlantı kirliyse (WATCH duruyorsa)
    // bir sonraki kiracının exec i bundan etkilenir.
    await redisClient.hSet(`lfa:state:${A}`, 'score', '999');

    // B aynı bağlantıyı kiralar ve tap atar — düşmemeli.
    const oncesi = await redisClient.hGetAll(`lfa:state:${B}`);
    await processBiologicalInput(B, '1', '1', false, false, 'Normal');
    const sonrasi = await redisClient.hGetAll(`lfa:state:${B}`);

    expect(BigInt(sonrasi.combo ?? '0')).toBeGreaterThan(
      BigInt(oncesi.combo ?? '0'),
    );
  });

  it('boşaltma GERÇEKTEN boşaltır (süreci ayakta tutan şey buydu)', async () => {
    await tap();
    expect(izoleHavuzBoyu()).toBeGreaterThan(0);
    await izoleHavuzuBosalt();
    expect(izoleHavuzBoyu()).toBe(0);
  });
});
