/**
 * APPLE DOĞRULAMA HAZIRLIĞI — İLK MÜŞTERİ, İLK KOŞU OLMAMALI (2026-08-22)
 *
 * ═══ NEDEN BU DOSYA ══════════════════════════════════════════════════════
 * ÖLÇÜLDÜ (prod, 9.238 log satırı, vakum doğrulandı): `apple-jws` satırı **0**,
 * Apple webhook izi **0**. Yani makbuz/bildirim doğrulama yolu prod'da HİÇ
 * KOŞMAMIŞ — `getVerifier()` tembel bir singleton, ilk gerçek satın almada
 * kurulacak.
 *
 * Sonuç: yapılandırma yanlışsa bunu öğreneceğimiz an, İLK ÖDEYEN MÜŞTERİNİN
 * olayının düştüğü an olurdu. Planın tekrarladığı kural: *"ilk kohort BİR KEZ
 * gelir."*
 *
 * Somut kırılganlık: `APPLE_APP_ID` tüm depoda YALNIZ İKİ yerde geçiyordu —
 * ikisi de `apple.jws-verifier.ts`in kendi içinde. Hiçbir kontrol listesinde,
 * deploy adımında ya da sağlık ucunda yoktu; yokluğu yalnız kimsenin okumadığı
 * bir `logger.warn` üretiyordu. Production'da eksikse App Store Server
 * Notification doğrulaması düşer → abonelik yenileme / iade / grace olayları
 * İŞLENMEZ, yani ödeyen oyuncunun hakkı SESSİZCE güncellenmez.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 Production'da `APPLE_APP_ID` eksikse bulgu ÜRETİLİR.
 * 2. 🔴 Sandbox ayarında da eksikliği BULGUDUR (2026-09-15). Eskiden değildi:
 *    sandbox'ta production doğrulayıcısı kurulmuyordu ve yanlış alarm gerçek
 *    alarmı sağırlaştırırdı. Doğrulama iki ortamlı olunca sandbox ayarında
 *    App Store satın almasını production doğrulayıcısı doğruluyor — o da
 *    `APPLE_APP_ID` olmadan KURULAMAZ.
 * 3. 🔴 Kök sertifika yoksa bulgu üretilir (doğrulayıcı KURULAMAZ).
 * 4. Bulgu ADIYLA basılır: "issues" müdahale ettirmez, NEYİN eksik olduğu ettirir.
 * 5. Kontrol doğrulayıcıyı KURMAZ — sağlık ucu yan etki üretmez.
 * 6. `/health` sözleşmesi: HTTP 200 KALIR, üst `status` düşer (rollback bir env
 *    değişkenini onarmaz; doğru davranış görünür kılmaktır).
 */
import fs from 'fs';
import path from 'path';
import { checkAppleReadiness } from '../../src/features/health/health.servise';

const CONTROLLER = path.join(process.cwd(), 'src/features/health/health.controller.ts');
const VERIFIER = path.join(process.cwd(), 'src/features/store-provider/apple.jws-verifier.ts');

const ESKI = { ...process.env };
afterEach(() => {
  process.env = { ...ESKI };
});

