/**
 * ═══════════════════════════════════════════════════════════════════════════
 * YEMİN PENCERESİ NÖBETİ — on üç yasa (2026-09-11)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * `src/content/yemin-penceresi/yemin-penceresi.icerik.ts` bildirimini çiviler.
 * Yasalar ADLIDIR; her biri kendi mutasyonuyla kırılır
 * (`tools/nobet/yemin-penceresi-mutasyon.sh`).
 *
 *  YASA-1   KANALSIZ İÇERİK YOK       her parça kapalı sözlükten kanal taşır VE
 *                                     kanal repoda CANLI (rol + bayrak ölçülür)
 *  YASA-2   KAZANILAN ≠ SATIN ALINAN  token kümeleri KESİŞMEZ; brandGold yalnız
 *                                     ilan edilmiş KAZANIM rolünde; satılan 0
 *  YASA-3   PENCERE KOPYALANMAZ       PENCERE_MS ≡ lfa.config OMEGATSU_PHASE_MS;
 *                                     iki uç, iki AYRI an
 *  YASA-4   ARMA DONUK HASH'E DOKUNMAZ  önek `lfa:state:` OLAMAZ; emsal iki
 *                                     anahtar CANLI (tanım rolü)
 *  YASA-5   TAP YOLUNA BEKLEME YOK    tapYolunda ∧ beklenir uç YOK; armasız
 *                                     oyuncunun sorgusu SIFIR
 *  YASA-6   SESSİZ DAL YOK            her sebep EN+TR cümle taşır; saf yasa her
 *                                     dalda sebep DÖNER (davranış sınavı)
 *  YASA-7   EKONOMİYE DOKUNMAZ        dört alan SIFIR · ceza 0 · çentik 0→1
 *  YASA-8   ÖLÇÜLMEDEN MALİYET YOK    ölçülmediyse ms NULL + PARK-OLCUM +
 *                                     gerekçe; sınıf PROPERTY_ONLY
 *  YASA-9   HAREKET RDL KAPISINDAN    RDLMotion.honest · ham withAnimation YOK
 *  YASA-10  44pt + VOICEOVER DÜĞME    hedef ≥44 · düğme etiketi EN+TR dolu ·
 *                                     tap zone'da sembol YOK
 *  YASA-11  YASAK SÖZLÜKLER           aciliyet · sakinleştirme · çarpan · IP ·
 *                                     tutulmuş ad
 *  YASA-12  PARK SEBEPSİZ OLMAZ       her park ÖLÇÜLMÜŞ sebep taşır; ilan
 *                                     edilmemiş delik YOK
 *  YASA-13  KARDEŞİ TEKRAR ETMEZ      yemin listesi/kapı yasaları BURADA
 *                                     YENİDEN TANIMLANMAZ (tek gerçek kaynak)
 *
 * ⚠ VARLIK SORGUSU KÖRDÜR: hiçbir yasa "sembol dosyada geçiyor mu" demez;
 *   TANIM rolünü ayrı, ÇAĞRI rolünü ayrı sayar ve YORUMLARI AYIKLAR
 *   (yorum kusurun metnini alıntılar; belge kanıt sanılır).
 * ⚠ SAF: DB yok · Redis yok · ağ yok.
 */

import * as fs from 'fs';
import * as path from 'path';

