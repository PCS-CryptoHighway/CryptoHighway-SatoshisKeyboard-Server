/**
 * ═══════════════════════════════════════════════════════════════════════════
 * GÜN DEFTERİ NÖBETİ — on bir yasa (2026-09-10)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Bu nöbet `src/content/gun-defteri/gun-defteri.icerik.ts` bildirimini
 * çivileler. Yasalar ADLIDIR; her biri kendi mutasyonuyla kırılır.
 *
 *  YASA-1   KANALSIZ İÇERİK YOK      her parça/satır kapalı sözlükten bir
 *                                    kanal taşır VE o kanal repoda CANLI
 *                                    (tanım rolü + çağrı rolü AYRI ölçülür)
 *  YASA-2   KAZANILAN ≠ SATIN ALINAN token kümeleri KESİŞMEZ; bu yüzeyde
 *                                    satın alınabilir tek öge yoktur
 *  YASA-3   HER SAYAÇ BİR SAATE BAĞLI dört ritim adlı; TAM OLARAK biri
 *                                    dönmez; dönen her ritim canlı bir saat
 *                                    sembolü gösterir
 *  YASA-4   KALICI SIFIRLANMAZ       üç `Math.max` merdiveni canlı; hiçbir
 *                                    kalıcı alana 0 yazılmaz; ekranda SÖYLENİR
 *  YASA-5   KOTA SESSİZ DÜŞMEZ       sessiz kayıp hâlâ canlı; defter kaybolanı
 *                                    ve ETKİLENMEYENLERİ adıyla yazar
 *  YASA-6   SAHTE ACİLİYET YOK       geri sayım/son şans + sakinleştirme dili
 *  YASA-7   ERTELEME SATILMAZ        telafi yolu YOK; kota parayla yenilenmez
 *  YASA-8   KARANLIK SATIR BASILMAZ  bayraklı satır kapalıyken TAMAMEN gizli;
 *                                    satır kanalından parlak olamaz
 *  YASA-9   KAÇIRILAN GÜN SUÇLANMAZ  dürüstçe yazılır, yargılamaz
 *  YASA-10  SAYAÇ SUNUCUDAN          her satırın kaynağı `src/` altında bir
 *                                    TANIM; istemci literali kaynak olamaz
 *  YASA-11  EFEKT PARK SEBEPSİZ OLMAZ CANLI efekt kare bütçesi + Reduce Motion
 *                                    + yaşam döngüsü taşır; PARK yazılı sebep
 *
 * ⚠ VARLIK SORGUSU KÖRDÜR ([[feedback_varlik_sorgusu_kordur]]): "sembol
 *   dosyada geçiyor mu" bir nöbet değildir. Bu süit TANIM rolünü ayrı, ÇAĞRI
 *   rolünü ayrı sayar; yorumları ve `import` bloklarını AYIKLAR
 *   ([[feedback_yorum_kodu_taklit_eder]]) — çünkü bir kusuru ANLATAN yorum
 *   kusurun metnini alıntılar ve bir `import` satırı çağrıyı taklit eder.
 *
 * ⚠ SAF SÜİT — Prisma/Redis/kuyruk YOK. Yalnız dosya okuma + bildirim.
 */

import { iosKokuYolu } from '../../src/core/ios-koku';
import * as fs from 'fs';
import * as path from 'path';

import {
  KANALLAR,
  KANAL_KANITLARI,
  KAZANIM_TOKENLARI,
  SATIN_ALIM_TOKENLARI,
  RITIMLER,
  RITIM_TANIMLARI,
  DEFTER_SATIRLARI,
  KALICI_KANITLARI,
  SESSIZ_KAYIP,
  TAVAN_NEYI_SAYAR,
  ERTELEME,
  SATIS,
  KACIRILAN_GUN,
  HAREKET,
  UX,
  METINLER,
  YASAK_ACILIYET,
  YASAK_SAKINLESTIRME,
  YASAK_ERTELEME,
  YASAK_SUCLAMA,
  ALMADIGIMIZ,
  TEHLIKELI_SEKILLER,
  type KazanimKanali,
} from '../../src/content/gun-defteri/gun-defteri.icerik';

const KOK = path.resolve(__dirname, '../..');

const oku = (goreli: string): string => fs.readFileSync(path.join(KOK, goreli), 'utf8');

/** Yorumları söker — belge kendi kanıtı sayılamaz. */
function yorumsuz(kaynak: string): string {
  return kaynak
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .split('\n')
    .map(s => s.replace(/(^|[^:])\/\/.*$/, '$1'))
    .join('\n');
}

/**
 * `import` bloklarını söker (ÇOK SATIRLI olanlar dahil). Bir sembolün import
 * listesinde görünmesi ÇAĞRI değildir; bu ayıklama olmadan `import { X }`
 * satırı `X(` çağrısını taklit eder.
 */
function importsuz(kaynak: string): string {
  return kaynak.replace(/import\s+[\s\S]*?from\s*['"][^'"]*['"];?/g, ' ');
}

/**
 * TANIM GÖVDESİ: `const X = … => {…}` ya da `function X(…) {…}` — süslü parantez
 * dengesiyle kesilir. Bulunamazsa BOŞ döner; çağıran bunu vakum sayar.
 * (2026-09-11: THE ROAD komşu bayrağı `mission.progress.service.ts`e girince
 * dosya-düzeyi tarama yanlış sebeple kırmızı yandı — kapı, sayacı YAZAN
 * fonksiyonun gövdesinde aranır; dosyanın başka köşesindeki bayrak kanalı
 * gizleyemez.)
 */
