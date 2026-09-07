/**
 * ZORLA-GÜNCELLEME SÜRÜM DİLBİLGİSİ (2026-09-07 · PK-guvenlik-02'nin AÇIK YARISI)
 *
 * ═══ KAPATILAN SESSİZ KAYIP ══════════════════════════════════════════════
 * `minVersion` sahadaki bozuk bir build'i durduracak TEK koldur. Zincirin iOS
 * yarısı 2026-08-22'de bağlandı — ve `SemanticVersion` bilerek FAIL-OPEN'dır:
 * ayrıştıramadığı değerde kapıyı AÇIK bırakır. Sunucu yarısı ise her şeyi
 * kabul ediyordu (`z.string().min(1)`). İkisi birleşince:
 *
 *   PUT /app-info/IOS { "minVersion": "1.2.3-beta" }  → 200 OK
 *   iOS SemanticVersion.components("1.2.3-beta")      → nil
 *   ⇒ kol KURULU GÖRÜNÜR, ÖLÜDÜR — ve yalnız ihtiyaç duyulduğu gün, bozuk
 *     build zaten sahadayken fark edilirdi.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 Sunucunun kabul ettiği HER dizeyi iOS ayrıştırabilir (alt küme kuralı).
 * 2. 🔴 iOS'un ayrıştıramadığı dizeler yazma yolunda REDDEDİLİR (4 şemanın
 *       DÖRDÜNDE de — create/update × request/command).
 * 3. 🔴 Ret mesajı sebebi söyler ("silently fail open"), yalnız "invalid" değil.
 * 4. 🔴 OKUMA yolunda ölü bir satır ALARM basar — yazma kapısı geçmiş satırı
 *       düzeltmez ([[feedback_canlida_kurulu_calisti_degil]]).
 * 5. 🔴 iOS'un kuralı DEĞİŞİRSE bu süit kırılır: ayna, Swift KAYNAĞINDAN
 *       okunur ([[feedback_ikiz_ekran]] — tek yerde kapatılan kusur ikizinde yaşar).
 *
 * ⚠ VAKUM KAPISI: §1 ve §5 boş kümede de doğru olurdu. O yüzden her iki sınav
 *   da ÖNCE örneklem sayısını iddia eder — 0 vaka bir başarı değil bir körlüktür
 *   ([[feedback_vakum_basari]]).
 */
import fs from 'fs';
import path from 'path';
import os from 'os';
import { surumAyristirilabilir, SURUM_HATASI } from '../../src/features/app/semver';
import {
  createAppInfoRequestSchema,
  createAppInfoCommandSchema,
  updateAppInfoRequestSchema,
  updateAppInfoCommandSchema,
} from '../../src/features/app/app.schema';

/** iOS `SemanticVersion.components` kuralının TypeScript ikizi — Swift'ten birebir. */
const iosAyristirir = (raw: string): boolean => {
  if (raw.length === 0) return false;
  const parcalar = raw.split('.'); // omittingEmptySubsequences: false
  if (parcalar.length === 0 || parcalar.length > 3) return false;
  for (const p of parcalar) {
    // Swift `Int(_:)`: isteğe bağlı +/- işareti, sonrası YALNIZ rakam, boş değil.
    if (!/^[+-]?\d+$/.test(p)) return false;
    if (Number(p) < 0) return false; // `n >= 0` koşulu
  }
  return true;
};

/** Sunucunun kabul ETMESİ gereken örnekler. */
const GECERLI = ['1.0.0', '0.0.1', '1.2', '2', '1.10.0', '12.34.56', '999999999.0.0'];

/**
 * iOS'un AYRIŞTIRAMADIĞI dizeler — sunucu bunları geçirirse kol SESSİZCE ÖLÜR.
 * Bu listenin her üyesi §2'de önce `iosAyristirir` ile SINANIR: liste tahmine
 * değil ölçüme dayanır ([[feedback_ham_sayi_yaniltir]]).
 */
const IOS_OLU = [
  '',
  'latest',
  'v1.2.0',
  '1.2.3-beta',
  '1.2.3.4',
  '-1.0.0',
  '1..2',
  '1.2.',
  '.1.2',
  '1.2.0 ',
  ' 1.2.0',
  '1.2.0\n',
  'abc',
  '1.2.0+build',
  '1_2_0',
  'NaN',
  '1.2.0;DROP',
  '١.٢.٠',
  '1.2.0\t',
  '1,2,0',
  '1.2.0.0.0',
];

/**
 * iOS'un AYRIŞTIRDIĞI ama sunucunun kasten reddettiği dizeler. Bu yön
 * GÜVENLİDİR: operatöre "başka yaz" der, kolu öldürmez. Tersi olsaydı sessiz
 * ölüm doğardı — bu yüzden ikisi AYRI listedir ve §0 kesişimlerini yasaklar.
 */
