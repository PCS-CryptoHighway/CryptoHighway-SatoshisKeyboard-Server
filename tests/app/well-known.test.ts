/**
 * AASA NÖBETİ — `/.well-known/apple-app-site-association` (TR-06, 2026-08-22)
 *
 * ═══ NEYİ ÇİVİLİYOR ══════════════════════════════════════════════════════
 * Universal link'in ilk şartı TEK bir HTTP cevabıdır: Apple'ın `swcd`
 * servisi belgeyi ANONİM çeker; 200 + `application/json` + geçerli gövde
 * göremezse ilişkilendirme HİÇ kurulmaz ve bu SESSİZ bir başarısızlıktır —
 * uygulama çalışır, linkler çalışmaz, hiçbir yerde hata görünmez.
 *
 * Dört ayrı iddia çivileniyor:
 *   A. KİMLİK      — appID = <TeamID>.<bundleId>, ikisi de repodan; bundleId
 *                    deponun DİĞER Apple kaynağıyla AYRIŞMIYOR.
 *   B. ALLOWLIST   — yedi uygulama yolu eşleşiyor; /privacy · /terms ·
 *                    landing hunisi HİÇBİRİ eşleşmiyor (Apple Review o iki
 *                    sayfayı TARAYICIDA açar).
 *   C. SÖZLEŞME    — 200 · application/json · gövde JSON olarak ayrıştı.
 *   D. AUTH'SUZLUK — belge `app.use(authenticator)` katmanının ÖNÜNDE.
 *
 * ═══ D — İKİ DURUMLU MANDAL (neden böyle) ════════════════════════════════
 * `src/app.ts` bu dalgada HİÇBİR ajanın dosya listesinde DEĞİL (ölçüldü:
 * 18 kalemin hiçbirinde geçmiyor), yani mount bu turda LANDEMEZ. Nöbet bu
 * yüzden GERÇEK app üzerinden iki durumdan hangisinde olduğumuzu ÖLÇER:
 *
 *   DURUM A — mount YOK  → gerçek app 401 döndürmek ZORUNDA. Bu, raporlanan
 *             kusurun HÂLÂ AYNEN durduğunun kanıtıdır (teşhis bayat değil).
 *   DURUM B — mount VAR  → mount `app.use(authenticator)`DAN ÖNCE olmak ve
 *             uç token'sız 200 + tam belge döndürmek ZORUNDA.
 *
 * Mount düştüğü an nöbet kendiliğinden B'ye geçer ve ORADA SIKILAŞIR; kimse
 * bir satır test düzenlemek zorunda kalmaz. Yanlış mount (auth'ın ARKASINA)
 * B'de KIRMIZI yanar. Durum A'da konsola yüksek sesle uyarı basılır ki
 * "yeşil süit" boşluğu örtmesin.
 */
import fs from 'fs';
import path from 'path';
import express from 'express';
import request from 'supertest';
import gercekApp from '../../src/app';
import wellKnownRouter, {
  APPLE_APP_ID,
  APPLE_BUNDLE_ID,
  APPLE_TEAM_ID,
  TARAYICIDA_KALIR,
  UYGULAMA_YOLLARI,
  aasaBelgesi,
} from '../../src/features/app/well-known.route';

const AASA_YOLU = '/.well-known/apple-app-site-association';
const KOK_YOLU = '/apple-app-site-association';
const APP_TS = path.join(process.cwd(), 'src/app.ts');
const JWS_TS = path.join(process.cwd(), 'src/features/store-provider/apple.jws-verifier.ts');

/** Router'ı YALIN bir app'e takar — sözleşme (C) buradan ölçülür. */
const yalinApp = () => {
  const a = express();
  a.use('/', wellKnownRouter);
  return a;
};

/**
 * Apple `components` desenini eşleştirici. Semantik: `*` sıfır-veya-daha-fazla
 * karakter, `?` tam bir karakter, gerisi düz metin. Kendi aracımız olduğu için
 * AŞAĞIDA AYRICA VAKUM TESTİ var — yanlış bir eşleştirici "hiçbiri eşleşmiyor"
 * iddiasını bedavaya yeşil yapardı.
 */
