/**
 * KANIT RAFLARI NÖBETİ — 8 yasa.
 * Kapı: src/features/user/item/kanit-raflari.katalog.ts
 *
 * NEDEN BU NÖBET VAR
 * ──────────────────
 * Bu katalog bir metin dosyası gibi görünür ve tam olarak bu yüzden
 * tehlikelidir: içindeki tek bir sayı ya da tek bir cümle sessizce
 * değiştiğinde HİÇBİR test kırmızıya dönmezdi, ama ekranda oyuncuya
 * YALAN söylenmiş olurdu. Somut kırılma şekilleri:
 *   · eşik 25 → 24 yazılır ⇒ "25 zincir" diyen sunucuyla ekran ayrışır
 *   · mühür rafına "son 12 dönem" yazılır ⇒ kaçırma korkusu SATILMIŞ olur
 *   · forge rafına ölçülmemiş bir "3 gün" yazılır ⇒ uydurma bir vaat
 *   · bir karonun kanalı silinir ⇒ KANALSIZ, yani ÖLÜ içerik doğar
 *
 * ⚠ METİN NÖBETİ DİSİPLİNİ: bu dosya kaynak ararken önce YORUMLARI AYIKLAR.
 * Bir yorum kusurun metnini alıntılayabilir (`leaderboardRewardDistribution`
 * worker'da bir yorum satırında da geçiyor) ve ayıklanmazsa nöbet yorumu
 * kod sanardı. Ve arama "geçiyor mu" değil "HANGİ ROLLE" sorusunu sorar.
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  KANIT_RAFLARI,
  KANIT_KOLEKSIYONU,
  SATIN_ALINAN_DIL,
  RAF_HAREKETI,
  RAF_UX,
  INKAR_CUMLELERI,
  INKAR_ISARETLERI,
  tumOyuncuMetinleri,
  KanitRafi,
  KanalCapasi,
} from '../../src/features/user/item/kanit-raflari.katalog';

const KOK = path.resolve(__dirname, '../..');

/** Yorumları AYIKLA — blok yorum + satır yorumu. Şerit yerine boşluk koy ki
 *  satır sayısı bozulmasın ve yanlışlıkla iki jeton birleşmesin. */
function yorumsuz(kaynak: string): string {
  return kaynak
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
}

const kaynakOnbellek = new Map<string, string>();
function kaynakOku(goreliYol: string): string {
  const onbellekte = kaynakOnbellek.get(goreliYol);
  if (onbellekte !== undefined) return onbellekte;
  const tam = path.join(KOK, goreliYol);
  if (!fs.existsSync(tam)) throw new Error(`ÇAPA DOSYASI YOK: ${goreliYol}`);
  const metin = yorumsuz(fs.readFileSync(tam, 'utf8'));
  kaynakOnbellek.set(goreliYol, metin);
  return metin;
}

/** Sembol bu dosyada TANIM rolüyle mi duruyor. */
function tanimVarMi(kaynak: string, sembol: string): boolean {
  const kalip = new RegExp(
    `(?:export\\s+)?(?:default\\s+)?(?:async\\s+)?` +
      `(?:function|const|let|var|class|enum|interface|type)\\s+${sembol}\\b`,
  );
  return kalip.test(kaynak);
}

