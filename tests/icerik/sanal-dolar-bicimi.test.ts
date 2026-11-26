import fs from 'fs';
import path from 'path';
import { isaretliSanalDolarMetni, pnlSanalDolarMetni, sanalDolarKisaMetni, sanalDolarMetni, type ParaDili } from '../../src/features/sk-cekirdek/para.rules';

/**
 * SANAL $ BİÇİMİ — her dil kendi kuralıyla (KARAR 52 · 2026-10-02).
 *
 * ═══ NİYE VAR ════════════════════════════════════════════════════════════
 * Bağımsız TR denetimi: sunucunun kurduğu tutar iki dilde en-US
 * (`$10,000.00`), ⓘ TR gövdeleri TR biçimi (`$10.000`). TR'de virgül
 * ondalıktır: TR okur `$10,000`ı "on dolar" okur. Biçim farkı süs değil,
 * tutarın kendisini değiştiriyor (not §1c).
 *
 * ═══ YASA (not §3) ═══════════════════════════════════════════════════════
 * V1 · ORTAK VEKTÖR TABLOSU — `sanal-dolar-vektorleri.json` (iOS/RN/web aynı
 *      tabloyu okur) satır satır tutar; tablo boş değildir (vakum).
 * V2 · CLDR ÖLÇÜMÜ — tablonun beklenenleri node `Intl` ile yeniden ölçülür:
 *      tablo elle uydurulmuş değil, CLDR'nin bastığıdır.
 * V3 · TARAMA — 20.000+ deterministik girdi (her büyüklük, iki işaret,
 *      kademe sınırları) iki dilde `Intl` ile birebir: `metin` = currency USD; `kisa` = compact,
 *      bir ondalık, `roundingMode: 'floor'` (§7b.5 — aşağı, −∞), $1000 altı
 *      önce tam dolara −∞'a (iOS `kisa` girdisi). Ayraç, `$` konumu, eksi,
 *      harf ve boşluk tek tek değil bütün hâlinde kilitlenir.
 * V5 · İŞARETLİ + PnL (#506) — `isaretli` tablosu: negatif değilse `+`,
 *      sıfırda da `+$0.00` (kural dosyası). `pnl` tablosu (iOS
 *      `SKSanalDolar.pnl`): aynı, yalnız cent'e sıfır yuvarlanan İŞARETSİZ
 *      `$0.00`. Tarama iki kuralı metinden yeniden kurar.
 * V4 · TEK BİÇİMLER — TR'de en-US grubu (`$1,000`) yok, EN'de TR grubu yok;
 *      eksi ASCII `-` (U+2212 yok); `$` sonda değil.
 */

type Satir = { p1x: number | 'NaN'; en: string; tr: string };
const TABLO = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'sanal-dolar-vektorleri.json'), 'utf-8'),
) as { metin: Satir[]; isaretli: Satir[]; pnl: Satir[]; kisa: Satir[] };

const girdi = (s: Satir) => (s.p1x === 'NaN' ? Number.NaN : s.p1x);
const DILLER: readonly ParaDili[] = ['en', 'tr'];
const YEREL: Record<ParaDili, string> = { en: 'en-US', tr: 'tr-TR' };

/** CLDR referansı — yalnız testte; üründe `Intl` kullanılmaz (yuvarlama yönü bizim). */
function intlMetin(p1x: number, dil: ParaDili): string {
  if (!Number.isFinite(p1x)) return '—';
  return new Intl.NumberFormat(YEREL[dil], { style: 'currency', currency: 'USD' }).format(p1x / 100);
}
function intlKisa(p1x: number, dil: ParaDili): string {
  if (!Number.isFinite(p1x)) return '—';
  // iOS `SKSanalDolar.kisa` girdisi: $1000 altı önce tam dolara −∞'a iner
  // (-$999,49 → -1000 → `-$1K`), sonra kısaltılır.
  const usd = p1x / 100;
  const girdi = Math.abs(usd) < 1000 ? Math.floor(usd) : usd;
  return new Intl.NumberFormat(YEREL[dil], {
    style: 'currency',
    currency: 'USD',
    notation: 'compact',
    maximumFractionDigits: 1,
    roundingMode: 'floor',
  } as Intl.NumberFormatOptions).format(girdi);
}

