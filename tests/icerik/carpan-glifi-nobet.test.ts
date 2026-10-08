import fs from 'fs';
import path from 'path';
import { odulOzeti } from '../../src/features/leaderboard/reward/odul-ozeti';

/**
 * ÇARPAN GLİFİ NÖBETİ — kaldıraç ve çarpan oyuncu metninde tek biçimle
 * (DERSLER KARAR 62 · S-info-x · 2026-10-08).
 *
 * ═══ NİYE VAR ════════════════════════════════════════════════════════════
 * Kodun kurduğu kaldıraç/çarpan `kaldiracMetni`/`carpanMetni`den geçer
 * (`sayi-bicimi.test.ts` S5). Elle yazılmış metin geçmez: ⓘ'de `0,5×`,
 * `×3'ten`, `2.5×ATR`, "UP x3", TR'de noktalı `5.0x`; Train derslerinde
 * `1× ile 50×`; künye şablonunda `×{n}`; ödül özetinde adet `3×` kalmıştı.
 * iOS I-K6-9 aynı kuralla `×` → `x` yaptı; Server metni ayna ile iOS'a gider,
 * kaynak burada düzelmezse ayna eskiyi geri yazar.
 *
 * ═══ YASA ════════════════════════════════════════════════════════════════
 * C1 · İki dilde: sayıya yapışık `×` (`2×`, `×3`, `×{n}`), önde ASCII x
 *      (`x3`, `x1.5`) ve glifin kendisini ad yapan "the × multiplier" YOK.
 *      Doğrusu sayı + küçük ASCII `x`, sonda, boşluksuz (`3x`, `2.5x ATR`).
 *      Aritmetik "a × b" (iki yanı boşluklu) serbest (KARAR 62 b).
 * C2 · TR'de kaldıraç/çarpan ondalığı virgül (`1,0x`); noktalı `1.0x` YOK.
 *      EN'de tersi: virgüllü `1,0x` YOK (KARAR 62 a).
 * C3 · Kaynaklar `tr-para-bicimi.test.ts` T3'ün kökleri: ⓘ JSON, i18n JSON,
 *      Train JSON (iki dil tek dosyada), kaynak izi balonu, TS içerik alanları
 *      (`tr:`/`…TR:`/`…Tr:` · `en:`/`…EN:`/`…En:` — künye şablonları dâhil;
 *      dil önekli `trMetin`/`enMetin`/`…Ad`/`…Saat`/`…Etiket` ve `'a' + 'b'`
 *      birleştirmesi dâhil — Blok 75: Gün Defteri "During a ×2 window" bu
 *      kör noktadan geçmişti, iOS canlı `2x` yazıyordu).
 *      Eski CH eşya açıklaması: EN `item/game.seed.json` · TR
 *      `content-translation.seed.ts` ("x1.5" → "1.5x", KARAR 62 c).
 *      Oyuncuya gitmeyen alanlar taranmaz: ⓘ `kaynak`/`kararRef`, Train
 *      `sabitler`/`kaynakIzi`/`telif`/`pilotKaynagi` (KARAR 62 f: kod adı ve
 *      defter notu kalır).
 * C4 · Kurulan metin: ödül özetinin adedi `carpanMetni`den (`1.200x X`).
 * C5 · VAKUM — her kökte en az `EN_AZ` değer görülmeden yeşil denmez.
 * C6 · ÖZ-SINAV — her desen kendi örneğini yakalar, doğru biçimi geçer.
 *
 * Mutasyon karnesi: `tools/nobet/carpan-glifi-mutasyon.py`.
 */

const KOK = path.resolve(__dirname, '../..');
const SRC = path.join(KOK, 'src');

type Desen = Readonly<Record<string, RegExp>>;

