/**
 * Blok 476 · hukuki gövde söz kuralı + `Vary: Accept-Language` (2026-10-26)
 *
 * Onay 117 §F Y-5: hukuki TR gövdede önceden kalan iki söz ailesi.
 *  - H5 «drop'lar, tier'lar» — DERSLER KARAR 110 (b) drop = «düşüş», TR'de
 *    «drop» + ek 0; KARAR 121 (b) cins isim + TR ek 0 (tier → «kademe» 59 c).
 *    Aynı rol (İngilizce cins isim + kesme + TR ek) gövdede üç yerde daha:
 *    «token'ı», «backend'imiz», «cascade'i».
 *  - H6 «ticaret aktiviten» — KARAR 95 / 103 trade = «işlem»; KARAR 113 (a)
 *    «ticaret» trading kalıntısı. Aynı rol: PRIVACY/TERMS TR 7 satır +
 *    feragat TR 2 satır.
 *
 *  S1 TR hukuki gövde + feragat: «ticaret» 0 · küçük harfli İngilizce söz +
 *     kesme + TR ek 0 (özel ad büyük harfle başlar, KARAR 121 a — kapsam dışı).
 *  S2 Yazılan baytlar sha12 ile çivili (onay okuması orkestrada).
 *  V1 `/privacy` ve `/terms` dili Accept-Language'dan seçer → önbellek dile
 *     göre ayrışmalı (`Vary: Accept-Language`); `/terms` platformu da korur.
 *  V3 Onay 121 Y-4: aynı sınıf landing `/` ve site sayfaları (`/how`,
 *     `/honest`, `/founders`).
 */
import { createHash } from 'crypto';
import request from 'supertest';
import app from '../../src/app';
import { PRIVACY_TR, TERMS_TR } from '../../src/features/app/legal.route';
import { DEFAULT_DISCLAIMERS_TR } from '../../src/features/app/disclaimer.config';

const sha12 = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 12);

const govdeSatirlari = (): string[] =>
  [...PRIVACY_TR, ...TERMS_TR].flatMap((s) => [s.title, ...s.content.split('\n')]);

function feragatMetinleri(): string[] {
  const out: string[] = [];
  const gez = (v: unknown) => {
    if (typeof v === 'string') out.push(v);
    else if (Array.isArray(v)) v.forEach(gez);
    else if (v && typeof v === 'object') Object.values(v).forEach(gez);
  };
  gez(DEFAULT_DISCLAIMERS_TR);
  return out.flatMap((s) => s.split('\n'));
}

const CINS_EK = /(?<!\p{L})[a-z]+'\p{Ll}+/gu;

describe('Blok 476 · hukuki TR söz kuralı', () => {
  it('S0 vakum: gövde ve feragat gerçekten okundu', () => {
    expect(govdeSatirlari().length).toBeGreaterThan(100);
    expect(feragatMetinleri().length).toBeGreaterThan(5);
  });

  it('S1 «ticaret» / trade 0 · İngilizce cins isim + kesme + TR ek 0', () => {
    const bulgu = [...govdeSatirlari(), ...feragatMetinleri()].flatMap((s) => [
      ...(s.match(/ticaret/giu) ?? []),
      ...(s.match(/\btrad(e|es|ing|er|ers)\b/giu) ?? []), // KARAR 103 a (onay 121 E2)
      ...(s.match(CINS_EK) ?? []),
    ]);
    expect(bulgu).toEqual([]);
  });

  it('S2 yazılan baytlar (sha12) gövdede birer kez', () => {
    const govde = govdeSatirlari();
    const feragat = feragatMetinleri();
    const BAYT: Array<[string, string, string[]]> = [
      // [konum, sha12, aranan yer]
      ['PRIVACY_TR §1', SHA.p1, govde],
      ['PRIVACY_TR §2B drop/tier', SHA.p2b1, govde],
      ['PRIVACY_TR §2B işlem', SHA.p2b2, govde],
      ['PRIVACY_TR §2D token', SHA.p2d, govde],
      ['PRIVACY_TR §4 backend', SHA.p4, govde],
      ['PRIVACY_TR 17+', SHA.p17, govde],
      ['TERMS_TR §2 17+', SHA.t17, govde],
      ['TERMS_TR §3 drop/tier', SHA.t2a, govde],
      ['TERMS_TR §3 işlem', SHA.t2b, govde],
      ['TERMS_TR §10 silme cascade', SHA.tsil, govde],
      ['TERMS_TR §11 tavsiye', SHA.t11, govde],
      ['TERMS_TR §3 pazar yeri (onay 121 E1)', SHA.e1, govde],
      ['TERMS_TR §8 RWT (onay 121 E2)', SHA.e2, govde],
      ['feragat TR yasa', SHA.f1, feragat],
      ['feragat TR tavsiye', SHA.f2, feragat],
    ];
    const eksik = BAYT.filter(([, sha, yer]) => yer.filter((s) => sha12(s) === sha).length !== 1).map(([k]) => k);
    expect(eksik).toEqual([]);
  });
});

describe('Blok 476 · Vary: Accept-Language', () => {
  it.each(['/privacy', '/terms'])('V1 %s yanıtı dile göre ayrışır', async (yol) => {
    const tr = await request(app).get(yol).set('Accept-Language', 'tr-TR');
    const en = await request(app).get(yol).set('Accept-Language', 'en-US');
    expect(tr.status).toBe(200);
    expect(tr.text).not.toBe(en.text); // vakum: dil gerçekten başlıktan seçiliyor
    for (const res of [tr, en]) {
      expect((res.headers.vary ?? '').split(/,\s*/).map((s: string) => s.toLowerCase())).toContain('accept-language');
    }
  });

  // Onay 121 Y-4: landing `/` ve site sayfaları da dili Accept-Language'dan seçer.
  it.each(['/', '/how', '/honest', '/founders'])('V3 %s yanıtı dile göre ayrışır', async (yol) => {
    const tr = await request(app).get(yol).set('Accept-Language', 'tr-TR');
    const en = await request(app).get(yol).set('Accept-Language', 'en-US');
    expect(tr.status).toBe(200);
    expect(tr.text).not.toBe(en.text);
    for (const res of [tr, en]) {
      expect((res.headers.vary ?? '').split(/,\s*/).map((s: string) => s.toLowerCase())).toContain('accept-language');
    }
  });

  it('V2 /terms platformu da korur (Blok 474 T5)', async () => {
    const res = await request(app).get('/terms').set('Accept-Language', 'tr');
    const vary = (res.headers.vary ?? '').split(/,\s*/).map((s: string) => s.toLowerCase());
    expect(vary).toEqual(expect.arrayContaining(['accept-language', 'x-client-platform']));
  });
});

const SHA = {
  p1: '1f7923bc2e3b',
  p2b1: 'dc165ea7f542',
  p2b2: '3717eb1b1436',
  p2d: '61b406b72c37', // onay 121 DÜZELT (eski 92877adde488)
  p4: '826130c8cf94',
  p17: 'bf317cc108cc',
  t17: '2bed4d4cca3c',
  t2a: '986481bdd807',
  t2b: '89347e4def0f',
  tsil: '127f79f31511',
  t11: '5a4bd2d3a91d',
  e1: 'f622b19b0f9e', // Blok 482 «Pazar» (KARAR 78; onay 125 Y-2) · eski onay 121 E1 f2c1755e87c9
  e2: '0404ae67dc74',
  f1: '34f97632a353',
  f2: '4d60048cc714',
};
