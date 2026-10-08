/**
 * KEYS tek biçim — Blok 105 `sk-keys-hane` (DERSLER KARAR 79; KARAR 52 i).
 *
 *  H1  `keysMetni(keyUnits, dil)` 4 sabit hane, `hane` parametresi yok; yuvarlama
 *      iOS `SKKeysBicim.metin` (IOS b6ae46b1 `SKPaketServisi.swift:95`) ile bayt bayt:
 *      keyUnits 0,0001 KEYS'e (1e4) tam sayıyla, yarım sıfırdan uzağa.
 *  H2  Server kodunda KEYS sayısını basan tek yer `keysMetni`: başka hiçbir dize
 *      ya da şablon `<sayı> KEYS` kurmaz (`kesim.rules › fmtKeys` kalktı).
 *  H3  Kesim özeti tek fonksiyon `kesimOzetMetni(t, dil)`: kayıt `summary`si EN
 *      (saklı), oyuncuya giden dil isteğin dili; ajan EN+TR aynı fonksiyondan.
 *  H4  ⓘ el metni (EN + TR): kesirli KEYS tutarı 4 hane; tam tutar hanesiz;
 *      "~" yaklaşık değer kendi hanesinde (KARAR 79 c).
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';
import ts from 'typescript';

import { kesimOzeti } from '../../src/features/sk-ajan/ajan.rules';
import { KEY_PER_KEYS } from '../../src/features/sk-cekirdek/sk.config';
import { engelMetni, keysMetni } from '../../src/features/sk-forge/engel.rules';
import * as kesimRules from '../../src/features/sk-kesim/kesim.rules';

const ROOT = join(__dirname, '..', '..');
const kesimOzetMetni = (kesimRules as unknown as Record<string, (t: { keyUnits: number; h2o: number; gold: number }, dil: 'en' | 'tr') => string>).kesimOzetMetni;

/** iOS `SKKeysBicim.metin` — Swift tam sayı aritmetiği BigInt'le birebir. */
function iosKeys(keyUnits: number, dil: 'en' | 'tr'): string {
  const birim = 100_000_000n;
  const hane = 10_000n;
  const adim = birim / hane;
  const ku = BigInt(keyUnits);
  const m = ku < 0n ? -ku : ku;
  const onBinde = (m + adim / 2n) / adim;
  const tam = onBinde / hane;
  const kesir = String(onBinde % hane).padStart(4, '0');
  const isaret = ku < 0n && onBinde !== 0n ? '-' : '';
  const [binlik, ondalik] = dil === 'en' ? [',', '.'] : ['.', ','];
  return `${isaret}${String(tam).replace(/\B(?=(\d{3})+(?!\d))/g, binlik)}${ondalik}${kesir} KEYS`;
}

const VEKTOR = [
  0, 1, 4_999, 5_000, 5_001, 6_720, 15_000, 25_000, 67_000_000, 21_000_000, 1_000_000, 150_000_000, 127_000_000,
  112_049_000_000, 112_049_495_000, 62_500_000_000, 187_500_000_000, 2_100_000_000_000_000, -4_999, -5_000, -6_720, -21_000_000,
];

describe('H1 · keysMetni: 4 sabit hane, iOS SKKeysBicim ile aynı', () => {
  it('hane parametresi yok (tek biçim): imza tam iki parametre, varsayılanlı üçüncü de yok', () => {
    expect(keysMetni.length).toBe(2);
    const kaynak = readFileSync(join(ROOT, 'src/features/sk-forge/engel.rules.ts'), 'utf8');
    const f = ts.createSourceFile('engel.rules.ts', kaynak, ts.ScriptTarget.Latest, true);
    const bildirim = f.statements.find((n): n is ts.FunctionDeclaration => ts.isFunctionDeclaration(n) && n.name?.text === 'keysMetni');
    expect(bildirim?.parameters.map((p) => p.name.getText(f))).toEqual(['keyUnits', 'dil']);
  });
  it.each(VEKTOR)('keyUnits %p → iOS ile bayt bayt (EN + TR)', (ku) => {
    expect(keysMetni(ku, 'en')).toBe(iosKeys(ku, 'en'));
    expect(keysMetni(ku, 'tr')).toBe(iosKeys(ku, 'tr'));
  });
  it('sabit örnekler', () => {
    expect(keysMetni(112_049_000_000, 'en')).toBe('1,120.4900 KEYS');
    expect(keysMetni(112_049_000_000, 'tr')).toBe('1.120,4900 KEYS');
    expect(keysMetni(21_000_000, 'en')).toBe('0.2100 KEYS');
    expect(keysMetni(5_000, 'en')).toBe('0.0001 KEYS');
    expect(keysMetni(-4_999, 'tr')).toBe('0,0000 KEYS');
  });
});

