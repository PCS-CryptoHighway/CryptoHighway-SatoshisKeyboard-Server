/**
 * YÜZEY UNION'I KAYNAĞIN GERÇEĞİYLE AYNI MI + YENİ SATIŞ YOLU KAPISIZ DOĞABİLİR Mİ?
 * (PK-guvenlik-27, 2026-08-22)
 *
 * ═══ BU DOSYA NEYİ ÖLÇER, KOMŞUSU NEYİ ÖLÇER ════════════════════════════
 * `tests/purchase/guard-gates-are-called.test.ts` ZATEN var ve şunu soruyor:
 * *"kalkanın hesapladığı her engelin bir OKUYUCUSU var mı?"* — yani kapıdan
 * kümeye doğru. O sınıf KAPANDI.
 *
 * BU DOSYA TERS YÖNÜ ölçer, iki bağımsız iddiayla:
 *
 *  (1) UNION ↔ GÖVDE KÜME EŞİTLİĞİ. `StorefrontViolation.surface` bugün 10
 *      üye taşıyor. Bir üye union'da yazılı olup gövdede HİÇ üretilmiyorsa
 *      o ÖLÜ LİSTEDİR: kalkan kapsamadığı bir yüzeyi kapsıyormuş gibi
 *      gösterir. Bu, deponun `teslim-sabitleri.test.ts`te bir kez yakaladığı
 *      "liste kaynağın İLERİSİNDE" kusurunun ta kendisi — kalkanın kendi
 *      dosyası da aynı dersi yazıyor (`TESLIM_SABIT_ITEM_KODLARI` yorumu:
 *      *"kalkanın listesi, kapattığı boşluğun TAM ÖLÇÜSÜ olmalı"*).
 *      Ters yön de yakalanır: gövdede üretilip union'da olmayan yüzey.
 *
 *  (2) SATIŞ YOLUNUN DOĞUM-ANI KAPISI. Bugün üç dosya sağlayıcıya
 *      `validate(` diyor. Yarın dördüncü bir satış yolu eklenip HİÇBİR
 *      `is*Blocked(` kapısı taşımazsa bunu yakalayan hiçbir şey YOK —
 *      kalkan doğru hesaplar, yeni yol ona hiç sormaz. Kural yolu ADIYLA
 *      değil, DAVRANIŞIYLA (sağlayıcı doğrulaması çağırmak) bulur.
 *
 * ═══ NEDEN "her store-provider tüketicisi" DEĞİL ════════════════════════
 * Kalem "store-provider import eden her servis kapı anmalı" diyordu; ÖLÇÜM
 * bunu ÇÜRÜTTÜ. Bugün 10 dosya `store-provider`dan import ediyor ama beşi
 * sağlayıcının KENDİSİ (adapter'lar + service + index), biri yalnız iade
 * bilgisi gönderiyor (`consumption.service`), biri yalnız abonelik detayı
 * okuyor (`subscription.service`). Bunlara kapı istemek kalkanın YANLIŞ
 * ALARMI olurdu ve yanlış alarm kalkanı öldürür (storefront-guard.ts'in
 * kendi RET dersi, o dosyada iki kez yazılı).
 *
 * Doğru ayrım tek davranışta: **sağlayıcıya `validate(` diyen dosya bir
 * makbuzu paraya çeviriyor demektir.** Bugün üç dosya: purchase.service,
 * subscription-purchase.service, subscription-restore.service.
 *
 * ═══ RESTORE NEDEN MUAF — VE MUAFİYET NASIL DÜRÜST TUTULUYOR ════════════
 * `subscription-restore.service.ts` kapı TAŞIMAZ ve TAŞIMAMALIDIR. Kendi
 * gövdesindeki yazılı kural: *"restore TESLİM yoludur — parası alınmış ürün
 * kimin adına geldiyse ona teslim edilir; burada kapı ASLA olmaz (para kaybı
 * sınıfı)."* storefront-guard.ts aynı şeyi söylüyor: *"KAZANILMIŞ HAK
 * ETKİLENMEZ: bu yalnız SATIŞI kapatır."*
 *
 * Muafiyet listesi ELLE YAZILIR ama ELLE DENETLENMEZ — üç kapı bekçisi var:
 *   · BAYAT MUAFİYET: muaf yol bugünün satış-yolu kümesinde DEĞİLSE kırmızı
 *     (liste kaynağın ilerisine geçemez).
 *   · YALAN MUAFİYET: muaf dosyada bir `is*Blocked(` BELİRİRSE kırmızı —
 *     o an muafiyetin gerekçesi çürümüştür, yeniden karar verilmelidir.
 *   · GEREKÇESİZ MUAFİYET: muaf dosya kendi doktrin cümlesini taşımıyorsa
 *     kırmızı — muafiyet testte değil, KAYNAKTA yaşar.
 *
 * ═══ MUTASYON NEREDE ════════════════════════════════════════════════════
 * Nöbetler saf fonksiyonlar (`uyeleriAyikla` · `uretilenleriAyikla` ·
 * `satisYollariniCikar`) olarak yazıldı ve mutasyon vakaları GERÇEK kaynak
 * metnine uygulanıp aynı fonksiyonlara veriliyor. Yani mutasyon kanıtı bir
 * kereye mahsus el işi değil, HER KOŞUDA tekrar eden bir iddiadır:
 * union'a ölü üye eklenirse · kapı silinirse · kapı `validate`in ALTINA
 * kayarsa · muaf dosyaya kapı eklenirse nöbet KIRMIZI döner.
 *
 * ⚠ src/ dosyaları KASITLI OLARAK diskte mutasyona uğratılmadı: bu turda 11
 * ajan aynı depoda paralel yazıyor ve geçici bir src mutasyonu başka bir
 * ajanın yazdığını ezme riski taşır. Metin-üstü mutasyon aynı özelliği
 * kanıtlar ve KALICIDIR.
 */
