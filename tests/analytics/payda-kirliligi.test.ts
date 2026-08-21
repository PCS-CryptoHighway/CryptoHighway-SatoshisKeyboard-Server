/**
 * PAYDA KİRLİLİĞİ — kirli paydalı bir oran, oran değildir (2026-08-21)
 *
 * ═══ KAPATTIĞI KUSUR ═════════════════════════════════════════════════════
 * `/admin/kpi` şunu basıyordu:
 *
 *     activation: { numerator: 12, denominator: 53, value: 22.6, readable: true }
 *     unclassifiedInstalls: 60
 *
 * İki sayı yan yana duruyordu ve okuyan kişi ne yapacağını bilemiyordu:
 * *sınıflandırılamayan (60), tabandan (53) nasıl BÜYÜK olabilir?* Cevap:
 * `unclassifiedInstalls` TÜM kimlikleri sayıyordu, `base` ise yalnız
 * `app_launch` atanları. İki farklı küme, tek satırda.
 *
 * PROD'DA ÖLÇÜLDÜ: `base` **53**, bunların **44'ü (%83)** `sim` bayrağı
 * taşımıyor — yani her iki kurulumdan birinden fazlası simülatör mü gerçek
 * cihaz mı BİLİNMİYOR. Rapor buna rağmen `readable: true` diyordu.
 *
 * Bu, bu dosyanın KENDİ kuralının ihlaliydi: `priceUsd` için *"eksik veri 0
 * değildir"* ayrımı titizlikle yapılmışken (`PRICE_COLUMN_SINCE`), aynı ayrım
 * `sim` bayrağı için hiç yapılmamıştı.
 *
 * ═══ ÖLÇÜM METODOLOJİSİ BİR KEZ YANLIŞTI — kayda geçer ═════════════════
 * Bayrağın canlıya çıkış anı ilk denemede *"bayraklı bir kimliğin İLK İZİ"*
 * ile arandı → 2026-08-06 çıktı → *"43 kurulum bayrak sonrası bayraksız,
 * YAZMA YOLU KIRIK"* diye yanlış teşhis kondu.
 * Doğru soru **"kimlik ne zaman doğdu"** değil, **"alan ne zaman doğdu"**dur:
 * `meta.sim` taşıyan İLK SATIR → 2026-08-16T18:31:52Z. Doğru ölçümde sayı
 * 43 → **7**'ye düştü ve teşhis değişti (kırık yazma yolu değil, eski build).
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 Payda kirliyse `activation.readable` FALSE olur — sayı basılır ama
 *    "okunabilir" denmez.
 * 2. Kirlilik ÜÇE ayrılır: tarihsel (masum) · bayrak sonrası aktif (açıklama
 *    ister) · toplam. Tek sayı yanıltır.
 * 3. Taban büyükse bile kirli payda kapıyı kapatır — iki koşul VE'lenir.
 * 4. Temiz paydada kapı AÇILIR (kapı her şeye "hayır" diyen bir kapı değildir).
 */
import {
  ACTIVATION_MIN_INSTALLS,
  PAYDA_KIRLILIK_TAVANI,
  SIM_FLAG_SINCE,
  PRICE_COLUMN_SINCE,
} from '../../src/features/analytics/funnel.service';
import prisma from '../../src/core/config/db';
import fs from 'fs';
import path from 'path';

/**
 * 🔴 BU `afterAll` OLMADAN SÜİT 142 BAŞKA TESTİ KIRIYORDU — ölçüldü:
 *   bu dosya YOKKEN : 1414 geçen / 11 kırmızı  (taban)
 *   bu dosya VARKEN : 1279 geçen / 153 kırmızı
 * ...ve bu dosyanın KENDİSİ her iki durumda da 7/7 yeşildi.
 *
 * Mekanizma: dosya `funnel.service`i import ediyor, o da `prisma`yı; import
 * edilir edilmez bir bağlantı doğuyor. Testin kendisi DB'ye hiç dokunmuyor
 * (tamamı yapısal kaynak okuması) ama AÇIK KALAN bağlantı, sonraki süitlerin
 * `resetDatabase` çağrısını kilitliyor — Postgres şema düşürmeyi bekleyen bir
 * bağlantı varken asılır.
 *
 * [[feedback-flaky-test-is-signal]]: kırmızı BAŞKA yerde çıktı, sebep BURADAYDI.
 * "Benim testim geçiyor" bir savunma değildir.
 */
afterAll(async () => {
  await prisma.$disconnect();
});

const KAYNAK = path.join(process.cwd(), 'src/features/analytics/funnel.service.ts');

/** Yorumları söker — bir kuralın ANLATILDIĞI satır, uygulandığı sayılmaz. */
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

const ham = fs.readFileSync(KAYNAK, 'utf-8');
const kod = koduAyikla(ham);

