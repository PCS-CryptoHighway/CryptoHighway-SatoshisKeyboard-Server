/**
 * ═══════════════════════════════════════════════════════════════════════════
 * PARALEL KULVAR NÖBETİ — on bir yasa (2026-09-10)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Bu nöbet `src/content/paralel-kulvar/paralel-kulvar.icerik.ts` bildirimini
 * çivileler. Yasalar ADLIDIR; her biri kendi mutasyonuyla kırılır.
 *
 *  YASA-1   KANALSIZ İÇERİK YOK      her parça kapalı sözlükten bir kanal
 *                                    taşır VE o kanal repoda CANLI (tanım
 *                                    rolü + çağrı rolü + bayraksızlık)
 *  YASA-2   KAZANILAN ≠ SATIN ALINAN token kümeleri KESİŞMEZ; TÖREN rengi
 *                                    yalnız KAZANILMIŞ hâle düşer, mesafeye
 *                                    ASLA
 *  YASA-3   KARANLIK KULVAR SAYILMAZ karanlık kulvar SEBEP taşır + bayrağı
 *                                    gerçekten kapalı DOĞAR; canlı kulvarın
 *                                    sebebi olmaz
 *  YASA-4   MESAFE UYDURULMAZ        bir kulvar yalnız sunucunun BUGÜN
 *                                    ürettiği katmanı iddia edebilir
 *  YASA-5   AD İKİ YERDE AYNI        basamaklar + başlık kelimeleri iOS
 *                                    RecordsLedger ile BİREBİR
 *  YASA-6   İKİZ SAYI AYRIŞTIRILIR   "nöbet" iki sayıdır; ikisi ayrı alan,
 *                                    ayrı cümle
 *  YASA-7   SAYI METNE ÇİVİLENMEZ    oyuncu metninde ÇIPLAK RAKAM yok;
 *                                    ödül çizgisi seed'den gelir
 *  YASA-8   SATILMAZ · SIFIRLANMAZ   SKU şekli yok · monotoniklik kodda
 *  YASA-9   HAREKET DÜRÜST           Reduce Motion + yaşam döngüsü zorunlu;
 *                                    ölçüsüz maliyet ya PARK ya damgalı
 *  YASA-10  YASAK DİL                aciliyet · sakinleştirme · sahte
 *                                    kalabalık · satış
 *  YASA-11  YOKLUK ÖLÇÜLDÜĞÜ KADAR   metin, ölçülenden fazla yokluk iddia
 *                                    edemez (sistem aktörü kapsamı)
 *
 * ⚠ VARLIK SORGUSU KÖRDÜR ([[feedback_varlik_sorgusu_kordur]]): hiçbir yasa
 *   "sembol dosyada geçiyor mu" DEMEZ. TANIM rolü ayrı, ÇAĞRI rolü ayrı
 *   sayılır ve yorumlar önce AYIKLANIR ([[feedback_yorum_kodu_taklit_eder]]).
 */

import * as fs from 'fs';
import * as path from 'path';

import {
  KANALLAR,
  KANAL_KANITLARI,
  KARANLIK_KANITI,
  KAZANIM_TOKENLARI,
  SATIN_ALIM_TOKENLARI,
  TOREN_TOKENI,
  KULVARLAR,
  ODUL_CIZGISI_KAYNAGI,
  TIK_MESAFESI_KOSULU,
  YUKSEK_SU_OLCULERI,
  TOPLAM_BASAMAK,
  IOS_AYNASI,
  MESAFE_GRAMERI,
  TAHTAYA_GIRIS,
  BASAMAK_GRAMERI,
  SATIS_KAPISI,
  SISTEM_AKTORU_MUHRU,
  ALMADIKLARIMIZ,
  HAREKET,
  YASAK_HAREKET_CAGRISI,
  YUZEYLER,
  SALON_KAPISI,
  METINLER,
  YASAK_ACILIYET,
  YASAK_SAKINLESTIRME,
  YASAK_SAHTE_KALABALIK,
  YASAK_SATIS,
  YASAK_ASIRI_IDDIA,
  type KazanimKanali,
} from '../../src/content/paralel-kulvar/paralel-kulvar.icerik';

const KOK = path.resolve(__dirname, '../..');
const BILDIRIM = 'src/content/paralel-kulvar/paralel-kulvar.icerik.ts';
const TAHTA_SERVISI = 'src/features/leaderboard/leaderboard.service.ts';

const oku = (goreli: string): string =>
  fs.readFileSync(path.join(KOK, goreli), 'utf8');

/**
 * TS/Swift yorumlarını söker. Kusuru ANLATAN yorum kusurun metnini ALINTILAR;
 * yorumu ayıklamayan bir metin nöbeti kendi belgesini kanıt sanar.
 */
