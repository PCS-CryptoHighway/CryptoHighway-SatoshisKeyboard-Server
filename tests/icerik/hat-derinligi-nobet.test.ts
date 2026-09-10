/**
 * ═══════════════════════════════════════════════════════════════════════════
 * HAT DERİNLİĞİ NÖBETİ — on iki yasa (F21.6 · 2026-09-10)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Bu nöbet `src/content/hat-ocagi/hat-ocagi.icerik.ts` bildirimini çivileler.
 * Yasalar ADLIDIR; her biri kendi mutasyonuyla kırılır ve kırdığı yasa ADIYLA
 * doğrulanır ("kırmızı yandı" yetmez, DOĞRU §'de yanmalı).
 *
 *  YASA-1   KANALSIZ İÇERİK YOK        her parça kapalı sözlükten bir kanal
 *                                      taşır VE o kanal repoda CANLI
 *                                      (TANIM rolü + ÇAĞRI rolü + bayraksızlık)
 *  YASA-2   KAZANILAN ≠ SATIN ALINAN   token kümeleri kesişmez; satın alınan
 *                                      katkı ALTIN GİYEMEZ (davranış sınavı)
 *  YASA-3   TAVAN SATILAMAZ            tavan yalnız streak'ten; paidTier/
 *                                      signalLevel okunmaz; tavan gerçekten TUTAR
 *  YASA-4   EŞİK TEK KAYNAK            25 ve ön ekler kaynakla EŞLEŞİR (ikiz sayı)
 *  YASA-5   ÇIKTI EKONOMİYE DÜŞMEZ     ödülde para/çarpan/sıralama/LFA YOK;
 *                                      hiçbir kimlik ücretli rayda geçmez
 *  YASA-6   GERİ ALMA YAPIDADIR        bedel 0 · dağıtım yok · ekranda YAZILI
 *  YASA-7   SAHTE ACİLİYET YOK         geri sayım/son şans + sakinleştirme dili
 *  YASA-8   ESKİ AD SIZMAZ             T18 mührü (forge/refine) + referans IP
 *  YASA-9   ÖLÇÜSÜZ MALİYET EKLENMEZ   ms yoksa yeni katman YOK, yoksa PARK
 *  YASA-10  UX ULAŞILABİLİR            ≤1 dokunuş · 44pt · DÜĞME · boş durum
 *  YASA-11  DİL PARİTESİ               [K] çevrilmez · normal metin TR taşır
 *  YASA-12  MERDİVEN DÜRÜST            gizli eşik yok · kesin artan · her hatta tam
 *
 * ⚠ VARLIK SORGUSU KÖRDÜR: YASA-1 "sembol dosyada geçiyor mu" DEMEZ. TANIM
 *   rolünü ayrı, ÇAĞRI rolünü ayrı sayar ve önce YORUMLARI AYIKLAR (kusuru
 *   anlatan yorum kusurun metnini alıntılar).
 * ⚠ İKİ REPO BİRBİRİNE BAĞLANMADI: iOS dosyası OKUNMAZ. RDL token adları
 *   kapalı liste olarak burada yaşar; ötekinin dosyası taşındığı gün bu nöbet
 *   YANLIŞ sebeple kırmızıya dönmemeli.
 */

import * as fs from 'fs';
import * as path from 'path';

import * as icerik from '../../src/content/hat-ocagi/hat-ocagi.icerik';
import {
  SISTEM,
  KANALLAR,
  KULLANILAN_KANALLAR,
  KANAL_KANITLARI,
  KARANLIK_BAYRAKLAR,
  KAZANIM_TOKENLARI,
  SATIN_ALIM_TOKENLARI,
  HAT_DUGUM_MALIYETI,
  ESIK_KAYNAGI,
  KADEME_DUGUMLERI,
  HATLAR,
  HAT_ON_EKLERI,
  KADEMELER,
  CIKTI_ALANLARI,
  ODULLER,
  YASAK_CIKTI_SOZLUGU,
  PARA_BIRIMLERI,
  LFA_DONUK_SOZLUGU,
  SATIS,
  GERI_ALMA,
  RDL_HAREKET_TOKENLARI,
  HAREKETLER,
  UX_YUZEYLERI,
  METINLER,
  YASAK_ACILIYET,
  YASAK_SAKINLESTIRME,
  YASAK_REFERANS_IP,
  YASAK_ESKI_AD,
  hatTonu,
  tavan,
  dugumSayisi,
  hatDerinligi,
  acikKademeler,
  sonrakiKademe,
  type HatRelic,
  type KazanimKanali,
} from '../../src/content/hat-ocagi/hat-ocagi.icerik';

