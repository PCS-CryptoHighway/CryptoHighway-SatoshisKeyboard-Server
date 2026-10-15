/**
 * TR ⓘ, bir etiketi TR ekranda göründüğü sözle anar (DERSLER KARAR 58 b · f)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * 10-08: Arcade ⓘ TR "“UP 3x”" diyordu, TR düğme `arcade.up` = "YUKARI". Aynı
 * rol: ⓘ'nin büyük harfle andığı her düğme, rozet, durum ve tören satırı o
 * yüzeyin TR dizesindeki sözle aynı olmalı (emsal `sk-k6-ek`: "SAKLA'nın
 * yanında %85 GERİ SAT"). Bu dosya her çifti tek yerde tutar:
 *
 *  B1 — Server kataloğundaki etiket: EN ve TR değeri i18n anahtarından okunur
 *       (katalog değişirse ⓘ ile birlikte kırmızı).
 *  B2 — TR ⓘ'nin hiçbir satırı çiftin EN sözünü taşımaz (büyük harf, sözcük sınırı).
 *  B3 — TR ⓘ çiftin TR sözünü en az bir kez anar (anma kaybolmaz).
 *  B4 — KARAR 58 c: TR cümlede emir adı kâr al · zarar durdur · izleyen stop;
 *       "take-profit", "stop-loss", "trailing stop" TR ⓘ, TR i18n ve sunucunun
 *       TR metin dosyalarında (`src` altı `.tr.ts`, yorum dışı) 0 (dar etiket
 *       TP · SL · TRAIL iki dilde aynı, bu desenin dışında).
 *
 * iOS'ta yaşayan tören etiketleri (PnL kartı, kimlik açılışı, düşüş, Genesis)
 * Server kataloğunda yok; TR değerleri iOS `tr.lproj/Localizable.strings`ten
 * birebir alındı, anahtarı yanında. iOS dizesi değişirse bu tablo da değişir.
 *
 * Bilerek EN kalan (bu nöbetin konusu değil): VIRTUAL $ (KARAR 23 b), VOID (Train
 * TR rozeti `train.durum.void` "VOID · VERİ YOK"), VESTED (KARAR 57 c), PUMPING ·
 * DUMPING (TR rozet aynı), CARAVAN (TR başlık aynı), komut sözdizimi ("close",
 * "trail %1"). 10-08 `sk-tr-overlay-ad`: iOS PnL kartı TR'de KÂR AL · ZARAR
 * DURDUR basar (iOS `sk-k6-y7`, KARAR 58 c) → TAKE PROFIT · STOP LOSS artık
 * muaf değil, çift olarak B2/B3'te.
 *
 * Saf test: veritabanı ve Redis yok.
 */
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

const KOK = join(__dirname, '../../src/content/sk');

type Cift = { en: string; tr: string; kaynak: string; i18n?: string };

function duz(o: unknown, on = '', cik: Record<string, string> = {}): Record<string, string> {
  if (typeof o === 'string') cik[on] = o;
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) duz(v, on ? `${on}.${k}` : k, cik);
  return cik;
}
function katalog(dil: 'en' | 'tr'): Record<string, string> {
  const cik: Record<string, string> = {};
  for (const f of readdirSync(join(KOK, 'i18n', dil)).filter((f) => f.endsWith('.json'))) {
    duz(JSON.parse(readFileSync(join(KOK, 'i18n', dil, f), 'utf-8')), f.replace(/\.json$/, ''), cik);
  }
  return cik;
}
const EN_KAT = katalog('en');
const TR_KAT = katalog('tr');

/** Server kataloğu: EN ve TR değeri anahtardan. */
function k(anahtar: string): Cift {
  return { en: EN_KAT[anahtar], tr: TR_KAT[anahtar], kaynak: `i18n ${anahtar}`, i18n: anahtar };
}
/** iOS tören dizesi (Server kataloğunda yok). */
function ios(anahtar: string, en: string, tr: string): Cift {
  return { en, tr, kaynak: `iOS ${anahtar}` };
}

export const CIFTLER: Cift[] = [
  k('arcade.up'), // "UP 3x" → "YUKARI 3x" (arcade.serix)
  k('bar.guide'),
  k('events.evet'),
  k('events.hayir'),
  k('m3.piyasa.emir.al'),
  k('m3.piyasa.emir.sat'),
  k('m3.piyasa.durum.new'),
  k('m3.piyasa.durum.bonding'),
  k('m3.piyasa.durum.expired'),
  k('m3.piyasa.durum.graduated'),
  { ...k('m3.piyasa.durum.rugged'), en: 'RUGGED' },
  k('terminal.pil.offers'),
  k('terminal.poz.kapat'),
  k('iz.offline'),
  k('iz.etiket.canli'),
  k('rozet.baglaniyor'),
  ios('pnl.header.tp', 'TAKE PROFIT', 'KÂR AL'),
  ios('pnl.header.sl', 'STOP LOSS', 'ZARAR DURDUR'),
  ios('pnl.liquidated', 'LIQUIDATED', 'LİKİDE OLDUN'),
  ios('pnl.first.edge', 'THE FIRST EDGE', 'İLK ÜSTÜNLÜK'),
  ios('pnl.first.fall', 'THE FIRST FALL', 'İLK DÜŞÜŞ'),
  ios('drop.owned.bridge', 'YOURS · SEE IT IN INVENTORY', 'SENİN · ENVANTERDE GÖR'),
  ios('identity.reveal.title', 'A NEW PATH REVEALED', 'YENİ BİR YOL AÇILDI'),
  ios('identity.reveal.explore', 'EXPLORE THE LINE', 'HATTI KEŞFET'),
  ios('identity.reveal.notNow', 'NOT NOW', 'ŞİMDİ DEĞİL'),
  ios('identity.investiture', 'YOU NOW WALK THE', 'ARTIK … YOLUNDASIN'),
  // KARAR 110 b (Denetim 316 §B): iOS bannerı «DÜŞÜŞ KİLİTLİ» (iOS Blok 319 L1); ⓘ dropmult aynı sözle (Server Blok 321)
  ios('lfa.drop.locked.banner', 'DROP LOCKED', 'DÜŞÜŞ KİLİTLİ'),
  ios('genesis.window.open', 'FIRST WIN — GENESIS WINDOW OPEN', 'İLK ZAFER — GENESIS PENCERESİ AÇIK'),
];

