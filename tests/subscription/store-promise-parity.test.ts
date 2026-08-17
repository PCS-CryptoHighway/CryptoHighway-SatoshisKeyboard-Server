/**
 * MAĞAZA SÖZÜ ↔ SUNUCU GERÇEĞİ — PARİTE NÖBETİ (2026-08-17).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Bu deponun en pahalı hata sınıfı: **mağaza bir şey der, sunucu başkasını
 * verir.** İki kez oldu ve ikisi de para yüzeyindeydi:
 *   · `eb34e8e` — Ultimate 10M → 250K yapıldı, mağazanın YEDİ yüzeyi 10M
 *     demeye devam etti → katalogdaki en pahalı ürün 40× yanlış beyan edildi.
 *   · 2026-08-17 — MERDİVEN DEĞİŞİMİ: Gold ladder'ı düz hizmete çevrildi
 *     (Basic 1.500 · Premium 4.000 · Pro 22.500 · Ultimate 225.000) ve sayı
 *     ON BİR yüzeyde birden yazılı — biri atlansa mağaza kendi içinde çelişir.
 *
 * 🔴 VE BU DOSYA BİR HATAMI DA KAYDEDER (kayda geçer, tekrarlanmasın diye):
 * ilk yazımında aylık vaadi `ok1`den okudum ve mağazanın "dört kademede de
 * yalan söylediği" sonucuna vardım. YANLIŞTI. Kartı besleyen alan
 * `everyMonth: [em1, em2]` — aylık satırı **`em1`**dir ve sunucuyla BİREBİR
 * uyumluydu; `ok1` yalnız "YOU OWN THESE — renews your stock" başlığı
 * altındaki gevşek özet. Dahası `subs.pro.desc` azalan koliyi ZATEN açıkça
 * beyan ediyordu: *"Month two returns to Standard — that line is below,
 * unhidden."* Yalan YOKTU; EKSİK OKUMA vardı. O okumaya dayanarak sunucuda
 * yaptığım item/master değişiklikleri geri alındı; yalnız Gold merdiveni
 * (yazılı kurala dayanan bilinçli karar) kaldı.
 *
 * Her ikisinde de kusur "birinin yanlış yazması" değil, **iki gerçeğin
 * birbirine BAKMAMASIYDI**. Bu nöbet o bakışı zorunlu kılar: mağaza metnini
 * (`Localizable.strings`) ve grant tablosunu (`tier-grant.config.ts`) YAN
 * YANA okur; ayrışırlarsa süit kırılır.
 *
 * ═══ ⚠ ÇAPRAZ DEPO — VE SESSİZ ATLAMA YASAĞI ═════════════════════════════
 * Mağaza metni iOS deposunda. O depo yoksa test ATLANIR **ama ATLADIĞINI
 * SÖYLER** — sessiz geçiş, bu oturumda bir kez vakum test olarak yakalandı
 * (`catalog-prices-coverage` başlığındaki kayıt). Kapı "0 sorun" derken
 * aslında hiçbir şeye bakmamış olamaz.
 */
import fs from 'fs';
import path from 'path';
import { TIER_GRANTS } from '../../src/features/subscription/grant/tier-grant.config';

const IOS_STRINGS = path.resolve(
  process.env.CHW_IOS_DIR ?? path.join(process.cwd(), '../../CryptoHighwayIOS'),
  'CryptoHighway/Localization/en.lproj/Localizable.strings',
);

const varMi = fs.existsSync(IOS_STRINGS);
const metin = varMi ? fs.readFileSync(IOS_STRINGS, 'utf-8') : '';

/** `"anahtar" = "değer";` satırından değeri okur. */
function anahtar(k: string): string | null {
  const m = new RegExp(`"${k.replace(/\./g, '\\.')}"\\s*=\\s*"([^"]*)"`).exec(metin);
  return m ? m[1] : null;
}

/** Metindeki ilk sayıyı (1,000 / 10,000,000) tam sayıya çevirir. */
function sayi(s: string): number | null {
  const m = /([\d][\d,]*)/.exec(s);
  return m ? Number(m[1].replace(/,/g, '')) : null;
}

const KADEMELER = [
  { seviye: 1 as const, ad: 'basic' },
  { seviye: 2 as const, ad: 'premium' },
  { seviye: 3 as const, ad: 'pro' },
  { seviye: 4 as const, ad: 'ultimate' },
];