describe('Apple hazırlığı — ilk ödeyen müşteriden ÖNCE cevap verir', () => {
  it('🔴 VAKUM KORUMASI: kontrol gerçekten bir şey okuyor', () => {
    const r = checkAppleReadiness();
    expect(['ok', 'issues', 'unknown', 'sandbox']).toContain(r.status);
    expect(r.env).toMatch(/^(production|sandbox)$/);
    // Doğrulayıcı dosyası duruyor mu — kontrolün konusu var mı?
    expect(fs.existsSync(VERIFIER)).toBe(true);
  });

  it('🔴 PRODUCTION + APPLE_APP_ID YOK → bulgu ÜRETİLİR', () => {
    delete process.env.APPLE_IAP;
    delete process.env.APPLE_APP_ID;
    const r = checkAppleReadiness();
    expect(r.env).toBe('production');
    expect(r.ok).toBe(false);
    expect(r.status).toBe('issues');
    expect(r.eksikler).toContain('APPLE_APP_ID');
  });

  it('🔴 SANDBOX + APPLE_APP_ID YOK → bulgu ÜRETİLİR (iki ortamlı doğrulama, 2026-09-15)', () => {
    // Eskiden bulgu DEĞİLDİ: sandbox ayarında production doğrulayıcısı hiç
    // kurulmazdı ve TestFlight bu değeri istemiyordu. Oyun 2026-09-15'te
    // mağazaya çıktı ve doğrulama iki ortamlı oldu: sandbox ayarında App Store
    // satın almasını ÖTEKİ ortam (production) doğrular ve o doğrulayıcı
    // `APPLE_APP_ID` olmadan KURULAMAZ. Eksiklik artık yanlış alarm değil,
    // gerçek satın almaların düştüğü hâldir.
    process.env.APPLE_IAP = 'sandbox';
    delete process.env.APPLE_APP_ID;
    const r = checkAppleReadiness();
    expect(r.env).toBe('sandbox');
    expect(r.ok).toBe(false);
    expect(r.status).toBe('issues');
    expect(r.eksikler).toContain('APPLE_APP_ID');
  });

  it('🔴 SANDBOX "ok" DİYE OKUNAMAZ — ayrı hâl + uyarı taşır', () => {
    // İlk deploy `{status:'ok', env:'sandbox'}` döndü ve iki kelime yan yana
    // "hazır" gibi okunuyordu. Bugün için doğru (TestFlight sandbox'tır) ama
    // App Store yayınında `APPLE_IAP` çevrilmezse İLK GERÇEK MÜŞTERİNİN
    // makbuzu doğrulanamaz — ve o günü hatırlatan hiçbir şey yoktu.
    process.env.APPLE_IAP = 'sandbox';
    process.env.APPLE_APP_ID = '1234567890';
    const r = checkAppleReadiness();
    expect(r.status).toBe('sandbox');
    expect(r.status).not.toBe('ok');
    expect(r.not).toMatch(/APPLE_IAP production/);
    // Ama bugün bir KUSUR değil — özeti degraded yapmaz.
    expect(r.ok).toBe(true);
  });

  it('PRODUCTION + tam yapılandırma → gerçekten `ok`', () => {
    delete process.env.APPLE_IAP;
    process.env.APPLE_APP_ID = '1234567890';
    const r = checkAppleReadiness();
    expect(r.status).toBe('ok');
    expect(r.not).toBeUndefined();
  });

  it('PRODUCTION + APPLE_APP_ID VAR → o kalem bulgu listesinde YOK', () => {
    delete process.env.APPLE_IAP;
    process.env.APPLE_APP_ID = '1234567890';
    const r = checkAppleReadiness();
    expect(r.eksikler ?? []).not.toContain('APPLE_APP_ID');
  });

  it('🔴 KONTROL DOĞRULAYICIYI KURMAZ — sağlık ucu yan etki üretmez', () => {
    const kaynak = fs.readFileSync(
      path.join(process.cwd(), 'src/features/health/health.servise.ts'),
      'utf-8',
    );
    const i = kaynak.indexOf('export function checkAppleReadiness');
    expect(i).toBeGreaterThan(-1);
    const govde = kaynak.slice(i, kaynak.indexOf('\n}', i));
    expect(govde).not.toMatch(/getVerifier|SignedDataVerifier|verifyAndDecode/);
  });

  it('🔴 `/health` SÖZLEŞMESİ: apple ayağı `status`u düşürür ama 200 KALIR', () => {
    const c = fs.readFileSync(CONTROLLER, 'utf-8');
    // Ayak yanıtta:
    expect(c).toMatch(/apple:\s*apple\.status === 'ok'/);
    // Üst status'a katılıyor:
    expect(c).toMatch(/!appleOk/);
    // Ama HTTP kodunu BELİRLEYEN ifadeye GİRMİYOR (200/503 yalnız altyapıya bağlı):
    const httpSatiri = c.match(/res\.status\(([^)]*)\)/);
    expect(httpSatiri).not.toBeNull();
    expect(httpSatiri![1]).toBe('allOk ? 200 : 503');
    expect(httpSatiri![1]).not.toMatch(/apple/);
  });

  it('🔴 BULGU ADIYLA BASILIR — "issues" tek başına müdahale ettirmez', () => {
    const c = fs.readFileSync(CONTROLLER, 'utf-8');
    expect(c).toMatch(/eksikler:\s*apple\.eksikler/);
  });
});