import {
  KANALLAR,
  KAZANIM_TOKENLARI,
  SATIN_ALIM_TOKENLARI,
  CEZA,
  EKONOMIK_ETKI,
  ETKI_ALANLARI,
  YASAK_ACILIYET,
  YASAK_CARPAN,
  YASAK_REFERANS_IP,
  YASAK_SAKINLESTIRME,
  YASAK_TUTULMUS_AD,
  CENTIK_DEGERI,
  CENTIK_ANAHTARI,
  KANAL,
  KANAL_KANITI,
  KARDES_BILDIRIMLER,
  PENCERE_MS,
  UCLAR,
  UC_SAYISI,
  ARMA_ANAHTAR_ONEKI,
  ARMA_TTL_SN,
  ARMA_TUKETEN_SONLAR,
  DOKUNULMAZ_ONEK,
  EMSAL_ANAHTARLAR,
  ORTA_UC,
  MALIYET,
  METINLER,
  SEBEP_METNI,
  HAREKET,
  YUZEY,
  DOKUNUSLAR,
  DOKUNUS_SAYISI,
  MIN_HEDEF_PT,
  ALTIN_TASIYAN_ROLLER,
  SATILAN_OGE_SAYISI,
  OLCUM_NOTU,
  PARK,
  KOPYALANMAYACAKLAR,
  BOS_DURUM_METNI,
  armaTuketilirMi,
  armaSonu,
  pencereyiOku,
  type ArmaSonu,
  type KazanimKanali,
  type OkunmamaSebebi,
  type PencereOkumasi,
} from '../../src/content/yemin-penceresi/yemin-penceresi.icerik';

const KOK = path.resolve(__dirname, '../..');
const BILDIRIM = 'src/content/yemin-penceresi/yemin-penceresi.icerik.ts';

const oku = (goreli: string): string =>
  fs.readFileSync(path.join(KOK, goreli), 'utf8');

/** Yorumları söker — metin nöbetleri kendi belgelerini kanıt sanmasın diye. */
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
  for (const s of Object.values(SEBEP_METNI)) {
    cikti.push(s.en, s.tr);
  }
  for (const d of DOKUNUSLAR) {
    cikti.push(d.etiketEN, d.etiketTR);
  }
  return cikti;
}

const bosGoruntu = { kusanilanSayisi: 0, rozetPasifi: null } as const;
const doluGoruntu = { kusanilanSayisi: 1, rozetPasifi: null } as const;

const tamOkuma = (ek: Partial<PencereOkumasi> = {}): PencereOkumasi => ({
  armaVar: true,
  zincirKapandi: true,
  acilis: { ...bosGoruntu },
  kapanis: { ...bosGoruntu },
  ortaUcKirildi: false,
  ...ek,
});

