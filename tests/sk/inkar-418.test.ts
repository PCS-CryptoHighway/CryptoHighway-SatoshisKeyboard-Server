/**
 * #418 · ⓘ'de «olmayanı inkâr eden yan cümle» kalıbı yok (DERSLER KARAR 134 (i); canlı dil:
 * ürün ne yaptığını olumlu söyler). EN + TR bütün bilgi katalogları taranır.
 * Kalıp: invent* · made up · fabricat* · uydur* · «oynatılmaz» · «isn't/not replayed» · «No past-date».
 * Not: «replayed» tek başına olumlu kullanım (sunucu koşuyu girdilerden yeniden oynatır) — yasak değil.
 */
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '../..');
const KALIP = /\binvent(ed|s)?\b|\bmade up\b|fabricat|uydur|oynatılmaz|isn[’']t replayed|not replayed|No past-date/i;

function metinler(dizin: string): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (const f of fs.readdirSync(path.join(KOK, dizin)).filter((x) => x.endsWith('.icerik.json') || x.endsWith('.icerik.tr.json'))) {
    const gez = (o: unknown, yol: string) => {
      if (typeof o === 'string') out.push([`${f}${yol}`, o]);
      else if (Array.isArray(o)) o.forEach((v, i) => gez(v, `${yol}[${i}]`));
      else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) gez(v, `${yol}.${k}`);
    };
    gez(JSON.parse(fs.readFileSync(path.join(KOK, dizin, f), 'utf8')), '');
  }
  return out;
}

describe('#418 ⓘ inkâr kalıbı', () => {
  it('VAKUM: iki katalog da okunur', () => {
    expect(metinler('src/content/sk/info').length).toBeGreaterThan(1000);
    expect(metinler('src/content/sk/info-tr').length).toBeGreaterThan(1000);
  });
  it('EN + TR ⓘ metinlerinde inkâr yan cümlesi 0', () => {
    const bulgu = [...metinler('src/content/sk/info'), ...metinler('src/content/sk/info-tr')].filter(([, v]) => KALIP.test(v)).map(([k]) => k);
    expect(bulgu).toEqual([]);
  });
  it('kalıp kendi örneklerini yakalar', () => {
    for (const s of ['nothing is invented', 'no players are invented', 'invents nothing', 'hiçbir şey uydurulmaz', 'uydurma oyuncu yok', 'aradaki boşluk yeniden oynatılmaz', "the gap isn't replayed", 'No past-date replays.']) expect(KALIP.test(s)).toBe(true);
    for (const s of ['Every run is replayed from your inputs', 'Inventory', 'inventory weight']) expect(KALIP.test(s)).toBe(false);
  });
});
