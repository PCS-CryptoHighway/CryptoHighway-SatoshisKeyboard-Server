/**
 * ═══════════════════════════════════════════════════════════════════════════
 * KÜL RAFI NÖBETİ — sekiz yasa (2026-09-10)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Bu nöbet `src/content/kul-rafi/kul-rafi.icerik.ts` bildirimini çivileler.
 * Yasalar ADLIDIR; her biri kendi mutasyonuyla kırılır.
 *
 *  YASA-1  KANALSIZ İÇERİK YOK        her parça kapalı sözlükten bir kanal
 *                                     taşır VE o kanal repoda CANLI (tanım +
 *                                     çağrı + bayraksızlık ölçülür)
 *  YASA-2  KAZANILAN ≠ SATIN ALINAN   token kümeleri KESİŞMEZ; kazanım
 *                                     kanallı parça nötr token kullanamaz
 *  YASA-3  SİNK ÜCRETLİ MALA AKMAZ    kül hiçbir ücretli-ray itemCode'una
 *                                     çevrilmez (paket + abonelik taranır)
 *  YASA-4  SON KOPYA YAKILMAZ         satır ölürse gildedAt/masteryCount ölür
 *  YASA-5  İLAN EDİLMİŞ SABİT TABLO   tam · toplam · kesin artan · zar dili yok
 *  YASA-6  SAHTE ACİLİYET YOK         geri sayım/son şans/kota + sakinleştirme
 *  YASA-7  MUAFİYET TİPE YAZILIR      kod listesi YASAK · havuzda UYGULANIR (rol)
 *  YASA-8  PARK SEBEPSİZ OLMAZ        kapalı kapı gerekçesini YAZILI taşır
 *
 * ⚠ VARLIK SORGUSU KÖRDÜR ([[feedback_varlik_sorgusu_kordur]]): YASA-1
 *   "sembol dosyada geçiyor mu" DEMEZ. TANIM rolünü ayrı, ÇAĞRI rolünü ayrı
 *   sayar ve yorum satırlarını AYIKLAR ([[feedback_yorum_kodu_taklit_eder]]).
 */

import * as fs from 'fs';
import * as path from 'path';

import {
  KANALLAR,
  KANAL_KANITI,
  KAZANIM_TOKENLARI,
  SATIN_ALIM_TOKENLARI,
  KUL_TABLOSU,
  KADEMELER,
  KUL_ESIKLERI,
  UC_KAPI,
  YAKMA_KURALI,
  KUL_SINKI,
  MUAFIYET,
  METINLER,
  YASAK_ACILIYET,
  YASAK_ZAR,
  YASAK_SAKINLESTIRME,
  type KazanimKanali,
} from '../../src/content/kul-rafi/kul-rafi.icerik';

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
  for (const e of KUL_ESIKLERI) {
    cikti.push(e.ad, e.adTR, e.enMetin, e.trMetin);
  }
  for (const k of UC_KAPI) {
    cikti.push(k.ad, k.adTR, k.enMetin, k.trMetin);
  }
  return cikti;
}

