import { readFileSync, readdirSync, existsSync } from 'fs';
import { resolve } from 'path';

/**
 * 🔴 ADI DOĞRULAMA OLAN BETİK, KAPISIZ YAZAMAZ (0.13 · PK-guvenlik-09 · 2026-09-07).
 *
 * ═══ KALEM BAYAT ÇIKTI, AMA BİR AÇIK BIRAKTI ═════════════════════════════
 * 0.13'ün üç alt-iddiası da inmiş:
 *   · `deploy-prod.sh` — MÜHÜR KODLA zorlanıyor (mührü basar, `exit 1`);
 *     özgün gövde git'te. "Sökülsün" isteği özünde karşılanmış ve silmek
 *     üç prod kesintisinin dersini taşıyan mezar taşını silmek olurdu.
 *   · BUILD_OK — `deploy.sh` artık pm2'nin GERÇEK giriş noktalarına bakıyor
 *     (`dist/server.js` + worker), tek satırlık `dist/app.js` değil.
 *   · prod'a yazan "doğrulama" betikleri — DÖRDÜ DE kapılı.
 *
 * ⚠ VE BU DOSYA BİR YANLIŞ ALARMIN ÜRÜNÜDÜR. Tarayıcım dördünü de "kapısız"
 * bildirdi; sebep bendeydi: yalnız `dry-run` sözcüğünü arıyordum. Gerçek
 * kapılar DÖRT AYRI sözlükle yazılmış:
 *      `--apply` · `--execute` · `ALLOW_SANDBOX=1` · DATABASE_URL host kontrolü
 * Dosyaları OKUYUNCA ihlal olmadığı görüldü ([[feedback_ham_sayi_yaniltir]]).
 *
 * ═══ GERÇEK AÇIK ═════════════════════════════════════════════════════════
 * Dördü de kendi kapısını AYRI icat etmiş ve **beşincisinin kapı taşımasını
 * garanti eden hiçbir şey yok.** Bir gün `audit-…ts` adında, yazan ve kapısız
 * bir betik eklenirse hiçbir şey kırılmaz — ta ki biri onu prod'a çevirene
 * kadar. Bu nöbet o sınıfı kapatır: kapı ÇEŞİDİNİ dayatmaz (var olan dördünü
 * bozmaz), yalnız KAPI OLMASINI şart koşar.
 */

const KOK = resolve(__dirname, '../..');

/** Adı "bir bakayım" çağrıştıran betikler — kaza ile çalıştırılan sınıf. */
const DOGRULAMA_ADI = /(audit|check|verify|report|reconcile|doctor|denetim|olcum|scan)/i;

