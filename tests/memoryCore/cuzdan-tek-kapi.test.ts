/**
 * 🔴 M-3 · CÜZDANIN TEK KAPISI — `p1xBalance`e DOĞRUDAN yazan modül olamaz.
 *
 * ═══ KUSUR ÜÇÜNCÜ KEZ DOĞDU ═══════════════════════════════════════════════
 * `MemoryCore.p1xBalance` bağımsız bir sayı DEĞİL: deponun kendi cümlesiyle
 * (`memoryCore.service.ts § havuzVeToplam`) **havuz satırlarının TOPLAMIDIR**.
 * O dosya kusurun *"İKİNCİ KEZ"* doğduğunu yazıyor ve çözümü bir YORUM oldu.
 * Yorum kapsamı genişletmez: kusur `v3-tycoon`da **üçüncü kez** doğdu.
 *
 * [[feedback_hatirlamak_mekanizma_degil]]: *kusur ikinci kez doğduysa ilk
 * çözüm bir yorumdu.* Burada ilk İKİ çözüm de yorumdu.
 *
 * ═══ VE MEVCUT NÖBET NEDEN YAKALAMADI ════════════════════════════════════
 * `tests/mission/streak-reward-facade.test.ts` tam bu sınıfı çiviliyor — ama
 * **tek bir dosyaya** kapsanmış (`mission.progress.service.ts`). Kapsamı
 * dosyaya yazılan bir mühür, kardeş modülü sessizce muaf tutar
 * ([[feedback_muhur_kapsami_tiptir]]). Bu nöbet kapsamı ELLE yazmaz:
 * `src/features/` altındaki HER dosyayı tarar.
 *
 * ═══ TESPİT NASIL DARALTILDI (ve neden) ══════════════════════════════════
 * İlk yazımda kural *"`p1xBalance:` geçiyorsa ihlal"*ti ve `lfa.controller`ı
 * yakaladı — ama orası bir YAZIM değil, CEVAP alanı (`p1xBalance:
 * memoryCore.p1xBalance?.toString()`). Ham desen yanılttı
 * ([[feedback_ham_sayi_yaniltir]]). İhlalin gerçek şekli İKİ koşulun
 * BİRLİKTE olmasıdır: dosya `memoryCore`/`memoryCorePoolBalance` üzerinde bir
 * Prisma YAZIMI yapıyor **ve** yükünde `p1xBalance` geçiyor.
 *
 * ⚠ `lfa.controller` yine de bu bulgunun bir parçası: oyuncuya **genel
 * toplamı** gönderiyor, yani sapan bakiye ekranda GERÇEKTEN görünüyor.
 *
 * ═══ PROD ÖLÇÜMÜ (2026-08-30, salt-okur) ═════════════════════════════════
 * 74 MemoryCore'un **21'inde** toplam ≠ havuzların toplamı · sapma
 * **8,2 katrilyon P1X = ekonominin %58,9'u** · yön **21/21 tek taraflı**
 * (toplam > havuzlar). Bu bir muhasebe süsü değil **sessiz kayıp**: harcama
 * yolu (`withdrawFromPool` → `lockPoolBalance`) bakiyeyi HAVUZDAN okur ⇒
 * oyuncu o P1X'i **görüyor ama harcayamıyor**.
 */
import fs from 'fs';
import path from 'path';

const FEATURES = path.join(process.cwd(), 'src/features');
const APP = path.join(process.cwd(), 'src/app.ts');

/** Yorumları söker — bir kural YORUMDA geçtiği için nöbet yeşil kalamaz. */
function koduAyikla(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      if (i < 0) return l;
      const once = l.slice(0, i);
      return (once.match(/'/g) ?? []).length % 2 === 1 ? l : once;
    })
    .join('\n');
}

function tsDosyalari(dizin: string): string[] {
  const cikti: string[] = [];
  for (const ad of fs.readdirSync(dizin)) {
    const tam = path.join(dizin, ad);
    if (fs.statSync(tam).isDirectory()) cikti.push(...tsDosyalari(tam));
    else if (ad.endsWith('.ts') && !ad.endsWith('.types.ts')) cikti.push(tam);
  }
  return cikti;
}

/** Cüzdan tablolarına Prisma YAZIMI. */
const CUZDAN_YAZIMI = /\b(memoryCore|memoryCorePoolBalance)\.(update|updateMany|upsert|create|createMany)\b/;
/** Yükte bakiye alanı geçiyor mu (okuma `.p1xBalance` şeklindedir, iki nokta YOK). */
const BAKIYE_ALANI = /\bp1xBalance\s*:/;

/**
 * TEK MEŞRU YAZICI — gerekçesi: `havuzVeToplam` havuz satırını VE toplamı
 * aynı hamlede yazar. Dual-write'ın tek noktası orasıdır.
 * ⚠ Bu listeye dosya eklemek bir AF'tır; af gerekçesiyle birlikte yazılır.
 */
const MUAF = ['memoryCore/memoryCore.service.ts'];

