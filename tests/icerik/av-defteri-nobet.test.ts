/**
 * ═══════════════════════════════════════════════════════════════════════════
 * AV DEFTERİ NÖBETİ — dokuz yasa (2026-09-10)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Bu nöbet `src/content/av-defteri/av-defteri.icerik.ts` bildirimini çivileler.
 * Yasalar ADLIDIR; her biri kendi mutasyonuyla kırılır.
 *
 *  YASA-A1  KANALSIZ İÇERİK YOK      her parça kapalı sözlükten bir kanal taşır
 *                                    VE kanal repoda CANLI (tanım rolü ayrı,
 *                                    çağrı rolü ayrı sayılır, bayraksızlık ölçülür)
 *  YASA-A2  KAZANILAN ≠ SATIN ALINAN token kümeleri KESİŞMEZ; bildirimde
 *                                    fiyat/sku alanı BULUNAMAZ
 *  YASA-A3  HAK SATILMAZ             hak `isFirstChainOfDay`tan doğar; kapı
 *                                    `computeLevel` OLAMAZ (ölçülmüş para sızıntısı)
 *  YASA-A4  DARALTMA TEK NOKTADA     havuz sayımı tam; LFA DROP DONUK;
 *           VE HAK YEMEZ             boş havuzda tam havuza düşer
 *  YASA-A5  EŞİK İCAT EDİLMEZ        ilan edilen eşik CANLI sabitle birebir;
 *                                    sayı oyuncu metnine GÖMÜLMEZ
 *  YASA-A6  SAHTE ACİLİYET + SATIŞ   dört yasak sözlük + bildirim PAZARLAMA
 *           CÜMLESİ YOK              konusunda gitmez
 *  YASA-A7  NAKİT HEDEF SAYAÇ ALMAZ  parayla alınan hedef çubuk/hatırlatma almaz
 *  YASA-A8  MERDİVEN TERS DÖNMEZ     slot-3 anahtar kümesi slot-2'yi KAPSAR
 *  YASA-A9  HAREKET RDL'DEN GEÇER ·  çıplak süre YASAK; repeatForever ⇒
 *           PARK SEBEPSİZ OLMAZ      onDisappear + snap; her PARK gerekçelidir
 *
 * ⚠ VARLIK SORGUSU KÖRDÜR ([[feedback_varlik_sorgusu_kordur]]): hiçbir yasa
 *   "sembol dosyada geçiyor mu" DEMEZ. TANIM rolünü ayrı, ÇAĞRI rolünü ayrı
 *   sayar ve yorumları AYIKLAR ([[feedback_yorum_kodu_taklit_eder]]).
 *
 * ⚠ NİYE `KOPYALANMAYANLAR` TARANMIYOR: o kayıt referanstan ALMADIĞIMIZ
 *   cümleleri ALINTILAR ("şimdi Gold al", "2 gün kaldı"). Kusuru ANLATAN metni
 *   kusurun kendisi sanmak bu deponun yazılı hatasıdır. Yasak sözlük taraması
 *   yalnız OYUNCUNUN GÖRDÜĞÜ yüzeyleri okur; gerekçe defteri oyuncuya düşmez.
 */

import * as fs from 'fs';
import * as path from 'path';

import {
  KANALLAR,
  KAZANIM_TOKENLARI,
  SATIN_ALIM_TOKENLARI,
  HAK_KANITI,
  TESLIM_KANITI,
  GUN1_KANITI,
  BILDIRME_HAKKI,
  SLOT_ANAHTARLARI,
  SLOTLAR,
  ESIK_YER_TUTUCU,
  HEDEF_TURLERI,
  MENZIL,
  DARALTMA,
  HAVUZ_SAYIMI,
  TESLIM_NOKTALARI,
  UC_OLAY,
  RDL_TOKENLARI,
  HAREKET,
  YUZEYLER,
  METINLER,
  YASAK_ACILIYET,
  YASAK_ZAR,
  YASAK_SATIS,
  YASAK_SAKINLESTIRME,
  KOPYALANMAYANLAR,
  type KazanimKanali,
  type KodCapasi,
} from '../../src/content/av-defteri/av-defteri.icerik';

