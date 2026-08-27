/**
 * API ANAHTARI HIZ SINIRI — alan VARDI, KİMSE OKUMUYORDU (2026-08-27)
 *
 * ═══ KAPATILAN KUSUR ════════════════════════════════════════════════════
 * `ApiKey.rateLimitPerMin` şemada duruyor, yönetim ucundan yazılabiliyor ve
 * `validateApiKey` içinde HİÇ OKUNMUYORDU (ölçüldü: 0 isabet). Sınır bir
 * NİYET BEYANIYDI — operatör bir sayı giriyor, sistem uygulamıyor, kimse
 * fark etmiyor.
 *
 * 🔴 Ve bu P1X BASAN bir uçta. Miktar `usdMultiplier` ile üstten sınırlı
 * (FAZ-0, `max(10)`) ama FREKANS sınırsızdı: küçük ödülü çok kez almak,
 * büyük ödülü bir kez almakla aynı kapıya çıkar.
 *
 * ⚠ TEST ZAMANI DIŞARIDAN VERİR (`simdiMs`). `Date.now()`a bağlı bir test,
 * dakika sınırında kendiliğinden kırılır ve kararsızlık gerçek bir bulguyu
 * gizler ([[feedback_flaky_test_is_signal]]).
 */
import {
  hizSiniriUygula,
  yedekSayaciTemizle,
  type PaylasikSayac,
} from '../../src/features/photon/photon.ratelimit';

/**
 * 🔴 SAHTE PAYLAŞIK SAYAÇ — ve varlık sebebi bir ÖLÇÜM KUSURU.
 *
 * İlk yazımda testler doğrudan `hizSiniriUygula`yı çağırıyordu ve TEST
 * ORTAMINDA REDIS KAPALI olduğu için hepsi `catch`e düşüp YEDEK sayacı
 * ölçüyordu (ölçüldü: `kaynak = 'surec'`). Yani PROD'da çalışan yol —
 * Redis dalı — SIFIR kapsamdaydı; iki mutasyon o yüzden yeşil kaldı.
 *
 * Sahte sayaç o dalı Redis olmadan koşturur. Ve `patlasin` bayrağı, YEDEK
 * dalını da BİLEREK sınamayı mümkün kılar — iki yol da ölçülür.
 */
function sahteSayac(): PaylasikSayac & {
  patlasin: boolean;
  kutu: Map<string, number>;
  ttlCagrisi: number;
} {
  const kutu = new Map<string, number>();
  const s = {
    patlasin: false,
    kutu,
    /// TTL kaç kez kuruldu — her artışta kurulursa pencere SONSUZA uzar.
    ttlCagrisi: 0,
    async artir(anahtar: string) {
      if (s.patlasin) throw new Error('sayac down');
      const yeni = (kutu.get(anahtar) ?? 0) + 1;
      kutu.set(anahtar, yeni);
      return yeni;
    },
    async sureVer() {
      if (s.patlasin) throw new Error('sayac down');
      s.ttlCagrisi += 1;
    },
  };
  return s;
}

const T0 = 1_700_000_000_000; // sabit an — pencere = floor(T0/60000)

let sayac: ReturnType<typeof sahteSayac>;

beforeEach(() => {
  yedekSayaciTemizle();
  sayac = sahteSayac();
});

