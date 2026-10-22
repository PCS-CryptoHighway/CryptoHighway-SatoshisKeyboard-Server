/**
 * KÜNYE NÖBETİ — ÜÇ BLOK · ON YASA
 * ═══════════════════════════════════════════════════════════════════════════
 * 21.6 · içerik hattı · 2026-09-10
 *
 * Bu nöbet bir içeriğin kuralını çiviler: **künye bir reklam değil bir
 * sözleşmedir.** Vaat edilen her satırın arkasında işleyen bir dal olmalı,
 * kilitli satır silinmemeli, kazanılan ile satın alınan aynı görsel dili
 * paylaşmamalı ve künye hiçbir yere "satın al" kapısı açmamalı.
 *
 * ═══ NEDEN DB'SİZ ═════════════════════════════════════════════════════════
 * Derleyici SAF: hiçbir sorgu yapmaz, girdisi telde zaten var olan iki
 * pakettir. Bu depoda test DB'si ajanlar arasında paylaşılıyor ve eşzamanlı
 * koşuda süitler 🔴→🟢→🔴 veriyor (2026-09-09, DURUM.md). Bu nöbet o
 * gürültüye kördür — düşerse SEBEP koddadır.
 *
 * ═══ YASALAR ══════════════════════════════════════════════════════════════
 *   A · KANALSIZ İÇERİK YOK        — her künye ≥1 KAZANIM kanalı taşır ve
 *                                     her kanalın kanıt sembolü canlı kodda VAR.
 *   B · CÜMLE DALDAN GELİR         — dal kaydı ≡ ITEM_BLUEPRINTS; her dalın
 *                                     sembolü kendi dosyasında KOD olarak var.
 *   C · DÜRÜST SESSİZLİK           — dalsız eşya stat cümlesi BASMAZ; hiçbir
 *                                     künye metni vaat/aciliyet kelimesi taşımaz.
 *   D · KAZANILAN ≠ SATIN ALINAN   — brandGold YALNIZ `EARNED_*`; etiket
 *                                     yalnız kazanılmışta.
 *   E · KİLİTLİ SATIR SİLİNMEZ     — şart görünür, deterministik ve sayıyla.
 *   F · KÜNYE SATMAZ               — çıktıda satış/fiyat kapısı YOK.
 *   G · DAL OKUMASI MOTORLA UYUŞUR — künyenin bastığı sayı motorun okuduğu
 *                                     ifadenin AYNASI; ifade değişirse kırılır.
 *   H · AYRIKLIK DONDURULDU        — blueprint ≠ motor olan kalem BELGELİ (Blok 313'ten beri yalnız PRISM);
 *                                     yeni ayrıklık doğarsa kırılır.
 *   I · CANLI KOPYALAR AYRIŞMAZ    — `BASIC_CONSUMABLE_CODES` iki canlı
 *                                     dosyada ve burada AYNI.
 *   J · 0. GÜN AYNASI              — `EARLY_USER_REWARD_ITEMS` ile birebir.
 */

import { sanalDolarMetni } from '../../src/features/sk-cekirdek/para.rules';
import fs from 'fs';
import path from 'path';

import { ITEM_BLUEPRINTS, calculateItemStats } from '../../src/features/items/item.blueprint';
import {
  DAL_KAYDI,
  ERKEN_KULLANICI_KODLARI,
  KANAL_KAYDI,
  KUNYE_MANTRA,
  MERDIVEN_DILI,
  SESSIZLIK_DILI,
  TEMEL_TUKETILIR_KODLAR,
  type KanalKaydi,
} from '../../src/features/items/kunye/kunye.katalog';
import {
  garantiCumlesi,
  garantiYoluHesapla,
  kunyeDerle,
} from '../../src/features/items/kunye/kunye.derle';
import type { KunyeGirdi } from '../../src/features/items/kunye/kunye.types';
import { KAZANIM_SIRASI, kazanilmisMi } from '../../src/features/user/item/kazanim';
import {
  BOOST_CHANCE_PER_SCROLL,
  EQUAL_LEVEL_BONUS,
  MAX_BOOST_SCROLLS,
} from '../../src/features/refinement/refinement.service';
import type { RefinementPreview } from '../../src/features/refinement/refinement.types';

