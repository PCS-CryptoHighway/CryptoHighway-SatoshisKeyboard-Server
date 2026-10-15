/**
 * KARAR 91 · içerik modülleri · Blok 216 (2026-10-15; 212 bulgusu)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Kesme işareti iki dilde tek karakter: düz ' (U+0027). 206 ⓘ + i18n JSON'unu
 * süpürdü; iki TS içerik modülü (`gun-defteri.icerik.ts` · `sefer.icerik.ts`)
 * dışarıda kaldı ve iOS aynası (DayLedger 5 + Sefer 1 satır) kıvrık ’ taşıdı.
 *
 *   K1 iki modülün dışa açık bütün dize değerlerinde kıvrık ’ 0 — tek istisna
 *      algılayıcı listesi `YASAK_SAKINLESTIRME` (aşağıda K2).
 *   K2 algılayıcı eksilmez: `YASAK_SAKINLESTIRME` hem düz hem kıvrık biçimi
 *      yakalamaya devam eder (dış metin kıvrık gelebilir; yasak gevşemez).
 *   K3 süpürme metni silmedi: iOS aynasının altı satırı düz ' ile yazılı.
 *   K4 (RN 214 bulgusu, aynı rol): `src/` altındaki her `.ts` dosyasının yorum dışı satırlarında harf arası
 *      ’ 0 — oyuncuya giden hata/ileti gövdeleri (KEYS engeli, paket, deneme,
 *      efsane, ilerleme adımları) dahil. Tek istisna K2'nin iki algılayıcı satırı.
 *   K4 genişledi (Blok 216 eki, orkestra 10-15; 332/337 ile aynı kural): harf arası değil HER
 *      U+2018/2019 (yorum dışı) — rakam/sembol sonrası `+1’i` · `%85’ten` · `25’i` · `$’ının` ·
 *      `season_2’nin` da sayılır. Tek ad istisnası algılayıcı iki satırı. Ayrıca adıyla BORÇ:
 *      `kunye.katalog.ts` `uyuyanTR` satırı Server Blok 241'indir (aynı satırda söz de değişir;
 *      burada yalnız işaret değişseydi 241 ile çakışırdı) — 241 inince satır kendiliğinden düşer.
 *   K5 eki (yalnız işaret): ilerleme `forge`/`pack` gövdeleri · kanıt rafı GILD_COUNT cümlesi ·
 *      künye Ultimate TR şablonu · kavşak gerekçesi düz ' ile.
 */
import fs from 'fs';
import path from 'path';
import * as gunDefteri from '../../src/content/gun-defteri/gun-defteri.icerik';
import * as sefer from '../../src/features/sefer/sefer.icerik';

const KIVRIK = '’';