describe('api anahtarı hız sınırı', () => {
  it('🔴 VAKUM: sınır 0 iken HİÇBİR ŞEY engellenmez — mevcut anahtarlar kırılmaz', async () => {
    for (let i = 0; i < 50; i++) {
      const r = await hizSiniriUygula('k-sinirsiz', 0, T0, sayac);
      expect(r.izin).toBe(true);
      expect(r.kaynak).toBe('sinirsiz');
    }
  });

  it('🔴 SINIR UYGULANIR — N geçer, N+1 REDDEDİLİR', async () => {
    const LIMIT = 3;
    for (let i = 1; i <= LIMIT; i++) {
      const r = await hizSiniriUygula('k-limit', LIMIT, T0, sayac);
      expect(r.izin).toBe(true);
    }
    const asan = await hizSiniriUygula('k-limit', LIMIT, T0, sayac);
    expect(asan.izin).toBe(false);
    expect(asan.kalan).toBe(0);
  });

  it('🔴 PENCERE DÖNÜNCE SIFIRLANIR — ceza kalıcı değil', async () => {
    const LIMIT = 2;
    await hizSiniriUygula('k-pencere', LIMIT, T0, sayac);
    await hizSiniriUygula('k-pencere', LIMIT, T0, sayac);
    expect((await hizSiniriUygula('k-pencere', LIMIT, T0, sayac)).izin).toBe(false);

    // Bir dakika sonra: yeni pencere, temiz sayfa.
    const sonraki = T0 + 60_000;
    expect((await hizSiniriUygula('k-pencere', LIMIT, sonraki, sayac)).izin).toBe(true);
  });

  it('🔴 ANAHTARLAR BİRBİRİNİ ETKİLEMEZ — biri diğerini susturamaz', async () => {
    const LIMIT = 2;
    await hizSiniriUygula('k-limit', LIMIT, T0, sayac);
    await hizSiniriUygula('k-limit', LIMIT, T0, sayac);
    expect((await hizSiniriUygula('k-limit', LIMIT, T0, sayac)).izin).toBe(false);
    // Başka anahtar HÂLÂ geçer.
    expect((await hizSiniriUygula('k-pencere', LIMIT, T0, sayac)).izin).toBe(true);
  });

  it('🔴 TESTLER PAYLAŞIK YOLU ÖLÇÜYOR — yedeğe düşerse iddia BOŞLUKTA doğrulanır', async () => {
    // Bu testin varlık sebebi: ilk yazımda tüm süit YEDEK yolu ölçüyordu
    // ve prod'da çalışan Redis dalı SIFIR kapsamdaydı. Kaynak ÇİVİLENİR ki
    // bir gün sessizce kaymasın.
    const r = await hizSiniriUygula('k-limit', 5, T0, sayac);
    expect(r.kaynak).toBe('redis');
    expect(sayac.kutu.size).toBeGreaterThan(0);
  });

  it('🔴 PAYLAŞIK SAYAÇ DÜŞERSE YEDEĞE DÜŞER — sınır KALKMAZ, instansa iner', async () => {
    const LIMIT = 2;
    sayac.patlasin = true;
    const a = await hizSiniriUygula('k-yedek', LIMIT, T0, sayac);
    expect(a.izin).toBe(true);
    expect(a.kaynak).toBe('surec'); // degradasyon GÖRÜNÜR
    await hizSiniriUygula('k-yedek', LIMIT, T0, sayac);
    // ⚠ ASIL İDDİA: sınır kesinti sırasında da UYGULANIR.
    expect((await hizSiniriUygula('k-yedek', LIMIT, T0, sayac)).izin).toBe(false);
  });

  it('🔴 TTL YALNIZ İLK ARTIŞTA KURULUR — yoksa pencere SONSUZA uzar', async () => {
    // Her artışta TTL kurmak, sürekli istek gelen bir anahtarın penceresini
    // hiç bitmeyecek hâle getirir: sayaç asla sıfırlanmaz ve anahtar KALICI
    // olarak engellenir. Sessiz ve geri dönüşsüz.
    const LIMIT = 10;
    for (let i = 0; i < 5; i++) {
      await hizSiniriUygula('k-ttl', LIMIT, T0, sayac);
    }
    expect(sayac.ttlCagrisi).toBe(1);
  });

  it('🔴 MIDDLEWARE GERÇEKTEN ÇAĞIRIYOR — modül var ama çağrılmıyorsa yok demektir', () => {
    // [[feedback_vakum_basari]]: doğru çalışan ama KİMSENİN ÇAĞIRMADIĞI bir
    // modül, hiç yazılmamış bir modülle aynı şeyi yapar — ve testi yeşil kalır.
    const govde = require('fs').readFileSync(
      require('path').join(__dirname, '../../src/features/photon/photon.middleware.ts'),
      'utf8',
    ) as string;
    expect(govde).toContain('hizSiniriUygula');
    expect(govde).toMatch(/const hiz = await hizSiniriUygula\(apiKey\.id, apiKey\.rateLimitPerMin\)/);
    expect(govde).toMatch(/if \(!hiz\.izin\)/);
    expect(govde).toContain('429');
    // ⚠ SIRA: scope denetiminden SONRA olmalı — yetkisiz istek sayaca girmemeli.
    const scopeIdx = govde.indexOf('hasAllScopes');
    const hizIdx = govde.indexOf('hizSiniriUygula(apiKey.id');
    expect(scopeIdx).toBeGreaterThan(0);
    expect(hizIdx).toBeGreaterThan(scopeIdx);
  });
});