const KOK = process.cwd();
const oku = (rel: string): string => fs.readFileSync(path.join(KOK, rel), 'utf-8');

/**
 * Yorum ayıklayıcı — emsal `tests/lfa/olu-stat-nobeti.test.ts`.
 * "Yorum kodu taklit eder": kusuru ANLATAN yorum kusurun metnini ALINTILAR,
 * bu yüzden metin nöbetleri ÖNCE yorumu atar.
 */
const kodu_ayikla = (src: string): string =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      if (i < 0) return l;
      const once = l.slice(0, i);
      return (once.match(/"/g)?.length ?? 0) % 2 === 1 ? l : once;
    })
    .join('\n');

// ─── Örnek girdiler (saf; hiçbir kayıt okunmaz) ─────────────────────────────

const onizleme = (over: Partial<RefinementPreview> = {}): RefinementPreview => ({
  currentLevel: 0,
  nextLevel: 1,
  currentTier: 'STANDARD',
  nextTier: 'STANDARD',
  currentDisplayLevel: 0,
  nextDisplayLevel: 1,
  baseChance: 90,
  p1xCost: 2_000_000_000,
  goldCost: 1,
  requiresSacrifice: true,
  copyScrollAllowed: true,
  refineFireRequired: 0,
  minSacrificeLevel: 0,
  minSacrificeTier: 'STANDARD',
  equalBonus: 0,
  boostBonus: 0,
  effectiveChance: 90,
  isGuaranteed: false,
  ...over,
});

const girdi = (over: Partial<KunyeGirdi> = {}): KunyeGirdi => ({
  itemCode: 'FIRE_MASTER',
  level: 0,
  quantity: 1,
  availableQuantity: 1,
  acquisition: 'EARNED_EVENT',
  sourceLabel: 'İlk 10.000 oyuncu',
  origin: 'EARNED',
  equipped: false,
  consumable: false,
  onizleme: onizleme(),
  setKodu: null,
  ...over,
});

/** Vaat / sahte aciliyet sözlüğü — künye metinlerinde HİÇBİRİ geçemez. */
const YASAK_DIL = [
  /\bsoon\b/i,
  /\byakında\b/i,
  /last chance/i,
  /son şans/i,
  /\bhurry\b/i,
  /\bacele\b/i,
  /only today/i,
  /sadece bugün/i,
  /limited time/i,
  /süre doluyor/i,
  /countdown/i,
  /geri sayım/i,
];

/** Bir künyedeki TÜM oyuncu-görünür metni topla. */
const tumMetin = (k: ReturnType<typeof kunyeDerle>): string[] =>
  [
    k.mantra,
    k.blok1.cumleEN,
    k.blok1.cumleTR,
    k.blok2.merdivenDisiEN,
    k.blok2.merdivenDisiTR,
    k.blok2.kilitli?.sartEN ?? null,
    k.blok2.kilitli?.sartTR ?? null,
    garantiCumlesi(k.blok2.kilitli, 'EN'),
    garantiCumlesi(k.blok2.kilitli, 'TR'),
    k.blok3.kurbanCumlesiEN,
    k.blok3.kurbanCumlesiTR,
    k.blok3.rozet.etiket,
  ].filter((s): s is string => typeof s === 'string' && s.length > 0);

// ═══════════════════════════════════════════════════════════════════════════