// ── H2 · kaynak taraması ─────────────────────────────────────────────────────
function tsDosyalari(dir: string): string[] {
  const out: string[] = [];
  for (const ad of readdirSync(dir)) {
    const p = join(dir, ad);
    if (statSync(p).isDirectory()) out.push(...tsDosyalari(p));
    else if (p.endsWith('.ts') && !p.endsWith('.d.ts')) out.push(p);
  }
  return out;
}

/** `1 KEYS = 1e8` gibi birim tanımı sayı basmak değildir. */
const TANIM = /\b1 KEYS (?:=|is\b)/g;
const SAYI_KEYS = /\d\s*KEYS\b/;

export function keysBasanYerler(dosyalar: Array<{ yol: string; kaynak: string }>): string[] {
  const bad: string[] = [];
  for (const { yol, kaynak } of dosyalar) {
    if (!kaynak.includes('KEYS')) continue;
    const f = ts.createSourceFile(yol, kaynak, ts.ScriptTarget.Latest, true);
    const izinli = (n: ts.Node): boolean => {
      for (let p: ts.Node | undefined = n; p; p = p.parent) {
        if (ts.isFunctionDeclaration(p) && p.name?.text === 'keysMetni' && yol === 'src/features/sk-forge/engel.rules.ts') return true;
      }
      return false;
    };
    const yaz = (n: ts.Node) => bad.push(`${yol}:${f.getLineAndCharacterOfPosition(n.getStart(f)).line + 1} ${n.getText(f).slice(0, 90)}`);
    const gez = (n: ts.Node): void => {
      if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
        if (SAYI_KEYS.test(n.text.replace(TANIM, '')) && !izinli(n)) yaz(n);
      } else if (ts.isTemplateExpression(n)) {
        const parcalar = [n.head.text, ...n.templateSpans.map((s) => s.literal.text)];
        const ifadeli = n.templateSpans.some((s) => /^\s*KEYS\b/.test(s.literal.text));
        if ((ifadeli || parcalar.some((t) => SAYI_KEYS.test(t.replace(TANIM, ''))))  && !izinli(n)) yaz(n);
      }
      ts.forEachChild(n, gez);
    };
    gez(f);
  }
  return bad;
}

describe('H2 · Server kodunda KEYS sayısı yalnız keysMetni\'den', () => {
  const dosyalar = tsDosyalari(join(ROOT, 'src')).map((p) => ({ yol: relative(ROOT, p).split('\\').join('/'), kaynak: readFileSync(p, 'utf8') }));

  it('tarayıcı kendi kendini sınar (kırmızıyı görür)', () => {
    expect(keysBasanYerler([{ yol: 'x.ts', kaynak: 'const a = (n: number) => `${n.toFixed(2)} KEYS`' }])).toHaveLength(1);
    expect(keysBasanYerler([{ yol: 'x.ts', kaynak: "const a = 'costs 0.21 KEYS.'" }])).toHaveLength(1);
    expect(keysBasanYerler([{ yol: 'x.ts', kaynak: "const a = '1 KEYS = 100,000,000 key'" }])).toHaveLength(0);
    expect(keysBasanYerler([{ yol: 'x.ts', kaynak: '// 0.21 KEYS yorum\nconst a = 1' }])).toHaveLength(0);
  });

  it('src/**: KEYS sayısını kuran başka dize ya da şablon yok', () => {
    expect(keysBasanYerler(dosyalar)).toEqual([]);
  });

  it('kesim.rules eski fmtKeys\'i dışa vermez', () => {
    expect((kesimRules as Record<string, unknown>).fmtKeys).toBeUndefined();
  });
});

