/**
 * TR ⓘ ve i18n: TP/SL'nin TR adı, Arena'nın yatırılanı, Pazar tek ad, paket tanıtımı TR (DERSLER KARAR 58 c · 57 e · 78)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * 10-08 (Blok 101): iOS tur 17 Arena'da "Bakiyenden yatırılan" der; Server TR ⓘ
 * aynı $1.000'ı "aynı $1.000 bakiye" diye anıyordu (stake rolü, KARAR 57 e).
 * Pazar'ı ⓘ "oyuncu pazarı" / "pazar yeri" diye, perps ⓘ ise işlem piyasasını
 * "pazar" diye anıyordu (KARAR 78: Pazar yalnız oyuncu pazarı). Paket kataloğunun
 * tanıtım cümlesi (`pack.blurb`) yalnız EN'di. Mevcut `tr-kulvar-yatirilan` Y1
 * stake'i yalnız EN "stake" sözcüğüyle eşler; Arena EN'i "balance" der, kaçıyordu.
 *
 *  T1 — TR metinde "stop-loss / take-profit / trailing (stop) / stop loss /
 *       take profit" ve şapkasız "kar al" yok (KARAR 58 c).
 *  T2 — EN cümle stop-loss / take-profit / trailing stop diyorsa TR karşılığı
 *       zarar durdur / kâr al / izleyen stop der.
 *  T3 — TR "TP" / "SL" / "TRAIL" kısaltması yalnız EN de aynı kısaltmayı
 *       taşıyorsa kalır (dar etiket, çizgi, komut sözdizimi — KARAR 58 c).
 *  A1 — TR'de "$1.000 bakiye" / "aynı (sanal) bakiye" yok: Arena/düello/odak
 *       seansının $1.000'ı stake rolüdür (KARAR 57 e).
 *  A2 — EN "$1,000 … balance", "takes its $1,000", "same … balance" (karşılaştırma
 *       "same … balance as X" hariç) diyen her TR cümle "yatır…" der.
 *  P1 — TR'de "pazar yeri", "oyuncu pazarı", "marketplace" yok (KARAR 78).
 *  P2 — TR "pazar" (Pazartesi hariç) yalnız EN marketplace / player market /
 *       item market karşılığında; işlem piyasası "piyasa"dır, dış NFT
 *       platformları "platform"dur.
 *  P3 — EN marketplace / player market / item market karşılığı her TR cümle "pazar" der.
 *  P4 — EN ⓘ (`info`) ve EN i18n (`i18n/en`) oyuncu pazarını cümle içinde de
 *       büyük harfle "Marketplace" der (Blok 491 · KARAR 78): küçük
 *       "marketplace" 0. API yolu (`/marketplace…`) ve kod adı
 *       (`marketplace.x`) sayılmaz.
 *  B1 — `i18n/en/paket.json` › `blurb.<id>` her pakette var ve kataloğun
 *       (`PACKS`) EN tanıtımıyla bayt bayt aynı.
 *  B2 — `i18n/tr/paket.json` › `blurb.<id>` dolu, bekleyen değil, EN'den farklı;
 *       Cosmetic Pack tanıtımının tür listesi onaylı ⓘ `inventory.cosmetics.nedir`
 *       ile aynı sözlerle biter (Blok 113: ilk öğe EN'de ayrı — paket "Keycaps" =
 *       nesne → tuş kapakları, ⓘ "Keyboard looks" = tür adı → Klavye görünümleri;
 *       KARAR 77 b).
 *  Ö  — vakum tabanı + öz-sınav: kurallar bozuk örneği yakalar, doğruyu geçirir.
 *
 * Taranan TR: ⓘ (`info-tr`), i18n (`i18n/tr`), kaynak izi balonu
 * (`kaynak-izi/kayit.json` › `balon.*.tr`), bildirim şablonları.
 * EN değişmez; kod adları ve anahtarlar KALIR (KARAR 57 g · 58 e · 78).
 * Saf test: veritabanı ve Redis yok.
 */
import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { PACKS } from '../../src/features/sk-klavye/packs.rules';

