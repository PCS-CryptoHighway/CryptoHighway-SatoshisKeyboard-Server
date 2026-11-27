/**
 * Blok 136 — testler koşu saatine bağlı değil (2026-10-09; web Blok 135 yöntemi)
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Olay: `sk-kesim-tohum` T5/T6 UTC 22:57–24:00 arasında kırmızı (Blok 125 + 128 tam
 * süitleri). Test `D0`ı gerçek saatten alıp kesim saatini `SK_CLOCK_OFFSET_MS` ile
 * GERÇEK saate göreli kaydırıyordu: "şimdi = D0 + 1 gün + 1 dk + ms" niyeti, gerçekte
 * "şimdi = gerçek an + 1 gün + 1 dk + ms" idi; gece yarısına yakın ikinci pencere de
 * kapandı. Tam süit 5 kaydırılmış anda (UTC 23:59:30 · 00:00:30 · ay sonu · yıl sonu ·
 * +10 gün) aynı sınıftan: `sk-kesim` K6–K16 (`ofset(n)` gerçek ana göreli; 23:59'da bir
 * pencere fazla) + K2–K5 (kapanış "90 sn önce" UTC 00:00–00:01:30'da dünkü pencereye
 * düşer), `caravan.item` (sabit 2026-11-02 / 2027-01-01 "gelecek" pencere), `sk-efsane`
 * G10/G11 (HTTP okuması gerçek saatte, fikstür T0 = 2026-10-05; 2027-06-07'den sonra).
 *
 * Sözleşme:
 *  S1 — tek test saati: `jest.config.js › setupFiles`in İLKİ `tests/setup/saat.ts`;
 *       `SK_TEST_NOW` verilirse `Date` o andan başlar ve işler, verilmezse dokunulmaz.
 *  S2 — kaydırılmış koşuda saat gerçekten kaydırılmış; gerçek koşuda gerçek.
 *  S3 — gerçek saate bağlı fikstür 🔴: testte kesim/arena saat ofsetine yazılan her
 *       değer MUTLAK bir anı hedefler (`<an> - Date.now()`); gerçek ana göreli ofset
 *       yalnız `GORELI_OFSET`te dosya + sayı + gerekçe ile (saati "şimdi" olarak
 *       okumayan yerler). Yeni ya da büyüyen 🔴; sayısı tutmayan/kalkan ad bayat 🔴;
 *       gerekçesiz 🔴.
 *  S4 — gerçek saat istisnası: kaydırılamayan saate (Postgres `now()`) bağlı İDDİA
 *       `gercekSaatte(() => …)` içinde yazılır ve kaydırmada KOŞMAZ (ölçülmedi, yeşil
 *       değil); testin geri kalanı ve yan etkileri koşar (bütün testi atlamak sonraki
 *       testleri düşürdü: sk-buyume H2–H5, segment-rollup). Her kullanım `GERCEK_SAAT`te
 *       dosya + sayı + gerekçe ile; yeni, büyüyen ya da bayat 🔴.
 *  S5 — sentetik ısırma: dedektörler göreli ofseti yakalar, mutlak ofseti geçer.
 *  S6 — sabit ileri tarih: testte bugünden (Blok 136: 2026-10-09) ileri bir takvim günü
 *       yazan dize `GELECEK_TARIH`te dosya + sayı + gerekçe ile — o gün gelince
 *       kendiliğinden kırmızıya dönen fikstür (caravan `2026-11-02`, efsane 2027-06-07)
 *       bu listeye ancak uzak anda ölçülüp yeşil kalarak girer. Yeni ya da büyüyen 🔴, bayat 🔴.
 *
 * 5 an taraması: `bash tools/nobet/saat_noktalari.sh` → `tools/nobet/saat-noktalari-karnesi.txt`.
 * Saf test: veritabanı ve Redis yok.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

import { TEST_SAATI_DEGISKENI, kaydirilmisDate, testSaati } from '../setup/saat';

const KOK = join(__dirname, '..', '..');
const oku = (rel: string) => readFileSync(join(KOK, rel), 'utf-8');

function testDosyalari(d: string): string[] {
  return readdirSync(d).flatMap((n) => {
    const p = join(d, n);
    return statSync(p).isDirectory() ? testDosyalari(p) : p.endsWith('.ts') ? [relative(KOK, p)] : [];
  });
}
const BU = 'tests/sk/sk-saat-test.test.ts';
/** Düzeneğin kendi tanımları sayılmaz (saat kurucusu, `gercekSaatte` işlevi). */
const TANIMLAR = new Set([BU, 'tests/setup/saat.ts', 'tests/utils/gercek-saat.ts']);
const dosyalar = () => testDosyalari(join(KOK, 'tests')).filter((f) => !TANIMLAR.has(f)).sort();

