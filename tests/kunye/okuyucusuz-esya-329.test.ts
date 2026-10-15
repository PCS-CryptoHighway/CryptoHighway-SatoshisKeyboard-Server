/**
 * OKUYUCUSUZ EŞYA CÜMLESİ İDDİA TAŞIMAZ (Blok 329 · DERSLER KARAR 111 ·
 * `KARAR-NOTU-329-LENS-OVERDRIVE-2026-10-15.md` §1–§3)
 * ════════════════════════════════════════════════════════════════════════════════
 *
 * KARAR 111: oyuncuya gösterilen her etki cümlesi motorun uyguladığı etkidir. Motorda
 * okuyucusu olmayan eşya (`ITEM_BLUEPRINTS` + `applyItemEffect` dışı) sayı, yüzde, çarpan
 * ya da stat adı taşımaz; cümlesi lore'dur (ITM_* emsali). MOMENTUM_LENS ve
 * CRITICAL_OVERDRIVE'ın EN açıklaması iOS `RelicLore.swift:113-114` satırına iner; eşya,
 * fiyat, düşüş, grant ve `metadata.effects` verisi AYNEN kalır (yalnız cümle).
 *
 *  L1 KÜME — LFA kataloğunun (`item.seed.json` + `start.ts › seedMasterItems`) ACTIVE,
 *     kalıcı (consumable false) eşyalarından blueprint'siz VE `applyItemEffect`in tanımadığı
 *     her kod; LENS + OVERDRIVE kümede, PRISM kümede DEĞİL (blueprint + tüketici var).
 *     Vakum: ≥ 14 kod.
 *  L2 İDDİA 0 — kümedeki her kodun her açıklama kaynağında (`item.seed.json` · `migrate-items`
 *     · `polish-item-content` · TR `ITEM_TR`) rakam · % · × · APS/CPS/CPT · crit/kritik 0.
 *     Adlı istisna yok.
 *  L3 TEK CÜMLE — LENS ve OVERDRIVE EN açıklaması üç kaynakta aynı ve iOS RelicLore baytı;
 *     TR çeviri satırı var (karar notu §3 baytı).
 *  L4 VERİ AYNEN — iki eşyanın seed satırı (id · ad · oyun · consumable · `metadata.effects`),
 *     fiyatı (50 / 60 Gold) ve grant listesi üyeliği değişmedi.
 *  L5 METADATA OKUYUCUSUZ (ölçüm) — `metadata.effects` türlerini (MOMENTUM_BONUS ·
 *     CRITICAL_HIT · CPS_MULTIPLIER · CPT_MULTIPLIER) okuyan `src` kodu 0; PRISM'in ×1.5
 *     metadata'sı bayat, PRISM cümlesi motorla eşit (`seed-aciklama-318` S3d).
 *
 * Saf test: veritabanı ve Redis yok. Seed modülleri import edilmez — kaynak okunur.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import { ITEM_BLUEPRINTS } from '../../src/features/items/item.blueprint';
import { GOLD_PRICES } from '../../src/features/marketplace/vendor/vendor-liquidity.config';
import { ALL_FUNCTION_EQUIPMENT_CODES } from '../../src/features/subscription/grant/tier-grant.config';

const KOK = join(__dirname, '../..');
const oku = (yol: string) => readFileSync(join(KOK, yol), 'utf-8');
const DIZE = `'(?:[^'\\\\\\n]|\\\\.)*'|"(?:[^"\\\\\\n]|\\\\.)*"`;
const coz = (lit: string) => lit.slice(1, -1).replace(/\\(['"\\])/g, '$1');

type SeedSatiri = { id?: string; gameId?: string; name?: string; itemCode?: string; description?: string; status?: string; consumable?: boolean; metadata?: unknown };
const JSON_SEED: SeedSatiri[] = JSON.parse(oku('src/seed/item.seed.json'));
const SERVIS = oku('src/features/lfa/lfa.service.ts');

const MIGRATE = 'src/scripts/migrate-items.ts';
const POLISH = 'scripts/polish-item-content.ts';
const TR_TOHUM = 'src/seed/content-translation.seed.ts';

function migrateDesc(kod: string): string | null {
  const m = oku(MIGRATE).match(new RegExp(`itemCode: '${kod}',[^\\n]*?desc:\\s*(${DIZE})`));
  return m ? coz(m[1]) : null;
}
function sozluk(yol: string, blokBas: string, kod: string): string | null {
  const blok = oku(yol).match(new RegExp(`${blokBas}[\\s\\S]*?\\n};`))?.[0] ?? '';
  const m = blok.match(new RegExp(`\\b${kod}:\\s*(${DIZE})`));
  return m ? coz(m[1]) : null;
}

/** `applyItemEffect`in tanıdığı kodlar (kaynak: `itemCode === 'X'`). */
const TUKETICI = new Set([...SERVIS.slice(SERVIS.indexOf('function applyItemEffect')).matchAll(/itemCode === '([A-Z_]+)'/g)].map(m => m[1]));

function kume(): string[] {
  const master = oku('src/seed/start.ts').match(/const masterItems = \[([\s\S]*?)\n\s*\];/)![1];
  const masterKalici = [...master.matchAll(/itemCode: '([A-Z0-9_]+)'[\s\S]*?consumable: (true|false)/g)]
    .filter(m => m[2] === 'false').map(m => m[1]);
  const jsonKalici = JSON_SEED.filter(s => s.itemCode && (s.status ?? 'ACTIVE') === 'ACTIVE' && s.consumable !== true)
    .map(s => s.itemCode as string);
  return [...new Set([...jsonKalici, ...masterKalici])]
    .filter(k => !(k in ITEM_BLUEPRINTS) && !TUKETICI.has(k) && k !== 'GOLD');
}

