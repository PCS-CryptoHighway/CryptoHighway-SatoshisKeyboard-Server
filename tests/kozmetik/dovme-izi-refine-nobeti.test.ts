/**
 * DÖVME İZİ — REFİNE EDİLEBİLİRLİK NÖBETİ (F1–F6).
 * Kapı: src/features/user/item/kanit-raflari.katalog.ts (FORGE_MARK + ELDE_DIL)
 *
 * ═══ NEDEN BU NÖBET VAR — VARLIK SORGUSU KÖRDÜ (2026-09-11) ═══════════════
 * Kardeş nöbet (kanit-raflari.test.ts, K1) 38/38 YEŞİLDİ ve katalog yine de
 * ÖLÜ bir karo taşıyordu: "CARRY ONE BUSHIDO RELIC TO PARAGON", kanal
 * "Quantum Reforge · BUSHIDO hattı". K1 sembolün VARLIĞINI sınıyordu
 * (`BUSHIDO_ZANSHIN_BLADE` leaderboard.service.ts'te geçiyor mu — evet) ve o
 * soru yanlış soruydu. Doğru soru: adı yazılan kanal o eşyayı TAŞIYABİLİYOR
 * mu? Ocak `if (!ITEM_BLUEPRINTS[itemCode]) throw NOT_REFINEABLE` diyor ve
 * ITEM_BLUEPRINTS'te tek bir relik yok. Adı yazılan kanal karoyu ASLA açamazdı.
 *
 * Bu dosya o soruyu sorar: kanalı "Quantum Reforge" olan her karonun hedef
 * kümesi `Object.keys(ITEM_BLUEPRINTS)` ile KESİŞİR ve ona ALT KÜMEDİR.
 * Kaynak regex değil GERÇEK İMPORT: blueprint değişirse nöbet onu görür.
 *
 * ⚠ Bu nöbet DB'ye dokunmaz (saf modüller: katalog + blueprint + kazanim.ts +
 *   dosya okuma). Yorumlar ayıklanarak aranır (yorum kodu taklit eder).
 */

import * as fs from 'fs';
import * as path from 'path';
import { ITEM_BLUEPRINTS } from '../../src/features/items/item.blueprint';
import { DOKTRIN_RELIK_ONEKLERI } from '../../src/features/lfa/relik-onekleri';
import { kazanilmisMi } from '../../src/features/user/item/kazanim';
import {
  KANIT_RAFLARI,
  DOVME_HEDEF_KUMESI,
  ELDE_DIL,
  RAF_UX,
  RafKarosu,
} from '../../src/features/user/item/kanit-raflari.katalog';

const KOK = path.resolve(__dirname, '../..');
const REFINEMENT = 'src/features/refinement/refinement.service.ts';

function yorumsuz(kaynak: string): string {
  return kaynak
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
}

function kaynakOku(goreliYol: string): string {
  const tam = path.join(KOK, goreliYol);
  if (!fs.existsSync(tam)) throw new Error(`ÇAPA DOSYASI YOK: ${goreliYol}`);
  return yorumsuz(fs.readFileSync(tam, 'utf8'));
}

/** Canlı sayısal sabiti KAYNAKTAN oku — katalog kopyalayamaz, EŞLEŞMEK zorundadır. */
function canliSabit(goreliYol: string, sembol: string): number {
  const eslesme = kaynakOku(goreliYol).match(
    new RegExp(`\\b${sembol}\\s*(?::\\s*number)?\\s*=\\s*(-?\\d+)`),
  );
  if (!eslesme) throw new Error(`CANLI SABİT OKUNAMADI: ${sembol} @ ${goreliYol}`);
  return Number(eslesme[1]);
}

const forge = KANIT_RAFLARI.find(r => r.kod === 'forge_mark')!;
const REFORGE_KAROLARI: RafKarosu[] = KANIT_RAFLARI.flatMap(r => r.karolar).filter(k =>
  /quantum reforge/i.test(k.kanal),
);
const REFINE_EDILEBILIR = new Set(Object.keys(ITEM_BLUEPRINTS));
const relikMi = (kod: string) => DOKTRIN_RELIK_ONEKLERI.some(onek => kod.startsWith(onek));