// ═══════════════════════════════════════════════════════════════════════════
describe('KÜL RAFI NÖBETİ', () => {
  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-1 — KANALSIZ İÇERİK YOK', () => {
    it('her içerik parçası kapalı sözlükten bir kanal taşır', () => {
      expect(METINLER.length).toBeGreaterThan(0);
      const sozluk = new Set<KazanimKanali>(KANALLAR);
      const kanalsiz = METINLER.filter((m) => !m.kanal || !sozluk.has(m.kanal));
      expect(kanalsiz.map((m) => m.kimlik)).toEqual([]);
    });

    it('bildirilen kanal repoda CANLI — tanım rolü ölçülür', () => {
      const kaynak = yorumsuz(oku(KANAL_KANITI.dosya));
      const tanim = new RegExp(
        `(?:async\\s+)?function\\s+${KANAL_KANITI.tanimSembolu}\\s*\\(`,
      );
      expect(kaynak).toMatch(tanim);
    });

    it('bildirilen kanalın en az bir ÇAĞRISI var (varlık ≠ rol)', () => {
      const govde = yorumsuz(oku(KANAL_KANITI.dosya));
      const tumu = (
        govde.match(new RegExp(`${KANAL_KANITI.tanimSembolu}\\s*\\(`, 'g')) ?? []
      ).length;
      // tanımın kendisi bir çağrı DEĞİLDİR — düşülür
      expect(tumu - 1).toBeGreaterThanOrEqual(1);

      const cagriGovde = yorumsuz(oku(KANAL_KANITI.cagriDosyasi));
      expect(cagriGovde).toMatch(
        new RegExp(`${KANAL_KANITI.cagriSembolu}\\s*\\(\\s*userId`),
      );
    });

    it('kanal bayraksız bildirildiyse faz bayrağı listesinde LFA/DROP anahtarı YOKTUR', () => {
      if (KANAL_KANITI.bayrak !== null) return;
      const bayraklar = oku('src/features/configuration/feature-flag.service.ts');
      const blok = bayraklar.slice(
        bayraklar.indexOf('PHASE_FLAG_SEED'),
        bayraklar.indexOf('export function rolloutBucket'),
      );
      const anahtarlar = [...blok.matchAll(/key:\s*'([A-Z_0-9]+)'/g)].map(
        (m) => m[1],
      );
      expect(anahtarlar.length).toBeGreaterThan(5); // kapsam kanıtı
      expect(anahtarlar.filter((k) => /DROP|^LFA_/.test(k))).toEqual([]);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-2 — KAZANILAN ≠ SATIN ALINAN GÖRSEL DİLİ', () => {
    it('iki token kümesi KESİŞMEZ', () => {
      const kesisim = KAZANIM_TOKENLARI.filter((t) =>
        SATIN_ALIM_TOKENLARI.includes(t),
      );
      expect(kesisim).toEqual([]);
      expect(KAZANIM_TOKENLARI.length).toBeGreaterThan(0);
      expect(SATIN_ALIM_TOKENLARI.length).toBeGreaterThan(0);
    });

    it('kazanım kanallı her parça KAZANIM token kümesinden boyanır', () => {
      const sapan = METINLER.filter(
        (m) => m.gorselDil !== 'KAZANIM' || !KAZANIM_TOKENLARI.includes(m.token),
      );
      expect(sapan.map((m) => `${m.kimlik}:${m.gorselDil}:${m.token}`)).toEqual([]);
    });

    it('kazanılan eşik izleri nötr token kullanamaz', () => {
      const sapan = KUL_ESIKLERI.filter(
        (e) => SATIN_ALIM_TOKENLARI.includes(e.token),
      );
      expect(sapan.map((e) => e.kimlik)).toEqual([]);
    });

    it('ücretli kaynak harcayan kapı ALTIN GİYEMEZ', () => {
      const altinGiyen = UC_KAPI.filter(
        (k) => k.ucretliKaynakHarcar && KAZANIM_TOKENLARI.includes(k.token),
      );
      expect(altinGiyen.map((k) => `${k.kimlik}:${k.token}`)).toEqual([]);

      // Ve dayanağı canlı: SACRIFICE Gold yakıyor.
      const svc = yorumsuz(oku('src/features/refinement/refinement.service.ts'));
      expect(svc).toMatch(/burnItem\(tx,\s*userGold\.id,\s*goldCost\)/);
      const gold = UC_KAPI.find((k) => k.kimlik === 'SACRIFICE');
      expect(gold?.ucretliKaynakHarcar).toBe(true);
    });

    it('ücretsiz kapılar kazanım dilinde kalır', () => {
      const sapan = UC_KAPI.filter(
        (k) => !k.ucretliKaynakHarcar && !KAZANIM_TOKENLARI.includes(k.token),
      );
      expect(sapan.map((k) => `${k.kimlik}:${k.token}`)).toEqual([]);
    });

    it('kazanım tarafı brandGold kanonuna bağlı (token adı sabit)', () => {
      // iOS karşılığı: Color.swift `static let brandGold = Color(hex: "FFD700")`.
      // Nöbet o depoyu OKUMAZ — iki repoyu birbirine bağlayan bir test, ötekinin
      // dosya yolu değiştiği gün kırmızıya döner ve sebebi bu yasa OLMAZ.
      expect(KAZANIM_TOKENLARI).toContain('brandGold');
      expect(SATIN_ALIM_TOKENLARI).not.toContain('brandGold');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-3 — SİNK ÜCRETLİ MALA AKMAZ', () => {
    /** Nakit/abonelik raylarından oyuncuya ULAŞAN her itemCode. */
    function ucretliRayKodlari(): Set<string> {
      const kodlar = new Set<string>();

      const paketler = JSON.parse(oku('src/seed/packdefinition.seed.json'));
      for (const p of paketler) {
        for (const s of p.itemsJson ?? []) {
          if (s.itemCode) kodlar.add(s.itemCode);
        }
        if ((p.gold ?? 0) > 0) kodlar.add('GOLD');
      }

      // Abonelik kademeleri — büyük-harf sabit dizeleri SÜPER KÜME olarak al
      // (fail-closed: fazla kod almak yanlış negatif değil yanlış pozitif üretir)
      const grant = yorumsuz(oku('src/features/subscription/grant/tier-grant.config.ts'));
      for (const m of grant.matchAll(/'([A-Z][A-Z_0-9]{2,})'/g)) kodlar.add(m[1]);

      const grantSvc = yorumsuz(
        oku('src/features/subscription/grant/subscription-grant.service.ts'),
      );
      for (const m of grantSvc.matchAll(/'(REFINEMENT_[A-Z_]+|GOLD)'/g)) kodlar.add(m[1]);

      return kodlar;
    }

    it('ölçüm kapsamı gerçekten dolu (vakum başarı kapısı)', () => {
      const kodlar = ucretliRayKodlari();
      expect(kodlar.size).toBeGreaterThan(5);
      // Bilinen üç ücretli mal ölçümde GÖRÜNMELİ, yoksa tarama kördür.
      expect(kodlar.has('REFINEMENT_BOOST_SCROLL')).toBe(true);
      expect(kodlar.has('REFINEMENT_COPY_SCROLL')).toBe(true);
      expect(kodlar.has('GOLD')).toBe(true);
    });

    it('kül hiçbir ücretli-ray itemCode\'una çevrilmez', () => {
      const kodlar = ucretliRayKodlari();
      if (KUL_SINKI.sarfKodu !== null) {
        expect(kodlar.has(KUL_SINKI.sarfKodu)).toBe(false);
      }
      expect(KUL_SINKI.satilir).toBe(false);
      expect(KUL_SINKI.tersYon).toBe(false);
    });

    it('sink hedefi kozmetik kazanım izidir — bakiye/para birimi değil', () => {
      expect(KUL_SINKI.hedefTipi).toBe('KOZMETIK_KAZANIM_IZI');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-4 — SON KOPYA YAKILMAZ', () => {
    it('yakmadan sonra satırda en az bir kopya kalır', () => {
      expect(YAKMA_KURALI.minKalanKopya).toBeGreaterThanOrEqual(1);
      expect(YAKMA_KURALI.minYiginBoyutu).toBeGreaterThanOrEqual(
        YAKMA_KURALI.minKalanKopya + 1,
      );
    });

    it('kuşanılı ve yaldızlı yığın yakma listesine girmez', () => {
      expect(YAKMA_KURALI.kusaniliYakilmaz).toBe(true);
      expect(YAKMA_KURALI.yaldizliYakilmaz).toBe(true);
    });

    it('kuralın dayanağı canlı: burnItem son kopyada satırı SİLİYOR', () => {
      const svc = yorumsuz(oku('src/features/refinement/refinement.service.ts'));
      expect(svc).toMatch(/const burnItem\s*=/);
      expect(svc).toMatch(/deleteMany\(\{\s*where:\s*\{\s*id:\s*itemId,\s*quantity:\s*0/);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-5 — İLAN EDİLMİŞ SABİT TABLO', () => {
    it('tablo TOPLAM — her kademenin karşılığı var', () => {
      expect(Object.keys(KUL_TABLOSU).sort()).toEqual([...KADEMELER].sort());
    });

    it('her değer pozitif TAM SAYI (zar/aralık yok)', () => {
      for (const k of KADEMELER) {
        const v = KUL_TABLOSU[k];
        expect(Number.isInteger(v)).toBe(true);
        expect(v).toBeGreaterThan(0);
      }
    });

    it('kademe merdiveni KESİN ARTAN', () => {
      for (let i = 1; i < KADEMELER.length; i++) {
        expect(KUL_TABLOSU[KADEMELER[i]]).toBeGreaterThan(
          KUL_TABLOSU[KADEMELER[i - 1]],
        );
      }
    });

    it('eşikler kesin artan ve pozitif tam sayı', () => {
      expect(KUL_ESIKLERI.length).toBeGreaterThanOrEqual(2);
      for (let i = 0; i < KUL_ESIKLERI.length; i++) {
        expect(Number.isInteger(KUL_ESIKLERI[i].kul)).toBe(true);
        if (i > 0) {
          expect(KUL_ESIKLERI[i].kul).toBeGreaterThan(KUL_ESIKLERI[i - 1].kul);
        }
      }
    });

    it('oyuncu metinlerinde ZAR dili yok', () => {
      const isabet: string[] = [];
      for (const t of oyuncuMetinleri()) {
        const alt = t.toLowerCase();
        for (const y of YASAK_ZAR) if (alt.includes(y)) isabet.push(`${y} → ${t}`);
      }
      expect(isabet).toEqual([]);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-6 — SAHTE ACİLİYET + SAKİNLEŞTİRME YOK', () => {
    it('geri sayım / son şans / kota dili yok', () => {
      const isabet: string[] = [];
      for (const t of oyuncuMetinleri()) {
        const alt = t.toLowerCase();
        for (const y of YASAK_ACILIYET) if (alt.includes(y)) isabet.push(`${y} → ${t}`);
      }
      expect(isabet).toEqual([]);
    });

    it('sakinleştirme dili yok — zorluk bir bedel değil MÜLKİYET KANITI', () => {
      const isabet: string[] = [];
      for (const t of oyuncuMetinleri()) {
        const alt = t.toLowerCase();
        for (const y of YASAK_SAKINLESTIRME) if (alt.includes(y)) isabet.push(`${y} → ${t}`);
      }
      expect(isabet).toEqual([]);
    });

    it('tarama kapsamı dolu (boş liste yeşil vermez)', () => {
      expect(oyuncuMetinleri().length).toBeGreaterThan(10);
      expect(YASAK_ACILIYET.length).toBeGreaterThan(5);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-7 — MUAFİYET TİPE YAZILIR', () => {
    it('muafiyet yöntemi TİP, kod listesi YOK', () => {
      expect(MUAFIYET.yontem).toBe('TIP');
      expect(MUAFIYET.kodListesi).toBeNull();
      expect(MUAFIYET.tipAlani).toBe('itemCode.onek');
    });

    it('tipin kaynağı CANLI: saf modül ≥3 önek verir ve doktrin sözlüğünü kapsar', () => {
      const mod = yorumsuz(oku(MUAFIYET.tipKaynagi));
      const m = mod.match(
        new RegExp(`export const ${MUAFIYET.tipSembolu}\\s*=\\s*\\[([^\\]]*)\\]`),
      );
      expect(m).not.toBeNull();
      const onekler = [...(m as RegExpMatchArray)[1].matchAll(/'([A-Z_]+)'/g)].map((x) => x[1]);
      expect(onekler.length).toBeGreaterThanOrEqual(3);
      for (const o of ['BUSHIDO_', 'TEMPEST_', 'TETSU_']) expect(onekler).toContain(o);
    });

    it('muafiyet havuzda UYGULANIYOR: kademeliDropHavuzu relik DIŞLAR (③ kapandı — 0j R2)', () => {
      // 2026-09-10'da bu test "kimlik hattı BUGÜN havuzda" diyor ve yalnız
      // `consumable: false` VARLIĞINA bakıyordu — dışlama indikten sonra da
      // yeşil kalırdı (varlık sorgusu kördür). Artık ROL sorulur: seçici gövdesi
      // RELIK_DISLAMA'yı taşıyor mu, RELIK_DISLAMA önek modülünden mi türüyor.
      const drop = yorumsuz(oku(MUAFIYET.uygulamaDosyasi));
      expect(drop).toMatch(/consumable:\s*false/);
      const bas = drop.indexOf(`function ${MUAFIYET.uygulamaSembolu}`);
      expect(bas).toBeGreaterThan(-1);
      // Gövde = fonksiyonun sütun-0 kapanışına kadar (ilk `}` `notIn: {…}`ü kapatır, seçiciyi değil).
      const govde = drop.slice(bas, drop.indexOf('\n}', bas) + 2);
      expect(govde).toMatch(/findMany/);
      expect(govde).toMatch(/NOT:\s*RELIK_DISLAMA/);
      expect(drop).toMatch(
        new RegExp(`RELIK_DISLAMA\\s*=\\s*${MUAFIYET.tipSembolu}\\.map\\([^)]*startsWith`),
      );
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-8 — PARK SEBEPSİZ OLMAZ', () => {
    it('üç kapının hepsi bildirilmiş', () => {
      expect(UC_KAPI.map((k) => k.kimlik).sort()).toEqual(
        ['KEEP', 'SACRIFICE', 'SPLIT'].sort(),
      );
    });

    it('PARK olan her kapı YAZILI bir sebep taşır', () => {
      const sebepsiz = UC_KAPI.filter(
        (k) => k.durum === 'PARK' && (!k.parkSebebi || k.parkSebebi.trim().length < 20),
      );
      expect(sebepsiz.map((k) => k.kimlik)).toEqual([]);
    });

    it('CANLI kapının sebebi olmaz (park etiketi süs değil)', () => {
      const yanlis = UC_KAPI.filter((k) => k.durum === 'CANLI' && k.parkSebebi !== null);
      expect(yanlis.map((k) => k.kimlik)).toEqual([]);
    });

    it('SACRIFICE gerçekten canlı — aynı-tip kurbanı sunucuda çalışıyor', () => {
      const svc = yorumsuz(oku('src/features/refinement/refinement.service.ts'));
      expect(svc).toMatch(/Sacrifice must be the same item type/);
      expect(svc).toMatch(/SACRIFICE_SAME_STACK/);
    });
  });
});
