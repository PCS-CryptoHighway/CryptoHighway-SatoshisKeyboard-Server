/**
 * PUBLIC SINIR NÖBETİ — `req.query … as string` (PK-teknik-07 · 2026-08-22)
 *
 * ═══ NİYE VAR ════════════════════════════════════════════════════════════
 * `/market/chart` kimliksiz 500 üretiyordu çünkü `(req.query.symbol as
 * string)` bir DENETİM değil bir İDDİADIR. Tek bir handler'ı düzeltmek bu
 * SINIFI kapatmaz: aynı desen `app.use(authenticator)`dan ÖNCE mount edilmiş
 * herhangi bir yeni handler'a yarın tekrar girebilir ve yine kimlik
 * gerektirmeyen bir çökme doğurur. Bu nöbet o kapıyı kapalı tutar.
 *
 * ═══ NİYE SADECE PUBLIC SINIR (kapsam kararı) ════════════════════════════
 * Depoda bu desenin başka isabetleri de var — ama `authenticator`ın ARKASINDA
 * (örn. `marketplace/trade/market.trade.controller.ts`). Onlar da temizlenmeli;
 * ancak hepsini BU kapıya yıkmak kapıyı gürültüye boğar ve gürültülü kapı
 * söndürülür. Nöbet bu yüzden sınırı `src/app.ts`ten OKUYARAK çizer:
 * `app.use(authenticator)` satırından ÖNCE mount edilen router'lar ve onların
 * import ettikleri. Sınır kodda taşınırsa nöbetin kapsamı KENDİLİĞİNDEN taşınır
 * — burada elle tutulan bir dosya listesi YOKTUR (o liste sessizce çürürdü).
 *
 * ═══ TABAN (baseline) NİYE BOŞ DEĞİL ═════════════════════════════════════
 * Kalem "izin listesi BOŞ doğar" diyordu; ÖLÇÜM bunu doğrulamadı. Public
 * sınırda, market düzeltildikten SONRA iki isabet daha duruyor ve ikisi de bu
 * kalemin `dosyalar` kapsamı DIŞINDA (dokunmak paralel çalışan bir ajanı
 * ezerdi). İkisi de AYNI satır:
 *     `const providedToken = (req.query.token as string) || req.get(...) || ''`
 * Bunlar Pub/Sub webhook token KARŞILAŞTIRMASIdır: değer bir metoda verilmez,
 * yalnız gizli anahtarla EŞİTLİK sınamasına girer — dizi hiçbir zaman gizli
 * anahtara eşit olamayacağı için çökme değil reddetme üretir. Yani bugün
 * zararsız, ama sınıf olarak AYNI ve borç olarak kayıtlıdır.
 *
 * Taban SADECE KÜÇÜLEBİLİR: her taban kalemi HÂLÂ VAR olmak zorundadır. Biri
 * düzeltilirse bu test KIRILIR ve tabandan silinmeye zorlar — böylece taban
 * bir halının altı değil, azalması gereken bir borç defteri olur.
 *
 * ═══ VAKUM KORUMASI (bu nöbetin ilk testi kendisidir) ════════════════════
 * Bu tür bir tarayıcının BAŞARISIZLIĞI başarısıyla aynı şekle sahiptir: yol
 * çözümü bozulur → 0 dosya taranır → 0 ihlal → YEŞİL. Dört ayrı koruma var:
 *   1. `app.use(authenticator)` bulunamazsa test DÜŞER (sınır yoksa kapsam yok).
 *   2. Taranan dosya sayısı 0 ise test DÜŞER — boş liste asla yeşil sayılmaz.
 *   3. ÇAPA: bilinen public dosyalar (market.route + market.controller) taranan
 *      kümede OLMAK ZORUNDA. Ayrıştırıcı sessizce bozulursa bunlar kaybolur.
 *   4. AYIRT ETME: `authenticator` ARKASINDAKİ bilinen bir dosya
 *      (market.trade.controller) kümede OLMAMALI. Bu olmasaydı "tüm src'yi
 *      tara" gibi bozuk bir kapsam da 3. korumayı geçerdi.
 * Ayrıca dedektörün KENDİSİ sınanır: bilinen-kötü metni YAKALAMALI,
 * bilinen-iyi metni YAKALAMAMALI. Hiçbir şeyi eşleştirmeyen bir regex de
 * "0 ihlal" der.
 */
import fs from 'fs';
import path from 'path';
import { firstQuery } from '../../src/core/http/query';

const REPO = path.resolve(__dirname, '../..');
const APP_TS = path.join(REPO, 'src/app.ts');

