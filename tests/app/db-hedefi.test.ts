/**
 * DB HEDEFİ — kimlik bilgisi ASLA ekrana çıkmaz.
 *
 * 🔴 GERÇEK OLAY (2026-09-09): `scripts/perf-taban-oku.ts` prod tabanını
 * okurken ekrana bir PAROLA PARÇASI bastı. Fonksiyonun başlığı "kimlik
 * bilgisi ASLA basılmaz" diyordu; regex parolada `@` olduğunda ilk `@`'te
 * eşleşiyor ve parolanın kalanını "host" sanıyordu.
 *
 * ⚠ Bu süitte GERÇEK kimlik bilgisi YOKTUR — hepsi apaçık sahte dizelerdir.
 * Bir sızıntı testinin kendisi sızıntı kaynağı olamaz.
 */
import { dbHedefi } from '../../src/features/app/db-hedefi';

describe('dbHedefi · kimlik bilgisi sızmaz', () => {
  it('düz URL: host ve db okunur', () => {
    const h = dbHedefi('postgresql://kullanici:parola@db.ornek.test:5432/uygulama');
    expect(h.host).toBe('db.ornek.test');
    expect(h.db).toBe('uygulama');
    expect(h.yerel).toBe(false);
  });

  it('🔴 PAROLADA `@` VAR — host parolayı TAŞIMAZ (yakalanan kusur)', () => {
    const h = dbHedefi('postgresql://kullanici:sah@te.parola@db.ornek.test:5432/uygulama');
    expect(h.host).toBe('db.ornek.test');
    expect(h.host).not.toContain('parola');
    expect(h.host).not.toContain('@');
    expect(h.db).toBe('uygulama');
  });

  it('🔴 ÇIKTININ HİÇBİR ALANI kullanıcı adı ya da parola TAŞIMAZ', () => {
    const ham = 'postgresql://gizliKullanici:cokGizli@Parola123@sunucu.test:5432/veritabani?ssl=1';
    const h = dbHedefi(ham);
    for (const alan of [h.host, h.db]) {
      expect(alan).not.toContain('gizliKullanici');
      expect(alan).not.toContain('cokGizli');
      expect(alan).not.toContain('Parola123');
    }
    expect(h.host).toBe('sunucu.test');
    expect(h.db).toBe('veritabani');
  });

  it('yerel hedef TANINIR — taban yerelden okunamaz', () => {
    expect(dbHedefi('postgresql://u:p@localhost:5432/chw-test-tmp').yerel).toBe(true);
    expect(dbHedefi('postgresql://u:p@127.0.0.1:5432/chw-test-tmp').yerel).toBe(true);
  });

  // 🔴 BU İKİ VAKA MUTASYONLA DOĞDU. İlk yazımda tek bir "vakum" testi vardı
  // ve iddiası ŞUYDU: `expect(h.host === '(bilinmiyor)' || h.host.length > 0)`
  // — `A || B` ve B neredeyse HER ZAMAN doğru, yani iddia BOŞTU. Mutasyon
  // (`BILINMIYOR` yerine ham URL döndür) YEŞİL kaldı ve kusuru o gösterdi.
  // Ayrıca yedek yol (URL ayrıştırıcısı düştüğünde) hiçbir vakayla
  // ULAŞILMIYORDU ([[feedback_mutasyon_yesil_kalirsa]] · 3. sebep).
  it('🔴 VAKUM: ayrıştırılamayan girdi TAM OLARAK "(bilinmiyor)" döner', () => {
    for (const kotu of ['', 'saçma', 'postgresql://', 'u:p@yalnizca-userinfo']) {
      const h = dbHedefi(kotu);
      expect(h.host).toBe('(bilinmiyor)');
      expect(h.db).toBe('(bilinmiyor)');
      expect(h.yerel).toBe(false);
    }
  });

  it('🔴 YEDEK YOL: şemasız URL + parolada `@` — host yine doğru', () => {
    // `new URL()` şemasız girdide FIRLATIR; yedek yol devreye girer ve
    // userinfo'nun SON `@`'te bittiğini bilmek zorundadır.
    const h = dbHedefi('kullanici:sah@te@sunucu.test:5432/veritabani');
    expect(h.host).toBe('sunucu.test');
    expect(h.db).toBe('veritabani');
    expect(h.host).not.toContain('sah');
    expect(h.host).not.toContain('kullanici');
  });

  it('sorgu parametresi db adına SIZMAZ', () => {
    const h = dbHedefi('postgresql://u:p@sunucu.test:5432/veri?schema=public&x=1');
    expect(h.db).toBe('veri');
  });
});
