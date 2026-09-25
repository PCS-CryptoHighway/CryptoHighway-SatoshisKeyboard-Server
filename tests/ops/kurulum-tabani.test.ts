/**
 * 🔴 M-2 · SIFIRDAN KURULUM — ve neden migration zinciri BUNU YAPAMIYOR.
 *
 * ═══ ÖLÇÜLEN KUSUR (2026-08-30) ══════════════════════════════════════════
 * `prisma/migrations/` 158 klasör taşıyor ama **143 modelin 23'ünü hiçbiri
 * YARATMIYOR** — içlerinde ekonominin kalbi var: `MemoryCore` ailesinin
 * ALTISI (`MemoryCore`, `…PoolBalance`, `…Distribution`, `…Ledger`,
 * `…Snapshot`, `…Transaction`), `ActiveMission`, `Mission*`, `ExchangeOrder`.
 *
 * Ve sebebi de ölçümde görünüyor: **28 tablo yaratılmış ama şemada karşılığı
 * yok** ⇒ erken dönemde `prisma db push` kullanılmış, migration'lar sonradan
 * başlamış. O yüzden erken tablolar hiçbir migration'da doğmuyor.
 *
 * ⇒ **Boş bir veritabanı migration'lardan KURULAMAZ.** Prod bugün güvende
 * (156 uygulanmış · BLOKLAYAN 0) ama felaket kurtarma, yeni ortam, temiz CI —
 * üçü de imkânsız. Ve **hiçbir kapı bunu ölçmüyordu**.
 *
 * ═══ NEDEN ZİNCİR YENİDEN YAZILMADI (karar, ihmal değil) ═════════════════
 * Kanonik çözüm "squash-baseline"dır: 158 migration arşivlenir, tek bir
 * `0_baseline` konur, mevcut ortamlarda `migrate resolve --applied` koşulur.
 * ⚠ AMA prod'un `_prisma_migrations` tablosunda **156 satır** var ve
 * klasörleri kaybolunca `migrate deploy`in ne yapacağı **ÖLÇÜLMEDİ**. Yanlış
 * çıkarsa sonuç bir veri kaybı değil ama **her deploy kilitlenir**.
 * Varsayımla prod'un dağıtım hattına dokunmak, bu deponun kayıtlı en pahalı
 * kusur sınıfıdır ([[feedback_vakum_basari]] · [[feedback_yokluk_iddiasi]]).
 *
 * ⇒ Bu tur **yeteneği** geri getiriyor, **tarihi** yeniden yazmıyor:
 * `prisma/kurulum-tabani.sql` şemanın TAMAMINI boş bir DB'de kurar.
 * Yerel kanıt alındı: boş DB'ye uygulandı → **143 public tablo** doğdu.
 * Zincirin tarihsel kırıklığı AÇIK YAZILIYOR, gizlenmiyor.
 *
 * ═══ BU NÖBET NEYİ ÇİVİLER ═══════════════════════════════════════════════
 * Tabanın **BAYATLAMASINI** engeller: şemaya yeni bir model eklenip tabana
 * eklenmezse, "sıfırdan kurulabilir" iddiası sessizce yalan olur — tam da
 * bugün düzeltilen kusurun aynısı ([[feedback_var_olmak_anlamli_degil]]).
 */
import fs from 'fs';
import path from 'path';

const KOK = process.cwd();
const SEMA = path.join(KOK, 'prisma/schema.prisma');
/**
 * ⚠ TEK KAYNAK. Taban bir ara dosyada (`prisma/kurulum-tabani.sql`) da
 * duruyordu; **kaldırıldı**. Aynı gerçeğin iki kopyası, bu deponun bugün
 * üç ayrı yerde kapattığı kusur sınıfının ta kendisidir (Gold tier-2 ·
 * cüzdanın iki defteri · tasarım-belgesi ↔ kod). Taban artık YALNIZ
 * zincirin kendisinde yaşar.
 */
const TABAN = path.join(KOK, 'prisma/migrations/0_baseline/migration.sql');

const sema = fs.readFileSync(SEMA, 'utf-8');
const taban = fs.readFileSync(TABAN, 'utf-8');