const SK = join(__dirname, '../../src/content/sk');
const SABLON = join(__dirname, '../../src/seed/notification-templates.data.ts');

export type Cift = { yer: string; en: string; tr: string };

function duz(o: unknown, on = '', cik: Record<string, string> = {}): Record<string, string> {
  if (typeof o === 'string') cik[on] = o;
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) duz(v, on ? `${on}.${k}` : k, cik);
  return cik;
}
const oku = (p: string) => JSON.parse(readFileSync(p, 'utf-8'));

function ciftler(): Cift[] {
  const cik: Cift[] = [];
  for (const f of readdirSync(join(SK, 'info-tr')).filter((f) => f.endsWith('.tr.json'))) {
    const enYol = join(SK, 'info', f.replace(/\.tr\.json$/, '.json'));
    if (!existsSync(enYol)) continue;
    const tr = duz(oku(join(SK, 'info-tr', f)));
    const en = duz(oku(enYol));
    for (const [k, v] of Object.entries(tr)) if (typeof en[k] === 'string') cik.push({ yer: `ⓘ ${f} ${k}`, en: en[k], tr: v });
  }
  for (const f of readdirSync(join(SK, 'i18n', 'tr')).filter((f) => f.endsWith('.json'))) {
    const tr = duz(oku(join(SK, 'i18n', 'tr', f)));
    const en = duz(oku(join(SK, 'i18n', 'en', f)));
    for (const [k, v] of Object.entries(tr)) if (typeof en[k] === 'string') cik.push({ yer: `i18n ${f} ${k}`, en: en[k], tr: v });
  }
  const balon = (o: unknown, yol: string): void => {
    if (Array.isArray(o)) o.forEach((v, i) => balon(v, `${yol}/${i}`));
    else if (o && typeof o === 'object') {
      const r = o as Record<string, unknown>;
      if (typeof r.en === 'string' && typeof r.tr === 'string' && yol.includes('/balon/')) cik.push({ yer: `kaynak-izi ${yol}`, en: r.en, tr: r.tr });
      for (const [k, v] of Object.entries(r)) balon(v, `${yol}/${k}`);
    }
  };
  balon(oku(join(SK, 'kaynak-izi', 'kayit.json')), '');
  return cik;
}

const kucuk = (s: string) => s.toLocaleLowerCase('tr');
const HARF = 'a-zçğıöşüâîû';
const sozBasi = (kok: string) => new RegExp(`(?<![${HARF}])(?:${kok})`, 'u');

// T — TP/SL (KARAR 58 c)
const TR_EN_EMIR = /stop[- ]?loss|take[- ]?profit|trailing/u;
const TR_SAPKASIZ = sozBasi('kar al');
const EN_SL = /\bstop[- ]loss\b/i;
const EN_TP = /\btake[- ]profit\b/i;
const EN_TRAIL = /\btrailing stop\b/i;
const KISALTMA = /(?<![A-Za-z])(TP|SL|TRAIL)(?![A-Za-z])/giu;

