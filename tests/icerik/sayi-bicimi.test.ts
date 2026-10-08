import fs from 'fs';
import path from 'path';
import {
  carpanMetni,
  eksenSayisi,
  fiyatBasamagi,
  fiyatSayisi,
  kaldiracMetni,
  ikiDilde,
  sayiDizesiMetni,
  sayiMetni,
  yuzdeMetni,
  type SayiDili,
} from '../../src/features/sk-cekirdek/sayi.rules';
import { fmtNum, fmtPct, fmtPrice, kesimOzeti, mesajMetni, bildirimMetni } from '../../src/features/sk-ajan/ajan.rules';
import { sablonVerisi } from '../../src/features/sk-ajan/ajan.bildirim';
import { engelMetni, keysMetni } from '../../src/features/sk-forge/engel.rules';
import { odulOzeti } from '../../src/features/leaderboard/reward/odul-ozeti';
import { fmtAmount, kesimOzetMetni } from '../../src/features/sk-kesim/kesim.rules';
import { fmtLeverage } from '../../src/features/sk-klavye/keyboard.rules';

/**
 * SAYI BİÇİMİ — fiyat, Gold, KEYS, adet, yüzde her dilde o dilin kuralıyla
 * (KARAR 52 i · ikinci dilim · 2026-10-02).
 *
 * ═══ NİYE VAR ════════════════════════════════════════════════════════════
 * İlk dilim sanal $'ı dile bağladı; aynı TR cümlede fiyat, KEYS ve gold
 * hâlâ en-US yazılıyordu (ajan "SOL $150.000 altında" — TR okur yüz elli
 * bin okur; kesim özeti "+12.50 KEYS"). Bir TR cümlesinde iki ayraç sistemi
 * olmaz (not §2 D5).
 *
 * ═══ YASA ════════════════════════════════════════════════════════════════
 * S1 · ORTAK VEKTÖR — `sayi-vektorleri.json` satır satır tutar; tablo boş değil.
 * S2 · KESİN DEĞER ÖLÇÜMÜ — tablonun beklenenleri sayının KESİN ikili değeri
 *      üzerinde, yarım sıfırdan uzağa yeniden basılır (`kesinSayi`: ECMA-262
 *      `toFixed(100)` kesin açılımı + elle yuvarlama). Intl (CLDR) ayraçları
 *      tutar; Intl'in RAKAMI yalnız ikili-yarım kenarında ayrılır (Intl en kısa
 *      ondalık yazımı yuvarlar: 1.005 → 1.01; kural kesin değer: 1.00).
 * S3 · TARAMA — 20.000 girdi × 2 dil, yarım komşuları ATLANMADAN: `sayiMetni`,
 *      `fiyatSayisi`, `yuzdeMetni` = kesin değer ölçüsü; `sayiDizesiMetni` =
 *      `sayiMetni` (dize ile sayı aynı yazı).
 * S4 · KURULAN METİN — ajan, kesim, forge engeli, ödül özeti ve bildirim
 *      yuvaları TR'de TR, EN'de EN sayı taşır; bir cümlede iki sistem yok.
 * S5 · KALDIRAÇ · ÇARPAN · EKSEN (KARAR 62 · K6 notu §3.2, S-K6 dilimi) —
 *      `kaldiracMetni`/`carpanMetni` sayı + sonda ASCII `x` (× yok, önde x
 *      yok); `eksenSayisi` hane sabit, `$` yok; tablo Intl ile yeniden
 *      basılır; ikilide TAM YARIM satırlar (0.125, -2.5) sıfırdan uzağa
 *      (istemcinin printf'i çifte yuvarlar — vektör bunu yakalar).
 */

type S = { n: number; min?: number; max?: number; en: string; tr: string };
type D = { s: string; en: string; tr: string };
type H = { n: number; hane: number; en: string; tr: string };
const TABLO = JSON.parse(fs.readFileSync(path.join(__dirname, 'sayi-vektorleri.json'), 'utf-8')) as {
  sayi: S[];
  fiyat: S[];
  yuzde: S[];
  dize: D[];
  kaldirac: H[];
  carpan: S[];
  eksen: H[];
};
const DILLER: readonly SayiDili[] = ['en', 'tr'];
const YEREL: Record<SayiDili, string> = { en: 'en-US', tr: 'tr-TR' };
const eksiSifirsiz = (s: string) => s.replace(/^-(?=[%]?0(?:[.,]0+)?%?$)/, '');