/** Model adı → tablo adı (`@@map` varsa o kazanır). */
function modelTablolari(): Map<string, string> {
  const m = new Map<string, string>();
  const re = /^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm;
  let x: RegExpExecArray | null;
  while ((x = re.exec(sema))) {
    const map = x[2].match(/@@map\("([^"]+)"\)/);
    m.set(x[1], map ? map[1] : x[1]);
  }
  return m;
}

function tabandaYaratilanlar(): Set<string> {
  const s = new Set<string>();
  const re = /CREATE TABLE(?:\s+IF NOT EXISTS)?\s+"?([A-Za-z_][A-Za-z0-9_]*)"?/g;
  let x: RegExpExecArray | null;
  while ((x = re.exec(taban))) s.add(x[1]);
  return s;
}

describe('M-2 · sıfırdan kurulum tabanı', () => {
  // 🔴 VAKUM İLK: taban dosyası gerçekten dolu mu? Boş bir dosyada "eksik
  // model yok" iddiası da boşluğa bakar (`all([])` sınıfı).
  it('VAKUM — taban dosyası gerçek gövde taşıyor', () => {
    expect(taban.length).toBeGreaterThan(50_000);
    expect(tabandaYaratilanlar().size).toBeGreaterThan(100);
  });

  it('VAKUM — şemadan model çıkarımı çalışıyor', () => {
    expect(modelTablolari().size).toBeGreaterThan(100);
  });

  it('🔴 ŞEMADAKİ HER MODELİN tabanda bir CREATE TABLE`ı var', () => {
    const yaratilan = tabandaYaratilanlar();
    const eksik = [...modelTablolari().entries()]
      .filter(([, tablo]) => !yaratilan.has(tablo))
      .map(([ad]) => ad);
    expect(eksik).toEqual([]);
  });

  it('taban ile şema AYNI sayıda tablo tanımlar (fazlalık da bayatlıktır)', () => {
    expect(tabandaYaratilanlar().size).toBe(modelTablolari().size);
  });

  /**
   * 🔒 ZİNCİR ARTIK TAM — ve TAM KALMAK ZORUNDA.
   *
   * 🪞 BU İDDİA BİR KEZ DEĞİŞTİ VE DEĞİŞMESİ TASARIMDI. İlk yazımda
   * `toBe(23)` diyordu: kusuru ÖLÇÜYORDU, çünkü zincir 23 modeli
   * yaratmıyordu. Zincir aynı turda onarılınca kapı **kendiliğinden kırmızı
   * yandı** (`Expected 23 · Received 0`) ve kaydı güncellemeye zorladı.
   * ⇒ *"23"* bir yorumda yaşasaydı bugün hâlâ orada duruyor olurdu; bir
   * TESTTE yaşadığı için **bayatlayamadı** ([[feedback_satir_referansi_curur]]).
   *
   * BUGÜNKÜ GERÇEK: `prisma/migrations/` yalnız `0_baseline` taşır ve o
   * şemanın TAMAMINI yaratır. Kanıt yerel olarak alındı: boş DB'de
   * `prisma migrate deploy` → *"All migrations have been successfully
   * applied"* · 143 tablo (+`_prisma_migrations`) · şema↔DB farkı YOK
   * (tek çıktı `CREATE SCHEMA IF NOT EXISTS "public"` boilerplate'i).
   *
   * ⚠ Eski 159 migration SİLİNMEDİ, `prisma/migrations-arsiv/`e TAŞINDI —
   * tarih git'te ve diskte durur ([[feedback_transform_dont_delete]]).
   */
  it('🔴 migration zinciri ŞEMANIN TAMAMINI yaratır (eksik: 0)', () => {
    const dizin = path.join(KOK, 'prisma/migrations');
    const yaratilan = new Set<string>();
    for (const ad of fs.readdirSync(dizin)) {
      const dosya = path.join(dizin, ad, 'migration.sql');
      if (!fs.existsSync(dosya)) continue;
      const sql = fs.readFileSync(dosya, 'utf-8');
      const re = /CREATE TABLE(?:\s+IF NOT EXISTS)?\s+"?([A-Za-z_][A-Za-z0-9_]*)"?/g;
      let x: RegExpExecArray | null;
      while ((x = re.exec(sql))) yaratilan.add(x[1]);
    }
    expect(yaratilan.size).toBeGreaterThan(100); // vakum: zincir gerçekten okundu
    const eksik = [...modelTablolari().entries()]
      .filter(([, t]) => !yaratilan.has(t))
      .map(([ad]) => ad);
    expect(eksik).toEqual([]);
  });

  it('tarih SİLİNMEDİ — eski zincir arşivde duruyor', () => {
    const arsiv = path.join(KOK, 'prisma/migrations-arsiv');
    expect(fs.existsSync(arsiv)).toBe(true);
    expect(fs.readdirSync(arsiv).length).toBeGreaterThan(100);
  });

  /**
   * 🔴🔴 EN PAHALI KÖR NOKTA — ŞEMA BÜTÜN GERÇEK DEĞİLDİR.
   *
   * Taban `migrate diff --from-schema-datamodel` ile üretilir ve o araç SQL'i
   * ŞEMADAN türetir. **Kısmi (WHERE'li) unique index şemada ifade edilemez**
   * ⇒ üretilen tabanda YOKTUR. Squash'ın ilk turunda tam bu oldu: sıfırdan
   * kurulan DB, iki CANLI para korumasından yoksun doğuyordu
   * (`ActiveMission_mission_tek_acik_pozisyon` = çift pozisyon ·
   * `Refund_purchase_tek_yururlukte` = çift iade).
   *
   * 🪞 Ve *"şema ↔ DB farkı yok"* kanıtım **şemaya göre** doğruydu — eksiği
   * gören ben değil TAM SÜİT KAPISI oldu ([[feedback_vakum_basari]]).
   * ⚠ İlk taramam da vakumdu: tek-satırlık `grep '...WHERE'`, `WHERE` alt
   * satırda olduğu için **hiçbirini** bulamadı; 0 çıkması temizlik değil
   * KÖRLÜKTÜ. Doğrusu ifadeleri noktalı virgülle bölmektir.
   *
   * Bu nöbet o kaybı YAPISAL olarak imkânsız kılar: arşivdeki her şemadışı
   * artefakt tabanda da bulunmalı.
   */
  it('🔴 şemanın İFADE EDEMEDİĞİ her koruma tabanda da var', () => {
    const arsiv = path.join(KOK, 'prisma/migrations-arsiv');
    const desenler: Array<[string, RegExp]> = [
      ['kısmi index', /CREATE\s+(?:UNIQUE\s+)?INDEX[\s\S]*?WHERE/i],
      ['trigger', /CREATE\s+(?:OR REPLACE\s+)?TRIGGER/i],
      ['function', /CREATE\s+(?:OR REPLACE\s+)?FUNCTION/i],
      ['view', /CREATE\s+(?:OR REPLACE\s+)?VIEW/i],
      ['extension', /CREATE\s+EXTENSION/i],
    ];

    /** Adlandırılmış artefaktın ADINI çeker (index adı vb.). */
    const adCek = (ifade: string): string | null => {
      // `IF NOT EXISTS` idempotent göç kalıbıdır (2.0 göçleri onunla yazılır);
      // onu tanımayan desen adı düşürür ve artefakt SESSİZCE sayım dışı kalır.
      const m = ifade.match(/CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?"([^"]+)"/i);
      return m ? m[1] : null;
    };

    const bulunanlar: string[] = [];
    for (const d of fs.readdirSync(arsiv)) {
      const dosya = path.join(arsiv, d, 'migration.sql');
      if (!fs.existsSync(dosya)) continue;
      // Yorumlar atılır, sonra İFADELERE bölünür — çok satırlı SQL tek satırlık
      // bir regex'e sığmaz ve sığdırmaya çalışmak bu kusurun kendisiydi.
      const temiz = fs.readFileSync(dosya, 'utf-8').replace(/--[^\n]*/g, '');
      for (const ifade of temiz.split(';')) {
        if (!desenler.some(([, re]) => re.test(ifade))) continue;
        const ad = adCek(ifade);
        if (ad) bulunanlar.push(ad);
      }
    }

    // 🔴 VAKUM: tarama gerçekten bir şey buluyor mu? Bulmuyorsa "hepsi tabanda"
    // iddiası boşluğa bakar — ilk denememde tam bu oldu.
    expect(bulunanlar.length).toBeGreaterThan(0);

    const eksik = bulunanlar.filter(ad => !taban.includes(`"${ad}"`));
    expect(eksik).toEqual([]);
  });
});
