/**
 * PAZARLAMA RIZASI — karar bir yerde verilip başka yerde geçersiz kılınıyordu.
 *
 * ═══ KUSUR (2026-08-22) ══════════════════════════════════════════════════
 * 2026-08-21'de `preference.service.ts` `MARKETING`i varsayılan konulardan
 * ÇIKARDI. Gerekçesi dosyasında yazılı: KVKK/İYS pazarlama iletisi için
 * **açık rıza** ister; varsayılan açık olması "opt-out" modelidir ve Türkiye
 * mevzuatında geçerli bir rıza sayılmaz. Prod'da 41/41 kullanıcıda açıktı ve
 * hiçbiri seçmemişti.
 *
 * 🔴 AMA DÜZELTME ETKİSİZDİ. O liste yalnız *"kullanıcının kayıtlı tercihi
 * YOKKEN"* okunuyor. `user.service.ts` ise hesap yaratırken listeyi ELLE
 * yazıyordu ve o listede `MARKETING` VARDI:
 *
 *     allowedTopics: [SYSTEM, MARKETPLACE, TRADE, MARKETING, SOCIAL]
 *
 * Yani kayıt anında açık bir tercih satırı doğuyor, varsayılan dalı hiç
 * çalışmıyor ve karardan SONRA doğan her kullanıcı da pazarlamaya açık
 * oluyordu — yine hiçbiri seçmeden. Bir karar, iki dosya arasında sessizce
 * ölmüştü.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ═════════════════════════════════════════════════
 * 1. 🔴 Yeni doğan hesabın izin listesinde `MARKETING` BULUNMAZ.
 * 2. 🔴 Liste TEK KAYNAKTAN gelir (`DEFAULT_ALLOWED_TOPICS`) — ikinci bir
 *    kopya yazılırsa aynı sapma geri döner ([[feedback-ikiz-ekran]]).
 * 3. 🔴 Ürünün KENDİ işleyişine ait konular (işlem · pazar yeri · sistem)
 *    KAPANMAZ — bunlar hizmetin sunulması için gerekli, pazarlama değil.
 *    Rızayı düzeltmek adına bildirimleri topluca kısmak ayrı bir zarardır.
 *
 * ⚠ KAPSAM: bu test YENİ doğan hesabı denetler. Mevcut 41 kullanıcının
 * satırlarına DOKUNULMADI — toplu değişiklik bir PROD VERİ kararıdır ve
 * Reader'ın kalemidir (`preference.service.ts` başlığında da böyle yazılı).
 */
import { NotificationTopic } from '@prisma/client';
import { DEFAULT_ALLOWED_TOPICS } from '../../src/features/notification/preference/preference.service';
import fs from 'fs';
import path from 'path';

const USER_SERVICE = path.join(__dirname, '../../src/features/user/user.service.ts');

describe('pazarlama rızası — tek kaynak', () => {
  it('🔴 VAKUM KORUMASI: liste gerçekten dolu ve okunabiliyor', () => {
    // Bu olmadan sonraki iddia yalancıdır: liste BOŞ olsaydı "MARKETING yok"
    // da geçerdi ve bütün bildirimler sessizce kapanmış olurdu.
    expect(Array.isArray(DEFAULT_ALLOWED_TOPICS)).toBe(true);
    expect(DEFAULT_ALLOWED_TOPICS.length).toBeGreaterThanOrEqual(4);
  });

  it('🔴 varsayılan izinlerde MARKETING YOK (KVKK/İYS açık rıza)', () => {
    expect(DEFAULT_ALLOWED_TOPICS).not.toContain(NotificationTopic.MARKETING);
  });

  it('🔴 ürünün kendi işleyişine ait konular KAPANMADI', () => {
    // Rızayı düzeltmek adına hizmet bildirimlerini kısmak ayrı bir zarardır.
    for (const t of [
      NotificationTopic.SYSTEM,
      NotificationTopic.MARKETPLACE,
      NotificationTopic.TRADE,
    ]) {
      expect(DEFAULT_ALLOWED_TOPICS).toContain(t);
    }
  });

  it('🔴 VERİTABANI DEFAULT\'u da MARKETING taşımaz — dördüncü kopya', async () => {
    // 🔴 BU TEST İLK YAZIMDA YOKTU VE DÜZELTME EKSİK KALDI.
    // Karar üç yerde uygulandı sanılıyordu; dördüncü kopya DDL katmanındaydı:
    // kolonun kendi DEFAULT'u hâlâ MARKETING taşıyordu (canlı DB'ye soruldu,
    // doğrulandı). `allowedTopics` YAZMAYAN her INSERT izni kendiliğinden
    // açıyordu — ve böyle bir yol var: `seedUserNotificationPreferences`.
    //
    // "Tek kaynağa bağlandı" demek, kaynağın DDL'i de kapsadığı anlamına
    // gelmez. Uygulama kodu ile şema DEFAULT'u AYRI iki karar noktasıdır.
    const prisma = (await import('../../src/core/config/db')).default;
    const r = await prisma.$queryRawUnsafe<Array<{ column_default: string | null }>>(
      `SELECT column_default FROM information_schema.columns
       WHERE table_name = 'UserNotificationPreference' AND column_name = 'allowedTopics'`,
    );
    // VAKUM: kolon bulunamazsa "MARKETING yok" da geçerdi.
    expect(r.length).toBe(1);
    const d = r[0].column_default ?? '';
    expect(d.length).toBeGreaterThan(0);

    expect(d).not.toContain('MARKETING');
    // Ve hizmet konuları KAPANMADI — rızayı düzeltmek adına onları kısmak
    // ayrı bir zarardır.
    for (const t of ['SYSTEM', 'MARKETPLACE', 'TRADE']) expect(d).toContain(t);

    // 🔴 İKİ KATMAN SAPMASIN. Kod default'u (`DEFAULT_ALLOWED_TOPICS`) ve DDL
    // default'u AYRI iki karar noktası: biri `createUser` yolunu, diğeri
    // `allowedTopics` yazmayan her INSERT'i yönetiyor. Bugün ikisi eşit;
    // biri değişip diğeri değişmezse aynı sessiz sapma sınıfı geri döner.
    const ddlKonulari = [...d.matchAll(/'([A-Z_]+)'::/g)].map(m => m[1]).sort();
    expect(ddlKonulari).toEqual([...DEFAULT_ALLOWED_TOPICS].sort());
  }, 60000);

  it('🔴 hesap yaratma yolu ELLE liste yazmaz — tek kaynağı ithal eder', () => {
    // Kusurun asıl şekli buydu: karar doğru yerde verildi, başka yerde
    // elle yazılmış bir kopya onu geçersiz kıldı. Sembolle çapalanır,
    // satır numarasıyla değil ([[feedback-satir-referansi-curur]]).
    const src = fs.readFileSync(USER_SERVICE, 'utf-8');
    const yorumsuz = src
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .map(l => {
        const i = l.indexOf('//');
        return i < 0 ? l : l.slice(0, i);
      })
      .join('\n');

    // VAKUM: dosya gerçekten okundu ve ilgili çağrıyı içeriyor mu?
    expect(yorumsuz).toContain('createOrUpdateUserNotificationPreference');

    expect(yorumsuz).toContain('allowedTopics: DEFAULT_ALLOWED_TOPICS');
    expect(yorumsuz).not.toContain('NotificationTopic.MARKETING');
  });
});