/** Deterministik tarama girdisi: 10^0…10^15 cent, iki işaret, sınır komşuları. */
function taramaGirdileri(adet: number): number[] {
  let x = 0x2f6b_1d3c;
  const rnd = () => {
    x = (Math.imul(x, 1_103_515_245) + 12_345) >>> 0;
    return x / 0x1_0000_0000;
  };
  const out: number[] = [];
  for (let i = 0; i < adet; i++) {
    const basamak = Math.floor(rnd() * 16);
    const v = Math.floor(rnd() * 10 ** basamak);
    out.push(rnd() < 0.3 && v !== 0 ? -v : v);
  }
  for (const k of [99_999, 100_000, 99_900, 99_999_900, 99_999_949, 99_999_950, 99_999_999, 100_000_000, 124_999, 125_000, 99_999_999_900, 99_999_999_999_900]) out.push(k, -k);
  // Kademe sınırı komşuları (−∞ yuvarlaması negatifte kademe atlatır).
  for (let t = 3; t <= 13; t += 3) for (const d of [-150, -100, -51, -50, -1, 0, 1]) { const v = 10 ** (t + 2) + d; out.push(v, -v); }
  return out;
}

describe('V1 · ortak vektör tablosu', () => {
  it('tablo dolu (vakum değil)', () => {
    expect(TABLO.metin.length).toBeGreaterThanOrEqual(9);
    expect(TABLO.kisa.length).toBeGreaterThanOrEqual(9);
  });

  it.each(TABLO.metin.map(s => [String(s.p1x), s] as const))('metin %s', (_ad, s) => {
    expect(sanalDolarMetni(girdi(s), 'en')).toBe(s.en);
    expect(sanalDolarMetni(girdi(s), 'tr')).toBe(s.tr);
  });

  it.each(TABLO.kisa.map(s => [String(s.p1x), s] as const))('kisa %s', (_ad, s) => {
    expect(sanalDolarKisaMetni(girdi(s), 'en')).toBe(s.en);
    expect(sanalDolarKisaMetni(girdi(s), 'tr')).toBe(s.tr);
  });

  it('karar notunun örnekleri birebir (§3 a, d, f)', () => {
    expect(sanalDolarMetni(1_000_000, 'tr')).toBe('$10.000,00');
    expect(sanalDolarMetni(1_000_000, 'en')).toBe('$10,000.00');
    expect(sanalDolarMetni(-75, 'tr')).toBe('-$0,75');
    expect(sanalDolarKisaMetni(125_000, 'tr')).toBe('$1,2 B');
    expect(sanalDolarKisaMetni(125_000_000, 'tr')).toBe('$1,2 Mn');
    expect(sanalDolarKisaMetni(340_000_000_000, 'tr')).toBe('$3,4 Mr');
    expect(sanalDolarKisaMetni(125_000_000, 'en')).toBe('$1.2M');
  });
});

describe('V2 · tablo CLDR ile ölçülmüş', () => {
  it('her satırın beklenenini Intl yeniden basar', () => {
    for (const s of TABLO.metin) for (const d of DILLER) expect(`${s.p1x}/${d}:${intlMetin(girdi(s), d)}`).toBe(`${s.p1x}/${d}:${s[d]}`);
    for (const s of TABLO.kisa) for (const d of DILLER) expect(`${s.p1x}/${d}:${intlKisa(girdi(s), d)}`).toBe(`${s.p1x}/${d}:${s[d]}`);
  });
});

