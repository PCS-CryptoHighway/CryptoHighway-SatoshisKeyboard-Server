/**
 * KATALOG DEĞERİNDE KIVRIK KESME 0 — TR + EN (Blok 318 orkestra ekleri 1 ve 3 · DERSLER KARAR 91)
 * ════════════════════════════════════════════════════════════════════════════════
 *
 * KARAR 91: kesme işareti EN ve TR'de tek karakter, düz ' (U+0027); kıvrık ’ (U+2019)
 * hiçbir katalogda yazılmaz. Gün Defteri (`gun-defteri.icerik.ts`) ve Sefer
 * (`sefer.icerik.ts`) oyuncu değerleri iOS'a ayna ile gider — kaynak burada düzelmezse
 * ayna eskiyi geri yazar (iOS 317 bu dört değeri adıyla istisna tutuyordu).
 *
 *  K1 TR + EN DEĞERİ — iki dosyanın TR oyuncu alanları (`tr` · `…Tr` · `…TR` · `trMetin` ·
 *     `trAd` · `trSaat` · `trEtiket`) ve EN oyuncu alanları (`en` · `…En` · `…EN` · `enMetin` ·
 *     `enAd` · `enSaat` · `enEtiket`; `'a' + 'b'` zinciri tek değer) kıvrık ’ taşımaz
 *     (ek 3: EN de — KARAR 91 "EN ve TR'de tek karakter düz '").
 *     Yasak söz listeleri (`YASAK_SAKINLESTIRME` 'don’t worry' gibi, iki biçimi bilerek arar)
 *     oyuncu değeri değildir, taranmaz.
 *     Tasarım notu alanları (parkSebebi · niye · olculenHal · gerekce …) ve yorumlar
 *     oyuncu metni değildir, taranmaz.
 *  K2 İSTİSNA — yalnız hukuki metin adıyla istisna olabilir; liste bugün boş ve her
 *     girdi kendi dosyasında birebir durmalı (ölü istisna kalmaz).
 *  K3 VAKUM — her dosyada her dilde en az `EN_AZ` değer okunmadan yeşil denmez.
 *
 * Mutasyon karnesi: `tools/nobet/seed_aciklama_318_mutasyon.py` (K maddeleri).
 */
import { readFileSync } from 'fs';
import { join } from 'path';

const KOK = join(__dirname, '../..');

const DOSYALAR: Record<string, number> = {
  'src/content/gun-defteri/gun-defteri.icerik.ts': 25,
  'src/features/sefer/sefer.icerik.ts': 30,
};

/** Yalnız hukuki metin; `dosya → [alan, değer]` (TR ya da EN alanı). Bugün boş. */
const HUKUKI_ISTISNA: Record<string, Array<[string, string]>> = {};

const TS_DIZE = `'(?:[^'\\\\\\n]|\\\\.)*'|"(?:[^"\\\\\\n]|\\\\.)*"|\`(?:[^\`\\\\]|\\\\.)*\``;
const TR_ALAN = '(?:tr|[a-zA-Z]+TR|[a-zA-Z]+Tr|tr(?:Metin|Ad|Saat|Etiket))';
const EN_ALAN = '(?:en|[a-zA-Z]+EN|[a-zA-Z]+En|en(?:Metin|Ad|Saat|Etiket))';

function dilDegerleri(yol: string, alan: string): Array<[string, string]> {
  const s = readFileSync(join(KOK, yol), 'utf-8');
  const re = new RegExp(`\\b(${alan})\\s*:\\s*((?:${TS_DIZE})(?:\\s*\\+\\s*(?:${TS_DIZE}))*)`, 'g');
  const parca = new RegExp(TS_DIZE, 'g');
  return [...s.matchAll(re)].map(m => [m[1], [...m[2].matchAll(parca)].map(p => p[0].slice(1, -1)).join('')]);
}

const trDegerleri = (yol: string) => dilDegerleri(yol, TR_ALAN);
const enDegerleri = (yol: string) => dilDegerleri(yol, EN_ALAN);

describe('Blok 318 eki — katalog değerinde kıvrık kesme 0, TR + EN (KARAR 91)', () => {
  it.each(Object.entries(DOSYALAR))('K1 + K3 — %s', (yol, enAz) => {
    const tr = trDegerleri(yol);
    const en = enDegerleri(yol);
    expect(tr.length).toBeGreaterThanOrEqual(enAz);
    expect(en.length).toBeGreaterThanOrEqual(enAz);
    const d = [...tr, ...en];
    const istisna = new Set((HUKUKI_ISTISNA[yol] ?? []).map(([a, v]) => `${a}=${v}`));
    const ihlal = d.filter(([a, v]) => v.includes('’') && !istisna.has(`${a}=${v}`)).map(([a, v]) => `${a}: ${v}`);
    expect(ihlal).toEqual([]);
  });

  it('K2 — istisna yalnız hukuki ve canlı: her girdi dosyasında birebir', () => {
    for (const [yol, girdiler] of Object.entries(HUKUKI_ISTISNA)) {
      const d = new Set([...trDegerleri(yol), ...enDegerleri(yol)].map(([a, v]) => `${a}=${v}`));
      for (const [a, v] of girdiler) expect(d.has(`${a}=${v}`)).toBe(true);
    }
    expect(Object.keys(HUKUKI_ISTISNA).every(y => y in DOSYALAR)).toBe(true);
  });
});
