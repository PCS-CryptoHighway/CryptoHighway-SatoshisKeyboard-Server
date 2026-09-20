/**
 * KAVŞAK HARİTASI NÖBETİ — 9 yasa.
 * Kapı: src/features/season/kavsak.katalog.ts
 *
 * ═══ NİYE BU NÖBET VAR ═════════════════════════════════════════════════════
 * Katalog bir metin dosyası gibi görünür ve tam olarak bu yüzden tehlikelidir:
 * içindeki tek bir alan sessizce değiştiğinde hiçbir test kırmızıya dönmez,
 * ama ekranda oyuncuya YALAN söylenmiş olur. Somut kırılma şekilleri:
 *   · bir rotaya `adet` alanı eklenir  ⇒ rota MİKTARI değiştirir ⇒ ödeyen
 *     oyuncu daha çok alır ⇒ "pay-to-win yapısal imkânsız" çürür
 *   · bir eşiğe uydurma sayı yazılır   ⇒ ölçülmemiş bir duvar satılır
 *   · bir rota `tierPremium` dilini alır ⇒ kazanılan ile satın alınan aynı
 *     rozette buluşur
 *   · bir kavşak tier 50’ye konur      ⇒ ödeyeceği segmenti olmayan bir vaat
 *   · çatal bir KAPIYA döner           ⇒ sınavı geçemeyen oyuncunun ZATEN
 *     kazandığı kademe rehin kalır (SESSİZ KAYIP, merdivenin 1. basamağı)
 *
 * ⚠ METİN NÖBETİ DİSİPLİNİ: kaynak ararken önce YORUMLAR AYIKLANIR. Bu depoda
 * yorumlar kusurun metnini alıntılar (`140 APS` üç ayrı yorumda geçiyor,
 * gerçek sabit ise bambaşka bir dosyada iki çarpandan doğuyor). Ve soru
 * "geçiyor mu" değil "HANGİ ROLLE" sorusudur.
 *
 * ⚠ iOS ÇAPASI: bu kapının bir yasası iOS kaynağını okur. iOS deposu
 * erişilemezse nöbet SESSİZCE GEÇMEZ — sebebini basıp DÜŞER. Bilinçli
 * atlamanın tek yolu `CHW_IOS_ATLA=1`; o da neyin doğrulanmadığını basar.
 */

import * as fs from 'fs';
import * as path from 'path';
import { SEASON_MAX_TIER, SEASON_XP_PER_TIER } from '../../src/features/season/season.config';
import { GOREVSIZ_METRIK } from '../../src/features/quest/quest.metrics';
import {
  HARITA,
  HARITADAN_CIKARILAN,
  HARITA_SATIRLARI,
  KAVSAKLAR,
  KAVSAK_ARALIGI,
  KAVSAK_HAREKETI,
  KAVSAK_HXP,
  KAVSAK_SAYISI,
  KAVSAK_UX,
  KOPYALANMAYAN,
  ODUL_ALLOWLIST,
  ROTALAR,
  SATIN_ALINAN_DIL,
  SEGMENT_UZUNLUGU,
  SINAV_SOZLESMESI,
  UYGULAMA_PENCERESI,
  KanalCapasi,
  tumOyuncuMetinleri,
} from '../../src/features/season/kavsak.katalog';

const KOK = path.resolve(__dirname, '../..');
const IOS_KOK = process.env.CHW_IOS_KOK ?? (process.env.CHW_IOS_KOK ?? '/Users/ustareader/Documents/CryptoHighwayIOS');
const IOS_ATLA = process.env.CHW_IOS_ATLA === '1';
const KATALOG_YOLU = 'src/features/season/kavsak.katalog.ts';
const OLCUM_ALETI = 'scripts/kavsak-esik-olcumu.ts';

/* ═════════════════════════════════════════════════════════════════════════
 * ALETLER
 * ═════════════════════════════════════════════════════════════════════════ */

/** Yorumları AYIKLA — blok + satır. Boşlukla değiştir ki jetonlar birleşmesin. */
function yorumsuz(kaynak: string): string {
  return kaynak.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
}

const onbellek = new Map<string, string>();
function kaynakOku(kok: string, goreliYol: string): string {
  const anahtar = `${kok}::${goreliYol}`;
  const varOlan = onbellek.get(anahtar);
  if (varOlan !== undefined) return varOlan;
  const tam = path.join(kok, goreliYol);
  if (!fs.existsSync(tam)) throw new Error(`ÇAPA DOSYASI YOK: ${goreliYol} (kök ${kok})`);
  const metin = yorumsuz(fs.readFileSync(tam, 'utf8'));
  onbellek.set(anahtar, metin);
  return metin;
}