const KOK = path.resolve(__dirname, '../..');
const BILDIRIM = 'src/content/av-defteri/av-defteri.icerik.ts';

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

/** `src/` ağacındaki TÜM .ts dosyaları — kapsam kanıtı için tam yürüyüş. */
function tumSrcDosyalari(): string[] {
  const cikti: string[] = [];
  const yuru = (mutlak: string) => {
    for (const giris of fs.readdirSync(mutlak, { withFileTypes: true })) {
      const tam = path.join(mutlak, giris.name);
      if (giris.isDirectory()) yuru(tam);
      else if (giris.name.endsWith('.ts')) cikti.push(path.relative(KOK, tam));
    }
  };
  yuru(path.join(KOK, 'src'));
  return cikti;
}

/** TANIM rolünün kabul edilen biçimleri. Varlık DEĞİL, ROL sınanır. */
function tanimDesenleri(sembol: string): RegExp[] {
  return [
    new RegExp(`(?:async\\s+)?function\\s+${sembol}\\s*\\(`),
    new RegExp(`(?:export\\s+)?(?:const|let|var)\\s+${sembol}\\s*[:=]`),
    new RegExp(`(?:export\\s+)?(?:type|interface|enum|class)\\s+${sembol}\\b`),
    new RegExp(`code:\\s*'${sembol}'`),
  ];
}

function capaTutuyorMu(capa: KodCapasi): boolean {
  const govde = yorumsuz(oku(capa.dosya));
  if (capa.rol === 'tanim') {
    return tanimDesenleri(capa.sembol).some((d) => d.test(govde));
  }
  // ÇAĞRI: sembolün ardından `(` gelir VE bu dosyada TANIMLI DEĞİLDİR
  // (tanımın kendisi bir çağrı değildir).
  const cagriSayisi = (govde.match(new RegExp(`\\b${capa.sembol}\\s*\\(`, 'g')) ?? []).length;
  const tanimliMi = tanimDesenleri(capa.sembol).some((d) => d.test(govde));
  return cagriSayisi >= 1 && !tanimliMi;
}

/**
 * Oyuncunun GÖRDÜĞÜ tüm metinler. Gerekçe defterleri (KOPYALANMAYANLAR,
 * park sebepleri, kare bütçesi notları) BİLEREK dışarıdadır — bkz. başlık.
 */
function oyuncuMetinleri(): string[] {
  const cikti: string[] = [];
  for (const m of METINLER) {
    cikti.push(m.enMetin);
    if (m.trMetin) cikti.push(m.trMetin);
  }
  for (const s of SLOTLAR) cikti.push(s.adEN, s.adTR, s.kilitEN, s.kilitTR);
  for (const t of HEDEF_TURLERI) cikti.push(t.adEN, t.adTR, t.ornekEN, t.ornekTR);
  for (const y of YUZEYLER) cikti.push(y.eylemEN, y.eylemTR);
  return cikti.filter((s) => s.length > 0);
}