describe('DÖVME İZİ — REFİNE EDİLEBİLİRLİK NÖBETİ', () => {
  it('VAKUM · en az bir "Quantum Reforge" karosu var ve blueprint boş değil', () => {
    // Boş küme üstünde her "her karo için" yasası tautolojik yeşildir.
    expect(REFORGE_KAROLARI.length).toBeGreaterThan(0);
    expect(REFINE_EDILEBILIR.size).toBeGreaterThan(0);
    expect(forge).toBeDefined();
  });

  /* ─────────────────────────────────────────────────────────────────────
   * YASA-F1 · VARLIK DEĞİL, REFİNE EDİLEBİLİRLİK
   * Kanalı Quantum Reforge olan karo, ocağın TAŞIYABİLDİĞİ bir küme adlandırır.
   * ───────────────────────────────────────────────────────────────────── */
  describe('YASA-F1 · REFİNE EDİLEBİLİRLİK', () => {
    it.each(REFORGE_KAROLARI.map(k => [k.kod, k] as [string, RafKarosu]))(
      '%s · hedef kümesi Object.keys(ITEM_BLUEPRINTS) ile KESİŞİR (boş değil)',
      (_kod, karo) => {
        expect(karo.hedefKumesi).toBeDefined();
        expect(karo.hedefKumesi!.length).toBeGreaterThan(0);
        const kesisim = karo.hedefKumesi!.filter(kod => REFINE_EDILEBILIR.has(kod));
        expect(kesisim.length).toBeGreaterThan(0);
      },
    );

    it.each(REFORGE_KAROLARI.map(k => [k.kod, k] as [string, RafKarosu]))(
      '%s · hedef kümesinde ÖLÜ ÜYE yok — her kod refine edilebilir (alt küme)',
      (_kod, karo) => {
        const olu = karo.hedefKumesi!.filter(kod => !REFINE_EDILEBILIR.has(kod));
        expect(olu).toEqual([]);
      },
    );

    it('katalogun iddiası canlı anahtar kümesine EŞİT — sessiz eksik iddia da yok', () => {
      expect([...DOVME_HEDEF_KUMESI].sort()).toEqual([...REFINE_EDILEBILIR].sort());
    });

    it('ocak gerçekten blueprint dışını REDDEDİYOR (NOT_REFINEABLE kapısı kaynakta)', () => {
      const kaynak = kaynakOku(REFINEMENT);
      expect(kaynak).toMatch(/if\s*\(\s*!ITEM_BLUEPRINTS\[[^\]]+\]\s*\)/);
      expect(kaynak).toContain("'NOT_REFINEABLE'");
    });
  });

  /* ─────────────────────────────────────────────────────────────────────
   * YASA-F2 · RELİK OCAĞA GİRMEZ (yön yasağı)
   * Relik = stat'sız kostüm; blueprint = stat şeması. Relikleri blueprint'e
   * eklemek pay-to-win kapısı açar — YASAK YÖN.
   * ───────────────────────────────────────────────────────────────────── */
  describe('YASA-F2 · RELİK OCAĞA GİRMEZ', () => {
    it('ITEM_BLUEPRINTS hiçbir doktrin reliği taşımaz', () => {
      const relikler = [...REFINE_EDILEBILIR].filter(relikMi);
      expect(relikler).toEqual([]);
    });

    it('hiçbir Quantum Reforge karosunun hedef kümesinde relik yok', () => {
      for (const karo of REFORGE_KAROLARI) {
        expect(karo.hedefKumesi!.filter(relikMi)).toEqual([]);
      }
    });

    it('relik önekleri saf modülden gelir ve üç hattı sayar', () => {
      expect(DOKTRIN_RELIK_ONEKLERI.length).toBe(3);
      for (const onek of DOKTRIN_RELIK_ONEKLERI) expect(onek.endsWith('_')).toBe(true);
    });
  });

  /* ─────────────────────────────────────────────────────────────────────
   * YASA-F3 · ŞART KANALLA UYUMLU — ölü yazım geri dönemez
   * Quantum Reforge karosunun oyuncu-görünür metni bir relik hattını
   * hedef gösteremez: adı yazılan kanal onu taşıyamaz.
   * ───────────────────────────────────────────────────────────────────── */
  describe('YASA-F3 · ŞART KANALLA UYUMLU', () => {
    const HAT_ADLARI = DOKTRIN_RELIK_ONEKLERI.map(o => o.replace(/_$/, ''));
    const hatKalibi = new RegExp(`\\b(${HAT_ADLARI.join('|')})\\b`, 'i');

    it.each(REFORGE_KAROLARI.map(k => [k.kod, k] as [string, RafKarosu]))(
      '%s · ad / şart / mantra / kanal bir relik hattını ADLANDIRMAZ',
      (_kod, karo) => {
        for (const metin of [karo.adEN, karo.adTR, karo.mantraEN, karo.sart.en, karo.sart.tr, karo.kanal]) {
          expect(metin).not.toMatch(hatKalibi);
        }
      },
    );

    it('şart "kazanılmış parça" der — çerçeve parçaya değil BASAMAĞA bağlıdır', () => {
      for (const karo of forge.karolar) {
        expect(karo.sart.en.toUpperCase()).toContain('EARNED');
        expect(karo.sart.tr.toUpperCase()).toContain('KAZANILMIŞ');
      }
    });

    it('raf metni bir "relik" ya da "relic" hedefi taşımaz (parça-bağımsız çerçeve)', () => {
      const metinler = [forge.aciklamaEN, forge.aciklamaTR, forge.bosDurumEN, forge.bosDurumTR,
        ...forge.karolar.flatMap(k => [k.sart.en, k.sart.tr])];
      for (const metin of metinler) expect(metin).not.toMatch(/\brelic\b|\brelik\b/i);
    });
  });

  /* ─────────────────────────────────────────────────────────────────────
   * YASA-F4 · EŞİK BASAMAKTIR — üç karo, üç canlı tier sınırı, artan sırada
   * ───────────────────────────────────────────────────────────────────── */
  describe('YASA-F4 · EŞİK BASAMAKTIR', () => {
    it('forge rafı ÜÇ karo taşır — Paragon +0 · Ancient +0 · Primal +0', () => {
      expect(forge.karolar.map(k => k.kod)).toEqual([
        'forge_mark_paragon', 'forge_mark_ancient', 'forge_mark_primal',
      ]);
      expect(forge.hedef).toBe(forge.karolar.length);
    });

    it.each(forge.karolar.map(k => [k.kod, k] as [string, RafKarosu]))(
      '%s · eşik canlı sabite EŞİT (katalog kopyalayamaz)',
      (_kod, karo) => {
        expect(karo.esikSembolu).toBeDefined();
        expect(karo.esik).toBe(canliSabit(REFINEMENT, karo.esikSembolu!));
      },
    );

    it('eşikler kesin artan — basamak basamağı içerir (11010 ≥ 1010 ≥ 10)', () => {
      const esikler = forge.karolar.map(k => k.esik!);
      for (let i = 1; i < esikler.length; i++) expect(esikler[i]).toBeGreaterThan(esikler[i - 1]);
      expect(esikler[0]).toBe(forge.esik);
    });

    it('üç sembol üç FARKLI tier sınırıdır ve getTier aynı sırayla okur', () => {
      const semboller = forge.karolar.map(k => k.esikSembolu!);
      expect(new Set(semboller).size).toBe(3);
      const kaynak = kaynakOku(REFINEMENT);
      const sira = semboller.map(s => kaynak.search(new RegExp(`if\\s*\\(\\s*level\\s*<\\s*${s}\\s*\\)`)));
      for (const konum of sira) expect(konum).toBeGreaterThan(-1);
      for (let i = 1; i < sira.length; i++) expect(sira[i]).toBeGreaterThan(sira[i - 1]);
    });

    it('Paragon +0 eşiği deterministik bölgede (calcBaseChance → 100) ve Primal tavandır', () => {
      const kaynak = kaynakOku(REFINEMENT);
      expect(kaynak).toMatch(/if\s*\(\s*level\s*<\s*STANDARD_MAX\s*\)\s*return\s+100/);
      expect(kaynak).toMatch(/currentLevel\s*>=\s*ANCIENT_MAX/);
      expect(kaynak).toContain("'ALREADY_MAX_LEVEL'");
    });
  });

  /* ─────────────────────────────────────────────────────────────────────
   * YASA-F5 · KANIT KÖKENDEN — çerçeveyi basamak açar, çipi kazanım izi
   * ───────────────────────────────────────────────────────────────────── */
  describe('YASA-F5 · KANIT KÖKENDEN', () => {
    it('forge rafı kazanım kafesini (kazanilmisMi) tanım rolüyle çapalar', () => {
      const capa = forge.capalar.find(c => c.sembol === 'kazanilmisMi');
      expect(capa).toBeDefined();
      expect(capa!.rol).toBe('tanim');
      expect(capa!.dosya).toBe('src/features/user/item/kazanim.ts');
    });

    it('kafes tek satırdır: EARNED_* rozet basar, öteki hiçbir iz basmaz', () => {
      for (const iz of ['EARNED_DROP', 'EARNED_RANK', 'EARNED_EVENT']) expect(kazanilmisMi(iz)).toBe(true);
      for (const iz of ['UNKNOWN', 'PURCHASED_GOLD', 'PURCHASED_CASH', 'GRANT_SUB']) {
        expect(kazanilmisMi(iz)).toBe(false);
      }
    });

    it('yükseltme izi TAŞIR, üretmez — ocak yeni satıra hedefin acquisition’ını yazar', () => {
      const kaynak = kaynakOku(REFINEMENT);
      expect(kaynak).toMatch(/acquisition:\s*targetItem\.acquisition/);
      // Yükseltme bir kazanım DEĞİLDİR: ocak hiçbir yerde EARNED_* literali YAZMAZ.
      expect(kaynak).not.toMatch(/acquisition:\s*'EARNED_/);
    });

    it('üç yan kanal kazanım izi YAZAR — tahta ödülü EARNED_RANK, düşüş EARNED_DROP', () => {
      const worker = kaynakOku('src/workers/lfa-leaderboard-reward.worker.ts');
      const drop = kaynakOku('src/features/lfa/lfa.drop.ts');
      expect(worker).toMatch(/acquisition:\s*'EARNED_RANK'/);
      expect(drop).toMatch(/acquisition:\s*'EARNED_DROP'/);
      // Tahta ödülü basamağı sabit tablodan: 4–10 → 10, 2–3 → 1010, 1 → 11010.
      expect(worker).toMatch(/rankStart:\s*4,\s*rankEnd:\s*10,[^}]*level:\s*10\b/);
      expect(worker).toMatch(/rankStart:\s*2,\s*rankEnd:\s*3,[^}]*level:\s*1010\b/);
      expect(worker).toMatch(/rankStart:\s*1,\s*rankEnd:\s*1,[^}]*level:\s*11010\b/);
      // Düşüş basamağı: TIER_LEVEL_MAP Paragon/Ancient/Primal aynı üç sayı.
      expect(drop).toMatch(/Paragon:\s*10\b/);
      expect(drop).toMatch(/Ancient:\s*1010\b/);
      expect(drop).toMatch(/Primal:\s*11010\b/);
    });
  });

  /* ─────────────────────────────────────────────────────────────────────
   * YASA-F6 · ELDE NÖTRDÜR — çerçeve açık, çip yok, sayaç saymaz
   * ───────────────────────────────────────────────────────────────────── */
  describe('YASA-F6 · ELDE NÖTRDÜR', () => {
    it('elde dili nötr; token brandGold DEĞİL; çip yok; sayaca girmez', () => {
      expect(ELDE_DIL.gorselDil).toBe('notr');
      expect(ELDE_DIL.token).not.toContain('brandGold');
      expect(RAF_UX.eldeYazi).toBe(ELDE_DIL.token);
      expect(ELDE_DIL.kanitCipi).toBe(false);
      expect(ELDE_DIL.sayacaGirer).toBe(false);
    });

    it('elde cümlesi aşağılamaz ve satış dili taşımaz — "held, not earned"', () => {
      expect(ELDE_DIL.metinEN.toLowerCase()).toContain('not earned');
      expect(ELDE_DIL.metinTR.toLowerCase()).toContain('kazanılmadı');
      for (const metin of [ELDE_DIL.metinEN, ELDE_DIL.metinTR, ELDE_DIL.voiceOverEN, ELDE_DIL.voiceOverTR]) {
        expect(metin.toLowerCase()).not.toMatch(/bought|purchase|buy|satın al|fake|sahte|cheap|ucuz/);
      }
    });

    it('brandGold yalnız kanıt çipi + açık zeminde doğar (iOS Y3 aynası)', () => {
      expect([...RAF_UX.brandGoldDogdugYer].sort()).toEqual(['acikZemin', 'kanitCipi']);
    });
  });
});
