/**
 * Blok 113 — Packs / Quantum Reforge TR metinleri + KARAR 79 F-1/F-2 (2026-10-08)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Ölçülen (DURUM.md Blok 113):
 *  (1) `paket:blurb.cosmetic` TR "Klavye görünümleri…" — EN "Keycaps…" takılan
 *      kozmetik NESNEdir (KARAR 77 b: tuş kapağı). Onaylı ⓘ
 *      `inventory.cosmetics.nedir` EN "Keyboard looks…" TÜR ADIdır → TR
 *      "Klavye görünümleri" kalır (KARAR 77 b: tür etiketi Klavye görünümü).
 *
 *  K1 — EN "keycaps" diyen kozmetik listesinin TR'si "tuş kapakları" der; TR
 *       "klavye görünüm…" yalnız EN "keyboard look…" (tür adı) diyen satırda.
 *  K2 — paket tanıtımı ile ⓘ aynı dört öğeyi aynı sözlerle sayar (tek sözlük).
 *
 * Taranan TR: ⓘ (`info-tr`), i18n (`i18n/tr`), kaynak izi balonu.
 * EN ve kod adları değişmez. Saf test: veritabanı ve Redis yok.
 */
import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';

const SK = join(__dirname, '../../src/content/sk');
const oku = (p: string) => JSON.parse(readFileSync(p, 'utf-8'));

type Cift = { yer: string; en: string; tr: string };

function duz(o: unknown, on = '', cik: Record<string, string> = {}): Record<string, string> {
  if (typeof o === 'string') cik[on] = o;
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) duz(v, on ? `${on}.${k}` : k, cik);
  return cik;
}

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

/** Kozmetik tür listesi: EN "keycaps" + aynı cümlede animations/badges/frames. */
export const kozmetikListesi = (en: string) => /\bkeycaps\b/i.test(en) && /\b(animations|badges|frames)\b/i.test(en);
/** KARAR 77 (b): kozmetik keycaps TR = tuş kapağı (çoğul tuş kapakları). */
export const tusKapagiDer = (tr: string) => /tuş kapa[kğ]/.test(kucuk(tr));
/** KARAR 77 (b): "Klavye görünümü" yalnız tür etiketidir; cümlede kozmetik keycaps için kullanılmaz. */
export const klavyeGorunumu = (tr: string) => /klavye görünüm/.test(kucuk(tr));

describe('(1) Kozmetik tuş kapağı TR (KARAR 77 b)', () => {
  const tum = ciftler();

  it('K1: EN keycaps listesi TR\'de "tuş kapakları"; "klavye görünüm…" yalnız EN tür adı satırında', () => {
    const liste = tum.filter((c) => kozmetikListesi(c.en));
    expect(liste.length).toBeGreaterThanOrEqual(1); // i18n paket blurb
    expect(liste.filter((c) => !tusKapagiDer(c.tr) || klavyeGorunumu(c.tr)).map((c) => `${c.yer}: ${c.tr}`)).toEqual([]);
    const gorunum = tum.filter((c) => klavyeGorunumu(c.tr));
    expect(gorunum.length).toBeGreaterThanOrEqual(1); // ⓘ inventory.cosmetics (tür adı)
    expect(gorunum.filter((c) => !/\bkeyboard looks?\b/i.test(c.en)).map((c) => `${c.yer}: ${c.en} → ${c.tr}`)).toEqual([]);
  });

  it('K2: paket tanıtımı ile ⓘ inventory.cosmetics aynı dört öğeyi aynı sözlerle sayar', () => {
    const tr = oku(join(SK, 'i18n', 'tr', 'paket.json')) as Record<string, string>;
    const envanter = oku(join(SK, 'info-tr', 'inventory.icerik.tr.json'));
    const kuyruk = (x: string) => x.slice(x.indexOf(','));
    expect(kuyruk(tr['blurb.cosmetic'])).toBe(kuyruk(envanter.sayfalar['inventory.cosmetics'].nedir));
    expect(tr['blurb.cosmetic'].startsWith('Tuş kapakları,')).toBe(true);
  });
});

describe('Ö — öz-sınav', () => {
  it('kurallar bozuk örneği yakalar, doğruyu geçirir', () => {
    expect(kozmetikListesi('Keycaps, animations, badges, frames and profile pictures.')).toBe(true);
    expect(kozmetikListesi('Press the lit keycaps before the laser fades.')).toBe(false);
    expect(tusKapagiDer('Tuş kapakları, animasyonlar')).toBe(true);
    expect(tusKapagiDer('Klavye görünümleri, animasyonlar')).toBe(false);
    expect(klavyeGorunumu('KLAVYE GÖRÜNÜMLERİ')).toBe(true);
  });
});