const KOK = path.resolve(__dirname, '../..');
const ICERIK_YOLU = 'src/content/hat-ocagi/hat-ocagi.icerik.ts';

const oku = (goreli: string): string => fs.readFileSync(path.join(KOK, goreli), 'utf8');

/** Yorumları söker — yorum kodu TAKLİT EDER, nöbet belgesini kanıt sanmamalı. */
function yorumsuz(kaynak: string): string {
  return kaynak
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .split('\n')
    .map((s) => s.replace(/(^|[^:])\/\/.*$/, '$1'))
    .join('\n');
}

/** TANIM rolü: `function X(` · `const X = (` · `const X = async (`. */
function tanimVarMi(kaynak: string, sembol: string): boolean {
  const fn = new RegExp(`(?:export\\s+)?(?:async\\s+)?function\\s+${sembol}\\s*\\(`);
  const konst = new RegExp(`(?:export\\s+)?const\\s+${sembol}\\s*(?::[^=]+)?=\\s*(?:async\\s*)?\\(`);
  return fn.test(kaynak) || konst.test(kaynak);
}

/** Oyuncunun GÖRDÜĞÜ tüm metinler — yasak sözlük taramaları bunları görür. */
function oyuncuMetinleri(): string[] {
  const cikti: string[] = [];
  for (const m of METINLER) {
    cikti.push(m.enMetin);
    if (m.trMetin) cikti.push(m.trMetin);
  }
  for (const k of KADEMELER) cikti.push(k.adEN, k.enMetin);
  for (const h of HATLAR) cikti.push(h.setUnvani, h.mantra);
  for (const o of ODULLER) cikti.push(o.enMetin, o.trMetin);
  for (const u of UX_YUZEYLERI) cikti.push(u.bosDurumEN, u.bosDurumTR, u.voiceOverEtiketi);
  cikti.push(SISTEM.adEN, SISTEM.adTR, SISTEM.birimEN, SISTEM.birimTR);
  return cikti;
}

/** Yalnız ÖDÜL vaatleri — ekonomik sözlük burada aranır (kasten dar kapsam). */
function odulMetinleri(): string[] {
  return ODULLER.flatMap((o) => [o.enMetin, o.trMetin]);
}

function icerenler(metinler: string[], sozluk: readonly string[]): string[] {
  const bulunan: string[] = [];
  for (const m of metinler) {
    const kucuk = m.toLocaleLowerCase('tr-TR');
    for (const k of sozluk) {
      if (kucuk.includes(k.toLocaleLowerCase('tr-TR'))) bulunan.push(`${k} ⟵ "${m}"`);
    }
  }
  return bulunan;
}

const relic = (
  itemCode: string,
  masteryCount: number,
  acquisition: string,
  quantity = 1,
): HatRelic => ({ itemCode, masteryCount, acquisition, quantity });