describe('V3 · tarama (20.000 girdi × 2 dil)', () => {
  const GIRDI = taramaGirdileri(20_000);

  it('metin = Intl currency', () => {
    const fark: string[] = [];
    for (const p of GIRDI) for (const d of DILLER) {
      const a = sanalDolarMetni(p, d);
      const b = intlMetin(p, d);
      if (a !== b && fark.length < 5) fark.push(`${p}/${d}: ${a} ≠ ${b}`);
    }
    expect(fark).toEqual([]);
  });

  it('kisa = Intl compact floor', () => {
    const fark: string[] = [];
    for (const p of GIRDI) for (const d of DILLER) {
      const a = sanalDolarKisaMetni(p, d);
      const b = intlKisa(p, d);
      if (a !== b && fark.length < 5) fark.push(`${p}/${d}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
    }
    expect(fark).toEqual([]);
  });
});

describe('V4 · dil başına tek biçim', () => {
  const GIRDI = taramaGirdileri(2_000);

  it('TR: en-US grubu yok · EN: TR grubu yok · eksi ASCII · $ önde', () => {
    for (const p of GIRDI) {
      const tr = sanalDolarMetni(p, 'tr');
      const en = sanalDolarMetni(p, 'en');
      expect(tr).not.toMatch(/\d,\d{3}(?!\d)|\.\d{2}$/);
      expect(en).not.toMatch(/\d\.\d{3}(?!\d)|,\d{2}$/);
      for (const s of [tr, en, sanalDolarKisaMetni(p, 'tr'), sanalDolarKisaMetni(p, 'en')]) {
        expect(s).not.toContain('−');
        expect(s).toMatch(/^-?\$\d/);
      }
    }
  });
});

describe('V5 · işaretli (sıfırda +) ve pnl (sıfır işaretsiz) · #506', () => {
  it('tablolar dolu; isaretli sıfırda +, pnl sıfırda işaretsiz', () => {
    expect(TABLO.isaretli.length).toBeGreaterThanOrEqual(6);
    expect(TABLO.pnl.length).toBeGreaterThanOrEqual(9);
    expect(TABLO.isaretli.filter(s => s.en === '+$0.00').length).toBeGreaterThanOrEqual(2);
    expect(TABLO.pnl.filter(s => s.en === '$0.00').length).toBeGreaterThanOrEqual(3);
  });

  it.each(TABLO.isaretli.map(s => [String(s.p1x), s] as const))('isaretli %s', (_ad, s) => {
    expect(isaretliSanalDolarMetni(girdi(s), 'en')).toBe(s.en);
    expect(isaretliSanalDolarMetni(girdi(s), 'tr')).toBe(s.tr);
  });

  it.each(TABLO.pnl.map(s => [String(s.p1x), s] as const))('pnl %s', (_ad, s) => {
    expect(pnlSanalDolarMetni(girdi(s), 'en')).toBe(s.en);
    expect(pnlSanalDolarMetni(girdi(s), 'tr')).toBe(s.tr);
  });

  it('tarama: isaretli = metin + (negatif değilse) +; pnl = basılan değer sıfırsa işaretsiz', () => {
    const fark: string[] = [];
    for (const p of [...taramaGirdileri(5_000), 0, -0, 0.4, -0.4, 0.49, -0.49, Number.NaN]) for (const d of DILLER) {
      const m = sanalDolarMetni(p, d);
      const isr = m === '—' || m.startsWith('-') ? m : '+' + m;
      const pnl = m !== '—' && !/[1-9]/.test(m) ? m : isr;
      const a = isaretliSanalDolarMetni(p, d);
      const b = pnlSanalDolarMetni(p, d);
      if (a !== isr && fark.length < 5) fark.push(`isaretli ${p}/${d}: ${a} ≠ ${isr}`);
      if (b !== pnl && fark.length < 5) fark.push(`pnl ${p}/${d}: ${b} ≠ ${pnl}`);
    }
    expect(fark).toEqual([]);
    for (const d of DILLER) {
      expect(pnlSanalDolarMetni(-0.4, d)).not.toMatch(/^[+-]/);
      expect(isaretliSanalDolarMetni(-0.4, d)).toMatch(/^\+/);
    }
  });
});
