/**
 * TR BATARYA + LANSMAN NÖBETİ — Türkçe yüzeyde battery "batarya", launch
 * "lansman / piyasaya sür-" (DERSLER KARAR 59 a + 59 h · Server, 2026-10-08
 * `sk-tr-batarya`)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * KARAR 59 (a): battery TR **batarya** her yüzeyde, ⓘ dahil ("takılı pil" →
 * yüklü batarya); UI pill TR **düğme**; "pil" yalnız cihaz pili. Server'ın TR
 * ⓘ katalogu battery'yi "pil" diye anıyordu (Terminal 16 satır, Craft 8,
 * Arena 4, Bar 2, LFA 2, Transparency 2, Wallet 1) → aynı ekranda etiket
 * "Batarya", ⓘ başlığı "Pil · AI Token Credit".
 * KARAR 59 (h): launch adı **lansman**, fiili **piyasaya sür-**, launch bag
 * **lansman çantası**; launch anlamında "çıkış / çıkar- / torba" 0. ⓘ'de
 * "çıkış torbası", "çıkış kuralları" (EN launch rules) ve "token çıkar-"
 * (EN launch) duruyordu.
 *
 *  B1 TR ⓘ — `src/content/sk/info-tr/*.json` her metin değerinde "pil" yok.
 *  B2 TR i18n — `src/content/sk/i18n/tr/*.json` her değerde "pil" yok.
 *  B3 TR ALANI — `src/**\/*.ts` içinde adı `tr` olan ya da `Tr`/`TR` ile biten
 *     alanın dize değerinde "pil" yok (yorum satırı bakılmaz).
 *  B4 LANSMAN — B1–B3 yüzeylerinde launch rolünün eski sözleri yok.
 *  B5 ÇAPA — iki karar sözü kendi yerinde durur: Terminal ⓘ başlığı
 *     "Batarya · AI Token Credit", overlay `overlay.tokendetail` nasıl "lansman çantası".
 *  B6 VAKUM — taranan yüzey sayıları tabanın altına düşmez.
 *
 * "pil" büyük/küçük harf, çekim ekiyle (pili, pilleri, pillerini, Pil'i …);
 * "pilot", "spiral" gibi başka sözcükler eşleşmez. Anahtar adı (`pil.coins`,
 * `sk.terminal.pil.*`) DEĞER değil → bakılmaz (KARAR 59 o). Cihaz pili
 * anlamı bugün Server TR yüzeyinde yok; gelirse ISTISNA tablosuna adıyla
 * girer, sessiz istisna yok.
 *
 * Sınır (ölçülemeyen): B3 dize birleştirmesinin ikinci satırını görmez;
 * Swagger özetleri ve kod yorumları (oyuncuya çıkmaz) taranmaz.
 *
 * Saf test: veritabanı ve Redis yok.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

const KOK = join(__dirname, '../..');
const SRC = join(KOK, 'src');
const HARF = 'a-zA-ZçğıöşüÇĞİÖŞÜâîûÂÎÛ';
const PIL = new RegExp(`(^|[^${HARF}])pil(?:[’']?(?:i|in|e|de|den|le|ler|leri|lerin|lerini|lerine|lerle|lerde|lerden|ini|ine|inde|inden))?(?![${HARF}])`, 'i');
/** Launch rolünün eski TR sözleri (KARAR 59 h). */
const LANSMAN_ESKI: RegExp[] = [
  /torba/i,
  /çıkış\s+kural/i,
  /token\S*\s+çıkar/i,
  /çıkardığı\s+(sanal\s+)?token/i,
  /kimse\s+(token\s+)?çıkarma/i,
];

/** İstisna: dosya (KOK'a göre), değer (dosyada birebir), KARAR. Bugün boş. */
const ISTISNA: { dosya: string; deger: string; karar: string }[] = [];

function istisnasiz(dosya: string, metin: string): string {
  for (const i of ISTISNA) if (i.dosya === dosya) metin = metin.split(i.deger).join('');
  return metin;
}

function ihlalMi(metin: string, kural: 'pil' | 'lansman'): string | null {
  if (kural === 'pil') return PIL.test(metin) ? 'pil' : null;
  for (const r of LANSMAN_ESKI) if (r.test(metin)) return `lansman ${r.source}`;
  return null;
}

function tsDosyalari(dizin: string, cik: string[] = []): string[] {
  for (const ad of readdirSync(dizin)) {
    const yol = join(dizin, ad);
    if (statSync(yol).isDirectory()) tsDosyalari(yol, cik);
    else if (ad.endsWith('.ts') && !ad.endsWith('.d.ts')) cik.push(yol);
  }
  return cik;
}

