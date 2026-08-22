/**
 * HER İŞ DOSYASININ BİR ÇAĞIRANI VAR MI? (2026-08-21)
 *
 * ═══ KAPATTIĞI SINIF ═════════════════════════════════════════════════════
 * `src/jobs/update-item-supply.job.ts` ÖLÇÜLDÜ: dosya `node-cron` import edip
 * KENDİ İÇİNDE `cron.schedule('0 0 * * *')` çağırıyor — ama dosyayı HİÇBİR
 * yer import etmiyor. Modül hiç yüklenmediği için o kayıt HİÇ KOŞMUYOR.
 *
 * ⚠ BU KAPININ İLK YAZIMI YANLIŞ BİR SAYIYLA GEREKÇELENDİRİLDİ — aynı turda
 * ölçülüp düzeltildi ve burada duruyor ([[feedback-ham-sayi-yaniltir]]):
 * *"scheduler'da 17 cron var ama log [15] diyor, fark bu ölü modül."*
 * ÖLÇÜM: scheduler'da **16** kayıt var, sayaç **zaten dinamik**
 * (`cron.getTasks().size`), ve bu dosya scheduler'da olmadığı için o sayıya
 * hiç girmiyordu — kurulan bağ aritmetik olarak İMKÂNSIZDI. Kusur kapının
 * kendisinde değil, ona yapıştırılan hikâyedeydi: kapı sayıyla değil
 * ULAŞILABİLİRLİKLE çalışır ve o ölçüm doğruydu.
 *
 * Bu, bu oturumda ÜÇÜNCÜ kez görülen sınıf:
 *   · `isCaravanItemBlocked` / `isTopupBlocked` → 0 çağrı (kalkan kapıları)
 *   · `if (monthIndex < 1)` → clamp yüzünden ULAŞILAMAZ dal
 *   · `updateItemSupply` → import edilmeyen modülün cron'u
 * Ortak kök: **var olan ama koşmayan kod, olmayan koddan KÖTÜDÜR** — çünkü
 * okuyan kişiye "bu iş yapılıyor" der.
 *
 * ═══ NEDEN "MÜHÜR" MEKANİZMASI ══════════════════════════════════════════
 * `updateItemSupply` bilerek BAĞLANMADI, ve gerekçesi ölçüldü:
 *   · `circulatingSupply` sunucuda HİÇBİR yerde okunmuyor (grep: 0)
 *   · iOS'ta da okunmuyor (grep: 0)
 *   · prod'da 41 item'ın 41'inde değer 0 — iş hiç koşmamış
 * Yani hiç kimsenin okumadığı bir sayıyı hesaplamak için prod'a test edilmemiş
 * bir cron eklemek RİSK ekler, kazanç eklemez (GEREK-0065 dersi). Silmek de
 * yasak ([[feedback-transform-dont-delete]]). Doğru yol: **açıkça mühürlemek.**
 *
 * Kapı bu yüzden ikili: bir iş ya SCHEDULER'DA olur, ya MÜHÜRLÜ. Üçüncü hâl
 * — "ne bağlı ne mühürlü" — sessizce ölü koddur ve artık imkânsız.
 */
import fs from 'fs';
import path from 'path';

const JOBS = path.join(process.cwd(), 'src/jobs');
const SCHEDULER = path.join(JOBS, 'scheduler.ts');
const SRC = path.join(process.cwd(), 'src');

/** Yorumları söker — bir işin ADI yorumda geçiyorsa "çağrılıyor" sayılmaz. */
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

/** Taranan kaynak uzantısı — mutasyon bunu değiştirerek vakumu sınayabilir. */
const KAYNAK_UZANTI = '.ts';

/** `@mühürlü-iş` işareti — bilerek bağlanmamış işin GEREKÇELİ beyanı. */
const MUHUR = /@mühürlü-iş/;

const isDosyalari = fs
  .readdirSync(JOBS)
  .filter(f => f.endsWith('.job.ts'))
  .map(f => path.join(JOBS, f));

/** `src/` altındaki tüm .ts dosyaları (scheduler hariç). */
function tumKaynak(): string[] {
  const sonuc: string[] = [];
  const gez = (dizin: string) => {
    for (const girdi of fs.readdirSync(dizin, { withFileTypes: true })) {
      const tam = path.join(dizin, girdi.name);
      if (girdi.isDirectory()) gez(tam);
      else if (girdi.name.endsWith(KAYNAK_UZANTI) && tam !== SCHEDULER) sonuc.push(tam);
    }
  };
  gez(SRC);
  return sonuc;
}

/**
 * `src/` altında KENDİ `cron.schedule`ünü kuran HER dosya.
 *
 * ⚠ KAPI ÖNCE `src/jobs/` İLE SINIRLIYDI ve bu sınır KEYFİYDİ. Ölçüm, cron
 * kuran dosyaların `src/workers/` ve `src/features/` altında da olduğunu
 * gösterdi — biri sıralama ödülü DAĞITIYOR (`lfa-leaderboard-reward.worker`,
 * 3 kayıt), biri vitrin kalkanı (`storefront-guard`, 1 kayıt). Sınıf
 * ("var ama koşmuyor") klasöre bakmaz; kapı da bakmamalı.
 * Bugün ikisi de import ediliyor — bu genişletme bir kusur KAPATMIYOR,
 * bir KÖR NOKTAYI kapatıyor.
 */
