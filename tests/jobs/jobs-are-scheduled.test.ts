/**
 * HER İŞ DOSYASININ BİR ÇAĞIRANI VAR MI? (2026-08-21)
 *
 * ═══ KAPATTIĞI SINIF ═════════════════════════════════════════════════════
 * `src/jobs/update-item-supply.job.ts` ÖLÇÜLDÜ: dosya `node-cron` import edip
 * KENDİ İÇİNDE `cron.schedule('0 0 * * *')` çağırıyor — ama dosyayı HİÇBİR
 * yer import etmiyor. Modül hiç yüklenmediği için o kayıt HİÇ KOŞMUYOR.
 *
 * Belirti şuydu ve kimse sormamıştı: `scheduler.ts`te **17** `cron.schedule`
 * çağrısı sayılıyor, ama açılış logu **[15] jobs running** diyor. Fark tam
 * olarak bu ölü modüldü. İki sayı yan yana duruyordu ve kimse ikisinin aynı
 * şeyi söylemediğini fark etmemişti.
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

/** `@mühürlü-iş` işareti — bilerek bağlanmamış işin GEREKÇELİ beyanı. */
const MUHUR = /@mühürlü-iş/;

const isDosyalari = fs
  .readdirSync(JOBS)
  .filter(f => f.endsWith('.job.ts'))
  .map(f => path.join(JOBS, f));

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

  it('🔴 SAYAÇ DÜRÜSTLÜĞÜ: scheduler\'ın cron sayısı yalnız KENDİ dosyasından', () => {
    // 17 ↔ [15] farkının kökü: ölü bir modülün İÇİNDEKİ `cron.schedule`
    // sayıma giriyordu ama hiç koşmuyordu. Sayım artık yalnız scheduler'ın
    // kendi gövdesine bakar — koşan şey orasıdır.
    const schedulerCron = [...schedulerKodu.matchAll(/cron\.schedule\s*\(/g)].length;
    expect(schedulerCron).toBeGreaterThan(10);

    // Ve iş dosyalarının İÇİNDE kendi kendini kaydeden cron VARSA, o dosya
    // scheduler tarafından import EDİLMİŞ olmalı — yoksa kayıt ölüdür.
    const oluKayit: string[] = [];
    for (const dosya of isDosyalari) {
      const ham = fs.readFileSync(dosya, 'utf-8');
      // MÜHÜRLÜ dosya bu denetimden MUAF DEĞİL — TERSİ doğrulanır (aşağıdaki
      // test). Mühür "biliyoruz ve bilerek" demektir; muafiyet değil.
      if (MUHUR.test(ham)) continue;
      const kod = koduAyikla(ham);
      if (!/cron\.schedule\s*\(/.test(kod)) continue;
      const modul = path.basename(dosya).replace(/\.ts$/, '');
      if (!schedulerKodu.includes(modul)) oluKayit.push(path.basename(dosya));
    }
    expect({
      oluKayit,
      neden:
        'Dosya kendi içinde cron kuruyor ama scheduler onu import etmiyor → ' +
        'modül hiç yüklenmez, kayıt HİÇ KOŞMAZ (update-item-supply vakası).',
    }).toMatchObject({ oluKayit: [] });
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

  it('MÜHÜRLÜ dosya GERÇEKTEN var — kapı boş kümede yeşil kalmıyor', () => {
    // Vakum koruması: mühür mekanizmasının kendisi sınanabilir olmalı.
    const muhurlu = isDosyalari.filter(d => MUHUR.test(fs.readFileSync(d, 'utf-8')));
    expect(muhurlu.length).toBeGreaterThanOrEqual(1);
    // Ve mühür deseni kör değil:
    expect(MUHUR.test('@mühürlü-iş')).toBe(true);
    expect(MUHUR.test('sıradan yorum')).toBe(false);
  });
});
