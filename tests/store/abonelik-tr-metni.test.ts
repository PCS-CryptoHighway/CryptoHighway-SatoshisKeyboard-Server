/**
 * ABONELİK TR METNİ — NÖBET (2026-09-17 · hüküm 21.277)
 *
 * Ağ kısmı burada koşamaz; korunan şey METNİN KENDİSİ ve kuralları.
 *
 * Yasalar:
 *   YASA-1  açıklama ≤ 55 karakter (ÖLÇÜLMÜŞ Apple sınırı — 409 TOO_LONG ile)
 *   YASA-2  ad ≤ 30 karakter (ASC alan sınırı)
 *   YASA-3  metin SAYI TAŞIMAZ — canlı EN metinleri de sayısız; TR yeni bir
 *           konvansiyon icat etmez ve merdiven değişince yalanlaşmaz
 *   YASA-4  dört aboneliğin DÖRDÜ de kapsanır — biri eksikse kapı kırılır
 *   YASA-5  ad ÇEVRİLMEZ (kademe adıdır), açıklama TÜRKÇEDİR
 */
import { TR_METIN, ihlaller, SINIR } from '../../scripts/asc-abonelik-tr-metni';

const URUNLER = [
  'com.cryptohighway.sub.basic',
  'com.cryptohighway.sub.premium',
  'com.cryptohighway.sub.pro',
  'com.cryptohighway.sub.ultimate',
];

describe('ABONELİK TR METNİ NÖBETİ', () => {
  it('YASA-4 — dört aboneliğin dördü de kapsanır', () => {
    expect(Object.keys(TR_METIN).sort()).toEqual([...URUNLER].sort());
  });

  /**
   * 🔴 SINIR ÇİVİLİ — ve bu bir MUTASYONUN kaydıdır (2026-09-17).
   * İlk yazımda sınır iddiaları `SINIR.aciklama`nın KENDİSİNE dayanıyordu.
   * Mutasyon sabiti 55 → 500 yaptı ve süit YEŞİL kaldı: iddia sabitle birlikte
   * kaydı, yani hiçbir şey korumuyordu. Ölçülmüş bir sayı ölçüldüğü yerde
   * ÇİVİLENİR — 55 Apple'a sorularak öğrenildi ("Max number of characters is
   * (55)", dört PATCH 409 TOO_LONG döndü); değiştirmek YENİ BİR ÖLÇÜM ister.
   */
  it('ÖLÇÜLMÜŞ SINIRLAR literal olarak çivili (açıklama 55 · ad 30)', () => {
    expect({ aciklama: SINIR.aciklama, ad: SINIR.ad }).toEqual({ aciklama: 55, ad: 30 });
  });

  describe.each(URUNLER)('%s', pid => {
    it('YASA-1/2/3 — hiçbir ihlal yok', () => {
      const m = TR_METIN[pid];
      expect({ pid, ihlaller: ihlaller(m.ad, m.aciklama) }).toEqual({ pid, ihlaller: [] });
    });

    it('YASA-1 — açıklama sınırın altında ve BOŞ değil', () => {
      const a = TR_METIN[pid].aciklama;
      expect(a.length).toBeGreaterThan(20);
      expect([...a].length).toBeLessThanOrEqual(SINIR.aciklama);
    });

    it('YASA-5 — açıklama TÜRKÇE (Türkçe harf ya da Türkçe sözcük taşır)', () => {
      const a = TR_METIN[pid].aciklama;
      expect(/[çğıöşüÇĞİÖŞÜ]|Aylık|aylık|her |ve /.test(a)).toBe(true);
    });
  });

  describe('kural motoru gerçekten ısırıyor mu (çekirdeğin kendi sınavı)', () => {
    it('55 karakteri aşan açıklama İHLALDİR', () => {
      const uzun = 'a'.repeat(SINIR.aciklama + 1);
      expect(ihlaller('Basic', uzun)).toContain(`AÇIKLAMA ${SINIR.aciklama + 1} > ${SINIR.aciklama}`);
    });

    it('30 karakteri aşan ad İHLALDİR', () => {
      expect(ihlaller('a'.repeat(SINIR.ad + 1), 'kısa')).toContain(`AD ${SINIR.ad + 1} > ${SINIR.ad}`);
    });

    it('YASA-3 — sayı taşıyan metin İHLALDİR (merdiven değişince yalanlaşmasın)', () => {
      expect(ihlaller('Basic', 'Aylık 1.500 Gold.')).toContain('AÇIKLAMA SAYI TAŞIYOR');
      expect(ihlaller('Basic 2', 'Aylık Gold.')).toContain('AD SAYI TAŞIYOR');
    });

    it('boş metin İHLALDİR — vakum "geçti" sayılmaz', () => {
      expect(ihlaller('', '')).toEqual(expect.arrayContaining(['AD BOŞ', 'AÇIKLAMA BOŞ']));
    });

    it('geçerli metin HİÇBİR ihlal üretmez', () => {
      expect(ihlaller('Pro', 'Aylık Gold, Paragon teçhizat ve iki Master.')).toEqual([]);
    });

    it('Türkçe harfler TEK karakter sayılır (ş/ğ/ı iki bayt ama bir harf)', () => {
      expect([...'şğıöçü'].length).toBe(6);
      expect(ihlaller('Basic', 'ş'.repeat(SINIR.aciklama))).toEqual([]);
    });
  });
});
