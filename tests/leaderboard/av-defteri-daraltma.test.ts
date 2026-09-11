/**
 * AV DEFTERİ — teslim noktasında havuz daraltma (2026-09-10 · 21.6).
 *
 * NE ÇİVİLER:
 *  ① DEĞİŞMEZLER: çıktı ⊆ girdi · boş olmayan girdi boş çıkmaz · sıra korunur
 *     · hiçbir eşya eklenmez. (Daraltma bir ELEMEDİR, bir ÜRETİM değil.)
 *  ② AİLE VARSA çıktının HER üyesi aileden; AİLE YOKSA girdi AYNEN ('tam').
 *  ③ SAHİP OLUNAN önce elenir; aile tamamen sahipliyse aile kalır (boş çıkmaz).
 *  ④ PAKET / aile yok → daraltma YOK (madde e: paket teslim havuzunda değildir).
 *  ⑤ CONSUMABLE kademe daraltılmaz (Basic 26-100 GOLD/scroll — aile yok).
 *  ⑥ AİLE ANAHTARI iOS aynasıyla aynı sözleşme (set: / keys / item:); bilinmeyen
 *     aile şekli üye VERMEZ; 'BUSHIDOX_' önek alt-dizesi üye DEĞİL.
 *  ⑦ LFA DONUK: `lfa.drop.ts` bu modülü İÇE ALMAZ — daraltma yalnız teslim
 *     noktasında; drop havuzu (resolveTieredDrop) aynı şekilli ve dokunulmaz.
 *  ⑧ VAKUM: uygulama noktasının rastgele seçim satırı worker'da hâlâ DURUYOR
 *     (kablo gelince bu iddia GÜNCELLENİR — sessizce yeşil kalmaz).
 */
import fs from 'fs';
import path from 'path';
import {
  aileAnahtari,
  aileUyesiMi,
  daraltmaUygulanirMi,
  havuzuDaralt,
  klavyeMi,
  setOneki,
} from '../../src/features/leaderboard/reward/av-defteri-daraltma';

const KOK = path.resolve(__dirname, '..', '..');
const oku = (rel: string) => fs.readFileSync(path.join(KOK, rel), 'utf-8');

/** Yorumları ayıklar — yorum kodu taklit eder, nöbet önce yorumu siler. */
function kodu_ayikla(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      if (i < 0) return l;
      const once = l.slice(0, i);
      return (once.match(/'/g) ?? []).length % 2 === 1 ? l : once;
    })
    .join('\n');
}

const HAVUZ = [
  { itemCode: 'BUSHIDO_ZANSHIN_BLADE' },
  { itemCode: 'BUSHIDO_ENSO_BRUSH' },
  { itemCode: 'BUSHIDO_MUSHIN_KEYS' },
  { itemCode: 'TEMPEST_RAIKO_FANG' },
  { itemCode: 'TEMPEST_ARASHI_KEYS' },
  { itemCode: 'TETSU_ANVIL' },
  { itemCode: 'KEYBOARD' },
  { itemCode: 'PRISM_REFRACTOR' },
  { itemCode: 'MOMENTUM_LENS' },
];
const KODLAR = HAVUZ.map(e => e.itemCode);

describe('① değişmezler — daraltma bir ELEMEDİR', () => {
  const aileler = ['set:BUSHIDO', 'set:TEMPEST', 'set:TETSU', 'keys', 'item:PRISM_REFRACTOR', 'set:YOK', 'item:YOK', null];

  it.each(aileler)('aile=%s → çıktı ⊆ girdi, boş çıkmaz, sıra korunur', aile => {
    const { havuz } = havuzuDaralt(HAVUZ, aile);
    expect(havuz.length).toBeGreaterThan(0);
    for (const e of havuz) expect(KODLAR).toContain(e.itemCode);
    const sira = havuz.map(e => KODLAR.indexOf(e.itemCode));
    expect([...sira].sort((a, b) => a - b)).toEqual(sira);
  });

  it('boş girdi → boş çıktı (icat yok)', () => {
    expect(havuzuDaralt([], 'set:BUSHIDO').havuz).toEqual([]);
  });

  it('girdi dizisi MUTASYONA UĞRAMAZ', () => {
    const kopya = HAVUZ.map(e => ({ ...e }));
    havuzuDaralt(kopya, 'set:BUSHIDO', new Set(['BUSHIDO_ENSO_BRUSH']));
    expect(kopya).toEqual(HAVUZ);
  });
});

describe('② aile varsa aileden; yoksa TAM havuz', () => {
  it('set:BUSHIDO → yalnız BUSHIDO_* (3 parça)', () => {
    const { havuz, basamak } = havuzuDaralt(HAVUZ, 'set:BUSHIDO');
    expect(havuz.map(e => e.itemCode)).toEqual(['BUSHIDO_ZANSHIN_BLADE', 'BUSHIDO_ENSO_BRUSH', 'BUSHIDO_MUSHIN_KEYS']);
    expect(basamak).toBe('aile-sahipsiz');
  });

  it('keys → KEYBOARD + *_KEYS (3 parça, iki setten)', () => {
    const { havuz } = havuzuDaralt(HAVUZ, 'keys');
    expect(havuz.map(e => e.itemCode)).toEqual(['BUSHIDO_MUSHIN_KEYS', 'TEMPEST_ARASHI_KEYS', 'KEYBOARD']);
  });

  it('item:PRISM_REFRACTOR → tek parça', () => {
    expect(havuzuDaralt(HAVUZ, 'item:PRISM_REFRACTOR').havuz.map(e => e.itemCode)).toEqual(['PRISM_REFRACTOR']);
  });

  it('aile aktif havuzda YOK → girdi AYNEN, basamak "tam" (sessiz eleme yok)', () => {
    const { havuz, basamak } = havuzuDaralt(HAVUZ, 'set:RONIN');
    expect(havuz).toEqual(HAVUZ);
    expect(basamak).toBe('tam');
  });
});