/** Sembol bu dosyada ÇAĞRI/KULLANIM rolüyle mi duruyor (import ve tanım hariç). */
function cagriVarMi(kaynak: string, sembol: string): boolean {
  const satirlar = kaynak.split('\n');
  const sembolKalibi = new RegExp(`\\b${sembol}\\b`);
  return satirlar.some(satir => {
    if (!sembolKalibi.test(satir)) return false;
    if (/^\s*import\b/.test(satir)) return false;
    if (/\bfrom\s+['"]/.test(satir)) return false;
    if (tanimVarMi(satir, sembol)) return false;
    return true;
  });
}

/** Canlı sayısal sabiti KAYNAKTAN oku — katalog onu kopyalayamaz, EŞLEŞMEK zorundadır. */
function canliSabit(goreliYol: string, sembol: string): number {
  const kaynak = kaynakOku(goreliYol);
  const eslesme = kaynak.match(new RegExp(`\\b${sembol}\\s*(?::\\s*number)?\\s*=\\s*(-?\\d+)`));
  if (!eslesme) throw new Error(`CANLI SABİT OKUNAMADI: ${sembol} @ ${goreliYol}`);
  return Number(eslesme[1]);
}

/** Katalogdaki her düğümü gez — gizli bir fiyat alanı derinlerde saklanamasın. */
function tumAnahtarlar(dugum: unknown, toplam: string[] = []): string[] {
  if (Array.isArray(dugum)) {
    for (const eleman of dugum) tumAnahtarlar(eleman, toplam);
    return toplam;
  }
  if (dugum && typeof dugum === 'object') {
    for (const [anahtar, deger] of Object.entries(dugum as Record<string, unknown>)) {
      toplam.push(anahtar);
      tumAnahtarlar(deger, toplam);
    }
  }
  return toplam;
}

function capalariDogrula(capalar: KanalCapasi[], baglam: string): void {
  for (const capa of capalar) {
    const kaynak = kaynakOku(capa.dosya);
    const gecerli = capa.rol === 'tanim'
      ? tanimVarMi(kaynak, capa.sembol)
      : cagriVarMi(kaynak, capa.sembol);
    if (!gecerli) {
      throw new Error(
        `${baglam}: '${capa.sembol}' sembolü ${capa.dosya} içinde '${capa.rol}' ` +
          `rolüyle BULUNAMADI (yorumlar ayıklandıktan sonra).`,
      );
    }
  }
}

describe('KANIT RAFLARI NÖBETİ', () => {
  /* ─────────────────────────────────────────────────────────────────────
   * YASA-K1 · KANALSIZ İÇERİK YOK
   * Her raf ve her karo bir KAZANIM KANALI adı taşır ve o kanalın kodda
   * bir çapası vardır. Kanalsız içerik ölü içeriktir.
   * ───────────────────────────────────────────────────────────────────── */
  describe('YASA-K1 · KANALSIZ İÇERİK YOK', () => {
    it('üç raf vardır ve üçünün kanalı BİRBİRİNDEN FARKLIDIR', () => {
      expect(KANIT_RAFLARI).toHaveLength(3);
      const kanallar = KANIT_RAFLARI.map(r => r.kanal);
      expect(new Set(kanallar).size).toBe(3);
    });

    it.each(KANIT_RAFLARI.map(r => [r.kod, r] as [string, KanitRafi]))(
      '%s · rafın kanalı doludur ve kodda tanım+çağrı rolüyle çapalıdır',
      (kod, raf) => {
        expect(raf.kanal.trim().length).toBeGreaterThan(0);
        expect(raf.capalar.length).toBeGreaterThan(0);
        expect(raf.capalar.some(c => c.rol === 'tanim')).toBe(true);
        capalariDogrula(raf.capalar, `raf ${kod}`);
      },
    );

    it('her KARO kendi kanalını ve çapasını taşır', () => {
      for (const raf of KANIT_RAFLARI) {
        expect(raf.karolar.length).toBeGreaterThan(0);
        for (const karo of raf.karolar) {
          expect(karo.kanal.trim().length).toBeGreaterThan(0);
          expect(karo.capalar.length).toBeGreaterThan(0);
          capalariDogrula(karo.capalar, `karo ${karo.kod}`);
        }
      }
    });

    it('KANAL ÇAKIŞMASI YOK — hiçbir raf başka rafın besleyicisini kullanmaz', () => {
      const capaDosyalari = KANIT_RAFLARI.map(
        r => new Set(r.capalar.map(c => `${c.dosya}#${c.sembol}`)),
      );
      for (let i = 0; i < capaDosyalari.length; i++) {
        for (let j = i + 1; j < capaDosyalari.length; j++) {
          const ortak = [...capaDosyalari[i]].filter(x => capaDosyalari[j].has(x));
          expect(ortak).toEqual([]);
        }
      }
    });
  });

  /* ─────────────────────────────────────────────────────────────────────
   * YASA-K2 · EŞİK TAŞIR, FİYAT TAŞIMAZ
   * ───────────────────────────────────────────────────────────────────── */
  describe('YASA-K2 · EŞİK TAŞIR, FİYAT TAŞIMAZ', () => {
    const FIYAT_ANAHTARLARI = /^(fiyat|price|priceGold|p1x|p1xPrice|sku|cost|maliyet|indirim|discount)$/i;

    it('katalogda HİÇBİR derinlikte fiyat biçimli alan yoktur', () => {
      const anahtarlar = tumAnahtarlar({ KANIT_RAFLARI, KANIT_KOLEKSIYONU });
      const suclular = anahtarlar.filter(a => FIYAT_ANAHTARLARI.test(a));
      expect(suclular).toEqual([]);
    });

    it('her raf pozitif bir EŞİK taşır ve satın alınamaz', () => {
      for (const raf of KANIT_RAFLARI) {
        expect(raf.esik).toBeGreaterThan(0);
        expect(raf.satinAlinabilir).toBe(false);
      }
    });
  });

  /* ─────────────────────────────────────────────────────────────────────
   * YASA-K3 · EŞİK SUNUCU GERÇEĞİDİR
   * Katalogdaki sayı, canlı sabitten KOPYALANMAZ — ona EŞİT olmak zorundadır.
   * ───────────────────────────────────────────────────────────────────── */
  describe('YASA-K3 · EŞİK SUNUCU GERÇEĞİDİR', () => {
    it('GILD COUNT eşiği = canlı GILD_THRESHOLD', () => {
      const raf = KANIT_RAFLARI.find(r => r.kod === 'gild_count')!;
      expect(raf.esik).toBe(canliSabit(raf.esikDosyasi, raf.esikSembolu));
    });

    it('REFORGE MARK eşiği = canlı STANDARD_MAX (Paragon +0)', () => {
      const raf = KANIT_RAFLARI.find(r => r.kod === 'forge_mark')!;
      expect(raf.esik).toBe(canliSabit(raf.esikDosyasi, raf.esikSembolu));
    });

    it('REFORGE MARK eşiği DETERMİNİSTİK bölgede — calcBaseChance orada 100 döner', () => {
      const kaynak = kaynakOku('src/features/refinement/refinement.service.ts');
      expect(kaynak).toMatch(/if\s*\(\s*level\s*<\s*STANDARD_MAX\s*\)\s*return\s+100/);
    });
  });

  /* ─────────────────────────────────────────────────────────────────────
   * YASA-K4 · KAZANILAN ≠ SATIN ALINAN GÖRSEL DİLİ
   * ───────────────────────────────────────────────────────────────────── */
  describe('YASA-K4 · KAZANILAN ≠ SATIN ALINAN DİLİ', () => {
    it('üç rafın üçü de brandGold (kazanılan) dilindedir', () => {
      for (const raf of KANIT_RAFLARI) expect(raf.gorselDil).toBe('brandGold');
    });

    it('satın alınanın dili NÖTR ve brandGold DEĞİLDİR', () => {
      expect(SATIN_ALINAN_DIL.gorselDil).toBe('notr');
      expect(SATIN_ALINAN_DIL.gorselDil).not.toBe('brandGold');
    });

    it('UX sözleşmesinde iki dil AYRI token ile yazılıdır', () => {
      expect(RAF_UX.kazanilanDolgu).toContain('brandGold');
      expect(RAF_UX.satinAlinanYazi).not.toContain('brandGold');
    });
  });

  /* ─────────────────────────────────────────────────────────────────────
   * YASA-K5 · SAHTE ACİLİYET YOK
   * Kıtlık ancak kurallar şeffafsa statüdür. Raf yenilenmez, kaçırılamaz.
   * ───────────────────────────────────────────────────────────────────── */
  describe('YASA-K5 · SAHTE ACİLİYET YOK', () => {
    /** ACİLİYET — DÜZ YASAK. Bu ailenin dürüst kullanımı YOKTUR. */
    const ACILIYET_YASAK = [
      'last chance', 'limited time', 'only today', 'expires', 'expiring',
      'countdown', 'ends in', 'hurry', 'don’t miss', 'dont miss', 'act now',
      'refreshes', 'resets in', 'while supplies',
      'son şans', 'süre doluyor', 'kaçırma', 'yenilenir', 'sınırlı süre',
      'acele et', 'son gün', 'tükeniyor',
    ];

    /**
     * SATIŞ AİLESİ — yalnız İNKÂR için serbest.
     * 🔴 Bu ayrımı nöbet bana ÖĞRETTİ: ilk hâli düz yasaktı ve *"NOTHING HERE
     * IS FOR SALE"* cümlesini, yani doktrinin kendi cümlesini, kırdı. Düz
     * yasak metni muğlaklığa iter. Muafiyet DOSYAYA değil CÜMLEYE verilir.
     */
    const SATIS_AILESI = ['buy', 'bought', 'purchase', 'sale', 'price', 'satın al', 'indirim', 'fiyat'];

    it('hiçbir oyuncu-görünür metin ACİLİYET dili taşımaz (istisnasız)', () => {
      const suclular: string[] = [];
      for (const metin of tumOyuncuMetinleri()) {
        const kucuk = metin.toLowerCase();
        for (const kelime of ACILIYET_YASAK) {
          if (kucuk.includes(kelime)) suclular.push(`${kelime} → "${metin}"`);
        }
      }
      expect(suclular).toEqual([]);
    });

    it('SATIŞ kelimesi yalnız İNKÂR CÜMLESİNDE geçer — kapı 1: listede olacak', () => {
      const suclular: string[] = [];
      for (const metin of tumOyuncuMetinleri()) {
        const kucuk = metin.toLowerCase();
        const tasiyor = SATIS_AILESI.some(k => kucuk.includes(k));
        if (tasiyor && !INKAR_CUMLELERI.includes(metin)) {
          suclular.push(`İNKÂR LİSTESİNDE DEĞİL → "${metin}"`);
        }
      }
      expect(suclular).toEqual([]);
    });

    it('inkâr listesi ÇÖP KUTUSU DEĞİL — her girdi bir satış kelimesi taşır', () => {
      // Muafiyet listesi, muaf olmaya İHTİYACI olmayan cümlelerle şişerse
      // gerçek bir ihlal o kalabalığın içinde göze batmaz.
      for (const cumle of INKAR_CUMLELERI) {
        const kucuk = cumle.toLowerCase();
        expect(SATIS_AILESI.some(k => kucuk.includes(k))).toBe(true);
      }
    });

    it('kapı 2: inkâr listesindeki her cümle GERÇEKTEN olumsuzlar', () => {
      // Listeye "SALE TODAY" eklemek kapı 1'i geçer, BURADA düşer.
      for (const cumle of INKAR_CUMLELERI) {
        const kucuk = cumle.toLowerCase();
        const isaretli = INKAR_ISARETLERI.some(i => kucuk.includes(i));
        expect(`${cumle} :: olumsuzlama=${isaretli}`).toContain('olumsuzlama=true');
      }
    });

    it('hiçbir metinde para birimi glifi yoktur', () => {
      for (const metin of tumOyuncuMetinleri()) {
        expect(metin).not.toMatch(/[$€₺]/);
      }
    });
  });

  /* ─────────────────────────────────────────────────────────────────────
   * YASA-K6 · MÜHÜR TAVANI BİR PENCEREDİR, PAYDA DEĞİL
   * `MUHUR_SAYISI = 12` görüntüleme sınırıdır. n/12 yazmak, rafa bir
   * KAPANMA iması ekler ve kaçırma korkusu satar.
   * ───────────────────────────────────────────────────────────────────── */
  describe('YASA-K6 · 12 BİR PENCEREDİR', () => {
    const muhur = KANIT_RAFLARI.find(r => r.kod === 'period_seal')!;

    it('mühür rafının N’i dönem TÜRÜ sayısıdır (3), 12 DEĞİLDİR', () => {
      expect(muhur.hedef).toBe(3);
      expect(muhur.hedef).not.toBe(canliSabit(muhur.esikDosyasi, 'MUHUR_SAYISI'));
    });

    it('sunucu penceresi hâlâ 12 — katalog gerekçesi onu PENCERE olarak anar', () => {
      expect(canliSabit(muhur.esikDosyasi, 'MUHUR_SAYISI')).toBe(12);
      expect(muhur.hedefGerekce.toLowerCase()).toContain('pencere');
    });

    it('her rafın N’i bir GEREKÇE cümlesiyle gelir — payda uydurulamaz', () => {
      for (const raf of KANIT_RAFLARI) {
        expect(raf.hedef).toBeGreaterThan(0);
        expect(raf.hedefGerekce.trim().length).toBeGreaterThan(20);
      }
    });

    // DERSLER KARAR 117 (Blok 372): GILD COUNT paydası 15 → 3 (canlı motor hat başına bir karo). Üç rafın
    // paydası bugün aynı sayı (3) ama her biri KENDİ karo sayısıdır; bağımsızlık karo kümesinde sınanır.
    it('her rafın paydası KENDİ karo sayısıdır — üç bağımsız raf, üç ayrı doluluk', () => {
      for (const raf of KANIT_RAFLARI) expect(raf.hedef).toBe(raf.karolar.length);
      const kodlar = KANIT_RAFLARI.flatMap(r => r.karolar.map(k => k.kod));
      expect(new Set(kodlar).size).toBe(kodlar.length);
    });
  });

  /* ─────────────────────────────────────────────────────────────────────
   * YASA-K7 · ÖLÇÜLMEMİŞ GÜN SAYISI EKRANA YAZILMAZ
   * Ekranda görünen "N gün" yanlışsa oyuncuya YALAN söyler.
   * ───────────────────────────────────────────────────────────────────── */
  describe('YASA-K7 · ÖLÇÜLMEMİŞ GÜN SAYISI YAZILMAZ', () => {
    it('gün sayısı olan rafın DAYANAĞI, olmayanın SEBEBİ yazılıdır', () => {
      for (const raf of KANIT_RAFLARI) {
        expect(raf.gunSayisiGerekce.trim().length).toBeGreaterThan(30);
        if (raf.gunSayisi === null) {
          expect(raf.gunSayisiGerekce.toUpperCase()).toContain('ÖLÇÜLEMEDİ');
        } else {
          expect(raf.gunSayisi).toBeGreaterThan(0);
        }
      }
    });

    it('ölçülmemiş rafın oyuncu-görünür metinlerinde SÜRE geçmez', () => {
      const zamanKalibi = /\b\d+\s*(gün|gun|day|days|hafta|week|weeks|ay|month|months|saat|hour)\b/i;
      for (const raf of KANIT_RAFLARI) {
        if (raf.gunSayisi !== null) continue;
        const metinler = [
          raf.adEN, raf.adTR, raf.aciklamaEN, raf.aciklamaTR,
          raf.mantraEN, raf.loreEN, raf.loreTR, raf.bosDurumEN, raf.bosDurumTR,
          ...raf.karolar.flatMap(k => [k.adEN, k.adTR, k.mantraEN, k.sart.en, k.sart.tr]),
        ];
        for (const metin of metinler) expect(metin).not.toMatch(zamanKalibi);
      }
    });

    it('REFORGE MARK ölçülmemiş olarak işaretlidir (P1X musluğu sunucuda yok)', () => {
      const forge = KANIT_RAFLARI.find(r => r.kod === 'forge_mark')!;
      expect(forge.gunSayisi).toBeNull();
    });
  });

  /* ─────────────────────────────────────────────────────────────────────
   * YASA-K8 · LFA DONUK · HAREKET RDL’DEN GEÇER
   * ───────────────────────────────────────────────────────────────────── */
  describe('YASA-K8 · LFA DONUK · HAREKET RDL’DEN', () => {
    it('üç raf da LFA’yı yalnız OKUR', () => {
      for (const raf of KANIT_RAFLARI) expect(raf.lfaTemasi).toBe('okur');
    });

    it('hiçbir metin bir LFA çarpanı/bonusu VAAT ETMEZ', () => {
      const gucKelimeleri = /\b(multiplier|çarpan|bonus|boost|drop rate|combo tier|pay-to-win)\b/i;
      for (const metin of tumOyuncuMetinleri()) {
        expect(metin).not.toMatch(gucKelimeleri);
      }
    });

    it('hareket RDL token’ından geçer, doğrudan withAnimation YASAK', () => {
      expect(RAF_HAREKETI.varisTokeni).toMatch(/^RDLMotion\./);
      expect(RAF_HAREKETI.kademeTokeni).toMatch(/^RDLMotion\./);
      expect(RAF_HAREKETI.yasakCagri).toContain('withAnimation');
    });

    it('kademe aritmetiği panelin İÇİNDE biter — 6 × 35 ms = 210 ms', () => {
      expect(RAF_HAREKETI.kademeTavani * RAF_HAREKETI.kademeAdimiSn * 1000)
        .toBeCloseTo(RAF_HAREKETI.kademeToplamMs, 5);
      expect(RAF_HAREKETI.kademeToplamMs).toBeLessThan(340); // RDLMotion.panel = 0.34 s
    });

    it('repeatForever YOK ⇒ durdurulacak yaşam döngüsü de yok; glow PARK edilmiş', () => {
      expect(RAF_HAREKETI.repeatForever).toBe(false);
      expect(RAF_HAREKETI.parkEdilen.length).toBeGreaterThan(0);
      expect(RAF_HAREKETI.parkSebebi).toContain('8.33');
    });

    it('Reduce Motion hâli DÜRÜST — bilgi hareketin arkasına saklanmaz', () => {
      expect(RAF_HAREKETI.reduceMotionHali).toMatch(/aynen okunur/i);
    });

    it('yeni animasyonlu özellik SINIFI eklenmemiştir (yalnız opacity + offset)', () => {
      expect([...RAF_HAREKETI.animasyonluOzellikler].sort()).toEqual(['offset', 'opacity']);
    });
  });

  /* ─────────────────────────────────────────────────────────────────────
   * ULAŞILABİLİRLİK — kazanılmışa üç adım uzaklık bir kusurdur (26.42 dersi)
   * ───────────────────────────────────────────────────────────────────── */
  describe('UX · ULAŞILABİLİRLİK', () => {
    it('raf 1, karo detayı 2 dokunuş; hedef alanı ≥ 44pt', () => {
      expect(RAF_UX.dokunusRafaKadar).toBe(1);
      expect(RAF_UX.dokunusKaroDetayina).toBeLessThanOrEqual(2);
      expect(RAF_UX.hedefAlaniPt).toBeGreaterThanOrEqual(44);
      expect(RAF_UX.voiceOverTrait).toBe('.isButton');
    });

    it('boş durum ZeroLaw’dan gelir ve her raf kendi boş cümlesini taşır', () => {
      expect(RAF_UX.bosDurumKaynagi).toBe('ZeroLaw.toTarget');
      for (const raf of KANIT_RAFLARI) {
        expect(raf.bosDurumEN.trim().length).toBeGreaterThan(0);
        expect(raf.bosDurumTR.trim().length).toBeGreaterThan(0);
      }
    });
  });

  /* ─────────────────────────────────────────────────────────────────────
   * EN/TR PARİTE — mantra EN kalır ([K]), oyuncu metni çift dillidir
   * ───────────────────────────────────────────────────────────────────── */
  describe('DİL PARİTESİ', () => {
    it('her EN alanın TR karşılığı vardır ve ikisi AYNI metin değildir', () => {
      for (const raf of KANIT_RAFLARI) {
        for (const [en, tr] of [
          [raf.adEN, raf.adTR],
          [raf.aciklamaEN, raf.aciklamaTR],
          [raf.loreEN, raf.loreTR],
          [raf.bosDurumEN, raf.bosDurumTR],
        ] as [string, string][]) {
          expect(tr.trim().length).toBeGreaterThan(0);
          expect(tr).not.toBe(en);
        }
        for (const karo of raf.karolar) {
          expect(karo.sart.tr.trim().length).toBeGreaterThan(0);
          expect(karo.sart.tr).not.toBe(karo.sart.en);
        }
      }
    });

    it('mantralar EN kanoniktir — büyük harf damga, çevrilmez', () => {
      const mantralar = [
        KANIT_KOLEKSIYONU.mantraEN,
        ...KANIT_RAFLARI.map(r => r.mantraEN),
        ...KANIT_RAFLARI.flatMap(r => r.karolar.map(k => k.mantraEN)),
      ];
      for (const m of mantralar) {
        expect(m).toBe(m.toUpperCase());
        expect(m.trim().length).toBeGreaterThan(0);
      }
    });

    it('karo kodları TEKİLDİR — i18n anahtarı çakışamaz', () => {
      const kodlar = KANIT_RAFLARI.flatMap(r => r.karolar.map(k => k.kod));
      expect(new Set(kodlar).size).toBe(kodlar.length);
    });
  });
});