const SUNUCU_DAHA_DAR = ['+1.2.3', '9999999999.0.0', '00000000000.0.0'];

describe('minVersion dilbilgisi — kol ÖLÜ doğmaz', () => {
  it('§0 · örneklem BÖLÜMLENMİŞ — aynı dize iki kutuda olamaz', () => {
    // Bu sınav bu dosyada İKİ KEZ yaptığım hatayı imkânsızlaştırır: sunucunun
    // dar olduğu bir vakayı "iOS ölü" kutusuna koymak.
    const kesisim = IOS_OLU.filter(v => SUNUCU_DAHA_DAR.includes(v));
    expect(kesisim).toEqual([]);
    const gecerliKirli = GECERLI.filter(v => IOS_OLU.includes(v) || SUNUCU_DAHA_DAR.includes(v));
    expect(gecerliKirli).toEqual([]);
    expect(new Set(IOS_OLU).size).toBe(IOS_OLU.length); // yineleme yok
  });

  it('§1 · sunucunun kabul ettiği HER dize iOS tarafından da ayrıştırılır', () => {
    // vakum kapısı: örneklem gerçekten dolu mu
    expect(GECERLI.length).toBeGreaterThanOrEqual(7);

    const kabul = GECERLI.filter(surumAyristirilabilir);
    expect(kabul).toEqual(GECERLI); // hepsi kabul edilmeli

    const iosReddettikleri = kabul.filter(v => !iosAyristirir(v));
    expect(iosReddettikleri).toEqual([]); // ALT KÜME kuralı
  });

  it('§1b · iOS ayrıştırsa bile daha dar olmak SERBEST, tersi DEĞİL', () => {
    // "+1.2.3": Swift `Int("+1") == 1` olduğu için iOS AYRIŞTIRIR, sunucu reddeder.
    // Bu yön güvenlidir: operatöre "başka yaz" der, kolu öldürmez.
    expect(SUNUCU_DAHA_DAR.length).toBeGreaterThanOrEqual(3); // vakum
    for (const v of SUNUCU_DAHA_DAR) {
      expect(iosAyristirir(v)).toBe(true); // iOS ayrıştırır…
      expect(surumAyristirilabilir(v)).toBe(false); // …sunucu yine de reddeder
    }
  });

  it('§2 · iOS ayrıştıramayan hiçbir dize DÖRT şemanın hiçbirinden geçmez', () => {
    expect(IOS_OLU.length).toBeGreaterThanOrEqual(15);

    for (const kotu of IOS_OLU) {
      expect(iosAyristirir(kotu)).toBe(false); // önce: bu gerçekten ölü mü
      expect(surumAyristirilabilir(kotu)).toBe(false);

      expect(
        createAppInfoRequestSchema.safeParse({
          body: { platform: 'IOS', minVersion: kotu, currentVersion: '1.0.0' },
        }).success,
      ).toBe(false);

      expect(
        createAppInfoCommandSchema.safeParse({
          platform: 'IOS',
          minVersion: kotu,
          currentVersion: '1.0.0',
        }).success,
      ).toBe(false);

      expect(
        updateAppInfoRequestSchema.safeParse({
          params: { platform: 'IOS' },
          body: { minVersion: kotu },
        }).success,
      ).toBe(false);

      expect(
        updateAppInfoCommandSchema.safeParse({ platform: 'IOS', minVersion: kotu }).success,
      ).toBe(false);
    }
  });

  it('§2b · currentVersion DÖRT şemanın DÖRDÜNDE de korunur', () => {
    // ⚠ Bu sınav önce YALNIZ `*CommandSchema`ları ölçüyordu ve bir mutasyon
    // (`createAppInfoRequestSchema`ın alanını sök) YEŞİL geçti: HTTP gövdesi
    // — asıl saldırı yüzeyi — sınavsızdı. Dört kapı da ayrı ayrı sınanır.
    const kotu = 'latest';
    expect(surumAyristirilabilir(kotu)).toBe(false); // vakum: gerçekten ölü mü

    expect(
      createAppInfoRequestSchema.safeParse({
        body: { platform: 'IOS', minVersion: '1.0.0', currentVersion: kotu },
      }).success,
    ).toBe(false);
    expect(
      createAppInfoCommandSchema.safeParse({
        platform: 'IOS',
        minVersion: '1.0.0',
        currentVersion: kotu,
      }).success,
    ).toBe(false);
    expect(
      updateAppInfoRequestSchema.safeParse({
        params: { platform: 'IOS' },
        body: { currentVersion: kotu },
      }).success,
    ).toBe(false);
    expect(
      updateAppInfoCommandSchema.safeParse({
        platform: 'IOS',
        currentVersion: '1.2.3-beta',
      }).success,
    ).toBe(false);
  });

  it('§2c · geçerli sürüm GEÇER — kapı her şeyi reddetmiyor (vakum)', () => {
    expect(
      createAppInfoCommandSchema.safeParse({
        platform: 'IOS',
        minVersion: '1.2.0',
        currentVersion: '1.2.0',
      }).success,
    ).toBe(true);
    // update'te alan hiç gönderilmemişse geçerli (opsiyonel)
    expect(updateAppInfoCommandSchema.safeParse({ platform: 'IOS' }).success).toBe(true);
  });

  it('§3 · ret mesajı SEBEBİ söyler, yalnız "invalid" demez', () => {
    const r = createAppInfoCommandSchema.safeParse({
      platform: 'IOS',
      minVersion: 'latest',
      currentVersion: '1.0.0',
    });
    expect(r.success).toBe(false);
    const mesajlar = r.success ? [] : r.error.issues.map(i => i.message).join(' | ');
    expect(mesajlar).toContain('silently fail open');
    expect(SURUM_HATASI).toContain('force-update');
  });

  it('§4 · OKUMA yolu ölü satırda alarm basar (geçmiş satır düzelmez)', () => {
    const kaynak = fs.readFileSync(
      path.join(__dirname, '../../src/features/app/app.service.ts'),
      'utf8',
    );
    // Yorum kodu taklit eder ([[feedback_yorum_kodu_taklit_eder]]) — yorumları at.
    const kod = kaynak
      .split('\n')
      .filter(l => !l.trimStart().startsWith('//') && !l.trimStart().startsWith('*'))
      .join('\n');
    expect(kod).toContain('appInfo.minVersion.olu');
    expect(kod).toMatch(/if \(!surumAyristirilabilir\(result\.minVersion\)\)/);
    expect(kod).toMatch(/logger\.error\('appInfo\.minVersion\.olu'/);
    // FIRLATMAMALI: alarm oyunu kapatmaz
    const bas = kod.indexOf('if (!surumAyristirilabilir(result.minVersion))');
    const son = kod.indexOf("logger.info('appInfo.getByPlatform.success'", bas);
    expect(bas).toBeGreaterThan(-1);
    expect(son).toBeGreaterThan(bas); // vakum: pencere gerçekten kuruldu
    const blok = kod.slice(bas, son);
    expect(blok.length).toBeGreaterThan(80);
    expect(blok).not.toContain('throw');
  });

  it('§6 · SEED de aynı dilbilgisine uyar (üçüncü yazma yolu)', () => {
    // `seedAppInfo` şemayı ATLAR — doğrudan Prisma'ya yazar. Yazma kapısı
    // route ve service'i kapatır, seed'i KAPATMAZ; bir seed düzenlemesi
    // kolu sessizce öldürebilirdi. Kaynak okunur, literaller ölçülür.
    const seed = fs.readFileSync(path.join(__dirname, '../../src/seed/start.ts'), 'utf8');
    const bas = seed.indexOf('async function seedAppInfo()');
    expect(bas).toBeGreaterThan(-1);
    const govde = seed.slice(bas, bas + 1200);

    const surumler = [...govde.matchAll(/(?:minVersion|currentVersion):\s*'([^']*)'/g)].map(
      m => m[1],
    );
    // VAKUM: 0 literal bir başarı değil, ayıklayıcının kırıldığının işaretidir.
    expect(surumler.length).toBeGreaterThanOrEqual(6); // 3 platform × 2 alan

    const olu = surumler.filter(v => !surumAyristirilabilir(v));
    expect(olu).toEqual([]);
  });

  it('§5 · iOS kuralı DEĞİŞİRSE bu süit kırılır (ikiz ekran nöbeti)', () => {
    const swift = [
      path.join(
        os.homedir(),
        'Documents/CryptoHighwayIOS/CryptoHighway/ViewModel/AppInfoViewModel.swift',
      ),
    ].find(fs.existsSync);

    if (!swift) {
      // iOS deposu yoksa sınav KÖRDÜR — sessizce geçmez, açıkça söyler.
      throw new Error(
        'iOS deposu bulunamadı: ikiz nöbeti KOŞMADI. Bu bir başarı değil bir körlüktür.',
      );
    }
    const s = fs.readFileSync(swift, 'utf8');
    const govde = s.slice(
      s.indexOf('enum SemanticVersion'),
      s.indexOf('final class AppInfoViewModel'),
    );
    expect(govde.length).toBeGreaterThan(200); // vakum: gövde gerçekten bulundu

    // Aynanın DAYANDIĞI üç kısıt — biri kalkarsa ayna yalan söyler.
    expect(govde).toContain('parcalar.count <= 3');
    expect(govde).toContain('n >= 0');
    expect(govde).toContain('!raw.isEmpty');
    expect(govde).toContain('omittingEmptySubsequences: false');
    // Ve kapının TEK karar noktası hâlâ bu enum'a bağlı olmalı
    expect(s).toContain('SemanticVersion.isBelow(localAppVersion, appInfo?.minVersion)');
  });
});
