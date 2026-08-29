/**
 * K-8 · ÖDEME SAĞLAYICI KAPISI FAIL-CLOSED MU? (KUŞAK 0.2, 2026-08-29)
 *
 * ═══ KAPATILAN KUSUR (rapor 08 §K-8) ═════════════════════════════════════
 * İki kapı da FAIL-OPEN'dı ve birlikte çalışıyordu:
 *
 *   (1) ADAPTER SEÇİMİ — `NODE_ENV === 'production'` DEĞİLSE mock. Yani
 *       mock'a düşmek için hiçbir şey yapmak gerekmiyordu: `staging`, `stage`,
 *       boş dize, yazım hatası, unutulmuş env — hepsi sahte sağlayıcı.
 *   (2) MOCK'UN KENDİSİ — "fail"/"invalid" içermeyen HER receipt `isValid:true`.
 *       Rastgele bir dize bedava ürün alıyordu.
 *
 * Şiddet: gerçek DB'ye bakan bir staging ya da `NODE_ENV`i yanlış set edilmiş
 * bir prod, her kullanıcıya sınırsız Gold/pack/abonelik verir. Ve yanlışın
 * şekli doğrununkiyle AYNIDIR — satın almalar başarılı görünür, hiçbir şey
 * kırmızı yanmaz. Canlı doğrulanmış: boot logu `*** MOCK STORE ADAPTER AKTİF ***`
 * basıyordu (`NODE_ENV=development`).
 *
 * ═══ İKİ KAPI BİRLİKTE KAPANIR — VE TESTİ DE ÖYLE ═══════════════════════
 * Yalnız adapter seçimini düzeltmek yetmez: allowlist'teki bir ortama (dev,
 * test) sızan her istek yine bedava grant üretirdi. Yalnız mock'u düzeltmek
 * de yetmez: bilinmeyen bir env yine sahte sağlayıcıya düşerdi. Bu dosya
 * İKİSİNİ AYRI AYRI çiviler.
 */
import { MOCK_TANINAN_DESENLER, MockStoreAdapter } from '../../src/features/store-provider/mock.adapter';

const adapter = new MockStoreAdapter();
const dogrula = (receipt: string, productId = 'com.cryptohighway.gold_tier_1') =>
  adapter.validatePurchase(receipt, productId);

describe('K-8 (a) · MOCK ARTIK HER ŞEYE "EVET" DEMİYOR', () => {
  it('🔴 VAKUM KORUMASI: tanınan desen GERÇEKTEN kabul ediliyor', async () => {
    // "Her şey reddediliyor" ile "kapı doğru çalışıyor" AYNI ŞEKLE sahiptir.
    // Önce kabulün var olduğu kanıtlanır; yoksa aşağıdaki her RED iddiası
    // boş bir kümeyi ölçerdi.
    const r = await dogrula('valid');
    expect(r.isValid).toBe(true);
    expect(r.success).toBe(true);
    expect(MOCK_TANINAN_DESENLER.length).toBeGreaterThanOrEqual(5);
  });

  it.each([
    ['valid', 'düz başarılı satın alma'],
    ['tx:replay-001', 'deterministik transactionId'],
    ['tx_refund_gold_1', 'iade fixture\'ı'],
    ['mismatch:com.cryptohighway.cheap', 'ürün uyuşmazlığı simülasyonu'],
    ['mock_topup_10', 'açıkça mock senaryosu'],
  ])('TANINAN desen kabul edilir: %s (%s)', async (receipt, _neden) => {
    const r = await dogrula(receipt);
    expect(r.isValid).toBe(true);
  });

  it.each([
    ['', 'boş dize'],
    ['a', 'tek harf'],
    ['r', 'şema fixture\'ı — satın alma sözleşmesi DEĞİL'],
    ['{"receipt":"..."}', 'kopyalanmış JSON parçası'],
    ['MIIT...base64...', 'gerçek makbuza BENZEYEN ama tanınmayan dize'],
    ['com.cryptohighway.sub.ultimate', 'ürün kimliğinin kendisi'],
    ['TX:REPLAY-001', 'büyük harf — desen tam eşleşmez'],
  ])('🔴 TANINMAYAN receipt REDDEDİLİR: %s (%s)', async (receipt, _neden) => {
    const r = await dogrula(receipt);
    expect({
      receipt,
      isValid: r.isValid,
      success: r.success,
      neden:
        'Mock FAIL-CLOSED çalışır. Rastgele bir dize bedava ürün ALAMAZ — ' +
        'eski kural "fail/invalid içermiyorsa geçerli" idi ve bu, sızan her ' +
        'isteğe sınırsız grant veriyordu.',
    }).toMatchObject({ isValid: false, success: false });
  });

  it('KASITLI BAŞARISIZLIK sözleşmesi KORUNDU (fail/invalid)', async () => {
    // Bu iki desen simülasyonun parçasıdır ve allowlist'ten ÖNCE çalışır —
    // testler başarısızlık yolunu böyle sürüyor.
    for (const receipt of ['fail_receipt', 'invalid', 'tx_fail_case']) {
      const r = await dogrula(receipt);
      expect(r.isValid).toBe(false);
      expect(r.error).toContain('fail');
    }
  });

  it('RED cevabı GRANT ÜRETEMEZ — transactionId ayrı bir uzayda', async () => {
    // Reddedilen bir doğrulama, başarılı bir işlemle KARIŞTIRILAMAZ olmalı:
    // `mock_rejected_` öneki, bir grant yolunun yanlışlıkla bunu tüketmesini
    // ayırt edilebilir kılar.
    const r = await dogrula('bilinmeyen-makbuz');
    expect(r.transactionId).toMatch(/^mock_rejected_/);
  });
});