/** Yorumları söker. Doküman ÖRNEKLERİ ihlal sayılmamalı — `site.shell.ts`
 *  başlığında tam da bu desen ÖRNEK olarak yazılıdır ve ham metin taraması
 *  onu ihlal sanardı. `[^:]` koruması `https://` gibi dizeleri kesmemek için. */
const yorumlariSok = (kaynak: string): string =>
  kaynak.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

/** `req.query …` ile aynı İFADE içinde `as string`. `[^;]` ifade sınırını
 *  aşmayı engeller (noktalı virgülden öteye geçmez), ama satır sonunu aşabilir
 *  — çok satıra yayılmış bir cast de yakalanır. */
const CAST_DESENI = /req\.query[^;]{0,140}?\bas\s+string\b/g;

/** `import … from '<göreli yol>'` → mutlak .ts dosyası. */
const cozumle = (kaynakDosya: string, modul: string): string | null => {
  const taban = path.resolve(path.dirname(kaynakDosya), modul);
  for (const aday of [`${taban}.ts`, path.join(taban, 'index.ts')]) {
    if (fs.existsSync(aday)) return aday;
  }
  return null;
};

/** app.ts'teki tanımlayıcı → modül yolu haritası (default + isimli import). */
const importHaritasi = (kaynak: string): Record<string, string> => {
  const harita: Record<string, string> = {};
  for (const m of kaynak.matchAll(/import\s+([\s\S]*?)\s+from\s+'(\.[^']*)'/g)) {
    const [, ifade, modul] = m;
    const isimliBlok = ifade.match(/\{([^}]*)\}/);
    const varsayilan = ifade.replace(/\{[^}]*\}/, '').replace(/,/g, '').trim();
    if (varsayilan) harita[varsayilan] = modul;
    if (isimliBlok) {
      for (const ham of isimliBlok[1].split(',')) {
        const ad = ham.trim();
        if (!ad) continue;
        const parcalar = ad.split(/\s+as\s+/);
        harita[(parcalar[1] || parcalar[0]).trim()] = modul;
      }
    }
  }
  return harita;
};

const appKaynak = fs.readFileSync(APP_TS, 'utf8');
/**
 * 🔴 SINIR, YORUMDAN DEĞİL KODDAN OKUNUR (2026-08-22).
 *
 * Eski hâl `appKaynak.indexOf('app.use(authenticator)')` idi — ham metinde
 * İLK isabeti alıyordu. Bir geliştirici `app.ts`e şu yorumu yazdığı an nöbet
 * SESSİZCE bozuldu:
 *
 *   // … istek kökteki yolsuz `app.use(authenticator)` katmanına düşüyor
 *
 * O yorum gerçek mount'tan ~47 satır ÖNCEDEYDİ; sınır oraya kaydı, aradaki
 * bütün public router'lar (marketRouter dahil) kapsam dışına düştü ve nöbet
 * "bilinen public dosya kümede YOK" diye kırmızı yandı. Kusur koddaydı değil,
 * DEDEKTÖRDEYDİ: bir yorum, kodu taklit edebilir.
 *
 * Artık sınır satır satır aranır ve yorum satırları ATLANIR. Blok yorum da
 * ayıklanır; string içindeki `//` yanlışlıkla yorum sayılmaz.
 */