/** TS/Swift/Prisma — sembol burada TANIM rolüyle mi duruyor. */
function tanimVarMi(kaynak: string, sembol: string, dosya: string): boolean {
  if (dosya.endsWith('.prisma')) {
    return (
      new RegExp(`^\\s*(?:model|enum)\\s+${sembol}\\s*\\{`, 'm').test(kaynak) ||
      new RegExp(`^\\s*${sembol}\\s+\\S`, 'm').test(kaynak)
    );
  }
  if (dosya.endsWith('.swift')) {
    return new RegExp(`\\b(?:struct|class|enum|func|let|var|protocol)\\s+${sembol}\\b`).test(
      kaynak,
    );
  }
  return new RegExp(
    `(?:export\\s+)?(?:default\\s+)?(?:async\\s+)?(?:function|const|let|var|class|enum|interface|type)\\s+${sembol}\\b`,
  ).test(kaynak);
}

/** Sembol burada ÇAĞRI/KULLANIM rolüyle mi duruyor (import ve tanım hariç). */
function cagriVarMi(kaynak: string, sembol: string, dosya: string): boolean {
  const kalip = new RegExp(`\\b${sembol}\\b`);
  return kaynak.split('\n').some(satir => {
    if (!kalip.test(satir)) return false;
    if (/^\s*import\b/.test(satir)) return false;
    if (/\bfrom\s+['"]/.test(satir)) return false;
    if (tanimVarMi(satir, sembol, dosya)) return false;
    return true;
  });
}

function capaDogrula(capa: KanalCapasi): void {
  const kok = capa.depo === 'ios' ? IOS_KOK : KOK;
  const kaynak = kaynakOku(kok, capa.dosya);
  const tamam =
    capa.rol === 'tanim'
      ? tanimVarMi(kaynak, capa.sembol, capa.dosya)
      : cagriVarMi(kaynak, capa.sembol, capa.dosya);
  if (!tamam) {
    throw new Error(`ÇAPA TUTMADI: ${capa.sembol} (${capa.rol}) @ ${capa.dosya}`);
  }
}

/** Canlı sayısal sabiti KAYNAKTAN oku — katalog kopyalayamaz, EŞLEŞMEK zorundadır. */
function canliSabit(goreliYol: string, sembol: string): number {
  const kaynak = kaynakOku(KOK, goreliYol);
  const es = kaynak.match(new RegExp(`\\b${sembol}\\s*(?::\\s*number)?\\s*=\\s*(-?\\d+)`));
  if (!es) throw new Error(`CANLI SABİT OKUNAMADI: ${sembol} @ ${goreliYol}`);
  return Number(es[1]);
}

/** Canlı bir string dizisini kaynaktan AYIKLA (kopya değil, okuma). */
function canliDizi(goreliYol: string, sembol: string): string[] {
  const kaynak = kaynakOku(KOK, goreliYol);
  const es = kaynak.match(new RegExp(`\\b${sembol}\\b[^=]*=\\s*\\[([^\\]]*)\\]`));
  if (!es) throw new Error(`CANLI DİZİ OKUNAMADI: ${sembol} @ ${goreliYol}`);
  return [...es[1].matchAll(/['"]([^'"]+)['"]/g)].map(m => m[1]);
}

/** Katalogdaki her düğümün anahtarını gez — gizli bir alan derinlerde saklanamasın. */
function tumAnahtarlar(dugum: unknown, toplam: string[] = []): string[] {
  if (Array.isArray(dugum)) {
    for (const e of dugum) tumAnahtarlar(e, toplam);
    return toplam;
  }
  if (dugum && typeof dugum === 'object') {
    for (const [k, v] of Object.entries(dugum as Record<string, unknown>)) {
      toplam.push(k);
      tumAnahtarlar(v, toplam);
    }
  }
  return toplam;
}

const KATALOG_GOVDESI = () => ({
  HARITA,
  KAVSAKLAR,
  ROTALAR,
  HARITA_SATIRLARI,
  HARITADAN_CIKARILAN,
  SINAV_SOZLESMESI,
  UYGULAMA_PENCERESI,
  SATIN_ALINAN_DIL,
  KAVSAK_HAREKETI,
  KAVSAK_UX,
  KOPYALANMAYAN,
});

/* ═════════════════════════════════════════════════════════════════════════ */

describe('KAVŞAK HARİTASI NÖBETİ', () => {
  describe('YASA-C1 · KANALSIZ İÇERİK YOK', () => {
    it('her rota bir KANAL adı ve en az bir kod çapası taşır', () => {
      expect(ROTALAR.length).toBeGreaterThan(0);
      for (const r of ROTALAR) {
        expect(r.kanal.trim().length).toBeGreaterThan(0);
        expect(r.capalar.length).toBeGreaterThan(0);
        for (const c of r.capalar) capaDogrula(c);
      }
    });

    it('her kavşağın SINAVI canlı yazan yola çapalıdır (şema + yazan + okuyan)', () => {
      for (const k of KAVSAKLAR) {
        expect(k.sinav.capalar.length).toBeGreaterThanOrEqual(3);
        for (const c of k.sinav.capalar) capaDogrula(c);
      }
    });

    it('haritanın her satırı bir kanal taşır; ÖDÜLSÜZ satır gerekçesini yazar', () => {
      for (const s of HARITA_SATIRLARI) {
        expect(s.kanal.trim().length).toBeGreaterThan(0);
        expect(s.capalar.length).toBeGreaterThan(0);
        for (const c of s.capalar) capaDogrula(c);
        if (s.odul === null) {
          expect(s.odulGerekce.trim().length).toBeGreaterThan(20);
        }
      }
    });

    it('HARİTADAN ÇIKARILAN her satır GEREKÇE + ÇAPA taşır — gerekçesiz çıkarma yok', () => {
      const kalemler = Object.entries(HARITADAN_CIKARILAN);
      expect(kalemler.length).toBeGreaterThanOrEqual(5);
      for (const [ad, kalem] of kalemler) {
        expect(`${ad}: ${kalem.sebep}`.length).toBeGreaterThan(60);
        expect(kalem.capalar.length).toBeGreaterThan(0);
        for (const c of kalem.capalar) capaDogrula(c);
      }
    });

    it('KARANLIK KANAL gerekçesi canlı kodla AYNI hükmü taşır (FIGHTARENA)', () => {
      // Katalog "arena karanlık" diyor; canlı quest kodu da tam olarak bunu
      // diyor. İkisi ayrışırsa biri bayattır — ve bayat olan HARİTAYA çizilir.
      expect(GOREVSIZ_METRIK.FIGHTARENA_BOUT).toBeDefined();
      expect(HARITADAN_CIKARILAN.KATA_MERDIVENI.sebep).toContain('GOREVSIZ_METRIK');
    });

    it('P1X ROTASI KANALSIZ olduğu için ÜRETİLMEDİ — ve bu bir YOKLUK KANITIDIR', () => {
      // Yokluk iddiası kapsam + yöntem ister: sezon ödül satırının GÖVDESİNİ
      // oku ve p1x sütununun OLMADIĞINI göster.
      const sema = kaynakOku(KOK, 'prisma/schema.prisma');
      const govde = sema.match(/model\s+SeasonRewardTier\s*\{([\s\S]*?)\n\}/);
      expect(govde).not.toBeNull();
      expect(/p1x/i.test(govde![1])).toBe(false);
      expect(HARITADAN_CIKARILAN.P1X_ROTASI).toBeDefined();
      expect(ROTALAR.some(r => /p1x/i.test(r.odemeKodu))).toBe(false);
    });
  });

  describe('YASA-C2 · MİKTAR YOK, FİYAT YOK', () => {
    const YASAK_ANAHTAR = [
      'fiyat',
      'price',
      'sku',
      'cost',
      'adet',
      'quantity',
      'miktar',
      'amount',
      'tutar',
    ];

    it('katalogda HİÇBİR derinlikte miktar/fiyat biçimli alan yoktur', () => {
      const anahtarlar = tumAnahtarlar(KATALOG_GOVDESI()).map(a => a.toLowerCase());
      for (const yasak of YASAK_ANAHTAR) {
        expect(anahtarlar.filter(a => a.includes(yasak))).toEqual([]);
      }
    });

    it('rota yalnız CANLI allowlist’ten öder — liste iki canlı kaynaktan okunur', () => {
      const dropListesi = canliDizi('src/features/lfa/lfa.drop.ts', 'BASIC_CONSUMABLE_CODES');
      const workerListesi = canliDizi(
        'src/workers/lfa-leaderboard-reward.worker.ts',
        'BASIC_CONSUMABLE_CODES',
      );
      expect(new Set(dropListesi)).toEqual(new Set(workerListesi));
      expect(new Set([...ODUL_ALLOWLIST])).toEqual(new Set(dropListesi));
      for (const r of ROTALAR) {
        expect(ODUL_ALLOWLIST).toContain(r.odemeKodu);
      }
    });

    it('üç rota ÜÇ FARKLI kod öder — aynı ödülü üç isimle sunmak seçim değildir', () => {
      const kodlar = ROTALAR.map(r => r.odemeKodu);
      expect(new Set(kodlar).size).toBe(kodlar.length);
    });

    it('GÜÇ ekseni allowlist DIŞINDA kalır — ustalık kalemi rota ödülü olamaz', () => {
      for (const guc of ['APS_MASTER', 'OMEGATSU_MASTER', 'ULTIMATE_MASTER', 'FIRE_MASTER']) {
        expect(ODUL_ALLOWLIST).not.toContain(guc);
      }
      for (const r of ROTALAR) expect(r.guc).toBe('YOK');
    });
  });

  describe('YASA-C3 · ARİTMETİK CANLI KAYNAKTAN TÜRETİLİR', () => {
    it('kavşak HXP’si elle yazılmaz — SEASON_XP_PER_TIER’dan türer', () => {
      expect(KAVSAK_HXP).toBe(KAVSAK_ARALIGI * SEASON_XP_PER_TIER);
      const canli = canliSabit('src/features/season/season.config.ts', 'SEASON_XP_PER_TIER');
      expect(SEASON_XP_PER_TIER).toBe(canli);
    });

    it('SON KADEME ÇATAL DEĞİLDİR — 50 düğümde ON değil DOKUZ çatal vardır', () => {
      expect(KAVSAK_SAYISI).toBe(SEASON_MAX_TIER / KAVSAK_ARALIGI - 1);
      expect(KAVSAKLAR.length).toBe(KAVSAK_SAYISI);
      expect(KAVSAKLAR.some(k => k.tier === SEASON_MAX_TIER)).toBe(false);
      expect(KAVSAKLAR[KAVSAKLAR.length - 1].tier).toBe(SEASON_MAX_TIER - KAVSAK_ARALIGI);
    });

    it('segmentler ARDIŞIKTIR ve tier 6..50’yi BOŞLUKSUZ kapatır', () => {
      const kapsanan = new Set<number>();
      for (const k of KAVSAKLAR) {
        expect(k.tier % KAVSAK_ARALIGI).toBe(0);
        expect(k.segment[0]).toBe(k.tier + 1);
        expect(k.segment[1]).toBe(k.tier + SEGMENT_UZUNLUGU);
        for (let t = k.segment[0]; t <= k.segment[1]; t++) {
          expect(kapsanan.has(t)).toBe(false); // çakışma = iki rota aynı düğümü öder
          kapsanan.add(t);
        }
      }
      expect(kapsanan.size).toBe(SEASON_MAX_TIER - KAVSAK_ARALIGI);
      for (let t = KAVSAK_ARALIGI + 1; t <= SEASON_MAX_TIER; t++)
        expect(kapsanan.has(t)).toBe(true);
    });

    it('kavşak aralığı iOS’un KENDİ cümlesinden gelir (tier % 5 == 0)', () => {
      if (!fs.existsSync(IOS_KOK)) {
        if (!IOS_ATLA) {
          throw new Error(
            `iOS DEPOSU YOK (${IOS_KOK}) ⇒ kavşak aralığı DOĞRULANAMADI. ` +
              'Yol için CHW_IOS_KOK, bilinçli atlama için CHW_IOS_ATLA=1.',
          );
        }
        console.warn(
          `⚠ iOS ÇAPASI ATLANDI (CHW_IOS_ATLA=1): "tier % ${KAVSAK_ARALIGI} == 0" doğrulanmadı.`,
        );
        return;
      }
      // ⚠ ÇIPA 2026-09-12'de TAŞINDI. iOS `HighwayPassView` içindeki
      //   `tier % 5 == 0` literalini SÖKTÜ ve kararı mühürlü çekirdeğe aldı
      //   (`InterchangeCore.isInterchange`). Kod iyileşti; nöbet onu
      //   regresyon sanıyordu. Yasa aynı: aralık HÂLÂ iOS'un KENDİ
      //   cümlesinden okunur, yalnız cümlenin adresi değişti.
      const cekirdek = kaynakOku(
        IOS_KOK,
        'CryptoHighway/Components/HighwayPass/Interchange/InterchangeCore.swift',
      );
      const adim = cekirdek.match(/static let step\s*=\s*(\d+)/);
      expect(adim).not.toBeNull();
      expect(Number(adim![1])).toBe(KAVSAK_ARALIGI);
      expect(cekirdek).toMatch(/tier % step == 0/);

      // Ve GÖRÜNÜM kendi literalini GERİ KOYMAMALI: kararı çekirdeğe sorar.
      const swift = kaynakOku(IOS_KOK, 'CryptoHighway/View/Main/HighwayPassView.swift');
      expect(swift).toContain('InterchangeCore.isInterchange(tier:');
      expect(swift).not.toMatch(/isInterchange\s*=\s*tier\s*%\s*\d+/);
    });
  });

  describe('YASA-C4 · EŞİK UYDURULMAZ', () => {
    it('ölçülmemiş eşik null’dır, PARK-OLCUM işaretlidir ve GEREKÇE taşır', () => {
      for (const k of KAVSAKLAR) {
        if (k.sinav.esik === null) {
          expect(k.sinav.esikDurumu).toBe('PARK-OLCUM');
          expect(k.sinav.esikGerekce.length).toBeGreaterThan(60);
        } else {
          expect(k.sinav.esikDurumu).toBe('OLCULDU');
          expect(k.sinav.esik).toBeGreaterThan(0);
        }
      }
    });

    it('eşik yokken ŞART CÜMLESİNDE rakam YOKTUR — yer tutucu {esik} durur', () => {
      for (const k of KAVSAKLAR) {
        if (k.sinav.esik !== null) continue;
        for (const metin of [k.sinav.sart.en, k.sinav.sart.tr]) {
          expect(metin).toContain('{esik}');
          expect(/\d/.test(metin)).toBe(false); // uydurma sayı ekrana SIZAMAZ
        }
      }
    });

    it('HİLE eşiği başarı eşiğine kopyalanamaz (canlı biyolojik tavan)', () => {
      const tekParmak = canliSabit('src/features/lfa/lfa.redis.ts', 'BIYOLOJIK_TAVAN_TEK_PARMAK');
      const parmak = canliSabit('src/features/lfa/lfa.redis.ts', 'DESTEKLENEN_PARMAK');
      const apsTavani = tekParmak * parmak;
      expect(apsTavani).toBeGreaterThan(0);
      for (const k of KAVSAKLAR) {
        if (k.sinav.olcu !== 'bestPeakAps') continue;
        expect(k.sinav.esik).not.toBe(apsTavani);
      }
    });

    it('ölçüm ALETİ diskte durur ve HİÇBİR ŞEY YAZMAZ', () => {
      const alet = kaynakOku(KOK, OLCUM_ALETI);
      expect(alet).toContain('findMany');
      for (const yazma of ['.create(', '.update(', '.upsert(', '.delete(', '$executeRaw']) {
        expect(alet.includes(yazma)).toBe(false);
      }
    });

    it('SINAV ÖLÇÜSÜ DENGELİDİR — üç ölçü üçer kez, ardışık tekrar yok', () => {
      const sayim = new Map<string, number>();
      for (const k of KAVSAKLAR) sayim.set(k.sinav.olcu, (sayim.get(k.sinav.olcu) ?? 0) + 1);
      expect([...sayim.values()].sort()).toEqual([3, 3, 3]);
      for (let i = 1; i < KAVSAKLAR.length; i++) {
        expect(KAVSAKLAR[i].sinav.olcu).not.toBe(KAVSAKLAR[i - 1].sinav.olcu);
      }
    });
  });

  describe('YASA-C5 · KAVŞAK PARAYLA AÇILMAZ', () => {
    it('sınav bedelsiz ve SINIRSIZ; ödeyene kolaylaşmaz', () => {
      expect(SINAV_SOZLESMESI.bedel).toBe('YOK');
      expect(SINAV_SOZLESMESI.denemeSayisi).toBe('SINIRSIZ');
      expect(SINAV_SOZLESMESI.odeyenAvantaji).toBe('YOK');
      expect(SINAV_SOZLESMESI.atlamaJetonu).toBe(false);
      expect(SINAV_SOZLESMESI.kademeSatinAlma).toBe(false);
      expect(SINAV_SOZLESMESI.ekstraDenemeSatisi).toBe(false);
      expect(SINAV_SOZLESMESI.dususCezasi).toContain('zaman');
    });

    it('hiçbir rota satın alınamaz ve katalog SATIŞ yüzeyi eklemez', () => {
      for (const r of ROTALAR) expect(r.satinAlinabilir).toBe(false);
      expect(SATIN_ALINAN_DIL.catalaEklenenSatisYuzeyi).toBe(0);
    });

    it('katalog KAYNAĞINDA satın alma ÇAĞRISI/ALANI yoktur (varlık değil ROL sorusu)', () => {
      // ⚠ "geçiyor mu" KÖR bir sorudur: bu dosya `pushPurchase`ı bir REDDİN
      // metni olarak zaten anıyor (KOPYALANMAYAN.kavsagiParayaAcma). Doğru soru
      // ÇAĞRI mı ALAN mı — aşağıdaki kalıplar yalnız onu yakalar.
      const katalog = kaynakOku(KOK, KATALOG_YOLU);
      const YASAK_ROL: [string, RegExp][] = [
        ['satın alma çağrısı', /\bpushPurchase\s*\(/],
        ['ürün kimliği alanı', /\b(appleProductId|productId|sku)\s*:/i],
        ['StoreKit içe aktarımı', /\bfrom\s+['\"][^'\"]*StoreKit/],
        ['paywall alanı', /\bpaywall\w*\s*:/i],
      ];
      for (const [ad, kalip] of YASAK_ROL) {
        if (kalip.test(katalog)) throw new Error(`SATIŞ ROLÜ KATALOGDA: ${ad}`);
      }
    });

    it('KOPYALANMAYANLAR listesi referansın kademe-tahsili desenini REDDEDER', () => {
      for (const [ad, cumle] of Object.entries(KOPYALANMAYAN)) {
        expect(`${ad}`.length).toBeGreaterThan(0);
        expect(cumle).toContain('ALINMADI');
      }
    });
  });

  describe('YASA-C6 · KAZANILAN ≠ SATIN ALINAN DİLİ', () => {
    it('rotaların üçü de brandGold (kanıt) dilindedir', () => {
      for (const r of ROTALAR) expect(r.gorselDil).toBe('brandGold');
    });

    it('satın alınanın dili NÖTR ve token AYRIDIR', () => {
      expect(SATIN_ALINAN_DIL.gorselDil).toBe('notr');
      expect(SATIN_ALINAN_DIL.aksanTokeni).toBe('Color.tierPremium');
      expect(SATIN_ALINAN_DIL.aksanTokeni).not.toBe(KAVSAK_UX.kazanilanDolgu);
      expect(KAVSAK_UX.kazanilanDolgu).toBe('Color.brandGold');
      expect(KAVSAK_UX.satinAlinanAksan).not.toBe(KAVSAK_UX.kazanilanDolgu);
    });

    it('iki token gerçekten iki AYRI renktir (iOS kaynağından)', () => {
      if (!fs.existsSync(IOS_KOK)) {
        if (!IOS_ATLA) throw new Error(`iOS DEPOSU YOK (${IOS_KOK}) ⇒ token ayrımı DOĞRULANAMADI.`);
        console.warn('⚠ iOS ÇAPASI ATLANDI: brandGold ↔ tierPremium ayrımı doğrulanmadı.');
        return;
      }
      const renk = kaynakOku(IOS_KOK, 'CryptoHighway/Extensions&Enums/Color.swift');
      const altin = renk.match(/brandGold\s*=\s*Color\(hex:\s*"([0-9A-Fa-f]{6})"\)/);
      const premium = renk.match(/tierPremiumHex\s*=\s*"([0-9A-Fa-f]{6})"/);
      expect(altin).not.toBeNull();
      expect(premium).not.toBeNull();
      expect(altin![1].toUpperCase()).not.toBe(premium![1].toUpperCase());
    });
  });

  describe('YASA-C7 · SAHTE ACİLİYET · TAKVİM KİLİDİ · SAKİNLEŞTİRME YOK', () => {
    const YASAK_KALIP: [string, RegExp][] = [
      [
        'geri sayım',
        /\b(countdown|expires?|ends in|time left|son şans|last chance|hurry|acele|kaçırma)\b/i,
      ],
      [
        'üretilmiş kıtlık',
        /\b(coming soon|yakında|only today|limited time|sınırlı süre|don.?t miss)\b/i,
      ],
      ['satış', /\b(buy|purchase|discount|sale|bundle|satın al|indirim|fiyat)\b/i],
      ['erteleme kolaylığı', /\b(streak freeze|freeze|skip|catch ?up|telafi|dondur)\b/i],
      [
        'sakinleştirme',
        /\b(don.?t worry|no pressure|take it easy|merak etme|acelen yok|üzülme)\b/i,
      ],
      [
        'takvim kilidi',
        /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|pazartesi|salı|çarşamba|perşembe|cuma|cumartesi|pazar)\b/i,
      ],
      ['referans IP', /\b(inverse world|trial grounds|supreme fist|shadaloo|wanted)\b/i],
    ];

    it('hiçbir oyuncu-görünür metin yasak kalıp taşımaz', () => {
      const metinler = tumOyuncuMetinleri();
      expect(metinler.length).toBeGreaterThan(40);
      for (const metin of metinler) {
        for (const [ad, kalip] of YASAK_KALIP) {
          if (kalip.test(metin)) {
            throw new Error(`YASAK KALIP (${ad}): "${metin}"`);
          }
        }
      }
    });

    it('hiçbir metinde para birimi glifi yoktur', () => {
      for (const metin of tumOyuncuMetinleri()) {
        expect(/[$€₺£¥]/.test(metin)).toBe(false);
      }
    });

    it('kilitli hâl ZORLUĞU GİZLEMEZ — şart ve bedelsizlik açıkça yazılıdır', () => {
      expect(SINAV_SOZLESMESI.seffaflik).toContain('kilitliyken');
      expect(KAVSAK_UX.kilitliHal.en.length).toBeGreaterThan(20);
      expect(KAVSAK_UX.kilitliHal.tr.length).toBeGreaterThan(20);
    });
  });

  describe('YASA-C8 · ÇATAL BİR KAPI DEĞİLDİR (SESSİZ KAYIP YOK)', () => {
    it('sınav geçilmese de merdiven DURMAZ — düz şerit öder', () => {
      expect(SINAV_SOZLESMESI.duzSerit).toMatch(/durmaz/i);
      expect(SINAV_SOZLESMESI.duzSerit).toMatch(/kaybolmaz|rehin/i);
      expect(KAVSAK_UX.duzSeritHali.en.length).toBeGreaterThan(10);
      expect(KAVSAK_UX.duzSeritHali.tr.length).toBeGreaterThan(10);
    });

    it('geç geçilen sınav ALINMIŞ ödülü geriye dönük YENİDEN YAZMAZ', () => {
      expect(SINAV_SOZLESMESI.gecikmeliGecis).toMatch(/geriye dönük/i);
      expect(SINAV_SOZLESMESI.sifirlama).toMatch(/bedelsiz/i);
    });

    it('boş durum TESELLİ değil DÜRÜST hâldir — “yine de ödüyor” der', () => {
      expect(HARITA.bosDurumEN).toMatch(/PAYS/);
      expect(HARITA.bosDurumTR).toMatch(/ÖDÜYOR/);
      for (const k of KAVSAKLAR) {
        expect(k.bosDurum.en.trim().length).toBeGreaterThan(10);
        expect(k.bosDurum.tr.trim().length).toBeGreaterThan(10);
      }
    });

    it('CANLI SEZONA DOKUNULMAZ — uygulama penceresi SCHEDULED’dir', () => {
      expect(UYGULAMA_PENCERESI.hedefSezonDurumu).toBe('SCHEDULED');
      expect(UYGULAMA_PENCERESI.canliSezonaDokunmaz).toBe(true);
      for (const c of UYGULAMA_PENCERESI.capalar) capaDogrula(c);
    });
  });

  describe('YASA-C9 · LFA DONUK · HAREKET RDL’DEN · ÖLÇÜLMEMİŞ MALİYET YOK', () => {
    it('sınav ölçüsü LFA’nın kalıcı kaydından OKUNUR — üç sütun da şemada var', () => {
      const sema = kaynakOku(KOK, 'prisma/schema.prisma');
      const govde = sema.match(/model\s+UserMissionProgress\s*\{([\s\S]*?)\n\}/);
      expect(govde).not.toBeNull();
      for (const olcu of ['bestPeakAps', 'longestChainCount', 'currentStreak']) {
        expect(govde![1]).toContain(olcu);
      }
      const kullanilan = new Set(KAVSAKLAR.map(k => k.sinav.olcu));
      expect([...kullanilan].sort()).toEqual(['bestPeakAps', 'currentStreak', 'longestChainCount']);
    });

    it('hiçbir metin LFA çarpanı/bonusu VAAT ETMEZ', () => {
      for (const metin of tumOyuncuMetinleri()) {
        expect(/\b(multiplier|bonus|boost your|çarpan|hızlandır)\b/i.test(metin)).toBe(false);
      }
    });

    it('hareket RDL token’ından geçer; doğrudan withAnimation YASAK', () => {
      for (const token of [
        KAVSAK_HAREKETI.secimTokeni,
        KAVSAK_HAREKETI.acilisTokeni,
        KAVSAK_HAREKETI.sayfaTokeni,
        KAVSAK_HAREKETI.kaydirmaTokeni,
      ]) {
        expect(token.startsWith('RDLMotion.')).toBe(true);
      }
      expect(KAVSAK_HAREKETI.yasakCagri).toContain('withAnimation');
      const katalog = kaynakOku(KOK, KATALOG_YOLU);
      // Yasağın ADI bu dosyada bir VERİ olarak duruyor (`yasakCagri`); aranan şey
      // adın kendisi değil GERÇEK bir çağrıdır — o yüzden kalıp SÜREYİ de ister.
      expect(/withAnimation\s*\(\s*\.easeInOut\s*\(\s*duration:\s*[\d.]/.test(katalog)).toBe(false);
    });

    it('ÖLÇÜLMEMİŞ MALİYET EKLENMEZ: ms yoksa sınıf PROPERTY_ONLY ve katman 0’dır', () => {
      if (KAVSAK_HAREKETI.kareButcesiMs === null) {
        expect(KAVSAK_HAREKETI.maliyetSinifi).toBe('PROPERTY_ONLY');
        expect(KAVSAK_HAREKETI.yeniKatman).toBe(0);
        expect(KAVSAK_HAREKETI.kareButcesiGerekce.length).toBeGreaterThan(60);
        expect(KAVSAK_HAREKETI.parkEdilen.length).toBeGreaterThan(0);
        expect(KAVSAK_HAREKETI.parkSebebi).toMatch(/8\.33|ölçüm/i);
      } else {
        expect(KAVSAK_HAREKETI.kareButcesiMs).toBeLessThanOrEqual(8.33);
      }
    });

    it('animasyonlu özellik sınıfı DAR: yalnız opacity + foregroundColor', () => {
      expect([...KAVSAK_HAREKETI.animasyonluOzellikler].sort()).toEqual([
        'foregroundColor',
        'opacity',
      ]);
    });

    it('repeatForever YOK ⇒ durdurulacak döngü de yok; hâl bir DURUMDUR', () => {
      expect(KAVSAK_HAREKETI.repeatForever).toBe(false);
      expect(KAVSAK_HAREKETI.yasamDongusu).toMatch(/repeatForever YOK/);
    });

    it('Reduce Motion hâli DÜRÜST — bilgi hareketin arkasına saklanmaz', () => {
      expect(KAVSAK_HAREKETI.reduceMotionHali).toMatch(/ANINDA/);
      expect(KAVSAK_HAREKETI.reduceMotionHali).toMatch(/honest\(travel: true\)/);
    });

    it('yeni kutlama TETİĞİ açılmaz (çakışma listesi) ve gerekçesi yazılıdır', () => {
      expect(KAVSAK_HAREKETI.kutlamaTetigi).toBeNull();
      expect(KAVSAK_HAREKETI.kutlamaGerekce.length).toBeGreaterThan(40);
    });
  });

  describe('UX · ULAŞILABİLİRLİK', () => {
    it('kavşak 1, rota 2, onay 3 dokunuş — üçüncüsü ÖDÜL değil VAZGEÇME kapısıdır', () => {
      expect(KAVSAK_UX.dokunusKavsagaKadar).toBe(1);
      expect(KAVSAK_UX.dokunusRotaSecimine).toBe(2);
      expect(KAVSAK_UX.onayDokunusu).toBe(3);
      expect(KAVSAK_UX.onayGerekce).toMatch(/geri alınamaz/i);
      expect(KAVSAK_UX.yeniEkran).toBe(0);
    });

    it('hedef alanı ≥ 44 pt ve yöntemi LAYOUT-NÖTR', () => {
      expect(KAVSAK_UX.hedefAlaniPt).toBeGreaterThanOrEqual(44);
      expect(KAVSAK_UX.hedefAlaniYontemi).toMatch(/contentShape/);
      expect(KAVSAK_UX.hedefAlaniYontemi).toMatch(/nötr|kaymaz/i);
    });

    it('tap jesti VoiceOver’a DÜĞME der; boş durum ZeroLaw’dan gelir', () => {
      expect(KAVSAK_UX.voiceOverTrait).toBe('.isButton');
      expect(KAVSAK_UX.bosDurumKaynagi).toBe('ZeroLaw.toTarget');
    });
  });

  describe('DİL PARİTESİ', () => {
    it('mantralar EN kanoniktir — büyük harf damga, çevrilmez', () => {
      const mantralar = [
        HARITA.mantraEN,
        ...KAVSAKLAR.map(k => k.mantraEN),
        ...ROTALAR.map(r => r.mantraEN),
      ];
      for (const m of mantralar) {
        expect(m).toBe(m.toUpperCase());
        expect(m.trim().length).toBeGreaterThan(0);
      }
    });

    it('her oyuncu metninin TR paritesi vardır ve EN ile AYNI DEĞİLDİR', () => {
      const ciftler: [string, string][] = [
        [HARITA.adEN, HARITA.adTR],
        [HARITA.aciklamaEN, HARITA.aciklamaTR],
        [HARITA.bosDurumEN, HARITA.bosDurumTR],
        [KAVSAK_UX.kilitliHal.en, KAVSAK_UX.kilitliHal.tr],
        [KAVSAK_UX.duzSeritHali.en, KAVSAK_UX.duzSeritHali.tr],
        ...KAVSAKLAR.map(k => [k.adEN, k.adTR] as [string, string]),
        ...KAVSAKLAR.map(k => [k.loreEN, k.loreTR] as [string, string]),
        ...KAVSAKLAR.map(k => [k.sinav.sart.en, k.sinav.sart.tr] as [string, string]),
        ...ROTALAR.map(r => [r.adEN, r.adTR] as [string, string]),
        ...ROTALAR.map(r => [r.loreEN, r.loreTR] as [string, string]),
      ];
      for (const [en, tr] of ciftler) {
        expect(tr.trim().length).toBeGreaterThan(0);
        expect(tr).not.toBe(en);
      }
    });

    it('kodlar TEKİLDİR — i18n anahtarı çakışamaz', () => {
      const kodlar = [
        ...KAVSAKLAR.map(k => k.kod),
        ...ROTALAR.map(r => r.kod),
        ...HARITA_SATIRLARI.map(s => s.kod),
      ];
      expect(new Set(kodlar).size).toBe(kodlar.length);
    });

    it('her kavşak GERÇEK rota kodlarına işaret eder — ölü referans yok', () => {
      const gecerli = new Set(ROTALAR.map(r => r.kod));
      for (const k of KAVSAKLAR) {
        expect(k.rotaKodlari.length).toBeGreaterThanOrEqual(2);
        for (const kod of k.rotaKodlari) expect(gecerli.has(kod)).toBe(true);
      }
    });
  });
});
