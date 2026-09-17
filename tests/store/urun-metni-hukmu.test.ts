/**
 * CANLI ÜRÜN METNİ HÜKMÜ — NÖBET (2026-09-17 · hüküm 21.276)
 *
 * `scripts/asc-urun-metni-oku.ts` mağazanın CANLI metnindeki Gold sayılarını
 * sunucunun gerçekten verdiğiyle karşılaştırır. Ağ kısmı burada koşamaz; ama
 * hükmü veren çekirdek SAFTIR ve asıl korunması gereken o.
 *
 * Korunan yasalar:
 *   YASA-1  metinde ≥1000 sayı yoksa hüküm SAYISIZ — "temiz" diye sayı uydurulmaz
 *   YASA-2  sayı ürünün KENDİ değeriyse UYUMLU
 *   YASA-3  sayı BAŞKA bir ürünün GERÇEK değeriyse ATIF — doğru cümle kırmızı yanmaz
 *   YASA-4  sayı katalogda hiç yoksa SAPMA (10.000.000 gibi uydurma vaat)
 *   YASA-5  binlik ayracı EN ',' ve TR '.' — aynı sayı iki dilde aynı okunur
 *
 * 🔴 YASA-3 BİR ÖLÇÜMÜN SONUCUDUR, tasarım değil: kapı ilk koşumda
 * `gold_tier2`yi ("7,500 Gold — 1.5x the rate of 1,000") iki yerelde birden
 * kırmızı yaktı ve metin DOĞRUYDU. Doğru cümleyi kırmızı yakan kapı,
 * görmezden gelinen kapıdır.
 */
import { metindekiSayilar, hukum, GOLD_ESIGI, tekille } from '../../scripts/asc-urun-metni-oku';

/** Kataloğun gerçek değerleri (topup.seed.json + TIER_GRANTS ile aynı sayılar). */
const KATALOG = [1000, 7500, 25000, 1500, 4000, 22500, 225000];

describe('ÜRÜN METNİ HÜKMÜ', () => {
  describe('YASA-5 — binlik ayracı iki dilde de okunur', () => {
    it('EN "7,500" ve TR "7.500" AYNI sayıdır', () => {
      expect(metindekiSayilar('7,500 Gold')).toEqual([7500]);
      expect(metindekiSayilar('7.500 Gold')).toEqual([7500]);
    });

    it('bir cümledeki TÜM sayılar okunur (ilkini al yetmez)', () => {
      expect(metindekiSayilar('7,500 Gold — 1.5x the rate of 1,000.')).toEqual([7500, 15, 1000]);
    });

    it('eşik yazılıdır ve küçük sayılar Gold vaadi sayılmaz', () => {
      expect(GOLD_ESIGI).toBe(1000);
      expect(hukum('20 Boost Scroll + 10 Copy Scroll', [7500], KATALOG).tur).toBe('SAYISIZ');
    });
  });

  describe('YASA-1 — sayı yoksa SAYISIZ', () => {
    it('abonelik metni sayı söylemiyorsa hüküm SAYISIZ', () => {
      const h = hukum('Endgame: monthly Gold, every item, every master.', [225000], KATALOG);
      expect(h).toEqual({ tur: 'SAYISIZ', sapanlar: [], atiflar: [] });
    });
  });

  describe('YASA-2 — kendi değeri UYUMLU', () => {
    it('25.000 Gold paketi kendi sayısını söylüyorsa UYUMLU', () => {
      expect(hukum('25,000 Gold — best rate.', [25000], KATALOG).tur).toBe('UYUMLU');
    });
  });

  describe('YASA-3 — başka ürünün GERÇEK değeri ATIF, sapma DEĞİL', () => {
    it('gold_tier2 metni 1.000e atıf yapıyor → ATIF (düşmez)', () => {
      const h = hukum('7,500 Gold — 1.5x the rate of 1,000.', [7500], KATALOG);
      expect(h.tur).toBe('ATIF');
      expect(h.atiflar).toEqual([1000]);
      expect(h.sapanlar).toEqual([]);
    });

    it('TR yerelinde de aynı hüküm doğar', () => {
      const h = hukum("7.500 Gold — 1.000'liğe göre 1,5× kur.", [7500], KATALOG);
      expect(h.tur).toBe('ATIF');
      expect(h.atiflar).toEqual([1000]);
    });
  });

  describe('YASA-6 — aynı (ürün, yerel) çifti İKİ KEZ sayılmaz', () => {
    /* 🔴 ÖLÇÜMÜN KAYDI (2026-09-17): TR metinleri yazıldıktan sonra kapı
     * "18 yerel" dedi; tekil çift sayısı 14'tü ve tekrar edenler tam olarak
     * dört aboneliğin `en-US` satırlarıydı. Bir yerel bir OLGUDUR; kaç kez
     * ziyaret edildiği onu çoğaltmaz. */
    const r = (pid: string, locale: string) => ({ pid, locale });

    it('tekrar eden çift bir kez kalır', () => {
      const x = tekille([r('a', 'en-US'), r('a', 'en-US'), r('a', 'tr')]);
      expect(x).toEqual([r('a', 'en-US'), r('a', 'tr')]);
    });

    it('aynı ürünün FARKLI yereli düşmez', () => {
      expect(tekille([r('a', 'en-US'), r('a', 'tr')])).toHaveLength(2);
    });

    it('farklı ürünün AYNI yereli düşmez', () => {
      expect(tekille([r('a', 'tr'), r('b', 'tr')])).toHaveLength(2);
    });

    it('SIRA korunur — ilk görülen kalır', () => {
      const x = tekille([r('b', 'tr'), r('a', 'tr'), r('b', 'tr')]);
      expect(x.map(y => y.pid)).toEqual(['b', 'a']);
    });

    it('boş liste boş kalır (vakum uydurmaz)', () => {
      expect(tekille([])).toEqual([]);
    });
  });

  describe('YASA-4 — katalogda olmayan sayı SAPMA', () => {
    it('🔴 44× KUSURU: Ultimate 10.000.000 derse SAPMA', () => {
      const h = hukum('10,000,000 Gold (virtual in-game currency)', [225000], KATALOG);
      expect(h.tur).toBe('SAPMA');
      expect(h.sapanlar).toEqual([10000000]);
    });

    it('eski merdivenin her sayısı yakalanır (100.000 · 2.000 katalogda yok)', () => {
      expect(hukum('100,000 Gold', [22500], KATALOG).tur).toBe('SAPMA');
      expect(hukum('2,000 Gold', [4000], KATALOG).tur).toBe('SAPMA');
    });

    it('SAPMA varsa ATIF hükmü VERİLMEZ — ağır olan kazanır', () => {
      const h = hukum('10,000,000 Gold — 1.5x the rate of 1,000.', [225000], KATALOG);
      expect(h.tur).toBe('SAPMA');
      expect(h.atiflar).toEqual([]);
    });
  });
});