describe('KÜNYE — üç blok sözleşmesi', () => {
  it('🔴 VAKUM: kaynaklar gerçekten okundu ve ayıklayıcı çalışıyor', () => {
    const lfa = kodu_ayikla(oku('src/features/lfa/lfa.service.ts'));
    expect(lfa.length).toBeGreaterThan(3000);
    expect(lfa).toContain('applyItemEffect');
    // Ayıklayıcı gerçekten yorumu atıyor mu (yoksa her yasa yorumla geçerdi):
    expect(kodu_ayikla('// resolveTieredDrop').trim()).toBe('');
    expect(kodu_ayikla('/* fireStackLimit */').trim()).toBe('');
    // Kayıtlar boş değil — boş kayıt her yasayı sessizce geçirirdi:
    expect(Object.keys(DAL_KAYDI).length).toBeGreaterThanOrEqual(8);
    expect(Object.keys(KANAL_KAYDI).length).toBeGreaterThanOrEqual(4);
  });

  // ─── A · KANALSIZ İÇERİK YOK ──────────────────────────────────────────────
  describe('A · KANALSIZ İÇERİK YOK', () => {
    it('her künye en az bir KAZANIM kanalı taşır', () => {
      const ornekler = [
        girdi({ itemCode: 'FIRE_MASTER' }),
        girdi({ itemCode: 'ITM_007', onizleme: null }),
        girdi({ itemCode: 'GOLD', consumable: true, onizleme: null }),
        girdi({ itemCode: 'BUSHIDO_ENSO_BRUSH', onizleme: null, setKodu: 'bushido' }),
      ];
      for (const g of ornekler) {
        const k = kunyeDerle(g);
        expect(k.kanallar.length).toBeGreaterThan(0);
        const kayitlar = KANAL_KAYDI as Record<string, KanalKaydi>;
        const kazanimli = k.kanallar.filter(kod => kayitlar[kod].kazanimMi);
        expect(
          kazanimli.length > 0 ? 'kanal=var' : `kanal=YOK (${g.itemCode})`,
        ).toBe('kanal=var');
      }
    });

    it('0. gün üçlüsü ÜÇÜNCÜ kanalı taşır, diğerleri TAŞIMAZ', () => {
      for (const kod of ERKEN_KULLANICI_KODLARI) {
        expect(kunyeDerle(girdi({ itemCode: kod })).kanallar).toContain('ERKEN_KULLANICI');
      }
      expect(kunyeDerle(girdi({ itemCode: 'PRISM_REFRACTOR' })).kanallar).not.toContain(
        'ERKEN_KULLANICI',
      );
    });

    it('her kanalın KANIT SEMBOLÜ canlı kodda VAR (yorumda değil)', () => {
      for (const [kod, kayit] of Object.entries(KANAL_KAYDI)) {
        const kaynak = kodu_ayikla(oku(kayit.dosya));
        expect(
          kaynak.includes(kayit.sembol) ? `${kod}=canli` : `${kod}=KAYIP`,
        ).toBe(`${kod}=canli`);
      }
    });
  });

  // ─── B · CÜMLE DALDAN GELİR ───────────────────────────────────────────────
  describe('B · CÜMLE DALDAN GELİR', () => {
    it('dal kaydı ≡ ITEM_BLUEPRINTS (iki liste ayrışamaz)', () => {
      const blueprintKodlari = Object.keys(ITEM_BLUEPRINTS).sort();
      const dalKodlari = Object.keys(DAL_KAYDI).sort();
      expect(dalKodlari).toEqual(blueprintKodlari);
    });

    it('her dalın SEMBOLÜ kendi dosyasında KOD olarak var', () => {
      for (const [kod, dal] of Object.entries(DAL_KAYDI)) {
        const kaynak = kodu_ayikla(oku(dal.dosya));
        expect(
          kaynak.includes(dal.sembol) ? `${kod}=dal-canli` : `${kod}=dal-KAYIP`,
        ).toBe(`${kod}=dal-canli`);
      }
    });

    it('DOLU blok ① cümlesi motorun okuduğu SAYIYI taşır', () => {
      const k = kunyeDerle(girdi({ itemCode: 'PRISM_REFRACTOR', level: 1010 }));
      expect(k.blok1.hal).toBe('DOLU');
      expect(k.blok1.deger).toBe(1020); // phaseBaseMul = 10 + level
      expect(k.blok1.cumleEN).toContain('1,020');
      expect(k.blok1.cumleTR).toContain('1.020');
      expect(k.blok1.dalKaniti?.sembol).toBe('phaseBaseMul');
    });
  });

  // ─── C · DÜRÜST SESSİZLİK ─────────────────────────────────────────────────
  describe('C · DÜRÜST SESSİZLİK', () => {
    it('dalsız eşya STAT CÜMLESİ BASMAZ ve sebebini yazar', () => {
      const k = kunyeDerle(girdi({ itemCode: 'ITM_007', onizleme: null }));
      expect(k.blok1.hal).toBe('SESSIZ');
      expect(k.blok1.deger).toBeNull();
      expect(k.blok1.statAnahtari).toBeNull();
      expect(k.blok1.dalKaniti).toBeNull();
      expect(k.blok1.sessizlikSebebi).toBe('ISLEVSIZ_DONANIM');
      expect(k.blok1.cumleEN).toBe(SESSIZLIK_DILI.ISLEVSIZ_DONANIM.EN);
      // Ve sessizlik cümlesi bir SAYI taşımaz — sayı bir stat iddiasıdır.
      expect(k.blok1.cumleEN).not.toMatch(/\d/);
    });

    it('kimlik parçası KOZMETİK sebebiyle susar (güç iddiası yok)', () => {
      const k = kunyeDerle(
        girdi({ itemCode: 'TETSU_ANVIL', onizleme: null, setKodu: 'tetsu' }),
      );
      expect(k.blok1.sessizlikSebebi).toBe('KOZMETIK_SET');
      expect(k.blok3.set).toEqual({ kod: 'tetsu', kozmetikMi: true });
    });

    it('UYUYAN hâl DÜRÜSTÇE yazılır — 0. gün hediyesi fire yığını tutmaz', () => {
      const k = kunyeDerle(girdi({ itemCode: 'FIRE_MASTER', level: 0 }));
      expect(k.blok1.hal).toBe('UYUYAN');
      expect(k.blok1.deger).toBe(0);
      expect(k.blok1.cumleEN).toBe(DAL_KAYDI.FIRE_MASTER.uyuyanEN);
      // UYUYAN cümlesi bir MİKTAR VAAT ETMEZ:
      expect(k.blok1.cumleEN).not.toMatch(/\{n\}/);
    });

    it('hiçbir künye metni VAAT ya da SAHTE ACİLİYET taşımaz', () => {
      const ornekler = [
        girdi({ itemCode: 'FIRE_MASTER', level: 0 }),
        girdi({ itemCode: 'KEYBOARD', level: 1010, onizleme: onizleme({ baseChance: 5 }) }),
        girdi({ itemCode: 'ITM_007', onizleme: null }),
        girdi({ itemCode: 'GOLD', consumable: true, onizleme: null }),
      ];
      for (const g of ornekler) {
        for (const metin of tumMetin(kunyeDerle(g))) {
          for (const yasak of YASAK_DIL) {
            expect(
              yasak.test(metin) ? `IHLAL:${metin}` : 'temiz',
            ).toBe('temiz');
          }
        }
      }
    });
  });

  // ─── D · KAZANILAN ≠ SATIN ALINAN ─────────────────────────────────────────
  describe('D · KAZANILAN ≠ SATIN ALINAN', () => {
    it('brandGold YALNIZ EARNED_* izde basılır — sözlüğün TAMAMI taranır', () => {
      for (const iz of KAZANIM_SIRASI) {
        const k = kunyeDerle(girdi({ acquisition: iz, sourceLabel: 'Sezon 3 · Rütbe 12' }));
        const beklenen = kazanilmisMi(iz) ? 'brandGold' : 'notr';
        expect(`${iz}:${k.blok3.rozet.token}`).toBe(`${iz}:${beklenen}`);
        expect(k.blok3.rozet.basar).toBe(kazanilmisMi(iz));
      }
    });

    it('köken etiketi kazanılmamış izde GÖSTERİLMEZ (uydurma köken yok)', () => {
      const satin = kunyeDerle(
        girdi({ acquisition: 'PURCHASED_CASH', sourceLabel: 'Paket' }),
      );
      expect(satin.blok3.rozet.etiket).toBeNull();
      const kazanilmis = kunyeDerle(
        girdi({ acquisition: 'EARNED_RANK', sourceLabel: 'Sıralama · Ancient' }),
      );
      expect(kazanilmis.blok3.rozet.etiket).toBe('Sıralama · Ancient');
    });

    it('rezerve kopya sayısı DÜRÜST — kullanılabilir ≠ toplam', () => {
      const k = kunyeDerle(girdi({ quantity: 5, availableQuantity: 2 }));
      expect(k.blok3.kopya).toEqual({ toplam: 5, kullanilabilir: 2, rezerve: 3 });
    });
  });

  // ─── E · KİLİTLİ SATIR SİLİNMEZ ───────────────────────────────────────────
  describe('E · KİLİTLİ SATIR SİLİNMEZ', () => {
    it('şart HER ZAMAN görünür ve sayı taşır (şans %100 olmasa bile)', () => {
      for (const taban of [1, 5, 50, 90, 100]) {
        const k = kunyeDerle(girdi({ onizleme: onizleme({ baseChance: taban }) }));
        expect(k.blok2.kilitli).not.toBeNull();
        expect(k.blok2.kilitli!.sartEN).toMatch(/\$20,000,000\.00 \+/);
        expect(k.blok2.kilitli!.sartEN).toMatch(/Reforge Fire \+0 or higher/);
        expect(k.blok2.sonraki?.tabanSans).toBe(taban);
      }
    });

    it('garanti yolu DETERMİNİSTİK ve sabitler SERVİSTEN gelir', () => {
      /**
       * 🔴 SEBEP ÖNCE BASILIR. Bu worktree'de başka hatlar EŞZAMANLI koşuyor
       * ve `refinement.service.ts` şu an başka bir ajanın mutasyon kampanyası
       * altında (ölçüldü 2026-09-10: `effectiveChance` satırından
       * `totalBoostChance` kaldırılmış hâlde bulundu). O kampanya sabitleri
       * oynatırsa aşağıdaki beklentiler düşer — ve düşüşün SEBEBİ bu satırda
       * görünür, benim hesabımda değil ("kapı düşünce SEBEP basar").
       */
      expect(`${EQUAL_LEVEL_BONUS}/${BOOST_CHANCE_PER_SCROLL}/${MAX_BOOST_SCROLLS}`).toBe(
        '50/5/5',
      );
      // Kural iki yerde durmaz: hesap servisin kendi sabitlerini kullanır.
      expect(garantiYoluHesapla(100)).toEqual({ esitKurban: true, boostScroll: 0 });
      expect(garantiYoluHesapla(50)).toEqual({ esitKurban: true, boostScroll: 0 });
      expect(garantiYoluHesapla(45)).toEqual({ esitKurban: true, boostScroll: 1 });
      const enDusuk = 100 - EQUAL_LEVEL_BONUS - MAX_BOOST_SCROLLS * BOOST_CHANCE_PER_SCROLL;
      expect(garantiYoluHesapla(enDusuk)).toEqual({
        esitKurban: true,
        boostScroll: MAX_BOOST_SCROLLS,
      });
      // Yasal azaminin ALTINDA %100 yolu yoktur ve künye "garanti" DEMEZ.
      expect(garantiYoluHesapla(enDusuk - 1)).toBeNull();
    });

    it('garanti cümlesi "şans" değil YOL anlatır', () => {
      const k = kunyeDerle(girdi({ onizleme: onizleme({ baseChance: 45 }) }));
      const cumle = garantiCumlesi(k.blok2.kilitli, 'EN');
      expect(cumle).toBe(MERDIVEN_DILI.garantiEN.replace('{boost}', '1'));
      expect(cumle).toContain('100%');
      expect(cumle).not.toMatch(/luck|chance|odds/i);
    });

    it('merdivene girmeyen eşya bunu SÖYLER — 400 bir hata gibi gösterilmez', () => {
      const k = kunyeDerle(girdi({ itemCode: 'ITM_007', onizleme: null }));
      expect(k.blok2.merdivendeMi).toBe(false);
      expect(k.blok2.kilitli).toBeNull();
      expect(k.blok2.merdivenDisiEN).toBe(MERDIVEN_DILI.disaridaEN);
      expect(k.blok3.kurbanRolu).toBe('YOK');
    });
  });

  // ─── F · KÜNYE SATMAZ ─────────────────────────────────────────────────────
  describe('F · KÜNYE SATMAZ', () => {
    it('çıktıda satış/kapı alanı YOK — künye bir vitrin değil bir sicildir', () => {
      const k = kunyeDerle(girdi());
      const anahtarlar: string[] = [];
      const gez = (o: unknown): void => {
        if (o && typeof o === 'object' && !Array.isArray(o)) {
          for (const [ad, deger] of Object.entries(o as Record<string, unknown>)) {
            anahtarlar.push(ad);
            gez(deger);
          }
        }
      };
      gez(k);
      const satisKapisi = anahtarlar.filter(a =>
        /buy|purchase|satinal|checkout|storefront|offer|productId|sku|price|usd/i.test(a),
      );
      expect(satisKapisi).toEqual([]);
      // P1X yalnız Reforge'un ZATEN var olan BEDELİ olarak OKUNUR:
      expect(k.blok2.sonraki?.p1xCost).toBe(2_000_000_000);
      // 2026-10-02 (h.34): bedel oyuncuya sanal $ yazılır (P1X adı görünmez) —
      // `$` YALNIZ şart cümlesindeki o bedeldir ve bedelin kendisine eşittir;
      // başka hiçbir alanda `$` (fiyat etiketi) yok.
      // KARAR 52: her blok kendi dilinin kuralıyla — EN `$20,000,000.00`, TR
      // `$20.000.000,00` (TR cümlede gold da TR: tek ayraç sistemi).
      const bedel = sanalDolarMetni(2_000_000_000, 'en');
      const bedelTR = sanalDolarMetni(2_000_000_000, 'tr');
      expect(bedel).toBe('$20,000,000.00');
      expect(bedelTR).toBe('$20.000.000,00');
      expect(k.blok2.kilitli?.sartEN).toContain(`· ${bedel} +`);
      expect(k.blok2.kilitli?.sartTR).toContain(`· ${bedelTR} +`);
      expect(k.blok2.kilitli?.sartTR).not.toMatch(/\d,\d{3}/);
      const sartsiz = JSON.parse(JSON.stringify(k));
      delete sartsiz.blok2.kilitli.sartEN;
      delete sartsiz.blok2.kilitli.sartTR;
      expect(JSON.stringify(sartsiz)).not.toMatch(/\$\d/);
      expect(`${k.blok2.kilitli?.sartEN}`.split(bedel).join('')).not.toMatch(/\$\d/);
      expect(`${k.blok2.kilitli?.sartTR}`.split(bedelTR).join('')).not.toMatch(/\$\d/);
    });

    it('mantra bir vaat değil bir SÖZLEŞME cümlesidir', () => {
      expect(KUNYE_MANTRA).toContain('branch that runs');
      for (const yasak of YASAK_DIL) expect(yasak.test(KUNYE_MANTRA)).toBe(false);
    });
  });

  // ─── G · DAL OKUMASI MOTORLA UYUŞUR ───────────────────────────────────────
  describe('G · DAL OKUMASI MOTORLA UYUŞUR', () => {
    const AYNA: Record<string, { dosya: string; desen: RegExp }> = {
      ATACK_MASTER: {
        dosya: 'src/features/lfa/lfa.service.ts',
        desen: /effects\.comboDamageBonus\s*\+=\s*stats\.comboDamageBonus/,
      },
      APS_MASTER: {
        dosya: 'src/features/lfa/lfa.service.ts',
        desen: /cpsMasterLimit\s*=\s*Math\.max\(effects\.cpsMasterLimit,\s*level\)/,
      },
      OMEGATSU_MASTER: {
        dosya: 'src/features/lfa/lfa.redis.ts',
        desen: /BigInt\(Math\.max\(1,\s*omegatsuItemMul\)\)/,
      },
      FIRE_MASTER: {
        dosya: 'src/features/lfa/lfa.redis.ts',
        desen: /fireStacks\s*<\s*fireStackLimit/,
      },
      PRISM_REFRACTOR: {
        dosya: 'src/features/lfa/lfa.redis.ts',
        desen: /10n\s*\+\s*BigInt\(Math\.max\(0,\s*phaseMultiplierBonus\)\)/,
      },
      ULTIMATE_MASTER: {
        dosya: 'src/features/lfa/lfa.service.ts',
        desen: /hamOdul\.mul\(effects\.goldBonusPercent\)\.div\(100\)/,
      },
      KEYBOARD: {
        dosya: 'src/features/leverage/deployment/deployment.service.ts',
        desen: /leverage:\s*cappedLevel\s*\+\s*1/,
      },
      REFINE_MASTER: {
        dosya: 'src/features/refinement/refinement.service.ts',
        desen: /effectiveRefineMasterLevel\s*<\s*currentLevel/,
      },
    };

    it('sekiz dalın da MOTOR İFADESİ kaynakta duruyor', () => {
      expect(Object.keys(AYNA).sort()).toEqual(Object.keys(DAL_KAYDI).sort());
      for (const [kod, { dosya, desen }] of Object.entries(AYNA)) {
        const kaynak = kodu_ayikla(oku(dosya));
        expect(desen.test(kaynak) ? `${kod}=ayna` : `${kod}=AYRIŞTI`).toBe(`${kod}=ayna`);
      }
    });

    it('KEYBOARD tavanı künyede de tutuyor (11010 üstü yalan basmaz)', () => {
      expect(DAL_KAYDI.KEYBOARD.oku(11010)).toBe(11011);
      expect(DAL_KAYDI.KEYBOARD.oku(99999)).toBe(11011);
      const kaynak = kodu_ayikla(oku('src/features/leverage/deployment/deployment.service.ts'));
      expect(kaynak).toMatch(/MAX_KEYBOARD_LEVEL\s*=\s*11010/);
    });
  });

  // ─── H · AYRIKLIK DONDURULDU ──────────────────────────────────────────────
  describe('H · BLUEPRINT ↔ MOTOR AYRIKLIĞI DONDURULDU', () => {
    /**
     * Vitrin ile motor ayrışan kalem. Liste bir AF değil bir DEFTERDİR:
     * yeni bir ayrıklık doğarsa test kırılır, buradaki biri kapanırsa da
     * kırılır (emsal: `olu-stat-nobeti` istisna listesi).
     * Blok 313: OMEGATSU_MASTER KAPANDI — blueprint taban 0 + `minStats` 1 ⇒
     * `calculateItemStats` = max(1, level) = motor (orkestra kararı; motor aynen).
     */
    const BILINEN_AYRIKLIK: Record<string, string> = {
      PRISM_REFRACTOR:
        'blueprint BONUSU taşır (level); künye motorun TABAN+bonus sonucunu basar (10+level)',
    };

    const ORNEK_SEVIYELER = [0, 5, 1010];

    it('ayrık OLMAYAN yedi kalemde blueprint = motor okuması', () => {
      for (const [kod, dal] of Object.entries(DAL_KAYDI)) {
        if (kod in BILINEN_AYRIKLIK) continue;
        for (const lvl of ORNEK_SEVIYELER) {
          const stat = calculateItemStats(kod, lvl);
          expect(stat).not.toBeNull();
          const blueprintDeger = stat![dal.blueprintAnahtari];
          expect(`${kod}@${lvl}:${blueprintDeger}`).toBe(`${kod}@${lvl}:${dal.oku(lvl)}`);
        }
      }
    });

    it('belgeli ayrıklık GERÇEKTEN ayrık (kapanırsa bu nöbet kırılır)', () => {
      for (const kod of Object.keys(BILINEN_AYRIKLIK)) {
        const dal = DAL_KAYDI[kod];
        const ayriklar = [5, 1010].filter(lvl => {
          const stat = calculateItemStats(kod, lvl);
          return stat![dal.blueprintAnahtari] !== dal.oku(lvl);
        });
        expect(`${kod}:${ayriklar.length}`).toBe(`${kod}:2`);
      }
      expect(Object.keys(BILINEN_AYRIKLIK).sort()).toEqual(['PRISM_REFRACTOR']);
    });

    /**
     * 🔴 BU YASA NÖBETİN İLK KOŞUSUNDA DOĞDU. Karşılaştırmayı yazarken
     * `statAnahtari` ile `ITEM_BLUEPRINTS.baseStats` anahtarını AYNI sandım;
     * test `APS_MASTER@0:undefined` diye kırıldı. Yani aynı büyüklüğün iki
     * adı var ve hiçbir yer bunu yazmıyordu. Artık yazıyor ve donuk:
     * bir yeniden-adlandırma sessizce geçemez.
     */
    it('vitrin adı ↔ motor adı ayrışması BELGELİ (3 kalem)', () => {
      const farkli = Object.entries(DAL_KAYDI)
        .filter(([, d]) => d.statAnahtari !== d.blueprintAnahtari)
        .map(([kod]) => kod)
        .sort();
      expect(farkli).toEqual(['APS_MASTER', 'OMEGATSU_MASTER', 'REFINE_MASTER']);
      // Ve her iki ad da GERÇEK: blueprint adı stat çıktısında bulunmalı.
      for (const [kod, dal] of Object.entries(DAL_KAYDI)) {
        const stat = calculateItemStats(kod, 3);
        expect(`${kod}:${dal.blueprintAnahtari in stat!}`).toBe(`${kod}:true`);
      }
    });
  });

  // ─── I/J · CANLI KOPYALAR AYRIŞMAZ ────────────────────────────────────────
  describe('I/J · AYNALAR', () => {
    it('BASIC_CONSUMABLE_CODES iki canlı dosyada ve burada AYNI', () => {
      const cikar = (rel: string): string[] => {
        const kaynak = kodu_ayikla(oku(rel));
        const m = kaynak.match(/BASIC_CONSUMABLE_CODES\s*=\s*\[([^\]]+)\]/);
        expect(m).not.toBeNull();
        return m![1]
          .split(',')
          .map(s => s.trim().replace(/^['"]|['"]$/g, ''))
          .filter(Boolean);
      };
      const drop = cikar('src/features/lfa/lfa.drop.ts');
      const worker = cikar('src/workers/lfa-leaderboard-reward.worker.ts');
      expect(drop).toEqual(worker);
      expect(drop).toEqual([...TEMEL_TUKETILIR_KODLAR]);
    });

    it('0. gün üçlüsü kaynak dosyayla BİREBİR', () => {
      const kaynak = kodu_ayikla(oku('src/features/reward/early-user-reward.service.ts'));
      const m = kaynak.match(/EARLY_USER_REWARD_ITEMS\s*=\s*\[([^\]]+)\]/);
      expect(m).not.toBeNull();
      const canli = m![1]
        .split(',')
        .map(s => s.trim().replace(/^['"]|['"]$/g, ''))
        .filter(Boolean);
      expect(canli).toEqual([...ERKEN_KULLANICI_KODLARI]);
    });

    it('misafir istisnası HÂLÂ orada — 0. gün künyesi boş doğabilir', () => {
      const kaynak = kodu_ayikla(oku('src/features/reward/early-user-reward.service.ts'));
      expect(kaynak).toMatch(/if\s*\(!user\?\.email\)/);
    });
  });
});