// ── H3 · kesim özeti ─────────────────────────────────────────────────────────
describe('H3 · kesim özeti tek fonksiyon, dil parametreli', () => {
  it('kesimOzetMetni EN + TR, KEYS 4 hane', () => {
    expect(typeof kesimOzetMetni).toBe('function');
    const t = { keyUnits: 112_049_000_000, h2o: 1234.5, gold: 1200 };
    expect(kesimOzetMetni(t, 'en')).toBe('+1,120.4900 KEYS · +1,234.5 H2O · +1,200 gold');
    expect(kesimOzetMetni(t, 'tr')).toBe('+1.120,4900 KEYS · +1.234,5 H2O · +1.200 gold');
    expect(kesimOzetMetni({ keyUnits: 0, h2o: 0, gold: 0 }, 'en')).toBe('No rank in a paid top 100 this time.');
    expect(kesimOzetMetni({ keyUnits: 0, h2o: 0, gold: 0 }, 'tr')).toBe('Bu sefer ödenen bir ilk 100\'de sıran yok.');
  });

  it('buildCutoffRecord summary = kesimOzetMetni(…, en)', () => {
    const r = kesimRules.buildCutoffRecord({
      id: 'cutoff-1-2', cutoffAt: 2, windowStart: 1, scheduled: true,
      craft: { tradeAvg: { you: { rank: 1, value: 1 }, yourReward: 120.49 }, account: { you: null, yourReward: 0 }, team: null } as never,
      play: { rank: null, value: null }, weekly: null, monthly: null, firstKeysPaid: true, solUsd: 150, craftTrades: 3,
    } as never);
    expect(r.totalKey).toBe(Math.round(120.49 * KEY_PER_KEYS));
    expect(r.summary).toBe('+120.4900 KEYS');
    expect(r.summary).toBe(kesimOzetMetni({ keyUnits: r.totalKey, h2o: r.h2o, gold: r.gold }, 'en'));
  });

  it('ajan kesim özeti EN + TR aynı fonksiyondan (saklı 2 haneli eski summary EN\'e sızmaz)', () => {
    const sakli = { summary: '+0.12 KEYS · +4 H2O · +10 gold', keys: 0.12, h2o: 4, gold: 10 };
    const o = kesimOzeti(sakli);
    expect(o).toEqual({ en: '+0.1200 KEYS · +4 H2O · +10 gold', tr: '+0,1200 KEYS · +4 H2O · +10 gold' });
  });

  it('forge engeli KEYS 4 hane iki dilde', () => {
    const k = engelMetni({ kod: 'NO_KEYS', keys: 67_000_000, haveKeys: 0 });
    expect(k.en).toContain('0.6700 KEYS');
    expect(k.tr).toContain('0,6700 KEYS');
  });
});

// ── H4 · ⓘ el metni ──────────────────────────────────────────────────────────
type Bulgu = { dosya: string; tutar: string };
function dizeler(o: unknown, out: string[] = []): string[] {
  if (typeof o === 'string') out.push(o);
  else if (Array.isArray(o)) o.forEach((x) => dizeler(x, out));
  else if (o && typeof o === 'object') Object.values(o).forEach((x) => dizeler(x, out));
  return out;
}