import fs from 'fs';
import path from 'path';

const SRC = path.join(process.cwd(), 'src');
const GUARD_REL = 'features/purchase/storefront-guard.ts';
const GUARD = path.join(SRC, GUARD_REL);

// ── Kaynak tarama yardımcıları ──────────────────────────────────────────

function tsDosyalari(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) tsDosyalari(p, out);
    else if (e.name.endsWith('.ts')) out.push(p);
  }
  return out;
}

/**
 * Yorumları söker — `// isProductBlocked(...)` bir ÇAĞRI DEĞİLDİR.
 * (guard-gates-are-called.test.ts ile aynı ayıklayıcı: bu depoda kanıtlanmış
 * desen; iki nöbetin aynı metni farklı görmesi tek başına bir kusur olurdu.)
 */
function koduAyikla(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      if (i < 0) return l;
      const once = l.slice(0, i);
      return (once.match(/"/g) ?? []).length % 2 === 1 ? l : once;
    })
    .join('\n');
}

// ── (1) UNION ↔ GÖVDE ───────────────────────────────────────────────────

/** `StorefrontViolation.surface` union'ındaki literal üyeler. */
function uyeleriAyikla(guardKaynagi: string): string[] {
  const temiz = koduAyikla(guardKaynagi);
  const arayuz = temiz.match(/export interface StorefrontViolation\s*\{[\s\S]*?\n\}/)?.[0] ?? '';
  const surfaceAlani = arayuz.match(/\bsurface\s*:\s*([\s\S]*?);/)?.[1] ?? '';
  return [...surfaceAlani.matchAll(/'([^']+)'/g)].map(m => m[1]);
}

/** Gövdede GERÇEKTEN üretilen `surface: 'X'` literalleri (sırasıyla, tekrarlı). */
function uretilenleriAyikla(guardKaynagi: string): string[] {
  const temiz = koduAyikla(guardKaynagi);
  const govdeBasi = temiz.indexOf('export async function runStorefrontAudit');
  const govde = govdeBasi < 0 ? '' : temiz.slice(govdeBasi);
  return [...govde.matchAll(/\bsurface\s*:\s*'([^']+)'/g)].map(m => m[1]);
}