const yorumsuz = (s: string) =>
  s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"`])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));

/** Saat ofsetine yazım: `process.env[SAAT_OFSET_DEGISKENI] = …` ya da `process.env.SK_CLOCK_OFFSET_MS = …` (satır sonuna dek). */
export const OFSET_YAZIMI = /process\.env(?:\[\s*SAAT_OFSET_DEGISKENI\s*\]|\.SK_CLOCK_OFFSET_MS|\[\s*['"]SK_CLOCK_OFFSET_MS['"]\s*\])\s*=(?!=)([^;\n]*)/g;
/** Mutlak hedef: değer gerçek anı çıkarır (`<an> - Date.now()`). */
export const MUTLAK = /-\s*Date\.now\(\s*\)/;

export function goreliOfsetler(metin: string): number {
  let n = 0;
  for (const m of yorumsuz(metin).matchAll(OFSET_YAZIMI)) if (!MUTLAK.test(m[1])) n++;
  return n;
}
export const GERCEK_SAAT_KULLANIMI = /\bgercekSaatte\s*\(/g;

/** dosya → [sayı, gerekçe] */
export const GORELI_OFSET: Record<string, [number, string]> = {
  'tests/sk/sk-arena.test.ts': [1, "'saat kaydırması yalnız üretim dışı': saatKaydirmasiMs() sayıyı geri okur; şimdi okunmuyor"],
  'tests/sk/sk-kesim.test.ts': [1, "'SK_CLOCK_OFFSET_MS test dışında … fırlatır': modül yükleme kapısı; şimdi okunmuyor"],
};
const PG = 'Postgres now()';
const DB = 'kaydırmada ölçülmez (tests/utils/gercek-saat.ts)';
export const GERCEK_SAAT: Record<string, [number, string]> = {
  'tests/analytics/funnel-apple.test.ts': [1, `olay satırı createdAt = ${PG}; 30 günlük huni penceresi süreç şimdisinden — ${DB}`],
  'tests/clash/eslestirme.test.ts': [1, `kuyruk joinedAt = ${PG}; eşleşme penceresi bekleme süresinden (süreç şimdisi) — ${DB}`],
  'tests/core/saat-dilimi-ham-sql.test.ts': [3, `ham SQL NOW() ile yazılan createdAt/updatedAt süreç şimdisiyle karşılaştırılır — ${DB}`],
  'tests/faz0/segment-rollup.test.ts': [1, `ödeme createdAt = ${PG}; 7 günlük pencere süreç şimdisinden — ${DB}`],
  'tests/faz1/founder-offer.test.ts': [2, `founder penceresi kullanıcı createdAt'ten (${PG}), açıklık süreç şimdisinden — ${DB}`],
  'tests/lfa/ultimate-gold-bonusu.test.ts': [2, `günlük tavan EconomyMutation.createdAt (${PG}) ≥ süreç saatinin UTC gün başı — ${DB}`],
  'tests/marketplace/coin-rayi.test.ts': [1, `dolum zamanı ${PG}; mum aralığı süreç şimdisinden — ${DB}`],
  'tests/purchase/olu-buton-yuzeyleri.test.ts': [1, `founder penceresi kullanıcı createdAt'ten (${PG}) — ${DB}`],
  'tests/sk/sk-ajan.test.ts': [1, `kesimTara SkCutoff.createdAt (${PG}) ≥ süreç şimdisi − tarama aralığı — ${DB}`],
  'tests/sk/sk-btc-fall.test.ts': [1, `şeffaflık "bugün" EconomyMutation.createdAt (${PG}) ile süreç gününü karşılaştırır — ${DB}`],
  'tests/sk/sk-buyume.test.ts': [1, `hediye expiresAt süreçte, createdAt ${PG}; aradaki 7 gün ölçülür — ${DB}`],
  'tests/sk/sk-train-ilerleme.test.ts': [1, `sefer sırası: biri süreç saatiyle (acildi), öteki ${PG} varsayılanıyla — ${DB}`],
  'tests/user/guest-prune.test.ts': [1, `ActiveMission.openedAt = ${PG}; boşta gün eşiği süreç şimdisinden — ${DB}`],
};

/** Takvim günü dizesi (tırnak/şablon başı); BLOK_GUNU'nden ileri olanlar sayılır. */
export const TARIH_DIZESI = /['"`](20\d\d-[01]\d-[0-3]\d)/g;
export const BLOK_GUNU = '2026-10-09';
export function ileriTarihler(metin: string): number {
  let n = 0;
  for (const m of yorumsuz(metin).matchAll(TARIH_DIZESI)) if (m[1] > BLOK_GUNU) n++;
  return n;
}
const UZAK = 'Blok 136 ölçtü: dosya 2026-11-03 · 2027-01-02 · 2031-03-02 · 2100-01-02 kaydırılmış anlarında yeşil';
export const GELECEK_TARIH: Record<string, [number, string]> = {
  'tests/analytics/subscription-revenue.test.ts': [1, UZAK],
  'tests/caravan/kervan-rafi-seed.test.ts': [2, UZAK],
  'tests/daily-challenge/haftalik-ray.test.ts': [1, UZAK],
  'tests/faz5/vip.test.ts': [1, UZAK],
  'tests/marketplace/order-expiry-window.test.ts': [1, UZAK],
  'tests/orders/settlement-at.test.ts': [13, UZAK],
  'tests/purchase/season-orphan-incident.test.ts': [1, UZAK],
  'tests/season/gunluk-kota-gorunurlugu.test.ts': [8, UZAK],
  'tests/season/sezon-ekonomi-korumasi.test.ts': [4, UZAK],
  'tests/sk/m5.test.ts': [2, UZAK],
  'tests/sk/sk-efsane.test.ts': [10, `fikstür T0 = 2026-10-05; kural çağrıları anı parametre alır, G10 HTTP okuması T0 + 4 güne sabit (2027-06-07 bombası kapandı); ${UZAK}`],
  'tests/sk/sk-paket.test.ts': [3, UZAK],
  'tests/sk/sk-train-icerik.test.ts': [10, 'C-P09 (2026-11-02) + S-P04k (2026-11-05) + C-P10 (2026-11-05) + C-P11 (2026-11-06) + C-P12 (2026-11-06) + C-P14 (2026-11-06) + C-P15 (2026-11-06) + C-P16 (2026-11-06) + C-P17 (2026-11-06) + C-P18 (2026-11-12) telif ölçüm tarihleri: p09.json · p04.json · p10.json · p11.json · p12.json · p14.json · p15.json · p16.json · p17.json · p18.json `telif.olcumTarihi` ile eşitlik — saat okunmaz, takvim kayınca değişmez'],
  'tests/subscription/abonelik-arsivi-kurallar.test.ts': [4, 'sabit fikstür tarihleri (simdi 2026-11-27 ×2 · ileri 2026-12-20 · gecmis 2026-11-01): abonelik bitişi simdi\'den ileri olmalı; diriltmeHali / aktifAbonelikWhere / abonelikAktifMi anı parametre alır — saat okunmaz, takvim kayınca değişmez'],
  'tests/subscription/subscription-expiry.test.ts': [1, UZAK],
};

export function fark(bulunan: Record<string, number>, adli: Record<string, [number, string]>): string[] {
  const out: string[] = [];
  for (const [f, n] of Object.entries(bulunan)) if (adli[f]?.[0] !== n) out.push(`${f}: ${n} bulundu, ${adli[f]?.[0] ?? 0} adlı`);
  for (const [f, [n]] of Object.entries(adli)) if (!(f in bulunan)) out.push(`${f}: ${n} adlı, 0 bulundu (bayat)`);
  for (const [f, [, neden]] of Object.entries(adli)) if (!neden || neden.trim().length < 20) out.push(`${f}: gerekçesiz`);
  return out;
}
function say(re: (m: string) => number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const f of dosyalar()) {
    const n = re(oku(f));
    if (n) out[f] = n;
  }
  return out;
}

describe('S1 — tek test saati', () => {
  it('jest.config setupFiles ilk sırada tests/setup/saat.ts', () => {
    const cfg = require(join(KOK, 'jest.config.js'));
    expect(cfg.setupFiles[0]).toBe('<rootDir>/tests/setup/saat.ts');
  });

  it('SK_TEST_NOW yok/boş → kurulum yok; tarih değil → koşu başlamaz', () => {
    expect(testSaati(undefined)).toBeNull();
    expect(testSaati('')).toBeNull();
    expect(testSaati('2026-10-09T23:59:30Z')).toBe(Date.UTC(2026, 9, 9, 23, 59, 30));
    expect(() => testSaati('dün gece')).toThrow(TEST_SAATI_DEGISKENI);
  });

  it('kaydırılmış Date o andan başlar ve işler; argümanlı kurucu, UTC, parse, instanceof aynen', async () => {
    const hedef = Date.UTC(2026, 11, 31, 23, 59, 30);
    const K = kaydirilmisDate(Date, hedef);
    const a = K.now();
    expect(a - hedef).toBeGreaterThanOrEqual(0);
    expect(a - hedef).toBeLessThan(1_000);
    expect(new K().getTime() - hedef).toBeLessThan(1_000);
    await new Promise((r) => setTimeout(r, 25));
    expect(K.now()).toBeGreaterThan(a);
    expect(new K(0).getTime()).toBe(0);
    expect(new K('2026-01-01T00:00:00Z').toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(new K(2026, 0, 1).getTime()).toBe(new Date(2026, 0, 1).getTime());
    expect(K.UTC(2026, 0, 1)).toBe(Date.UTC(2026, 0, 1));
    expect(K.parse('2026-01-01T00:00:00Z')).toBe(Date.parse('2026-01-01T00:00:00Z'));
    expect(new K()).toBeInstanceOf(Date);
    expect(new Date(0)).toBeInstanceOf(K);
    expect(Date.parse((K as unknown as () => string)()) - hedef).toBeLessThan(2_000);
  });

  it('jest.spyOn(Date, "now") kaydırılmış saatte de çalışır; geri alınınca saat yine işler (Proxy kusuru, Blok 136)', () => {
    const hedef = Date.UTC(2026, 9, 9, 23, 59, 30);
    const K = kaydirilmisDate(Date, hedef);
    const casus = jest.spyOn(K, 'now').mockReturnValue(1_234);
    expect(K.now()).toBe(1_234);
    casus.mockImplementation(() => 5_678);
    expect(K.now()).toBe(5_678);
    casus.mockRestore();
    expect(K.now() - hedef).toBeLessThan(1_000);
    expect(K.now() - hedef).toBeGreaterThanOrEqual(0);
  });
});

describe('S2 — bu koşunun saati', () => {
  const hedef = testSaati(process.env[TEST_SAATI_DEGISKENI]);
  const gercek = () => performance.timeOrigin + performance.now();

  (hedef === null ? it : it.skip)('SK_TEST_NOW yokken saat gerçek', () => {
    expect(Math.abs(Date.now() - gercek())).toBeLessThan(5_000);
    expect(Math.abs(new Date().getTime() - gercek())).toBeLessThan(5_000);
  });

  (hedef === null ? it.skip : it)('SK_TEST_NOW varken saat o andan işliyor (dosya başı)', () => {
    const fark = Date.now() - (hedef as number);
    expect(fark).toBeGreaterThanOrEqual(0);
    expect(fark).toBeLessThan(10 * 60_000);
    expect(Math.abs(new Date().getTime() - Date.now())).toBeLessThan(1_000);
  });
});

describe('S3 — gerçek saate göreli saat ofseti (gerçek saate bağlı fikstür)', () => {
  it('göreli ofset yazımı yalnız GORELI_OFSET listesinde, sayısı ve gerekçesiyle', () => {
    expect(fark(say(goreliOfsetler), GORELI_OFSET)).toEqual([]);
  });
});

describe('S4 — kaydırılamayan saat istisnası', () => {
  it('gercekSaatte kullanımı yalnız GERCEK_SAAT listesinde, sayısı ve gerekçesiyle', () => {
    expect(fark(say((m) => (yorumsuz(m).match(GERCEK_SAAT_KULLANIMI) ?? []).length), GERCEK_SAAT)).toEqual([]);
  });
});

describe('S6 — sabit ileri tarih (o gün gelince kırmızıya dönen fikstür)', () => {
  it('bugünden ileri takvim günü yalnız GELECEK_TARIH listesinde, sayısı ve gerekçesiyle', () => {
    expect(fark(say(ileriTarihler), GELECEK_TARIH)).toEqual([]);
  });
});

describe('S5 — sentetik ısırma', () => {
  it('göreli ofset yakalanır; mutlak ofset ve yorum geçer', () => {
    expect(goreliOfsetler('const k = (ms: number) => { process.env[SAAT_OFSET_DEGISKENI] = String(DAY_MS + 60_000 + ms); };')).toBe(1);
    expect(goreliOfsetler("process.env.SK_CLOCK_OFFSET_MS = '5000';")).toBe(1);
    expect(goreliOfsetler('const k = (ms: number) => { process.env[SAAT_OFSET_DEGISKENI] = String(D0 + DAY_MS + ms - Date.now()); };')).toBe(0);
    expect(goreliOfsetler('// process.env[SAAT_OFSET_DEGISKENI] = String(DAY_MS);')).toBe(0);
    expect(goreliOfsetler('expect(process.env[SAAT_OFSET_DEGISKENI] === x)')).toBe(0);
  });

  it('ileri tarih: bugünden ileri dize sayılır; geçmiş, yorum ve tırnaksız sayı geçer', () => {
    expect(ileriTarihler("startsAt: '2026-11-02T00:05:00.000Z'")).toBe(1);
    expect(ileriTarihler('const T0 = new Date(`2027-01-01T00:00:00Z`);')).toBe(1);
    expect(ileriTarihler("endsAt: '2026-01-01T00:06:00.000Z'")).toBe(0);
    expect(ileriTarihler("// startsAt: '2030-01-01'")).toBe(0);
    expect(ileriTarihler('const n = 2030-01-01;')).toBe(0);
  });

  it('fark: yeni, büyüyen, bayat ve gerekçesiz ad kırmızı', () => {
    const neden = 'yirmi karakterden uzun bir gerekçe';
    expect(fark({ a: 1 }, {})).toEqual(['a: 1 bulundu, 0 adlı']);
    expect(fark({ a: 2 }, { a: [1, neden] })).toEqual(['a: 2 bulundu, 1 adlı']);
    expect(fark({}, { a: [1, neden] })).toEqual(['a: 1 adlı, 0 bulundu (bayat)']);
    expect(fark({ a: 1 }, { a: [1, ''] })).toEqual(['a: gerekçesiz']);
    expect(fark({ a: 1 }, { a: [1, neden] })).toEqual([]);
  });
});
