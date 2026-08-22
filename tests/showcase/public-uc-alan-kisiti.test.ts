/**
 * PK-güvenlik-28 — PUBLIC showcase ucu için ALAN KISITI, doğumdan ÖNCE (2026-08-22)
 *
 * ═══ BU NÖBET BİR KUSURU DEĞİL, BİR KÖR NOKTAYI KAPATIR ═════════════════
 * Ölçüm (bu commit, kaynak okunarak):
 *   · `showcase.route.ts` → `router.use(authenticator)` HER İKİ rota
 *     tanımından (`router.get('/')`, `router.post('/')`) ÖNCE duruyor.
 *   · `app.ts` → showcase YALNIZ `app.use('/showcase', showcaseRouter)` ile,
 *     global `app.use(authenticator)` sınırının ALTINDA mount edilmiş.
 * Yani BUGÜN CANLI BİR SIZINTI YOK. Rapora "düzelttik" YAZILMAZ; "kör nokta
 * kapatıldı" yazılır (teslim-sabitleri.test.ts'in kendi başlığındaki ayrımın
 * aynısı).
 *
 * ═══ KUSUR NEYDİ, NASIL GÖRÜNÜRDÜ ═══════════════════════════════════════
 * Kusur GELECEKTE doğar: vitrin doğası gereği "başkasına gösterilen" bir
 * yüzeydir. Profil/leaderboard'da başkasının vitrinini göstermek istendiği an
 * doğal refleks, mevcut servisi kimliksiz bir uca bağlamaktır. O uç bugünkü
 * DTO'yu aynen döker ve şunlar dışarı çıkar (showcase.service.ts, getShowcase):
 *
 *     { id, itemId, quantity, level, name, imageUrl }  ← quantity + itemId + id
 *     badge: { setComplete, setItems, ... }            ← rozet/set durumu
 *
 * `quantity` ENVANTER MİKTARIDIR — oyuncunun kaç tane tuttuğu, kimliksiz bir
 * uçtan sayılabilir hâle gelir. `itemId`/`id` ise ham iç anahtarlardır. Kusur
 * SESSİZDİR: uç 200 döner, ekran doğru görünür, sızan alanlar UI'da hiç
 * çizilmez. Kimse bakmaz.
 *
 * ═══ NEDEN BU ÇÖZÜM ═════════════════════════════════════════════════════
 * Kapı, uç DOĞMADAN kurulur ve doğduğu AN devreye girer: mount listesi
 * kaynaktan TÜRETİLİR, elle yazılmaz. Public bir showcase mount'u belirdiği
 * gün alan-kısıtı testi KENDİLİĞİNDEN kayda geçer (aşağıdaki `for` döngüsü).
 * Bugün liste boş → o döngü hiç test kaydetmez; boşluk GİZLENMEZ, "SONUÇ"
 * testinde `{ showcasePublicMounts: [] }` olarak ADIYLA basılır.
 *
 * ⚠ `describe.each([])` / `it.each([])` KULLANILMADI: jest boş tabloda
 *   "`.each` called with an empty Array of table data" diye KIRMIZI bir test
 *   kaydeder. Düz `for` döngüsü boş listede sessizce sıfır test kaydeder —
 *   istenen davranış budur, ve boşluğun görünürlüğü ayrı testle sağlanır.
 *
 * ═══ 🔴 VAKUM — BU KALEMİN KRİTİK YERİ ══════════════════════════════════
 * "Public showcase mount'u YOK" ile "ayrıştırıcı BOZUK" AYNI ŞEKLE sahiptir:
 * ikisi de boş liste üretir, ikisi de yeşil geçer. Bu yüzden aynı ayrıştırıcı
 * her koşuda ÜÇ şeyi ispatlamak zorundadır:
 *   1. Global `app.use(authenticator)` SINIRINI buldu (yoksa "public" kavramı
 *      tanımsız — her mount ya hep public ya hep değil sayılırdı).
 *   2. BİLİNEN public router'ları (`statsPublicRouter`, `caravanPublicRouter`)
 *      sınırın ÜSTÜNDE gerçekten gördü.
 *   3. `showcaseRouter`'ı mount listesinde gördü — showcase'i HİÇ göremeyen
 *      bir ayrıştırıcı için "public showcase yok" boş-küme doğrusudur.
 *
 * ═══ MUTASYON KANITI (her koşuda yeniden ispatlanır) ════════════════════
 * Ayrıştırıcılar SAF FONKSİYONDUR, o yüzden mutasyon diske dokunmadan
 * kanıtlanır ve kanıt kalıcıdır:
 *   · `app.ts` dedektörü: showcase mount'u `app.use(authenticator)`ın ÜSTÜNE
 *     taşınmış sentetik kaynakta dedektör onu YAKALAMALI (yakalamazsa dedektör
 *     kördür ve gerçek kaynaktaki yeşil hiçbir şey ifade etmez).
 *   · Rota sırası: `router.use(authenticator)` rota tanımlarının ALTINA
 *     taşınmış kaynak KIRMIZI vermeli — ve bu, gerçek dosyanın MUTASYONA
 *     UĞRAMIŞ BİR DİSK KOPYASI `fs.readFileSync` ile okunarak, üretimdeki
 *     ile AYNI kod yolundan geçirilerek ispatlanır (bellek içi string
 *     kontrolü dosya-okuma yolunu ispatlamaz).
 *   ⚠ Depodaki `showcase.route.ts` DEĞİŞTİRİLMEZ: mutasyon kopya üzerinde
 *     yapılır (eşzamanlı çalışan başka ajanların dosyasını ezmemek için).
 */
