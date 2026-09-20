/**
 * ═══════════════════════════════════════════════════════════════════════════
 * AĞIRLIK KAPISI NÖBETİ — dokuz yasa (2026-09-10)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Kapı: `src/content/agirlik-kapisi/agirlik-kapisi.icerik.ts`
 *
 *  YASA-K1  KANALSIZ İÇERİK YOK    her parça kapalı sözlükten kanal taşır;
 *                                  her yasanın çapası CANLI kodda TUTAR
 *  YASA-K2  KAZANILAN ≠ SATIN ALINAN  brandGold YALNIZ kazanılana; kapının
 *                                  kendi metinleri altın GİYEMEZ
 *  YASA-K3  RED BİR MEKANİZMA TAŞIR  düşen her aday ADLI bir yasada düşer ve
 *                                  o yasanın çapası ölçülebilir
 *  YASA-K4  ÖLÜ SABİTE YASLANILMAZ  "hiç çağrılmıyor" iddiası TARANARAK
 *                                  kanıtlanır + tarayıcı POZİTİF kontrolle
 *                                  sınanır (vakum-başarı kapısı)
 *  YASA-K5  KAPI SIRALI VE SAF     ilk takılan yasada durur · determinist ·
 *                                  kardeş yeminin şekli A–D'den GEÇER
 *  YASA-K6  İKİNCİ KOPYA YOK       kardeş bildirimin yeminleri burada
 *                                  YENİDEN TANIMLANMAZ
 *  YASA-K7  SESSİZ KAPANMA YOK     her yasanın oyuncuya giden cümlesi var
 *  YASA-K8  YASAK SÖZLÜK           aciliyet · sakinleştirme · çarpan · IP ·
 *                                  tutulmuş ad — hiçbiri metinlerde yok
 *  YASA-K9  HAREKET + ÖLÇÜLMEMİŞ MALİYET  RDL kapısı · repeatForever yok ·
 *                                  ms uydurulmaz · 44pt · VoiceOver
 *
 * ⚠ VARLIK SORGUSU KÖRDÜR: hiçbir yasa "sembol dosyada geçiyor mu" DEMEZ.
 *   Yorumlar AYIKLANIR (yorum kodu taklit eder) ve sembolün ROLÜ sorulur.
 * ⚠ Bu nöbet SAFTIR: DB yok, Redis yok, ağ yok. Paylaşımlı test DB'sindeki
 *   çok-ajanlı kararsızlık bu dosyayı ETKİLEMEZ.
 */

import * as fs from 'fs';
import * as path from 'path';

import {
  KANALLAR,
  KAZANIM_TOKENLARI,
  SATIN_ALIM_TOKENLARI,
  KANAL,
  KARDES_BILDIRIM,
  KAPI_YASALARI,
  KAPANMA_METNI,
  KAPI_HAREKETI,
  KAPI_UX,
  METINLER,
  PARK,
  TARTILANLAR,
  GECEN_ADAY_SAYISI,
  KOPYALANMAYACAKLAR,
  CEZA,
  EKONOMIK_ETKI,
  ETKI_ALANLARI,
  YASAK_ACILIYET,
  YASAK_CARPAN,
  YASAK_REFERANS_IP,
  YASAK_SAKINLESTIRME,
  YASAK_TUTULMUS_AD,
  YEMINLER,
  agirligiTart,
  yasayiBul,
  tumOyuncuMetinleri,
  type AgirlikAdayi,
  type Capa,
  type YasaKodu,
} from '../../src/content/agirlik-kapisi/agirlik-kapisi.icerik';

const KOK = path.resolve(__dirname, '../..');
const IOS_KOK = process.env.CHW_IOS_KOK ?? (process.env.CHW_IOS_KOK ?? '/Users/ustareader/Documents/CryptoHighwayIOS');
const IOS_ATLA = process.env.CHW_IOS_ATLA === '1';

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

