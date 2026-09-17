/**
 * FAZ BAYRAKLARI OKUYUCUSU — NÖBET (2026-09-17 · hüküm 21.279)
 *
 * Ağ/DB burada koşamaz; korunan şey HÜKÜM: bir bayrağın hangi sınıfa
 * düştüğü. Sınıf yanlışsa okuyan kişi yanlış eylem yapar.
 *
 * Korunan yasalar:
 *   YASA-1  DOĞMAMIŞ ≠ KAPALI — seed'de olup DB'de satırı olmayan bayrak
 *           "kapalı" sayılmaz; kapalı bir KARAR, doğmamış bir UNUTMADIR
 *   YASA-2  KISMİ ≠ AÇIK — enabled ama rollout < %100 ise "açık" denmez
 *   YASA-3  SÖZLÜKSÜZ görünür — DB'de olup seed'de olmayan sessizce yutulmaz
 *   YASA-4  seed boşsa ARIZA — "hiç bayrak yok" bir bulgu değildir
 */
// eslint-disable-next-line @typescript-eslint/no-var-requires
const bayrak = require('../../tools/prod-yaz/bayrak-oku');

type Satir = { key: string; enabled: boolean; rolloutPercent: number };

const SEED = ['OFFERS_ENABLED', 'EVENTS_ENABLED', 'VIP_ENABLED', 'FIGHTARENA_ENABLED'];

const satir = (key: string, enabled: boolean, rolloutPercent = 100): Satir => ({
  key,
  enabled,
  rolloutPercent,
});

describe('BAYRAK OKUYUCUSU — hüküm', () => {
  describe('YASA-1 — DOĞMAMIŞ ile KAPALI ayrı sınıflardır', () => {
    it('DB satırı olmayan bayrak DOĞMAMIŞ sayılır, KAPALI değil', () => {
      const s = bayrak.karsilastir(SEED, [satir('OFFERS_ENABLED', false)]);
      expect(s.dogmamis).toEqual(['EVENTS_ENABLED', 'VIP_ENABLED', 'FIGHTARENA_ENABLED']);
      expect(s.kapali).toEqual(['OFFERS_ENABLED']);
    });

    it('doğmamış bayrak AÇIK listesine de girmez', () => {
      const s = bayrak.karsilastir(SEED, []);
      expect({ acik: s.acik, kismi: s.kismi, kapali: s.kapali }).toEqual({
        acik: [],
        kismi: [],
        kapali: [],
      });
      expect(s.dogmamis).toHaveLength(4);
    });

    it('tabloda DOĞMAMIŞ "karar değil UNUTMA" diye adlandırılır', () => {
      const metin = bayrak.tablo(bayrak.karsilastir(SEED, [])).join('\n');
      expect(metin).toContain('DOĞMAMIŞ');
      expect(metin).toContain('UNUTMA');
    });
  });

  describe('YASA-2 — KISMİ, AÇIK değildir', () => {
    it('enabled + rollout 100 → AÇIK', () => {
      const s = bayrak.karsilastir(['OFFERS_ENABLED'], [satir('OFFERS_ENABLED', true, 100)]);
      expect(s.acik).toEqual(['OFFERS_ENABLED']);
      expect(s.kismi).toEqual([]);
    });

    it('enabled + rollout 10 → KISMİ (açık DEĞİL)', () => {
      const s = bayrak.karsilastir(['OFFERS_ENABLED'], [satir('OFFERS_ENABLED', true, 10)]);
      expect(s.kismi).toEqual(['OFFERS_ENABLED']);
      expect(s.acik).toEqual([]);
    });

    it('enabled=false ise rollout 100 olsa bile KAPALI', () => {
      const s = bayrak.karsilastir(['OFFERS_ENABLED'], [satir('OFFERS_ENABLED', false, 100)]);
      expect(s.kapali).toEqual(['OFFERS_ENABLED']);
      expect(s.acik).toEqual([]);
    });

    it('tabloda KISMİ satırı "açık DEĞİL" der', () => {
      const metin = bayrak.tablo(bayrak.karsilastir(SEED, [])).join('\n');
      expect(metin).toMatch(/KISMİ[\s\S]{0,80}"açık" DEĞİL/);
    });
  });

  describe('YASA-3 — SÖZLÜKSÜZ bayrak görünür', () => {
    it('DB\'de olup seed\'de olmayan bayrak adıyla basılır', () => {
      const s = bayrak.karsilastir(['OFFERS_ENABLED'], [
        satir('OFFERS_ENABLED', true),
        satir('GIZLI_BAYRAK', true),
      ]);
      expect(s.sozluksuz).toEqual(['GIZLI_BAYRAK']);
      expect(s.acik).toEqual(['OFFERS_ENABLED']);
    });
  });

  describe('YASA-4 — vakum ARIZA sayılır', () => {
    it('seed boşsa ARIZA', () => {
      expect(bayrak.arizaMi([])).toBe(true);
    });

    it('seed dizi değilse ARIZA', () => {
      expect(bayrak.arizaMi(undefined)).toBe(true);
      expect(bayrak.arizaMi(null)).toBe(true);
    });

    it('dolu seed ARIZA değildir', () => {
      expect(bayrak.arizaMi(SEED)).toBe(false);
    });
  });

  describe('okuma kendi sınırını söyler', () => {
    it('bayrak açık olmak, yüzeyin oyuncuya ULAŞTIĞI anlamına gelmez', () => {
      const kaynak = require('fs').readFileSync(
        require('path').resolve(__dirname, '../../tools/prod-yaz/bayrak-oku.js'),
        'utf-8',
      );
      expect(kaynak).toContain('ULAŞTIĞI anlamına gelmez');
    });

    it('liste ELLE tutulmaz — seed derlenmiş dist\'ten okunur', () => {
      const kaynak = require('fs').readFileSync(
        require('path').resolve(__dirname, '../../tools/prod-yaz/bayrak-oku.js'),
        'utf-8',
      );
      expect(kaynak).toContain('dist/features/configuration/feature-flag.service.js');
    });
  });
});