function yorumsuz(kaynak: string): string {
  return kaynak
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .split('\n')
    .map((s) => s.replace(/(^|[^:])\/\/.*$/, '$1'))
    .join('\n');
}

/** Bir fonksiyonun GÖVDESİ — bir sonraki üst düzey bildirime kadar. */
function govde(kaynak: string, baslangicDeseni: RegExp): string {
  const m = baslangicDeseni.exec(kaynak);
  if (!m) return '';
  const bas = m.index;
  const kalan = kaynak.slice(bas + m[0].length);
  const son = kalan.search(/\n(?:const|async function|function|export)\s/);
  return son === -1 ? kaynak.slice(bas) : kaynak.slice(bas, bas + m[0].length + son);
}

/** Oyuncunun GÖRDÜĞÜ tüm metinler — yasak sözlük taraması bunları görür. */
function oyuncuMetinleri(): string[] {
  const cikti: string[] = [];
  for (const m of METINLER) {
    cikti.push(m.enMetin);
    if (m.trMetin) cikti.push(m.trMetin);
  }
  for (const g of MESAFE_GRAMERI) cikti.push(g.enMetin, g.trMetin);
  for (const b of BASAMAK_GRAMERI) cikti.push(b.enMetin, b.trMetin);
  for (const t of TAHTAYA_GIRIS) cikti.push(t.enMetin, t.trMetin);
  for (const k of KULVARLAR) cikti.push(k.olcer, k.olcerTR);
  for (const o of YUKSEK_SU_OLCULERI) cikti.push(o.tanim, o.tanimTR, o.baslikBicimi);
  return cikti;
}

/** iOS aynasının kökü — ortamdan ya da bildirimden. */
function iosKoku(): string {
  return process.env[IOS_AYNASI.ortamAnahtari] ?? IOS_AYNASI.varsayilanKok;
}

