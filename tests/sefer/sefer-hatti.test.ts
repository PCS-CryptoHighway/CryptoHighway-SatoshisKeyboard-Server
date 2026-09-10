/**
 * SEFER HATTI NÖBETİ — "THE OUTBOUND" (2026-09-10)
 *
 * Bu hat OYNANMAYAN VARLIĞI ekonomiye sokar ve tam da bu yüzden sömürüye
 * açıktır: süre satılabilir, tavan satılabilir, satın alınmış parça sessizce
 * gelir üretebilir. Aşağıdaki on yasa o kapıları çiviler.
 *
 * ═══ YASALAR ════════════════════════════════════════════════════════════════
 *  S1   KANALSIZ İÇERİK YOK — her içerik parçası CANLI bir kazanım kanalı adı
 *       taşır; kanal alanı boş olan parça üretilmiş sayılmaz.
 *  S1b  KARANLIK KANALA YASLANMA YOK — bayrak arkasında doğan sistemlerin adı
 *       (SEASON/VIP/EVENTS/FIGHTARENA/CLASH/QUESTS) kanal olarak kullanılamaz.
 *  S2   YALNIZ KAZANILMIŞ PARÇA SEFERE GİRER — kapı `kazanim.ts#kazanilmisMi`
 *       tek kaynağını çağırır, sözlük dışı iz FAIL-CLOSED reddedilir.
 *  S3   SÜRE SATILMAZ — kalibrasyon sayacını yalnız ZİNCİR ilerletir; GOLD,
 *       nakit ve beklemek ilerletmez.
 *  S3b  MEKANİKTE FİYAT YOK — içerik sözlüğünde GOLD/nakit/hızlandırma alanı
 *       ya da kelimesi geçmez.
 *  S4   TAVAN BÜYÜMEZ — `SEFER_TAVAN_SAAT` = `MAX_OFFLINE_HOURS` (12) ve en
 *       uzun pencere onu aşmaz.
 *  S4b  KADEME EŞİKLERİ REFINEMENT İLE AYNI — 10 / 1010 / 11010 iki kaynakta
 *       DEĞERLE bağlanır.
 *  S5   LFA PASİFİ DONUK — `tycoon.service.ts` sayıları ve formülü yerinde
 *       durur; sefer modülleri o dosyayı import ETMEZ.
 *  S6   TEK YUVARLAMA / TAM SAYI — getiri tam sayıdır, çarpanlar yüz tabanlıdır,
 *       `Math.floor` yalnız bir kez ve en sonda çağrılır.
 *  S6b  ARA ÇARPIM GÜVENLİ — en büyük ara çarpım `MAX_SAFE_INTEGER` altında.
 *  S7   KAZANILAN ≠ SATIN ALINAN GÖRSEL DİLİ — `brandGold` yalnız `EARNED_*`.
 *  S8   SAHTE ACİLİYET YOK — oyuncuya görünen hiçbir metin geri sayım / "son
 *       şans" sözlüğünden kelime taşımaz.
 *  S9   GETİRİ ÜÇ KAZANILMIŞ GİRDİDEN TÜRER — kırılım toplamı yeniden üretir ve
 *       üç girdinin HER BİRİ toplamı gerçekten hareket ettirir.
 *  S10  EN KANONİK + TR PARİTE — görünen her adın TR karşılığı vardır ve
 *       yer tutucular ({saat} gibi) iki dilde birebir aynıdır.
 *
 * ⚠ KAPSAM DÜRÜSTLÜĞÜ: S8'in taradığı küme ELLE YAZILMAZ — içerik nesnelerinin
 *   TEKNİK OLMAYAN tüm string alanları taranır (`kod`/`kanal`/`kanalKaniti`
 *   dışında kalan her şey). Yeni bir görünen alan eklendiğinde kapsam
 *   kendiliğinden büyür ([[feedback_hatirlamak_mekanizma_degil]]: kapsamı elle
 *   yazma, desenden türet). `KOPYALANMAYANLAR` bilerek DIŞARIDADIR: o bir
 *   doktrin defteridir, oyuncuya gösterilmez ve referansın ALMADIĞIMIZ dilini
 *   (ör. "kaybediyorsun") tarif edebilmek zorundadır.
 */
import * as fs from 'fs';
import * as path from 'path';