export function infoKeysIhlalleri(dosyalar: Array<{ dosya: string; dil: 'en' | 'tr'; json: unknown }>): Bulgu[] {
  const bad: Bulgu[] = [];
  for (const { dosya, dil, json } of dosyalar) {
    const ondalik = dil === 'en' ? '\\.' : ',';
    const binlik = dil === 'en' ? ',' : '\\.';
    // dilin sayı dilbilgisi: gruplu ya da düz tam kısım + isteğe bağlı ondalık
    const dilbilgisi = new RegExp(`^(?:\\d{1,3}(?:${binlik}\\d{3})+|\\d+)(?:${ondalik}(\\d+))?$`);
    const kontrol = (ham: string) => {
      const m = dilbilgisi.exec(ham);
      if (!m) bad.push({ dosya, tutar: ham }); // ayraç başka dilin (TR'de 0.2100, EN'de 0,2100)
      else if (m[1] != null && m[1].length !== 4) bad.push({ dosya, tutar: ham });
    };
    for (const s of dizeler(json)) {
      // "1.5 KEYS", "0,21 KEYS'ini"; "~" yaklaşık değer kendi hanesinde kalır (KARAR 79 c)
      for (const m of s.matchAll(/(~)?(?<![\d.,])(\d[\d.,]*\d|\d)(?= KEYS\b)/g)) if (!m[1]) kontrol(m[2]!);
      // birimi önceki tutardan devralan liste: "1.5 KEYS for …, 2.5 for a Cosmetic Pack"
      for (const m of s.matchAll(/KEYS[^;:]*?, (\d[\d.,]*\d) (?:for|için)/g)) kontrol(m[1]!);
    }
  }
  return bad;
}

describe('H4 · ⓘ: kesirli KEYS tutarı 4 hane (KARAR 79 c)', () => {
  const oku = (klasor: string, dil: 'en' | 'tr') =>
    readdirSync(join(ROOT, 'src/content/sk', klasor))
      .filter((a) => a.endsWith('.icerik.json') || a.endsWith('.icerik.tr.json'))
      .map((a) => ({ dosya: `${klasor}/${a}`, dil, json: JSON.parse(readFileSync(join(ROOT, 'src/content/sk', klasor, a), 'utf8')) }));

  it('tarayıcı kendi kendini sınar', () => {
    expect(infoKeysIhlalleri([{ dosya: 'x', dil: 'en', json: { a: 'costs 0.21 KEYS and 625 KEYS, ~1.2 KEYS' } }])).toEqual([{ dosya: 'x', tutar: '0.21' }]);
    expect(infoKeysIhlalleri([{ dosya: 'x', dil: 'tr', json: ['0,2100 KEYS · 1.875 KEYS · 0,21 KEYS\'ini'] }])).toEqual([{ dosya: 'x', tutar: '0,21' }]);
    expect(infoKeysIhlalleri([{ dosya: 'x', dil: 'en', json: '1.5000 KEYS for a Scroll Pack, 2.5 for a Cosmetic Pack' }])).toEqual([{ dosya: 'x', tutar: '2.5' }]);
    expect(infoKeysIhlalleri([{ dosya: 'x', dil: 'tr', json: 'koruyucu 0.2100 KEYS ekler; 1.875 KEYS' }])).toEqual([{ dosya: 'x', tutar: '0.2100' }]);
    expect(infoKeysIhlalleri([{ dosya: 'x', dil: 'en', json: 'adds 0,2100 KEYS; 1,875 KEYS; 684,375 KEYS' }])).toEqual([{ dosya: 'x', tutar: '0,2100' }]);
  });

  it('EN + TR ⓘ dosyalarında 4 haneli olmayan kesirli KEYS tutarı yok', () => {
    const d = [...oku('info', 'en'), ...oku('info-tr', 'tr')];
    expect(d.length).toBeGreaterThan(60);
    expect(infoKeysIhlalleri(d)).toEqual([]);
  });

  it('Legend devri ⓘ\'de ekrandaki biçimle (EN 0.2100 · TR 0,2100)', () => {
    const en = readFileSync(join(ROOT, 'src/content/sk/info/legend.icerik.json'), 'utf8');
    const tr = readFileSync(join(ROOT, 'src/content/sk/info-tr/legend.icerik.tr.json'), 'utf8');
    expect(en).toContain(`(${keysMetni(21_000_000, 'en')})`);
    expect(tr).toContain(`(${keysMetni(21_000_000, 'tr')})`);
  });
});
