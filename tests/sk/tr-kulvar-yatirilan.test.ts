/**
 * TR'de sıralama lane'i KULVAR, stake YATIRILAN, creator YARATICI (DERSLER KARAR 57 a · b · e)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * 10-08: Arcade TR ⓘ ve i18n stake'i "bahis" / "miktar" diye, Hall ⓘ Ranked
 * lane'ini "şerit" diye anıyordu; terminal başlığı ise KULVAR. KARAR 57: bir EN
 * rol her TR yüzeyde tek kelime. Bu dosya Server TR içeriğinin tamamını tarar:
 * ⓘ (`info-tr`), i18n (`i18n/tr`), kaynak izi balonu (`kaynak-izi/kayit.json`
 * › `balon.*.tr`), bildirim şablonları (`seed/notification-templates.data.ts`).
 *
 *  K1 — EN "lane" (sosyal hat hariç) karşılığı olan her TR cümle "kulvar" der,
 *       "şerit" demez (KARAR 57 a).
 *  K2 — TR "şerit" yalnız EN tape/strip karşılığında kalır (fiyat şeridi; manip
 *       ⓘ'de tape "şerit" kalır). Highway Pass'in premium şeridi SK içeriğinde yok.
 *  Y1 — EN "stake" (kripto staking hariç) karşılığı olan her TR cümle "yatır…"
 *       der; "bahis", "miktar", "bankrol", "ayrılan/ayırır", "stake" demez (KARAR 57 e).
 *  Y2 — TR içeriğin hiçbir yerinde "bahis" yok (mağaza yasak listesindeki söz).
 *  Y3 — TR "stake" yalnız kripto staking'de ("stake edilen JUP").
 *  C1 — EN "creator" karşılığı her TR cümle "yaratıcı" der, "kurucu" demez
 *       (KARAR 57 b; KURUCU yalnız founder — Kurucu hediyesi, KURUCU DESTEKÇİ).
 *  Ö  — vakum tabanı + öz-sınav: kurallar bozuk örneği yakalar.
 *
 * Kod adları (`ARCADE_MIKTARLAR`, `stake` alanı, `kulvar.*` anahtarları) KALIR (KARAR 57 g).
 * Saf test: veritabanı ve Redis yok.
 */
import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';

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

const EN_LANE = /\blanes?\b/i;
const EN_SOSYAL = /\bsocial lane\b/i;
const EN_TAPE = /\b(tape|strip)\b/i;
const TR_SERIT = /şeri[tdğ]/u;
const TR_KULVAR = /kulvar/u;

const EN_STAKE = /\bstak(e|es)\b/i;
const EN_KRIPTO_STAKE = /\b(staked|staking)\b/i;
const TR_YATIR = /yatır/u;
const TR_STAKE_YASAK = sozBasi('bahi|bahs|miktar|bankrol|ayrılan|ayırır|stake');
const TR_BAHIS = sozBasi('bahi|bahs');
const TR_STAKE_KELIME = /stake(?! edil)/u;