const IDDIA = /\d|%|×|\b(?:APS|CPS|CPT)\b|crit|kritik/iu;

const LORE: Record<string, [string, string]> = {
  MOMENTUM_LENS: ['Sees the wave before it names itself.', 'Dalgayı, adı konmadan görür.'],
  CRITICAL_OVERDRIVE: ['Past the red line lives a quieter mind.', 'Kırmızı çizginin ötesinde daha sakin bir akıl yaşar.'],
};

function dosyalar(d: string): string[] {
  return readdirSync(d).flatMap(e => {
    const p = join(d, e);
    return statSync(p).isDirectory() ? dosyalar(p) : p.endsWith('.ts') ? [p] : [];
  });
}

describe('Blok 329 — okuyucusuz eşya cümlesi iddia taşımaz (KARAR 111)', () => {
  it('L1 — küme: blueprint\'siz + applyItemEffect dışı kalıcı ACTIVE eşyalar (LENS + OVERDRIVE içinde, PRISM dışında)', () => {
    const k = kume();
    expect(k.length).toBeGreaterThanOrEqual(14);
    expect(k).toEqual(expect.arrayContaining(['MOMENTUM_LENS', 'CRITICAL_OVERDRIVE', 'ITM_001']));
    expect(k).not.toContain('PRISM_REFRACTOR');
    expect(TUKETICI.has('PRISM_REFRACTOR')).toBe(true);
    for (const kod of ['MOMENTUM_LENS', 'CRITICAL_OVERDRIVE']) expect(`${kod}:${TUKETICI.has(kod)}`).toBe(`${kod}:false`);
  });

  it('L2 — kümedeki her açıklama kaynağında (EN + TR) rakam/%/×/APS/crit 0; adlı istisna yok', () => {
    const ihlal: string[] = [];
    let olculen = 0;
    for (const kod of kume()) {
      const kaynak: Array<[string, string | null | undefined]> = [
        ['item.seed.json', JSON_SEED.find(s => s.itemCode === kod)?.description],
        [MIGRATE, migrateDesc(kod)],
        [POLISH, sozluk(POLISH, 'const DESCRIPTIONS', kod)],
        [TR_TOHUM, sozluk(TR_TOHUM, 'const ITEM_TR', kod)],
      ];
      for (const [yer, v] of kaynak) {
        if (typeof v !== 'string') continue;
        olculen++;
        if (IDDIA.test(v)) ihlal.push(`${kod} ${yer}: ${v}`);
      }
    }
    expect(olculen).toBeGreaterThanOrEqual(40);
    expect(ihlal).toEqual([]);
  });

  it('L3 — LENS + OVERDRIVE: EN üç kaynakta RelicLore baytı, TR satırı karar notu baytı', () => {
    for (const [kod, [en, tr]] of Object.entries(LORE)) {
      expect(JSON_SEED.find(s => s.itemCode === kod)?.description).toBe(en);
      expect(migrateDesc(kod)).toBe(en);
      expect(sozluk(POLISH, 'const DESCRIPTIONS', kod)).toBe(en);
      expect(sozluk(TR_TOHUM, 'const ITEM_TR', kod)).toBe(tr);
    }
  });

  it('L4 — veri aynen: seed satırı, metadata.effects, fiyat ve grant üyeliği', () => {
    const lens = JSON_SEED.find(s => s.itemCode === 'MOMENTUM_LENS')!;
    const od = JSON_SEED.find(s => s.itemCode === 'CRITICAL_OVERDRIVE')!;
    expect([lens.id, lens.gameId, lens.name, lens.consumable, lens.status]).toEqual(['lfa-item-1', 'game-5', 'Momentum Lens', false, 'ACTIVE']);
    expect([od.id, od.gameId, od.name, od.consumable, od.status]).toEqual(['lfa-item-3', 'game-5', 'Critical Overdrive', false, 'ACTIVE']);
    expect(lens.metadata).toEqual({ color: '#00FFFF', effects: [{ type: 'MOMENTUM_BONUS', threshold: 10, bonus: 1 }] });
    expect(od.metadata).toEqual({ color: '#FF0033', effects: [{ type: 'CRITICAL_HIT', chance: 0.05, multiplier: 10 }] });
    expect(GOLD_PRICES.MOMENTUM_LENS).toBe(50);
    expect(GOLD_PRICES.CRITICAL_OVERDRIVE).toBe(60);
    expect(ALL_FUNCTION_EQUIPMENT_CODES).toEqual(expect.arrayContaining(['MOMENTUM_LENS', 'CRITICAL_OVERDRIVE', 'PRISM_REFRACTOR']));
  });

  it('L5 — metadata.effects türlerini okuyan src kodu 0 (PRISM ×1.5 bayat ve okuyucusuz)', () => {
    const okuyan = dosyalar(join(KOK, 'src'))
      .filter(f => /MOMENTUM_BONUS|CRITICAL_HIT|CPS_MULTIPLIER|CPT_MULTIPLIER/.test(readFileSync(f, 'utf-8')))
      .map(f => f.slice(KOK.length + 1));
    expect(okuyan).toEqual([]);
    const prism = JSON_SEED.find(s => s.itemCode === 'PRISM_REFRACTOR')!;
    expect(JSON.stringify(prism.metadata)).toContain('1.5'); // ölçülen bayat veri, aynen kalır
  });
});