// A — Arena / düello / odak $1.000'ı stake rolü (KARAR 57 e)
const TR_BAKIYE_STAKE = /\$1\.000(?:['’][a-zçğıöşü]+)?\s+bakiye|aynı (?:sanal )?bakiye/u;
const EN_STAKE_BAKIYE = [
  /\$1,000[^.;:]*\bbalance\b/i,
  /\btakes? (?:its |a )?\$1,000\b/i,
  /\bsame\b[^.;:]{0,25}\bbalance\b(?!\s+as\b)/i,
];
const TR_YATIR = /yatır/u;

// P — Pazar (KARAR 78)
const TR_PAZAR_YASAK = /pazar yeri|oyuncu pazar|market ?place/u;
const TR_PAZAR = sozBasi('pazar(?!tesi)');
const EN_PAZAR = /\bmarket ?place|\b(?:player|item) market\b/i;

export function t1(m: { yer: string; tr: string }[]): string[] {
  return m.filter((x) => TR_EN_EMIR.test(kucuk(x.tr)) || TR_SAPKASIZ.test(kucuk(x.tr))).map((x) => `${x.yer}: "${x.tr}"`);
}
export function t2(c: Cift[]): string[] {
  const cik: string[] = [];
  for (const x of c) {
    const tr = kucuk(x.tr);
    if (EN_SL.test(x.en) && !tr.includes('zarar durdur')) cik.push(`${x.yer} (SL): "${x.tr}"`);
    if (EN_TP.test(x.en) && !tr.includes('kâr al')) cik.push(`${x.yer} (TP): "${x.tr}"`);
    if (EN_TRAIL.test(x.en) && !tr.includes('izleyen stop')) cik.push(`${x.yer} (TRAIL): "${x.tr}"`);
  }
  return cik;
}
export function t3(c: Cift[]): string[] {
  const cik: string[] = [];
  for (const x of c) {
    const en = new Set([...x.en.matchAll(KISALTMA)].map((m) => m[1].toUpperCase()));
    for (const m of x.tr.matchAll(KISALTMA)) if (!en.has(m[1].toUpperCase())) cik.push(`${x.yer} (${m[1]}): "${x.tr}"`);
  }
  return cik;
}
export function a1(m: { yer: string; tr: string }[]): string[] {
  return m.filter((x) => TR_BAKIYE_STAKE.test(kucuk(x.tr))).map((x) => `${x.yer}: "${x.tr}"`);
}
export function a2(c: Cift[]): string[] {
  return c
    .filter((x) => EN_STAKE_BAKIYE.some((r) => r.test(x.en)))
    .filter((x) => !TR_YATIR.test(kucuk(x.tr)))
    .map((x) => `${x.yer}: "${x.tr}" ↔ EN "${x.en}"`);
}
const EN_PAZAR_KUCUK = /(?<![/\w.])marketplace(?![\w/]|\.\w)/u;
export function p4(m: { yer: string; en: string }[]): string[] {
  return m.filter((x) => EN_PAZAR_KUCUK.test(x.en)).map((x) => `${x.yer}: "${x.en}"`);
}
function enMetinler(): { yer: string; en: string }[] {
  const cik: { yer: string; en: string }[] = [];
  for (const k of ['info', join('i18n', 'en')])
    for (const f of readdirSync(join(SK, k)).filter((f) => f.endsWith('.json')))
      for (const [a, v] of Object.entries(duz(oku(join(SK, k, f))))) cik.push({ yer: `${k} ${f} ${a}`, en: v });
  return cik;
}
export function p1(m: { yer: string; tr: string }[]): string[] {
  return m.filter((x) => TR_PAZAR_YASAK.test(kucuk(x.tr))).map((x) => `${x.yer}: "${x.tr}"`);
}
export function p2(c: Cift[]): string[] {
  return c.filter((x) => TR_PAZAR.test(kucuk(x.tr)) && !EN_PAZAR.test(x.en)).map((x) => `${x.yer}: "${x.tr}" ↔ EN "${x.en}"`);
}
export function p3(c: Cift[]): string[] {
  return c.filter((x) => EN_PAZAR.test(x.en) && !TR_PAZAR.test(kucuk(x.tr))).map((x) => `${x.yer}: "${x.tr}"`);
}

const CIFTLER = ciftler();
const EN_METINLER = enMetinler();
/** Bildirim şablonlarının TR gövdeleri dosyada düz metin; satır satır taranır. */
const SABLON_SATIRLARI = readFileSync(SABLON, 'utf-8')
  .split('\n')
  .map((tr, i) => ({ yer: `notification-templates.data.ts:${i + 1}`, tr }))
  .filter((x) => /locale: 'tr-TR'/.test(x.tr));
const TR_METINLER = [...CIFTLER.map(({ yer, tr }) => ({ yer, tr })), ...SABLON_SATIRLARI];

describe('KARAR 58 c — TP/SL TR\'de kâr al · zarar durdur · izleyen stop', () => {
  it('T1: TR metinde stop-loss / take-profit / trailing stop ve şapkasız "kar al" yok', () => {
    expect(t1(TR_METINLER)).toEqual([]);
  });
  it('T2: EN stop-loss / take-profit / trailing stop karşılığı TR adı taşır', () => {
    expect(t2(CIFTLER)).toEqual([]);
  });
  it('T3: TR TP / SL / TRAIL kısaltması yalnız EN de taşıyorsa kalır', () => {
    expect(t3(CIFTLER)).toEqual([]);
  });
});

describe('KARAR 57 e — Arena / düello / odak $1.000\'ı TR\'de yatırılan', () => {
  it('A1: TR\'de "$1.000 bakiye" ve "aynı (sanal) bakiye" yok', () => {
    expect(a1(TR_METINLER)).toEqual([]);
  });
  it('A2: EN "$1,000 … balance" / "takes its $1,000" / "same … balance" karşılığı TR "yatır…" der', () => {
    expect(a2(CIFTLER)).toEqual([]);
  });
});

describe('KARAR 78 — oyuncu pazarı TR\'de Pazar', () => {
  it('P1: TR\'de "pazar yeri", "oyuncu pazarı", "marketplace" yok', () => {
    expect(p1(TR_METINLER)).toEqual([]);
  });
  it('P2: TR "pazar" yalnız EN marketplace / player market karşılığında', () => {
    expect(p2(CIFTLER)).toEqual([]);
  });
  it('P3: EN marketplace / player market karşılığı TR "pazar" der', () => {
    expect(p3(CIFTLER)).toEqual([]);
  });
  it('P4: EN ⓘ ve i18n oyuncu pazarını "Marketplace" der (küçük harf 0, API yolu hariç)', () => {
    expect(p4(EN_METINLER)).toEqual([]);
  });
});

describe('Paket tanıtımı (pack.blurb) TR\'de de var', () => {
  const en = oku(join(SK, 'i18n', 'en', 'paket.json')) as Record<string, string>;
  const tr = oku(join(SK, 'i18n', 'tr', 'paket.json')) as Record<string, string>;
  const bekleyen: string[] = oku(join(SK, 'index.json')).i18n.bekleyen.tr;

  it('B1: her paketin EN tanıtımı i18n\'de kataloğun cümlesiyle bayt bayt aynı', () => {
    expect(PACKS.length).toBeGreaterThanOrEqual(2);
    for (const p of PACKS) expect([p.id, en[`blurb.${p.id}`]]).toEqual([p.id, p.blurb]);
  });
  it('B2: her paketin TR tanıtımı dolu, bekleyen değil, EN\'den farklı; Cosmetic Pack tür listesi = onaylı ⓘ sözleri', () => {
    for (const p of PACKS) {
      const k = `blurb.${p.id}`;
      expect([k, typeof tr[k] === 'string' && tr[k].trim().length > 0]).toEqual([k, true]);
      expect(bekleyen).not.toContain(`paket:${k}`);
      expect(tr[k]).not.toBe(en[k]);
    }
    const envanter = oku(join(SK, 'info-tr', 'inventory.icerik.tr.json'));
    expect(envanter.durum).toBe('onayli');
    const kuyruk = (x: string) => x.slice(x.indexOf(',')); // ilk öğeden sonrası: animasyonlar … profil resimleri
    expect(kuyruk(tr['blurb.cosmetic'])).toBe(kuyruk(envanter.sayfalar['inventory.cosmetics'].nedir));
  });
});

describe('Ö — vakum ve öz-sınav', () => {
  it('vakum: yeterince çift ve TR metin taranıyor; bilinen doğru örnekler bulunuyor', () => {
    expect(CIFTLER.length).toBeGreaterThan(2000);
    expect(SABLON_SATIRLARI.length).toBeGreaterThan(20);
    expect(CIFTLER.some((x) => x.yer.includes('terminal.orders.nasil.0'))).toBe(true);
    expect(CIFTLER.some((x) => x.yer.includes('arena.duel.nasil.0'))).toBe(true);
    expect(EN_METINLER.length).toBeGreaterThan(CIFTLER.length);
    expect(EN_METINLER.some((x) => x.yer.includes('transparency.icerik.json'))).toBe(true);
  });
  const c = (en: string, tr: string): Cift[] => [{ yer: 'x', en, tr }];
  const m = (tr: string) => [{ yer: 'x', tr }];
  it('T kuralları bozuğu yakalar, doğruyu geçirir', () => {
    expect(t1(m('Stop-loss seviyene gelince kapatır.'))).toHaveLength(1);
    expect(t1(m('Kar al tetiklendi.'))).toHaveLength(1);
    expect(t1(m('Kâr al tetiklendi.'))).toHaveLength(0);
    expect(t1(m('Jupiter Perps: limit, TP/SL; trailing yok'))).toHaveLength(1);
    expect(t2(c('Stop-loss closes it.', 'SL kapatır.'))).toHaveLength(1);
    expect(t2(c('Take-profit closes it.', 'Kâr al kapatır.'))).toHaveLength(0);
    expect(t3(c('Take-profit closes it.', 'TP kapatır.'))).toHaveLength(1);
    expect(t3(c('You pick only TP and SL.', 'Yalnız TP ve SL\'yi seçersin.'))).toHaveLength(0);
    expect(t3(c('"tp 210", "sl 180"', '"tp 210", "sl 180"'))).toHaveLength(0);
  });
  it('A kuralları bozuğu yakalar, doğruyu geçirir', () => {
    expect(a1(m('Aynı piyasa, aynı $1.000 bakiye: kuyruğa gir.'))).toHaveLength(1);
    expect(a1(m('Herkes aynı sanal bakiyeyle oynar.'))).toHaveLength(1);
    expect(a1(m('Fun ve manipülasyon modundaki sanal dolar bakiyesinin aynısı.'))).toHaveLength(0);
    expect(a2(c('Same market, same $1,000 balance.', 'Aynı piyasa, aynı $1.000.'))).toHaveLength(1);
    expect(a2(c('Same market, same $1,000 balance.', 'Aynı piyasa, aynı yatırılan $1.000.'))).toHaveLength(0);
    expect(a2(c('The same virtual dollar balance as Fun.', 'Fun\'daki bakiyenin aynısı.'))).toHaveLength(0);
    expect(a2(c('A match takes its $1,000 from it.', 'Maç $1.000\'ını buradan alır.'))).toHaveLength(1);
  });
  it('P kuralları bozuğu yakalar, doğruyu geçirir', () => {
    expect(p1(m('ayrıca pazar yeri komisyonları'))).toHaveLength(1);
    expect(p1(m('Mağaza oyuncu pazarına emir koymaz.'))).toHaveLength(1);
    expect(p1(m('Pazar\'da teklif ver.'))).toHaveLength(0);
    expect(p2(c('Each row shows market, side.', 'Her satır pazar, yön gösterir.'))).toHaveLength(1);
    expect(p2(c('Votes run Monday to Monday.', 'Oylamalar Pazartesiden Pazartesiye koşar.'))).toHaveLength(0);
    expect(p2(c('plus marketplace commissions', 'ayrıca pazar komisyonları'))).toHaveLength(0);
    expect(p3(c('plus marketplace commissions', 'ayrıca ilan komisyonları'))).toHaveLength(1);
    expect(p3(c('Item market: orders last 7 days.', 'Eşya piyasası: emirler 7 gün sürer.'))).toHaveLength(1);
    const e = (en: string) => [{ yer: 'x', en }];
    expect(p4(e('plus marketplace commissions'))).toHaveLength(1);
    expect(p4(e('reforge after Paragon, marketplace, KEYS listing'))).toHaveLength(1);
    expect(p4(e('No marketplace.'))).toHaveLength(1);
    expect(p4(e('plus Marketplace commissions'))).toHaveLength(0);
    expect(p4(e('route mounts (/lfa · /marketplace …)'))).toHaveLength(0);
    expect(p4(e('GET /marketplace/pairs'))).toHaveLength(0);
    expect(p4(e('marketplace.fill.stale_order_cancelled'))).toHaveLength(0);
  });
});