describe('③ sahip olunan önce elenir; aile tamamen sahipliyse aile kalır', () => {
  it('sahip olunan BUSHIDO parçası dışarıda, kalan ikisi içeride', () => {
    const { havuz, basamak } = havuzuDaralt(HAVUZ, 'set:BUSHIDO', new Set(['BUSHIDO_ZANSHIN_BLADE']));
    expect(havuz.map(e => e.itemCode)).toEqual(['BUSHIDO_ENSO_BRUSH', 'BUSHIDO_MUSHIN_KEYS']);
    expect(basamak).toBe('aile-sahipsiz');
  });

  it('ailenin hepsi sahipliyse → aile havuzu (boş ÇIKMAZ), basamak "aile"', () => {
    const hepsi = new Set(['BUSHIDO_ZANSHIN_BLADE', 'BUSHIDO_ENSO_BRUSH', 'BUSHIDO_MUSHIN_KEYS']);
    const { havuz, basamak } = havuzuDaralt(HAVUZ, 'set:BUSHIDO', hepsi);
    expect(havuz.length).toBe(3);
    expect(basamak).toBe('aile');
  });
});

describe('④ paket / aile yok → daraltma YOK', () => {
  it('aile null → girdi aynen, basamak "daraltma-yok"', () => {
    const { havuz, basamak } = havuzuDaralt(HAVUZ, null);
    expect(havuz).toEqual(HAVUZ);
    expect(basamak).toBe('daraltma-yok');
  });

  it('paket hedefi aile anahtarı üretmez', () => {
    expect(aileAnahtari('paket', 'starter_499')).toBeNull();
  });
});

describe('⑤ consumable kademe daraltılmaz', () => {
  it('Basic (consumableOnly) → uygulanmaz; eşya kademeleri → uygulanır', () => {
    expect(daraltmaUygulanirMi(true)).toBe(false);
    expect(daraltmaUygulanirMi(false)).toBe(true);
  });
});

describe('⑥ aile anahtarı — iOS aynası (AvDefteriCekirdegi.swift#AileAnahtari)', () => {
  it('relic → set:; set dışı relic → item:', () => {
    expect(aileAnahtari('kilitli-relic', 'BUSHIDO_ZANSHIN_BLADE')).toBe('set:BUSHIDO');
    expect(aileAnahtari('kilitli-relic', 'MOMENTUM_LENS')).toBe('item:MOMENTUM_LENS');
  });

  it('klavye → keys (her zaman)', () => {
    expect(aileAnahtari('klavye', 'KEYBOARD')).toBe('keys');
    expect(aileAnahtari('klavye', 'TEMPEST_ARASHI_KEYS')).toBe('keys');
  });

  it('kervan ilanı → önce set, sonra keys, sonra tekil', () => {
    expect(aileAnahtari('kervan-ilani', 'TEMPEST_ARASHI_KEYS')).toBe('set:TEMPEST');
    expect(aileAnahtari('kervan-ilani', 'KEYBOARD')).toBe('keys');
    expect(aileAnahtari('kervan-ilani', 'PRISM_REFRACTOR')).toBe('item:PRISM_REFRACTOR');
  });

  it('üyelik: önek alt-dizesi üye DEĞİL; bilinmeyen aile şekli üye VERMEZ', () => {
    expect(aileUyesiMi('BUSHIDO_ENSO_BRUSH', 'set:BUSHIDO')).toBe(true);
    expect(aileUyesiMi('BUSHIDOX_FAKE', 'set:BUSHIDO')).toBe(false);
    expect(aileUyesiMi('TEMPEST_RAIKO_FANG', 'set:BUSHIDO')).toBe(false);
    expect(aileUyesiMi('KEYBOARDX', 'keys')).toBe(false);
    expect(aileUyesiMi('GOLD', 'item:GOLD')).toBe(true);
    expect(aileUyesiMi('GOLD', 'yok:GOLD')).toBe(false);
    expect(klavyeMi('BUSHIDO_MUSHIN_KEYS')).toBe(true);
    expect(setOneki('RONIN_X')).toBeNull();
  });
});

describe('⑦ LFA DONUK — drop havuzu bu modülü İÇE ALMAZ', () => {
  it('lfa.drop.ts içinde av-defteri-daraltma import/require YOK (yorumlar ayıklanmış)', () => {
    const kod = kodu_ayikla(oku('src/features/lfa/lfa.drop.ts'));
    expect(kod).not.toMatch(/av-defteri-daraltma/);
    expect(kod).not.toMatch(/havuzuDaralt/);
    // ve resolveTieredDrop hâlâ orada — dosya yanlış dosya değil (vakum).
    expect(kod).toMatch(/async function resolveTieredDrop\(/);
  });
});

describe('⑧ VAKUM — uygulama noktası tanınıyor', () => {
  it('worker rastgele seçim satırını taşıyor; kablo gelince bu iddia GÜNCELLENİR', () => {
    const kod = kodu_ayikla(oku('src/workers/lfa-leaderboard-reward.worker.ts'));
    expect(kod).toMatch(/items\[Math\.floor\(Math\.random\(\)\s*\*\s*items\.length\)\]/);
    expect(kod).toMatch(/async function grantRewardItem\(/);
    // Kablo YOK (PARK-UC) — bu satır yeşilken içerik paketi "bağlandı" DİYEMEZ.
    expect(kod).not.toMatch(/havuzuDaralt/);
  });
});
