/**
 * WHAT REMAINS — SIFIRLANMAYAN DEFTER NÖBETİ (2026-09-10 · indeks 21.6)
 * ==========================================================================
 * Bu süit VERİTABANI AÇMAZ. İçerik koddan ayrı durduğu için (`defter
 * .katalogu.ts`) kuralları sınamak bir DB koşusu gerektirmez — ve bu yüzden
 * nöbet GERÇEKTEN yazılabildi (`quest.katalogu.ts`in kendi gerekçesi).
 *
 * ═══ ON YASA ══════════════════════════════════════════════════════════════
 *  K1  KANALSIZ İÇERİK YOK      her sayaç + her basamak KANAL adı taşır,
 *                               sayaçlar ayrıca SEMBOL çapalı KANIT taşır.
 *  K2  SAYAÇ SIFIRLANMAZ        kaynak taraması: `totalExecutions` TEK
 *                               yazıcıya sahip ve o yazıcı `increment`tir.
 *  K3  MERDİVEN + ANAHTAR       eşikler kesin artar, ilk basamak 1. GÜNDE
 *                               ulaşılır, ve `kod` eşikten TÜRER (anahtar
 *                               sabit kalırken eşik kayarsa ödenmiş basamak
 *                               geriye dönük anlam değiştirirdi).
 *  K4  BİRİM ÖDÜL DÜŞER         Gold/eşik kesin azalır — "uzun oyna,
 *                               orantısız kazan" cümlesi kurulamaz.
 *  K5  P1X ASLA · SATILMAZ      her basamak `odulP1x === 0`, item ödülü YOK,
 *                               katalogda fiyat/SKU alanı YOK, serviste
 *                               `deltaP1x` YOK.
 *  K6  SAHTE ACİLİYET YOK       geri sayım / "son şans" / süre dili YASAK
 *                               (EN + TR, görünen metinlerin TAMAMI).
 *  K7  KAZANILAN ≠ SATIN ALINAN her basamağın rozeti `brandGold`; satın
 *                               alınanın nötr dili buraya sızmaz.
 *  K8  DEFTER YAZMAZ            servis sayaçlara YAZMAZ ve LFA'yı import
 *                               ETMEZ — defter LFA'nın ETRAFINA kurulur.
 *  K9  ÖDEME İDEMPOTENT         anahtar deterministik, önekli ve
 *                               kullanıcı+basamak başına TEK.
 *  K10 HAREKET KÜNYELİ          ölçülmemiş maliyet PARK edilir; künyesiz
 *                               efekt doğamaz; ham `withAnimation` YASAK.
 *
 * ⚠ VAKUM KAPISI ([[feedback_vakum_basari]]): aracın BAŞARISIZLIĞI
 *   başarısıyla aynı şekle sahip olamaz. Katalog boşalırsa, çapa dosyası
 *   kaybolursa ya da kaynak taramasının çapası bulunamazsa süit "ihlal yok"
 *   demez — KIRILIR.
 *
 * ⚠ Her kaynak ölçümü YORUM SÖKÜLMÜŞ metin üzerinde yapılır
 *   ([[feedback_yorum_kodu_taklit_eder]]): bu deponun gerekçe yorumları
 *   yasak sözcükleri BİZZAT ALINTILIYOR (bu dosyanın başlığı dahil).
 */

import fs from 'fs';
import path from 'path';

import {
  DEFTER_ADI,
  DEFTER_ANAHTAR_ONEKI,
  DEFTER_BASAMAKLARI,
  DEFTER_BOS_DURUM,
  DEFTER_HAREKETLERI,
  DEFTER_LORE,
  DEFTER_MANTRA,
  DEFTER_SAYACLARI,
  basamakBul,
  basamakUlasildi,
  birimBasinaOdul,
  gorunenMetinler,
  odemeAnahtari,
} from '../../src/features/defter/defter.katalogu';

const KOK = path.resolve(__dirname, '../..');

function yorumsuz(kaynak: string): string {
  return kaynak
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
}