/** Sembol burada TANIM rolüyle mi duruyor (TS · Swift · Prisma). */
function tanimVarMi(kaynak: string, sembol: string, dosya: string): boolean {
  if (dosya.endsWith('.prisma')) {
    return (
      new RegExp(`^\\s*(?:model|enum)\\s+${sembol}\\s*\\{`, 'm').test(kaynak) ||
      new RegExp(`^\\s*${sembol}\\s+\\S`, 'm').test(kaynak)
    );
  }
  if (dosya.endsWith('.swift')) {
    return new RegExp(`\\b(?:struct|class|enum|func|let|var|protocol)\\s+${sembol}\\b`).test(kaynak);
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

/** Yorumlar ayıklandıktan SONRA metin olarak geçiyor mu (Redis alan adları). */
function metinVarMi(kaynak: string, sembol: string): boolean {
  return new RegExp(`\\b${sembol}\\b`).test(kaynak);
}

function capaTutarMi(capa: Capa): boolean {
  const kok = capa.depo === 'ios' ? IOS_KOK : KOK;
  const kaynak = kaynakOku(kok, capa.dosya);
  if (capa.rol === 'tanim') return tanimVarMi(kaynak, capa.sembol, capa.dosya);
  if (capa.rol === 'cagri') return cagriVarMi(kaynak, capa.sembol, capa.dosya);
  return metinVarMi(kaynak, capa.sembol);
}

/** `src/` altındaki TÜM .ts dosyaları — yalnız bir kez gezilir. */
let srcDosyalariOnbellek: string[] | null = null;
function srcDosyalari(): string[] {
  if (srcDosyalariOnbellek) return srcDosyalariOnbellek;
  const bulunan: string[] = [];
  const gez = (dizin: string): void => {
    for (const giris of fs.readdirSync(dizin, { withFileTypes: true })) {
      const tam = path.join(dizin, giris.name);
      if (giris.isDirectory()) gez(tam);
      else if (giris.name.endsWith('.ts')) bulunan.push(tam);
    }
  };
  gez(path.join(KOK, 'src'));
  srcDosyalariOnbellek = bulunan;
  return bulunan;
}

/**
 * Sembolün `src/` içinde GEÇTİĞİ dosyalar — yorumlar AYIKLANMIŞ hâlde.
 *
 * ⚠ "YOK" demek KAPSAM + YÖNTEM kanıtı ister. Bu yüzden fonksiyon boş liste
 *   döndürmekle yetinmez: kapsamı (kaç dosya tarandı) çağıran taraf ölçer ve
 *   tarayıcının kendisi POZİTİF KONTROLLE sınanır (bkz. YASA-K4).
 */
/**
 * Dize sabitlerini boşaltır — bir sembolün TIRNAK İÇİNDE anılması ÇAĞRI değildir.
 * (2026-09-11: bu bildirimin kendi dosyası `DECAY_WINDOW_MS`i çapa/mekanizma
 * DİZELERİNDE anıyor; "çağrısı YOK" iddiası KOD hakkındadır, belge hakkında
 * değil — belge kodu taklit eder.)
 */
function dizesiz(kaynak: string): string {
  return kaynak.replace(/`(?:\\.|[^`\\])*`|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/g, '""');
}

function srcGecenDosyalar(sembol: string): string[] {
  const kalip = new RegExp(`\\b${sembol}\\b`);
  return srcDosyalari()
    .filter(tam => kalip.test(dizesiz(yorumsuz(fs.readFileSync(tam, 'utf8')))))
    .map(tam => path.relative(KOK, tam));
}

/** Kardeş yeminin ŞEKLİ — kapı A–D yasalarından geçirmeli. */
const KARDES_SEKLI: AgirlikAdayi = {
  kimlik: 'bareChain',
  adEN: 'BARE CHAIN',
  adTR: 'ÇIPLAK ZİNCİR',
  olcuKaynagi: "userItemEquipment{gameSlug:'lfa'} + userBadge{slot:1}",
  kanitiniYokEder: false,
  tavanYemini: false,
  tabanVar: false,
  kayitKapisiVar: true,
  yoklukIddiasi: true,
  acilisUcuOkunur: true,
};

/* ═════════════════════════════════════════════════════════════════════════
 * NÖBET
 * ═════════════════════════════════════════════════════════════════════════ */

describe('AĞIRLIK KAPISI NÖBETİ', () => {
  describe('YASA-K1 · KANALSIZ İÇERİK YOK', () => {
    it('kapının kanalı KAPALI sözlükten gelir', () => {
      expect(KANALLAR).toContain(KANAL);
      expect(KANAL).toBe('LFA_COMBO');
    });

    it('her metin parçası kapalı sözlükten bir kanal taşır', () => {
      expect(METINLER.length).toBeGreaterThan(0);
      for (const m of METINLER) {
        expect(KANALLAR).toContain(m.kanal);
        expect(m.enMetin.trim().length).toBeGreaterThan(0);
      }
    });

    it('her yasanın EN AZ BİR çapası vardır ve çapalar CANLI kodda TUTAR', () => {
      for (const yasa of KAPI_YASALARI) {
        expect(yasa.capalar.length).toBeGreaterThanOrEqual(1);
        for (const capa of yasa.capalar) {
          if (capa.depo === 'ios' && IOS_ATLA) continue;
          expect({ sembol: capa.sembol, tutuyor: capaTutarMi(capa) }).toEqual({
            sembol: capa.sembol,
            tutuyor: true,
          });
        }
      }
    });

    it('her çapa NEYİ kanıtladığını yazar — gerekçesiz çapa yok', () => {
      for (const yasa of KAPI_YASALARI) {
        for (const capa of yasa.capalar) {
          expect(capa.kanit.trim().length).toBeGreaterThan(10);
        }
      }
    });

    it('kardeş bildirim DİSKTE durur — anılan kaynak var olmalı', () => {
      expect(fs.existsSync(path.join(KOK, KARDES_BILDIRIM))).toBe(true);
    });
  });

  describe('YASA-K2 · KAZANILAN ≠ SATIN ALINAN', () => {
    it('token kümeleri KESİŞMEZ', () => {
      const kesisim = KAZANIM_TOKENLARI.filter(t => SATIN_ALIM_TOKENLARI.includes(t));
      expect(kesisim).toEqual([]);
    });

    it('KAPI bir kazanım değildir — hiçbir metni brandGold giymez', () => {
      for (const m of METINLER) {
        expect(KAZANIM_TOKENLARI).not.toContain(m.token);
      }
      expect(KAZANIM_TOKENLARI).not.toContain(KAPI_UX.kapiTokeni);
      expect(KAPI_UX.kapiTokeniGerekce.trim().length).toBeGreaterThan(20);
    });

    it('kazanım tokeni UX sözleşmesinde AYRI durur ve satın alımla karışmaz', () => {
      expect(KAZANIM_TOKENLARI).toContain(KAPI_UX.kazanimTokeni);
      expect(SATIN_ALIM_TOKENLARI).toContain(KAPI_UX.satinAlimTokeni);
      expect(KAPI_UX.kazanimTokeni).not.toBe(KAPI_UX.satinAlimTokeni);
    });

    it('hiçbir parça SATILMAZ ve kapı satış yüzeyi EKLEMEZ', () => {
      for (const m of METINLER) expect(m.satilir).toBe(false);
      expect(KAPI_UX.eklenenSatisYuzeyi).toBe(0);
    });

    it('ekonomiye dokunan dört alan SIFIR · ceza SIFIR', () => {
      for (const alan of ETKI_ALANLARI) {
        expect(EKONOMIK_ETKI[alan]).toBe(0);
      }
      expect(CEZA).toBe(0);
    });
  });

  describe('YASA-K3 · RED BİR MEKANİZMA TAŞIR', () => {
    it('bu turda tartılan HER aday kapıda DÜŞER ve sayı beyanla uyuşur', () => {
      const gecen = TARTILANLAR.filter(a => agirligiTart(a).gecti);
      expect(gecen).toEqual([]);
      expect(GECEN_ADAY_SAYISI).toBe(gecen.length);
    });

    it('düşen her aday ADLI bir yasada düşer ve o yasa TANIMLIDIR', () => {
      const kodlar = new Set(KAPI_YASALARI.map(y => y.kod));
      for (const aday of TARTILANLAR) {
        const sonuc = agirligiTart(aday);
        expect(sonuc.gecti).toBe(false);
        if (sonuc.gecti) continue;
        expect(kodlar.has(sonuc.yasa)).toBe(true);
        expect(() => yasayiBul(sonuc.yasa)).not.toThrow();
      }
    });

    it('her yasanın MEKANİZMASI yazılıdır — "böyle olsun" değil "böyle ölçüldü"', () => {
      for (const yasa of KAPI_YASALARI) {
        expect(yasa.mekanizma.trim().length).toBeGreaterThan(80);
      }
    });

    it('İNCE ZİNCİR combo ÇÜRÜMEDİĞİ için düşer — kanıtını yiyen yasada', () => {
      const aday = TARTILANLAR.find(a => a.kimlik === 'thinChain');
      expect(aday).toBeDefined();
      const sonuc = agirligiTart(aday as AgirlikAdayi);
      expect(sonuc).toEqual({ gecti: false, yasa: 'KANITINI_YOK_ETMEZ' });
    });

    it('TUTULAN TEMPO TABANI olmadığı için düşer — tavan yasasında', () => {
      const aday = TARTILANLAR.find(a => a.kimlik === 'heldRate');
      expect(aday).toBeDefined();
      const sonuc = agirligiTart(aday as AgirlikAdayi);
      expect(sonuc).toEqual({ gecti: false, yasa: 'TAVANIN_TABANI' });
    });

    it('her PARK kalemi hem SEBEP hem ÇÖZÜM taşır — sebepsiz park yok', () => {
      expect(PARK.length).toBeGreaterThanOrEqual(3);
      for (const p of PARK) {
        expect(p.sebep.trim().length).toBeGreaterThan(40);
        expect(p.cozum.trim().length).toBeGreaterThan(40);
      }
    });
  });

  describe('YASA-K4 · ÖLÜ SABİTE YASLANILMAZ', () => {
    /**
     * Kapının 2. yasası "combo çürümez" diyor ve dayanağı `DECAY_WINDOW_MS`in
     * HİÇBİR YERDE ÇAĞRILMAMASI. Bu bir YOKLUK İDDİASIDIR: kapsam + yöntem
     * kanıtı ister. Aşağıdaki üç test o kanıttır.
     */
    it('tarayıcı GERÇEKTEN tarıyor — kapsam ölçülür (vakum-başarı kapısı)', () => {
      expect(srcDosyalari().length).toBeGreaterThan(100);
    });

    it('POZİTİF KONTROL — canlı bir sabit BİRDEN FAZLA dosyada bulunur', () => {
      const canli = srcGecenDosyalar('OMEGATSU_PHASE_MS');
      expect(canli.length).toBeGreaterThan(1);
    });

    it('KALİBRASYON — tırnak içindeki anma ÇAĞRI sayılmaz, koddaki geçiş sayılır', () => {
      expect(/\bDECAY_WINDOW_MS\b/.test(dizesiz("const capa = 'DECAY_WINDOW_MS';"))).toBe(false);
      expect(/\bDECAY_WINDOW_MS\b/.test(dizesiz('const x = LFA_CONFIG.DECAY_WINDOW_MS;'))).toBe(true);
      // bildirim dosyası sembolü gerçekten (yalnız dizede) anıyor — dışlama vakum değil
      const bildirim = fs.readFileSync(path.join(KOK, 'src/content/agirlik-kapisi/agirlik-kapisi.icerik.ts'), 'utf8');
      expect(bildirim).toMatch(/'DECAY_WINDOW_MS'/);
    });

    it('DECAY_WINDOW_MS src/ içinde YALNIZ kendi tanımında geçer — çağrısı YOK', () => {
      const gecen = srcGecenDosyalar('DECAY_WINDOW_MS');
      expect(gecen).toEqual(['src/features/lfa/lfa.config.ts']);
    });

    it('yasa metni bu ölü sabite ADIYLA yaslanır — iddia gizli kalmaz', () => {
      const yasa = yasayiBul('KANITINI_YOK_ETMEZ');
      expect(yasa.mekanizma).toMatch(/DECAY_WINDOW_MS/);
      const capaSembolleri = yasa.capalar.map(c => c.sembol);
      expect(capaSembolleri).toContain('DECAY_WINDOW_MS');
    });
  });

  describe('YASA-K5 · KAPI SIRALI VE SAF', () => {
    it('yasalar SIRALIDIR — sıra numaraları 1..N, boşluksuz ve tekil', () => {
      const siralar = KAPI_YASALARI.map(y => y.sira).sort((a, b) => a - b);
      expect(siralar).toEqual(KAPI_YASALARI.map((_, i) => i + 1));
      expect(new Set(KAPI_YASALARI.map(y => y.kod)).size).toBe(KAPI_YASALARI.length);
    });

    it('kapı İLK takıldığı yasada durur — iki kusurlu aday BİRİNCİSİNDE düşer', () => {
      const ikiKusurlu: AgirlikAdayi = {
        kimlik: 'testIkiKusur',
        adEN: 'TWO FAULTS',
        adTR: 'İKİ KUSUR',
        olcuKaynagi: null, // yasa 1
        kanitiniYokEder: true, // yasa 2
        tavanYemini: true,
        tabanVar: false, // yasa 3
        kayitKapisiVar: false, // yasa 4
        yoklukIddiasi: true,
        acilisUcuOkunur: false, // yasa 5
      };
      expect(agirligiTart(ikiKusurlu)).toEqual({
        gecti: false,
        yasa: 'OLCU_SUNUCUNUN',
      });
    });

    it('kapı DETERMİNİSTTİR — aynı aday üç kez aynı hükmü alır', () => {
      for (const aday of TARTILANLAR) {
        const a = agirligiTart(aday);
        const b = agirligiTart(aday);
        const c = agirligiTart(aday);
        expect(a).toEqual(b);
        expect(b).toEqual(c);
      }
    });

    it('KARDEŞ YEMİNİN ŞEKLİ kapıdan GEÇER — kapı her şeyi reddeden bir duvar değildir', () => {
      expect(agirligiTart(KARDES_SEKLI)).toEqual({ gecti: true });
    });

    it('kardeş şekli AÇILIŞ ucu okunmazsa 5. yasada düşer (park gerçeği)', () => {
      const parkliHal: AgirlikAdayi = { ...KARDES_SEKLI, acilisUcuOkunur: false };
      expect(agirligiTart(parkliHal)).toEqual({
        gecti: false,
        yasa: 'TEK_OKUMA_KOR',
      });
    });

    it('kapı SAFTIR — aday nesnesini DEĞİŞTİRMEZ', () => {
      const kopya: AgirlikAdayi = { ...KARDES_SEKLI };
      agirligiTart(kopya);
      expect(kopya).toEqual(KARDES_SEKLI);
    });
  });

  describe('YASA-K6 · İKİNCİ KOPYA YOK', () => {
    it('kardeşin yeminleri BURADA yeniden tanımlanmaz — kimlikler kesişmez', () => {
      const kardesKimlikleri = new Set(YEMINLER.map(y => y.kimlik));
      for (const aday of TARTILANLAR) {
        expect(kardesKimlikleri.has(aday.kimlik)).toBe(false);
      }
    });

    it('kardeşin GEÇEN yemini hâlâ ORADA yaşıyor — anılan gerçek duruyor', () => {
      const gecen = YEMINLER.filter(y => y.durum === 'GECTI');
      expect(gecen.length).toBeGreaterThanOrEqual(1);
      expect(gecen.map(y => y.kimlik)).toContain('bareChain');
    });

    it('kardeşin REDDETTİĞİ her yemin GEREKÇE taşır — kapı onları tekrarlamaz', () => {
      for (const y of YEMINLER) {
        if (y.durum !== 'REDDEDILDI') continue;
        expect(y.redSebebi).not.toBeNull();
        expect((y.redSebebi ?? '').trim().length).toBeGreaterThan(40);
      }
    });
  });

  describe('YASA-K7 · SESSİZ KAPANMA YOK', () => {
    it('her yasanın oyuncuya giden KAPANMA cümlesi vardır (EN + TR)', () => {
      for (const yasa of KAPI_YASALARI) {
        const metin = KAPANMA_METNI[yasa.kod as YasaKodu];
        expect(metin).toBeDefined();
        expect(metin.en.trim().length).toBeGreaterThan(10);
        expect(metin.tr.trim().length).toBeGreaterThan(10);
        expect(metin.tr).not.toBe(metin.en);
      }
    });

    it('KAPANMA_METNI fazladan anahtar taşımaz — ölü metin yok', () => {
      expect(Object.keys(KAPANMA_METNI).sort()).toEqual(
        KAPI_YASALARI.map(y => y.kod).sort(),
      );
    });

    it('boş durum TESELLİ değil DÜRÜST hâldir ve ZeroLaw dilinden gelir', () => {
      const bos = METINLER.find(m => m.rol === 'BOS_DURUM');
      expect(bos).toBeDefined();
      expect(bos?.enMetin).toMatch(/NOT YET/);
      expect(KAPI_UX.bosDurumKaynagi).toBe('ZeroLaw.notYet');
    });
  });

  describe('YASA-K8 · YASAK SÖZLÜK', () => {
    const metinler = () => tumOyuncuMetinleri().map(m => m.toLowerCase());

    it('sahte aciliyet YOK — geri sayım / son şans dili giremez', () => {
      for (const m of metinler()) {
        for (const yasak of YASAK_ACILIYET) expect(m).not.toContain(yasak);
      }
      expect(KAPI_UX.geriSayim).toBe(false);
      expect(KAPI_UX.sonSansDili).toBe(false);
    });

    it('sakinleştirme dili YOK — zorluk bir bedel değil MÜLKİYET KANITIDIR', () => {
      for (const m of metinler()) {
        for (const yasak of YASAK_SAKINLESTIRME) expect(m).not.toContain(yasak);
      }
    });

    it('çarpan/ödül dili YOK — kapının karşılığı bir KARARDIR', () => {
      for (const m of metinler()) {
        for (const yasak of YASAK_CARPAN) expect(m).not.toContain(yasak);
      }
    });

    it('referans IP\'si ve TUTULMUŞ adlar YOK', () => {
      for (const m of metinler()) {
        for (const yasak of YASAK_REFERANS_IP) expect(m).not.toContain(yasak);
        for (const yasak of YASAK_TUTULMUS_AD) expect(m).not.toContain(yasak);
      }
    });

    it('hiçbir metinde para birimi glifi yoktur', () => {
      for (const m of tumOyuncuMetinleri()) {
        expect(m).not.toMatch(/[$₺€£]/);
      }
    });

    it('KOPYALANMAYACAKLAR listesi kadranı ve zorluk satışını AÇIKÇA reddeder', () => {
      expect(KOPYALANMAYACAKLAR.length).toBeGreaterThanOrEqual(4);
      const hepsi = KOPYALANMAYACAKLAR.map(k => `${k.ne} ${k.niye}`).join(' ').toLowerCase();
      expect(hepsi).toMatch(/kadran/);
      expect(hepsi).toMatch(/zorluk satılamaz|zorluk gizlenemez/);
      for (const k of KOPYALANMAYACAKLAR) {
        expect(k.niye.trim().length).toBeGreaterThan(40);
      }
    });
  });

  describe('YASA-K9 · HAREKET RDL\'DEN · ÖLÇÜLMEMİŞ MALİYET YOK', () => {
    it('hareket RDL kapısından geçer — doğrudan withAnimation YASAK', () => {
      expect(KAPI_HAREKETI.kapi).toBe('RDLMotion.honest');
      expect(KAPI_HAREKETI.token).toMatch(/^RDLMotion\./);
      const kaynak = fs.readFileSync(
        path.join(KOK, 'src/content/agirlik-kapisi/agirlik-kapisi.icerik.ts'),
        'utf8',
      );
      expect(yorumsuz(kaynak)).not.toMatch(/withAnimation\s*\(\s*\.(easeInOut|easeOut|spring)/);
    });

    it('RDL çapaları iOS deposunda TUTAR (atlanırsa sebebi basılır)', () => {
      if (IOS_ATLA) {
        // eslint-disable-next-line no-console
        console.warn('CHW_IOS_ATLA=1 — RDLMotion çapaları DOĞRULANMADI.');
        return;
      }
      for (const capa of KAPI_HAREKETI.capalar) {
        expect({ sembol: capa.sembol, tutuyor: capaTutarMi(capa) }).toEqual({
          sembol: capa.sembol,
          tutuyor: true,
        });
      }
    });

    it('ÖLÇÜLMEMİŞ MALİYET EKLENMEZ: ms YOK ⇒ sınıf PROPERTY_ONLY, katman 0', () => {
      expect(KAPI_HAREKETI.kareButcesiMs).toBeNull();
      expect(KAPI_HAREKETI.sinif).toBe('PROPERTY_ONLY');
      expect(KAPI_HAREKETI.yeniCizimKatmani).toBe(0);
      expect(KAPI_HAREKETI.kareButcesiGerekce).toMatch(/8\.33|ölçülmedi|ÖLÇÜLMEDİ/);
    });

    it('animasyonlu özellik sınıfı DAR — yalnız opacity + foregroundColor', () => {
      expect([...KAPI_HAREKETI.animeEdilenOzellikler].sort()).toEqual([
        'foregroundColor',
        'opacity',
      ]);
    });

    it('repeatForever YOK ⇒ durdurulacak döngü de yok', () => {
      expect(KAPI_HAREKETI.repeatForever).toBe(false);
      expect(KAPI_HAREKETI.onDisappearGerekli).toBe(false);
    });

    it('REDUCE MOTION hâli BOŞLUK değil DÜRÜST hâldir; travel kapalı', () => {
      expect(KAPI_HAREKETI.travel).toBe(false);
      expect(KAPI_HAREKETI.reduceMotionHali).toMatch(/YERİNDE KALIR/);
    });

    it('izole kutlama AÇILMAZ — kutlama yönlendirmesi kırılmaz', () => {
      expect(KAPI_HAREKETI.kutlama).toBe('YOK');
    });

    it('UX: hedef alanı ≥44pt, tap jesti VoiceOver\'a DÜĞME der', () => {
      expect(KAPI_UX.hedefAlaniPt).toBeGreaterThanOrEqual(44);
      expect(KAPI_UX.voiceOverTrait).toBe('.isButton');
      expect(KAPI_UX.hedefAlaniYontemi).toMatch(/contentShape/);
    });

    it('DOKUNULAMAYAN satır DÜĞME diye duyurulmaz — kapalı yemin 0 dokunuş', () => {
      expect(KAPI_UX.kapaliYeminDokunusu).toBe(0);
      expect(KAPI_UX.voiceOverKapaliHal).toMatch(/trait verilmez/);
    });

    it('yüzey CANLI bir şerittir — yeni ekran açılmaz', () => {
      if (IOS_ATLA) return;
      expect(capaTutarMi(KAPI_UX.yuzeyCapasi)).toBe(true);
      expect(KAPI_UX.dokunusSayisi).toBeLessThanOrEqual(2);
    });
  });

  describe('DİL PARİTESİ', () => {
    it('mantra EN kanoniktir — büyük harf damga, ÇEVRİLMEZ', () => {
      const mantra = METINLER.find(m => m.rol === 'MANTRA');
      expect(mantra).toBeDefined();
      expect(mantra?.enMetin).toBe(mantra?.enMetin.toUpperCase());
      expect(mantra?.trMetin).toBeNull();
    });

    it('mantra DIŞINDAKİ her metnin TR paritesi var ve EN ile AYNI DEĞİL', () => {
      for (const m of METINLER) {
        if (m.rol === 'MANTRA') continue;
        expect(m.trMetin).not.toBeNull();
        expect((m.trMetin ?? '').trim().length).toBeGreaterThan(0);
        expect(m.trMetin).not.toBe(m.enMetin);
      }
      for (const yasa of KAPI_YASALARI) {
        expect(yasa.adTR).not.toBe(yasa.adEN);
        expect(yasa.cumleTR).not.toBe(yasa.cumleEN);
      }
    });

    it('kimlikler TEKİLDİR — i18n anahtarı çakışamaz', () => {
      const kodlar = [...METINLER.map(m => m.kimlik), ...TARTILANLAR.map(a => a.kimlik)];
      expect(new Set(kodlar).size).toBe(kodlar.length);
    });
  });
});