// ═══════════════════════════════════════════════════════════════════════════
describe('YEMİN PENCERESİ NÖBETİ', () => {
  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-1 — KANALSIZ İÇERİK YOK', () => {
    it('her içerik parçası kapalı sözlükten bir kanal taşır', () => {
      expect(METINLER.length).toBeGreaterThan(0); // vakum kapısı
      const sozluk = new Set<KazanimKanali>(KANALLAR);
      const kanalsiz = METINLER.filter((m) => !m.kanal || !sozluk.has(m.kanal));
      expect(kanalsiz.map((m) => m.kimlik)).toEqual([]);
      expect(sozluk.has(KANAL)).toBe(true);
    });

    it('her kanal çapası repoda CANLI — ROLÜYLE ölçülür (varlık ≠ rol)', () => {
      expect(KANAL_KANITI.length).toBeGreaterThanOrEqual(4); // vakum kapısı
      const eksik: string[] = [];
      for (const c of KANAL_KANITI) {
        const govde = yorumsuz(oku(c.dosya));
        if (c.rol === 'tanim') {
          const tanim = new RegExp(
            `(?:export\\s+)?(?:async\\s+)?function\\s+${c.sembol}\\s*\\(` +
              `|(?:export\\s+)?const\\s+${c.sembol}\\s*=`,
          );
          if (!tanim.test(govde)) eksik.push(`${c.dosya}:${c.sembol}:tanim`);
        } else if (c.rol === 'cagri') {
          const cagri = new RegExp(`${c.sembol}\\s*\\(`);
          if (!cagri.test(govde)) eksik.push(`${c.dosya}:${c.sembol}:cagri`);
        } else if (!govde.includes(c.sembol)) {
          eksik.push(`${c.dosya}:${c.sembol}:metin`);
        }
        expect(c.kanit.length).toBeGreaterThan(10); // kanıtsız çapa olmaz
      }
      expect(eksik).toEqual([]);
    });

    it('bildirilen bayrak CANLI; bayraksızlık ise faz listesinde YOKLUKLA sınanır', () => {
      const bayraklar = oku('src/features/configuration/feature-flag.service.ts');
      const blok = bayraklar.slice(
        bayraklar.indexOf('PHASE_FLAG_SEED'),
        bayraklar.indexOf('async function loadAllFlags'),
      );
      const anahtarlar = [...blok.matchAll(/key:\s*'([A-Z_0-9]+)'/g)].map((m) => m[1]);
      expect(anahtarlar.length).toBeGreaterThan(5); // kapsam kanıtı

      for (const c of KANAL_KANITI) {
        if (c.bayrak === null) continue;
        expect(anahtarlar).toContain(c.bayrak);
      }
      // Bayraksız bildirilen LFA hattı: faz listesinde LFA/DROP anahtarı YOK.
      expect(anahtarlar.filter((k) => /DROP|^LFA_/.test(k))).toEqual([]);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-2 — KAZANILAN ≠ SATIN ALINAN GÖRSEL DİLİ', () => {
    it('iki token kümesi KESİŞMEZ', () => {
      expect(KAZANIM_TOKENLARI.length).toBeGreaterThan(0);
      expect(SATIN_ALIM_TOKENLARI.length).toBeGreaterThan(0);
      expect(KAZANIM_TOKENLARI.filter((t) => SATIN_ALIM_TOKENLARI.includes(t))).toEqual([]);
    });

    it('brandGold YALNIZ ilan edilmiş KAZANIM rolünde geçer', () => {
      const altinRolleri = new Set<string>(ALTIN_TASIYAN_ROLLER);
      const kacak = METINLER.filter(
        (m) => KAZANIM_TOKENLARI.includes(m.token) && !altinRolleri.has(m.rol),
      );
      expect(kacak.map((m) => `${m.kimlik}:${m.rol}:${m.token}`)).toEqual([]);
      // Ve altın GERÇEKTEN kullanılıyor — boş bir küme bu yasayı sahte yeşil yapar.
      expect(METINLER.some((m) => KAZANIM_TOKENLARI.includes(m.token))).toBe(true);
    });

    it('arma satırı bir KAZANIM değildir — nötr kalır', () => {
      const arma = METINLER.find((m) => m.rol === 'ARMA_SATIRI');
      expect(arma).toBeDefined();
      expect(KAZANIM_TOKENLARI).not.toContain(arma!.token);
    });

    it('bu hatta satılan öğe YOKTUR', () => {
      expect(SATILAN_OGE_SAYISI).toBe(0);
      expect(METINLER.every((m) => m.satilir === false)).toBe(true);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-3 — PENCERE KOPYALANMAZ, OKUNUR', () => {
    it('PENCERE_MS motorun OMEGATSU_PHASE_MS değeriyle BİREBİR aynı', () => {
      const cfg = yorumsuz(oku('src/features/lfa/lfa.config.ts'));
      const m = cfg.match(/OMEGATSU_PHASE_MS\s*:\s*(\d+)/);
      expect(m).not.toBeNull();
      expect(PENCERE_MS).toBe(Number(m![1]));
    });

    it('pencere İKİ uçludur ve uçlar AYRI anlarda yaşar', () => {
      expect(UC_SAYISI).toBe(2);
      expect(UCLAR.length).toBe(UC_SAYISI);
      const adlar = UCLAR.map((u) => u.ad);
      expect(new Set(adlar).size).toBe(UC_SAYISI);
      expect(adlar).toEqual(['ACILIS', 'KAPANIS']);
      const anlar = UCLAR.map((u) => u.an);
      expect(new Set(anlar).size).toBe(UC_SAYISI);
      expect(UCLAR.every((u) => u.gerekce.length > 20)).toBe(true);
    });

    it('açılış ucu kodda GERÇEKTEN var — isOmegatsuTriggered dalı canlı', () => {
      const soket = yorumsuz(oku('src/features/lfa/lfa.socket.ts'));
      expect(soket).toMatch(/isOmegatsuTriggered/);
      expect(soket).toMatch(/setTimeout\s*\(/);
      expect(soket).toMatch(/LFA_CONFIG\.OMEGATSU_PHASE_MS/);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe("YASA-4 — ARMA DONUK HASH'E DOKUNMAZ", () => {
    it('arma öneki LFA state hash önekiyle BAŞLAYAMAZ', () => {
      expect(ARMA_ANAHTAR_ONEKI.startsWith(DOKUNULMAZ_ONEK)).toBe(false);
      expect(ARMA_ANAHTAR_ONEKI).not.toBe(DOKUNULMAZ_ONEK);
      expect(ARMA_ANAHTAR_ONEKI.endsWith(':')).toBe(true);
    });

    it('dokunulmaz önek UYDURMA DEĞİL — lfa.redis.ts içinde canlı', () => {
      const redis = yorumsuz(oku('src/features/lfa/lfa.redis.ts'));
      expect(redis).toContain(DOKUNULMAZ_ONEK);
    });

    it('emsal anahtarlar CANLI (tanım rolü) ve state hash DIŞINDA', () => {
      expect(EMSAL_ANAHTARLAR.length).toBeGreaterThanOrEqual(2); // vakum kapısı
      for (const e of EMSAL_ANAHTARLAR) {
        const govde = yorumsuz(oku(e.dosya));
        expect(govde).toMatch(
          new RegExp(`(?:export\\s+)?const\\s+${e.sembol}\\s*=`),
        );
        expect(govde).not.toMatch(
          new RegExp(`const\\s+${e.sembol}\\s*=[^;]*${DOKUNULMAZ_ONEK}`),
        );
      }
    });

    it('arma TTL vardır ve pencereden GENİŞTİR (kapanmayan zincir beklesin)', () => {
      expect(ARMA_TTL_SN).toBeGreaterThan(0);
      expect(ARMA_TTL_SN * 1000).toBeGreaterThan(PENCERE_MS);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-5 — TAP YOLUNA BEKLEME EKLENMEZ', () => {
    it('tap yolunda BEKLENEN uç YOKTUR', () => {
      const kacak = UCLAR.filter((u) => u.tapYolunda && u.beklenir);
      expect(kacak.map((u) => u.ad)).toEqual([]);
    });

    it('maliyet ilan edilmiş: armasız oyuncu SIFIR ödüyor, tap SIFIR bekliyor', () => {
      expect(MALIYET.armasizSorgu).toBe(0);
      expect(MALIYET.tapYolundaBeklemeMs).toBe(0);
      expect(MALIYET.armaliSorgu).toBe(UC_SAYISI);
      expect(MALIYET.dongudeKere).toBe(1);
      expect(MALIYET.dayanak.length).toBeGreaterThan(20);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-6 — SESSİZ DAL YOK', () => {
    const SEBEPLER: readonly OkunmamaSebebi[] = [
      'ARMA_YOK',
      'ZINCIR_KAPANMADI',
      'UC_EKSIK',
      'ACILISTA_KUSANILI',
      'KAPANISTA_KUSANILI',
      'ORTA_UC_KIRILDI',
    ];

    it('her sebebin EN + TR cümlesi VAR ve dolu', () => {
      for (const s of SEBEPLER) {
        expect(SEBEP_METNI[s]).toBeDefined();
        expect(SEBEP_METNI[s].en.trim().length).toBeGreaterThan(10);
        expect(SEBEP_METNI[s].tr.trim().length).toBeGreaterThan(10);
      }
      expect(Object.keys(SEBEP_METNI).sort()).toEqual([...SEBEPLER].sort());
    });

    it('saf yasa her dalda SEBEP döndürür — hiçbir dal sessiz kapanmaz', () => {
      expect(pencereyiOku(tamOkuma({ armaVar: false }))).toEqual({
        okundu: false,
        sebep: 'ARMA_YOK',
      });
      expect(pencereyiOku(tamOkuma({ zincirKapandi: false }))).toEqual({
        okundu: false,
        sebep: 'ZINCIR_KAPANMADI',
      });
      expect(pencereyiOku(tamOkuma({ acilis: null }))).toEqual({
        okundu: false,
        sebep: 'UC_EKSIK',
      });
      expect(pencereyiOku(tamOkuma({ ortaUcKirildi: true }))).toEqual({
        okundu: true,
        hukum: 'TUTULMADI',
        sebep: 'ORTA_UC_KIRILDI',
      });
      expect(pencereyiOku(tamOkuma({ acilis: { ...doluGoruntu } }))).toEqual({
        okundu: true,
        hukum: 'TUTULMADI',
        sebep: 'ACILISTA_KUSANILI',
      });
      expect(pencereyiOku(tamOkuma({ kapanis: { ...doluGoruntu } }))).toEqual({
        okundu: true,
        hukum: 'TUTULMADI',
        sebep: 'KAPANISTA_KUSANILI',
      });
    });

    it('İKİ UÇ BİRDEN okunur — açılışta kuşanılı koşu ÇIPLAK SAYILMAZ', () => {
      // Kapanışta boş ama açılışta dolu: tek uca bakan bir okuma bunu kaçırırdı.
      const sonuc = pencereyiOku(
        tamOkuma({ acilis: { kusanilanSayisi: 0, rozetPasifi: 'FIRE_MASTER' } }),
      );
      expect(sonuc).toEqual({
        okundu: true,
        hukum: 'TUTULMADI',
        sebep: 'ACILISTA_KUSANILI',
      });
    });

    it('tutulmuş yemin ÇENTİK döndürür (0→1, sayaç değil)', () => {
      expect(pencereyiOku(tamOkuma())).toEqual({
        okundu: true,
        hukum: 'TUTULDU',
        centik: CENTIK_DEGERI,
      });
    });

    it('arma YALNIZ oyuncuya cümle ulaştıysa tüketilir', () => {
      const beklenen: Record<ArmaSonu, boolean> = {
        HUKUM_YAZILDI: true,
        KUSANIM_DEGISTI: true,
        ZINCIR_KAPANMADI: false,
        OKUNAMADI: false,
      };
      for (const [son, bekle] of Object.entries(beklenen)) {
        expect(armaTuketilirMi(son as ArmaSonu)).toBe(bekle);
      }
      expect([...ARMA_TUKETEN_SONLAR].sort()).toEqual(
        ['HUKUM_YAZILDI', 'KUSANIM_DEGISTI'].sort(),
      );
      // Kapanmayan zincir armayı YAKMAZ — emsalin kendi dersi.
      expect(armaSonu(pencereyiOku(tamOkuma({ zincirKapandi: false })))).toBe(
        'ZINCIR_KAPANMADI',
      );
      expect(armaTuketilirMi(armaSonu(pencereyiOku(tamOkuma())))).toBe(true);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-7 — EKONOMİYE DOKUNMAZ', () => {
    it('dört etki alanı da SIFIR', () => {
      expect(ETKI_ALANLARI.length).toBe(4);
      for (const alan of ETKI_ALANLARI) {
        expect(EKONOMIK_ETKI[alan]).toBe(0);
      }
    });

    it('ceza YOK — bozulan yemin yalnız SAYMAZ', () => {
      expect(CEZA).toBe(0);
    });

    it('çentik 0→1, bir sayaç DEĞİL; anahtar kardeş hattın namespace\'i', () => {
      expect(CENTIK_DEGERI).toBe('1');
      expect(CENTIK_ANAHTARI.startsWith('vow.')).toBe(true);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-8 — ÖLÇÜLMEDEN MALİYET EKLENMEZ', () => {
    it('ölçülmediyse ms UYDURULMAZ — null + PARK-OLCUM + gerekçe', () => {
      if (HAREKET.olculdu === false) {
        expect(HAREKET.kareButcesiMs).toBeNull();
        expect(HAREKET.durum).toBe('PARK-OLCUM');
        expect(HAREKET.kareButcesiGerekce.length).toBeGreaterThan(40);
      } else {
        expect(typeof HAREKET.kareButcesiMs).toBe('number');
      }
    });

    it('yeni maliyet SINIFI açılmaz — PROPERTY_ONLY, sıfır çizim katmanı', () => {
      expect(HAREKET.sinif).toBe('PROPERTY_ONLY');
      expect(HAREKET.yeniCizimKatmani).toBe(0);
      expect([...HAREKET.animeEdilenOzellikler].sort()).toEqual(
        ['foregroundColor', 'opacity'].sort(),
      );
    });

    it('repeatForever yoksa onDisappear de gerekmez — ve tersi DOĞRU olamaz', () => {
      expect(HAREKET.repeatForever).toBe(false);
      expect(HAREKET.onDisappearGerekli).toBe(false);
      if (HAREKET.repeatForever) expect(HAREKET.onDisappearGerekli).toBe(true);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-9 — HAREKET RDL KAPISINDAN GEÇER', () => {
    it('kapı RDLMotion.honest; yol alan hareket YOK', () => {
      expect(HAREKET.kapi).toBe('RDLMotion.honest');
      expect(HAREKET.travel).toBe(false);
      expect(HAREKET.token.startsWith('RDLMotion.')).toBe(true);
    });

    it('Reduce Motion hâli BOŞLUK değil — dürüst hâl yazılı', () => {
      expect(HAREKET.reduceMotionHali.length).toBeGreaterThan(40);
      expect(HAREKET.reduceMotionHali.toLowerCase()).toMatch(/snap|anlık|anlik/);
    });

    it('ham withAnimation KAÇAĞI bildirimin KOD gövdesinde YOK', () => {
      // ⚠ KAPSAM DÜZELTİLDİ (M0 kırmızısıyla): yasak dizesi `hamAnimasyonYasak`
      //   alanında BİR DİZE olarak ANILIR — yorum değildir, `yorumsuz` onu
      //   silmez. Yasa "hiç geçmesin" değil, "YASAK ADI dışında geçmesin"dir;
      //   ilk yazımım yanlış soruyu soruyordu ve kendi belgesine takıldı.
      const govde = yorumsuz(oku(BILDIRIM))
        .split('\n')
        .filter((s) => !s.includes('hamAnimasyonYasak'))
        .join('\n');
      const gecisler = (govde.match(/withAnimation\s*\(/g) ?? []).length;
      expect(gecisler).toBe(0);
      // Ve yasak GERÇEKTEN ilan edilmiş — boş bir alan bu yasayı sahte yeşil yapar.
      expect(HAREKET.hamAnimasyonYasak).toMatch(/withAnimation/);
      expect(HAREKET.hamAnimasyonYasak).toMatch(/Reduce Motion/i);
    });

    it('kutlama izole ses/overlay ile doğmaz', () => {
      expect(HAREKET.kutlama).toBe('YOK');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-10 — 44pt + VOICEOVER DÜĞME', () => {
    it('her dokunuş hedefi ≥44pt', () => {
      expect(DOKUNUSLAR.length).toBe(DOKUNUS_SAYISI);
      expect(MIN_HEDEF_PT).toBe(44);
      const kucuk = DOKUNUSLAR.filter((d) => d.hedefPt < MIN_HEDEF_PT);
      expect(kucuk.map((d) => `${d.sira}:${d.hedefPt}`)).toEqual([]);
    });

    it('tap jesti VoiceOver\'a DÜĞME der ve etiketi EN+TR dolu', () => {
      const dugmeler = DOKUNUSLAR.filter((d) => d.voiceOverRolu === 'DUGME');
      expect(dugmeler.length).toBe(DOKUNUSLAR.length);
      for (const d of dugmeler) {
        expect(d.etiketEN.trim().length).toBeGreaterThan(2);
        expect(d.etiketTR.trim().length).toBeGreaterThan(2);
      }
    });

    it('arma LFA oyun alanının İÇİNDE değil — tap zone\'da sembol YOK', () => {
      expect(YUZEY.tapZoneSembolu).toBe(0);
      expect(YUZEY.lfaEkraninda.toUpperCase()).toContain('SALT-OKUR');
      expect(YUZEY.armaYuzeyi.toLowerCase()).toContain('quest');
    });

    it('boş durum SESSİZ değil — cümlesi var', () => {
      const bos = METINLER.find((m) => m.kimlik === BOS_DURUM_METNI);
      expect(bos).toBeDefined();
      expect(bos!.enMetin.trim().length).toBeGreaterThan(10);
      expect(bos!.trMetin!.trim().length).toBeGreaterThan(10);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-11 — YASAK SÖZLÜKLER', () => {
    const tara = (sozluk: readonly string[], ad: string) => {
      expect(sozluk.length).toBeGreaterThan(2); // vakum kapısı
      const bulunan: string[] = [];
      for (const metin of oyuncuMetinleri()) {
        const kucuk = metin.toLowerCase();
        for (const yasak of sozluk) {
          if (kucuk.includes(yasak.toLowerCase())) bulunan.push(`${ad}:${yasak}`);
        }
      }
      expect(bulunan).toEqual([]);
    };

    it('sahte aciliyet dili YOK', () => tara(YASAK_ACILIYET, 'aciliyet'));
    it('sakinleştirme dili YOK', () => tara(YASAK_SAKINLESTIRME, 'sakinlestirme'));
    it('çarpan/ödül dili YOK', () => tara(YASAK_CARPAN, 'carpan'));
    it('referans IP\'si YOK', () => tara(YASAK_REFERANS_IP, 'ip'));

    it('tutulmuş adlar ALINMAMIŞ — ad bu hattın kendi adı', () => {
      const ad = METINLER.find((m) => m.rol === 'AD');
      expect(ad).toBeDefined();
      for (const tutulmus of YASAK_TUTULMUS_AD) {
        expect(ad!.enMetin.toLowerCase()).not.toContain(tutulmus.toLowerCase());
        expect((ad!.trMetin ?? '').toLowerCase()).not.toContain(tutulmus.toLowerCase());
      }
      tara(YASAK_TUTULMUS_AD, 'tutulmus-ad');
    });

    it('mantra bir doktrin damgasıdır — [K] istisnası, TR YOK', () => {
      const mantra = METINLER.find((m) => m.rol === 'MANTRA');
      expect(mantra).toBeDefined();
      expect(mantra!.trMetin).toBeNull();
      // Damga dışındaki HER metnin TR paritesi ZORUNLU.
      const paritesiz = METINLER.filter((m) => m.rol !== 'MANTRA' && m.trMetin === null);
      expect(paritesiz.map((m) => m.kimlik)).toEqual([]);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-12 — PARK SEBEPSİZ OLMAZ', () => {
    it('her park kalemi ÖLÇÜLMÜŞ sebep taşır', () => {
      expect(PARK.length).toBeGreaterThan(0); // vakum kapısı
      for (const p of PARK) {
        expect(p.ne.trim().length).toBeGreaterThan(10);
        expect(p.sebep.trim().length).toBeGreaterThan(40);
        // "zaman yoktu" sınıfı gerekçe YASAK — sebep ÖLÇÜM olmalı.
        expect(p.sebep.toLowerCase()).not.toMatch(/zaman yoktu|vakit yoktu|sonra bakılır/);
      }
    });

    it('kapatılmamış delik İLAN EDİLİR — sessiz kayıp yok', () => {
      expect(ORTA_UC.kapatildi).toBe(false);
      expect(ORTA_UC.nedenBuTurdaDegil.length).toBeGreaterThan(30);
      expect(ORTA_UC.cagiranlar.length).toBeGreaterThanOrEqual(2);
      // Boğaz UYDURMA DEĞİL — tanım rolüyle canlı.
      const svc = yorumsuz(oku(ORTA_UC.bogazDosyasi));
      expect(svc).toMatch(
        new RegExp(`(?:export\\s+)?function\\s+${ORTA_UC.bogaz}\\s*\\(`),
      );
      // Ve gerçekten ÇAĞRILIYOR — varlık ≠ rol. İthal satırı bir ÇAĞRI değildir.
      let toplamCagri = 0;
      for (const dosya of ORTA_UC.cagiranlar) {
        const govde = yorumsuz(oku(dosya))
          .split('\n')
          .filter((s) => !/^\s*import\b/.test(s));
        const say = govde.join('\n').match(new RegExp(`${ORTA_UC.bogaz}\\s*\\(`, 'g'))
          ?? [];
        expect(say.length).toBeGreaterThan(0);
        toplamCagri += say.length;
      }
      // HAM SAYI YANILTIR: ilan edilen sayı ÖLÇÜLEN sayıyla birebir olmalı.
      expect(ORTA_UC.cagriSayisi).toBe(toplamCagri);
    });

    it('ölçüm notu HÜKÜM VERMEZ — hükmün adresini gösterir', () => {
      expect(OLCUM_NOTU.hukmunAdresi).toBe(
        'src/content/agirlik-kapisi/agirlik-kapisi.icerik.ts',
      );
      expect(fs.existsSync(path.join(KOK, OLCUM_NOTU.hukmunAdresi))).toBe(true);
      // Tavan CANLI sabitten; canlı zirveler tavanın ALTINDA ⇒ bağlamayan kısıt.
      const redis = yorumsuz(oku(OLCUM_NOTU.kaynak));
      const m = redis.match(/BIYOLOJIK_TAVAN_TEK_PARMAK\s*=\s*(\d+)/);
      expect(m).not.toBeNull();
      expect(OLCUM_NOTU.tavanAdayi).toBe(Number(m![1]));
      expect(OLCUM_NOTU.canliZirveler.length).toBeGreaterThan(0);
      expect(Math.max(...OLCUM_NOTU.canliZirveler)).toBeLessThan(OLCUM_NOTU.tavanAdayi);
      expect(OLCUM_NOTU.sonuc).toBe('BAGLAMAYAN_KISIT');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('YASA-13 — KARDEŞİ TEKRAR ETMEZ', () => {
    it('kardeş bildirimler CANLI ve adresleri yazılı', () => {
      expect(KARDES_BILDIRIMLER.length).toBe(2);
      for (const k of KARDES_BILDIRIMLER) {
        expect(fs.existsSync(path.join(KOK, k))).toBe(true);
      }
    });

    it('yemin listesi ve kapı yasaları BURADA YENİDEN TANIMLANMAZ', () => {
      const govde = yorumsuz(oku(BILDIRIM));
      // Tek gerçek kaynak kardeştedir; burada YENİ bir tanım doğarsa iki kopya olur.
      expect(govde).not.toMatch(/export\s+const\s+YEMINLER\s*[:=]/);
      expect(govde).not.toMatch(/export\s+const\s+KAPI_YASALARI\s*[:=]/);
      expect(govde).not.toMatch(/export\s+function\s+agirligiTart\s*\(/);
      expect(govde).not.toMatch(/export\s+function\s+yeminTutulduMu\s*\(/);
    });

    it('kopyalanmayanlar gerekçeli — "almadık" dendiyse NİYE yazılı', () => {
      expect(KOPYALANMAYACAKLAR.length).toBeGreaterThanOrEqual(4); // vakum kapısı
      for (const k of KOPYALANMAYACAKLAR) {
        expect(k.ne.trim().length).toBeGreaterThan(15);
        expect(k.niye.trim().length).toBeGreaterThan(40);
      }
      // Seviye kadranı REDDEDİLMİŞ olmalı — brief'in istediği kalem burada ölür.
      const kadran = KOPYALANMAYACAKLAR.some((k) =>
        /seviye|kadran|−\/\+|-\/\+/i.test(k.ne),
      );
      expect(kadran).toBe(true);
    });
  });
});