function kaynakOku(goreliYol: string): string {
  const tam = path.join(KOK, goreliYol);
  if (!fs.existsSync(tam)) throw new Error(`ÇAPA DOSYASI YOK: ${goreliYol}`);
  const ham = fs.readFileSync(tam, 'utf8');
  if (ham.length < 500) throw new Error(`ÇAPA DOSYASI ŞÜPHELİ KISA: ${goreliYol}`);
  return yorumsuz(ham);
}

const KATALOG_YOLU = 'src/features/defter/defter.katalogu.ts';
const SERVIS_YOLU = 'src/features/defter/defter.service.ts';
const SAYAC_KAYNAGI = 'src/features/mission/mission.progress.service.ts';

/**
 * Geri sayım / kıtlık / erteleme sözlüğü. Kıtlık ancak kurallar şeffafsa
 * statüdür; "son şans" dili sahte aciliyettir ve bu oyunda YASAKTIR.
 */
const ACELE_SOZLUGU = [
  'last chance',
  'hurry',
  'expires',
  'expiring',
  'only today',
  'limited time',
  'act now',
  'ends in',
  'don’t miss',
  "don't miss",
  'son şans',
  'süre doluyor',
  'acele',
  'kaçırma',
  'bugüne özel',
  'sınırlı süre',
];

/** Erteleme kolaylığı satılamaz — bu sözcükler bir ürün olarak doğamaz. */
const ERTELEME_SOZLUGU = ['streak freeze', 'seri dondur', 'telafi jetonu', 'makeup token'];