/**
 * KESİN DEĞER ÖLÇÜSÜ (kural: SANAL-DOLAR-ISTEMCI-KURALI "yarım sıfırdan uzağa,
 * sayının kesin değeri üzerinde"). `toFixed(100)` ECMA-262 gereği kesin
 * açılımdır (|n| < 1e21); h haneye yuvarlama burada ELLE yapılır, biçimleyicinin
 * kendi `toFixed(h)`ından bağımsız.
 */
const kesinGovde = (n: number, h: number): string => {
  const [t, k = ''] = Math.abs(n).toFixed(100).split('.');
  const rakam = (t + k.slice(0, h)).split('').map(Number);
  if ((k[h] ?? '0') >= '5') {
    let i = rakam.length - 1;
    while (i >= 0 && rakam[i] === 9) rakam[i--] = 0;
    if (i < 0) rakam.unshift(1);
    else rakam[i] += 1;
  }
  const s = rakam.join('');
  return h ? `${s.slice(0, s.length - h)}.${s.slice(s.length - h)}` : s;
};
const kesinSayi = (n: number, d: SayiDili, min: number, max: number, isaretli = false): string => {
  const [tam, kesirHam = ''] = kesinGovde(n, max).split('.');
  let kesir = kesirHam;
  while (kesir.length > min && kesir.endsWith('0')) kesir = kesir.slice(0, -1);
  const sifir = /^0*$/.test(tam + kesir);
  const isaret = sifir ? '' : n < 0 ? '-' : isaretli ? '+' : '';
  const [b, o] = d === 'tr' ? ['.', ','] : [',', '.'];
  return isaret + tam.replace(/\B(?=(\d{3})+(?!\d))/g, b) + (kesir ? o + kesir : '');
};
const kesinYuzde = (n: number, d: SayiDili): string => {
  const g = kesinSayi(Math.abs(n), d, 2, 2);
  const i = /[1-9]/.test(g) ? (n < 0 ? '-' : '+') : '';
  return d === 'tr' ? `${i}%${g}` : `${i}${g}%`;
};
/** En kısa ondalık yazım (String(n)) h+1. hanede tam '5' ile bitiyor mu — Intl'in ayrıldığı tek yer. */
const ikiliYarimKenari = (n: number, h: number): boolean => {
  const [, k = ''] = String(Math.abs(n)).split('.');
  return !String(n).includes('e') && k.length === h + 1 && k.endsWith('5');
};
const intlSayi = (n: number, d: SayiDili, min: number, max: number) =>
  eksiSifirsiz(new Intl.NumberFormat(YEREL[d], { minimumFractionDigits: min, maximumFractionDigits: max }).format(n));