const desenRegex = (desen: string): RegExp => {
  const govde = desen
    .split('')
    .map(c => {
      if (c === '*') return '.*';
      if (c === '?') return '.';
      return c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    })
    .join('');
  return new RegExp(`^${govde}$`);
};

const belge = aasaBelgesi();
const detay = belge.applinks.details[0];
const desenler = (detay?.components ?? []).map(c => c['/']);
const eslesiyor = (yol: string): boolean => desenler.some(d => desenRegex(d).test(yol));

/** Yorumları söker — `app.ts` yapısal okumaları için (emsal: lfa-only-mount.test.ts). */
const kodu_ayikla = (src: string): string =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      if (i < 0) return l;
      const once = l.slice(0, i);
      return (once.match(/"/g)?.length ?? 0) % 2 === 1 ? l : once;
    })
    .join('\n');

const appKodu = kodu_ayikla(fs.readFileSync(APP_TS, 'utf-8'));
/** `app.use(… wellKnownRouter)` satırının konumu; yoksa -1. */
const mountKonumu = (kod: string): number => {
  const satirlar = kod.split('\n');
  let ofset = 0;
  for (const satir of satirlar) {
    if (satir.includes('app.use(') && satir.includes('wellKnownRouter')) return ofset;
    ofset += satir.length + 1;
  }
  return -1;
};
const MOUNT_KONUMU = mountKonumu(appKodu);
const AUTH_KONUMU = appKodu.indexOf('app.use(authenticator)');
const MOUNTLU = MOUNT_KONUMU >= 0;

describe('AASA — 🔴 VAKUM: ölçülemeyeni "temiz" saymıyoruz', () => {
  it('belge gerçekten üretildi ve BOŞ DEĞİL', () => {
    // `aasaBelgesi()` bir gün `{}` döndürürse aşağıdaki "hiçbir tarayıcı yolu
    // eşleşmiyor" iddiası HİÇBİR ŞEY ölçmeden yeşil kalırdı — `all([])` tuzağı.
    expect(detay).toBeDefined();
    expect(desenler.length).toBeGreaterThan(0);
    expect(desenler.length).toBe(UYGULAMA_YOLLARI.length * 2);
  });

  it('eşleştirici ARACI kendi kendini kanıtlıyor', () => {
    expect(desenRegex('/lfa').test('/lfa')).toBe(true);
    expect(desenRegex('/lfa').test('/lfateşt')).toBe(false);
    expect(desenRegex('/lfa/*').test('/lfa/omegatsu')).toBe(true);
    expect(desenRegex('/lfa/*').test('/lfa')).toBe(false);
    expect(desenRegex('/lfa*').test('/lfarklı')).toBe(true); // ön-ek sızıntısı GERÇEK
    expect(desenRegex('/privacy').test('/terms')).toBe(false);
  });

  it('app.ts okundu (kısa/boş okuma her yapısal kuralı sessizce geçirir)', () => {
    expect(appKodu.length).toBeGreaterThan(3000);
    expect(AUTH_KONUMU).toBeGreaterThan(0);
  });
});