describe('WHAT REMAINS — sıfırlanmayan defter', () => {
  // ─── VAKUM KAPISI ──────────────────────────────────────────────────────
  describe('V · VAKUM — boş küme zafer sayılmaz', () => {
    it('katalog gövdeli: en az 4 sayaç, 5 basamak, 20 görünen metin', () => {
      expect(DEFTER_SAYACLARI.length).toBeGreaterThanOrEqual(4);
      expect(DEFTER_BASAMAKLARI.length).toBeGreaterThanOrEqual(5);
      expect(gorunenMetinler().length).toBeGreaterThanOrEqual(20);
      expect(DEFTER_HAREKETLERI.length).toBeGreaterThanOrEqual(2);
    });

    it('üç çapa dosyası da yerinde ve gövdeli', () => {
      expect(kaynakOku(KATALOG_YOLU).length).toBeGreaterThan(2000);
      expect(kaynakOku(SERVIS_YOLU).length).toBeGreaterThan(1000);
      expect(kaynakOku(SAYAC_KAYNAGI).length).toBeGreaterThan(2000);
    });

    it('kimlik metinleri boş değil', () => {
      expect(DEFTER_ADI.length).toBeGreaterThan(3);
      expect(DEFTER_MANTRA.length).toBeGreaterThan(10);
      expect(DEFTER_LORE.split('\n').length).toBeGreaterThanOrEqual(6);
      expect(DEFTER_BOS_DURUM.zeroLawKelimesi).toBe('NOT YET');
    });
  });

  // ─── K1 ────────────────────────────────────────────────────────────────
  describe('K1 · KANALSIZ İÇERİK YOK', () => {
    it('her sayaç bir kazanım kanalı ADI ve SEMBOL çapalı kanıt taşır', () => {
      for (const s of DEFTER_SAYACLARI) {
        expect(s.kanal.trim().length).toBeGreaterThan(3);
        expect(s.kanit.trim().length).toBeGreaterThan(20);
        // Kanıt bir SEMBOLE çapalanır: kaynak dosya adı + bir sembol oku.
        expect(s.kanit).toMatch(/\.ts\b/);
        expect(s.kanit).toMatch(/→/);
        expect(s.kaynakAlani.trim().length).toBeGreaterThan(5);
      }
    });

    it('her basamak bir kanal adı taşır', () => {
      for (const b of DEFTER_BASAMAKLARI) {
        expect(b.kanal.trim().length).toBeGreaterThan(3);
      }
    });

    it('merdiven yalnız merdiveni OLAN sayacın üstünde durur', () => {
      const merdivenliler = new Set(
        DEFTER_SAYACLARI.filter(s => s.merdiveniVar).map(s => s.kod),
      );
      expect(merdivenliler.size).toBeGreaterThan(0);
      for (const b of DEFTER_BASAMAKLARI) {
        expect(merdivenliler.has(b.sayac)).toBe(true);
      }
    });
  });

  // ─── K2 ────────────────────────────────────────────────────────────────
  describe('K2 · SAYAÇ SIFIRLANMAZ', () => {
    it('katalogdaki her sayaç `sifirlanir:false` beyan eder', () => {
      for (const s of DEFTER_SAYACLARI) expect(s.sifirlanir).toBe(false);
    });

    it('KAYNAK TARAMASI: `totalExecutions` tek yazıcıya sahip ve o yazıcı increment', () => {
      const kaynak = kaynakOku(SAYAC_KAYNAGI);
      const yazimlar = kaynak.match(/totalExecutions\s*:/g) ?? [];
      // Çapa: alan bu dosyada gerçekten yazılıyor (yoksa tarama boşluğa bakar).
      expect(yazimlar.length).toBeGreaterThan(0);
      expect(kaynak).toMatch(/totalExecutions\s*:\s*\{\s*increment\s*:\s*1\s*\}/);
      // Sıfırlama / sabitleme yazımı YOK: `totalExecutions: 0` ya da
      // `totalExecutions: <sayı>` biçiminde doğrudan atama olmamalı.
      expect(kaynak).not.toMatch(/totalExecutions\s*:\s*\d/);
      // `set` semantiği de yasak (Prisma'nın açık atama biçimi).
      expect(kaynak).not.toMatch(/totalExecutions\s*:\s*\{\s*set\s*:/);
    });

    it('KAYNAK TARAMASI: defterin kendisi sayaç alanlarına yazmaz', () => {
      const servis = kaynakOku(SERVIS_YOLU);
      expect(servis).not.toMatch(/userMissionProgress\.(update|create|upsert|updateMany)/);
      expect(servis).not.toMatch(/userRecord\.(update|create|upsert|updateMany)/);
    });
  });

  // ─── K3 ────────────────────────────────────────────────────────────────
  describe('K3 · MERDİVEN + ANAHTAR SABİTLİĞİ', () => {
    it('eşikler kesin artar ve kodlar tektir', () => {
      const kodlar = new Set<string>();
      for (let i = 0; i < DEFTER_BASAMAKLARI.length; i++) {
        const b = DEFTER_BASAMAKLARI[i];
        expect(b.esik).toBeGreaterThan(0);
        expect(kodlar.has(b.kod)).toBe(false);
        kodlar.add(b.kod);
        if (i > 0) expect(b.esik).toBeGreaterThan(DEFTER_BASAMAKLARI[i - 1].esik);
      }
    });

    it('İLK BASAMAK 1. GÜNDE ulaşılır — ölçülen günlük aralık 10–100 zincir', () => {
      const ilk = DEFTER_BASAMAKLARI[0];
      expect(ilk.esik).toBeLessThanOrEqual(100);
      // 3 dakikalık tek oturuş (50 zincir) ilk basamağı AÇAR.
      expect(basamakUlasildi(ilk, 50)).toBe(true);
      expect(basamakUlasildi(ilk, 49)).toBe(false);
    });

    it('KOD EŞİKTEN TÜRER — ödenmiş basamak geriye dönük anlam değiştiremez', () => {
      for (const b of DEFTER_BASAMAKLARI) {
        expect(b.kod).toBe(`${b.sayac}_${b.esik}`);
      }
    });

    it('katalogda olmayan kod bulunamaz (kapalı küme)', () => {
      expect(basamakBul('CHAINS_50')).toBeDefined();
      expect(basamakBul('CHAINS_51')).toBeUndefined();
      expect(basamakBul('')).toBeUndefined();
    });
  });

  // ─── K4 ────────────────────────────────────────────────────────────────
  describe('K4 · BİRİM BAŞINA ÖDÜL DÜŞER', () => {
    it('Gold/eşik oranı basamak yükseldikçe KESİN azalır', () => {
      for (let i = 1; i < DEFTER_BASAMAKLARI.length; i++) {
        const onceki = birimBasinaOdul(DEFTER_BASAMAKLARI[i - 1]);
        const simdiki = birimBasinaOdul(DEFTER_BASAMAKLARI[i]);
        expect(simdiki).toBeLessThan(onceki);
      }
    });

    it('her basamak gerçekten ÖDER — sıfır ödüllü basamak bir vaat değildir', () => {
      for (const b of DEFTER_BASAMAKLARI) expect(b.odulGold).toBeGreaterThan(0);
    });
  });

  // ─── K5 ────────────────────────────────────────────────────────────────
  describe('K5 · P1X ASLA · SATILMAZ', () => {
    it('hiçbir basamak P1X ya da item ödemez', () => {
      for (const b of DEFTER_BASAMAKLARI) {
        expect(b.odulP1x).toBe(0);
        expect(b.odulItemKodlari).toHaveLength(0);
      }
    });

    it('KAYNAK TARAMASI: katalogda fiyat/SKU alanı YOK', () => {
      const kaynak = kaynakOku(KATALOG_YOLU);
      expect(kaynak).not.toMatch(/\b(fiyat|price|priceUsd|sku|productId|iapKodu)\s*:/i);
      expect(kaynak).not.toMatch(/\busd\s*:/i);
    });

    it('KAYNAK TARAMASI: servis P1X hareketi kurmaz', () => {
      const servis = kaynakOku(SERVIS_YOLU);
      expect(servis).not.toMatch(/deltaP1x/);
      expect(servis).toMatch(/deltaGold/);
    });

    it('erteleme kolaylığı sözlüğü hiçbir görünen metinde geçmez', () => {
      const metinler = gorunenMetinler().join('\n').toLowerCase();
      for (const s of ERTELEME_SOZLUGU) expect(metinler).not.toContain(s);
    });
  });

  // ─── K6 ────────────────────────────────────────────────────────────────
  describe('K6 · SAHTE ACİLİYET YOK', () => {
    it('görünen metinlerin HİÇBİRİ geri sayım/son-şans dili taşımaz (EN+TR)', () => {
      const metinler = gorunenMetinler().join('\n').toLowerCase();
      expect(metinler.length).toBeGreaterThan(200); // vakum: metin gerçekten okundu
      for (const s of ACELE_SOZLUGU) expect(metinler).not.toContain(s);
    });

    it('boş durum bir DUVAR değil bir KAPI: rakam değil ZeroLaw kelimesi', () => {
      expect(DEFTER_BOS_DURUM.en).toContain('NOT YET');
      expect(DEFTER_BOS_DURUM.tr).toContain('NOT YET');
      expect(DEFTER_BOS_DURUM.en).not.toMatch(/0\s*\/\s*\d/);
      expect(DEFTER_BOS_DURUM.tr).not.toMatch(/0\s*\/\s*\d/);
    });
  });

  // ─── K7 ────────────────────────────────────────────────────────────────
  describe('K7 · KAZANILAN ≠ SATIN ALINAN', () => {
    it('her basamağın rozeti brandGold — kanıt rozetinin dili', () => {
      for (const b of DEFTER_BASAMAKLARI) expect(b.rozetTokeni).toBe('brandGold');
    });

    it('TR paritesi var ve çeviri EN ile aynı değil', () => {
      for (const b of DEFTER_BASAMAKLARI) {
        expect(b.satirTr.trim().length).toBeGreaterThan(10);
        expect(b.satirTr).not.toBe(b.satirEn);
      }
      for (const s of DEFTER_SAYACLARI) {
        expect(s.adTr.trim().length).toBeGreaterThan(2);
      }
    });
  });

  // ─── K8 ────────────────────────────────────────────────────────────────
  describe('K8 · DEFTER LFA’NIN ETRAFINA KURULUR', () => {
    it('KAYNAK TARAMASI: servis LFA modülü import etmez', () => {
      const servis = kaynakOku(SERVIS_YOLU);
      expect(servis).not.toMatch(/from\s+'\.\.\/lfa\//);
      expect(servis).toMatch(/from\s+'\.\.\/user\/user-record\.service'/);
    });

    it('combo merdiveni YENİDEN ÇİZİLMEZ — sahibi işaretli', () => {
      const kaynak = kaynakOku(KATALOG_YOLU);
      expect(kaynak).toMatch(/PEAK_COMBO_MERDIVENI_SAHIBI/);
      // Defterin kendi basamakları combo üstünde DEĞİL.
      for (const b of DEFTER_BASAMAKLARI) expect(b.sayac).not.toBe('PEAK_COMBO');
    });
  });

  // ─── K9 ────────────────────────────────────────────────────────────────
  describe('K9 · ÖDEME İDEMPOTENT', () => {
    it('anahtar deterministik ve önekli', () => {
      const a = odemeAnahtari('u-1', 'CHAINS_50');
      const b = odemeAnahtari('u-1', 'CHAINS_50');
      expect(a).toBe(b);
      expect(a.startsWith(`${DEFTER_ANAHTAR_ONEKI}:`)).toBe(true);
      expect(a).toBe('defter:u-1:CHAINS_50');
    });

    it('kullanıcı VE basamak başına TEK — kapsam satır değil KİŞİ+BASAMAK', () => {
      const kumeler = new Set<string>();
      for (const uid of ['u-1', 'u-2']) {
        for (const b of DEFTER_BASAMAKLARI) kumeler.add(odemeAnahtari(uid, b.kod));
      }
      expect(kumeler.size).toBe(2 * DEFTER_BASAMAKLARI.length);
      expect(odemeAnahtari('u-1', 'CHAINS_50')).not.toBe(odemeAnahtari('u-1', 'CHAINS_250'));
      expect(odemeAnahtari('u-1', 'CHAINS_50')).not.toBe(odemeAnahtari('u-2', 'CHAINS_50'));
    });

    it('KAYNAK TARAMASI: ödeme fasaddan geçer, elle bakiye yazımı yok', () => {
      const servis = kaynakOku(SERVIS_YOLU);
      expect(servis).toMatch(/applyMutationTx/);
      expect(servis).toMatch(/idempotencyKey:\s*odemeAnahtari\(/);
      expect(servis).not.toMatch(/p1xBalance/);
      expect(servis).not.toMatch(/goldBalance/);
    });
  });

  // ─── K10 ───────────────────────────────────────────────────────────────
  describe('K10 · HAREKET KÜNYELİ — ölçülmemiş maliyet EKLENMEZ', () => {
    it('her hareket künyesi dolu ve yaşam döngüsü yazılı', () => {
      for (const h of DEFTER_HAREKETLERI) {
        expect(h.rdlYolu.trim().length).toBeGreaterThan(5);
        expect(h.butceDayanagi.trim().length).toBeGreaterThan(40);
        expect(h.reduceMotion.trim().length).toBeGreaterThan(10);
        expect(h.yasamDongusu.trim().length).toBeGreaterThan(10);
        if (h.repeatForever) expect(h.onDisappear).toBe(true);
      }
    });

    it('ölçülmemiş bütçe PARK edilir — "muhtemelen ucuz" diye eklenmez', () => {
      for (const h of DEFTER_HAREKETLERI) {
        if (h.butceSinifi === 'OLCULMEDI') expect(h.durum).toBe('PARK-OLCUM');
        if (h.durum === 'URETILDI') expect(h.butceSinifi).not.toBe('OLCULMEDI');
      }
    });

    it('ham withAnimation kaçağı YOK — Reduce Motion kapısı atlanamaz', () => {
      const kaynak = kaynakOku(KATALOG_YOLU);
      expect(kaynak).not.toMatch(/withAnimation\(\s*\./);
      for (const h of DEFTER_HAREKETLERI) {
        expect(h.rdlYolu).not.toMatch(/^withAnimation/);
      }
    });
  });
});
