/**
 * ═══════════════════════════════════════════════════════════════════════════
 * ÇIPLAK ZİNCİR NÖBETİ — sekiz yasa (2026-09-10)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Bu nöbet `src/content/ciplak-zincir/ciplak-zincir.icerik.ts` bildirimini
 * çivileler. Yasalar ADLIDIR; her biri kendi mutasyonuyla kırılır.
 *
 *  YASA-1  KANALSIZ İÇERİK YOK      her parça kapalı sözlükten bir kanal taşır
 *                                   VE o kanalın beş halkası repoda CANLI +
 *                                   BAYRAKSIZ (yorumlar ayıklanarak ölçülür)
 *  YASA-2  KAZANILAN ≠ SATIN ALINAN brandGold YALNIZ kazanılana; token
 *                                   kümeleri KESİŞMEZ; hiçbir parça satılmaz
 *  YASA-3  ÇARPAN YOK               dört etki alanı SIFIR · çentik 0→1 ·
 *                                   çarpan/ödül sözlüğü metinlere giremez
 *  YASA-4  İKİ UÇ OKUNUR            açılışta kuşanılı koşu ÇIPLAK SAYILMAZ
 *                                   (şema `updatedAt` taşımıyor ⇒ tek uç kör)
 *  YASA-5  SESSİZ KAYIP YOK         her bozulma dalı ADLI metin taşır
 *  YASA-6  BEDAVA ZORLUK YOK        verecek şeyi olmayana yemin gösterilmez
 *  YASA-7  TUTULMUŞ AD ALINMAZ      STANDING/OATH + referans IP yasak
 *  YASA-8  RED/PARK SEBEPSİZ OLMAZ  reddedilen yemin ve kapalı kapı gerekçeli
 *
 * ⚠ VARLIK SORGUSU KÖRDÜR: YASA-1 "sembol dosyada geçiyor mu" DEMEZ —
 *   yorumları AYIKLAR (yorum kodu taklit eder) ve bayrak kapısını AYRI sorar.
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
  KANAL_KANITI,
  DOGRULAMA_KAYNAGI,
  YEMINLER,
  EKONOMIK_ETKI,
  ETKI_ALANLARI,
  CENTIK_DEGERI,
  CENTIK_ANAHTARI,
  CEZA,
  METINLER,
  BOZULMA_METNI,
  YASAK_ACILIYET,
  YASAK_SAKINLESTIRME,
  YASAK_CARPAN,
  YASAK_REFERANS_IP,
  YASAK_TUTULMUS_AD,
  PARK,
  KOPYALANMAYACAKLAR,
  yeminTutulduMu,
  yeminGosterilirMi,
  type KusanimGoruntusu,
  type BozulmaSebebi,
} from '../../src/content/ciplak-zincir/ciplak-zincir.icerik';

const KOK = path.resolve(__dirname, '../..');

const oku = (goreli: string): string =>
  fs.readFileSync(path.join(KOK, goreli), 'utf8');

/**
 * Yorumları söker. Kusuru ANLATAN yorum kusurun metnini ALINTILAR; metin
 * nöbetleri önce yorumu ayıklamazsa kendi belgelerini kanıt sanar.
 */
function yorumsuz(kaynak: string): string {
  return kaynak
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .split('\n')
    .map((s) => s.replace(/(^|[^:])\/\/.*$/, '$1'))
    .join('\n');
}

/** Oyuncunun GÖRDÜĞÜ tüm metinler — yasak sözlük taraması bunları görür. */
function oyuncuMetinleri(): string[] {
  const cikti: string[] = [];
  for (const m of METINLER) {
    cikti.push(m.enMetin);
    if (m.trMetin) cikti.push(m.trMetin);
  }
  for (const b of Object.values(BOZULMA_METNI)) {
    cikti.push(b.en, b.tr);
  }
  return cikti;
}

const BOS: KusanimGoruntusu = { kusanilanSayisi: 0, rozetPasifi: null };
const KUSANILI: KusanimGoruntusu = { kusanilanSayisi: 1, rozetPasifi: null };
const ROZETLI: KusanimGoruntusu = { kusanilanSayisi: 0, rozetPasifi: 'FIRE_MASTER' };