/**
 * ✅ BİLİNEN BORÇ LİSTESİ BOŞ — VE BOŞALMA ANI ÖLÇÜLDÜ (2026-08-31).
 *
 * Burada `v3-exchange/exchange.service.ts` vardı: cüzdana DOĞRUDAN yazıyordu
 * (K-1 · BORÇ 2). Kayıt bir af değil bir SÖZLEŞMEYDİ — ve K-1 kapanınca
 * *"borç listesi bayat değil"* testi **kendiliğinden kırmızı yandı**, kaydı
 * temizlemeye zorladı.
 *
 * 🪞 Bu, af mekanizmasının ikinci kez kendini kanıtlaması: bir muafiyet
 * yorumda yaşasaydı bugün hâlâ orada duruyor olurdu ve gelecekteki bir
 * denetim *"exchange hâlâ borçlu"* diye okurdu. Af ancak GEREKÇESİ
 * yaşadığı sürece yaşar ([[feedback_karar_kaydi_once]]).
 *
 * ⚠ `exchange-flip-engeli` mührü AYNEN durur: K-1'in borçları kapandı ama
 * bayrak çevirmek AYRI bir karardır.
 */
const BILINEN_BORC: string[] = [];

function ihlalliDosyalar(): string[] {
  return tsDosyalari(FEATURES)
    .filter(f => {
      const kod = koduAyikla(fs.readFileSync(f, 'utf-8'));
      return CUZDAN_YAZIMI.test(kod) && BAKIYE_ALANI.test(kod);
    })
    .map(f => path.relative(FEATURES, f))
    .filter(r => !MUAF.includes(r) && !BILINEN_BORC.includes(r));
}

describe('M-3 · cüzdanın tek kapısı', () => {
  // 🔴 VAKUM İLK: tarayıcı GERÇEKTEN ihlal bulabiliyor mu? Bulamıyorsa
  // "0 ihlal" bir temizlik değil, bir KÖRLÜKTÜR (`all([])` sınıfı).
  it('VAKUM — tarayıcı bilinen yazıcıyı görebiliyor', () => {
    const kod = koduAyikla(
      fs.readFileSync(path.join(FEATURES, 'memoryCore/memoryCore.service.ts'), 'utf-8'),
    );
    expect(CUZDAN_YAZIMI.test(kod)).toBe(true);
    expect(BAKIYE_ALANI.test(kod)).toBe(true);
  });

  // 🔴 VAKUM 2: yol yanlışsa tarama sessizce hiçbir şey bulamaz ve nöbet
  // yeşil kalır.
  it('VAKUM — feature dosyaları taranıyor', () => {
    expect(tsDosyalari(FEATURES).length).toBeGreaterThan(100);
  });

  it('hiçbir feature modülü cüzdana DOĞRUDAN yazmaz', () => {
    expect(ihlalliDosyalar()).toEqual([]);
  });

  it('v3-tycoon parayı ekonomi fasadından geçirir', () => {
    const kod = koduAyikla(
      fs.readFileSync(path.join(FEATURES, 'v3-tycoon/tycoon.service.ts'), 'utf-8'),
    );
    expect(kod).toContain('applyMutationTx');
    // Havuz AÇIKÇA yazılır: varsayılan ACTIVITY'ye düşmek, parayı oyuncunun
    // harcayamadığı bir cebe koyma riskidir (harcamanın yedeği MAIN).
    expect(kod).toMatch(/pool:\s*'MAIN'/);
    // Pencere sahiplenmesi para hareketinden ÖNCE gelir (sahiplenme-ilk).
    expect(kod.indexOf('updateMany')).toBeLessThan(kod.indexOf('applyMutationTx('));
    // Ve artık cüzdana kendi eliyle dokunmuyor.
    expect(BAKIYE_ALANI.test(kod)).toBe(false);
  });

  it('idempotency anahtarı PENCEREYE çapalı, çağrı sayısına değil', () => {
    const kod = koduAyikla(
      fs.readFileSync(path.join(FEATURES, 'v3-tycoon/tycoon.service.ts'), 'utf-8'),
    );
    expect(kod).toMatch(/idempotencyKey:\s*`tycoon:\$\{userId\}:\$\{baseline\.toISOString\(\)\}`/);
  });

  // Muafiyet listesi BAYATLAYAMAZ: listedeki dosya artık yazmıyorsa af
  // gereksizdir ve sessizce bir kapıyı açık bırakır.
  it('muafiyet listesi bayat değil — muaf dosya GERÇEKTEN yazıyor', () => {
    for (const m of MUAF) {
      const kod = koduAyikla(fs.readFileSync(path.join(FEATURES, m), 'utf-8'));
      expect(CUZDAN_YAZIMI.test(kod) && BAKIYE_ALANI.test(kod)).toBe(true);
    }
  });

  // 🔒 BORÇ SÖZLEŞMESİ: borçlu modül KARANLIK kalmak zorunda. Bayrak
  // kalkarsa borç canlıya çıkar — o yüzden kapı burada.
  it('bilinen borç KARANLIK kalıyor — v3-exchange bayrak arkasında', () => {
    const app = koduAyikla(fs.readFileSync(APP, 'utf-8'));
    const mount = app.indexOf("app.use('/v3/exchange'");
    expect(mount).toBeGreaterThan(-1); // vakum: mount satırı gerçekten var
    const oncesi = app.slice(0, mount);
    const sonKapi = oncesi.lastIndexOf('if (!LFA_ONLY_LAUNCH)');
    const sonKapanis = oncesi.lastIndexOf('\n}');
    expect(sonKapi).toBeGreaterThan(sonKapanis); // mount hâlâ kapının İÇİNDE
  });

  it('borç listesi bayat değil — borçlu dosya GERÇEKTEN yazıyor', () => {
    for (const b of BILINEN_BORC) {
      const kod = koduAyikla(fs.readFileSync(path.join(FEATURES, b), 'utf-8'));
      expect(CUZDAN_YAZIMI.test(kod) && BAKIYE_ALANI.test(kod)).toBe(true);
    }
  });
});
