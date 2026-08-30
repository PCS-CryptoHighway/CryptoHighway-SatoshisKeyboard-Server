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
const TABAN = path.join(KOK, 'prisma/kurulum-tabani.sql');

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
   * 🔒 KUSURUN KENDİSİ ÇİVİLENİYOR — bu iddia BİLEREK "eksik var" der.
   *
   * Migration zinciri bugün 23 modeli yaratmıyor. Bu satır o gerçeği ÖLÇER:
   * sayı DÜŞERSE (biri zinciri onarmışsa) nöbet kırmızı yanar ve kayıt
   * güncellenmeye zorlanır — yani "23" bayat bir not olarak yaşayamaz.
   * ⚠ Sayı ARTARSA da kırmızı yanar: yeni bir model migration'sız doğmuş
   * demektir.
   */
  it('migration zincirinin kapsamı ÖLÇÜLÜ kalır (bugün: 23 model yaratıcısız)', () => {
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
    expect(yaratilan.size).toBeGreaterThan(100); // vakum: migration'lar okundu
    const eksik = [...modelTablolari().values()].filter(t => !yaratilan.has(t));
    expect(eksik.length).toBe(23);
  });
});