const ORTAK: Desen = {
  yapisikGlif: /\d×|×\d|×\{|\}×/,
  ondeX: /(?<![A-Za-z0-9#_$])x(?:\d+(?:[.,]\d+)?(?![A-Za-z0-9_])|\{\{)/,
  glifAd: /\bthe × multiplier\b|^Afiş × çarpanı/,
};

export const TR_YASAK: Desen = {
  ...ORTAK,
  noktaliCarpan: /(?<![\d.,])\d+\.\d{1,2}x(?![A-Za-z])/,
};

export const EN_YASAK: Desen = {
  ...ORTAK,
  virgulluCarpan: /(?<![\d.,])\d+,\d{1,2}x(?![A-Za-z])/,
};

/** Oyuncuya gitmeyen alanlar (iç not, kod izi, ölçüm). */
const OYUNCU_DISI = new Set(['kaynak', 'kararRef', 'sabitler', 'kaynakIzi', 'telif', 'pilotKaynagi']);

function dosyalar(d: string): string[] {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? dosyalar(path.join(d, e.name)) : [path.join(d, e.name)],
  );
}

function* jsonDegerleri(o: unknown, yol = ''): Generator<[string, string]> {
  if (typeof o === 'string') yield [yol, o];
  else if (o && typeof o === 'object') {
    for (const [k, v] of Object.entries(o)) {
      if (OYUNCU_DISI.has(k)) continue;
      yield* jsonDegerleri(v, `${yol}.${k}`);
    }
  }
}

function jsonKokleri(kokler: string[]): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (const kok of kokler) {
    for (const f of dosyalar(path.join(SRC, kok)).filter(f => f.endsWith('.json'))) {
      for (const [y, v] of jsonDegerleri(JSON.parse(fs.readFileSync(f, 'utf-8')))) {
        out.push([`${path.relative(KOK, f)}${y}`, v]);
      }
    }
  }
  return out;
}

/** Tek dosyada iki dil: değerin dili yolundaki ilk dil anahtarından okunur. */
function dilliJson(kok: string, dil: 'tr' | 'en'): Array<[string, string]> {
  const dilAnahtari = (k: string): 'tr' | 'en' | null =>
    k === 'tr' || /[a-z](?:Tr|TR)$/.test(k) ? 'tr' : k === 'en' || /[a-z](?:En|EN)$/.test(k) ? 'en' : null;
  return jsonKokleri([kok]).filter(([y]) => y.split('.').map(dilAnahtari).find(d => d !== null) === dil);
}

function balonlar(dil: 'tr' | 'en'): Array<[string, string]> {
  const kayit = JSON.parse(fs.readFileSync(path.join(SRC, 'content/sk/kaynak-izi/kayit.json'), 'utf-8'));
  return [...jsonDegerleri(kayit)].filter(([y]) => y.includes('.balon.') && y.endsWith(`.${dil}`));
}

/** Dil önekli içerik alanları (`gun-defteri` deseni: `enMetin`/`trMetin`, `enAd`/`trAd` …). TR'de `en` "en çok" demek
 * olduğundan önek AÇIK listeyle okunur (`enFazla`, `enIyi` sayıdır, metin değil). */
const ONEKLI_ALAN = '(?:Metin|Ad|Saat|Etiket)';
const TS_DIZE = `'(?:[^'\\\\\\n]|\\\\.)*'|"(?:[^"\\\\\\n]|\\\\.)*"|\`(?:[^\`\\\\]|\\\\.)*\``;

function tsLiteralleri(dil: 'tr' | 'en'): Array<[string, string]> {
  const ad = dil === 'tr' ? `(?:tr|[a-zA-Z]+TR|[a-zA-Z]+Tr|tr${ONEKLI_ALAN})` : `(?:en|[a-zA-Z]+EN|[a-zA-Z]+En|en${ONEKLI_ALAN})`;
  // `'a' +\n 'b'` birleştirmesi tek değerdir: zincirin tamamı okunur, tırnaklar düşer.
  const re = new RegExp(`\\b${ad}\\s*:\\s*((?:${TS_DIZE})(?:\\s*\\+\\s*(?:${TS_DIZE}))*)`, 'g');
  const parca = new RegExp(TS_DIZE, 'g');
  const out: Array<[string, string]> = [];
  for (const f of dosyalar(SRC).filter(f => f.endsWith('.ts'))) {
    const s = fs.readFileSync(f, 'utf-8');
    for (const m of s.matchAll(re)) {
      out.push([path.relative(KOK, f), [...m[1].matchAll(parca)].map(p => p[0].slice(1, -1)).join('')]);
    }
  }
  return out;
}