// ═══════════════════════════════════════════════════════════════════════════
describe('HAT DERİNLİĞİ NÖBETİ', () => {
  // ─────────────────────────────────────────────────────────────────────────
  describe('§1 YASA-1 — KANALSIZ İÇERİK YOK', () => {
    it('her metin/kademe/ödül kapalı sözlükten bir kanal taşır', () => {
      const sozluk = new Set<KazanimKanali>(KANALLAR);
      expect(METINLER.length).toBeGreaterThan(0);
      expect(KADEMELER.length).toBeGreaterThan(0);
      expect(ODULLER.length).toBeGreaterThan(0);

      const kanalsiz = [
        ...METINLER.filter((m) => !sozluk.has(m.kanal)).map((m) => m.kimlik),
        ...KADEMELER.filter((k) => !sozluk.has(k.kanal)).map((k) => k.kimlik),
        ...ODULLER.filter((o) => !sozluk.has(o.kanal)).map((o) => o.kimlik),
      ];
      expect(kanalsiz).toEqual([]);
    });

    it('kullanılan kanallar YALNIZ ZİNCİR ve STREAK — karanlık kapıya yaslanılmadı', () => {
      expect([...KULLANILAN_KANALLAR].sort()).toEqual(['STREAK', 'ZINCIR']);
      const kullanilan = new Set<KazanimKanali>([
        ...METINLER.map((m) => m.kanal),
        ...KADEMELER.map((k) => k.kanal),
        ...ODULLER.map((o) => o.kanal),
      ]);
      const disari = [...kullanilan].filter((k) => !KULLANILAN_KANALLAR.includes(k));
      expect(disari).toEqual([]);
      expect(KARANLIK_BAYRAKLAR.length).toBeGreaterThan(0);
    });

    it('her kanalın TANIM rolü canlı (varlık değil ROL ölçülür)', () => {
      for (const k of KANAL_KANITLARI) {
        const kaynak = yorumsuz(oku(k.dosya));
        expect(`${k.kanal}:${tanimVarMi(kaynak, k.tanimSembolu)}`).toBe(`${k.kanal}:true`);
      }
    });

    it('her kanalın en az bir ÇAĞRISI var (tanım bir çağrı değildir)', () => {
      for (const k of KANAL_KANITLARI) {
        const cagriGovde = yorumsuz(oku(k.cagriDosyasi));
        const hepsi = (
          cagriGovde.match(new RegExp(`${k.cagriSembolu}\\s*\\(\\s*userId`, 'g')) ?? []
        ).length;
        expect(`${k.kanal}:${hepsi >= 1}`).toBe(`${k.kanal}:true`);
      }
    });

    it('bayraksız bildirilen kanalın faz-bayrağı LİSTEDE YOK', () => {
      const bayraklar = yorumsuz(oku('src/features/configuration/feature-flag.service.ts'));
      const anahtarlar = [...bayraklar.matchAll(/key:\s*'([A-Z_0-9]+)'/g)].map((m) => m[1]);
      expect(anahtarlar.length).toBeGreaterThan(5); // kapsam kanıtı

      // ⚠ 2. TUR (2026-09-10 akşamı): ilk yazım `/STREAK/` ALT DİZESİNE bakıyordu
      //   ve komşu hattın `STREAK_MILESTONES_ENABLED` bayrağında (F04 THE ROAD,
      //   59950f2) YANLIŞ sebeple kırmızı yandı — o bayrak basamak törenini
      //   kapatır (`mission.progress.service.ts` §612), `currentStreak + 1`
      //   satırını (§159) DEĞİL. Alt-dize bir varlık sorgusudur ve kördür.
      //   Kapı ADIYLA ölçülür: kanalın kendisini gizleyebilecek anahtarlar.
      for (const k of KANAL_KANITLARI) {
        if (k.bayrak !== null) continue;
        expect(
          anahtarlar.filter((a) =>
            /IDENTITY_MASTERY|MASTERY_TICK|LINE_DEPTH|HAT_OCAGI|RECORD_ACTIVITY|CURRENT_STREAK|STREAK_TAVAN/.test(a),
          ),
        ).toEqual([]);
      }

      // Ve ÇAĞRI YERİ bayrak sarmalında değil: çağrıdan önceki üç kod satırında
      // `isEnabled(`/`_ENABLED` geçmez (rol sorgusu — bayrak listede olmasa da
      // çağrı bir `if (flag)` içine alınmış olabilirdi).
      for (const k of KANAL_KANITLARI) {
        if (k.bayrak !== null) continue;
        const satirlar = yorumsuz(oku(k.cagriDosyasi)).split('\n');
        const i = satirlar.findIndex((l) => new RegExp(`${k.cagriSembolu}\\s*\\(\\s*userId`).test(l));
        expect(`${k.kanal}:${i >= 0}`).toBe(`${k.kanal}:true`);
        const oncesi = satirlar.slice(Math.max(0, i - 3), i).join('\n');
        expect(`${k.kanal}:${/isEnabled\(|_ENABLED/.test(oncesi)}`).toBe(`${k.kanal}:false`);
      }
    });

    it('YAKIT çağrısı LFA drop yolunun DIŞINDA, fire-and-forget (LFA\'ya sıfır temas)', () => {
      const soket = yorumsuz(oku('src/features/lfa/lfa.socket.ts'));
      // `void` öneki = dönüşü beklenmiyor; drop yolu bu çağrının sonucuna bağlı değil.
      expect(soket).toMatch(/void\s+registerIdentityMasteryTick\(\s*userId\s*\)/);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('§2 YASA-2 — KAZANILAN ≠ SATIN ALINAN', () => {
    it('iki token kümesi KESİŞMEZ', () => {
      expect(KAZANIM_TOKENLARI.filter((t) => SATIN_ALIM_TOKENLARI.includes(t))).toEqual([]);
      expect(KAZANIM_TOKENLARI).toContain('brandGold');
      expect(SATIN_ALIM_TOKENLARI).not.toContain('brandGold');
    });

    it('satın alınmış katkı ALTIN GİYEMEZ (davranış)', () => {
      expect(hatTonu('EARNED_DROP')).toBe('brandGold');
      expect(hatTonu('EARNED_RANK')).toBe('brandGold');
      expect(hatTonu('PURCHASED_GOLD')).toBe('brandMuted');
      expect(hatTonu('PURCHASED_CASH')).toBe('brandMuted');
      expect(hatTonu('GRANT_SUB')).toBe('brandMuted');
      // UNKNOWN bir eksiklik değil dürüstlüktür — rozet BASMAZ.
      expect(hatTonu('UNKNOWN')).toBe('brandMuted');
    });

    it('karışık hat ALTIN SAYMAZ; altın sayaç yalnız kazanılmışı sayar', () => {
      const karisik = hatDerinligi(
        'tetsu',
        [relic('TETSU_ANVIL', 50, 'EARNED_DROP'), relic('TETSU_HAMMER', 50, 'PURCHASED_GOLD')],
        99,
      );
      expect(karisik.zincir).toBe(100);
      expect(karisik.kazanilmisZincir).toBe(50);
      expect(karisik.dugum).toBe(4);
      expect(karisik.kazanilmisDugum).toBe(2);
      expect(karisik.ton).toBe('brandMuted');

      const temiz = hatDerinligi('tetsu', [relic('TETSU_ANVIL', 100, 'EARNED_RANK')], 99);
      expect(temiz.ton).toBe('brandGold');
      expect(temiz.kazanilmisDugum).toBe(4);
    });

    it('kazanım kanallı her metin KAZANIM token kümesinden boyanır', () => {
      const sapan = METINLER.filter(
        (m) =>
          (m.gorselDil === 'KAZANIM' && !KAZANIM_TOKENLARI.includes(m.token)) ||
          (m.gorselDil === 'SATIN_ALIM' && !SATIN_ALIM_TOKENLARI.includes(m.token)),
      );
      expect(sapan.map((m) => `${m.kimlik}:${m.gorselDil}:${m.token}`)).toEqual([]);
      // Satın alınan tarafın da bir CÜMLESİ var — gizlemek de yalan olurdu.
      expect(METINLER.some((m) => m.gorselDil === 'SATIN_ALIM')).toBe(true);
    });

    it('kural TEK kaynaktan gelir — kazanim.ts sözlüğü ikinci kez YAZILMAMIŞ', () => {
      const kaynak = yorumsuz(oku(ICERIK_YOLU));
      expect(kaynak).toMatch(/import\s*\{\s*kazanilmisMi\s*\}/);
      // `EARNED_` ön ekiyle elle ikinci bir kafes kurulmuş olmamalı.
      expect(kaynak).not.toMatch(/startsWith\(\s*'EARNED_'\s*\)/);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('§3 YASA-3 — TAVAN SATILAMAZ', () => {
    it('tavan yalnız streak günüdür (davranış)', () => {
      expect(tavan(0)).toBe(0);
      expect(tavan(1)).toBe(1);
      expect(tavan(7)).toBe(7);
      expect(tavan(-5)).toBe(0);
    });

    it('tavan kaynağında paidTier/signalLevel/abonelik OKUNMAZ', () => {
      const kaynak = yorumsuz(oku(ICERIK_YOLU));
      const govde = kaynak.slice(kaynak.indexOf('export function tavan'));
      const fonksiyon = govde.slice(0, govde.indexOf('\n}') + 2);
      expect(fonksiyon).not.toMatch(/paidTier|signalLevel|subscription|abonelik/i);
    });

    it('tavan GERÇEKTEN tutar — zincir varken gün yoksa düğüm açılmaz', () => {
      const relics = [relic('BUSHIDO_ZANSHIN_BLADE', 300, 'EARNED_DROP')];
      expect(hatDerinligi('bushido', relics, 0).dugum).toBe(0);
      const gun3 = hatDerinligi('bushido', relics, 3);
      expect(gun3.dugumHakki).toBe(12);
      expect(gun3.dugum).toBe(3);
      // Tavanın tuttuğu düğüm GİZLENMEZ, yazılır.
      expect(gun3.tavaninTuttugu).toBe(9);
    });

    it('316/640 basamakları tavan olarak KULLANILMADI', () => {
      const kaynak = yorumsuz(oku(ICERIK_YOLU));
      expect(kaynak).not.toMatch(/STREAK_LEVEL_2|STREAK_LEVEL_3/);
      expect(KADEME_DUGUMLERI.every((d) => d <= 12)).toBe(true);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('§4 YASA-4 — EŞİK TEK KAYNAK (ikiz sayı yasak)', () => {
    it('düğüm maliyeti sunucudaki GILD_THRESHOLD ile AYNI', () => {
      const kaynak = yorumsuz(oku(ESIK_KAYNAGI.dosya));
      const m = kaynak.match(new RegExp(`${ESIK_KAYNAGI.sembol}\\s*=\\s*(\\d+)`));
      expect(m).not.toBeNull();
      expect(HAT_DUGUM_MALIYETI).toBe(Number(m![1]));
    });

    it('hat ön ekleri sunucudaki IDENTITY_PREFIXES ile AYNI', () => {
      const kaynak = yorumsuz(oku(ESIK_KAYNAGI.dosya));
      const blok = kaynak.match(/IDENTITY_PREFIXES\s*=\s*\[([^\]]+)\]/);
      expect(blok).not.toBeNull();
      const kaynaktakiler = [...blok![1].matchAll(/'([A-Z_]+)'/g)].map((x) => x[1]);
      expect([...HAT_ON_EKLERI].sort()).toEqual([...kaynaktakiler].sort());
      expect(HATLAR.length).toBe(3); // dördüncü hat İCAT EDİLMEDİ
    });

    it('düğüm hesabı aşağı yuvarlar — yarım düğüm yoktur', () => {
      expect(dugumSayisi(0)).toBe(0);
      expect(dugumSayisi(24)).toBe(0);
      expect(dugumSayisi(25)).toBe(1);
      expect(dugumSayisi(49)).toBe(1);
      expect(dugumSayisi(-10)).toBe(0);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('§5 YASA-5 — ÇIKTI EKONOMİYE DÜŞMEZ', () => {
    it('hiçbir ödül ekonomik etki/para birimi/sıralama/LFA taşımaz', () => {
      const sapan = ODULLER.filter(
        (o) =>
          o.ekonomikEtki !== false ||
          o.paraBirimi !== null ||
          o.siralamaEtkisi !== false ||
          o.lfaTemasi !== false ||
          !CIKTI_ALANLARI.includes(o.alan),
      );
      expect(sapan.map((o) => o.kimlik)).toEqual([]);
      expect(ODULLER.some((o) => o.paraBirimi !== null && PARA_BIRIMLERI.includes(o.paraBirimi)))
        .toBe(false);
    });

    it('ödül metinleri ekonomik vaat sözlüğünden temiz', () => {
      expect(icerenler(odulMetinleri(), YASAK_CIKTI_SOZLUGU)).toEqual([]);
    });

    it('ödül metinleri LFA\'nın DONUK yüzeylerini vaat etmez', () => {
      expect(icerenler(odulMetinleri(), LFA_DONUK_SOZLUGU)).toEqual([]);
    });

    it('bu hattın hiçbir kimliği ÜCRETLİ RAYDA geçmiyor', () => {
      const raylar = [
        oku('src/seed/packdefinition.seed.json'),
        yorumsuz(oku('src/features/subscription/grant/tier-grant.config.ts')),
      ].join('\n');
      const sizanlar = SATIS.yasakKodlar.filter((k) => raylar.includes(k));
      expect(sizanlar).toEqual([]);
      expect(SATIS.satilir).toBe(false);
      expect(SATIS.paket).toBeNull();
      expect(SATIS.teklifRayi).toBe(false);
      expect(SATIS.abonelik).toBe(false);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('§6 YASA-6 — GERİ ALMA YAPIDADIR (bedel sıfır, ekranda yazılı)', () => {
    it('bedel SIFIR, mekanizma TÜREV, harcanan para birimi YOK', () => {
      expect(GERI_ALMA.bedel).toBe(0);
      expect(GERI_ALMA.mekanizma).toBe('TUREV');
      expect(GERI_ALMA.harcananParaBirimi).toBeNull();
    });

    it('ücretsizlik EKRANDA yazılı (metin var ve TR paritesi var)', () => {
      const metin = METINLER.find((m) => m.kimlik === GERI_ALMA.ekranMetniKimligi);
      expect(metin).toBeDefined();
      expect(metin!.enMetin.length).toBeGreaterThan(20);
      expect(metin!.trMetin && metin!.trMetin.length > 20).toBe(true);
    });

    it('modül HİÇBİR harcama/dağıtım kapısı ihraç etmiyor', () => {
      const kapilar = Object.keys(icerik).filter((k) =>
        /harca|spend|allocate|dagit|dağıt|respec|refund/i.test(k),
      );
      expect(kapilar).toEqual([]);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('§7 YASA-7 — SAHTE ACİLİYET + SAKİNLEŞTİRME YOK', () => {
    it('geri sayım / son şans dili YOK', () => {
      expect(icerenler(oyuncuMetinleri(), YASAK_ACILIYET)).toEqual([]);
    });

    it('sakinleştirme dili YOK (TME tonu: zorluk bir MÜLKİYET KANITIDIR)', () => {
      expect(icerenler(oyuncuMetinleri(), YASAK_SAKINLESTIRME)).toEqual([]);
    });

    it('tavan cümlesi kaybı GİZLEMİYOR — kural açıkça yazılı', () => {
      const tavanMetni = METINLER.find((m) => m.kimlik === 'tavan');
      expect(tavanMetni).toBeDefined();
      expect(tavanMetni!.enMetin.toLowerCase()).toMatch(/miss a day/);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('§8 YASA-8 — ESKİ AD SIZMAZ + REFERANS IP ALINMAZ', () => {
    it('oyuncu metninde T18 yasaklı ad (forge/refine) YOK', () => {
      const kacaklar: string[] = [];
      for (const m of oyuncuMetinleri()) {
        for (const yasak of YASAK_ESKI_AD) {
          if (new RegExp(`\\b${yasak}\\w*`, 'i').test(m)) kacaklar.push(`${yasak} ⟵ "${m}"`);
        }
      }
      expect(kacaklar).toEqual([]);
    });

    it('referansın özel isimleri ALINMAMIŞ', () => {
      expect(icerenler(oyuncuMetinleri(), YASAK_REFERANS_IP)).toEqual([]);
    });

    it('mevcut set unvanları DEĞİŞTİRİLMEMİŞ (üstüne inşa edildi)', () => {
      expect(HATLAR.map((h) => h.setUnvani).sort()).toEqual(
        ['STILL HAND', 'STORMBORN', 'UNBROKEN'].sort(),
      );
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('§9 YASA-9 — ÖLÇÜLMEYEN MALİYET EKLENMEZ', () => {
    it('her hareket RDL sözlüğünden bir token ve RDLMotion çağrısı taşır', () => {
      const sapan = HAREKETLER.filter(
        (h) => !RDL_HAREKET_TOKENLARI.includes(h.token) || !h.cagri.startsWith('RDLMotion.'),
      );
      expect(sapan.map((h) => `${h.kimlik}:${h.token}`)).toEqual([]);
    });

    it('doğrudan withAnimation KAÇAĞI yok (Reduce Motion kapısı atlanamaz)', () => {
      const kaynak = yorumsuz(oku(ICERIK_YOLU));
      expect(kaynak).not.toMatch(/withAnimation\(\s*\.(easeInOut|easeOut|spring|linear)/);
    });

    it('ölçümü olmayan efekt YENİ KATMAN ekleyemez — ekliyorsa PARK\'tır', () => {
      const sapan = HAREKETLER.filter(
        (h) => h.msOlcumu === null && h.yeniKatman > 0 && h.durum !== 'PARK-OLCUM',
      );
      expect(sapan.map((h) => `${h.kimlik}:${h.yeniKatman}katman:${h.durum}`)).toEqual([]);
      // Ve PARK sebepsiz olmaz.
      const sebepsiz = HAREKETLER.filter(
        (h) => h.durum === 'PARK-OLCUM' && (!h.parkSebebi || h.parkSebebi.trim().length < 20),
      );
      expect(sebepsiz.map((h) => h.kimlik)).toEqual([]);
      // En az bir hareket ÜRETİLDİ — "hepsini park et" bir üretim değildir…
      // …TEK istisnayla (2. tur, 2026-09-10 akşamı): iOS tabanı ÖLÇÜLDÜ ve
      // KIRMIZI (build 360 · min 107 fps · hitch 14,5 ms/s). O hâlde hepsi
      // park MEŞRUDUR — ama yalnız her park sebebi ÖLÇÜLMÜŞ bir sayı
      // (fps / ms/s) taşıyorsa. "ölçmedim" ile "ölçtüm, kırmızı" aynı şekle
      // sahip olamaz; ikincisi sayısını yazar.
      const hepsiOlculmusParkta = HAREKETLER.every(
        (h) => h.durum === 'PARK-OLCUM' && /\d+\s*fps|ms\/s/i.test(h.parkSebebi ?? ''),
      );
      expect(HAREKETLER.some((h) => h.durum === 'AKTIF') || hepsiOlculmusParkta).toBe(true);
    });

    it('her hareket Reduce Motion hâlini ve yaşam döngüsünü YAZILI taşır', () => {
      const eksik = HAREKETLER.filter(
        (h) => h.reduceMotionHali.trim().length < 20 || h.yasamDongusu.trim().length < 20,
      );
      expect(eksik.map((h) => h.kimlik)).toEqual([]);
    });

    it('repeatForever varsa onDisappear + snap ZORUNLU', () => {
      const sapan = HAREKETLER.filter(
        (h) => h.tekrar === 'REPEAT_FOREVER' && (!h.onDisappearDurur || !h.disablesAnimationsSnap),
      );
      expect(sapan.map((h) => h.kimlik)).toEqual([]);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('§10 YASA-10 — UX ULAŞILABİLİR', () => {
    it('kazanılmış içerik en fazla BİR dokunuş uzakta', () => {
      const uzak = UX_YUZEYLERI.filter((u) => u.dokunusSayisi > 1);
      expect(uzak.map((u) => `${u.kimlik}:${u.dokunusSayisi}`)).toEqual([]);
      expect(UX_YUZEYLERI.some((u) => u.dokunusSayisi === 0)).toBe(true);
    });

    it('dokunulabilir her yüzey ≥44pt ve VoiceOver\'a DÜĞME der', () => {
      const sapan = UX_YUZEYLERI.filter(
        (u) => u.dokunulabilir && (u.dokunmaHedefiPt < 44 || u.voiceOverRolu !== 'DUGME'),
      );
      expect(sapan.map((u) => `${u.kimlik}:${u.dokunmaHedefiPt}:${u.voiceOverRolu}`)).toEqual([]);
    });

    it('her yüzeyin boş durumu İKİ dilde ve DOLU (ZERO LAW: hedefi söyler)', () => {
      const bos = UX_YUZEYLERI.filter(
        (u) => u.bosDurumEN.trim().length === 0 || u.bosDurumTR.trim().length === 0,
      );
      expect(bos.map((u) => u.kimlik)).toEqual([]);
      const codex = UX_YUZEYLERI.find((u) => u.kimlik === 'ux.codex-satiri');
      expect(codex!.bosDurumEN).toMatch(new RegExp(`${HAT_DUGUM_MALIYETI}`));
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('§11 YASA-11 — DİL PARİTESİ', () => {
    it('[K] mühürlü doktrin satırı ÇEVRİLMEZ', () => {
      const sapan = METINLER.filter((m) => m.ceviriMuhru === 'K' && m.trMetin !== null);
      expect(sapan.map((m) => m.kimlik)).toEqual([]);
      expect(METINLER.some((m) => m.ceviriMuhru === 'K')).toBe(true);
    });

    it('normal oyuncu metni TR paritesi TAŞIR', () => {
      const sapan = METINLER.filter(
        (m) => m.ceviriMuhru === null && (!m.trMetin || m.trMetin.trim().length === 0),
      );
      expect(sapan.map((m) => m.kimlik)).toEqual([]);
    });

    it('kademe adları ve mantralar EN kanonik (doktrin sınıfı)', () => {
      const sapan = KADEMELER.filter((k) => !/^[A-Z0-9 ,'’-]+$/.test(k.adEN));
      expect(sapan.map((k) => k.adEN)).toEqual([]);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('§12 YASA-12 — MERDİVEN DÜRÜST (gizli eşik yok)', () => {
    it('kademe düğümleri kesin artan ve her hatta TAM', () => {
      for (let i = 1; i < KADEME_DUGUMLERI.length; i++) {
        expect(KADEME_DUGUMLERI[i]).toBeGreaterThan(KADEME_DUGUMLERI[i - 1]);
      }
      for (const h of HATLAR) {
        const dugumler = KADEMELER.filter((k) => k.hat === h.kimlik).map((k) => k.dugum);
        expect(dugumler).toEqual([...KADEME_DUGUMLERI]);
      }
    });

    it('ilan edilmemiş eşik YOK — her kademe ilan edilen listede', () => {
      const kacak = KADEMELER.filter((k) => !KADEME_DUGUMLERI.includes(k.dugum));
      expect(kacak.map((k) => k.kimlik)).toEqual([]);
    });

    it('açık kademeler düğüm sayısını izler; sonraki kademe GİZLENMEZ', () => {
      expect(acikKademeler('tetsu', 0)).toEqual([]);
      expect(acikKademeler('tetsu', 1).map((k) => k.dugum)).toEqual([1]);
      expect(acikKademeler('tetsu', 5).map((k) => k.dugum)).toEqual([1, 3, 5]);
      expect(sonrakiKademe('tetsu', 5)!.dugum).toBe(8);
      expect(sonrakiKademe('tetsu', 12)).toBeNull();
    });

    it('derinlik AİLE toplamıdır — parça değiştirmek sayacı sıfırlamaz', () => {
      const tekParca = hatDerinligi('bushido', [relic('BUSHIDO_ENSO_BRUSH', 30, 'EARNED_DROP')], 99);
      const aile = hatDerinligi(
        'bushido',
        [
          relic('BUSHIDO_ENSO_BRUSH', 30, 'EARNED_DROP'),
          relic('BUSHIDO_MUSHIN_KEYS', 20, 'EARNED_DROP'),
        ],
        99,
      );
      expect(tekParca.dugum).toBe(1);
      expect(aile.zincir).toBe(50);
      expect(aile.dugum).toBe(2); // parça değişti, sayaç BÜYÜDÜ — sıfırlanmadı
    });

    it('sahip olunmayan (quantity 0) parça sayılmaz; başka hat sızmaz', () => {
      const d = hatDerinligi(
        'tempest',
        [
          relic('TEMPEST_RAIKO_FANG', 40, 'EARNED_DROP', 0),
          relic('TETSU_ANVIL', 100, 'EARNED_DROP'),
        ],
        99,
      );
      expect(d.zincir).toBe(0);
      expect(d.dugum).toBe(0);
    });
  });
});