describe('AASA — A. KİMLİK (appID uydurulmadı)', () => {
  it('appID = <TeamID>.<bundleId> ve yer tutucu DEĞİL', () => {
    expect(APPLE_APP_ID).toBe(`${APPLE_TEAM_ID}.${APPLE_BUNDLE_ID}`);
    expect(detay?.appIDs).toEqual([APPLE_APP_ID]);
    // Apple Team ID biçimi: 10 karakter, büyük harf + rakam.
    expect(APPLE_TEAM_ID).toMatch(/^[A-Z0-9]{10}$/);
    // Yer tutucu kaçağı: "TEAMID", "XXXX", "YOUR_TEAM" gibi bir şey canlıya
    // çıkarsa Apple ilişkilendirmeyi kurmaz ve hata HİÇBİR YERDE görünmez.
    expect(APPLE_TEAM_ID).not.toMatch(/^(X{2,}|TEAM|YOUR|TODO)/i);
  });

  it('bundleId deponun DİĞER Apple kaynağıyla AYRIŞMIYOR', () => {
    // İKİZ SÖZLÜK ALARMI: bundle id bu depoda birden çok yerde yazılı.
    // StoreKit JWS doğrulayıcısı yanlış bundle'ı reddeder; AASA yanlış
    // bundle'la sessizce ölür. İkisi ayrışırsa biri MUTLAKA yanlıştır.
    const jws = fs.readFileSync(JWS_TS, 'utf-8');
    const m = jws.match(/const BUNDLE_ID\s*=\s*'([^']+)'/);
    // 🔴 VAKUM: regex tutmazsa "ölçüldü ve temiz" DEMİYORUZ — ölçülemedi diyoruz.
    expect(m === null ? 'ÖLÇÜLEMEDİ: apple.jws-verifier.ts SEMBOL BUNDLE_ID bulunamadı' : 'ok').toBe(
      'ok',
    );
    expect(m?.[1]).toBe(APPLE_BUNDLE_ID);
  });
});

describe('AASA — B. ALLOWLIST (sıra-bağımsız)', () => {
  it.each(UYGULAMA_YOLLARI)('%s uygulamaya açılıyor (tam yol + alt yol)', yol => {
    expect(eslesiyor(yol)).toBe(true);
    expect(eslesiyor(`${yol}/x1`)).toBe(true);
  });

  it.each(TARAYICIDA_KALIR)('%s TARAYICIDA kalıyor — hiçbir desenle eşleşmiyor', yol => {
    expect(eslesiyor(yol)).toBe(false);
  });

  it('`exclude` HİÇ KULLANILMIYOR — sıra semantiğine bağımlılık yok', () => {
    // Apple'ın components dizisinde "ilk mi son mu kazanır" belirsiz okunuyor.
    // Tek bir `exclude` girdisi yanlış sırada dururken /privacy uygulamaya
    // kaçabilir. Saf allowlist bu riski TANIMSIZ kılar.
    const ham = JSON.stringify(belge);
    expect(ham).not.toContain('exclude');
    // Alternation (`{a,b}`) eşleştiricimizin BİLMEDİĞİ bir sözdizimi; bir desene
    // girerse bu nöbet yanlış ölçmeye başlar (kural yeşil kalır, gerçek kayar).
    expect(desenler.filter(d => /[{}]/.test(d))).toEqual([]);
  });
});

describe('AASA — C. SÖZLEŞME (yalın app: uç kendi başına auth İSTEMİYOR)', () => {
  it.each([AASA_YOLU, KOK_YOLU])('%s → 200 · application/json · geçerli JSON', async yol => {
    const res = await request(yalinApp()).get(yol);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/json');
    // Gövde METİN olarak ayrıştırılıyor: supertest'in kendi parse'ı bir hatayı
    // örtebilir; Apple da ham baytı ayrıştırır, `res.body`yi değil.
    const govde = JSON.parse(res.text);
    expect(govde).toEqual(belge);
    expect(govde.applinks.details[0].appIDs[0]).toContain(APPLE_TEAM_ID);
  });

  it('uzantısız yol — `.json` uzantılı istek uçla EŞLEŞMEZ', () => {
    // Apple dosyayı UZANTISIZ ister. `.json`a cevap vermek yanlış bir alışkanlık
    // doğurur (yanlış URL'in çalıştığı sanılır) — bu yüzden bilerek yok.
    return request(yalinApp())
      .get(`${AASA_YOLU}.json`)
      .then(r => expect(r.status).toBe(404));
  });

  describe('MUTASYON — dedektörler kusur DURURKEN kırmızı yanıyor', () => {
    it('appID TeamID`siz kalırsa KİMLİK kuralı kırılır', () => {
      const bozuk = { ...belge, applinks: { details: [{ ...detay!, appIDs: [APPLE_BUNDLE_ID] }] } };
      expect(bozuk.applinks.details[0]?.appIDs).not.toEqual([APPLE_APP_ID]);
      expect(bozuk.applinks.details[0]?.appIDs?.[0]).not.toContain(APPLE_TEAM_ID);
    });

    it('/privacy allowlist`e sızarsa TARAYICI kuralı kırılır', () => {
      const bozukDesenler = [...desenler, '/privacy'];
      const bozukEslesiyor = (y: string) => bozukDesenler.some(d => desenRegex(d).test(y));
      expect(bozukEslesiyor('/privacy')).toBe(true); // ← kusurun canlı hâli
      expect(eslesiyor('/privacy')).toBe(false); // ← gerçek belge temiz
    });

    it('components boşalırsa ALLOWLIST kuralı kırılır (all([]) tuzağı)', () => {
      const bosEslesiyor = (y: string) => ([] as string[]).some(d => desenRegex(d).test(y));
      // Boş kümede "hiçbir tarayıcı yolu eşleşmiyor" HÂLÂ doğrudur — bu yüzden
      // yukarıdaki VAKUM testi desen SAYISINI ayrıca çiviliyor.
      expect(TARAYICIDA_KALIR.every(y => !bosEslesiyor(y))).toBe(true);
      expect(UYGULAMA_YOLLARI.some(y => bosEslesiyor(y))).toBe(false); // yakalayan kural bu
    });
  });
});