// ═══════════════════════════════════════════════════════════════════════════
describe('PARALEL KULVAR NÖBETİ', () => {
  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-1 — KANALSIZ İÇERİK YOK', () => {
    it('her içerik parçası kapalı sözlükten bir kanal taşır', () => {
      expect(METINLER.length).toBeGreaterThan(0);
      const sozluk = new Set<KazanimKanali>(KANALLAR);
      const kanalsiz = METINLER.filter((m) => !m.kanal || !sozluk.has(m.kanal));
      expect(kanalsiz.map((m) => m.kimlik)).toEqual([]);
    });

    it('her kulvar ve her giriş kapısı da bir kanal taşır', () => {
      const sozluk = new Set<KazanimKanali>(KANALLAR);
      expect(KULVARLAR.filter((k) => !sozluk.has(k.kanal)).map((k) => k.slug)).toEqual([]);
      expect(TAHTAYA_GIRIS.filter((t) => !sozluk.has(t.kanal)).map((t) => t.slug)).toEqual([]);
    });

    it('bildirilen her kanalın TANIM rolü canlı', () => {
      expect(KANAL_KANITLARI.length).toBeGreaterThanOrEqual(3);
      for (const k of KANAL_KANITLARI) {
        const kaynak = yorumsuz(oku(k.dosya));
        const tanim = new RegExp(
          `(?:export\\s+)?(?:async\\s+)?(?:const\\s+${k.tanimSembolu}\\s*=|function\\s+${k.tanimSembolu}\\s*\\()`,
        );
        expect(`${k.kanal}:${kaynak.match(tanim) ? 'TANIM_VAR' : 'TANIM_YOK'}`).toBe(
          `${k.kanal}:TANIM_VAR`,
        );
      }
    });

    it('bildirilen her kanalın en az bir ÇAĞRISI var (varlık ≠ rol)', () => {
      for (const k of KANAL_KANITLARI) {
        const cagriGovde = yorumsuz(oku(k.cagriDosyasi));
        const hepsi = (
          cagriGovde.match(new RegExp(`${k.cagriSembolu}\\s*\\(`, 'g')) ?? []
        ).length;
        // Tanım aynı dosyadaysa kendi başlığı bir ÇAĞRI değildir — düşülür.
        const tanimAyniDosyada = k.cagriDosyasi === k.dosya ? 1 : 0;
        expect(`${k.kanal}:${hepsi - tanimAyniDosyada}`).not.toBe(`${k.kanal}:0`);
        expect(hepsi - tanimAyniDosyada).toBeGreaterThanOrEqual(1);
      }
    });

    it('bayraksız bildirilen kanalın alanı faz-bayrağı listesinde YOKTUR', () => {
      const bayraklar = oku(KARANLIK_KANITI.dosya);
      const blok = bayraklar.slice(
        bayraklar.indexOf(KARANLIK_KANITI.tohumSembolu),
        bayraklar.indexOf('export function rolloutBucket'),
      );
      const anahtarlar = [...blok.matchAll(/key:\s*'([A-Z_0-9]+)'/g)].map((m) => m[1]);
      expect(anahtarlar.length).toBeGreaterThan(5); // kapsam kanıtı (vakum kapısı)
      const bayraksiz = KANAL_KANITLARI.filter((k) => k.bayrak === null);
      expect(bayraksiz.length).toBeGreaterThanOrEqual(3);
      // ⚠ 2026-09-11: ilk yazım `/STREAK/` ALT DİZESİNE bakıyordu ve komşu hattın
      // `STREAK_MILESTONES_ENABLED` bayrağında (F04 THE ROAD) YANLIŞ sebeple kırmızı
      // yandı — o bayrak basamak MÜHRÜNÜ kapatır, `currentStreak` yazımını değil.
      // Alt-dize bir varlık sorgusudur ve kördür; kapı ADIYLA ölçülür.
      expect(
        anahtarlar.filter((a) => /LEADERBOARD|RECORD|MISSION_PROGRESS|^STREAK_ENABLED$|^LFA_/.test(a)),
      ).toEqual([]);
    });

    it('KALİBRASYON — komşu bayrak (THE ROAD) listede VAR ama STREAK sayacının yazımından SONRA gelir', () => {
      const bayraklar = oku(KARANLIK_KANITI.dosya);
      expect(bayraklar).toMatch(/key:\s*'STREAK_MILESTONES_ENABLED'/); // tarama kör değil
      const kaynak = yorumsuz(oku('src/features/mission/mission.progress.service.ts'));
      const yazim = kaynak.indexOf('currentStreak: newStreak,');
      const kapi = kaynak.indexOf('streakMilestonesEnabled(userId)');
      expect(yazim).toBeGreaterThan(-1);
      expect(kapi).toBeGreaterThan(yazim); // kapı sayacın ARKASINDA: sayaç bayraksız yazılır
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-2 — KAZANILAN ≠ SATIN ALINAN GÖRSEL DİLİ', () => {
    it('iki token kümesi KESİŞMEZ', () => {
      expect(KAZANIM_TOKENLARI.filter((t) => SATIN_ALIM_TOKENLARI.includes(t))).toEqual([]);
      expect(KAZANIM_TOKENLARI.length).toBeGreaterThan(0);
      expect(SATIN_ALIM_TOKENLARI.length).toBeGreaterThan(0);
    });

    it('her içerik parçası KAZANIM dilinde ve KAZANIM token kümesinden', () => {
      const sapan = METINLER.filter(
        (m) => m.gorselDil !== 'KAZANIM' || !KAZANIM_TOKENLARI.includes(m.token),
      );
      expect(sapan.map((m) => `${m.kimlik}:${m.gorselDil}:${m.token}`)).toEqual([]);
    });

    it('TÖREN rengi bir MESAFE cümlesine ASLA düşmez', () => {
      // Kazanılmamış bir şeyi altınla boyamak kanıt rengini enflasyona uğratır.
      const mesafeHalleri = new Set(['SIRA_VE_SKOR', 'USTUNDEKI_INSAN', 'RAKIP',
        'ODUL_ICINDE', 'ODUL_MESAFESI', 'ODUL_TIK_MESAFESI', 'ODUL_YOK',
        'TAHTADA_DEGILSIN', 'KULVAR_KARANLIK']);
      const altinGiyen = MESAFE_GRAMERI.filter(
        (g) => mesafeHalleri.has(g.hal) && g.token === TOREN_TOKENI,
      );
      expect(altinGiyen.map((g) => g.hal)).toEqual([]);
      // Ve tören rengi GERÇEKTEN kullanılıyor — yasa boşlukta durmuyor.
      expect(MESAFE_GRAMERI.some((g) => g.token === TOREN_TOKENI)).toBe(true);
      expect(BASAMAK_GRAMERI.some((b) => b.token === TOREN_TOKENI)).toBe(true);
    });

    it('henüz ölçülmemiş basamak tören rengi giymez', () => {
      const olculmedi = BASAMAK_GRAMERI.find((b) => b.hal === 'OLCULMEDI');
      const sonraki = BASAMAK_GRAMERI.find((b) => b.hal === 'SONRAKI_BASAMAK');
      expect(olculmedi?.token).not.toBe(TOREN_TOKENI);
      expect(sonraki?.token).not.toBe(TOREN_TOKENI);
    });

    it('salon ne bayrak ne ödeme arkasında — zorluk gizlenemez', () => {
      expect(SALON_KAPISI.bayrakArkasinda).toBe(false);
      expect(SALON_KAPISI.odemeArkasinda).toBe(false);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-3 — KARANLIK KULVAR SAYILMAZ', () => {
    it('KARANLIK olan her kulvar YAZILI bir sebep taşır', () => {
      const sebepsiz = KULVARLAR.filter(
        (k) => k.durum === 'KARANLIK' && (!k.karanlikSebebi || k.karanlikSebebi.length < 40),
      );
      expect(sebepsiz.map((k) => k.slug)).toEqual([]);
    });

    it('CANLI kulvarın sebebi OLMAZ (etiket süs değil)', () => {
      const sapan = KULVARLAR.filter((k) => k.durum === 'CANLI' && k.karanlikSebebi !== null);
      expect(sapan.map((k) => k.slug)).toEqual([]);
    });

    it('karanlık ilan edilen bayrak gerçekten KAPALI DOĞUYOR', () => {
      const kaynak = yorumsuz(oku(KARANLIK_KANITI.dosya));
      const dogum = govde(kaynak, new RegExp(`function\\s+${KARANLIK_KANITI.dogumSembolu}\\s*\\(`));
      expect(dogum.length).toBeGreaterThan(50); // vakum kapısı: gövde gerçekten bulundu
      expect(dogum).toContain(KARANLIK_KANITI.dogumDegeri);
      expect(kaynak).toContain(KARANLIK_KANITI.bayrak);
    });

    it('en az bir CANLI kulvar var — "hepsi karanlık" bir sistem değildir', () => {
      expect(KULVARLAR.filter((k) => k.durum === 'CANLI').length).toBeGreaterThanOrEqual(2);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-4 — MESAFE UYDURULMAZ', () => {
    /** `above` üretmeyen (yani `above: null` dönen) sunucu fonksiyonları. */
    const ABOVESIZ = ['marketSiram', 'streakSiram', 'mindLeagueSiram'];

    it('ölçüm kapsamı dolu — üç kardeş fonksiyon gerçekten okundu', () => {
      const kaynak = yorumsuz(oku(TAHTA_SERVISI));
      for (const ad of ABOVESIZ) {
        const g = govde(kaynak, new RegExp(`async function ${ad}\\s*\\(`));
        expect(`${ad}:${g.length > 100}`).toBe(`${ad}:true`);
      }
    });

    it('kardeş tahtalar `above` ÜRETMİYOR — kodun kendi cevabı', () => {
      const kaynak = yorumsuz(oku(TAHTA_SERVISI));
      for (const ad of ABOVESIZ) {
        const g = govde(kaynak, new RegExp(`async function ${ad}\\s*\\(`));
        expect(`${ad}:${/above:\s*null/.test(g)}`).toBe(`${ad}:true`);
      }
    });

    it('USTUNDEKI / RAKIP katmanını YALNIZ LFA iddia edebilir', () => {
      const iddiaEden = KULVARLAR.filter(
        (k) => k.katmanlar.includes('USTUNDEKI') || k.katmanlar.includes('RAKIP'),
      ).map((k) => k.slug);
      expect(iddiaEden).toEqual(['lfa']);
    });

    it('`above` üreten fonksiyon gerçekten VAR (yokluk değil, ayrım ölçülüyor)', () => {
      const kaynak = yorumsuz(oku(TAHTA_SERVISI));
      const g = govde(kaynak, /export async function ustundekiInsan\s*\(/);
      expect(g.length).toBeGreaterThan(200);
      expect(/rivalDays/.test(g)).toBe(true);
    });

    it('ODUL katmanını yalnız ödül konfigürasyonu OLAN kulvar iddia eder', () => {
      const sapan = KULVARLAR.filter((k) => k.katmanlar.includes('ODUL') && !k.odulKonfigu);
      expect(sapan.map((k) => k.slug)).toEqual([]);
    });

    it('TIK mesafesi yeni uç/sorgu AÇMAZ ve yalnız çiğ tam sayılı tahtada', () => {
      expect(TIK_MESAFESI_KOSULU.yeniUcAcilir).toBe(false);
      expect(TIK_MESAFESI_KOSULU.yeniSorguAcilir).toBe(false);
      expect(TIK_MESAFESI_KOSULU.yalnizTahta).toBe('lfa');
      // Ödül çizgisi ilk sayfanın İÇİNDE olmalı, yoksa sayı uydurulur.
      const seed = JSON.parse(oku(ODUL_CIZGISI_KAYNAGI.dosya)) as Array<{
        tiers: Array<{ maxRank: number }>;
      }>;
      const cizgi = Math.max(...seed.flatMap((c) => c.tiers.map((t) => t.maxRank)));
      expect(cizgi).toBeGreaterThan(0);
      expect(cizgi).toBeLessThanOrEqual(TIK_MESAFESI_KOSULU.ilkSayfaBoyu);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-5 — AD İKİ YERDE AYNI (iOS aynası)', () => {
    const aynaYolu = path.join(iosKoku(), IOS_AYNASI.goreliYol);
    const aynaVar = fs.existsSync(aynaYolu);

    it('ayna ERİŞİLEBİLİR — opt-out\'u olan bir yasa yasa değildir', () => {
      // Kapı düşerse SEBEP basar: hangi yol, hangi ortam anahtarı.
      expect(
        aynaVar ? 'AYNA_ERISILDI' : `AYNA_YOK:${aynaYolu} (${IOS_AYNASI.ortamAnahtari} ile ver)`,
      ).toBe('AYNA_ERISILDI');
    });

    it('beş ölçünün BASAMAKLARI iOS ile BİREBİR', () => {
      const swift = yorumsuz(fs.readFileSync(aynaYolu, 'utf8'));
      const bulunan = new Map<string, number[]>();
      for (const m of swift.matchAll(
        /Metric\(key:\s*"(\w+)"[\s\S]*?rungs:\s*\[([^\]]+)\]/g,
      )) {
        bulunan.set(m[1], m[2].split(',').map((s) => Number(s.trim())));
      }
      expect(bulunan.size).toBe(YUKSEK_SU_OLCULERI.length); // vakum kapısı
      for (const o of YUKSEK_SU_OLCULERI) {
        expect(`${o.anahtar}:${(bulunan.get(o.anahtar) ?? []).join('/')}`).toBe(
          `${o.anahtar}:${o.basamaklar.join('/')}`,
        );
      }
    });

    it('basamak BAŞLIKLARI iOS kutlama başlığıyla BİREBİR', () => {
      const swift = yorumsuz(fs.readFileSync(aynaYolu, 'utf8'));
      const bulunan = new Map<string, string>();
      for (const m of swift.matchAll(
        /Metric\(key:\s*"(\w+)"[\s\S]*?title:\s*\{\s*"([^"]+)"/g,
      )) {
        bulunan.set(m[1], m[2].replace('\\($0)', '%d'));
      }
      expect(bulunan.size).toBe(YUKSEK_SU_OLCULERI.length); // vakum kapısı
      for (const o of YUKSEK_SU_OLCULERI) {
        expect(`${o.anahtar}:${bulunan.get(o.anahtar)}`).toBe(
          `${o.anahtar}:${o.baslikBicimi}`,
        );
      }
    });

    it('basamaklar KESİN ARTAN ve toplam sayı türetilmiş', () => {
      for (const o of YUKSEK_SU_OLCULERI) {
        const artan = o.basamaklar.every((v, i) => i === 0 || v > o.basamaklar[i - 1]);
        expect(`${o.anahtar}:${artan}`).toBe(`${o.anahtar}:true`);
      }
      expect(TOPLAM_BASAMAK).toBe(
        YUKSEK_SU_OLCULERI.reduce((t, o) => t + o.basamaklar.length, 0),
      );
      expect(TOPLAM_BASAMAK).toBeGreaterThan(20);
    });

    it('salon YENİ kutlama kanalı açmaz — var olana bağlanır', () => {
      const swift = yorumsuz(fs.readFileSync(aynaYolu, 'utf8'));
      expect(swift).toContain(IOS_AYNASI.kutlamaKanali.replace('.', ''));
      const kutlamaKalemi = HAREKET.find((h) => h.kimlik === 'basamak-kutlamasi');
      expect(kutlamaKalemi?.kareButcesiMs).toBe(0);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-6 — İKİZ SAYI AYRIŞTIRILIR', () => {
    it('merdivenin NÖBETİ ile kulvarın SERİSİ farklı alanlardır', () => {
      const watch = YUKSEK_SU_OLCULERI.find((o) => o.anahtar === 'watch');
      const streak = KULVARLAR.find((k) => k.slug === 'streak');
      expect(watch?.degerAlani).toBe('UserMissionProgress.longestStreak');
      expect(streak?.skorAlani).toBe('UserMissionProgress.currentStreak');
      expect(watch?.degerAlani).not.toBe(streak?.skorAlani);
    });

    it('ayrım SUNUCUDA da böyle — iki alan iki yerde yaşıyor', () => {
      const tahta = yorumsuz(oku(TAHTA_SERVISI));
      const g = govde(tahta, /async function streakSiram\s*\(/);
      expect(g).toMatch(/score:\s*ben\.currentStreak/);
      const ilerleme = yorumsuz(oku('src/features/mission/mission.progress.service.ts'));
      expect(ilerleme).toMatch(/longestStreak:\s*newLongest/);
    });

    it('oyuncuya ayrımı SÖYLEYEN bir cümle var', () => {
      const ayrim = METINLER.find((m) => m.kimlik === 'ikiz-sayi-ayrimi');
      expect(ayrim).toBeDefined();
      expect(ayrim!.enMetin.toLowerCase()).toContain('longest');
      expect(ayrim!.enMetin.toLowerCase()).toContain('current');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-7 — SAYI METNE ÇİVİLENMEZ', () => {
    it('hiçbir oyuncu metninde ÇIPLAK RAKAM yok', () => {
      const rakamli = oyuncuMetinleri().filter((m) => /[0-9]/.test(m));
      expect(rakamli).toEqual([]);
      expect(oyuncuMetinleri().length).toBeGreaterThan(20); // vakum kapısı
    });

    it('sayı taşıyan her cümle bir YER TUTUCU taşır', () => {
      const sayiliHaller = ['SIRA_VE_SKOR', 'USTUNDEKI_INSAN', 'RAKIP',
        'ODUL_MESAFESI', 'ODUL_TIK_MESAFESI'];
      for (const hal of sayiliHaller) {
        const c = MESAFE_GRAMERI.find((g) => g.hal === hal);
        expect(`${hal}:${/%[d@]/.test(c?.enMetin ?? '')}`).toBe(`${hal}:true`);
        expect(`${hal}:${/%[d@]/.test(c?.trMetin ?? '')}`).toBe(`${hal}:true`);
      }
    });

    it('ödül konfigürasyonu bildirimle BİREBİR — hangi tahta öder', () => {
      const seed = JSON.parse(oku(ODUL_CIZGISI_KAYNAGI.dosya)) as Array<{
        leaderboardId: string;
      }>;
      const seedTahtalari = [...new Set(seed.map((c) => c.leaderboardId))].sort();
      expect(seedTahtalari).toEqual([...ODUL_CIZGISI_KAYNAGI.beklenenTahtalar].sort());

      for (const k of KULVARLAR) {
        expect(`${k.slug}:${k.odulKonfigu}`).toBe(
          `${k.slug}:${seedTahtalari.includes(k.slug)}`,
        );
      }
    });

    it('ödülsüz tahta ödül VAAT ETMEZ ama sessiz de kalmaz', () => {
      const odulsuz = KULVARLAR.filter((k) => k.durum === 'CANLI' && !k.odulKonfigu);
      expect(odulsuz.length).toBeGreaterThanOrEqual(1);
      expect(odulsuz.every((k) => !k.katmanlar.includes('ODUL'))).toBe(true);
      expect(MESAFE_GRAMERI.some((g) => g.hal === 'ODUL_YOK')).toBe(true);
      expect(METINLER.some((m) => m.kimlik === 'odulsuz-tahta-cumlesi')).toBe(true);
    });

    it('ödül önizleme ucu CANLI ve catch-all\'dan ÖNCE kayıtlı', () => {
      const rota = yorumsuz(oku('src/features/leaderboard/leaderboard.route.ts'));
      const onizleme = rota.indexOf("'/rewards/preview'");
      expect(onizleme).toBeGreaterThan(-1);
      const catchAll = rota.search(/router\.get\(\s*'\/:/);
      if (catchAll > -1) expect(onizleme).toBeLessThan(catchAll);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-8 — SATILMAZ · SIFIRLANMAZ', () => {
    it('SKU şekli YOK: satış · hızlandırıcı · para ile kısaltma', () => {
      expect(SATIS_KAPISI.satilir).toBe(false);
      expect(SATIS_KAPISI.hizlandiriciKodu).toBeNull();
      expect(SATIS_KAPISI.parayaKisalir).toBe(false);
    });

    it('kazanılan iz SIFIRLANAMAZ — ve dayanağı kodda', () => {
      expect(SATIS_KAPISI.sifirlanabilir).toBe(false);
      const defter = yorumsuz(oku(SATIS_KAPISI.monotoniklikDosyasi));
      expect(defter).toContain(SATIS_KAPISI.monotoniklikSembolu);
      expect(defter).toMatch(/ON CONFLICT/);
    });

    it('hiçbir oyuncu metni bir ITEM KODU taşımaz (musluk açmaz)', () => {
      const kodGibi = oyuncuMetinleri().filter((m) => /\b[A-Z]{2,}_[A-Z_]{2,}\b/.test(m));
      expect(kodGibi).toEqual([]);
    });

    it('ALMADIKLARIMIZ dolu ve her biri GEREKÇELİ', () => {
      expect(ALMADIKLARIMIZ.length).toBeGreaterThanOrEqual(3);
      const gerekcesiz = ALMADIKLARIMIZ.filter(
        (a) => a.alindi !== false || !a.mekanizma || a.sebep.length < 40,
      );
      expect(gerekcesiz.map((a) => a.kimlik)).toEqual([]);
    });

    it('sıfırlama ve telafi AYRI AYRI reddedilmiş', () => {
      const kimlikler = ALMADIKLARIMIZ.map((a) => a.kimlik);
      expect(kimlikler).toContain('sifirlama-meydan-okumasi');
      expect(kimlikler).toContain('kayip-telafisi');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-9 — HAREKET DÜRÜST', () => {
    it('her hareket kalemi Reduce Motion hâli + yaşam döngüsü bildirir', () => {
      expect(HAREKET.length).toBeGreaterThanOrEqual(3);
      const eksik = HAREKET.filter(
        (h) => !h.reduceMotion || h.reduceMotion.length < 10 || !h.yasamDongusu,
      );
      expect(eksik.map((h) => h.kimlik)).toEqual([]);
    });

    it('sonsuz döngü YOK — durdurma sözü verilemeyen hareket eklenmez', () => {
      expect(HAREKET.filter((h) => h.sonsuzDongu).map((h) => h.kimlik)).toEqual([]);
    });

    it('ölçüsüz maliyet ya PARK edilir ya "yeni maliyet sınıfı değil" damgası taşır', () => {
      const kacak = HAREKET.filter(
        (h) =>
          h.durum === 'CANLI' &&
          h.kareButcesiMs === null &&
          !h.dayanak.includes('YENİ MALİYET SINIFI DEĞİL'),
      );
      expect(kacak.map((h) => h.kimlik)).toEqual([]);
    });

    it('PARK edilen kalemin bütçesi NULL ve sebebi YAZILI', () => {
      const parklar = HAREKET.filter((h) => h.durum === 'PARK-OLCUM');
      expect(parklar.length).toBeGreaterThanOrEqual(1); // vakum kapısı
      const sapan = parklar.filter((h) => h.kareButcesiMs !== null || h.dayanak.length < 60);
      expect(sapan.map((h) => h.kimlik)).toEqual([]);
    });

    it('bildirim doğrudan `withAnimation` YAZMAZ — yalnız yasağı ADLANDIRIR', () => {
      const kaynak = yorumsuz(oku(BILDIRIM));
      const sayi = (kaynak.match(/withAnimation\(/g) ?? []).length;
      expect(sayi).toBe(1); // tek geçiş: YASAK_HAREKET_CAGRISI sabitinin kendisi
      expect(YASAK_HAREKET_CAGRISI).toContain('easeInOut');
      expect(kaynak).toContain('YASAK_HAREKET_CAGRISI');
    });

    it('hareket süreleri ELLE yazılmaz — RDL token\'ı ya da hiç', () => {
      const elleSure = HAREKET.filter(
        (h) => h.rdlToken !== null && /\d|duration/.test(h.rdlToken),
      );
      expect(elleSure.map((h) => h.kimlik)).toEqual([]);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-10 — YASAK DİL', () => {
    const tara = (sozluk: readonly string[]) => {
      const yakalanan: string[] = [];
      for (const metin of oyuncuMetinleri()) {
        const kucuk = metin.toLocaleLowerCase('tr-TR');
        for (const y of sozluk) {
          if (kucuk.includes(y.toLocaleLowerCase('tr-TR'))) yakalanan.push(`${y} ⟶ ${metin}`);
        }
      }
      return yakalanan;
    };

    it('tarama kapsamı dolu — boş liste yeşil vermez', () => {
      expect(oyuncuMetinleri().length).toBeGreaterThan(20);
      expect(YASAK_ACILIYET.length + YASAK_SATIS.length).toBeGreaterThan(10);
      // KONTROL: bilinen bir ihlal gerçekten yakalanıyor mu (vakum kapısı).
      const sahte = 'LAST CHANCE — buy now and boost your rank';
      const kucuk = sahte.toLocaleLowerCase('tr-TR');
      expect(YASAK_ACILIYET.some((y) => kucuk.includes(y))).toBe(true);
      expect(YASAK_SATIS.some((y) => kucuk.includes(y))).toBe(true);
    });

    it('geri sayım / son şans / kota dili yok', () => {
      expect(tara(YASAK_ACILIYET)).toEqual([]);
    });

    it('sakinleştirme dili yok — zorluk bir bedel değil MÜLKİYET KANITI', () => {
      expect(tara(YASAK_SAKINLESTIRME)).toEqual([]);
    });

    it('sahte kalabalık dili yok', () => {
      expect(tara(YASAK_SAHTE_KALABALIK)).toEqual([]);
    });

    it('satış dili yok — bu salonda satılan bir şey yok', () => {
      expect(tara(YASAK_SATIS)).toEqual([]);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-11 — YOKLUK ÖLÇÜLDÜĞÜ KADAR', () => {
    it('metin ölçülenden FAZLA yokluk iddia etmez', () => {
      const asiri: string[] = [];
      for (const metin of oyuncuMetinleri()) {
        const kucuk = metin.toLocaleLowerCase('tr-TR');
        for (const y of YASAK_ASIRI_IDDIA) {
          if (kucuk.includes(y.toLocaleLowerCase('tr-TR'))) asiri.push(`${y} ⟶ ${metin}`);
        }
      }
      expect(asiri).toEqual([]);
    });

    it('liste süzgeci kulvar kulvar ÖLÇÜLDÜ — varsayılmadı', () => {
      const kaynak = yorumsuz(oku(TAHTA_SERVISI));
      const listeAdlari: Record<string, string> = {
        lfa: 'getLfaLeaderboard',
        market: 'getMarketLeaderboard',
      };
      for (const [slug, fn] of Object.entries(listeAdlari)) {
        const g = govde(kaynak, new RegExp(`const ${fn} = async`));
        expect(`${slug}:${g.length > 200}`).toBe(`${slug}:true`); // vakum kapısı
        const suzuyor = g.includes(SISTEM_AKTORU_MUHRU.listeSuzgeciSembolu);
        const bildirilen = KULVARLAR.find((k) => k.slug === slug)!.listeBotSuzer;
        expect(`${slug}:${bildirilen}`).toBe(`${slug}:${suzuyor}`);
      }
    });

    it('SIRA ve ÜSTÜNDEKİ seçimi sistem aktörünü GERÇEKTEN süzüyor', () => {
      const kaynak = yorumsuz(oku(SISTEM_AKTORU_MUHRU.siraSuzgeciDosyasi));
      const g = govde(kaynak, /async function ustumdekilerWhere\s*\(/);
      expect(g.length).toBeGreaterThan(100);
      expect(g).toContain(SISTEM_AKTORU_MUHRU.siraSuzgeciSembolu);
      expect(g).toMatch(/notIn/);
    });

    it('mühür bayrağı gerçekten bir FAZ BAYRAĞI — hayali bir kapı değil', () => {
      const bayraklar = oku(KARANLIK_KANITI.dosya);
      expect(bayraklar).toContain(`key: '${SISTEM_AKTORU_MUHRU.bayrak}'`);
      expect(SISTEM_AKTORU_MUHRU.dogrulanmisYokluklar.length).toBe(3);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('UX — yüzey, dokunuş, erişilebilirlik', () => {
    it('her yüzey 44pt hedef alanı ve DÜĞME rolü bildirir', () => {
      expect(YUZEYLER.length).toBeGreaterThanOrEqual(2);
      const sapan = YUZEYLER.filter(
        (y) => y.hedefAlanPt < 44 || y.voiceOverRolu !== 'button',
      );
      expect(sapan.map((y) => y.kimlik)).toEqual([]);
    });

    it('her yüzey en fazla İKİ dokunuşta ve BOŞ DURUMU tanımlı', () => {
      const kimlikler = new Set(METINLER.map((m) => m.kimlik));
      for (const y of YUZEYLER) {
        expect(`${y.kimlik}:${y.dokunus <= 2}`).toBe(`${y.kimlik}:true`);
        expect(`${y.kimlik}:${kimlikler.has(y.bosDurumKimligi)}`).toBe(`${y.kimlik}:true`);
      }
    });

    it('her CANLI kulvarın "tahtaya nasıl girilir" kapısı var', () => {
      const canli = KULVARLAR.filter((k) => k.durum === 'CANLI').map((k) => k.slug).sort();
      const kapilar = TAHTAYA_GIRIS.map((t) => t.slug).sort();
      expect(kapilar).toEqual(canli);
    });

    it('TR paritesi var — yalnız [K-BLOK] mantralar çevrilmez', () => {
      const cevrilmeyen = METINLER.filter((m) => m.trMetin === null).map((m) => m.kimlik);
      expect(cevrilmeyen.sort()).toEqual(['mantra', 'mantra-kazanim-tarifi']);
    });
  });
});