/** Gerçekten YAZAN çağrılar. */
const YAZMA = /\.(create|createMany|update|updateMany|upsert|delete|deleteMany|executeRaw|executeRawUnsafe)\s*\(/;

/**
 * KABUL EDİLEN KAPI SÖZLÜKLERİ — dördü de sahadan ÖLÇÜLDÜ, uydurulmadı.
 * Yeni bir betik bunlardan BİRİNİ taşımalı; hangisini seçtiği ona kalmış.
 */
const KAPILAR = [
  /--apply/,
  /--execute/,
  /ALLOW_SANDBOX/,
  /DATABASE_URL/, // host/ortam kontrolü yapanlar
  /DRY[_ ]?RUN|dryRun|--dry/,
  /SCRIPT_WRITE_OK/,
];

const yorumsuz = (metin: string): string =>
  metin
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter(l => !l.trim().startsWith('//') && !l.trim().startsWith('*'))
    .join('\n');

const betikler = (): Array<{ ad: string; kod: string }> => {
  const out: Array<{ ad: string; kod: string }> = [];
  for (const dizin of ['scripts', 'src/scripts']) {
    const tam = resolve(KOK, dizin);
    if (!existsSync(tam)) continue;
    for (const ad of readdirSync(tam)) {
      if (!ad.endsWith('.ts')) continue;
      out.push({ ad: `${dizin}/${ad}`, kod: yorumsuz(readFileSync(resolve(tam, ad), 'utf8')) });
    }
  }
  return out;
};

describe('0.13 — adı doğrulama olan betik KAPISIZ yazamaz', () => {
  const hepsi = betikler();

  it('🔴 VAKUM: gerçekten geniş bir küme tarandı ve dedektör çalışıyor', () => {
    // Tarayıcının BAŞARISIZLIĞI başarısıyla aynı şekle sahiptir (0 dosya → 0 ihlal).
    expect(hepsi.length).toBeGreaterThan(50);
    // Dedektör canlı: yazan betik VAR.
    expect(hepsi.filter(b => YAZMA.test(b.kod)).length).toBeGreaterThan(10);
    // Ve doğrulama adlı betik de VAR.
    expect(hepsi.filter(b => DOGRULAMA_ADI.test(b.ad)).length).toBeGreaterThan(5);
  });

  it('🔴 VAKUM: bilinen dört betik gerçekten "yazan + doğrulama adlı" kümesinde', () => {
    // Kural yanlış daralırsa (ör. desen bozulursa) bu çapa düşer.
    const kume = hepsi
      .filter(b => DOGRULAMA_ADI.test(b.ad) && YAZMA.test(b.kod))
      .map(b => b.ad);
    for (const beklenen of [
      'scripts/audit-storefront-integrity.ts',
      'scripts/verify-rewards.ts',
      'src/scripts/check-user-cascade.ts',
    ]) {
      expect(kume).toContain(beklenen);
    }
  });

  /**
   * ⚠ BU KURAL BİR KEZ SÜSTÜ ve mutasyon onu yakaladı. İlk hâli "dosyada kapı
   * SÖZCÜĞÜ geçiyor mu" diye bakıyordu. `if (!APPLY)` bloğunu `if (false)`
   * yapan mutasyon YEŞİL geçti — çünkü `--apply` sözcüğü sabit tanımında
   * (`const APPLY = process.argv.includes('--apply')`) hâlâ duruyordu.
   * Yani kapı SÖKÜLMÜŞ ama nöbet "var" diyordu.
   *
   * Kural KULLANIMA çekildi: kapı bir KOŞULDA okunmalı. İki biçim kabul edilir:
   *   · doğrudan:   if (process.argv.includes('--apply')) …
   *   · dolaylı:    const APPLY = …'--apply'… ;  … if (!APPLY) …
   */
  const kapiKullaniliyorMu = (kod: string): boolean => {
    for (const kapi of KAPILAR) {
      const kaynak = kapi.source;
      // (a) doğrudan koşulda geçiyor mu
      const dogrudan = new RegExp(`if\\s*\\([^)]{0,120}${kaynak}`);
      if (dogrudan.test(kod)) return true;
      // (b) bir sabite atanıp o sabit koşulda okunuyor mu
      const atama = new RegExp(`const\\s+([A-Za-z_][A-Za-z0-9_]*)\\s*=[^;\\n]{0,160}${kaynak}`);
      const m = kod.match(atama);
      if (m) {
        const ad = m[1];
        // ⚠ İKİNCİ KEZ GEVŞEKTİ: eskiden `${ad} ? … : …` gibi bir ÜÇLÜ de
        // "kapı kullanılıyor" sayılıyordu. `audit-storefront-integrity` bayrağı
        // bir LOG dizesinde ternary ile okuyor; o yüzden kapıyı `if (false)`
        // yapan mutasyon YİNE yeşil geçti. Kapı bir DAL olmalı: yalnız `if`.
        if (new RegExp(`if\\s*\\(\\s*!?\\s*${ad}\\b`).test(kod)) return true;
      }
    }
    return false;
  };

  it('🔴 YAZAN her doğrulama betiği bir KAPI taşır — ve kapı KOŞULDA OKUNUR', () => {
    const kapisiz = hepsi
      .filter(b => DOGRULAMA_ADI.test(b.ad) && YAZMA.test(b.kod))
      .filter(b => !kapiKullaniliyorMu(b.kod))
      .map(b => b.ad);
    expect(kapisiz).toEqual([]);
  });

  /**
   * ⚠ BU KURAL DA SÜSTÜ. İlk mutasyonum dosyadaki İLK `exit 1`i değiştirdi —
   * ama o bir YORUM satırındaydı (*"Çalıştırılırsa … exit 1 döner"*). Yani
   * mutasyon ısırmadı ve ben "kural sağlam" sanacaktım. Kabuk yorumları
   * ayıklanıyor VE heredoc gövdesi de dışarıda bırakılıyor: mühür metninin
   * kendisi kuralı doğrulamamalı, ÇALIŞAN satır doğrulamalı.
   */
  const kabukKodu = (metin: string): string => {
    const satirlar = metin.split('\n');
    const out: string[] = [];
    // ⚠ SONLANDIRICI VARSAYILMAZ, OKUNUR. İlk yazımda "büyük harfli satır"
    // sanmıştım; `deploy.sh`in heredoc'ları öyle bitmiyor ve dedektör dosyanın
    // TAMAMINI yuttu (test tek satır gördü). Jeton `<<TOKEN`den alınır.
    let bitis: string | null = null;
    for (const l of satirlar) {
      if (bitis !== null) {
        if (l.trim() === bitis) bitis = null;
        continue;
      }
      const m = l.match(/<<-?\s*'?([A-Za-z_][A-Za-z0-9_]*)'?/);
      if (m) { bitis = m[1]; continue; }
      if (l.trim().startsWith('#')) continue;
      out.push(l);
    }
    return out.join('\n');
  };

  it('MÜHÜRLÜ deploy yolu KODLA kapalı — yalnız yorumla değil', () => {
    const yol = resolve(KOK, 'scripts/deploy-prod.sh');
    if (!existsSync(yol)) return; // silinmişse kural konusuz
    const kod = kabukKodu(readFileSync(yol, 'utf8'));
    // Mühür bir YORUM değil, çalışan bir kapı olmalı.
    expect(kod).toContain('exit 1');
    // Ve tehlikeli gövde geri gelmemeli: uzak kabuğa string komut yok.
    expect(kod).not.toMatch(/ssh_run\s+"/);
  });

  it('deploy BUILD kanıtı GERÇEK giriş noktalarına bakar (tek `app.js` değil)', () => {
    // Yorumlar AYIKLANIR: bu dosyanın yorumları kusuru ANLATIYOR ve ham metin
    // taraması onları kanıt sanardı ([[feedback_yorum_kodu_taklit_eder]]).
    const kod = kabukKodu(readFileSync(resolve(KOK, 'scripts/deploy.sh'), 'utf8'));
    expect(kod).toContain('dist/app.js');
    // ⚠ BU İDDİA BİR KEZ YANLIŞ YAZILDI ve kod haklıydı. İlk hâli literal
    // `dist/server.js` / `start:api` arıyordu — oysa `deploy.sh` giriş
    // noktalarını `package.json`ın `start:*` satırlarından TÜRETİYOR ve
    // gerekçesini yazıyor: *"buraya elle yazılsaydı kapı kendi kurulumunu
    // ölçerdi"*. Yani nöbetim, kodun bilinçle kaçındığı KÖTÜ tasarımı
    // dayatıyordu. İddia MEKANİZMAYA çekildi: türetilmiş doğrulayıcı çağrılıyor mu.
    // ⚠ ÜÇÜNCÜ KEZ GEVŞEKTİ: "jeton dosyada geçiyor mu" diye bakıyordu ve
    // `deploy_artefakt_dogrula` İKİ yerde çağrılıyor (build sonrası `dist`,
    // takas öncesi `dist.new`). Birini söken mutasyon YEŞİL geçti çünkü
    // öteki jetonu ayakta tutuyordu. İKİ KAPI DA şart: biri build'in eksik
    // artefakt üretmesini, öteki eksik bir `dist.new`in canlıya TAKAS
    // edilmesini engelliyor. Biri düşerse öbürü o deliği kapatmaz.
    expect(kod).toMatch(/deploy_artefakt_dogrula\s+dist\s/);
    expect(kod).toMatch(/deploy_artefakt_dogrula\s+dist\.new\s/);
    expect(kod).toMatch(/deploy_giris_noktasi\s+start:/);
  });
});