import {
  CANLI_KANALLAR,
  KALIBRASYON_BASAMAKLARI,
  KARANLIK_KANALLAR,
  KOPYALANMAYANLAR,
  SEFER_KIMLIK,
  SEFER_METINLERI,
  SEFER_PENCERELERI,
  SEFER_SLOTLARI,
} from '../../src/features/sefer/sefer.icerik';
import {
  KADEME_ESIKLERI,
  SEFER_TAVAN_SAAT,
  acikPencereler,
  donduMu,
  donusZamani,
  enBuyukAraCarpim,
  kademeAdi,
  kademeYuzu,
  kalibrasyonTamamMi,
  rozetTokeni,
  sayaciIlerletirMi,
  seferEUygunMu,
  seferGetirisi,
  seriYuzu,
  siralamaYuzu,
  slotSayisi,
  temelSaatlik,
} from '../../src/features/sefer/sefer.hesap';

const KOK = path.resolve(__dirname, '../..');
const oku = (rel: string) => fs.readFileSync(path.join(KOK, rel), 'utf8');

/** Teknik alanlar — oyuncu bunları GÖRMEZ, S8 taramasının dışındadır. */
const TEKNIK_ALANLAR = new Set(['kod', 'kanal', 'kanalKaniti']);

/** Oyuncuya görünen tüm metinler — kapsam desenden türetilir, elle değil. */
function gorunenMetinler(): string[] {
  const nesneler: Record<string, unknown>[] = [
    SEFER_KIMLIK as unknown as Record<string, unknown>,
    SEFER_METINLERI as unknown as Record<string, unknown>,
    ...(SEFER_PENCERELERI as unknown as Record<string, unknown>[]),
    ...(KALIBRASYON_BASAMAKLARI as unknown as Record<string, unknown>[]),
    ...(SEFER_SLOTLARI as unknown as Record<string, unknown>[]),
  ];
  const cikti: string[] = [];
  for (const n of nesneler) {
    for (const [k, v] of Object.entries(n)) {
      if (TEKNIK_ALANLAR.has(k)) continue;
      if (typeof v === 'string') cikti.push(v);
    }
  }
  return cikti;
}