// ═══════════════════════════════════════════════════════════════════════════
describe('AV DEFTERİ NÖBETİ', () => {
  // ─────────────────────────────────────────────────────────────────────────
  describe('VAKUM — boş liste bir başarı değil bir körlüktür', () => {
    it('her defter DOLU (all([]) ile yeşil geçilemez)', () => {
      expect(METINLER.length).toBeGreaterThanOrEqual(10);
      expect(SLOTLAR.length).toBe(3);
      expect(SLOT_ANAHTARLARI.length).toBeGreaterThanOrEqual(2);
      expect(HEDEF_TURLERI.length).toBeGreaterThanOrEqual(5);
      expect(HAREKET.length).toBeGreaterThanOrEqual(5);
      expect(YUZEYLER.length).toBeGreaterThanOrEqual(4);
      expect(TESLIM_NOKTALARI.length).toBeGreaterThanOrEqual(4);
      expect(UC_OLAY.length).toBe(3);
      expect(KOPYALANMAYANLAR.length).toBeGreaterThanOrEqual(7);
      expect(oyuncuMetinleri().length).toBeGreaterThanOrEqual(30);
    });

    it('kapsam yürüyüşü gerçekten yürüyor (src ağacı boş değil)', () => {
      const dosyalar = tumSrcDosyalari();
      expect(dosyalar.length).toBeGreaterThan(200);
      expect(dosyalar).toContain('src/features/lfa/lfa.drop.ts');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-A1 — KANALSIZ İÇERİK YOK', () => {
    it('her içerik parçası kapalı sözlükten bir kanal taşır', () => {
      const sozluk = new Set<KazanimKanali>(KANALLAR);
      const kanalsiz = METINLER.filter((m) => !m.kanal || !sozluk.has(m.kanal));
      expect(kanalsiz.map((m) => m.kimlik)).toEqual([]);
    });

    it('HAK tarafının her çapası repoda CANLI (tanım/çağrı rolüyle)', () => {
      expect(HAK_KANITI.capalar.length).toBeGreaterThanOrEqual(2);
      const tutmayan = HAK_KANITI.capalar.filter((c) => !capaTutuyorMu(c));
      expect(tutmayan.map((c) => `${c.dosya}:${c.sembol}:${c.rol}`)).toEqual([]);
    });

    it('TESLİM tarafının her çapası repoda CANLI', () => {
      expect(TESLIM_KANITI.capalar.length).toBeGreaterThanOrEqual(3);
      const tutmayan = TESLIM_KANITI.capalar.filter((c) => !capaTutuyorMu(c));
      expect(tutmayan.map((c) => `${c.dosya}:${c.sembol}:${c.rol}`)).toEqual([]);
    });

    it('GÜN-1 erişilebilirlik çapaları CANLI (hak ilk seansta doğar)', () => {
      const tutmayan = GUN1_KANITI.filter((c) => !capaTutuyorMu(c));
      expect(tutmayan.map((c) => `${c.dosya}:${c.sembol}`)).toEqual([]);
    });

    it('teslim noktası BAYRAKSIZ bildirildiyse dosyada bayrak kapısı YOKTUR', () => {
      expect(TESLIM_KANITI.bayrak).toBeNull();
      const govde = yorumsuz(oku(DARALTMA.nokta));
      expect(govde.length).toBeGreaterThan(1000); // kapsam kanıtı
      expect(govde).not.toMatch(/featureFlag|isFeatureEnabled|isEnabled\s*\(/);
    });

    it('PM2 süreci gerçekten bu worker’ı koşuyor (kod canlıda ≠ canlıda çalıştı)', () => {
      const pm2 = yorumsuz(oku('ecosystem.config.js'));
      expect(pm2).toMatch(/name:\s*'cryptohighway-worker'/);
      expect(pm2).toMatch(/script:\s*'dist\/workers\/run-worker\.js'/);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-A2 — KAZANILAN ≠ SATIN ALINAN GÖRSEL DİLİ', () => {
    it('iki token kümesi KESİŞMEZ', () => {
      expect(KAZANIM_TOKENLARI.length).toBeGreaterThan(0);
      expect(SATIN_ALIM_TOKENLARI.length).toBeGreaterThan(0);
      const kesisim = KAZANIM_TOKENLARI.filter((t) => SATIN_ALIM_TOKENLARI.includes(t));
      expect(kesisim).toEqual([]);
      expect(KAZANIM_TOKENLARI).toContain('brandGold');
      expect(SATIN_ALIM_TOKENLARI).not.toContain('brandGold');
    });

    it('kazanım kanallı her parça KAZANIM token kümesinden boyanır', () => {
      const sapan = METINLER.filter(
        (m) => m.gorselDil !== 'KAZANIM' || !KAZANIM_TOKENLARI.includes(m.token),
      );
      expect(sapan.map((m) => `${m.kimlik}:${m.gorselDil}:${m.token}`)).toEqual([]);
    });

    it('slot ve yüzey rozetleri nötr token kullanamaz', () => {
      const sapanSlot = SLOTLAR.filter((s) => SATIN_ALIM_TOKENLARI.includes(s.token));
      expect(sapanSlot.map((s) => s.kimlik)).toEqual([]);
      const sapanYuzey = YUZEYLER.filter(
        (y) => y.gorselDil !== 'KAZANIM' || !KAZANIM_TOKENLARI.includes(y.token),
      );
      expect(sapanYuzey.map((y) => y.kimlik)).toEqual([]);
    });

    it('bildirimde FİYAT/SKU alanı BULUNAMAZ (defter bir vitrin değildir)', () => {
      const govde = yorumsuz(oku(BILDIRIM));
      const fiyatAlani = govde.match(/^\s*(?:fiyat|price|sku|cost|ucret|bedel)\w*\s*:/gim) ?? [];
      expect(fiyatAlani).toEqual([]);
    });

    it('hedef alanı ≥44pt ve tap jesti VoiceOver’a DÜĞME der', () => {
      const kucuk = YUZEYLER.filter((y) => y.hedefAlaniPt < 44);
      expect(kucuk.map((y) => `${y.kimlik}:${y.hedefAlaniPt}`)).toEqual([]);
      const dokunulanlar = YUZEYLER.filter((y) => y.eylemEN === 'DECLARE' || y.eylemEN === 'OPEN LEDGER');
      expect(dokunulanlar.length).toBeGreaterThanOrEqual(3);
      const rolsuz = dokunulanlar.filter((y) => y.voiceOverRolu !== 'button');
      expect(rolsuz.map((y) => y.kimlik)).toEqual([]);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-A3 — HAK SATILMAZ', () => {
    it('hak günde bir, ilk bildirim bedelsiz, satın alınamaz, ikinci kaynak YOK', () => {
      expect(BILDIRME_HAKKI.gunlukAdet).toBe(1);
      expect(BILDIRME_HAKKI.ilkBildirimBedelsiz).toBe(true);
      expect(BILDIRME_HAKKI.degistirmeHakHarcar).toBe(true);
      expect(BILDIRME_HAKKI.satinAlinabilir).toBe(false);
      expect(BILDIRME_HAKKI.ikinciKaynak).toBeNull();
    });

    it('hakkın kaynağı CANLI bir sinyaldir, uydurulmuş bir eşik değil', () => {
      expect(BILDIRME_HAKKI.kaynakSembolu).toBe('isFirstChainOfDay');
      expect(
        capaTutuyorMu({
          dosya: BILDIRME_HAKKI.kaynakDosyasi,
          sembol: BILDIRME_HAKKI.kaynakSembolu,
          rol: 'tanim',
        }),
      ).toBe(true);
    });

    it('hiçbir slot anahtarı satın alınabilir değildir', () => {
      const satilan = SLOT_ANAHTARLARI.filter((a) => a.satinAlinabilir);
      expect(satilan.map((a) => a.kimlik)).toEqual([]);
    });

    it('🔴 slot kapısı `computeLevel` OLAMAZ — ölçülmüş para sızıntısı', () => {
      // Dayanak CANLI: computeLevel İLK satırında paidTier===4 için 4 döner,
      // yani Ultimate abone SIFIR streak ile "seviye 4"tür. Kapı oraya
      // bağlansaydı ikinci hedef slotu GERÇEK PARAYLA açılırdı.
      const govde = yorumsuz(oku('src/features/mission/mission.progress.service.ts'));
      const govdeBasi = govde.indexOf('export const computeLevel');
      expect(govdeBasi).toBeGreaterThan(-1);
      const paidIndex = govde.indexOf('paidTier === 4', govdeBasi);
      const streakIndex = govde.indexOf('STREAK_LEVEL_3', govdeBasi);
      expect(paidIndex).toBeGreaterThan(-1);
      expect(streakIndex).toBeGreaterThan(-1);
      expect(paidIndex).toBeLessThan(streakIndex);

      const tumCapalar: KodCapasi[] = [
        ...HAK_KANITI.capalar,
        ...SLOT_ANAHTARLARI.flatMap((a) => [...a.capalar]),
      ];
      expect(tumCapalar.filter((c) => c.sembol === 'computeLevel')).toEqual([]);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-A4 — DARALTMA TEK NOKTADA VE HAK YEMEZ', () => {
    /** Ölçüm: `[Math.floor(Math.random() * <ad>.length)]` — tüm src, yorumsuz. */
    function secimSayimi(): Map<string, number> {
      const desen = /\[Math\.floor\(Math\.random\(\)\s*\*\s*[A-Za-z_$][\w$]*\.length\)\]/g;
      const sayim = new Map<string, number>();
      for (const dosya of tumSrcDosyalari()) {
        const adet = (yorumsuz(oku(dosya)).match(desen) ?? []).length;
        if (adet > 0) sayim.set(dosya, adet);
      }
      return sayim;
    }

    it('havuz sayımı TAM — beyan edilen liste ölçülenle birebir', () => {
      const olculen = secimSayimi();
      const beyan = new Map(HAVUZ_SAYIMI.secimNoktalari.map((s) => [s.dosya, s.adet]));
      expect([...olculen.entries()].sort()).toEqual([...beyan.entries()].sort());
      const toplam = [...olculen.values()].reduce((a, b) => a + b, 0);
      expect(toplam).toBe(HAVUZ_SAYIMI.toplamSecim);
    });

    it('EŞYA HAVUZU rolüyle izinli olan TEK nokta vardır ve daraltma oradadır', () => {
      const izinliler = HAVUZ_SAYIMI.secimNoktalari.filter((s) => s.rol === 'ESYA_HAVUZU');
      expect(izinliler.map((s) => s.dosya)).toEqual([HAVUZ_SAYIMI.izinliNokta]);
      expect(DARALTMA.nokta).toBe(HAVUZ_SAYIMI.izinliNokta);
      expect(
        capaTutuyorMu({ dosya: DARALTMA.nokta, sembol: DARALTMA.noktaSembolu, rol: 'tanim' }),
      ).toBe(true);
    });

    it('LFA DROP DONUK — drop dosyası daraltma noktası OLAMAZ', () => {
      const donuk = HAVUZ_SAYIMI.secimNoktalari.filter((s) => s.rol === 'ESYA_HAVUZU_DONUK');
      expect(donuk.map((s) => s.dosya)).toContain('src/features/lfa/lfa.drop.ts');
      expect(donuk.map((s) => s.dosya)).not.toContain(DARALTMA.nokta);
      const yasak = TESLIM_NOKTALARI.find((t) => t.kimlik === 'zincir-kesesi');
      expect(yasak?.durum).toBe('YASAK');
      expect(DARALTMA.dususOraniDegistirir).toBe(false);
    });

    it('🔴 daraltma HAK YEMEZ — boş havuz kazanılmış ödülün KAYBIDIR', () => {
      // Dayanak CANLI: worker boş havuzda `null` döner, yani ödül düşmez.
      const govde = yorumsuz(oku(DARALTMA.nokta));
      expect(govde).toMatch(/items\.length === 0/);
      expect(govde).toMatch(/return null;/);
      expect(DARALTMA.bosHavuzdaTamHavuzaDus).toBe(true);
      expect(DARALTMA.altKume).toBe(true);
    });

    it('daraltma kademeyi/seviyeyi/sırayı DEĞİŞTİRMEZ', () => {
      expect(DARALTMA.kademeDegistirir).toBe(false);
      expect(DARALTMA.seviyeDegistirir).toBe(false);
      expect(DARALTMA.siraDegistirir).toBe(false);
    });

    it('daraltma ekseni TİPTİR — elle yazılmış kod listesi YASAK', () => {
      expect(DARALTMA.yontem).toBe('TIP');
      expect(DARALTMA.kodListesi).toBeNull();
      expect(DARALTMA.eksenAlani).toMatch(/^Item\./);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-A5 — EŞİK İCAT EDİLMEZ', () => {
    it('ilan edilen eşik CANLI sabitle BİREBİR aynıdır', () => {
      const esikli = SLOT_ANAHTARLARI.filter((a) => a.esikSembolu !== null);
      expect(esikli.length).toBeGreaterThanOrEqual(1);
      for (const a of esikli) {
        const govde = yorumsuz(oku(a.esikDosyasi as string));
        const m = govde.match(new RegExp(`const\\s+${a.esikSembolu}\\s*=\\s*(\\d+)\\s*;`));
        expect(m).not.toBeNull();
        expect(Number((m as RegExpMatchArray)[1])).toBe(a.esikDegeri);
      }
    });

    it('eşik SAYISI oyuncu metnine GÖMÜLMEZ — yer tutucu taşır', () => {
      const kilitli = SLOTLAR.filter((s) => s.kip !== 'ACIK');
      expect(kilitli.length).toBe(2);
      const sayilar = SLOT_ANAHTARLARI.map((a) => a.esikDegeri).filter(
        (n): n is number => n !== null,
      );
      for (const s of kilitli) {
        expect(s.kilitEN).toContain(ESIK_YER_TUTUCU);
        expect(s.kilitTR).toContain(ESIK_YER_TUTUCU);
        for (const n of sayilar) {
          expect(s.kilitEN).not.toContain(String(n));
          expect(s.kilitTR).not.toContain(String(n));
        }
      }
    });

    it('eşiksiz anahtar bir SAYI İDDİA ETMEZ (sahte eşik yasağı)', () => {
      const esiksiz = SLOT_ANAHTARLARI.filter((a) => a.esikSembolu === null);
      for (const a of esiksiz) {
        expect(a.esikDegeri).toBeNull();
        expect(a.esikDosyasi).toBeNull();
        expect(a.capalar.length).toBeGreaterThanOrEqual(1);
        expect(a.capalar.filter((c) => !capaTutuyorMu(c))).toEqual([]);
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-A6 — SAHTE ACİLİYET + SATIŞ CÜMLESİ YOK', () => {
    const sozlukler: Array<[string, readonly string[]]> = [
      ['ACİLİYET', YASAK_ACILIYET],
      ['ZAR', YASAK_ZAR],
      ['SATIŞ', YASAK_SATIS],
      ['SAKİNLEŞTİRME', YASAK_SAKINLESTIRME],
    ];

    it.each(sozlukler)('oyuncu metinlerinde %s dili YOK', (_ad, sozluk) => {
      expect(sozluk.length).toBeGreaterThan(0);
      const isabet: string[] = [];
      for (const metin of oyuncuMetinleri()) {
        const kucuk = metin.toLocaleLowerCase('tr-TR');
        for (const yasak of sozluk) {
          if (kucuk.includes(yasak.toLocaleLowerCase('tr-TR'))) {
            isabet.push(`${yasak} → ${metin.slice(0, 60)}`);
          }
        }
      }
      expect(isabet).toEqual([]);
    });

    it('menzil haberi PAZARLAMA konusunda gitmez, buton/fiyat taşımaz', () => {
      expect(MENZIL.konu).not.toBe(MENZIL.yasakKonu);
      expect(MENZIL.konu).toBe('SYSTEM');
      expect(MENZIL.satisCumlesi).toBe(false);
      expect(MENZIL.butonVar).toBe(false);
      expect(MENZIL.tekBildirim).toBe(true);
      // Konu CANLI bir enum değeri olmalı — uydurma bir kanal adı değil.
      const sema = oku('prisma/schema.prisma');
      const blok = sema.slice(sema.indexOf('enum NotificationTopic'));
      const govde = blok.slice(0, blok.indexOf('}'));
      expect(govde).toContain(MENZIL.konu);
      expect(govde).toContain(MENZIL.yasakKonu);
    });

    it('menzil eşiği İLAN EDİLMİŞ ve sabittir (zar yok, kişiye göre kaymaz)', () => {
      expect(MENZIL.kalanOran).toBeGreaterThan(0);
      expect(MENZIL.kalanOran).toBeLessThan(1);
      expect(Number.isFinite(MENZIL.kalanOran)).toBe(true);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-A7 — NAKİT HEDEF SAYAÇ ALMAZ', () => {
    it('parayla alınan hedef çubuk/hatırlatma ALMAZ', () => {
      const nakit = HEDEF_TURLERI.filter((t) => t.nakitle);
      expect(nakit.length).toBeGreaterThanOrEqual(1); // kapsam kanıtı
      const sapan = nakit.filter(
        (t) => t.ilerlemeCubugu || t.hatirlatma || t.dil !== 'NAKIT',
      );
      expect(sapan.map((t) => t.kimlik)).toEqual([]);
    });

    it('kazanılabilir hedef mesafesini KENDİ dilinde gösterir', () => {
      const kazanilabilir = HEDEF_TURLERI.filter((t) => !t.nakitle);
      expect(kazanilabilir.length).toBeGreaterThanOrEqual(4);
      const sapan = kazanilabilir.filter(
        (t) => t.dil === 'NAKIT' || !t.ilerlemeCubugu || t.ornekEN.length === 0,
      );
      expect(sapan.map((t) => t.kimlik)).toEqual([]);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-A8 — MERDİVEN TERS DÖNMEZ', () => {
    it('ilk slot her zaman AÇIK — boş durum kilitli kapı değildir', () => {
      const ilk = SLOTLAR.find((s) => s.sira === 1);
      expect(ilk?.kip).toBe('ACIK');
      expect(ilk?.anahtarlar).toEqual([]);
    });

    it('slot-3 anahtar kümesi slot-2’yi KAPSAR ve kipi HEPSİ’dir', () => {
      const ikinci = SLOTLAR.find((s) => s.sira === 2);
      const ucuncu = SLOTLAR.find((s) => s.sira === 3);
      expect(ikinci?.kip).toBe('HERHANGI');
      expect(ucuncu?.kip).toBe('HEPSI');
      const ikinciKume = new Set(ikinci?.anahtarlar ?? []);
      const eksik = [...ikinciKume].filter((a) => !(ucuncu?.anahtarlar ?? []).includes(a));
      expect(eksik).toEqual([]);
      expect((ucuncu?.anahtarlar ?? []).length).toBeGreaterThanOrEqual(ikinciKume.size);
    });

    it('her slot anahtarı tanımlı bir anahtara işaret eder', () => {
      const bilinen = new Set(SLOT_ANAHTARLARI.map((a) => a.kimlik));
      const bilinmeyen = SLOTLAR.flatMap((s) => s.anahtarlar).filter((a) => !bilinen.has(a));
      expect(bilinmeyen).toEqual([]);
    });

    it('aynı anda EN FAZLA üç hedef — odak tezinin kendisi', () => {
      expect(SLOTLAR.length).toBe(3);
      expect(SLOTLAR.map((s) => s.sira).sort()).toEqual([1, 2, 3]);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-A9 — HAREKET RDL’DEN GEÇER · PARK SEBEPSİZ OLMAZ', () => {
    it('her hareket kapalı RDL sözlüğünden bir token taşır', () => {
      const sozluk = new Set(RDL_TOKENLARI);
      const disarida = HAREKET.filter((h) => !sozluk.has(h.token));
      expect(disarida.map((h) => `${h.kimlik}:${h.token}`)).toEqual([]);
    });

    it('her hareket bir Reduce Motion KAPISINDAN geçer', () => {
      const kapisiz = HAREKET.filter((h) => h.kapi !== 'honest' && h.kapi !== 'akici');
      expect(kapisiz.map((h) => h.kimlik)).toEqual([]);
    });

    it('bildirimde ÇIPLAK SÜRE yazılmaz (Reduce Motion kapısını atlar)', () => {
      const govde = yorumsuz(oku(BILDIRIM));
      expect(govde).not.toMatch(/withAnimation\s*\(\s*\./);
      expect(govde).not.toMatch(/easeInOut\s*\(\s*duration/);
      expect(govde).not.toMatch(/\.easeOut\s*\(\s*duration/);
      expect(govde).not.toMatch(/\bspring\s*\(\s*response/);
    });

    it('repeatForever ⇒ onDisappear + snap (yaşam döngüsü yazılı)', () => {
      const sonsuz = HAREKET.filter((h) => h.repeatForever);
      expect(sonsuz.length).toBeGreaterThanOrEqual(1); // kapsam kanıtı
      const kacak = sonsuz.filter((h) => !h.onDisappear || !h.snap);
      expect(kacak.map((h) => h.kimlik)).toEqual([]);
    });

    it('her harekette kare bütçesi · Reduce Motion hâli · yaşam döngüsü YAZILI', () => {
      const eksik = HAREKET.filter(
        (h) =>
          h.kareButcesi.trim().length < 40 ||
          h.reduceMotionHali.trim().length < 20 ||
          h.yasamDongusu.trim().length < 20,
      );
      expect(eksik.map((h) => h.kimlik)).toEqual([]);
    });

    it('PARK-OLCUM olan hareket NE ölçüleceğini yazar; CANLI olan yazmaz', () => {
      const parkli = HAREKET.filter((h) => h.durum === 'PARK-OLCUM');
      expect(parkli.length).toBeGreaterThanOrEqual(1);
      expect(parkli.filter((h) => !h.parkOlcumu || h.parkOlcumu.trim().length < 20)).toEqual([]);
      const canli = HAREKET.filter((h) => h.durum === 'CANLI');
      expect(canli.filter((h) => h.parkOlcumu !== null).map((h) => h.kimlik)).toEqual([]);
    });

    it('CANLI dışındaki her teslim noktası SEBEP taşır', () => {
      const sebepsiz = TESLIM_NOKTALARI.filter(
        (t) => t.durum !== 'CANLI' && (!t.sebep || t.sebep.trim().length < 20),
      );
      expect(sebepsiz.map((t) => t.kimlik)).toEqual([]);
      expect(TESLIM_NOKTALARI.filter((t) => t.durum === 'CANLI').length).toBe(1);
    });

    it('PARK edilen olay hem SEBEP hem YERİNE GEÇEN dürüst hâli taşır', () => {
      const parkli = UC_OLAY.filter((o) => o.durum === 'PARK');
      expect(parkli.length).toBeGreaterThanOrEqual(1);
      const eksik = parkli.filter(
        (o) =>
          !o.parkSebebi ||
          o.parkSebebi.trim().length < 40 ||
          !o.yerineGecen ||
          o.yerineGecen.trim().length < 20,
      );
      expect(eksik.map((o) => o.kimlik)).toEqual([]);
    });

    it('PARK gerekçesi CANLI ölçümle örtüşüyor — görev seti GLOBAL seçiliyor', () => {
      const govde = yorumsuz(oku('src/features/quest/quest.service.ts'));
      expect(govde).toMatch(/function\s+todaysDefinitions/);
      // Kişiye özel uygunluk yok: fonksiyonun KENDİ gövdesi `userId` almıyor.
      // ⚠ Dilim fonksiyonun İLK kapanış süslüsünde biter — 600 karakterlik kaba
      // bir pencere komşu `ensureAssignments(userId)`ı içeri alıp yanlış kırmızı
      // üretiyordu (aynı hata bu depoda "pencere kayması" adıyla kayıtlı).
      const bas = govde.indexOf('function todaysDefinitions');
      const son = govde.indexOf('\n}', bas);
      expect(son).toBeGreaterThan(bas);
      const govdeParcasi = govde.slice(bas, son);
      expect(govdeParcasi).toMatch(/questDefinition\.findMany/);
      expect(govdeParcasi).not.toMatch(/userId/);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('KOPYALANMAYANLAR — her üretim bir gerekçe taşır', () => {
    it('her alınmayan kalem NE ve NİYE taşır', () => {
      const eksik = KOPYALANMAYANLAR.filter(
        (k) => k.neAlinmadi.trim().length < 20 || k.niye.trim().length < 30,
      );
      expect(eksik.map((k) => k.kimlik)).toEqual([]);
    });

    it('çekiliş · pity · hak satışı açıkça ALINMADI', () => {
      const kimlikler = KOPYALANMAYANLAR.map((k) => k.kimlik);
      expect(kimlikler).toContain('cekilis');
      expect(kimlikler).toContain('pity-sayaci');
      expect(kimlikler).toContain('av-hakki-satisi');
      expect(kimlikler).toContain('ip');
    });
  });
});