// ═══════════════════════════════════════════════════════════════════════════
describe('YASA-1 · KANALSIZ İÇERİK YOK', () => {
  it('her içerik parçası KAPALI sözlükten bir kanal taşır', () => {
    expect(METINLER.length).toBeGreaterThan(0);
    for (const m of METINLER) {
      expect(KANALLAR).toContain(m.kanal);
    }
    expect(KANALLAR).toContain(KANAL);
  });

  it('kanalın BEŞ HALKASI da repoda yaşıyor (yorumlar ayıklanmış)', () => {
    expect(KANAL_KANITI.length).toBe(5);
    for (const halka of KANAL_KANITI) {
      const govde = yorumsuz(oku(halka.dosya));
      expect(
        govde.includes(halka.sembol),
      ).toBe(true);
    }
  });

  it('hiçbir halka BAYRAK arkasında değil', () => {
    for (const halka of KANAL_KANITI) {
      expect(halka.bayrak).toBeNull();
    }
    // Girişin kendisi koşulsuz: LFA soket yolunda bir açma/kapama kapısı YOK.
    const giris = yorumsuz(oku('src/sockets/wssOnline.ts'));
    expect(giris).toContain("'lfa:action'");
    expect(giris).not.toMatch(/LFA_ENABLED|flags\.LFA/);
  });

  it('doğrulama kaynağı GERÇEK ve yeni veri istemiyor', () => {
    const govde = yorumsuz(oku(DOGRULAMA_KAYNAGI.dosya));
    expect(govde).toContain(DOGRULAMA_KAYNAGI.sembol);
    // Yeminin okuduğu İKİ sorgu — motor bunları zaten koşuyor.
    expect(govde).toContain('userItemEquipment');
    expect(govde).toContain('userBadge');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('YASA-2 · KAZANILAN ≠ SATIN ALINAN', () => {
  it('token kümeleri KESİŞMEZ', () => {
    for (const t of KAZANIM_TOKENLARI) {
      expect(SATIN_ALIM_TOKENLARI).not.toContain(t);
    }
  });

  it('brandGold YALNIZ kanıt/tanıma rollerinde kullanılır', () => {
    const kanitRolleri = ['MANTRA', 'TUTULDU'];
    for (const m of METINLER) {
      if (KAZANIM_TOKENLARI.includes(m.token)) {
        expect(kanitRolleri).toContain(m.rol);
      }
    }
    // Ve kanıt rollerinin HEPSİ altın taşır (ayrım tek yönlü olamaz).
    for (const m of METINLER) {
      if (kanitRolleri.includes(m.rol)) {
        expect(KAZANIM_TOKENLARI).toContain(m.token);
      }
    }
  });

  it('bu hattın hiçbir parçası SATILMAZ', () => {
    for (const m of METINLER) {
      expect(m.satilir).toBe(false);
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('YASA-3 · ÇARPAN YOK', () => {
  it('dört etki alanı da SIFIR', () => {
    for (const alan of ETKI_ALANLARI) {
      expect(EKONOMIK_ETKI[alan]).toBe(0);
    }
  });

  it('çentik 0→1 bir ÇAPADIR, sayaç DEĞİL', () => {
    expect(CENTIK_DEGERI).toBe('1');
    expect(CENTIK_ANAHTARI).toBe('vow.bareChain');
    expect(CEZA).toBe(0);
  });

  it('çarpan/ödül sözlüğü hiçbir oyuncu metnine giremez', () => {
    for (const metin of oyuncuMetinleri()) {
      const kucuk = metin.toLowerCase();
      for (const yasak of YASAK_CARPAN) {
        expect(kucuk).not.toContain(yasak);
      }
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('YASA-4 · İKİ UÇ OKUNUR (anti-tamper)', () => {
  it('iki uç da boşsa ve zincir kapandıysa çentik yazılır', () => {
    const s = yeminTutulduMu({ acilis: BOS, kapanis: BOS, zincirKapandi: true });
    expect(s.tutuldu).toBe(true);
    if (s.tutuldu) expect(s.centik).toBe(CENTIK_DEGERI);
  });

  it('🔴 KUŞAN → SON TAP\'TE SÖK koşusu ÇIPLAK SAYILMAZ', () => {
    // Şema ölçüldü: UserItemEquipment `updatedAt` TAŞIMIYOR ve sökülünce satır
    // SİLİNİYOR ⇒ yalnız kapanışa bakan doğrulayıcı bu koşuyu temizden
    // ayıramaz. Açılış ucu okunmazsa zorluk SAHTE olur.
    const s = yeminTutulduMu({ acilis: KUSANILI, kapanis: BOS, zincirKapandi: true });
    expect(s.tutuldu).toBe(false);
    if (!s.tutuldu) expect(s.sebep).toBe('ACILISTA_KUSANILI');
  });

  it('rozet pasifi de bir kuşanımdır (badge yolu ayrı bir kapı)', () => {
    const s = yeminTutulduMu({ acilis: ROZETLI, kapanis: ROZETLI, zincirKapandi: true });
    expect(s.tutuldu).toBe(false);
  });

  it('kapanışta kuşanılı koşu sayılmaz', () => {
    const s = yeminTutulduMu({ acilis: BOS, kapanis: KUSANILI, zincirKapandi: true });
    expect(s.tutuldu).toBe(false);
    if (!s.tutuldu) expect(s.sebep).toBe('KAPANISTA_KUSANILI');
  });

  it('zincir kapanmadıysa yemin hiç OKUNMAZ', () => {
    const s = yeminTutulduMu({ acilis: BOS, kapanis: BOS, zincirKapandi: false });
    expect(s.tutuldu).toBe(false);
    if (!s.tutuldu) expect(s.sebep).toBe('ZINCIR_KAPANMADI');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('YASA-5 · SESSİZ KAYIP YOK', () => {
  it('her bozulma dalı ADLI ve BOŞ OLMAYAN metin taşır', () => {
    const dallar: BozulmaSebebi[] = [
      'ZINCIR_KAPANMADI',
      'ACILISTA_KUSANILI',
      'KAPANISTA_KUSANILI',
    ];
    for (const dal of dallar) {
      const metin = BOZULMA_METNI[dal];
      expect(metin).toBeDefined();
      expect(metin.en.trim().length).toBeGreaterThan(0);
      expect(metin.tr.trim().length).toBeGreaterThan(0);
    }
  });

  it('doğrulayıcının ürettiği HER sebep bir metne bağlanır', () => {
    const uretilen = new Set<string>();
    for (const acilis of [BOS, KUSANILI]) {
      for (const kapanis of [BOS, KUSANILI]) {
        for (const zincirKapandi of [true, false]) {
          const s = yeminTutulduMu({ acilis, kapanis, zincirKapandi });
          if (!s.tutuldu) uretilen.add(s.sebep);
        }
      }
    }
    expect(uretilen.size).toBeGreaterThan(0);
    for (const sebep of uretilen) {
      expect(Object.keys(BOZULMA_METNI)).toContain(sebep);
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('YASA-6 · BEDAVA ZORLUK YOK', () => {
  it('verecek şeyi OLMAYANA yemin gösterilmez', () => {
    // Boş slotla DOĞAN oyuncuda "boş slot" yemini BEDAVA bir rozettir;
    // bedava zorluk kanıtı = sahte zorluk.
    expect(yeminGosterilirMi(BOS)).toBe(false);
  });

  it('kuşanımı ya da rozet pasifi olana gösterilir', () => {
    expect(yeminGosterilirMi(KUSANILI)).toBe(true);
    expect(yeminGosterilirMi(ROZETLI)).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('YASA-7 · TUTULMUŞ AD ALINMAZ', () => {
  it('oyuncu metinleri tutulmuş adları ve referans IP\'sini taşımaz', () => {
    for (const metin of oyuncuMetinleri()) {
      const kucuk = metin.toLowerCase();
      for (const yasak of [...YASAK_TUTULMUS_AD, ...YASAK_REFERANS_IP]) {
        expect(kucuk).not.toContain(yasak);
      }
    }
  });

  it('"THE STANDING" adı BAŞKA bir alanda GERÇEKTEN tutulu', () => {
    // Ad çakışması bir tahmin değil: model canlı ve BAŞKA bir alanda
    // (Terminal emirleri).
    const sema = oku('prisma/schema.prisma');
    expect(sema).toContain('model TmeStandAttempt');
    expect(sema).toContain('techNetworkId');
  });

  it('sahte aciliyet ve sakinleştirme dili YOK', () => {
    for (const metin of oyuncuMetinleri()) {
      const kucuk = metin.toLowerCase();
      for (const yasak of [...YASAK_ACILIYET, ...YASAK_SAKINLESTIRME]) {
        expect(kucuk).not.toContain(yasak);
      }
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('YASA-8 · RED/PARK SEBEPSİZ OLMAZ', () => {
  it('reddedilen her yemin ÖLÇÜLMÜŞ gerekçe taşır', () => {
    const reddedilen = YEMINLER.filter((y) => y.durum === 'REDDEDILDI');
    expect(reddedilen.length).toBe(2);
    for (const y of reddedilen) {
      expect(y.redSebebi).not.toBeNull();
      expect((y.redSebebi ?? '').length).toBeGreaterThan(40);
    }
  });

  it('geçen yemin TEK ve sebepsiz', () => {
    const gecen = YEMINLER.filter((y) => y.durum === 'GECTI');
    expect(gecen.length).toBe(1);
    expect(gecen[0].kimlik).toBe('bareChain');
    expect(gecen[0].redSebebi).toBeNull();
  });

  it('her park kalemi GEREKÇE taşır', () => {
    expect(PARK.length).toBeGreaterThan(0);
    for (const p of PARK) {
      expect(p.sebep.trim().length).toBeGreaterThan(40);
    }
  });

  it('her kopyalanmayan kalem NİYE taşır', () => {
    expect(KOPYALANMAYACAKLAR.length).toBeGreaterThan(0);
    for (const k of KOPYALANMAYACAKLAR) {
      expect(k.niye.trim().length).toBeGreaterThan(20);
    }
  });
});