describe('Mağaza sözü ↔ sunucu gerçeği', () => {
  it('iOS mağaza metni BULUNDU (yoksa aşağıdakiler atlanır — sessizce değil)', () => {
    if (!varMi) {
      console.warn(
        `⚠ ATLANDI: iOS mağaza metni bulunamadı → ${IOS_STRINGS}\n` +
          '  Bu testler ÇALIŞMADI. CHW_IOS_DIR ile yol verilebilir.',
      );
    }
    expect(true).toBe(true);
  });

  describe.each(KADEMELER)('$ad', ({ seviye, ad }) => {
    it('İLK AY: mağazanın söylediği Gold = sunucunun verdiği Gold', () => {
      if (!varMi) return;
      const s = anahtar(`subs.${ad}.fp1`);
      expect(s).not.toBeNull();
      expect(sayi(s!)).toBe(TIER_GRANTS[seviye].firstGrant.gold);
    });

    // 🔴 AYLIĞIN GERÇEK ANAHTARI `em1` — VE BU BİR DÜZELTMEDİR (2026-08-17).
    //
    // Bu nöbetin ilk yazımı aylık vaadi `ok1`den okuyordu ve o YANLIŞTI:
    // `PurchaseScreen` kartı `everyMonth: [em1, em2]` diye besliyor — yani
    // aylık satırı **`em1`**dir. `ok1` ise "YOU OWN THESE — renews your
    // stock" başlığı altındaki GEVŞEK ÖZETtir.
    //
    // Yanlış okumanın bedeli somuttu: mağazanın "yalan söylediği" sonucuna
    // vardım ve sunucuyu ona göre değiştirdim. Oysa `em1` sunucuyla BİREBİR
    // uyumluydu ve `subs.pro.desc` azalan koliyi zaten AÇIKÇA beyan ediyordu
    // ("Month two returns to Standard — that line is below, unhidden").
    // Yalan yoktu; EKSİK OKUMA vardı.
    //
    // Nöbet bu yüzden ARTIK İKİSİNİ DE okur: `em1` (aylık gerçeği) ve `ok1`
    // (özet). İkisi ayrışırsa da kırılır — çünkü aynı kartta iki farklı sayı
    // söylemek, tek yanlış sayı söylemek kadar zararlıdır.
    it('YENİLEME: `em1` (aylık satırı) = sunucunun aylık Gold\'u', () => {
      if (!varMi) return;
      const s = anahtar(`subs.${ad}.em1`);
      expect(s).not.toBeNull();
      expect(sayi(s!)).toBe(TIER_GRANTS[seviye].monthly.gold);
    });

    it('ÖZET `ok1`, `em1` ile AYNI sayıyı söyler (kart içi çelişki yok)', () => {
      if (!varMi) return;
      const ok = anahtar(`subs.${ad}.ok1`);
      const em = anahtar(`subs.${ad}.em1`);
      expect(ok).not.toBeNull();
      expect(em).not.toBeNull();
      expect(sayi(ok!)).toBe(sayi(em!));
    });
  });

  // ⚠ AYLIK İÇERİĞİN anahtarı `em2`dir (`ok1` DEĞİL). Bu üç test ilk yazımda
  // `ok1`e bakıyordu ve o gevşek özet yüzünden sunucudan olmayan şeyler
  // istiyordu; `em2`ye çevrildi — yani mağazanın AYLIK için gerçekten
  // söylediği cümleye.
  it('ULTIMATE aylık: `em2` "Paragon +0" der → sunucu seviye 10 verir', () => {
    if (!varMi) return;
    const s = (anahtar('subs.ultimate.em2') ?? '').toLowerCase();
    expect(s).toContain('paragon');
    const seviyeler = TIER_GRANTS[4].monthly.equipment.map(e => e.level);
    expect(seviyeler.length).toBeGreaterThan(0);
    expect(Math.min(...seviyeler)).toBeGreaterThanOrEqual(10);
  });

  it('PRO aylık: `em2` "at +0" der → sunucu seviye 0 verir (Paragon DEĞİL)', () => {
    if (!varMi) return;
    const s = (anahtar('subs.pro.em2') ?? '').toLowerCase();
    expect(s).toContain('+0');
    expect(s).not.toContain('paragon');
    // Yön ÇİFT TARAFLI: fazla vermek de sözü bozar (mağaza Standard diyorsa
    // Paragon vermek, kartı yalancı yapar — ters yönde de olsa).
    const seviyeler = TIER_GRANTS[3].monthly.equipment.map(e => e.level);
    expect(Math.max(...seviyeler)).toBe(0);
  });

  it('BASIC aylık: `em2` yalnız SCROLL der → sunucu item VERMEZ', () => {
    if (!varMi) return;
    const s = (anahtar('subs.basic.em2') ?? '').toLowerCase();
    expect(s).toContain('scroll');
    expect(s).not.toContain('item');
    expect(TIER_GRANTS[1].monthly.equipment.length).toBe(0);
    // Scroll sayıları da mağazanın söylediğiyle aynı olmalı.
    expect(TIER_GRANTS[1].monthly.boostScrolls).toBe(2);
    expect(TIER_GRANTS[1].monthly.copyScrolls).toBe(1);
  });

  it('YAZILI KURAL: 2. ay 1. aydan KÖTÜ olamaz (Gold)', () => {
    // Plan: "bir aboneliğin 2. ayı ya 1. ayla AYNI olur (düz hizmet) ya bir
    // parkuru SIFIRLAR (sezon)". Azalan koli o kuralın tersiydi ve churn'ün
    // garantili şekli. Bu iddia iOS deposu OLMADAN da ölçülebilir.
    for (const { seviye, ad } of KADEMELER) {
      const g = TIER_GRANTS[seviye];
      expect(
        g.monthly.gold >= g.firstGrant.gold ? true : `${ad}: ${g.monthly.gold} < ${g.firstGrant.gold}`,
      ).toBe(true);
    }
  });

  it('P1X HİÇBİR KADEMEDE SATILMAZ (üçüncü savunma katmanı)', () => {
    for (const { seviye } of KADEMELER) {
      expect(TIER_GRANTS[seviye].firstGrant.p1x).toBe('0');
      expect(TIER_GRANTS[seviye].monthly.p1x).toBe('0');
    }
  });
});