import fs from 'fs';
import os from 'os';
import path from 'path';

const APP_YOLU = path.resolve(__dirname, '../../src/app.ts');
const ROTA_YOLU = path.resolve(__dirname, '../../src/features/showcase/showcase.route.ts');

/** Yorumları düşür — belge, kanıt sanılmasın. */
function koduAyikla(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      if (i < 0) return l;
      const once = l.slice(0, i);
      // Tek sayıda tırnak = `//` bir STRING'in içinde ('https://…') → satır kalır.
      return (once.match(/'/g) ?? []).length % 2 === 1 ? l : once;
    })
    .join('\n');
}

type Mount = { yol: string; router: string; index: number; publik: boolean };
type MountRaporu = { sinirIndex: number; sinirSayisi: number; mountlar: Mount[] };

/**
 * `app.use('<yol>', <router>)` mount'larını ve global auth SINIRINI çıkarır.
 * Sınırın ÜSTÜNDEKİ her mount kimliksiz trafiğe açıktır.
 */
function mountlariAyikla(src: string): MountRaporu {
  const kod = koduAyikla(src);

  // Global sınır: YOL ARGÜMANI OLMAYAN `app.use(authenticator)`.
  const sinirDesen = /app\.use\(\s*authenticator\s*\)/g;
  let sinirIndex = -1;
  let sinirSayisi = 0;
  let s: RegExpExecArray | null;
  while ((s = sinirDesen.exec(kod)) !== null) {
    if (sinirIndex < 0) sinirIndex = s.index;
    sinirSayisi++;
  }

  const mountlar: Mount[] = [];
  // Regex HER ÇAĞRIDA yeniden kurulur: modül düzeyinde paylaşılan bir /g
  // regex'in `lastIndex`i ikinci çağrıda sessizce daha az eşleşme döndürür.
  const mountDesen = /app\.use\(\s*['"]([^'"]+)['"]\s*,\s*([A-Za-z_$][\w$]*)\s*\)/g;
  let m: RegExpExecArray | null;
  while ((m = mountDesen.exec(kod)) !== null) {
    mountlar.push({
      yol: m[1],
      router: m[2],
      index: m.index,
      publik: sinirIndex >= 0 && m.index < sinirIndex,
    });
  }
  return { sinirIndex, sinirSayisi, mountlar };
}