// ── (2) SATIŞ YOLUNUN DOĞUM-ANI KAPISI ──────────────────────────────────

interface KaynakDosya {
  rel: string;
  ham: string;
}

interface SatisYolu {
  rel: string;
  /** stripped kaynakta ilk `<ident>.validate(` konumu */
  validateIdx: number;
  /** stripped kaynakta ilk `is*Blocked(` konumu (-1 = kapı YOK) */
  kapiIdx: number;
  kapiAdlari: string[];
}

/**
 * Sağlayıcıya `validate(` diyen dosyaları KAYNAKTAN türetir.
 *
 * Yerel import adı dosyadan okunur (`import X from '.../store-provider'`),
 * `storeProviderService` adı VARSAYILMAZ — yeni bir satış yolu servisi başka
 * bir adla import ederse nöbetin kör kalması, kapatmaya çalıştığı kusurun
 * ikizi olurdu.
 */
function satisYollariniCikar(dosyalar: KaynakDosya[]): SatisYolu[] {
  const out: SatisYolu[] = [];
  for (const d of dosyalar) {
    if (d.rel === GUARD_REL) continue; // kapıları TANIMLAYAN dosya, tüketen değil
    const ithal = d.ham.match(/import\s+(\w+)\s+from\s+['"][^'"]*store-provider['"]/);
    if (!ithal) continue;
    const ident = ithal[1];
    const kod = koduAyikla(d.ham);
    const validateIdx = kod.search(new RegExp(`\\b${ident}\\s*\\.\\s*validate\\s*\\(`));
    if (validateIdx < 0) continue; // sağlayıcıyı okuyor ama makbuz doğrulamıyor
    const kapilar = [...kod.matchAll(/\b(is\w*Blocked)\s*\(/g)];
    out.push({
      rel: d.rel,
      validateIdx,
      kapiIdx: kapilar.length > 0 ? (kapilar[0].index ?? -1) : -1,
      kapiAdlari: [...new Set(kapilar.map(m => m[1]))],
    });
  }
  return out;
}

/**
 * KAPISIZ OLMASI DOĞRU OLAN YOLLAR — her biri GEREKÇESİYLE ve kaynaktaki
 * doktrin cümlesinin çapasıyla. Anahtar bir yol adı, değer o yolun kendi
 * kaynağında yazılı olması ZORUNLU cümle parçasıdır.
 */
const KAPISIZ_MUAFIYET: Record<string, { neden: string; kaynakCapasi: string }> = {
  'features/subscription/subscription-restore.service.ts': {
    neden:
      'RESTORE SATIŞ DEĞİL TESLİMDİR. Para ZATEN alınmış; kapı koymak ödemiş ' +
      'oyuncuyu hakkından eder — "para kaybı sınıfı". Kalkanın kendi kuralı da ' +
      'aynı: engel yalnız SATIŞI kapatır, KAZANILMIŞ HAK etkilenmez.',
    kaynakCapasi: 'burada kapı ASLA olmaz',
  },
};

// ── Ölçüm (disk BİR KEZ okunur) ─────────────────────────────────────────

const guardHam = fs.readFileSync(GUARD, 'utf-8');
const srcDosyalari: KaynakDosya[] = tsDosyalari(SRC).map(p => ({
  rel: path.relative(SRC, p).split(path.sep).join('/'),
  ham: fs.readFileSync(p, 'utf-8'),
}));

describe('Kalkan yüzey union\'ı — liste kaynağın İLERİSİNE geçemez', () => {
  const uyeler = uyeleriAyikla(guardHam);
  const uretilen = uretilenleriAyikla(guardHam);

  it('🔴 VAKUM KORUMASI: ayrıştırıcılar gerçekten bir şey buldu', () => {
    // Bozuk regex ile "her şey yolunda" AYNI ŞEKLE sahiptir: boş küme boş
    // kümeye eşittir ve set-eşitliği testi SESSİZCE yeşil kalırdı.
    expect(guardHam.length).toBeGreaterThan(5000);
    expect(uyeler.length).toBeGreaterThanOrEqual(10);
    // Adlar SABİT literal olarak aranır — sayı tek başına bir iddia taşımaz.
    expect(uyeler).toEqual(
      expect.arrayContaining([
        'caravanItem',
        'packDefinition',
        'subscriptionPlan',
        'offerTemplate',
        'seasonPremium',
        'teslimSabiti',
        'seasonWindow',
        'topUp',
        'tierGrant',
        'storeProduct',
      ]),
    );
    // Gövde union'dan ÇOK daha fazla üretim yeri taşır (bir yüzey birden çok
    // kuralda üretilir); üretim sayısı üye sayısının altına düşemez.
    expect(uretilen.length).toBeGreaterThanOrEqual(uyeler.length);
    expect(new Set(uyeler).size).toBe(uyeler.length); // union'da tekrar YOK
  });

  it('union üyesi ↔ gövdede ÜRETİLEN yüzey — küme eşitliği', () => {
    const uyeKume = [...new Set(uyeler)].sort();
    const uretilenKume = [...new Set(uretilen)].sort();
    expect({
      olu_uye: uyeKume.filter(u => !uretilenKume.includes(u)),
      union_disi_uretim: uretilenKume.filter(u => !uyeKume.includes(u)),
      neden:
        'Union\'da yazılı olup gövdede hiç üretilmeyen yüzey ÖLÜ LİSTEDİR: ' +
        'kalkan kapsamadığı bir yüzeyi kapsıyormuş gibi gösterir. Tersi ise ' +
        'union\'ın gerçeğin gerisinde kaldığı anlamına gelir.',
    }).toMatchObject({ olu_uye: [], union_disi_uretim: [] });
    expect(uretilenKume).toEqual(uyeKume);
  });

  it('MUTASYON: union\'a hiç üretilmeyen bir üye eklenirse nöbet KIRMIZI', () => {
    // Gerçek kaynak metnine uygulanan gerçek mutasyon — kurgusal örnek değil.
    const mutant = guardHam.replace("    | 'storeProduct';", "    | 'zzTest'\n    | 'storeProduct';");
    expect(mutant).not.toBe(guardHam); // mutasyon GERÇEKTEN uygulandı mı

    const mUyeler = [...new Set(uyeleriAyikla(mutant))].sort();
    const mUretilen = [...new Set(uretilenleriAyikla(mutant))].sort();
    expect(mUyeler).toContain('zzTest');
    expect(mUretilen).not.toContain('zzTest');
    expect(mUretilen).not.toEqual(mUyeler); // ← bugünkü iddia bu mutantta DÜŞER
  });

  it('MUTASYON: gövdede üretilip union\'da olmayan yüzey de KIRMIZI', () => {
    // Ters yön: yeni bir kural yazılıp union güncellenmezse.
    const mutant = guardHam.replace("surface: 'topUp',", "surface: 'yeniYuzey',");
    expect(mutant).not.toBe(guardHam);

    const mUyeler = [...new Set(uyeleriAyikla(mutant))].sort();
    const mUretilen = [...new Set(uretilenleriAyikla(mutant))].sort();
    expect(mUretilen).toContain('yeniYuzey');
    expect(mUretilen).not.toEqual(mUyeler);
  });
});

describe('Satış yolunun DOĞUM-ANI kapısı — makbuzu doğrulayan her yol kalkana sorar', () => {
  const satisYollari = satisYollariniCikar(srcDosyalari);
  const yolAdlari = satisYollari.map(y => y.rel);

  it('🔴 VAKUM KORUMASI: tarama gerçekten koştu ve BİLİNEN yolları buldu', () => {
    // "Hiç satış yolu yok" ile "tarayıcı bozuk" aynı şekle sahiptir; ikisini
    // ayıran tek şey ADIYLA aranan bilinen yollardır.
    expect(srcDosyalari.length).toBeGreaterThan(100);
    expect(satisYollari.length).toBeGreaterThanOrEqual(3);
    expect(yolAdlari).toEqual(
      expect.arrayContaining([
        'features/purchase/purchase.service.ts',
        'features/subscription/subscription-purchase.service.ts',
        'features/subscription/subscription-restore.service.ts',
      ]),
    );
    // Her yolun `validate(` konumu gerçekten bulundu (regex sessizce -1 dönmedi).
    expect(satisYollari.filter(y => y.validateIdx < 0)).toEqual([]);
  });

  it('muaf OLMAYAN her satış yolu en az BİR kalkan kapısı anıyor', () => {
    const kapisiz = satisYollari
      .filter(y => !(y.rel in KAPISIZ_MUAFIYET))
      .filter(y => y.kapiIdx < 0)
      .map(y => y.rel);
    expect({
      yollar: yolAdlari,
      kapisiz,
      neden:
        'Sağlayıcıya validate( diyen dosya bir makbuzu paraya çeviriyor demektir. ' +
        'Kalkana hiç sormayan yeni bir satış yolu, kalkanın doğru hesapladığı ' +
        'engelin ETRAFINDAN dolaşır — engel var, kimse sormuyor.',
    }).toMatchObject({ kapisiz: [] });
  });

  it('kapı ÖDEMEDEN ÖNCE okunuyor (D1) — validate\'in ALTINA kayamaz', () => {
    const gecKapi = satisYollari
      .filter(y => !(y.rel in KAPISIZ_MUAFIYET) && y.kapiIdx >= 0)
      .filter(y => y.kapiIdx > y.validateIdx)
      .map(y => ({ rel: y.rel, kapiIdx: y.kapiIdx, validateIdx: y.validateIdx }));
    expect({
      gecKapi,
      neden:
        'Kapı sağlayıcı doğrulamasından SONRA çalışırsa reddetme "para alındı, ' +
        'mal yok"u ÜRETİR. Kalkanın kendi yorumu: engel ÖDEME ÖNCESİ durur.',
    }).toMatchObject({ gecKapi: [] });
  });

  it('MUAFİYET DÜRÜSTLÜĞÜ: bayat değil · yalan değil · gerekçesi kaynakta', () => {
    const muafYollar = Object.keys(KAPISIZ_MUAFIYET);
    expect(muafYollar.length).toBeGreaterThan(0); // boş liste her şeyi "muaf" saymaz

    // (a) BAYAT: muafiyet bugünün satış-yolu kümesinde karşılığı olmalı.
    const bayat = muafYollar.filter(r => !yolAdlari.includes(r));

    // (b) YALAN: muaf dosyada bir kapı BELİRDİYSE muafiyetin gerekçesi çürümüştür.
    const yalan = satisYollari
      .filter(y => y.rel in KAPISIZ_MUAFIYET && y.kapiIdx >= 0)
      .map(y => ({ rel: y.rel, kapilar: y.kapiAdlari }));

    // (c) GEREKÇESİZ: muafiyet TESTTE değil KAYNAKTA yaşamalı.
    const capasiz = muafYollar.filter(r => {
      const dosya = srcDosyalari.find(d => d.rel === r);
      return !dosya || !dosya.ham.includes(KAPISIZ_MUAFIYET[r].kaynakCapasi);
    });

    expect({
      bayat,
      yalan,
      capasiz,
      neden:
        'Muafiyet listesi elle yazılır ama elle denetlenmez: bayat kayıt listeyi ' +
        'kaynağın ilerisine taşır, muaf dosyada beliren bir kapı gerekçeyi çürütür, ' +
        'kaynakta yazılı olmayan gerekçe ise yalnız testin hafızasında yaşar.',
    }).toMatchObject({ bayat: [], yalan: [], capasiz: [] });
  });

  it('MUTASYON: satış yolundan kapı silinirse nöbet KIRMIZI', () => {
    const hedef = 'features/subscription/subscription-purchase.service.ts';
    const mutantlar = srcDosyalari.map(d =>
      d.rel === hedef
        ? { ...d, ham: d.ham.replace(/\bis\w*Blocked\s*\(/g, 'Boolean(false && ') }
        : d,
    );
    // Mutasyon GERÇEKTEN uygulandı mı — yoksa test kendi hiçliğini ölçerdi.
    expect(mutantlar.find(d => d.rel === hedef)!.ham).not.toBe(
      srcDosyalari.find(d => d.rel === hedef)!.ham,
    );

    const mYollar = satisYollariniCikar(mutantlar);
    const kapisiz = mYollar
      .filter(y => !(y.rel in KAPISIZ_MUAFIYET) && y.kapiIdx < 0)
      .map(y => y.rel);
    expect(kapisiz).toContain(hedef); // ← bugünkü "kapisiz: []" iddiası DÜŞER
  });

  it('MUTASYON: kapı validate\'in ALTINA kayarsa nöbet KIRMIZI', () => {
    const hedef = 'features/purchase/purchase.service.ts';
    const asil = srcDosyalari.find(d => d.rel === hedef)!;
    // Kapı çağrılarını "sonraya taşımanın" metin karşılığı: gövdedeki tüm
    // kapı adlarını söküp dosyanın SONUNA bir çağrı olarak eklemek.
    const mutantHam =
      asil.ham.replace(/\bis(\w*)Blocked\s*\(/g, 'is$1Kapali(') +
      '\nvoid isProductBlocked("sonda");\n';
    const mutantlar = srcDosyalari.map(d => (d.rel === hedef ? { ...d, ham: mutantHam } : d));
    expect(mutantHam).not.toBe(asil.ham);

    const mYollar = satisYollariniCikar(mutantlar);
    const y = mYollar.find(x => x.rel === hedef)!;
    expect(y.kapiIdx).toBeGreaterThan(y.validateIdx); // ← "gecKapi: []" iddiası DÜŞER
  });

  it('MUTASYON: muaf dosyaya kapı eklenirse MUAFİYET YALANI yakalanır', () => {
    const hedef = 'features/subscription/subscription-restore.service.ts';
    const asil = srcDosyalari.find(d => d.rel === hedef)!;
    const mutantHam = asil.ham.replace(
      'const validationResult = await storeProviderService.validate({',
      'if (isProductBlocked(productId)) throw new Error("x");\n    const validationResult = await storeProviderService.validate({',
    );
    expect(mutantHam).not.toBe(asil.ham);

    const mYollar = satisYollariniCikar(
      srcDosyalari.map(d => (d.rel === hedef ? { ...d, ham: mutantHam } : d)),
    );
    const yalan = mYollar.filter(y => y.rel in KAPISIZ_MUAFIYET && y.kapiIdx >= 0);
    expect(yalan.map(y => y.rel)).toContain(hedef); // ← "yalan: []" iddiası DÜŞER
  });

  it('MUTASYON: yerel import adı değişse de yol BULUNUR (ad varsayımı yok)', () => {
    // Nöbetin `storeProviderService` adını VARSAYMADIĞININ kanıtı: adı
    // değiştirilen dosya hâlâ satış yolu olarak sayılmalı.
    const hedef = 'features/purchase/purchase.service.ts';
    const asil = srcDosyalari.find(d => d.rel === hedef)!;
    const mutantHam = asil.ham.replace(/\bstoreProviderService\b/g, 'sp');
    expect(mutantHam).not.toBe(asil.ham);

    const mYollar = satisYollariniCikar(
      srcDosyalari.map(d => (d.rel === hedef ? { ...d, ham: mutantHam } : d)),
    );
    expect(mYollar.map(y => y.rel)).toContain(hedef);
  });
});