describe('SEFER HATTI — içerik ve kural nöbeti', () => {
  // ── S1 ───────────────────────────────────────────────────────────────────
  describe('S1 · kanalsız içerik yok', () => {
    const parcalar = [...SEFER_PENCERELERI, ...KALIBRASYON_BASAMAKLARI, ...SEFER_SLOTLARI];

    it('her içerik parçası dolu bir kanal taşır', () => {
      expect(parcalar.length).toBeGreaterThanOrEqual(10);
      for (const p of parcalar) {
        expect(typeof p.kanal).toBe('string');
        expect(p.kanal.length).toBeGreaterThan(0);
        expect(CANLI_KANALLAR).toContain(p.kanal);
      }
    });

    it('her kanal iddiası koddaki bir sembole çapalıdır (satır numarasına değil)', () => {
      for (const p of parcalar) {
        expect(p.kanalKaniti.trim().length).toBeGreaterThan(10);
        // Satır numarası çürür — sembol çapası istenir.
        expect(p.kanalKaniti).not.toMatch(/:\d+\b/);
      }
    });

    // S1b
    it('hiçbir parça KARANLIK (bayrak arkası) bir kanala yaslanmaz', () => {
      for (const p of parcalar) {
        expect(KARANLIK_KANALLAR).not.toContain(p.kanal as unknown as string);
      }
      for (const k of CANLI_KANALLAR) {
        expect(KARANLIK_KANALLAR).not.toContain(k as unknown as string);
      }
    });
  });

  // ── S2 ───────────────────────────────────────────────────────────────────
  describe('S2 · yalnız kazanılmış parça sefere girer', () => {
    it('EARNED_* geçer', () => {
      expect(seferEUygunMu('EARNED_DROP')).toBe(true);
      expect(seferEUygunMu('EARNED_RANK')).toBe(true);
      expect(seferEUygunMu('EARNED_EVENT')).toBe(true);
    });

    it('satın alınmış / hediye edilmiş iz GEÇMEZ', () => {
      expect(seferEUygunMu('PURCHASED_CASH')).toBe(false);
      expect(seferEUygunMu('PURCHASED_GOLD')).toBe(false);
      expect(seferEUygunMu('GRANT_SUB')).toBe(false);
    });

    it('bilinmeyen / boş iz FAIL-CLOSED reddedilir', () => {
      expect(seferEUygunMu('UNKNOWN')).toBe(false);
      expect(seferEUygunMu('')).toBe(false);
      expect(seferEUygunMu('EARNED')).toBe(false); // alt çizgisiz taklit
      expect(seferEUygunMu('NOT_EARNED_DROP')).toBe(false);
    });

    it('kapı kendi sözlüğünü yazmaz — kazanim.ts tek kaynağını çağırır', () => {
      const src = oku('src/features/sefer/sefer.hesap.ts');
      expect(src).toContain("from '../user/item/kazanim'");
      // İkinci bir EARNED listesi elle yazılmış olsaydı kural iki yerde dururdu.
      expect(src).not.toMatch(/EARNED_(DROP|RANK|EVENT)/);
    });
  });

  // ── S3 ───────────────────────────────────────────────────────────────────
  describe('S3 · süre satılmaz', () => {
    it('kalibrasyon sayacını YALNIZ zincir ilerletir', () => {
      expect(sayaciIlerletirMi('ZINCIR')).toBe(true);
      expect(sayaciIlerletirMi('GOLD')).toBe(false);
      expect(sayaciIlerletirMi('CASH')).toBe(false);
      expect(sayaciIlerletirMi('BEKLEME')).toBe(false);
    });

    it('sayaç bir ZAMANLAYICI değildir — hedef zincir sayısıdır, süre değil', () => {
      for (const b of KALIBRASYON_BASAMAKLARI) {
        expect(Number.isInteger(b.zincirHedefi)).toBe(true);
        expect(b.zincirHedefi).toBeGreaterThanOrEqual(0);
      }
      expect(kalibrasyonTamamMi(49, 1)).toBe(false);
      expect(kalibrasyonTamamMi(50, 1)).toBe(true);
      expect(kalibrasyonTamamMi(399, 3)).toBe(false);
      expect(kalibrasyonTamamMi(400, 3)).toBe(true);
    });

    // S3b
    it('içerik sözlüğünde fiyat/hızlandırma yüzeyi YOKTUR', () => {
      const src = oku('src/features/sefer/sefer.icerik.ts');
      const govde = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      for (const yasak of [
        'priceGold',
        'priceUsd',
        'productId',
        'speedUp',
        'hizlandir',
        'instantFinish',
        'slotFiyat',
      ]) {
        expect(govde).not.toContain(yasak);
      }
      // Bedel YALNIZ P1X ile ödenir (emek parası) — GOLD alanı doğmamalı.
      expect(govde).not.toMatch(/bedelGold|goldMaliyet/);
      for (const b of KALIBRASYON_BASAMAKLARI) {
        expect(Number.isInteger(b.bedelP1x)).toBe(true);
      }
    });
  });

  // ── S4 ───────────────────────────────────────────────────────────────────
  describe('S4 · tavan büyümez, oran kazanımla yükselir', () => {
    it('SEFER_TAVAN_SAAT, tycoon MAX_OFFLINE_HOURS ile AYNI sayıdır', () => {
      const tycoon = oku('src/features/v3-tycoon/tycoon.service.ts');
      const m = tycoon.match(/const MAX_OFFLINE_HOURS = (\d+);/);
      expect(m).not.toBeNull();
      const maxOfflineHours = Number(m![1]);
      expect(maxOfflineHours).toBe(12);
      expect(SEFER_TAVAN_SAAT).toBe(maxOfflineHours);
    });

    it('en uzun pencere tavanı aşmaz ve pencereler seri ile açılır', () => {
      const enUzun = Math.max(...SEFER_PENCERELERI.map(p => p.saat));
      expect(enUzun).toBe(SEFER_TAVAN_SAAT);
      expect(acikPencereler(0)).toEqual([]);
      expect(acikPencereler(1)).toEqual([4]);
      expect(acikPencereler(3)).toEqual([4, 8]);
      expect(acikPencereler(7)).toEqual([4, 8, 12]);
      expect(acikPencereler(9999)).toEqual([4, 8, 12]);
    });

    it('oran YÜKSELİR: kalibrasyon basamakları artan ve sonlu', () => {
      const oranlar = KALIBRASYON_BASAMAKLARI.map(k => k.saatlikP1x);
      for (let i = 1; i < oranlar.length; i++) {
        expect(oranlar[i]).toBeGreaterThan(oranlar[i - 1]);
      }
      // Sefer TABANI pasifin saatlik oranını (1.5M) AŞMAZ: sefer pasifin
      // yerine geçmez, üstüne gelir.
      const tycoon = oku('src/features/v3-tycoon/tycoon.service.ts');
      const p = tycoon.match(/const P1X_PER_HOUR = ([\d_]+);/);
      expect(p).not.toBeNull();
      const pasifSaatlik = Number(p![1].replace(/_/g, ''));
      expect(pasifSaatlik).toBe(1_500_000);
      expect(Math.max(...oranlar)).toBeLessThan(pasifSaatlik);
    });

    // S4b
    it('kademe eşikleri refinement kaynağıyla DEĞERLE bağlıdır', () => {
      const ref = oku('src/features/refinement/refinement.service.ts');
      const std = ref.match(/export const STANDARD_MAX = (\d+);/);
      const par = ref.match(/export const PARAGON_MAX = (\d+);/);
      const anc = ref.match(/const ANCIENT_MAX = (\d+);/);
      expect(std).not.toBeNull();
      expect(par).not.toBeNull();
      expect(anc).not.toBeNull();
      expect(KADEME_ESIKLERI.STANDARD_MAX).toBe(Number(std![1]));
      expect(KADEME_ESIKLERI.PARAGON_MAX).toBe(Number(par![1]));
      expect(KADEME_ESIKLERI.ANCIENT_MAX).toBe(Number(anc![1]));
    });

    it('kademe adları sınırlarda doğru taraftadır', () => {
      expect(kademeAdi(9)).toBe('STANDARD');
      expect(kademeAdi(10)).toBe('PARAGON');
      expect(kademeAdi(1009)).toBe('PARAGON');
      expect(kademeAdi(1010)).toBe('ANCIENT');
      expect(kademeAdi(11009)).toBe('ANCIENT');
      expect(kademeAdi(11010)).toBe('PRIMAL_ANCIENT');
    });
  });

  // ── S5 ───────────────────────────────────────────────────────────────────
  describe('S5 · LFA pasifi DONUK — sefer etrafına kurulur, içine değil', () => {
    it('tycoon formülü ve sayıları yerinde durur', () => {
      const tycoon = oku('src/features/v3-tycoon/tycoon.service.ts');
      expect(tycoon).toContain('const MAX_OFFLINE_HOURS = 12;');
      expect(tycoon).toContain('const P1X_PER_HOUR = 1_500_000;');
      expect(tycoon).toContain('Math.floor(offlineHours * P1X_PER_HOUR)');
      expect(tycoon).toContain('export const hesaplaBirikim');
    });

    it('sefer modülleri tycoon/pasif hattını IMPORT ETMEZ', () => {
      for (const rel of ['src/features/sefer/sefer.icerik.ts', 'src/features/sefer/sefer.hesap.ts']) {
        const src = oku(rel);
        const importlar = src.match(/^import .*$/gm) ?? [];
        for (const satir of importlar) {
          expect(satir).not.toMatch(/v3-tycoon|tycoon\.service/);
        }
      }
    });
  });

  // ── S6 ───────────────────────────────────────────────────────────────────
  describe('S6 · tek yuvarlama, tam sayı aritmetiği', () => {
    it('getiri tam sayıdır ve çarpanlar yüz tabanlıdır', () => {
      const k = seferGetirisi({
        saat: 12,
        itemLevel: 11010,
        siralama: 1,
        seriGun: 20,
        kalibrasyonBasamagi: 3,
      });
      expect(Number.isInteger(k.toplamP1x)).toBe(true);
      expect(k.kademeYuz).toBe(500);
      expect(k.seriYuz).toBe(300);
      expect(k.siralamaYuz).toBe(300);
      // 500.000 × 12 × 5,00 × 3,00 × 3,00
      expect(k.toplamP1x).toBe(270_000_000);
    });

    it('Math.floor hesap yolunda YALNIZ BİR KEZ geçer', () => {
      const src = oku('src/features/sefer/sefer.hesap.ts');
      const govde = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      const floorlar = govde.match(/Math\.floor/g) ?? [];
      expect(floorlar.length).toBe(1);
      // Ondalık çarpan yasak: yüz tabanlı tam sayı kullanılır.
      expect(govde).not.toMatch(/return \d+\.\d+;/);
    });

    it('taban değerlerin hepsi tam sayı', () => {
      for (const b of KALIBRASYON_BASAMAKLARI) {
        expect(Number.isInteger(b.saatlikP1x)).toBe(true);
        expect(Number.isInteger(temelSaatlik(b.basamak))).toBe(true);
      }
    });

    // S6b
    it('en büyük ara çarpım MAX_SAFE_INTEGER altında kalır', () => {
      const ara = enBuyukAraCarpim();
      expect(ara).toBeLessThan(Number.MAX_SAFE_INTEGER);
      expect(Number.isSafeInteger(ara)).toBe(true);
    });
  });

  // ── S7 ───────────────────────────────────────────────────────────────────
  describe('S7 · kazanılan ile satın alınan aynı görsel dili paylaşmaz', () => {
    it('brandGold YALNIZ kazanılmışa gider', () => {
      expect(rozetTokeni('EARNED_DROP')).toBe('brandGold');
      expect(rozetTokeni('EARNED_RANK')).toBe('brandGold');
      expect(rozetTokeni('PURCHASED_CASH')).toBe('brandMuted');
      expect(rozetTokeni('PURCHASED_GOLD')).toBe('brandMuted');
      expect(rozetTokeni('GRANT_SUB')).toBe('brandMuted');
      expect(rozetTokeni('UNKNOWN')).toBe('brandMuted');
    });

    it('rozet kapısı ile sefer kapısı AYNI cevabı verir', () => {
      for (const iz of [
        'EARNED_DROP',
        'EARNED_RANK',
        'EARNED_EVENT',
        'PURCHASED_CASH',
        'PURCHASED_GOLD',
        'GRANT_SUB',
        'UNKNOWN',
        '',
      ]) {
        expect(rozetTokeni(iz) === 'brandGold').toBe(seferEUygunMu(iz));
      }
    });

    it('ret sebebi GİZLENMEZ — ekranda yazan bir cümlesi vardır', () => {
      expect(SEFER_METINLERI.satinAlinmisRetEn.length).toBeGreaterThan(20);
      expect(SEFER_METINLERI.satinAlinmisRetTr.length).toBeGreaterThan(20);
    });
  });

  // ── S8 ───────────────────────────────────────────────────────────────────
  describe('S8 · sahte aciliyet yok', () => {
    const YASAK = [
      'son şans',
      'last chance',
      'hurry',
      'acele',
      'kaçırma',
      'kaçırmadan',
      'expires',
      'expiring',
      'geri sayım',
      'countdown',
      'only today',
      'sadece bugün',
      'limited time',
      'sınırlı süre',
      'miss out',
      'tükeniyor',
      'act now',
    ];

    it('görünen metinlerin hiçbiri aciliyet sözlüğünden kelime taşımaz', () => {
      const metinler = gorunenMetinler();
      expect(metinler.length).toBeGreaterThan(25);
      for (const m of metinler) {
        const kucuk = m.toLocaleLowerCase('tr-TR');
        for (const y of YASAK) {
          expect(kucuk).not.toContain(y);
        }
      }
    });

    it('ekran KALAN SÜRE değil MUTLAK DÖNÜŞ SAATİ konuşur', () => {
      expect(SEFER_METINLERI.donusSaatiEn).toBe('BACK AT');
      const govde = oku('src/features/sefer/sefer.hesap.ts')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      // Geri sayım üreten bir alan/ fonksiyon doğmasın.
      expect(govde).not.toMatch(/kalanSaniye|kalanSure|countdown|tick/i);
      const t0 = new Date('2026-09-10T09:00:00.000Z');
      expect(donusZamani(t0, 12).toISOString()).toBe('2026-09-10T21:00:00.000Z');
      expect(donduMu(t0, 12, new Date('2026-09-10T20:59:59.000Z'))).toBe(false);
      expect(donduMu(t0, 12, new Date('2026-09-10T21:00:00.000Z'))).toBe(true);
    });
  });

  // ── S9 ───────────────────────────────────────────────────────────────────
  describe('S9 · getiri üç kazanılmış girdiden türer ve üçü de ekranda yazılır', () => {
    const taban = {
      saat: 12,
      itemLevel: 0,
      siralama: null as number | null,
      seriGun: 7,
      kalibrasyonBasamagi: 0,
    };

    it('kırılım toplamı yeniden üretir (ekran uydurma sayı basmaz)', () => {
      const k = seferGetirisi({ ...taban, itemLevel: 1010, siralama: 4, seriGun: 10 });
      const yeniden = Math.floor(
        (k.temelSaatlikP1x * k.saat * k.kademeYuz * k.seriYuz * k.siralamaYuz) / 1_000_000,
      );
      expect(k.toplamP1x).toBe(yeniden);
    });

    it('KADEME girdisi toplamı gerçekten hareket ettirir', () => {
      const std = seferGetirisi({ ...taban, itemLevel: 0 }).toplamP1x;
      const par = seferGetirisi({ ...taban, itemLevel: 10 }).toplamP1x;
      const anc = seferGetirisi({ ...taban, itemLevel: 1010 }).toplamP1x;
      const pri = seferGetirisi({ ...taban, itemLevel: 11010 }).toplamP1x;
      expect(par).toBeGreaterThan(std);
      expect(anc).toBeGreaterThan(par);
      expect(pri).toBeGreaterThan(anc);
    });

    it('SERİ girdisi toplamı gerçekten hareket ettirir (ve 20. günde tavanlanır)', () => {
      const g7 = seferGetirisi({ ...taban, seriGun: 7 }).toplamP1x;
      const g14 = seferGetirisi({ ...taban, seriGun: 14 }).toplamP1x;
      const g20 = seferGetirisi({ ...taban, seriGun: 20 }).toplamP1x;
      const g99 = seferGetirisi({ ...taban, seriGun: 99 }).toplamP1x;
      expect(g14).toBeGreaterThan(g7);
      expect(g20).toBeGreaterThan(g14);
      expect(g99).toBe(g20);
      expect(seriYuzu(0)).toBe(100);
      expect(seriYuzu(20)).toBe(300);
      expect(seriYuzu(640)).toBe(300);
    });

    it('SIRALAMA girdisi toplamı gerçekten hareket ettirir (dilimler ödül tablosuyla aynı)', () => {
      const sirasiz = seferGetirisi({ ...taban, siralama: null }).toplamP1x;
      const yuz = seferGetirisi({ ...taban, siralama: 100 }).toplamP1x;
      const yirmiBes = seferGetirisi({ ...taban, siralama: 25 }).toplamP1x;
      const on = seferGetirisi({ ...taban, siralama: 10 }).toplamP1x;
      const uc = seferGetirisi({ ...taban, siralama: 3 }).toplamP1x;
      const bir = seferGetirisi({ ...taban, siralama: 1 }).toplamP1x;
      expect(yuz).toBeGreaterThan(sirasiz);
      expect(yirmiBes).toBeGreaterThan(yuz);
      expect(on).toBeGreaterThan(yirmiBes);
      expect(uc).toBeGreaterThan(on);
      expect(bir).toBeGreaterThan(uc);
      // Dilim kesikleri REWARD_TABLE ile aynı yerde.
      expect(siralamaYuzu(101)).toBe(siralamaYuzu(null));
      expect(siralamaYuzu(26)).toBeLessThan(siralamaYuzu(25));
      expect(siralamaYuzu(11)).toBeLessThan(siralamaYuzu(10));
      expect(siralamaYuzu(4)).toBeLessThan(siralamaYuzu(3));
      expect(siralamaYuzu(2)).toBeLessThan(siralamaYuzu(1));
    });

    it('KALİBRASYON basamağı yalnız kendi katmanının oranını yükseltir', () => {
      const k0 = seferGetirisi({ ...taban, kalibrasyonBasamagi: 0 }).toplamP1x;
      const k3 = seferGetirisi({ ...taban, kalibrasyonBasamagi: 3 }).toplamP1x;
      expect(k3).toBeGreaterThan(k0);
      expect(temelSaatlik(0)).toBe(250_000);
      expect(temelSaatlik(3)).toBe(500_000);
    });

    it('kapalı pencere ve geçersiz girdi FAIL-CLOSED patlar', () => {
      expect(() => seferGetirisi({ ...taban, saat: 12, seriGun: 1 })).toThrow();
      expect(() => seferGetirisi({ ...taban, saat: 13 })).toThrow();
      expect(() => seferGetirisi({ ...taban, saat: 0 })).toThrow();
      expect(() => seferGetirisi({ ...taban, itemLevel: -1 })).toThrow();
      expect(() => seferGetirisi({ ...taban, siralama: 0 })).toThrow();
      expect(() => seferGetirisi({ ...taban, kalibrasyonBasamagi: 9 })).toThrow();
    });

    it('slotların üçü de KAZANIMLA açılır, satın alınmaz', () => {
      expect(slotSayisi({ seriGun: 0, enIyiSiralama: null, kalibrasyonBasamagi: 0 })).toBe(0);
      expect(slotSayisi({ seriGun: 1, enIyiSiralama: null, kalibrasyonBasamagi: 0 })).toBe(1);
      expect(slotSayisi({ seriGun: 1, enIyiSiralama: 25, kalibrasyonBasamagi: 0 })).toBe(2);
      expect(slotSayisi({ seriGun: 1, enIyiSiralama: 26, kalibrasyonBasamagi: 0 })).toBe(1);
      expect(slotSayisi({ seriGun: 1, enIyiSiralama: 1, kalibrasyonBasamagi: 2 })).toBe(3);
      expect(SEFER_SLOTLARI.length).toBe(3);
    });

    it('en yüksek getiri bile bir 12 saatlik pasif hasadın 15 katını aşmaz', () => {
      const enYuksek = seferGetirisi({
        saat: 12,
        itemLevel: 11010,
        siralama: 1,
        seriGun: 20,
        kalibrasyonBasamagi: 3,
      }).toplamP1x;
      const pasif12Saat = 12 * 1_500_000;
      expect(enYuksek).toBeLessThanOrEqual(pasif12Saat * 15);
      // Ve o tavan yalnız ÜÇ kanıtı birden taşıyana açılır.
      expect(kademeYuzu(11010)).toBe(500);
    });
  });

  // ── S10 ──────────────────────────────────────────────────────────────────
  describe('S10 · EN kanonik + TR parite', () => {
    it('görünen her adın TR karşılığı vardır ve EN ile aynı değildir', () => {
      const parcalar = [...SEFER_PENCERELERI, ...KALIBRASYON_BASAMAKLARI, ...SEFER_SLOTLARI];
      for (const p of parcalar) {
        expect(p.en.trim().length).toBeGreaterThan(0);
        expect(p.tr.trim().length).toBeGreaterThan(0);
        expect(p.en).not.toBe(p.tr);
      }
      for (const p of SEFER_PENCERELERI) {
        expect(p.loreEn.trim().length).toBeGreaterThan(10);
        expect(p.loreTr.trim().length).toBeGreaterThan(10);
      }
      expect(SEFER_KIMLIK.en).not.toBe(SEFER_KIMLIK.tr);
    });

    it('metin sözlüğünde her EN anahtarının TR ikizi vardır', () => {
      const anahtarlar = Object.keys(SEFER_METINLERI);
      const enler = anahtarlar.filter(k => k.endsWith('En'));
      expect(enler.length).toBeGreaterThanOrEqual(12);
      for (const k of enler) {
        expect(anahtarlar).toContain(`${k.slice(0, -2)}Tr`);
      }
    });

    it('yer tutucular iki dilde birebir aynıdır', () => {
      const yerTutucu = (s: string) => (s.match(/\{[a-zA-Z]+\}/g) ?? []).sort();
      const sozluk = SEFER_METINLERI as unknown as Record<string, string>;
      for (const k of Object.keys(sozluk).filter(x => x.endsWith('En'))) {
        const tr = sozluk[`${k.slice(0, -2)}Tr`];
        expect(yerTutucu(sozluk[k])).toEqual(yerTutucu(tr));
      }
      expect(yerTutucu(SEFER_METINLERI.donusAltEn)).toEqual(['{saat}']);
    });

    it('mantralar EN kalır (doktrin damgası)', () => {
      expect(SEFER_KIMLIK.mantra).toBe('It only pays while it is gone.');
      expect(SEFER_KIMLIK.kalibrasyonMantra).toContain('chains');
    });
  });

  // ── Kopyalanmayanlar defteri ─────────────────────────────────────────────
  describe('KOPYALANMAYANLAR · her üretim bir gerekçe taşır', () => {
    it('altı kalemin altısı da referanstaki hâli ve niye almadığımızı yazar', () => {
      expect(KOPYALANMAYANLAR.length).toBeGreaterThanOrEqual(6);
      for (const k of KOPYALANMAYANLAR) {
        expect(k.referanstakiHal.trim().length).toBeGreaterThan(20);
        expect(k.gerekce.trim().length).toBeGreaterThan(20);
      }
      const kodlar = KOPYALANMAYANLAR.map(k => k.kod);
      expect(kodlar).toContain('SURE_SATISI');
      expect(kodlar).toContain('TAVAN_SATISI');
      expect(kodlar).toContain('IP_ADLARI');
    });
  });
});