function jsonDegerleri(o: unknown, on = '', cik: [string, string][] = []): [string, string][] {
  if (typeof o === 'string') cik.push([on, o]);
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) jsonDegerleri(v, on ? `${on}.${k}` : k, cik);
  return cik;
}

function yorumMu(satir: string): boolean {
  const s = satir.trim();
  return s.startsWith('//') || s.startsWith('*') || s.startsWith('/*');
}

function jsonTara(dizin: string, kural: 'pil' | 'lansman'): { ihlal: string[]; deger: number; dosya: number } {
  const ihlal: string[] = [];
  let deger = 0;
  const dosyalar = readdirSync(dizin).filter((f) => f.endsWith('.json'));
  for (const f of dosyalar) {
    const yol = join(dizin, f);
    const goreli = relative(KOK, yol);
    for (const [anahtar, v] of jsonDegerleri(JSON.parse(readFileSync(yol, 'utf-8')))) {
      deger++;
      const sebep = ihlalMi(istisnasiz(goreli, v), kural);
      if (sebep) ihlal.push(`${goreli} ${anahtar} [${sebep}]: ${v.slice(0, 120)}`);
    }
  }
  return { ihlal, deger, dosya: dosyalar.length };
}

// `tr:` · `adTr:` · `sablonTR:` · `'tr':` → aynı satırdaki ilk dize değeri.
const TR_ALAN = /(?:^|[^A-Za-z0-9_])['"]?(tr|[A-Za-z0-9_]+(?:Tr|TR))['"]?\s*:\s*(['"`])((?:\\.|(?!\2).)*)\2/;

function trAlanTara(kural: 'pil' | 'lansman'): { ihlal: string[]; alan: number } {
  const ihlal: string[] = [];
  let alan = 0;
  for (const yol of tsDosyalari(SRC)) {
    const goreli = relative(KOK, yol);
    readFileSync(yol, 'utf-8')
      .split('\n')
      .forEach((satir, i) => {
        if (yorumMu(satir)) return;
        const m = TR_ALAN.exec(satir);
        if (!m) return;
        alan++;
        const sebep = ihlalMi(istisnasiz(goreli, m[3]), kural);
        if (sebep) ihlal.push(`${goreli}:${i + 1} ${m[1]} [${sebep}]: ${m[3].slice(0, 120)}`);
      });
  }
  return { ihlal, alan };
}

const BILGI = join(SRC, 'content/sk/info-tr');
const I18N = join(SRC, 'content/sk/i18n/tr');

describe('TR batarya + lansman — KARAR 59 a + 59 h', () => {
  it('B1 TR ⓘ metninde battery "pil" yok', () => {
    expect(jsonTara(BILGI, 'pil').ihlal).toEqual([]);
  });

  it('B2 TR i18n değerinde "pil" yok', () => {
    expect(jsonTara(I18N, 'pil').ihlal).toEqual([]);
  });

  it('B3 TR alanının dize değerinde "pil" yok', () => {
    expect(trAlanTara('pil').ihlal).toEqual([]);
  });

  it('B4 launch rolünde "çıkış / çıkar- / torba" yok (ⓘ · i18n · TR alanı)', () => {
    const ihlal = [...jsonTara(BILGI, 'lansman').ihlal, ...jsonTara(I18N, 'lansman').ihlal, ...trAlanTara('lansman').ihlal];
    expect(ihlal).toEqual([]);
  });

  it('B5 çapa: karar sözleri kendi yerinde', () => {
    const terminal = JSON.parse(readFileSync(join(BILGI, 'terminal.icerik.tr.json'), 'utf-8'));
    const basliklar = jsonDegerleri(terminal).map(([, v]) => v);
    expect(basliklar).toContain('Batarya · AI Token Credit');
    const overlay = JSON.parse(readFileSync(join(BILGI, 'overlay.icerik.tr.json'), 'utf-8'));
    const how = jsonDegerleri(overlay).filter(([k]) => k.startsWith('sayfalar.overlay.tokendetail.nasil.'));
    expect(how.some(([, v]) => v.includes('lansman çantasını'))).toBe(true);
  });

  it('B6 vakum: taranan yüzey tabanın altına düşmez; istisna tablosu canlı', () => {
    expect(jsonTara(BILGI, 'pil').dosya).toBeGreaterThanOrEqual(30);
    expect(jsonTara(BILGI, 'pil').deger).toBeGreaterThanOrEqual(1000);
    expect(jsonTara(I18N, 'pil').dosya).toBeGreaterThanOrEqual(10);
    expect(trAlanTara('pil').alan).toBeGreaterThanOrEqual(300);
    const curuk = ISTISNA.filter((i) => !readFileSync(join(KOK, i.dosya), 'utf-8').includes(i.deger));
    expect(curuk).toEqual([]);
  });
});
