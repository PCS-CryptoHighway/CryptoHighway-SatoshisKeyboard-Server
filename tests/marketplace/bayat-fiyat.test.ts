/**
 * BAYAT SON FİYAT — sayı gerçek, bağlamı yalandı (2026-08-21, envanter [54])
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * `update24hStats` 24 saatte işlem görmeyen bir çiftte `volume24h`,
 * `priceChange24h`, `high24h`, `low24h` alanlarını sıfırlar/nullar ama
 * `lastPrice`a DOKUNMAZ. Eski değer olduğu gibi kalır ve her yüzeyde
 * "son fiyat" diye görünür.
 *
 * PROD ÖLÇÜMÜ (salt-okur, 2026-08-21):
 *   aktif çift                       : 42
 *   24 saatte işlem görmeyen         : 40
 *   BAYAT `lastPrice` taşıyan        : **26**
 *   örnekler: lastPrice=7 → son işlem **626 saat** (26 gün) önce ·
 *             lastPrice=40000 → **573 saat** · lastPrice=17 → **505 saat**
 * Sayı GERÇEK ama BAĞLAMI yalan — oyuncu 26 gün önceki bir fiyatı bugünün
 * fiyatı sanıyor. Turnusol T1 GERÇEK ihlali.
 *
 * ═══ NEDEN YENİ KOLON YOK ════════════════════════════════════════════════
 * `high24h == null` zaten "son 24 saatte hiç işlem yok" demektir — aynı iş
 * o alanı nullıyor. Tazelik bu gerçeğin TÜREVİDİR; migration ve ikinci bir
 * yazma yolu açmak, ayrışabilecek üçüncü bir gerçek üretirdi.
 *
 * ⚠ `lastPrice` SİLİNMEDİ: tarihsel bilgi değerlidir ve "hiç işlem görmemiş"
 * ile "24 saattir işlem görmemiş" farklı şeylerdir. Değişen tek şey,
 * değerin BAYAT olduğunun söylenmesi.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 `lastPrice` varsa ve `high24h` null ise → `lastPriceStale = true`.
 * 2. 🔴 Fiyat hiç yoksa `stale` DEĞİL — "bilinmiyor"u kötü habere çevirmek
 *    de bir yalandır.
 * 3. Taze çiftte (24 saatte işlem var) `stale = false`.
 * 4. İKİZ: `MarketSnapshotView` aynı türetmeyi taşır.
 * 5. `update24hStats` ıssız çiftte `lastPrice`ı SİLMEZ.
 */
import fs from 'fs';
import path from 'path';

const TIPLER = path.join(process.cwd(), 'src/features/marketplace/deployment/market.deployment.types.ts');
const PAIR = path.join(process.cwd(), 'src/features/marketplace/pair/trade.pair.service.ts');
const SNAP = path.join(process.cwd(), 'src/features/marketplace/deployment/market.deployment.service.ts');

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

const tipler = koduAyikla(fs.readFileSync(TIPLER, 'utf-8'));
const pairHam = fs.readFileSync(PAIR, 'utf-8');
const pair = koduAyikla(pairHam);
const snap = koduAyikla(fs.readFileSync(SNAP, 'utf-8'));

/** Sözleşmenin davranış hâli — kaynakla AYNI ifade, testte yeniden kurulmuş. */
const bayatMi = (lastPrice: unknown, high24h: unknown) => lastPrice != null && high24h == null;

describe('Bayat son fiyat — değer korunur, bayatlığı söylenir', () => {
  it('🔴 VAKUM KORUMASI: kaynaklar okundu, yorum sökücü kör değil', () => {
    expect(tipler.length).toBeGreaterThan(500);
    expect(pair.length).toBeGreaterThan(3000);
    expect(tipler).toMatch(/lastPriceStale/);
    expect(koduAyikla('// lastPriceStale: true')).not.toMatch(/lastPriceStale/);
  });

  it('🔴 TÜREVİN KENDİSİ: fiyat var + 24s işlem yok → BAYAT', () => {
    expect(bayatMi('7', null)).toBe(true);
    expect(bayatMi('40000', null)).toBe(true);
  });

  it('🔴 FİYAT HİÇ YOKSA BAYAT DEĞİL — "bilinmiyor" kötü habere çevrilmez', () => {
    expect(bayatMi(null, null)).toBe(false);
  });

  it('TAZE ÇİFT bayat değil (24 saatte işlem var)', () => {
    expect(bayatMi('7', '9')).toBe(false);
    // Sınır: high24h "0" da bir DEĞERDİR, null değil.
    expect(bayatMi('7', '0')).toBe(false);
  });

  it('🔴 DTO SÖZLEŞMESİ: iki görünüm de alanı ZORUNLU taşır', () => {
    const tv = tipler.slice(tipler.indexOf('export type TradePairView'), tipler.indexOf('export type MarketQuoteResult'));
    expect(tv.length).toBeGreaterThan(200); // vakum
    expect(tv).toMatch(/lastPriceStale:\s*boolean;/); // optional DEĞİL
    const sv = tipler.slice(tipler.indexOf('export type MarketSnapshotView'));
    expect(sv.length).toBeGreaterThan(150);
    expect(sv).toMatch(/lastPriceStale:\s*boolean;/);
  });

  it('🔴 HER İKİ MAPPER DA TÜRETMEYİ UYGULUYOR (ikiz açık kalmaz)', () => {
    expect(pair).toMatch(/lastPriceStale:\s*pair\.lastPrice != null && pair\.high24h == null/);
    expect(snap).toMatch(/lastPriceStale:\s*tradePair\.lastPrice != null && tradePair\.high24h == null/);
  });

  it('🔴 IŞSIZ ÇİFTTE `lastPrice` SİLİNMEZ — tarihsel bilgi korunur', () => {
    // Boş-trade dalı: volume/change sıfırlanır, high/low nullanır, lastPrice
    // DOKUNULMAZ. `lastPrice: null` oraya girerse tarihsel fiyat kaybolur.
    const bas = pair.indexOf('if (trades.length === 0)');
    expect(bas).toBeGreaterThan(-1);
    const dal = pair.slice(bas, bas + 500);
    expect(dal.length).toBeGreaterThan(100); // vakum
    expect(dal).toMatch(/high24h:\s*null/);
    expect(dal).toMatch(/volume24h:\s*new Prisma\.Decimal\(0\)/);
    expect(dal).not.toMatch(/lastPrice:/);
  });

  it('YALAN YORUM GERİ GELMEZ — "high/low\'u koru" derken kod nullıyordu', () => {
    // Yorum ile kod çelişiyordu; çelişki bu turda düzeltildi.
    expect(pairHam).not.toMatch(/sadece volume ve change'i sıfırla, high\/low'u koru/);
  });
});
