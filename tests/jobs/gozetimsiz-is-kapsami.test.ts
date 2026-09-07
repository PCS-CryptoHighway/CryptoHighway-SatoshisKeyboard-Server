/**
 * GÖZETİMSİZ İŞ KAPSAMI — hiçbir cron KÖR DOĞMAZ (2026-09-07)
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * PK-guvenlik-03 bir ANEKDOT taşıyordu: *"8 gözetimsiz işten biri tamamen
 * kör"*. Anekdot sayıya çevrildi ([[feedback_ham_sayi_yaniltir]]): 11 zamanlı
 * işin tam **1'i** test dosyasına hiç dokunulmamıştı — ve gösterdiği adres
 * (aylık grant) YANLIŞTI; kör olan **fiyat proxy'siydi**. O kalem kapatıldı.
 *
 * Ama TEK BİR kalemi kapatmak deseni kapatmaz. Bir sonraki cron da kör
 * doğabilir ve kimse fark etmez — çünkü "test yok" bir hata üretmez, bir
 * SESSİZLİK üretir. Bu dosya o sessizliği bir kırmızıya çevirir.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 `scheduler.ts`in KURDUĞU her iş için, `tests/` altında o iş
 *       modülünü IMPORT eden en az bir dosya olmalı.
 *       ⚠ "adı geçiyor" DEĞİL "import ediliyor": yorumda geçen bir ad kanıt
 *         değildir ([[feedback_yorum_kodu_taklit_eder]]).
 * 2. 🔴 Zamanlanmış iş sayısı TABANIN ALTINA düşemez — bir cron sessizce
 *       sökülürse bu süit haber verir (mandal).
 * 3. 🔴 Ölçüm VAKUMDA koşamaz: hiç iş dosyası bulunamazsa ya da scheduler
 *       okunamazsa süit KIRILIR (0 kontrol bir başarı değil bir körlüktür).
 */
import fs from 'fs';
import path from 'path';

const KOK = path.join(__dirname, '../..');
const JOBS = path.join(KOK, 'src/jobs');
const TESTS = path.join(KOK, 'tests');

/** `scheduler.ts` bu işi GERÇEKTEN kuruyor mu (import + gövdede çağrı). */
const scheduler = fs.readFileSync(path.join(JOBS, 'scheduler.ts'), 'utf8');

const jobDosyalari = fs.readdirSync(JOBS).filter(f => f.endsWith('.job.ts'));

/** tests/ ağacındaki tüm .ts dosyaları (yinelemeli). */
const testDosyalari: string[] = [];
(function gez(d: string) {
  for (const ad of fs.readdirSync(d)) {
    const p = path.join(d, ad);
    if (fs.statSync(p).isDirectory()) gez(p);
    else if (p.endsWith('.ts')) testDosyalari.push(p);
  }
})(TESTS);

const disaAcilanlar = (src: string) =>
  [...src.matchAll(/export\s+(?:const|async\s+function|function)\s+(\w+)/g)].map(m => m[1]);

type Kayit = { dosya: string; zamanli: boolean; testler: string[] };

const kayitlar: Kayit[] = jobDosyalari.map(f => {
  const src = fs.readFileSync(path.join(JOBS, f), 'utf8');
  const adlar = disaAcilanlar(src);
  const modul = f.replace(/\.ts$/, ''); // ör. "coingecko.proxy.job"
  // Zamanlı = scheduler hem IMPORT ediyor hem de dışa açılan bir adı çağırıyor.
  const importli = scheduler.includes(`./${modul}`);
  const cagrili = adlar.some(a => new RegExp(`\\b${a}\\s*\\(`).test(scheduler));
  const testler = testDosyalari.filter(t => fs.readFileSync(t, 'utf8').includes(`jobs/${modul}`));
  return { dosya: f, zamanli: importli && cagrili, testler };
});

/** KÖR = scheduler kuruyor AMA hiçbir test dosyası import etmiyor. */
const korleriBul = (liste: Kayit[]) =>
  liste.filter(k => k.zamanli && k.testler.length === 0).map(k => k.dosya);

describe('gözetimsiz iş kapsamı — kör cron yok', () => {
  it('§0 · VAKUM: ölçüm gerçekten veri gördü mü', () => {
    expect(jobDosyalari.length).toBeGreaterThanOrEqual(10);
    expect(testDosyalari.length).toBeGreaterThanOrEqual(200);
    expect(scheduler.length).toBeGreaterThan(5000);
    // En az bir iş zamanlı olmalı; hiçbiri değilse ayıklayıcı kırılmıştır.
    expect(kayitlar.filter(k => k.zamanli).length).toBeGreaterThanOrEqual(10);
  });

  it("§1 · scheduler'ın kurduğu HER işin en az bir testi var", () => {
    expect(korleriBul(kayitlar)).toEqual([]);
  });

  it('§1b · KONTROL ÖRNEĞİ: dedektör kör bir işi GERÇEKTEN görüyor', () => {
    // 🔴 Bu sınav bir mutasyonun doğurduğu kusurdan geldi. `kor` hesabı
    // boşaltıldığında (MK3) §1 YEŞİL kalıyordu: yani "kör iş yok" iddiası
    // dedektör susturulunca da doğru görünüyordu — boş kümede her iddia
    // doğrudur ([[feedback_vakum_basari]]). Dedektör artık AYRI bir
    // fonksiyondur ve UYDURMA bir kör işle sınanır: bulamazsa §1 SÜSTÜR.
    const uydurma: Kayit = {
      dosya: 'kontrol-ornegi.job.ts',
      zamanli: true,
      testler: [],
    };
    expect(korleriBul([...kayitlar, uydurma])).toEqual(['kontrol-ornegi.job.ts']);
    // Ve testi OLAN bir iş kör sayılmamalı — dedektör her şeye kızmıyor.
    expect(korleriBul([{ ...uydurma, testler: ['x.test.ts'] }])).toEqual([]);
    // Zamanlı OLMAYAN bir iş de kör sayılmaz (kurulmayan cron borç değildir).
    expect(korleriBul([{ ...uydurma, zamanli: false }])).toEqual([]);
  });

  it('§2 · zamanlı iş sayısı TABANIN altına düşmedi (mandal)', () => {
    // Ölçüldü 2026-09-07: 11. Bir cron sessizce sökülürse bu satır haber verir.
    const TABAN = 11;
    expect(kayitlar.filter(k => k.zamanli).length).toBeGreaterThanOrEqual(TABAN);
  });

  it("§3 · fiyat proxy'si artık ADIYLA çivili (bu turun kapattığı kalem)", () => {
    const cg = kayitlar.find(k => k.dosya === 'coingecko.proxy.job.ts');
    expect(cg).toBeDefined();
    expect(cg!.zamanli).toBe(true);
    expect(cg!.testler.length).toBeGreaterThanOrEqual(1);
  });
});