describe('Payda kirliliği — sabitler ve sınır', () => {
  it('🔴 VAKUM KORUMASI: kaynak GERÇEKTEN okundu ve sökücü kör değil', () => {
    expect(ham.length).toBeGreaterThan(5000);
    expect(kod.length).toBeGreaterThan(1000);
    expect(ham.length).toBeGreaterThan(kod.length); // yorum gerçekten söküldü
    // Sökücü gövdeyi silmiyor:
    expect(kod).toMatch(/export async function computeFunnel/);
    // Ve bir kuralın YALNIZ yorumda geçmesi "uygulandı" sayılmaz:
    expect(koduAyikla("const a = 1; // paydaKirliligi kontrolü")).not.toMatch(/paydaKirliligi/);
  });

  it('SIM_FLAG_SINCE prod ölçümüne çivili — "kimlik doğumu" değil "alan doğumu"', () => {
    // Yanlış metodoloji 2026-08-06 verirdi; doğrusu 2026-08-16.
    expect(SIM_FLAG_SINCE.toISOString()).toBe('2026-08-16T18:31:52.216Z');
    // Ve fiyat kolonundan SONRA doğdu — iki sınır karışmasın.
    expect(SIM_FLAG_SINCE.getTime()).toBeGreaterThan(PRICE_COLUMN_SINCE.getTime());
  });

  it('PAYDA_KIRLILIK_TAVANI makul bir sınır — ne kapalı ne bedava', () => {
    expect(PAYDA_KIRLILIK_TAVANI).toBeGreaterThan(0);
    expect(PAYDA_KIRLILIK_TAVANI).toBeLessThan(50);
    // Ölçüm günü gerçek değer %83'tü; tavan onu GEÇİRMEMELİ.
    expect(83).toBeGreaterThan(PAYDA_KIRLILIK_TAVANI);
  });
});

describe('🔴 SÖZLEŞME: aktivasyon okunabilirliği paydaya BAĞLI', () => {
  it('🔴 okunabilirlik İKİ koşulu birden ister (taban VE temiz payda)', () => {
    // ⚠ BU TEST İLK YAZIMDA KÖRDÜ ve mutasyon turu yakaladı: `activation: ratio(`
    // ile `payerRate: ratio(` arasındaki bloğa bakıyordu, ama `paydaKirliligi`
    // o blokta `note` METNİNDE de geçiyor. `readable`ı yalnız tabana bağlayan
    // mutasyon bu yüzden YEŞİL geçti — test, kararın kendisine değil, kararın
    // ANLATILDIĞI cümleye bakıyordu.
    // Düzeltme kodu da iyileştirdi: karar `aktivasyonOkunabilir` adıyla ayrı
    // bir sabite çıkarıldı. Adlandırılmış karar, sınanabilir karardır.
    const bas = kod.indexOf('const aktivasyonOkunabilir');
    expect(bas).toBeGreaterThan(-1); // 🔴 vakum: sabit gerçekten var
    const govde = kod.slice(bas, kod.indexOf(';', bas));
    expect(govde.length).toBeGreaterThan(40);

    expect(govde).toMatch(/base >= ACTIVATION_MIN_INSTALLS/);
    expect(govde).toMatch(/paydaKirliligi/);
    expect(govde).toMatch(/PAYDA_KIRLILIK_TAVANI/);
    // İki koşul VE'lenmeli — "||" olsaydı kirli payda kapıyı geçerdi.
    expect(govde).toMatch(/&&/);
    expect(govde).not.toMatch(/\|\|/);

    // Ve `ratio(...)` GERÇEKTEN bu sabiti kullanmalı — hesaplanıp bir kenara
    // konan bir karar, verilmemiş bir karardır.
    const cagri = kod.slice(kod.indexOf('activation: ratio('), kod.indexOf('payerRate: ratio('));
    expect(cagri).toMatch(/\n\s*aktivasyonOkunabilir,/);
  });

  it('KİRLİLİK ÜÇE AYRILIYOR — tek sayı yanıltır', () => {
    const blok = kod.slice(kod.indexOf('unclassified: {'), kod.indexOf('steps,'));
    expect(blok.length).toBeGreaterThan(50); // vakum
    for (const alan of ['toplam', 'baseIcinde', 'tarihsel', 'bayrakSonrasiAktif', 'paydaKirliligiYuzde']) {
      expect(blok).toContain(alan);
    }
  });

  it('🔴 KİRLİLİK `base` ÜZERİNDEN ölçülüyor — tüm kimlikler üzerinden DEĞİL', () => {
    // Eski kusurun kökü tam buydu: `siniflanamayan` tüm kimlikleri sayıyor ve
    // base'ten büyük çıkabiliyordu. Payda yalnız `app_launch` kümesidir.
    expect(kod).toMatch(/baseKimlikleri\s*=\s*\[\.\.\.\(sets\.get\('app_launch'\)/);
    expect(kod).toMatch(/baseBayraksiz\s*=\s*baseKimlikleri\.filter/);
    expect(kod).toMatch(/paydaKirliligi\s*=[\s\S]{0,120}baseBayraksiz\.length\)\s*\/\s*base/);
  });

  it('TARİHSEL ↔ AKTİF ayrımı SATIR tarihine bakıyor, kimlik doğumuna DEĞİL', () => {
    // Metodoloji hatasının tekrarını engelleyen satır.
    expect(kod).toMatch(/row\.createdAt\s*>=\s*SIM_FLAG_SINCE/);
    expect(kod).toMatch(/bayrakSonrasiYazan\.add\(id\)/);
    // Ve `createdAt` sorguda GERÇEKTEN seçiliyor — seçilmezse tsc kırılır ama
    // birisi `as any` ile susturabilir; burada da çivili.
    expect(kod).toMatch(/select:\s*\{\s*meta:\s*true,\s*createdAt:\s*true\s*\}/);
  });
});