/**
 * Kimliksiz erişilebilir showcase mount'ları.
 * Hem ROUTER ADINA hem MOUNT YOLUNA bakar: uç yarın `showcasePublicRouter`
 * adıyla ya da `/profiles/:id/showcase` yolundan doğabilir.
 */
function showcasePublicMountlari(src: string): Mount[] {
  return mountlariAyikla(src).mountlar.filter(
    x => x.publik && (/showcase/i.test(x.router) || /showcase/i.test(x.yol)),
  );
}

type RotaSirasi = { authIndex: number; ilkRotaIndex: number; ilkRota: string };

/** `router.use(authenticator)` ilk rota tanımından ÖNCE mi? */
function rotaSirasi(src: string): RotaSirasi {
  const kod = koduAyikla(src);
  const auth = /router\.use\(\s*authenticator\s*\)/.exec(kod);
  const rota = /router\.(get|post|put|patch|delete)\s*\(/.exec(kod);
  return {
    authIndex: auth ? auth.index : -1,
    ilkRotaIndex: rota ? rota.index : -1,
    ilkRota: rota ? rota[0] : '',
  };
}

function korumaliMi(s: RotaSirasi): boolean {
  // -1 (bulunamadı) ASLA korumalı sayılmaz: eksik kanıt, olumlu kanıt değildir.
  return s.authIndex >= 0 && s.ilkRotaIndex >= 0 && s.authIndex < s.ilkRotaIndex;
}

/** MUTASYON: auth satırını ilk rota tanımının ALTINA taşı. */
function mutasyonAuthAltaTasi(src: string): string {
  const satirlar = src.split('\n');
  const authSatiri = satirlar.findIndex(l => /router\.use\(\s*authenticator\s*\)/.test(l));
  if (authSatiri < 0) throw new Error('MUTASYON KURULAMADI: auth satırı yok');
  const [auth] = satirlar.splice(authSatiri, 1);
  const rotaSatiri = satirlar.findIndex(l => /router\.(get|post|put|patch|delete)\s*\(/.test(l));
  if (rotaSatiri < 0) throw new Error('MUTASYON KURULAMADI: rota satırı yok');
  satirlar.splice(rotaSatiri + 1, 0, auth);
  return satirlar.join('\n');
}

const APP_SRC = fs.existsSync(APP_YOLU) ? fs.readFileSync(APP_YOLU, 'utf-8') : '';
const ROTA_SRC = fs.existsSync(ROTA_YOLU) ? fs.readFileSync(ROTA_YOLU, 'utf-8') : '';

/** Ayrıştırıcının kendi gözünü ispatlayan, BİLİNEN public router'lar. */
const BILINEN_PUBLIC_ROUTERLAR = ['statsPublicRouter', 'caravanPublicRouter'];

const PUBLIC_SHOWCASE_MOUNTLARI = showcasePublicMountlari(APP_SRC);

describe('PK-güvenlik-28 — ayrıştırıcı gözü açık (VAKUM KORUMASI)', () => {
  it('🔴 kaynaklar GERÇEKTEN okundu — boş dosya üzerinde her iddia doğrudur', () => {
    expect({ appVar: fs.existsSync(APP_YOLU), rotaVar: fs.existsSync(ROTA_YOLU) }).toEqual({
      appVar: true,
      rotaVar: true,
    });
    expect(APP_SRC.length).toBeGreaterThan(2000);
    expect(ROTA_SRC.length).toBeGreaterThan(200);
  });

  it('🔴 yorum ayıklayıcı POZİTİFİ görür, YORUMU görmez', () => {
    expect(koduAyikla(`app.use('/showcase', showcaseRouter);`)).toMatch(/showcaseRouter/);
    expect(koduAyikla(`// app.use('/showcase', hayaletRouter);`)).not.toMatch(/hayaletRouter/);
    // `//` bir string'in içindeyse satır KORUNUR (cors allowedOrigins deseni).
    expect(koduAyikla(`const o = 'https://cryptohighway.app';`)).toMatch(/cryptohighway/);
  });

  it('🔴 global `app.use(authenticator)` SINIRI bulundu ve TEKTİR', () => {
    const r = mountlariAyikla(APP_SRC);
    // Sınır bulunamazsa "public" kavramı tanımsızdır ve tüm dosya tek renge
    // boyanır — bu testin geri kalanı anlamsızlaşır.
    expect({ sinirBulundu: r.sinirIndex >= 0, sinirSayisi: r.sinirSayisi }).toEqual({
      sinirBulundu: true,
      sinirSayisi: 1,
    });
  });

  it('🔴 ayrıştırıcı BİLİNEN public routerları sınırın ÜSTÜNDE görüyor', () => {
    const r = mountlariAyikla(APP_SRC);
    expect(r.mountlar.length).toBeGreaterThan(20);

    const publikAdlar = r.mountlar.filter(x => x.publik).map(x => x.router);
    const gormedigi = BILINEN_PUBLIC_ROUTERLAR.filter(ad => publikAdlar.indexOf(ad) < 0);
    expect({
      gormedigiBilinenPublicRouter: gormedigi,
      neden:
        'Bu routerlar app.ts\'te authenticator\'dan ÖNCE mount. Ayrıştırıcı onları ' +
        'public göremiyorsa KÖRDÜR; "public showcase yok" sonucu da değersizdir.',
    }).toMatchObject({ gormedigiBilinenPublicRouter: [] });
  });

  it('🔴 ayrıştırıcı showcase mount\'unu GÖRÜYOR (public olmasa da)', () => {
    const r = mountlariAyikla(APP_SRC);
    const showcaseMountlari = r.mountlar.filter(
      x => /showcase/i.test(x.router) || /showcase/i.test(x.yol),
    );
    // Showcase'i HİÇ göremeyen bir ayrıştırıcı için "public showcase yok"
    // boş-küme doğrusudur — kanıt değil.
    expect(showcaseMountlari.length).toBeGreaterThan(0);
    expect(showcaseMountlari.map(x => x.router)).toContain('showcaseRouter');
  });
});

describe('PK-güvenlik-28 — MUTASYON: dedektör sızıntıyı GERÇEKTEN yakalıyor', () => {
  // Sentetik app.ts iskeleti: gerçek dosyanın mount gramerini birebir taklit eder.
  const ISKELET = (showcaseSatiri: 'ust' | 'alt') =>
    [
      `import express from 'express';`,
      `const app = express();`,
      `app.use('/stats', statsPublicRouter);`,
      showcaseSatiri === 'ust' ? `app.use('/showcase', showcaseRouter);` : '',
      `app.use(authenticator);`,
      `app.use('/users', userRouter);`,
      showcaseSatiri === 'alt' ? `app.use('/showcase', showcaseRouter);` : '',
    ]
      .filter(Boolean)
      .join('\n');

  it('🔴 showcase SINIRIN ÜSTÜNE taşınırsa dedektör YAKALAR (kırmızı verir)', () => {
    const yakalanan = showcasePublicMountlari(ISKELET('ust'));
    expect(yakalanan.map(x => x.router)).toEqual(['showcaseRouter']);
    expect(yakalanan[0].yol).toBe('/showcase');
  });

  it('showcase SINIRIN ALTINDAYSA dedektör susar — yalancı alarm yok', () => {
    expect(showcasePublicMountlari(ISKELET('alt'))).toEqual([]);
  });

  it('🔴 GERÇEK app.ts üzerinde: showcase mount\'u sınırın ÜSTÜNE taşınırsa yakalanır', () => {
    // Yukarıdaki sentetik iskelet dedektörün MANTIĞINI ispatlar ama GRAMERİNİ
    // etmez: app.ts bir gün mount sözdizimini değiştirirse (ör. dizi üzerinden
    // döngü, helper fonksiyon, farklı tırnak) iskelet testi YEŞİL kalır, dedektör
    // ise gerçek dosyada körleşir. Bu yüzden mutasyon GERÇEK kaynağa uygulanır:
    // showcase mount satırı `app.use(authenticator)`ın hemen ÜSTÜNE taşınır.
    const satirlar = koduAyikla(APP_SRC).split('\n');
    const mountSatiri = satirlar.findIndex(l => /app\.use\(\s*['"][^'"]*showcase/i.test(l));
    expect(mountSatiri).toBeGreaterThan(-1); // mutasyon kurulamadıysa kanıt yok
    const [mount] = satirlar.splice(mountSatiri, 1);
    const sinirSatiri = satirlar.findIndex(l => /app\.use\(\s*authenticator\s*\)/.test(l));
    expect(sinirSatiri).toBeGreaterThan(-1);
    satirlar.splice(sinirSatiri, 0, mount);

    const yakalanan = showcasePublicMountlari(satirlar.join('\n'));
    expect({
      yakalananRouterlar: yakalanan.map(x => x.router),
      neden:
        'GERÇEK app.ts grameriyle kurulan sızıntı yakalanmıyorsa dedektör kördür ' +
        've bozulmamış dosyadaki boş sonuç hiçbir şey ifade etmez.',
    }).toMatchObject({ yakalananRouterlar: ['showcaseRouter'] });
  });

  it('🔴 sızıntı BAŞKA AD/YOL ile doğarsa da yakalanır', () => {
    const farkliAd = [
      `app.use('/profiles', showcasePublicRouter);`,
      `app.use(authenticator);`,
    ].join('\n');
    expect(showcasePublicMountlari(farkliAd).map(x => x.router)).toEqual(['showcasePublicRouter']);

    const farkliYol = [`app.use('/public/showcase', vitrinRouter);`, `app.use(authenticator);`].join(
      '\n',
    );
    expect(showcasePublicMountlari(farkliYol).map(x => x.yol)).toEqual(['/public/showcase']);
  });
});

describe('PK-güvenlik-28 — showcase.route.ts auth SIRASI', () => {
  it('🔴 `router.use(authenticator)` İLK rota tanımından ÖNCE gelir', () => {
    const s = rotaSirasi(ROTA_SRC);
    expect({
      authBulundu: s.authIndex >= 0,
      rotaBulundu: s.ilkRotaIndex >= 0,
      authOnce: korumaliMi(s),
      ilkRota: s.ilkRota,
    }).toMatchObject({ authBulundu: true, rotaBulundu: true, authOnce: true });
  });

  it('🔴 MUTASYON (DİSK): auth rotaların ALTINA taşınmış KOPYA kırmızı verir', () => {
    // Mutasyon gerçek dosyaya DEĞİL, geçici bir kopyaya uygulanır — eşzamanlı
    // çalışan ajanların dosyasını ezmemek için. Kopya, üretimdeki ile AYNI kod
    // yolundan (fs.readFileSync → koduAyikla → rotaSirasi) geçirilir; bellek
    // içi string kontrolü dosya-okuma yolunu ispatlamazdı.
    const tmp = path.join(
      fs.mkdtempSync(path.join(os.tmpdir(), 'pk28-')),
      'showcase.route.mutant.ts',
    );
    try {
      fs.writeFileSync(tmp, mutasyonAuthAltaTasi(ROTA_SRC), 'utf-8');
      const mutant = rotaSirasi(fs.readFileSync(tmp, 'utf-8'));

      // Mutasyon GERÇEKTEN kuruldu (iki çapa da hâlâ dosyada):
      expect(mutant.authIndex).toBeGreaterThan(0);
      expect(mutant.ilkRotaIndex).toBeGreaterThan(0);
      // ...ve kapı kırmızı veriyor:
      expect(korumaliMi(mutant)).toBe(false);
    } finally {
      fs.rmSync(path.dirname(tmp), { recursive: true, force: true });
    }
  });

  it('🔴 auth satırı SİLİNİRSE de kırmızı — eksik kanıt olumlu kanıt değildir', () => {
    const silinmis = ROTA_SRC.split('\n')
      .filter(l => !/router\.use\(\s*authenticator\s*\)/.test(l))
      .join('\n');
    expect(korumaliMi(rotaSirasi(silinmis))).toBe(false);
  });
});

describe('PK-güvenlik-28 — SONUÇ: public showcase ucu var mı', () => {
  it('public showcase mount listesi ADIYLA raporlanır (boş liste GİZLENMEZ)', () => {
    // Boş liste bir SONUÇTUR, sessizlik değil: aşağıdaki alan-kısıtı döngüsü
    // bugün sıfır test kaydediyor ve bunun NEDENİ burada basılır.
    expect({
      showcasePublicMounts: PUBLIC_SHOWCASE_MOUNTLARI.map(x => `${x.yol} → ${x.router}`),
    }).toMatchObject({ showcasePublicMounts: [] });
  });
});

/**
 * ALAN KISITI — uç doğduğu AN devreye girer.
 *
 * Bugün `PUBLIC_SHOWCASE_MOUNTLARI` boş → bu döngü SIFIR test kaydeder.
 * Kimliksiz bir showcase mount'u belirdiği gün test KENDİLİĞİNDEN doğar ve
 * `quantity` / `itemId` / rozet durumu dışa açılırsa süiti kırar.
 */
const IZINLI_ALANLAR = ['imageUrl', 'level', 'name']; // sıralı — toEqual ile karşılaştırılır

describe('PK-güvenlik-28 — PUBLIC showcase ucu alan kısıtı', () => {
  for (const mount of PUBLIC_SHOWCASE_MOUNTLARI) {
    it(`🔴 ${mount.yol} (${mount.router}) → kalem anahtarları TAM OLARAK {name, imageUrl, level}`, async () => {
      const request = (await import('supertest')).default;
      const app = (await import('../../src/app')).default;

      const res = await request(app).get(mount.yol);
      expect(res.status).toBeLessThan(400);

      const govde = res.body as Record<string, unknown>;
      const veri = (govde.data ?? govde) as Record<string, unknown>;
      const ham = Array.isArray(veri) ? veri : veri.items;

      // 🔴 VAKUM: SIFIR kalem HİÇBİR alanı kanıtlamaz. Kalem bulunamıyorsa
      // kapı kırmızı verir — "boş cevap" bir güvenlik kanıtı değildir.
      expect({
        kalemDizisiBulundu: Array.isArray(ham),
        neden: 'Cevapta kalem dizisi yok; alan kısıtı ÖLÇÜLEMEDİ. Uç şeklini ya da bu ayıklamayı güncelle.',
      }).toMatchObject({ kalemDizisiBulundu: true });

      const kalemler = ham as Record<string, unknown>[];
      expect({
        kalemSayisi: kalemler.length,
        neden: 'Vitrini DOLU bir kullanıcı seed edilmeden bu test hiçbir alanı denetlemez.',
      }).toMatchObject({ kalemSayisi: expect.any(Number) });
      expect(kalemler.length).toBeGreaterThan(0);

      for (const kalem of kalemler) {
        expect(Object.keys(kalem).sort()).toEqual(IZINLI_ALANLAR);
      }

      // Rozet/set durumu da kimliksiz uçtan çıkmaz.
      expect(Object.keys(veri)).not.toContain('badge');
    });
  }
});