/** Bir modülün dışa açık değerlerindeki bütün dizeler (ad › yol). */
function dizeler(modul: Record<string, unknown>, haric: readonly string[] = []): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  const yuru = (v: unknown, yer: string) => {
    if (typeof v === 'string') out.push([yer, v]);
    else if (Array.isArray(v)) v.forEach((x, i) => yuru(x, `${yer}[${i}]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) yuru(x, `${yer}.${k}`);
  };
  for (const [ad, v] of Object.entries(modul)) if (!haric.includes(ad)) yuru(v, ad);
  return out;
}

describe('Blok 216 · KARAR 91 — içerik modüllerinde kesme tek karakter', () => {
  it.each([
    ['gun-defteri', gunDefteri as Record<string, unknown>, ['YASAK_SAKINLESTIRME']],
    ['sefer', sefer as Record<string, unknown>, []],
  ] as const)('K1 %s dizelerinde kıvrık ’ 0', (_ad, modul, haric) => {
    const hepsi = dizeler(modul, haric);
    expect(hepsi.length).toBeGreaterThan(50); // vakum: modül gerçekten okundu
    expect(hepsi.filter(([, s]) => s.includes(KIVRIK)).map(([yer]) => yer)).toEqual([]);
  });

  it('K2 YASAK_SAKINLESTIRME düz ve kıvrık biçimi birlikte tutar', () => {
    for (const ifade of ["don't worry", "it's okay"]) {
      expect(gunDefteri.YASAK_SAKINLESTIRME).toContain(ifade);
      expect(gunDefteri.YASAK_SAKINLESTIRME).toContain(ifade.replace("'", KIVRIK));
    }
  });

  it('K3 iOS aynasının altı satırı düz kesmeyle yazılı (metin silinmedi)', () => {
    const gd = dizeler(gunDefteri as Record<string, unknown>).map(([, s]) => s);
    const sf = dizeler(sefer as Record<string, unknown>).map(([, s]) => s);
    for (const parca of [
      "00:00 UTC'de döner.",
      "Pazartesi 00:00 UTC'de döner.",
      "Turns at the season's end date.",
      "o gün 00:00 UTC'de açılıyor.",
      "DAY CLOSED. Today's work",
    ]) {
      expect({ parca, var: gd.some((s) => s.includes(parca)) }).toEqual({ parca, var: true });
    }
    expect(sf.some((s) => s.includes("LFA'da düşen ya da günlük tablonun ödediği bir parça."))).toBe(true);
  });

  it('K4 src/**/*.ts yorum dışı satırlarda HER kıvrık ’ 0 (algılayıcı istisnası 2 + 241 borcu 1)', () => {
    const KOK = path.resolve(__dirname, '../../src');
    const ISTISNA = new Set([
      "src/content/gun-defteri/gun-defteri.icerik.ts:  'don’t worry',",
      "src/content/gun-defteri/gun-defteri.icerik.ts:  'it’s okay',",
      // BORÇ (Server Blok 241 düzeltir; o inince satır yok olur):
      "src/features/items/kunye/kunye.katalog.ts:    uyuyanTR: 'Yalnız +0’da duranı döver — bir de kendini, o kapıdan muaf.',",
    ]);
    const HARF_ARASI = /[\u2018\u2019]/u; // eki: harf arası değil, HER kıvrık kesme
    const bul: string[] = [];
    let dosya = 0;
    const yuru = (d: string) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) yuru(p);
        else if (e.name.endsWith('.ts')) {
          dosya++;
          const rel = path.relative(path.resolve(KOK, '..'), p);
          fs.readFileSync(p, 'utf8').split('\n').forEach((satir, i) => {
            if (/^\s*(\*|\/\/|\/\*)/.test(satir) || !HARF_ARASI.test(satir)) return;
            if (!ISTISNA.has(`${rel}:${satir}`)) bul.push(`${rel}:${i + 1}`);
          });
        }
      }
    };
    yuru(KOK);
    expect(dosya).toBeGreaterThan(500); // vakum: ağaç gerçekten yüründü
    expect(bul).toEqual([]);
  });

  it('K5 eki — rakam/sembol sonrası kesme düz (ilerleme · kanıt rafı · künye · kavşak)', () => {
    const oku = (f: string) => fs.readFileSync(path.resolve(__dirname, '../..', f), 'utf8');
    expect(oku('src/features/sk-ilerleme/ilerleme.metin.tr.ts')).toContain(`body: "Hediye Boost Scroll, Standard +0 → +1'i kesinleştirir." }`);
    expect(oku('src/features/sk-ilerleme/ilerleme.metin.tr.ts')).toContain(`body: "Açık oranlar. Açıldığı anda %85'ten geri sat." }`);
    expect(oku('src/features/user/item/kanit-raflari.katalog.ts')).toContain(`"diyor ⇒ hedefini tutturan oyuncu 25'i EN HAFİF GÜNÜN YARISINDA geçer. " +`);
    expect(oku('src/features/items/kunye/kunye.katalog.ts')).toContain(`sablonTR: "Ultimate, Sanal $'ının üstüne +%{n} Gold öder · günde en çok 1.000 Gold.",`);
    expect(oku('src/features/season/kavsak.katalog.ts')).toContain(`"Aktif sezonun ekonomisi CANLI BİR SÖZLEŞMEDİR: season_2'nin ödemeli " +`);
  });
});