const EN_CREATOR = /\bcreators?\b|\bcreator['’]s\b/i;
const TR_YARATICI = /yaratıcı/u;
const TR_KURUCU = /kurucu/u;

export function k1(c: Cift[]): string[] {
  return c
    .filter((x) => EN_LANE.test(x.en) && !EN_SOSYAL.test(x.en))
    .filter((x) => !TR_KULVAR.test(kucuk(x.tr)) || TR_SERIT.test(kucuk(x.tr)))
    .map((x) => `${x.yer}: "${x.tr}"`);
}
export function k2(c: Cift[]): string[] {
  return c.filter((x) => TR_SERIT.test(kucuk(x.tr)) && !EN_TAPE.test(x.en)).map((x) => `${x.yer}: "${x.tr}" ↔ EN "${x.en}"`);
}
export function y1(c: Cift[]): string[] {
  return c
    .filter((x) => EN_STAKE.test(x.en) && !EN_KRIPTO_STAKE.test(x.en))
    .filter((x) => !TR_YATIR.test(kucuk(x.tr)) || TR_STAKE_YASAK.test(kucuk(x.tr)))
    .map((x) => `${x.yer}: "${x.tr}"`);
}
export function y2(metinler: { yer: string; tr: string }[]): string[] {
  return metinler.filter((x) => TR_BAHIS.test(kucuk(x.tr))).map((x) => `${x.yer}: "${x.tr}"`);
}
export function y3(metinler: { yer: string; tr: string }[]): string[] {
  return metinler.filter((x) => TR_STAKE_KELIME.test(kucuk(x.tr))).map((x) => `${x.yer}: "${x.tr}"`);
}

export function c1(c: Cift[]): string[] {
  return c
    .filter((x) => EN_CREATOR.test(x.en))
    .filter((x) => !TR_YARATICI.test(kucuk(x.tr)) || TR_KURUCU.test(kucuk(x.tr)))
    .map((x) => `${x.yer}: "${x.tr}"`);
}

const CIFTLER = ciftler();
/** Bildirim şablonlarının TR gövdeleri dosyada düz metin; satır satır taranır. */
const SABLON_SATIRLARI = readFileSync(SABLON, 'utf-8')
  .split('\n')
  .map((tr, i) => ({ yer: `notification-templates.data.ts:${i + 1}`, tr }))
  .filter((x) => !/^\s*(\/\/|\*|\/\*)/.test(x.tr));
const TR_METINLER = [...CIFTLER.map(({ yer, tr }) => ({ yer, tr })), ...SABLON_SATIRLARI];

describe('KARAR 57 a — sıralama lane\'i TR\'de KULVAR', () => {
  it('K1: EN "lane" karşılığı her TR cümle "kulvar" der, "şerit" demez', () => {
    expect(k1(CIFTLER)).toEqual([]);
  });
  it('K2: TR "şerit" yalnız EN tape/strip karşılığında kalır', () => {
    expect(k2(CIFTLER)).toEqual([]);
  });
});

describe('KARAR 57 e — stake TR\'de YATIRILAN', () => {
  it('Y1: EN "stake" karşılığı her TR cümle "yatır…" der; bahis/miktar/bankrol/ayrılan/stake demez', () => {
    expect(y1(CIFTLER)).toEqual([]);
  });
  it('Y2: TR içerikte (ⓘ, i18n, balon, bildirim şablonu) "bahis" 0', () => {
    expect(y2(TR_METINLER)).toEqual([]);
  });
  it('Y3: TR "stake" yalnız kripto staking ("stake edilen JUP")', () => {
    expect(y3(TR_METINLER)).toEqual([]);
  });
});

describe('KARAR 57 b — creator TR\'de YARATICI', () => {
  it('C1: EN "creator" karşılığı her TR cümle "yaratıcı" der, "kurucu" demez', () => {
    expect(c1(CIFTLER)).toEqual([]);
  });
});

describe('Ö — vakum tabanı ve öz-sınav', () => {
  it('taranan çift sayısı tabanın altına düşmez (ⓘ + i18n + balon)', () => {
    expect(CIFTLER.length).toBeGreaterThan(2000);
    expect(CIFTLER.filter((x) => EN_LANE.test(x.en)).length).toBeGreaterThanOrEqual(30);
    expect(CIFTLER.filter((x) => EN_STAKE.test(x.en)).length).toBeGreaterThanOrEqual(20);
    expect(CIFTLER.filter((x) => EN_CREATOR.test(x.en)).length).toBeGreaterThanOrEqual(15);
    expect(SABLON_SATIRLARI.length).toBeGreaterThan(100);
  });
  it('kurallar bozuk örneği yakalar', () => {
    const c = (en: string, tr: string): Cift[] => [{ yer: 'öz', en, tr }];
    expect(k1(c('Seasons run on the daily lanes.', 'Sezonlar günlük şeritlerde koşar.'))).toHaveLength(1);
    expect(k1(c('RANKED · KEYS LANES', 'RANKED · KEYS KULVARLARI'))).toHaveLength(0);
    expect(k1(c('Opens with the social lane', 'Sosyal hatla açılır'))).toHaveLength(0);
    expect(k2(c('The two individual lanes', 'İki bireysel şeridin'))).toHaveLength(1);
    expect(k2(c('the tape shows real trades', 'şerit gerçek işlemleri gösterir'))).toHaveLength(0);
    expect(y1(c('Level with the lock: stake returned.', 'Kilitle aynı: bahis iade edildi.'))).toHaveLength(1);
    expect(y1(c('Stake is set for this round', 'Miktar bu tur için sabit'))).toHaveLength(1);
    expect(y1(c('every stake comes back', "her stake geri döner"))).toHaveLength(1);
    expect(y1(c('Pick BTC or JUP. The session takes a $1,000 stake.', 'BTC ya da JUP seç. Seans $1.000 ayırır.'))).toHaveLength(1);
    expect(y1(c('stake returned', 'yatırılan iade edildi'))).toHaveLength(0);
    expect(y1(c('like JUP staked on Jupiter', "Jupiter'da stake edilen JUP gibi"))).toHaveLength(0);
    expect(y2([{ yer: 'öz', tr: 'BAHİS İADE' }])).toHaveLength(1);
    expect(y2([{ yer: 'öz', tr: 'kumarbaz değil' }])).toHaveLength(0);
    expect(y3([{ yer: 'öz', tr: "Arcade stake'leri" }])).toHaveLength(1);
    expect(y3([{ yer: 'öz', tr: 'stake edilen JUP' }])).toHaveLength(0);
    expect(c1(c('CREATOR FEES', 'KURUCU ÜCRETİ'))).toHaveLength(1);
    expect(c1(c('CREATOR FEES', 'YARATICI ÜCRETİ'))).toHaveLength(0);
    expect(c1(c('Founder gift', 'Kurucu hediyesi'))).toHaveLength(0);
  });
});