const intlYuzde = (n: number, d: SayiDili) =>
  new Intl.NumberFormat(YEREL[d], {
    style: 'percent',
    signDisplay: 'exceptZero',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n / 100);

function girdiler(adet: number): number[] {
  let x = 0x51d3_a2b7;
  const rnd = () => {
    x = (Math.imul(x, 1_103_515_245) + 12_345) >>> 0;
    return x / 0x1_0000_0000;
  };
  const out: number[] = [];
  for (let i = 0; i < adet; i++) {
    const v = rnd() * 10 ** Math.floor(rnd() * 13 - 6);
    out.push(rnd() < 0.3 ? -v : v);
  }
  for (const k of [0, 1, 999.995, 1000, 0.01, 0.009999, 1234567.891]) out.push(k, -k);
  return out.filter(v => !Object.is(v, -0));
}

describe('S1 · ortak vektör tablosu', () => {
  it('tablo dolu', () => {
    expect(TABLO.sayi.length + TABLO.fiyat.length + TABLO.yuzde.length + TABLO.dize.length).toBeGreaterThanOrEqual(20);
  });
  it.each(TABLO.sayi.map(s => [`${s.n}/${s.min}-${s.max}`, s] as const))('sayi %s', (_a, s) => {
    for (const d of DILLER) expect(sayiMetni(s.n, d, { min: s.min, max: s.max })).toBe(s[d]);
  });
  it.each(TABLO.fiyat.map(s => [String(s.n), s] as const))('fiyat %s', (_a, s) => {
    for (const d of DILLER) expect(fiyatSayisi(s.n, d)).toBe(s[d]);
  });
  it.each(TABLO.yuzde.map(s => [String(s.n), s] as const))('yuzde %s', (_a, s) => {
    for (const d of DILLER) expect(yuzdeMetni(s.n, d)).toBe(s[d]);
  });
  it.each(TABLO.dize.map(s => [s.s, s] as const))('dize %s', (_a, s) => {
    for (const d of DILLER) expect(sayiDizesiMetni(s.s, d)).toBe(s[d]);
  });
  it('sonlu olmayan sayı uydurulmaz', () => {
    for (const d of DILLER) {
      expect(sayiMetni(Number.NaN, d)).toBe('—');
      expect(yuzdeMetni(Number.POSITIVE_INFINITY, d)).toBe('—');
    }
  });
});

describe('S2 · tablo kesin değerle ölçülmüş', () => {
  it('kesin değer ölçüsü her satırı yeniden basar', () => {
    for (const d of DILLER) {
      for (const s of TABLO.sayi) expect(`${s.n}:${kesinSayi(s.n, d, s.min ?? 0, s.max ?? 2)}`).toBe(`${s.n}:${s[d]}`);
      for (const s of TABLO.fiyat) {
        const b = fiyatBasamagi(s.n);
        expect(`${s.n}:${kesinSayi(s.n, d, b, b)}`).toBe(`${s.n}:${s[d]}`);
      }
      for (const s of TABLO.yuzde) expect(`${s.n}:${kesinYuzde(s.n, d)}`).toBe(`${s.n}:${s[d]}`);
    }
  });
  it('Intl ayraçları tutar; rakamı yalnız ikili-yarım kenarında ayrılır (kenar satırları var)', () => {
    let kenar = 0;
    for (const d of DILLER) {
      for (const s of TABLO.sayi) {
        const h = s.max ?? 2;
        const intl = intlSayi(s.n, d, s.min ?? 0, h);
        if (intl === s[d]) continue;
        expect(`${s.n}:${ikiliYarimKenari(s.n, h)}`).toBe(`${s.n}:true`);
        kenar++;
      }
      for (const s of TABLO.fiyat) {
        const b = fiyatBasamagi(s.n);
        if (intlSayi(s.n, d, b, b) === s[d]) continue;
        expect(`${s.n}:${ikiliYarimKenari(s.n, b)}`).toBe(`${s.n}:true`);
        kenar++;
      }
      for (const s of TABLO.yuzde) expect(`${s.n}:${intlYuzde(s.n, d)}`).toBe(`${s.n}:${s[d]}`);
    }
    expect(kenar).toBeGreaterThanOrEqual(4); // 1.005 ve 0.000012345, iki dilde
  });
});

describe('S3 · tarama (20.000 girdi × 2 dil + ikili-yarım kenarları)', () => {
  const G = [...girdiler(20_000), 1.005, -1.005, 2.675, 0.285, 1.045, 0.000012345, 8.345];
  const HANE: Array<[number, number]> = [[0, 0], [0, 2], [0, 3], [2, 2], [4, 4], [0, 8]];

  it('sayiMetni = kesin değer (yarım komşuları dâhil)', () => {
    const fark: string[] = [];
    G.forEach((n, i) => {
      const [min, max] = HANE[i % HANE.length];
      for (const d of DILLER) {
        const a = sayiMetni(n, d, { min, max });
        const b = kesinSayi(n, d, min, max);
        if (a !== b && fark.length < 5) fark.push(`${n}/${d}/${min}-${max}: ${a} ≠ ${b}`);
      }
    });
    expect(fark).toEqual([]);
  });

  it('fiyatSayisi = kesin değer (fiyatBasamagi hane)', () => {
    const fark: string[] = [];
    for (const n of G) for (const d of DILLER) {
      const b = fiyatBasamagi(n);
      const x = fiyatSayisi(n, d);
      const y = kesinSayi(n, d, b, b);
      if (x !== y && fark.length < 5) fark.push(`${n}/${d}: ${x} ≠ ${y}`);
    }
    expect(fark).toEqual([]);
  });

  it('yuzdeMetni = kesin değer (hiçbir girdi atlanmaz)', () => {
    const fark: string[] = [];
    for (const n of G) for (const d of DILLER) {
      const x = yuzdeMetni(n, d);
      const y = kesinYuzde(n, d);
      if (x !== y && fark.length < 5) fark.push(`${n}/${d}: ${x} ≠ ${y}`);
    }
    expect(fark).toEqual([]);
  });

  it('tarama ikili-yarım kenarını gerçekten içerir (vakum değil)', () => {
    const ek = [1.005, 2.675, 0.285, 1.045, 0.000012345, 8.345];
    for (const n of ek) for (const d of DILLER) {
      expect(sayiMetni(n, d, { min: 2, max: 2 })).toBe(kesinSayi(n, d, 2, 2));
      expect(fiyatSayisi(n, d)).toBe(kesinSayi(n, d, fiyatBasamagi(n), fiyatBasamagi(n)));
    }
    expect(ek.filter(n => ikiliYarimKenari(n, 2) || ikiliYarimKenari(n, 8)).length).toBeGreaterThanOrEqual(5);
  });

  it('sayiDizesiMetni(toFixed) = sayiMetni (dize ve sayı aynı yazı)', () => {
    for (const n of G.slice(0, 5_000)) for (const d of DILLER) {
      expect(sayiDizesiMetni(n.toFixed(2), d)).toBe(sayiMetni(n, d, { min: 2, max: 2 }));
    }
  });
});

describe('S4 · kurulan metin dilin kuralıyla', () => {
  it('ajan: fiyat ve yüzde TR cümlede TR', () => {
    const k = mesajMetni('CONDITION_HIT', { conditionId: 'c', market: 'SOL', op: 'below', price: 150, now: 145, then: null });
    expect(k.en).toContain('$150.000, now $145.000');
    expect(k.tr).toContain('$150,000 altında, şimdi $145,000');
    const lq = mesajMetni('LIQUIDATION_CLOSE', { positionId: 'p', market: 'BTC', side: 'long', price: 81108.11, liq: 80000 });
    expect(lq.en).toContain('liquidation: $81,108.11 against $80,000.00.');
    expect(lq.tr).toContain('likidasyona yakın: $81.108,11, likidasyon $80.000,00.');
    const w = mesajMetni('WATCH_MOVE', { market: 'SOL', pct: -9.38 });
    expect(w.en).toContain('moved -9.38% in');
    expect(w.tr).toContain('beş dakikada -%9,38 oynadı');
    const l = bildirimMetni('LIQUIDATION_CLOSE', { positionId: 'p', market: 'BTC', side: 'long', price: 81108.11, liq: 80000 });
    expect(l?.body.en).toBe('Price $81,108.11, liquidation at $80,000.00.');
    expect(l?.body.tr).toBe('Fiyat $81.108,11, likidasyon $80.000,00.');
    expect(fmtNum(1234.5, 'tr', 2)).toBe('1.234,50');
    expect(fmtPct(0.3, 'tr')).toBe('+%0,30');
    expect(fmtPrice(0.23257, 'tr')).toBe('0,23257');
  });

  it('ajan bildirim yuvası fiyatı iki dilde taşır', () => {
    const v = sablonVerisi('LIQUIDATION_CLOSE', { positionId: 'p', market: 'BTC', side: 'long', price: 81108.11, liq: 80000 });
    expect(v.price).toEqual({ 'en-US': '81,108.11', 'tr-TR': '81.108,11' });
    expect(v.liq).toEqual({ 'en-US': '80,000.00', 'tr-TR': '80.000,00' });
  });

  it('kesim özeti: EN gruplu · TR aynı şekil TR ayraçla; KEYS 4 sabit hane (KARAR 79)', () => {
    expect(kesimOzetMetni({ keyUnits: 112_049_000_000, h2o: 0, gold: 0 }, 'en')).toBe('+1,120.4900 KEYS');
    expect(fmtAmount(1234.5, 'en')).toBe('1,234.5');
    expect(fmtAmount(1234.5, 'tr')).toBe('1.234,5');
    expect(fmtAmount(40, 'en')).toBe('40');
    const o = kesimOzeti({ keys: 1234.5, h2o: 40, gold: 1200 });
    expect(o.en).toBe('+1,234.5000 KEYS · +40 H2O · +1,200 gold');
    expect(o.tr).toBe('+1.234,5000 KEYS · +40 H2O · +1.200 gold');
  });

  it('forge engeli: gold ve KEYS TR cümlede TR', () => {
    const g = engelMetni({ kod: 'NO_GOLD', gold: 12_500 });
    expect(g.en).toBe('This step needs 12,500 gold.');
    expect(g.tr).toBe('Bu adım 12.500 gold ister.');
    expect(keysMetni(6_720, 'tr')).toMatch(/^0,\d{4} KEYS$/);
    const k = engelMetni({ kod: 'NO_KEYS', keys: 67_000_000, haveKeys: 0 });
    expect(k.tr).not.toMatch(/\d\.\d{4} KEYS/);
    expect(k.en).not.toMatch(/\d,\d{4} KEYS/);
  });

  it('ödül özeti: Gold ve adet oyuncunun dilinde', () => {
    expect(odulOzeti([{ type: 'GOLD', amount: 12_000 }], 'tr')).toBe('12.000 Gold');
    expect(odulOzeti([{ type: 'GOLD', amount: 12_000 }], 'en')).toBe('12,000 Gold');
    expect(odulOzeti([{ type: 'ITEM', amount: 1_200, itemCode: 'X' }], 'tr')).toBe('1.200x X');
  });

  it('ikiDilde: bildirim haritası', () => {
    expect(ikiDilde(d => sayiMetni(10_000, d))).toEqual({ 'en-US': '10,000', 'tr-TR': '10.000' });
  });
});

describe('S5 · kaldıraç, çarpan, eksen (KARAR 62 · K6)', () => {
  it('tablolar dolu (kaldıraç 6 · çarpan 4 · eksen 5 · tam yarım 2)', () => {
    expect(TABLO.kaldirac.length).toBeGreaterThanOrEqual(6);
    expect(TABLO.carpan.length).toBeGreaterThanOrEqual(4);
    expect(TABLO.eksen.length).toBeGreaterThanOrEqual(5);
    const yarim = TABLO.sayi.filter(s => {
      const k = Math.abs(s.n) * 10 ** (s.max ?? 2);
      return k - Math.trunc(k) === 0.5;
    });
    expect(yarim.length).toBeGreaterThanOrEqual(2);
  });
  it.each(TABLO.kaldirac.map(s => [`${s.n}/${s.hane}`, s] as const))('kaldirac %s', (_a, s) => {
    for (const d of DILLER) expect(kaldiracMetni(s.n, d, s.hane)).toBe(s[d]);
  });
  it.each(TABLO.carpan.map(s => [`${s.n}/${s.min}-${s.max}`, s] as const))('carpan %s', (_a, s) => {
    for (const d of DILLER) expect(carpanMetni(s.n, d, { min: s.min, max: s.max })).toBe(s[d]);
  });
  it.each(TABLO.eksen.map(s => [`${s.n}/${s.hane}`, s] as const))('eksen %s', (_a, s) => {
    for (const d of DILLER) expect(eksenSayisi(s.n, d, s.hane)).toBe(s[d]);
  });
  it('Intl her satırı yeniden basar (x eki hariç)', () => {
    for (const d of DILLER) {
      for (const s of TABLO.kaldirac) expect(`${s.n}:${intlSayi(s.n, d, s.hane, s.hane)}x`).toBe(`${s.n}:${s[d]}`);
      for (const s of TABLO.carpan) expect(`${s.n}:${intlSayi(s.n, d, s.min ?? 0, s.max ?? 2)}x`).toBe(`${s.n}:${s[d]}`);
      for (const s of TABLO.eksen) expect(`${s.n}:${intlSayi(s.n, d, s.hane, s.hane)}`).toBe(`${s.n}:${s[d]}`);
    }
  });
  it('glif: sonda küçük ASCII x; × ve önde x yok; eksende $ yok', () => {
    for (const d of DILLER) {
      for (const s of [...TABLO.kaldirac, ...TABLO.carpan]) expect(s[d]).toMatch(/^\d[\d.,]*x$/);
      for (const s of TABLO.eksen) expect(s[d]).not.toMatch(/[$×x%]/);
    }
  });
  it('fmtLeverage tek biçimleyiciye devreder; EN prototiple aynı', () => {
    for (const x of [1, 2, 5.5, 10.1, 125, 250]) {
      expect(fmtLeverage(x, 'en')).toBe(`${x.toFixed(1)}x`);
      expect(fmtLeverage(x, 'tr')).toBe(kaldiracMetni(x, 'tr', 1));
    }
    expect(fmtLeverage(1, 'tr')).toBe('1,0x');
  });
  it('sonlu olmayan kaldıraç uydurulmaz', () => {
    for (const d of DILLER) {
      expect(kaldiracMetni(Number.NaN, d)).toBe('—');
      expect(carpanMetni(Number.POSITIVE_INFINITY, d)).toBe('—');
    }
  });
});