function cronKuranDosyalar(): string[] {
  return tumKaynak().filter(f =>
    /cron\.schedule\s*\(/.test(koduAyikla(fs.readFileSync(f, 'utf-8'))),
  );
}

/** `modul` adını KODUNDA (yorumda değil) anan, kendisi dışındaki dosya sayısı. */
function ananDosyaSayisi(modul: string, kendisi: string): number {
  return tumKaynak().filter(
    f => f !== kendisi && koduAyikla(fs.readFileSync(f, 'utf-8')).includes(modul),
  ).length;
}

const schedulerKodu = koduAyikla(fs.readFileSync(SCHEDULER, 'utf-8'));

/** Dosyanın dışa açtığı çalıştırılabilir isimler. */
function disaAcilanlar(src: string): string[] {
  const kod = koduAyikla(src);
  return [
    ...[...kod.matchAll(/export\s+(?:async\s+)?function\s+(\w+)/g)].map(m => m[1]),
    ...[...kod.matchAll(/export\s+const\s+(\w+)\s*=/g)].map(m => m[1]),
  ];
}

describe('İş dosyaları — ya ZAMANLANMIŞ ya MÜHÜRLÜ, üçüncüsü yok', () => {
  it('🔴 VAKUM KORUMASI: iş dosyaları ve scheduler GERÇEKTEN okundu', () => {
    // Bu olmadan aşağıdaki döngü BOŞ listede de yeşil kalırdı.
    expect(isDosyalari.length).toBeGreaterThanOrEqual(8);
    expect(schedulerKodu.length).toBeGreaterThan(1000);
    expect(schedulerKodu).toMatch(/cron\.schedule/);
    // Yorum sökücü kör değil:
    expect(koduAyikla('const a = 1; // cron.schedule("x")')).not.toMatch(/cron\.schedule/);
  });

  it('🔴 HER iş ya scheduler tarafından ÇAĞRILIR ya MÜHÜRLÜDÜR', () => {
    const yetim: string[] = [];
    for (const dosya of isDosyalari) {
      const ham = fs.readFileSync(dosya, 'utf-8');
      if (MUHUR.test(ham)) continue; // bilerek bağlanmamış, gerekçesi dosyada
      const adlar = disaAcilanlar(ham);
      if (adlar.length === 0) continue; // dışa açılan yok — çağrılacak şey de yok
      const cagrilan = adlar.some(a => new RegExp(`\\b${a}\\s*\\(`).test(schedulerKodu));
      if (!cagrilan) yetim.push(`${path.basename(dosya)} → ${adlar.join(', ')}`);
    }
    expect({
      yetim,
      neden:
        'Var olan ama koşmayan kod, olmayan koddan KÖTÜDÜR — okuyan kişiye ' +
        '"bu iş yapılıyor" der. Ya scheduler\'a bağla, ya `@mühürlü-iş` ile ' +
        'gerekçesini yazarak mühürle.',
    }).toMatchObject({ yetim: [] });
  });

  it('MÜHÜRLÜ iş GEREKÇE taşır — mühür bir kaçış deliği değil', () => {
    const gerekcesiz: string[] = [];
    for (const dosya of isDosyalari) {
      const ham = fs.readFileSync(dosya, 'utf-8');
      if (!MUHUR.test(ham)) continue;
      // Mühürün yanında ölçüm/gerekçe olmalı: en az bir "NEDEN" ya da "ÖLÇÜLDÜ".
      if (!/NEDEN|ÖLÇÜLDÜ|ölçüldü/.test(ham)) gerekcesiz.push(path.basename(dosya));
    }
    expect({ gerekcesiz }).toMatchObject({ gerekcesiz: [] });
  });

  it('🔴 KENDİ CRON\'UNU KURAN HER DOSYA ULAŞILABİLİR — src GENELİNDE', () => {
    // Bir dosya kendi içinde `cron.schedule` çağırıyorsa, o kayıt ancak modül
    // YÜKLENİRSE doğar. Kimse import etmiyorsa kayıt hiç koşmaz — ama dosya
    // okuyan kişiye "bu iş yapılıyor" der.
    const cronKuranlar = cronKuranDosyalar();
    expect(cronKuranlar.length).toBeGreaterThanOrEqual(3); // 🔴 vakum koruması

    const ulasilamaz: string[] = [];
    for (const dosya of cronKuranlar) {
      const ham = fs.readFileSync(dosya, 'utf-8');
      if (MUHUR.test(ham)) continue; // mühürlü: sonraki test TERSİNİ doğrular
      const modul = path.basename(dosya).replace(/\.ts$/, '');
      if (ananDosyaSayisi(modul, dosya) === 0) ulasilamaz.push(path.basename(dosya));
    }
    expect({
      ulasilamaz,
      neden:
        'Dosya kendi içinde cron kuruyor ama hiçbir yer import etmiyor → ' +
        'modül yüklenmez, kayıt HİÇ KOŞMAZ (update-item-supply vakası). ' +
        'Ya import edilir, ya `@mühürlü-iş` ile gerekçesi yazılıp mühürlenir.',
    }).toMatchObject({ ulasilamaz: [] });
  });

  it('SAYAÇ DÜRÜSTLÜĞÜ: açılış logu SABİT dize DEĞİL, gerçek kayıt sayısı', () => {
    // Bu satır bir zamanlar `'[16] jobs running.'` diye SABİT basıyordu: iş
    // eklendikçe sayı yerinde donar ve okuyanı yanıltır. Bugün gerçek defter.
    expect(schedulerKodu).toMatch(/jobs running/); // vakum: satır var
    expect(schedulerKodu).toMatch(/cron\.getTasks\(\)\.size/);
    expect(schedulerKodu).not.toMatch(/\[\d+\] jobs running/); // elle yazılmış sayı YOK
  });

  it('🔴 MÜHÜR KENDİNİ DOĞRULAR — mühürlü iş scheduler\'da OLMAMALI', () => {
    // Mühür "bu iş KOŞMUYOR" beyanıdır. Scheduler onu import ediyorsa beyan
    // YALANDIR ve bu, muafiyetten daha kötüdür: okuyan kişi yanlış bilgiyle
    // güvene girer. Mühür bu yüzden bir kaçış deliği değil, ÖLÇÜLEN bir iddia.
    const yalanMuhur: string[] = [];
    for (const dosya of isDosyalari) {
      const ham = fs.readFileSync(dosya, 'utf-8');
      if (!MUHUR.test(ham)) continue;
      const modul = path.basename(dosya).replace(/\.ts$/, '');
      if (schedulerKodu.includes(modul)) yalanMuhur.push(path.basename(dosya));
    }
    expect({
      yalanMuhur,
      neden: 'Mühür "koşmuyor" der ama scheduler import ediyor — beyan yalan.',
    }).toMatchObject({ yalanMuhur: [] });
  });

  /**
   * VENDOR YENİDEN-STOK ADIYLA ÇİVİLENDİ (2026-08-22).
   *
   * Yukarıdaki genel kapı "her iş dosyasının bir çağıranı var mı" diye sorar;
   * bu kapı TEK BİR İŞİ adıyla arar. Neden ayrı: vitrin yeniden-stoğu bir
   * GELİR yüzeyini (tek büyük Gold sink) ayakta tutar ve o iş scheduler'dan
   * düşerse genel kapı YEŞİL KALIR — dosya `@mühürlü-iş` ile mühürlenerek de
   * "kurallı" hâle getirilebilir. O yüzden iddia burada isimle sabitlenir.
   *
   * ⚠ İDDİA "KAYIT SAYISI ARTTI" DEĞİLDİR. Sayı iddiası kapının kendi
   * kurulumunu ölçmesidir: bugün 17, yarın 18 — ve yanlış işin eklenmesi de
   * o sayıyı artırır. Ölçülen şey ADIN VARLIĞI ve İMPORT ZİNCİRİDİR.
   */
  it('🔴 VENDOR RESTOCK scheduler defterinde ADIYLA var (import + çağrı)', () => {
    const dosya = path.join(JOBS, 'vendor-restock.job.ts');
    expect(fs.existsSync(dosya)).toBe(true); // vakum: iş dosyası gerçekten var
    expect(disaAcilanlar(fs.readFileSync(dosya, 'utf-8'))).toContain('processVendorRestock');

    // İmport zinciri: modül yüklenmezse `cron.schedule` hiç doğmaz.
    expect(schedulerKodu).toMatch(/from '\.\/vendor-restock\.job'/);
    // Ve gerçekten ÇAĞRILIYOR — import edilip kullanılmayan bir sembol
    // koşmayan bir iştir (update-item-supply vakasının ikizi).
    expect(schedulerKodu).toMatch(/processVendorRestock\s*\(/);
    // Kayıt UTC — diğer 16 kaydın tamamı gibi.
    expect(schedulerKodu).toMatch(/'20 \* \* \* \*'/);
  });

  it('MÜHÜRLÜ dosya GERÇEKTEN var — kapı boş kümede yeşil kalmıyor', () => {
    // Vakum koruması: mühür mekanizmasının kendisi sınanabilir olmalı.
    const muhurlu = isDosyalari.filter(d => MUHUR.test(fs.readFileSync(d, 'utf-8')));
    expect(muhurlu.length).toBeGreaterThanOrEqual(1);
    // Ve mühür deseni kör değil:
    expect(MUHUR.test('@mühürlü-iş')).toBe(true);
    expect(MUHUR.test('sıradan yorum')).toBe(false);
  });
});