function kacis(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
/** Büyük harfli söz, harf sınırıyla (TR harfleri dahil). */
export function sozDeseni(soz: string): RegExp {
  return new RegExp(`(?<![A-Za-zÇĞİÖŞÜçğıöşü])${kacis(soz)}(?![A-Za-zÇĞİÖŞÜçğıöşü])`);
}

const TR_BILGI: Array<[string, string]> = [];
for (const f of readdirSync(join(KOK, 'info-tr')).filter((f) => f.endsWith('.json'))) {
  const j = JSON.parse(readFileSync(join(KOK, 'info-tr', f), 'utf-8'));
  for (const [yol, metin] of Object.entries(duz(j.sayfalar ?? {}))) TR_BILGI.push([`${f}:${yol}`, metin]);
}

describe('B0 · öz-sınav', () => {
  it('desen sözcük sınırını tutar', () => {
    expect(sozDeseni('UP').test('“UP 3x”, son üç tur')).toBe(true);
    expect(sozDeseni('UP').test('PUMPING ya da DUMPING')).toBe(false);
    expect(sozDeseni('NO').test("YES ya da NO'ya koy")).toBe(true);
    expect(sozDeseni('NO').test('NONE')).toBe(false);
    expect(sozDeseni('NEW').test('A NEW PATH')).toBe(true);
    expect(sozDeseni('CANLI').test('CANLIYKEN')).toBe(false);
  });
  it('TR ⓘ okundu', () => {
    expect(TR_BILGI.length).toBeGreaterThan(500);
  });
});

describe('B1 · Server kataloğu çiftleri', () => {
  it.each(CIFTLER.filter((c) => c.i18n).map((c) => [c.kaynak, c]))('%s EN ve TR değeri var, farklı', (_a, c) => {
    expect(typeof c.en).toBe('string');
    expect(typeof c.tr).toBe('string');
    expect(c.tr).not.toBe(c.en);
  });
  it('KARAR 57 c: VESTED rozeti TR\'de de VESTED (ⓘ onu böyle anar; süreç adı vesting kalır)', () => {
    expect(TR_KAT['m3.piyasa.vested']).toBe('VESTED');
    expect(TR_BILGI.some(([, m]) => sozDeseni('VESTED').test(m))).toBe(true);
  });
  it('Arcade seri rozeti TR düğme sözünü taşır (arcade.serix)', () => {
    expect(TR_KAT['arcade.serix']).toBe('{{p1}} {{p2}}x');
  });
});

describe('B2 · TR ⓘ EN etiket sözünü taşımaz', () => {
  it.each(CIFTLER.map((c) => [c.en, c]))('%s', (_a, c) => {
    const desen = sozDeseni(c.en);
    const bulunan = TR_BILGI.filter(([, m]) => desen.test(m)).map(([y, m]) => `${y} → ${m.slice(0, 90)}`);
    expect(bulunan).toEqual([]);
  });
});

describe('B3 · TR ⓘ TR etiket sözünü anar', () => {
  it.each(CIFTLER.map((c) => [`${c.tr} (${c.kaynak})`, c]))('%s', (_a, c) => {
    const desen = sozDeseni(c.tr);
    expect(TR_BILGI.some(([, m]) => desen.test(m))).toBe(true);
  });
});

describe('B4 · KARAR 58 c — TR cümlede emir adı TR', () => {
  const EN_EMIR = /take[- ]profit|stop[- ]loss|trailing stop/i;
  it('TR ⓘ (muafsız: PnL kartı şeridi dahil)', () => {
    const bulunan = TR_BILGI.filter(([, m]) => EN_EMIR.test(m)).map(([y, m]) => `${y} → ${m.slice(0, 90)}`);
    expect(bulunan).toEqual([]);
  });
  it('TR i18n', () => {
    const bulunan = Object.entries(TR_KAT).filter(([, m]) => EN_EMIR.test(m)).map(([a, m]) => `${a} → ${m}`);
    expect(bulunan).toEqual([]);
  });
  it('sunucunun TR metin dosyaları (*.tr.ts, yorum dışı)', () => {
    const SRC = join(__dirname, '../../src');
    const dosyalar = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => f.endsWith('.tr.ts'));
    expect(dosyalar.length).toBeGreaterThan(0);
    const bulunan = dosyalar.flatMap((f) =>
      readFileSync(join(SRC, f), 'utf-8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .split('\n')
        .filter((s) => !/^\s*\/\//.test(s) && EN_EMIR.test(s))
        .map((s) => `${f} → ${s.trim().slice(0, 90)}`),
    );
    expect(bulunan).toEqual([]);
  });
  it('TR terminal etiketleri KARAR 58 c sözünü taşır', () => {
    expect(TR_KAT['terminal.trail']).toBe('İZLEYEN STOP');
    expect(EN_EMIR.test('Trailing stop %{{p1}}')).toBe(true);
    expect(EN_EMIR.test('izleyen stop · TRAIL %')).toBe(false);
  });
});