describe('K-8 (b) · ADAPTER SEÇİMİ: mock AÇIKÇA istenir', () => {
  /**
   * `index.ts` kararı MODÜL YÜKLENİRKEN verir; bu yüzden her senaryo
   * `jest.isolateModules` ile taze yüklenir. Gerçek adapter'lar boot'ta
   * ağa çıkmaz (Google auth lazy, Apple JWT yalnız çağrıda okunur), yani
   * env'siz ortamda da güvenle kurulurlar.
   */
  const yukle = (nodeEnv: string, real?: string) => {
    const eskiEnv = process.env.NODE_ENV;
    const eskiReal = process.env.STORE_PROVIDER_REAL;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (process.env as any).NODE_ENV = nodeEnv;
    if (real === undefined) delete process.env.STORE_PROVIDER_REAL;
    else process.env.STORE_PROVIDER_REAL = real;
    let mockMu = false;
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { MockStoreAdapter: M } = require('../../src/features/store-provider/mock.adapter');
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const svc = require('../../src/features/store-provider/index').default;
      // 🔴 ADAPTER'LAR BİR `Map` İÇİNDE — ilk yazımda `Object.values(svc)`
      // kullanıldı ve o yalnız `[Map]` görüp mock'u HİÇ bulamadı; vakum
      // koruması bunu yakaladı ("hiçbir ortam mock değil" ile "kapı doğru
      // çalışıyor" aynı şekle sahipti). Hem düz alanlar hem Map değerleri
      // taranır — kurulum şekli değişirse tarama körleşmesin.
      const duzAlanlar = Object.values(svc as Record<string, unknown>);
      const mapDegerleri = duzAlanlar.flatMap(v =>
        v instanceof Map ? [...(v as Map<unknown, unknown>).values()] : [],
      );
      mockMu = [...duzAlanlar, ...mapDegerleri].some(v => v instanceof M);
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (process.env as any).NODE_ENV = eskiEnv;
    if (eskiReal === undefined) delete process.env.STORE_PROVIDER_REAL;
    else process.env.STORE_PROVIDER_REAL = eskiReal;
    return mockMu;
  };

  it('🔴 VAKUM KORUMASI: allowlist ortamı GERÇEKTEN mock veriyor', () => {
    // Yoksa "hiçbir ortam mock değil" de geçerdi ve kapı ölçülmemiş olurdu.
    expect(yukle('test')).toBe(true);
    expect(yukle('development')).toBe(true);
  });

  it.each(['staging', 'stage', 'prod', 'Production', '', 'develop', 'qa'])(
    '🔴 ALLOWLIST DIŞI ortam GERÇEK sağlayıcıya düşer: "%s"',
    ortam => {
      expect({
        ortam,
        mockMu: yukle(ortam),
        neden:
          'Mock\'a düşmek için hiçbir şey YAPMAK gerekmemeliydi — eski kural ' +
          'buydu ve staging/yazım hatası/boş env hepsini sahte sağlayıcıya ' +
          'düşürüyordu. Artık mock AÇIKÇA istenir.',
      }).toMatchObject({ mockMu: false });
    },
  );

  it('production da GERÇEK sağlayıcı (regresyon yok)', () => {
    expect(yukle('production')).toBe(false);
  });

  it('STORE_PROVIDER_REAL=1 allowlist ortamında da GERÇEĞİ zorlar', () => {
    expect(yukle('development', '1')).toBe(false);
    expect(yukle('test', '1')).toBe(false);
  });
});
