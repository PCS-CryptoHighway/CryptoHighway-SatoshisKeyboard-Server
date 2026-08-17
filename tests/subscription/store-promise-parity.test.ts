/**
 * MAĞAZA SÖZÜ ↔ SUNUCU GERÇEĞİ — PARİTE NÖBETİ (2026-08-17).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Bu deponun en pahalı hata sınıfı: **mağaza bir şey der, sunucu başkasını
 * verir.** İki kez oldu ve ikisi de para yüzeyindeydi:
 *   · `eb34e8e` — Ultimate 10M → 250K yapıldı, mağazanın YEDİ yüzeyi 10M
 *     demeye devam etti → katalogdaki en pahalı ürün 40× yanlış beyan edildi.
 *   · 2026-08-17 — `subs.<tier>.ok1` YENİLEMEDE ne verileceğini söylüyor ve
 *     DÖRT kademede de tutmuyordu (Basic 5× · Premium 5× · Pro 10× + seviye ·
 *     Ultimate 10× + eksik master). ON İKİ ödeyen abonede CANLIYDI.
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

    it('YENİLEME: mağazanın söylediği Gold = sunucunun verdiği Gold', () => {
      if (!varMi) return;
      // Kusurun tam yeri burasıydı: `ok1` YENİLEMEYİ anlatıyor ve dört
      // kademede de sunucu daha azını veriyordu.
      const s = anahtar(`subs.${ad}.ok1`);
      expect(s).not.toBeNull();
      expect(sayi(s!)).toBe(TIER_GRANTS[seviye].monthly.gold);
    });
  });

  it('ULTIMATE "all Masters" DÖRT master demektir', () => {
    if (!varMi) return;
    const s = anahtar('subs.ultimate.ok1') ?? '';
    expect(s.toLowerCase()).toContain('all masters');
    // Sunucu 2 veriyordu; "all" dört masterlık kümedir (ALL_MASTER_CODES).
    expect(TIER_GRANTS[4].monthly.masters.length).toBe(4);
  });

  it('PRO "Paragon Items" SEVİYE 10 demektir (Standard değil)', () => {
    if (!varMi) return;
    const s = anahtar('subs.pro.ok1') ?? '';
    expect(s.toLowerCase()).toContain('paragon');
    // Sunucu seviye 0 (Standard) veriyordu — sayı doğru olsa bile SEVİYE yalan olur.
    const seviyeler = TIER_GRANTS[3].monthly.equipment.map(e => e.level);
    expect(seviyeler.length).toBeGreaterThan(0);
    expect(Math.min(...seviyeler)).toBeGreaterThanOrEqual(10);
  });

  it('BASIC "items & scrolls" — yenilemede EN AZ BİR item verilir', () => {
    if (!varMi) return;
    const s = (anahtar('subs.basic.ok1') ?? '').toLowerCase();
    expect(s).toContain('item');
    // Sunucu hiç item vermiyordu: "items" çoğul bir söz, boş dizi onu tutmaz.
    expect(TIER_GRANTS[1].monthly.equipment.length).toBeGreaterThanOrEqual(1);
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