const kodSatirlari = (kaynak: string): string => {
  const bloksuz = kaynak.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
  return bloksuz
    .split('\n')
    .map(satir => {
      const i = satir.indexOf('//');
      if (i < 0) return satir;
      const once = satir.slice(0, i);
      // Tek sayıda tırnak varsa `//` bir dizenin içindedir — yorum değildir.
      return (once.match(/'/g) || []).length % 2 === 1 ? satir : once;
    })
    .join('\n');
};

const appKodu_ = kodSatirlari(appKaynak);
const sinirIndeksi = appKodu_.indexOf('app.use(authenticator)');

/** Public mount'lardan başlayıp göreli import'ları izleyerek erişilen dosyalar.
 *  Derinlik 3: mount edilen modül → route → controller zincirini kapsar
 *  (`refundRouter` bir `index.ts` üzerinden mount edildiği için 2 hop yetmez).
 *  Ölçüm: derinlik 2 ve 3 AYNI ihlal kümesini verir, yani kapsam doymuştur. */
const TARAMA_DERINLIGI = 3;

const publicDosyalariTopla = (): string[] => {
  // ⚠ Dilim YORUMSUZ kaynaktan alınır: indeks oradan hesaplandı, ham metinde
  //   aynı konum başka bir yere denk gelir.
  const oncesi = appKodu_.slice(0, sinirIndeksi);
  const harita = importHaritasi(appKaynak);

  const tohumlar: string[] = [];
  for (const m of oncesi.matchAll(/app\.use\(\s*(?:'[^']*'\s*,\s*)?([A-Za-z_$][\w$]*)\s*\)/g)) {
    const modul = harita[m[1]];
    if (!modul) continue; // app.ts dışından gelen (npm) middleware — kapsam dışı
    const dosya = cozumle(APP_TS, modul);
    if (dosya) tohumlar.push(dosya);
  }

  const gorulen = new Map<string, number>();
  const kuyruk: Array<[string, number]> = tohumlar.map(f => [f, 0]);
  while (kuyruk.length) {
    const [dosya, derinlik] = kuyruk.shift() as [string, number];
    const onceki = gorulen.get(dosya);
    if (onceki !== undefined && onceki <= derinlik) continue;
    gorulen.set(dosya, derinlik);
    if (derinlik >= TARAMA_DERINLIGI) continue;
    for (const m of fs.readFileSync(dosya, 'utf8').matchAll(/from\s+'(\.[^']*)'/g)) {
      const komsu = cozumle(dosya, m[1]);
      if (komsu) kuyruk.push([komsu, derinlik + 1]);
    }
  }
  return [...gorulen.keys()];
};

const goreli = (mutlak: string) => path.relative(REPO, mutlak);

const ihlalleriBul = (dosyalar: string[]): string[] => {
  const bulgular: string[] = [];
  for (const dosya of dosyalar) {
    const metin = yorumlariSok(fs.readFileSync(dosya, 'utf8'));
    for (const m of metin.matchAll(CAST_DESENI)) {
      const satir = metin.slice(0, m.index).split('\n').length;
      bulgular.push(`${goreli(dosya)}:${satir}`);
    }
  }
  return bulgular.sort();
};

/**
 * BİLİNEN BORÇ — public sınırda duran, bu kalemin `dosyalar` kapsamı DIŞINDaki
 * isabetler. Dosya bazlıdır (satır numarası sessizce kayar, sembol kalır).
 * SADECE KÜÇÜLEBİLİR: aşağıdaki test her kalemin HÂLÂ var olduğunu doğrular.
 */
const BILINEN_BORC: ReadonlyArray<{ dosya: string; neden: string }> = [
  {
    dosya: 'src/features/subscription/subscription.controller.ts',
    neden: 'Pub/Sub webhook token EŞİTLİK sınaması — dizi gizli anahtara eşit olamaz, çökme değil reddetme üretir.',
  },
  {
    dosya: 'src/features/refund/refund.controller.ts',
    neden: 'Pub/Sub webhook token EŞİTLİK sınaması — yukarıdakinin ikizi (aynı satır, aynı sınıf).',
  },
];

describe('public sınır — `req.query … as string` nöbeti', () => {
  const publicDosyalar = publicDosyalariTopla();
  const ihlaller = ihlalleriBul(publicDosyalar);

  it('VAKUM: sınır bulundu ve dolu bir küme tarandı', () => {
    // 1 — sınır yoksa "public" tanımı da yoktur; 0 ihlal anlamsızdır.
    expect(sinirIndeksi).toBeGreaterThan(0);
    // 2 — boş liste asla yeşil sayılmaz (`all([])` tuzağı).
    expect(publicDosyalar.length).toBeGreaterThan(0);
    // eslint-disable-next-line no-console
    console.info(`[nöbet] taranan public dosya: ${publicDosyalar.length}`);
  });

  it('VAKUM/ÇAPA: bilinen public dosyalar kümede VAR, auth arkasındaki YOK', () => {
    const kume = new Set(publicDosyalar.map(goreli));
    // 3 — ayrıştırıcı sessizce bozulursa bunlar kaybolur ve tarama boşa döner.
    expect(kume).toContain('src/features/market/market.route.ts');
    expect(kume).toContain('src/features/market/market.controller.ts');
    // 4 — kapsam GERÇEKTEN ayırt ediyor mu? Bu dosya `app.use(authenticator)`
    //     SONRASINDA mount edilen `marketplaceRouter` üzerindendir ve kendisi de
    //     `req.query … as string` taşır; kümeye sızarsa "tüm src'yi tara" gibi
    //     bozuk bir kapsam çapa testini yine geçerdi.
    expect(kume).not.toContain('src/features/marketplace/trade/market.trade.controller.ts');
  });

  it('VAKUM: dedektör gerçekten eşleştiriyor (hiçbir şeyi bulmayan regex de 0 ihlal der)', () => {
    const kotu = "const s = (req.query.symbol as string) || 'BTC';";
    const iyi = "const s = firstQuery(req.query.symbol) || 'BTC';";
    expect(kotu.match(new RegExp(CAST_DESENI.source))).not.toBeNull();
    expect(iyi.match(new RegExp(CAST_DESENI.source))).toBeNull();

    // YORUM SÖKÜCÜ — sentetik dizeyle DEĞİL, GERÇEK dosyayla sınanır.
    // (İlk yazımda sentetik bir ` * …` parçası kullanmıştım ve test KIRILDI:
    //  tek satırlık parça bir blok yorum DEĞİLDİR, sökücü onu haklı olarak
    //  bırakıyordu — yani kusur iddiada, sökücüde değildi. Gerçek dosyaya
    //  bağlanınca kapı hem doğru hem de çürümeye dayanıklı olur.)
    // `site.shell.ts` public sınırdadır ve HAM metninde bu desen bir DOKÜMAN
    // ÖRNEĞİ olarak geçer; ihlal sayılırsa nöbet düzeltilemez bir gürültüyle
    // doğar ve söndürülür.
    const shell = path.join(REPO, 'src/features/app/site.shell.ts');
    expect(new Set(publicDosyalar.map(goreli))).toContain('src/features/app/site.shell.ts');
    const hamMetin = fs.readFileSync(shell, 'utf8');
    expect(hamMetin.match(new RegExp(CAST_DESENI.source))).not.toBeNull(); // ham metin YAKALIYOR
    expect(ihlalleriBul([shell])).toEqual([]); // yorum sökülünce ihlal YOK
  });

  it('public sınırda YENİ `as string` iddiası YOK (taban dışında)', () => {
    const tabanDosyalari = new Set(BILINEN_BORC.map(k => k.dosya));
    const beklenmeyen = ihlaller.filter(y => !tabanDosyalari.has(y.split(':')[0]));

    expect(beklenmeyen).toEqual([]);
  });

  it('TABAN SADECE KÜÇÜLÜR: her bilinen borç kalemi hâlâ duruyor', () => {
    // Biri düzeltilirse bu kırılır ve kalemi TABANDAN SİLMEYE zorlar. Aksi
    // hâlde taban, altına yeni borç süpürülebilen bir halı hâline gelirdi.
    const isabetliDosyalar = new Set(ihlaller.map(y => y.split(':')[0]));
    for (const kalem of BILINEN_BORC) {
      expect({ dosya: kalem.dosya, hala_var: isabetliDosyalar.has(kalem.dosya) }).toEqual({
        dosya: kalem.dosya,
        hala_var: true,
      });
    }
  });
});

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * TÜM `src/` KAPSAMI (20.12 · 2026-09-06) — kapının kendi vaadi kapatıldı.
 * ═══════════════════════════════════════════════════════════════════════════
 * Yukarıdaki nöbet 2026-08-22'de kapsamını BİLEREK public sınırla sınırlamıştı
 * ve gerekçesini yazmıştı: *"Depoda bu desenin başka isabetleri de var — ama
 * `authenticator`ın ARKASINDA … Onlar da temizlenmeli; ancak hepsini BU kapıya
 * yıkmak kapıyı gürültüye boğar ve gürültülü kapı söndürülür."*
 *
 * O gürültü bugün ölçüldü ve YOK: ham tarama 7 isabet veriyordu ama
 * sınıflandırınca ÜÇÜ YORUMDU (kusuru anlatan doküman metni — kendi
 * `yorumlariSok`umuz onları zaten eliyor), İKİSİ taban borcu (Pub/Sub token),
 * ve yalnız İKİSİ gerçek koddu:
 *
 *   · `market.trade.controller` `techNetworkId` — DİZİ gelince `where`e geçiyor,
 *     Prisma skaler eşitliğe dizi kabul etmiyor ⇒ ValidationError ⇒ 500.
 *     `/market/chart` ile AYNI SINIF; farkı yalnız auth ARKASINDA olması.
 *   · `market.trade.controller` `interval` — bugün ÇÖKMÜYORDU (servis
 *     `intervalMs[...] ?? intervalMs['1h']` ile kurtarıyor); kapatılan bir 500
 *     değil SINIFIN KENDİSİ. Bu ayrım yazılıyor çünkü olmayan bir kaza
 *     iddia etmek, olanı kaçırmak kadar zararlıdır.
 *
 * İkisi de `firstQuery` ile daraltıldı ⇒ gürültü sıfır ⇒ kapsam artık TÜM src.
 * Taban AYNI iki kalemdir; ayrı bir taban listesi YAZILMADI (ikinci liste
 * sessizce ayrışırdı).
 */
describe('TÜM src — `req.query … as string` iddiası (20.12)', () => {
  const tumTsDosyalari = (kok: string): string[] => {
    const out: string[] = [];
    const gez = (dizin: string) => {
      for (const ad of fs.readdirSync(dizin)) {
        const tam = path.join(dizin, ad);
        const st = fs.statSync(tam);
        if (st.isDirectory()) gez(tam);
        else if (ad.endsWith('.ts')) out.push(tam);
      }
    };
    gez(kok);
    return out.sort();
  };

  const hepsi = tumTsDosyalari(path.join(REPO, 'src'));
  const darKapsam = publicDosyalariTopla();
  const ihlaller = ihlalleriBul(hepsi);

  it('🔴 VAKUM: gerçekten geniş bir küme tarandı ve public küme İÇİNDE', () => {
    // Tarayıcının BAŞARISIZLIĞI başarısıyla aynı şekle sahiptir (0 dosya → 0 ihlal).
    expect(hepsi.length).toBeGreaterThan(200);
    // Ve bu kapsam, dar kapsamı KAPSAMALI — aksi hâlde "geniş" iddiası yalandır.
    for (const d of darKapsam) expect(hepsi).toContain(d);
    // Auth ARKASINDAKİ bilinen dosya da kümede OLMALI (dar kapsamda YOKTU).
    expect(hepsi.map(goreli)).toContain(
      'src/features/marketplace/trade/market.trade.controller.ts',
    );
  });

  it('🔴 VAKUM: dedektör bu kapsamda da gerçekten eşleştiriyor', () => {
    // Taban dosyaları ihlal ÜRETMEK ZORUNDA; üretmiyorsa desen ölmüştür.
    expect(ihlaller.length).toBeGreaterThan(0);
  });

  it('TÜM src\'de taban DIŞINDA `as string` iddiası YOK', () => {
    const tabanDosyalari = new Set(BILINEN_BORC.map(k => k.dosya));
    const beklenmeyen = ihlaller.filter(y => !tabanDosyalari.has(y.split(':')[0]));
    expect(beklenmeyen).toEqual([]);
  });

  it('daraltılan iki satır GERÇEKTEN `firstQuery` kullanıyor (cast geri gelmesin)', () => {
    const dosya = path.join(REPO, 'src/features/marketplace/trade/market.trade.controller.ts');
    const kod = yorumlariSok(fs.readFileSync(dosya, 'utf8'));
    expect(kod).toContain('firstQuery(req.query.techNetworkId)');
    expect(kod).toContain("firstQuery(req.query.interval) || '1h'");
    // `?? '1h'` GERİ GELMEMELİ: `firstQuery` boş dizeyi yutmaz, `??` de
    // yakalamaz ⇒ `?interval=` sessizce boş dizeyle devam ederdi.
    expect(kod).not.toContain("?? '1h'");
  });
});

/**
 * DARALTICININ KENDİSİ (20.12 · 2026-09-06).
 *
 * `firstQuery`in davranışı bugüne dek YALNIZ `/market/chart` uçtan uca
 * testleriyle dolaylı çivilenmişti. Yeni çağıranlar (marketplace, auth
 * ARKASINDA) o rotadan geçmiyor ⇒ helper tek başına da çivilenir. Aksi hâlde
 * "iki yeni çağıran güvende" iddiası, başka bir testin yan etkisine yaslanırdı.
 */
describe('firstQuery — çalışma zamanı daraltması', () => {
  it('dizi → İLK eleman; ilk eleman string değilse undefined', () => {
    expect(firstQuery(['BTC', 'ETH'])).toBe('BTC');
    expect(firstQuery([['x'], 'ETH'])).toBeUndefined();
    expect(firstQuery([])).toBeUndefined();
  });

  it('string aynen döner — BOŞ DİZE YUTULMAZ (`||` kararının dayanağı)', () => {
    expect(firstQuery('ETH')).toBe('ETH');
    expect(firstQuery('')).toBe('');
  });

  it('string olmayan her şey → undefined (nesne `?a[b]=c` dahil)', () => {
    expect(firstQuery({ a: 'b' })).toBeUndefined();
    expect(firstQuery(undefined)).toBeUndefined();
    expect(firstQuery(null)).toBeUndefined();
    expect(firstQuery(7)).toBeUndefined();
  });
});