function tanimGovdesi(kaynak: string, sembol: string): string {
  const kacis = sembol.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const tanim = new RegExp(`(?:function|const|let)\\s+${kacis}\\b`).exec(kaynak);
  if (!tanim) return '';
  let i = tanim.index + tanim[0].length;
  if (tanim[0].startsWith('function')) {
    // parametre listesini geç: ilk '(' → dengeli ')'
    let d = 0;
    for (; i < kaynak.length; i++) {
      if (kaynak[i] === '(') d++;
      else if (kaynak[i] === ')') { d--; if (d === 0) { i++; break; } }
    }
  } else {
    const ok = kaynak.indexOf('=>', i);
    if (ok < 0) return '';
    i = ok + 2;
  }
  const ac = kaynak.indexOf('{', i);
  if (ac < 0) return '';
  let derinlik = 0;
  for (let j = ac; j < kaynak.length; j++) {
    if (kaynak[j] === '{') derinlik++;
    else if (kaynak[j] === '}') { derinlik--; if (derinlik === 0) return kaynak.slice(ac, j + 1); }
  }
  return '';
}

/** TANIM rolü: `function X` · `const X =` · `class X` · `let X =`. */
function tanimVarMi(kaynak: string, sembol: string): boolean {
  const kacis = sembol.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:function|const|let|class)\\s+${kacis}\\b`).test(kaynak);
}

/**
 * iOS deposunun kökü. Konum makineye göre değişir (worktree derinliği,
 * çalışma dizini), bu yüzden ADAYLAR denenir ve hiçbiri tutmazsa `null`
 * döner — nöbet o zaman SESSİZ GEÇMEZ, atlandığını SÖYLER.
 */
function iosKoku(): string | null {
  const adaylar = [
    iosKokuYolu(), // #411: ortak sıra; eski ev dizini kopyası çıktı
    path.resolve(KOK, '../../../../../CryptoHighwayIOS'),
    path.resolve(KOK, '../../CryptoHighwayIOS'),
  ];
  return adaylar.find(a => a.length > 0 && fs.existsSync(a)) ?? null;
}

/** Metni kimliğiyle bulur. Yoksa PATLAR — `undefined` üstünde iddia kurulmaz. */
function metinBul(kimlik: string): { enMetin: string; trMetin: string | null } {
  const m = METINLER.find(x => x.kimlik === kimlik);
  if (!m) throw new Error(`METINLER içinde '${kimlik}' YOK — bildirim eksik`);
  return { enMetin: m.enMetin, trMetin: m.trMetin };
}

/** Bir fonksiyonun gövdesi — imzadan sütun-0 kapanışına kadar. */
function fonksiyonGovdesi(kaynak: string, imza: string): string {
  const i = kaynak.indexOf(imza);
  if (i < 0) return '';
  const sonrasi = kaynak.slice(i);
  const kapanis = sonrasi.indexOf('\n}');
  return kapanis < 0 ? sonrasi : sonrasi.slice(0, kapanis);
}

/**
 * Oyuncunun GÖRDÜĞÜ metinlerin TAMAMI — yasak sözlük taraması bunları görür.
 *
 * ⚠ `ALMADIGIMIZ` BİLEREK DIŞARIDA: o kayıt referanstaki mekanizmayı TARİF
 *   eder ve tarif, yasakladığı kelimeyi ALINTILAMAK zorundadır ("geri sayım
 *   kararı hızlandırmak için kullanılmaz"). Gerekçeyi taramak, nöbetin kendi
 *   belgesini ihlal sanmasıdır. Dışarıda bırakmak bir kaçış deliği açmasın
 *   diye YASA-6 ayrıca o kaydın dolu ve gerekçeli olduğunu sınar.
 */
function oyuncuMetinleri(): string[] {
  const cikti: string[] = [];
  for (const m of METINLER) {
    cikti.push(m.enMetin);
    if (m.trMetin) cikti.push(m.trMetin);
  }
  for (const r of RITIM_TANIMLARI) {
    cikti.push(r.enAd, r.trAd, r.enSaat, r.trSaat);
  }
  for (const s of DEFTER_SATIRLARI) {
    cikti.push(s.enAd, s.trAd);
  }
  cikti.push(KACIRILAN_GUN.enEtiket, KACIRILAN_GUN.trEtiket);
  return cikti;
}

function sozlukTara(sozluk: readonly string[]): string[] {
  const isabet: string[] = [];
  for (const metin of oyuncuMetinleri()) {
    const alt = metin.toLowerCase();
    for (const y of sozluk) {
      if (alt.includes(y.toLowerCase())) isabet.push(`${y} → ${metin}`);
    }
  }
  return isabet;
}

// ═══════════════════════════════════════════════════════════════════════════

describe('GÜN DEFTERİ NÖBETİ', () => {
  // ── YASA-1 ───────────────────────────────────────────────────────────────
  describe('YASA-1 — KANALSIZ İÇERİK YOK', () => {
    it('her metin parçası kapalı sözlükten bir kanal taşır', () => {
      const kanalsiz = METINLER.filter(m => !KANALLAR.includes(m.kanal));
      expect(kanalsiz.map(m => m.kimlik)).toEqual([]);
      expect(METINLER.length).toBeGreaterThan(5);
    });

    it('her defter satırı kapalı sözlükten bir kanal taşır', () => {
      const kanalsiz = DEFTER_SATIRLARI.filter(s => !KANALLAR.includes(s.kanal));
      expect(kanalsiz.map(s => s.kimlik)).toEqual([]);
      expect(DEFTER_SATIRLARI.length).toBeGreaterThan(5);
    });

    it('kullanılan HER kanalın bir KANAL KANITI vardır (kanalsız satır doğamaz)', () => {
      const kanitli = new Set<KazanimKanali>(KANAL_KANITLARI.map(k => k.kanal));
      // Metinlerdeki 'ETKINLIK' bir SATIR kanalı değil, bir olgunun adıdır
      // (×2 penceresi); satırların kanalı ise kanıt ister.
      const eksik = DEFTER_SATIRLARI.filter(s => !kanitli.has(s.kanal)).map(s => s.kimlik);
      expect(eksik).toEqual([]);
    });

    it('bildirilen her kanalın TANIM rolü repoda canlı', () => {
      const olu: string[] = [];
      for (const k of KANAL_KANITLARI) {
        const kaynak = yorumsuz(oku(k.tanimDosyasi));
        if (!tanimVarMi(kaynak, k.tanimSembolu)) olu.push(`${k.kanal}: ${k.tanimSembolu}`);
      }
      expect(olu).toEqual([]);
    });

    it('bildirilen her kanalın en az bir ÇAĞRISI var — VARLIK ≠ ROL', () => {
      const cagrisiz: string[] = [];
      for (const k of KANAL_KANITLARI) {
        expect(k.cagriDosyasi).not.toBe(k.tanimDosyasi);
        const kaynak = importsuz(yorumsuz(oku(k.cagriDosyasi)));
        if (!kaynak.includes(k.cagriKalibi)) cagrisiz.push(`${k.kanal}: ${k.cagriKalibi}`);
      }
      expect(cagrisiz).toEqual([]);
    });

    it('bayraksız iddia edilen kanalın TANIM GÖVDESİNDE hiçbir bayrak kapısı yok', () => {
      const yakalanan: string[] = [];
      for (const k of KANAL_KANITLARI) {
        if (k.bayraklar.length > 0) continue;
        const govde = tanimGovdesi(yorumsuz(oku(k.tanimDosyasi)), k.tanimSembolu);
        // VAKUM: gövde kesilemediyse "kapı yok" iddiası boşluğa bakar.
        expect(`${k.kanal}:${govde.length > 40}`).toBe(`${k.kanal}:true`);
        if (/_ENABLED|evaluateFlagsForUser/.test(govde)) {
          yakalanan.push(`${k.kanal} → ${k.tanimDosyasi}#${k.tanimSembolu}`);
        }
      }
      expect(yakalanan).toEqual([]);
    });

    it('KALİBRASYON — komşu bayrak (THE ROAD) tanım DOSYASINDA var, gövdede sayaç yazımından SONRA', () => {
      const kaynak = yorumsuz(oku('src/features/mission/mission.progress.service.ts'));
      expect(kaynak).toMatch(/STREAK_MILESTONES_ENABLED/); // dosya-düzeyi tarama kör değil
      const govde = tanimGovdesi(kaynak, 'recordActivity');
      expect(govde.length).toBeGreaterThan(1000);
      expect(govde).not.toMatch(/_ENABLED|evaluateFlagsForUser/);
      const yazim = govde.indexOf('currentStreak: newStreak,');
      const kapi = govde.indexOf('streakMilestonesEnabled(userId)');
      expect(yazim).toBeGreaterThan(-1);
      expect(kapi).toBeGreaterThan(yazim); // mühür kapısı sayacın ARKASINDA
      // ve kesici gerçekten keser: `function X(` biçimi de, tek satırlık sahte gövde de.
      expect(tanimGovdesi('export function a(x: number) { return x; }', 'a')).toBe('{ return x; }');
      expect(tanimGovdesi('const b = async (u: string) => {\n  if (u) { x(); }\n};', 'b')).toContain('x();');
      expect(tanimGovdesi('const c = 1;', 'c')).toBe('');
    });

    it('bayraksız kanalın mount satırı app.ts’te SÜTUN 0’da (hiçbir koşulun içinde değil)', () => {
      const app = yorumsuz(oku('src/app.ts'));
      const satirlar = app.split('\n');
      const kusurlu: string[] = [];
      for (const k of KANAL_KANITLARI) {
        if (k.bayraklar.length > 0) continue;
        const bulunan = satirlar.filter(s => s.includes(k.mountSatiri));
        if (bulunan.length === 0) {
          kusurlu.push(`${k.kanal}: mount YOK — ${k.mountSatiri}`);
          continue;
        }
        // Girintili mount = bir `if (…) {` bloğunun içinde (emsal:
        // `  app.use('/v3/exchange', …)` LFA_ONLY_LAUNCH bloğunda).
        if (!bulunan.some(s => s === k.mountSatiri || s.startsWith(k.mountSatiri))) {
          kusurlu.push(`${k.kanal}: mount GİRİNTİLİ — koşul içinde`);
        }
      }
      expect(kusurlu).toEqual([]);
    });

    it('bayraklı kanalın bayrağı hem TANIM dosyasında hem bayrak kataloğunda var', () => {
      const katalog = oku('src/features/configuration/feature-flag.service.ts');
      const eksik: string[] = [];
      for (const k of KANAL_KANITLARI) {
        for (const b of k.bayraklar) {
          if (!yorumsuz(oku(k.tanimDosyasi)).includes(b)) eksik.push(`${k.kanal}: ${b} tanımda yok`);
          if (!katalog.includes(`key: '${b}'`)) eksik.push(`${k.kanal}: ${b} katalogda yok`);
        }
      }
      expect(eksik).toEqual([]);
    });
  });

  // ── YASA-2 ───────────────────────────────────────────────────────────────
  describe('YASA-2 — KAZANILAN ≠ SATIN ALINAN GÖRSEL DİLİ', () => {
    it('iki token kümesi KESİŞMEZ', () => {
      const kesisim = KAZANIM_TOKENLARI.filter(t => SATIN_ALIM_TOKENLARI.includes(t));
      expect(kesisim).toEqual([]);
      expect(KAZANIM_TOKENLARI.length).toBeGreaterThan(0);
      expect(SATIN_ALIM_TOKENLARI.length).toBeGreaterThan(0);
    });

    it('kazanım dilindeki her metin KAZANIM token’ıyla boyanır', () => {
      const yanlis = METINLER.filter(
        m => m.gorselDil === 'KAZANIM' && !KAZANIM_TOKENLARI.includes(m.token),
      );
      expect(yanlis.map(m => `${m.kimlik}:${m.token}`)).toEqual([]);
    });

    it('kazanım dilindeki hiçbir metin NÖTR token kullanamaz', () => {
      const kacak = METINLER.filter(
        m => m.gorselDil === 'KAZANIM' && SATIN_ALIM_TOKENLARI.includes(m.token),
      );
      expect(kacak.map(m => m.kimlik)).toEqual([]);
    });

    it('defterin HER satırı kazanımdır ve altın giyer', () => {
      const yanlis = DEFTER_SATIRLARI.filter(
        s => s.gorselDil !== 'KAZANIM' || !KAZANIM_TOKENLARI.includes(s.token),
      );
      expect(yanlis.map(s => s.kimlik)).toEqual([]);
    });

    it('bu yüzeyde satın alınabilir öge YOKTUR (ayrımın en sert hâli)', () => {
      expect(UX.satinAlinabilirOgeSayisi).toBe(0);
      expect(SATIS.satilir).toBe(false);
    });
  });

  // ── YASA-3 ───────────────────────────────────────────────────────────────
  describe('YASA-3 — HER SAYAÇ BİR SAATE BAĞLI', () => {
    it('dört ritim de adlandırılmış (EN kanonik + TR paritesi)', () => {
      expect(RITIM_TANIMLARI.length).toBe(RITIMLER.length);
      for (const r of RITIM_TANIMLARI) {
        expect(RITIMLER).toContain(r.ritim);
        expect(r.enAd.length).toBeGreaterThan(0);
        expect(r.trAd.length).toBeGreaterThan(0);
        expect(r.enSaat.length).toBeGreaterThan(0);
        expect(r.trSaat.length).toBeGreaterThan(0);
      }
    });

    it('her defter satırı bir ritme bağlı', () => {
      const ritimsiz = DEFTER_SATIRLARI.filter(s => !RITIMLER.includes(s.ritim));
      expect(ritimsiz.map(s => s.kimlik)).toEqual([]);
    });

    it('TAM OLARAK bir ritim dönmez — ve o ritmin saati YOKTUR', () => {
      const donmeyen = RITIM_TANIMLARI.filter(r => !r.doner);
      expect(donmeyen.map(r => r.ritim)).toEqual(['KALICI']);
      expect(donmeyen[0].saatSembolu).toBeNull();
      expect(donmeyen[0].saatDosyasi).toBeNull();
    });

    it('dönen her ritmin saat sembolü repoda CANLI bir TANIM', () => {
      const olu: string[] = [];
      for (const r of RITIM_TANIMLARI) {
        if (!r.doner) continue;
        expect(r.saatDosyasi).not.toBeNull();
        expect(r.saatSembolu).not.toBeNull();
        const kaynak = yorumsuz(oku(r.saatDosyasi as string));
        if (!tanimVarMi(kaynak, r.saatSembolu as string)) olu.push(`${r.ritim}: ${r.saatSembolu}`);
      }
      expect(olu).toEqual([]);
    });

    it('dört ritmin HEPSİNİN en az bir satırı var (boş ritim bir vaat olurdu)', () => {
      for (const r of RITIMLER) {
        const satirlar = DEFTER_SATIRLARI.filter(s => s.ritim === r);
        expect(satirlar.length).toBeGreaterThan(0);
      }
    });
  });

  // ── YASA-4 ───────────────────────────────────────────────────────────────
  describe('YASA-4 — KALICI KATMAN SIFIRLANMAZ (kodla kanıtlı)', () => {
    it('her kalıcı alan MONOTONİK — `Math.max` merdiveni canlı', () => {
      const kirik: string[] = [];
      for (const k of KALICI_KANITLARI) {
        const kaynak = yorumsuz(oku(k.dosya));
        if (!kaynak.includes(k.monotonKalip)) kirik.push(`${k.alan}: ${k.monotonKalip} YOK`);
      }
      expect(kirik).toEqual([]);
      expect(KALICI_KANITLARI.length).toBeGreaterThan(2);
    });

    it('hiçbir kalıcı alana SIFIR yazılmıyor', () => {
      const yakalanan: string[] = [];
      for (const k of KALICI_KANITLARI) {
        const kaynak = yorumsuz(oku(k.dosya));
        if (kaynak.includes(k.yasakYazim)) yakalanan.push(`${k.alan}: ${k.yasakYazim}`);
      }
      expect(yakalanan).toEqual([]);
    });

    it('KALICI satırların alanları gerçekten kalıcı-kanıt listesinde', () => {
      const kaliciAlanlar = new Set(KALICI_KANITLARI.map(k => k.alan));
      const kanitsiz = DEFTER_SATIRLARI.filter(
        s =>
          s.ritim === 'KALICI' &&
          s.kaynakSembolu === 'recordActivity' &&
          !kaliciAlanlar.has(s.kaynakAlani),
      );
      expect(kanitsiz.map(s => s.kimlik)).toEqual([]);
    });

    it('sıfırlanmayan katman EKRANDA SÖYLENİR (kod doğru, yüzey sussa yalan olur)', () => {
      const en = metinBul('kalici-beyani').enMetin.toLowerCase();
      expect(en).toContain('never reset');
      expect(en).toContain('permanent');
    });
  });

  // ── YASA-5 ───────────────────────────────────────────────────────────────
  describe('YASA-5 — KOTA SESSİZ DÜŞMEZ', () => {
    it('sessiz kayıp HÂLÂ canlı — defterin varlık sebebi ölçülür, varsayılmaz', () => {
      const kaynak = yorumsuz(oku(SESSIZ_KAYIP.dosya));
      const govde = fonksiyonGovdesi(kaynak, `function ${SESSIZ_KAYIP.fonksiyon}(`);
      expect(govde.length).toBeGreaterThan(100);
      expect(govde).toContain(SESSIZ_KAYIP.kalip);
    });

    // Cümle 2026-09-12'de İKİYE ayrıldı: DUYURU (hangi satır doldu) ve
    // TESELLİ (ne kaybolmadı). Sebep: teselli yarısı YALNIZ HXP kotaları
    // için doğrudur; `gun.zincir` günlük görev zinciridir ve onun dolmasında
    // "yalnız HXP bekler" demek yalan olurdu.
    it('defter KAYBOLANI adıyla yazar (teselli cümlesi)', () => {
      expect(metinBul('kota-doldu-hxp').enMetin).toContain(SESSIZ_KAYIP.kaybolan);
    });

    it('defter ETKİLENMEYENLERİN HEPSİNİ adıyla yazar (EN ve TR)', () => {
      const metin = metinBul('kota-doldu-hxp');
      expect(metin.trMetin).not.toBeNull();
      const eksik: string[] = [];
      for (const ad of SESSIZ_KAYIP.etkilenmeyenler) {
        if (!metin.enMetin.includes(ad)) eksik.push(`EN: ${ad}`);
      }
      // Blok 318 (KARAR 110 b): TR tesellisi TR adlarıyla sayar (drop = «düşüş»).
      for (const ad of SESSIZ_KAYIP.etkilenmeyenlerTr) {
        if (!(metin.trMetin as string).includes(ad)) eksik.push(`TR: ${ad}`);
      }
      expect(eksik).toEqual([]);
      expect(SESSIZ_KAYIP.etkilenmeyenler.length).toBe(3);
      expect(SESSIZ_KAYIP.etkilenmeyenlerTr.length).toBe(SESSIZ_KAYIP.etkilenmeyenler.length);
    });

    // 🔴 SABİT SAYI YASAĞI — bu yasa BİR KUSURDAN DOĞDU (2026-09-12).
    //   Duyuru cümlesi metriğin ADINI ("OMEGATSU") ve sayılarını ("50 of 50")
    //   GÖVDESİNDE taşıyordu, ama basılma koşulu "HERHANGİ bir kota doldu"
    //   idi. Simülatör karesinde dolan satır `Daily login 1/1`di ve ekran
    //   iki satır yukarıdaki KENDİ sayısını (`Omegatsu complete 0/50`)
    //   yalanlıyordu. Sabit sayı taşıyan bir cümle, koşulu değiştiği an yalan
    //   olur; bu yüzden satır da sayı da DIŞARIDAN gelir.
    it('duyuru cümlesi SABİT metrik/sayı taşımaz — satırı ve sayıyı dışarıdan alır', () => {
      const duyuru = metinBul('kota-doldu');
      for (const [dil, metin] of [['EN', duyuru.enMetin], ['TR', duyuru.trMetin as string]]) {
        expect(`${dil}:${metin}`).toContain('%1$@');
        expect(`${dil}:${metin}`).toContain('%2$d');
        expect(`${dil}:${metin}`).toContain('%3$d');
        const govde = metin.replace(/%[123]\$[@d]/g, '');
        expect(`${dil} gövdesinde rakam: ${govde}`).not.toMatch(/\d/);
      }
    });

    it('tavan OLAY sayar, PUAN değil — ve ×2 tavanı DEĞİŞTİRMEZ (kodla)', () => {
      expect(TAVAN_NEYI_SAYAR.sayilan).toBe('olay');
      expect(TAVAN_NEYI_SAYAR.tavanDegisirMi).toBe(false);
      const kaynak = yorumsuz(oku(SESSIZ_KAYIP.dosya));
      const govde = fonksiyonGovdesi(kaynak, `function ${SESSIZ_KAYIP.fonksiyon}(`);
      // Çarpan `grantedXp`e uygulanır, `dailyCap`e DEĞİL.
      expect(govde).toContain('cfg.xp * 2');
      expect(govde).not.toContain('cfg.dailyCap * 2');
    });

    it('bu ayrım oyuncuya da yazılmış (kod doğruysa yüzey de söylemek zorunda)', () => {
      expect(metinBul('tavan-neyi-sayar').enMetin.toLowerCase()).toContain('events, not points');
    });
  });

  // ── YASA-6 ───────────────────────────────────────────────────────────────
  describe('YASA-6 — SAHTE ACİLİYET + SAKİNLEŞTİRME YOK', () => {
    it('geri sayım / son şans dili yok', () => {
      expect(sozlukTara(YASAK_ACILIYET)).toEqual([]);
    });

    it('sakinleştirme dili yok — zorluk bir bedel değil MÜLKİYET KANITI', () => {
      expect(sozlukTara(YASAK_SAKINLESTIRME)).toEqual([]);
    });

    it('tarama kapsamı DOLU — boş liste yeşil vermez', () => {
      expect(YASAK_ACILIYET.length).toBeGreaterThan(10);
      expect(YASAK_SAKINLESTIRME.length).toBeGreaterThan(6);
      expect(oyuncuMetinleri().length).toBeGreaterThan(20);
    });

    it('KOPYALANMAYACAKLAR kaydı dolu ve HER kalem gerekçeli (taramanın dışı bir delik değil)', () => {
      expect(ALMADIGIMIZ.length).toBeGreaterThan(4);
      const gerekcesiz = ALMADIGIMIZ.filter(a => a.olculenHal.length < 30 || a.niye.length < 30);
      expect(gerekcesiz.map(a => a.kimlik)).toEqual([]);
    });

    it('hiçbir sayaç nabız atmaz — geri sayım bir baskı aracına dönüşemez', () => {
      const nabiz = HAREKET.filter(h => h.repeatForever);
      expect(nabiz.map(h => h.kimlik)).toEqual([]);
    });
  });

  // ── YASA-7 ───────────────────────────────────────────────────────────────
  describe('YASA-7 — ERTELEME SATILMAZ', () => {
    it('telafi yolu YOKTUR ve kota parayla/reklamla yenilenmez', () => {
      expect(ERTELEME.telafiYolu).toBeNull();
      expect(ERTELEME.parayla).toBe(false);
      expect(ERTELEME.reklamla).toBe(false);
      expect(ERTELEME.tekYol).toBe('yarın');
    });

    it('erteleme dili hiçbir oyuncu metninde geçmiyor', () => {
      expect(sozlukTara(YASAK_ERTELEME)).toEqual([]);
      expect(YASAK_ERTELEME.length).toBeGreaterThan(10);
    });

    it('yasak afordanslar gerçek afordanslarla KESİŞMEZ', () => {
      const kesisim = SATIS.yasakAfordanslar.filter(a => SATIS.gercekAfordanslar.includes(a));
      expect(kesisim).toEqual([]);
      expect(SATIS.yasakAfordanslar.length).toBeGreaterThan(4);
      expect(SATIS.gercekAfordanslar.length).toBeGreaterThan(0);
    });

    it('yüzeydeki her gerçek afordans OKUMA/GEZİNME — hiçbiri sayaç değiştirmez', () => {
      // ŞEKİLLER TEK KAYNAKTAN: regex elle kurulmaz, `TEHLIKELI_SEKILLER`ten
      // türer. Elle kurulan regex ile liste bir gün AYRIŞIR.
      const tehlike = new RegExp(TEHLIKELI_SEKILLER.join('|'));
      const degistiren = SATIS.gercekAfordanslar.filter(a => tehlike.test(a));
      expect(degistiren).toEqual([]);
    });

    it('yasak liste TEHLİKELİ ŞEKİLLERİ adıyla taşır — ERİMEZ', () => {
      // 🔴 M10 (2026-09-13): 'STREAK_FREEZE' listeden silindi ve nöbet YEŞİL
      //    kaldı — `length > 4` altı üyelik bir listede eriyeceği görmüyor.
      //    Ölçü SAYI değil KAPSAM: her tehlikeli şekil listede ADIYLA
      //    temsil edilmeli.
      const kapsanmayan = TEHLIKELI_SEKILLER.filter(
        sekil => !SATIS.yasakAfordanslar.some(a => a.includes(sekil)),
      );
      expect(kapsanmayan).toEqual([]);
      expect(TEHLIKELI_SEKILLER.length).toBeGreaterThan(4);
    });
  });

  // ── YASA-8 ───────────────────────────────────────────────────────────────
  describe('YASA-8 — KARANLIK SATIR HİÇ BASILMAZ', () => {
    it('bayraklı satır kapalıyken TAMAMEN gizlenir; bayraksız satırın gizlenecek hâli yoktur', () => {
      const kusurlu = DEFTER_SATIRLARI.filter(
        s => (s.bayraklar.length > 0) !== s.karanliktaGizlenir,
      );
      expect(kusurlu.map(s => `${s.kimlik}:${s.bayraklar.join('+') || 'bayraksız'}`)).toEqual([]);
    });

    it('en az bir karanlık satır bildirilmiş (kapı gerçekten ölçülüyor)', () => {
      const karanlik = DEFTER_SATIRLARI.filter(s => s.bayraklar.length > 0);
      expect(karanlik.length).toBeGreaterThan(0);
    });

    it('satır KANALINDAN parlak olamaz — kanalın her bayrağı satırda da vardır', () => {
      const kacak: string[] = [];
      for (const s of DEFTER_SATIRLARI) {
        const kanit = KANAL_KANITLARI.find(k => k.kanal === s.kanal);
        if (!kanit) continue;
        for (const b of kanit.bayraklar) {
          if (!s.bayraklar.includes(b)) kacak.push(`${s.kimlik} ← ${s.kanal} bayrağı ${b} eksik`);
        }
      }
      expect(kacak).toEqual([]);
    });

    it('satırdaki her bayrak bayrak kataloğunda GERÇEKTEN var', () => {
      const katalog = oku('src/features/configuration/feature-flag.service.ts');
      const uydurma: string[] = [];
      for (const s of DEFTER_SATIRLARI) {
        for (const b of s.bayraklar) {
          if (!katalog.includes(`key: '${b}'`)) uydurma.push(`${s.kimlik}: ${b}`);
        }
      }
      expect(uydurma).toEqual([]);
    });

    it('gizleme deseni repoda EMSALLİ — `arenaVM.isAvailable` canlı', () => {
      const kok = iosKoku();
      // İkinci depo bu makinede yoksa nöbet SESSİZ GEÇMEZ, atlandığını SÖYLER
      // ([[feedback_kapi_kanit_imha]] — kapı düşünce sebep basar).
      if (!kok) {
        console.warn('gun-defteri: iOS deposu bulunamadı — emsal ölçümü ATLANDI');
        expect(iosKoku()).toBeNull();
        return;
      }
      const ios = path.join(kok, 'CryptoHighway/View/Main/HighwayPassView.swift');
      expect(fs.existsSync(ios)).toBe(true);
      // ⚠ SEMBOLE ÇAPALA, CÜMLEYE DEĞİL. İlk yazımda bu iddia
      // `if arenaVM.isAvailable` cümlesini arıyordu; ölçüm sırasında dosya
      // BAŞKA bir hat tarafından düzenlendi ve aynı kapı
      // `guard arenaVM.isAvailable else { return nil }` hâline geldi. Kapı
      // AYNI, cümle farklı — cümleye çapalanmış bir nöbet o an yanlış kırmızı
      // yakar ([[feedback_satir_referansi_curur]]). Ve yorumlar ayıklanır:
      // aynı sembol iki satır yukarıda bir DOC YORUMUNDA da geçiyor, o hit
      // kanıt değildir ([[feedback_yorum_kodu_taklit_eder]]).
      const swiftKod = fs
        .readFileSync(ios, 'utf8')
        .split('\n')
        .filter(satir => !satir.trim().startsWith('//'))
        .join('\n');
      expect(swiftKod).toContain('arenaVM.isAvailable');
    });
  });

  // ── YASA-9 ───────────────────────────────────────────────────────────────
  describe('YASA-9 — KAÇIRILAN GÜN DÜRÜSTÇE YAZILIR, SUÇLANMAZ', () => {
    it('kaçırılan gün GÖRÜNÜR ve suçlama taşımaz', () => {
      expect(KACIRILAN_GUN.gorunur).toBe(true);
      expect(KACIRILAN_GUN.suclama).toBe(false);
      expect(KACIRILAN_GUN.kanitGunuMu).toBe(true);
    });

    it('suçlama dili hiçbir oyuncu metninde geçmiyor', () => {
      expect(sozlukTara(YASAK_SUCLAMA)).toEqual([]);
      expect(YASAK_SUCLAMA.length).toBeGreaterThan(8);
    });

    it('kaçırılan gün metni KALICI katmanın yerinde durduğunu söyler', () => {
      const metin = metinBul('kacirilan-gun');
      expect(metin.enMetin.toLowerCase()).toContain('permanent layer');
      expect(metin.trMetin).not.toBeNull();
      expect((metin.trMetin as string).toLowerCase()).toContain('kalıcı katman');
    });
  });

  // ── YASA-10 ──────────────────────────────────────────────────────────────
  describe('YASA-10 — SAYAÇ SUNUCUDAN OKUNUR', () => {
    it('her satırın kaynağı `src/` altında — istemci literali kaynak olamaz', () => {
      const disarida = DEFTER_SATIRLARI.filter(
        s => !s.kaynakDosyasi.startsWith('src/') || /\.swift$/.test(s.kaynakDosyasi),
      );
      expect(disarida.map(s => `${s.kimlik}:${s.kaynakDosyasi}`)).toEqual([]);
    });

    it('her satırın kaynak sembolü o dosyada bir TANIM (varlık ≠ rol)', () => {
      const olu: string[] = [];
      for (const s of DEFTER_SATIRLARI) {
        const kaynak = yorumsuz(oku(s.kaynakDosyasi));
        if (!tanimVarMi(kaynak, s.kaynakSembolu)) olu.push(`${s.kimlik}: ${s.kaynakSembolu}`);
      }
      expect(olu).toEqual([]);
    });

    it('kotalı satırın okuduğu alan sunucuda GERÇEKTEN üretiliyor', () => {
      const kaynak = yorumsuz(oku('src/features/season/season.service.ts'));
      // `getDailyQuota` her metrik için used + dailyCap + remaining üretir.
      expect(kaynak).toContain('remaining: cfg.dailyCap - used');
      expect(kaynak).toContain('dailyQuota: kota.quota');
    });

    it('kotalı her satırın bir EMEK kaynağı var ve o metrik sunucuda tanımlı', () => {
      const kaynak = yorumsuz(oku('src/features/season/season.service.ts'));
      const eksik: string[] = [];
      for (const s of DEFTER_SATIRLARI) {
        if (!s.kotaVar || s.kaynakSembolu !== 'getDailyQuota') continue;
        if (!s.emekKaynagi) {
          eksik.push(`${s.kimlik}: emek kaynağı YOK`);
          continue;
        }
        if (!kaynak.includes(`${s.emekKaynagi}:`)) eksik.push(`${s.kimlik}: ${s.emekKaynagi}`);
      }
      expect(eksik).toEqual([]);
    });
  });

  // ── YASA-11 ──────────────────────────────────────────────────────────────
  describe('YASA-11 — EFEKT PARK SEBEPSİZ OLMAZ', () => {
    it('CANLI efekt RDL kapısından geçer ve kare bütçesi YAZILI', () => {
      const canli = HAREKET.filter(h => h.durum === 'CANLI');
      expect(canli.length).toBeGreaterThan(0);
      for (const h of canli) {
        expect(h.rdlToken).not.toBeNull();
        expect((h.rdlToken as string).startsWith('RDLMotion.')).toBe(true);
        expect(h.kareButcesi).not.toBeNull();
        expect((h.kareButcesi as string).length).toBeGreaterThan(40);
        expect(h.parkSebebi).toBeNull();
      }
    });

    it('CANLI efektin RDL token’ı iOS’ta GERÇEKTEN var (uydurma token yasak)', () => {
      const kok = iosKoku();
      if (!kok) {
        console.warn('gun-defteri: iOS deposu bulunamadı — RDL token ölçümü ATLANDI');
        expect(iosKoku()).toBeNull();
        return;
      }
      const rdl = path.join(kok, 'CryptoHighway/Extensions&Enums/RDLMotion.swift');
      expect(fs.existsSync(rdl)).toBe(true);
      const kaynak = fs.readFileSync(rdl, 'utf8');
      for (const h of HAREKET) {
        if (h.durum !== 'CANLI' || !h.rdlToken) continue;
        const ad = h.rdlToken.replace('RDLMotion.', '');
        expect(kaynak).toContain(`let ${ad}`);
      }
    });

    it('PARK edilen her efekt YAZILI bir sebep taşır ve maliyet BİLDİRMEZ', () => {
      const park = HAREKET.filter(h => h.durum === 'PARK');
      expect(park.length).toBeGreaterThan(0);
      for (const h of park) {
        expect(h.parkSebebi).not.toBeNull();
        expect((h.parkSebebi as string).length).toBeGreaterThan(40);
        expect(h.rdlToken).toBeNull();
        expect(h.kareButcesi).toBeNull();
      }
    });

    it('her efektin Reduce Motion hâli DÜRÜST — boşluk değil', () => {
      for (const h of HAREKET) {
        expect(h.reduceMotion.length).toBeGreaterThan(15);
        expect(h.yasamDongusu.length).toBeGreaterThan(3);
      }
    });

    it('UX: hedef alanı ≥44pt · ana yol ≤2 dokunuş · boş durum yazılı', () => {
      expect(UX.minHedefPt).toBeGreaterThanOrEqual(44);
      expect(UX.dokunusSayisi).toBeLessThanOrEqual(2);
      expect(UX.dokunusYolu.length).toBe(UX.dokunusSayisi);
      expect(METINLER.some(m => m.kimlik === 'bos-durum')).toBe(true);
    });

    it('VoiceOver’a DÜĞME diyen her şey gerçekten dokunulabilir bir afordans', () => {
      const uydurma = UX.dugmeSayanlar.filter(d => !SATIS.gercekAfordanslar.includes(d));
      expect(uydurma).toEqual([]);
      expect(UX.saltOkunurDugmeTaklidiYapar).toBe(false);
    });
  });

  // ── PARİTE ───────────────────────────────────────────────────────────────
  describe('DİL PARİTESİ — EN kanonik, TR yanında', () => {
    it('mantra dışındaki her oyuncu metninin TR paritesi var', () => {
      const paritesiz = METINLER.filter(m => m.trMetin === null && m.kimlik !== 'mantra');
      expect(paritesiz.map(m => m.kimlik)).toEqual([]);
    });

    it('mantra [K-BLOK] — EN kalır, çevrilmez', () => {
      const mantra = metinBul('mantra');
      expect(mantra.trMetin).toBeNull();
      expect(mantra.enMetin).toBe('FOUR CLOCKS TURN. ONE DOES NOT.');
    });

    it('mantra dört ritmin gerçeğini söylüyor — üçü döner, biri dönmez', () => {
      const donen = RITIM_TANIMLARI.filter(r => r.doner).length;
      const donmeyen = RITIM_TANIMLARI.filter(r => !r.doner).length;
      expect(donen).toBe(3);
      expect(donmeyen).toBe(1);
    });
  });
});