/** Eski CH eşya/oyun açıklaması: EN `*.seed.json` · TR `content-translation.seed.ts` (KARAR 62 c "eski CH efektleri"). */
function tohumMetinleri(dil: 'tr' | 'en'): Array<[string, string]> {
  if (dil === 'en') {
    return ['item.seed.json', 'game.seed.json'].flatMap(f =>
      (JSON.parse(fs.readFileSync(path.join(SRC, 'seed', f), 'utf-8')) as Array<{ description?: unknown }>)
        .map((r, i): [string, unknown] => [`src/seed/${f}[${i}].description`, r.description])
        .filter((x): x is [string, string] => typeof x[1] === 'string'),
    );
  }
  const f = path.join(SRC, 'seed/content-translation.seed.ts');
  const s = fs.readFileSync(f, 'utf-8');
  return [...s.matchAll(/\b[A-Z][A-Z0-9_]+:\s*('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*")/g)].map(m => [path.relative(KOK, f), m[1]]);
}

function ihlaller(degerler: Array<[string, string]>, desen: Desen): string[] {
  const out: string[] = [];
  for (const [yer, v] of degerler) {
    for (const [ad, re] of Object.entries(desen)) {
      const m = v.match(re);
      if (m) out.push(`${ad} · ${yer}: «${m[0]}»`);
    }
  }
  return out;
}

const EN_AZ = { jsonTR: 2000, jsonEN: 2500, balon: 150, ts: 300, train: 450, tohum: 20 };

describe('C1–C3, C5 · TR metin', () => {
  it('ⓘ + i18n JSON', () => {
    const d = jsonKokleri(['content/sk/info-tr', 'content/sk/i18n/tr']);
    expect(d.length).toBeGreaterThanOrEqual(EN_AZ.jsonTR);
    expect(ihlaller(d, TR_YASAK)).toEqual([]);
  });
  it('Train JSON', () => {
    const d = dilliJson('content/sk/train', 'tr');
    expect(d.length).toBeGreaterThanOrEqual(EN_AZ.train);
    expect(ihlaller(d, TR_YASAK)).toEqual([]);
  });
  it('kaynak izi balonu', () => {
    const d = balonlar('tr');
    expect(d.length).toBeGreaterThanOrEqual(EN_AZ.balon);
    expect(ihlaller(d, TR_YASAK)).toEqual([]);
  });
  it('TS içerik alanları (künye şablonları dâhil)', () => {
    const d = tsLiteralleri('tr');
    expect(d.length).toBeGreaterThanOrEqual(EN_AZ.ts);
    expect(d.some(([y]) => y.endsWith('kunye.katalog.ts'))).toBe(true);
    expect(d.some(([y]) => y.endsWith('gun-defteri.icerik.ts'))).toBe(true);
    expect(ihlaller(d, TR_YASAK)).toEqual([]);
  });
  it('eski CH tohum açıklaması (TR çeviri)', () => {
    const d = tohumMetinleri('tr');
    expect(d.length).toBeGreaterThanOrEqual(EN_AZ.tohum);
    expect(ihlaller(d, TR_YASAK)).toEqual([]);
  });
});

describe('C1–C3, C5 · EN metin', () => {
  it('ⓘ + i18n JSON', () => {
    const d = jsonKokleri(['content/sk/info', 'content/sk/i18n/en']);
    expect(d.length).toBeGreaterThanOrEqual(EN_AZ.jsonEN);
    expect(ihlaller(d, EN_YASAK)).toEqual([]);
  });
  it('Train JSON', () => {
    const d = dilliJson('content/sk/train', 'en');
    expect(d.length).toBeGreaterThanOrEqual(EN_AZ.train);
    expect(ihlaller(d, EN_YASAK)).toEqual([]);
  });
  it('kaynak izi balonu', () => {
    const d = balonlar('en');
    expect(d.length).toBeGreaterThanOrEqual(EN_AZ.balon);
    expect(ihlaller(d, EN_YASAK)).toEqual([]);
  });
  it('TS içerik alanları (künye şablonları dâhil)', () => {
    const d = tsLiteralleri('en');
    expect(d.length).toBeGreaterThanOrEqual(EN_AZ.ts);
    expect(d.some(([y]) => y.endsWith('kunye.katalog.ts'))).toBe(true);
    expect(d.some(([y]) => y.endsWith('gun-defteri.icerik.ts'))).toBe(true);
    expect(ihlaller(d, EN_YASAK)).toEqual([]);
  });
  it('eski CH tohum açıklaması (EN kaynak)', () => {
    const d = tohumMetinleri('en');
    expect(d.length).toBeGreaterThanOrEqual(EN_AZ.tohum);
    expect(ihlaller(d, EN_YASAK)).toEqual([]);
  });
});

describe('C4 · kurulan metin', () => {
  it('ödül özeti adedi sonda x, oyuncunun dilinde', () => {
    expect(odulOzeti([{ type: 'ITEM', amount: 1_200, itemCode: 'X' }], 'tr')).toBe('1.200x X');
    expect(odulOzeti([{ type: 'ITEM', amount: 1_200, itemCode: 'X' }], 'en')).toBe('1,200x X');
    expect(odulOzeti([{ type: 'ITEM', amount: 1, itemCode: 'X' }], 'en')).toBe('X');
  });
});

describe('C6 · öz-sınav', () => {
  const yakalar = (desen: Desen, s: string) => Object.entries(desen).filter(([, re]) => re.test(s)).map(([ad]) => ad);

  it('TR: kalıntıyı yakalar, doğru biçimi geçer', () => {
    expect(yakalar(TR_YASAK, 'ortalamanın 1,5×, 2× ya da 2,5×')).toEqual(['yapisikGlif']);
    expect(yakalar(TR_YASAK, "kombo ×3'ten itibaren")).toEqual(['yapisikGlif']);
    expect(yakalar(TR_YASAK, 'Pozisyonları ×{n} ile açar.')).toEqual(['yapisikGlif']);
    expect(yakalar(TR_YASAK, '“UP x3”, son üç tur')).toEqual(['ondeX']);
    expect(yakalar(TR_YASAK, 'Laser verimliliğini x1.5 artırır.')).toEqual(['ondeX']);
    expect(yakalar(TR_YASAK, '{{p1}} x{{p2}}')).toEqual(['ondeX']);
    expect(yakalar(TR_YASAK, 'Afiş × çarpanı kombo sesiyle')).toEqual(['glifAd']);
    expect(yakalar(TR_YASAK, '×2 penceresinde her olayın değeri')).toEqual(['yapisikGlif']);
    expect(yakalar(TR_YASAK, "First Strike 5.0x'te açar")).toEqual(['noktaliCarpan']);
    for (const iyi of ['1,5x, 2x ya da 2,5x', "3x'ten itibaren", 'Pozisyonları {n}x ile açar.', 'UP 3x', '2,5x ATR(14)',
      '$1.000 teminat × 5,0x = $5.000', 'kaldıraç × 1 gold', '$1 × çarpanı kadar ödül', '250x Ranked', '1.000x X',
      'CryptoHighway 1.3', 'Afiş çarpanı kombo sesiyle', '2x penceresinde', '{{p1}} {{p2}}x', 'Boost Scroll {{p1}}x']) {
      expect(`${iyi}:${yakalar(TR_YASAK, iyi).join(',')}`).toBe(`${iyi}:`);
    }
  });

  it('EN: kalıntıyı yakalar, doğru biçimi geçer', () => {
    expect(yakalar(EN_YASAK, 'from 0.5× to 1.5×')).toEqual(['yapisikGlif']);
    expect(yakalar(EN_YASAK, 'span ≥ 2.5×ATR(14)')).toEqual(['yapisikGlif']);
    expect(yakalar(EN_YASAK, 'shown from ×3.')).toEqual(['yapisikGlif']);
    expect(yakalar(EN_YASAK, 'During a ×2 window each event')).toEqual(['yapisikGlif']);
    expect(yakalar(EN_YASAK, '“UP x3” means')).toEqual(['ondeX']);
    expect(yakalar(EN_YASAK, 'The banner counts up the × multiplier')).toEqual(['glifAd']);
    expect(yakalar(EN_YASAK, 'Standard +1, 1,1x.')).toEqual(['virgulluCarpan']);
    for (const iyi of ['from 0.5x to 1.5x', 'span ≥ 2.5x ATR(14)', 'shown from 3x.', 'UP 3x', '$1,000 margin × 5.0x = $5,000',
      'leverage × 1 gold', 'a purse of $1 × its multiplier', 'A 250x Ranked battery', '1,200x X', '0x0 address', 'Box x-axis', 'During a 2x window']) {
      expect(`${iyi}:${yakalar(EN_YASAK, iyi).join(',')}`).toBe(`${iyi}:`);
    }
  });
});