describe('AASA — D. AUTH`SUZLUK (gerçek app, iki durumlu mandal)', () => {
  it('🔴 DURUM RAPORU: mount VAR mı, YOK mu — ölçüldü', () => {
    if (!MOUNTLU) {
      // eslint-disable-next-line no-console
      console.warn(
        [
          '',
          '🔴 AASA MOUNT EKSİK — canlı /.well-known/apple-app-site-association HÂLÂ 401.',
          '   Universal link kurulamaz. src/app.ts`e İKİ SATIR gerekiyor:',
          "     import wellKnownRouter from './features/app/well-known.route';",
          "     app.use('/', wellKnownRouter);   // app.use(authenticator) SATIRINDAN ÖNCE",
          '',
        ].join('\n'),
      );
    }
    expect(typeof MOUNTLU).toBe('boolean');
  });

  if (MOUNTLU) {
    it('DURUM B — mount `app.use(authenticator)`DAN ÖNCE', () => {
      // Auth`ın ARKASINA mount edilirse dosya yine "var" olur ama Apple yine
      // 401 alır: var olmak anlamlı olmak değildir.
      expect(MOUNT_KONUMU).toBeLessThan(AUTH_KONUMU);
    });

    it.each([AASA_YOLU, KOK_YOLU])('DURUM B — %s token`SIZ 200 + tam belge', async yol => {
      const res = await request(gercekApp).get(yol);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('application/json');
      expect(JSON.parse(res.text)).toEqual(belge);
    });
  } else {
    it('DURUM A — kusur AYNEN duruyor: gerçek app token`sız 401 veriyor', async () => {
      // Teşhisin BAYAT OLMADIĞININ kanıtı. Mount düşünce bu blok kendiliğinden
      // devre dışı kalır ve yukarıdaki DURUM B blokları devreye girer.
      //
      // ⚠ BU İDDİA AYNI ZAMANDA AD DİSİPLİNİDİR: uç başka bir adla mount
      // edilirse (dedektör `wellKnownRouter` arar) durum A'da kalırız ama
      // cevap 200 olur ve BU TEST KIRMIZI YANAR. Yani "sessizce yanlış ad"
      // mümkün değil — yeşil kalmanın tek yolu kanonik adla mount etmektir.
      const res = await request(gercekApp).get(AASA_YOLU);
      expect(res.status).toBe(401);
    });
  }

  /**
   * MUTASYON — DURUM B kuralı BUGÜNDEN kanıtlı.
   *
   * `src/app.ts` bu dalgada hiçbir ajanın dosyası değil, elle bozup geri koymak
   * başka bir dalganın yazdığını ezerdi (emsal: lfa-only-mount.test.ts aynı
   * gerekçeyi kaydetmiş). Bu yüzden mutasyon KALICI ve DOSYANIN İÇİNDE:
   * gerçek kaynaktan sentetik iki kopya türetilir — mount auth'tan ÖNCE ve
   * mount auth'tan SONRA — ve sıralama kuralının ilkini geçirip ikincisini
   * KESTİĞİ her koşuda yeniden gösterilir. Aksi hâlde DURUM B blokları mount
   * düşene kadar HİÇ ÇALIŞMAYAN, dolayısıyla hiç kanıtlanmamış ölü koddu.
   */
  describe('MUTASYON — sıralama kuralı ölü değil', () => {
    const MOUNT_SATIRI = "app.use('/', wellKnownRouter);";
    const AUTH_SATIRI = 'app.use(authenticator)';

    const sentetikMount = (kod: string, authtanOnce: boolean): string => {
      const i = kod.indexOf(AUTH_SATIRI);
      if (i < 0) throw new Error('MUTASYON KURULAMADI: app.use(authenticator) bulunamadı');
      const kesim = authtanOnce ? i : i + AUTH_SATIRI.length + 1;
      return `${kod.slice(0, kesim)}\n${MOUNT_SATIRI}\n${kod.slice(kesim)}`;
    };

    // 🔴 BU BLOK 2026-08-22'DE GÜNCELLENDİ — VE SEBEBİ KAYDA DEĞER.
    // Test yazıldığında mount HENÜZ YOKTU; o yüzden vakum çapası
    // `expect(MOUNT_KONUMU).toBe(-1)` — yani "bugün mount YOK" — diye
    // çivilenmişti. Mount inince test KIRILDI. Bu bir kusur değil, testin
    // işini yapmasıydı: çapa artık gerçeği yansıtmıyordu.
    //
    // ⚠ Ders: bir testin vakum çapası, o günün DURUMUNU değil DEDEKTÖRÜN
    // ÇALIŞTIĞINI kanıtlamalı. Duruma çapalanan test, durum düzelince
    // yalancı kırmızı verir ve düzeltmeyi cezalandırır.
    // Çapa artık sentetik "mount YOK" metnine bağlı — gerçek kaynağın
    // bugünkü hâline değil.

    it('🔴 VAKUM: dedektör mount YOKKEN -1 diyor (sentetik, duruma çapasız)', () => {
      const mountsuz = appKodu.split('\n').filter(l => !l.includes(MOUNT_SATIRI)).join('\n');
      expect(mountsuz).not.toContain(MOUNT_SATIRI); // mutasyon gerçekten kuruldu
      expect(mountKonumu(mountsuz)).toBe(-1);
    });

    it('🔴 GERÇEK KAYNAK: mount VAR ve auth`tan ÖNCE', () => {
      // Kalemin asıl iddiası budur; sentetik değil, diskteki app.ts.
      expect(MOUNT_KONUMU).toBeGreaterThanOrEqual(0);
      expect(MOUNT_KONUMU).toBeLessThan(appKodu.indexOf(AUTH_SATIRI));
    });

    it('DOĞRU mount (auth`tan ÖNCE) kuralı GEÇİYOR', () => {
      const mountsuz = appKodu.split('\n').filter(l => !l.includes(MOUNT_SATIRI)).join('\n');
      const dogru = sentetikMount(mountsuz, true);
      const m = mountKonumu(dogru);
      expect(m).toBeGreaterThanOrEqual(0);
      expect(m).toBeLessThan(dogru.indexOf(AUTH_SATIRI));
    });

    it('YANLIŞ mount (auth`ın ARKASINA) kuralı KESİYOR', () => {
      // Kusurun canlı hâli: satır VAR, derleniyor, dosya "mount edilmiş"
      // görünüyor — ama Apple yine 401 alır. Var olmak anlamlı olmak değildir.
      const mountsuz = appKodu.split('\n').filter(l => !l.includes(MOUNT_SATIRI)).join('\n');
      const yanlis = sentetikMount(mountsuz, false);
      const m = mountKonumu(yanlis);
      expect(m).toBeGreaterThanOrEqual(0);
      expect(m).toBeGreaterThan(yanlis.indexOf(AUTH_SATIRI));
    });
  });
});
