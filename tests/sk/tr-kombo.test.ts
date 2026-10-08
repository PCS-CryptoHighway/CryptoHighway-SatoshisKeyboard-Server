/**
 * TR KOMBO NÖBETİ — Türkçe yüzeyde mekanik söz "kombo", "combo" değil
 * (DERSLER KARAR 59 d + 59 d′ / KARAR 69 · Server RC2, 2026-10-08 `sk-tr-kombo`)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * KARAR 59 (d): combo TR **kombo** (sayaç, cümle, ⓘ, Kombo Merdiveni, "+1
 * kombo"). iOS RC2 (`sk-ios-kombo`, `tools/i18n/tr_kombo_guard.py`) istemciyi
 * çevirdi; Server'ın oyuncuya giden TR metinleri CH 1.3 mirası "combo"
 * taşıyordu (eski CH eşya/oyun çevirisi, tanıtım sitesi, Künye şablonu, Çıplak
 * Zincir notası, Rekor Defteri adı) → aynı oyunda iki söz. KARAR 69 (59 d′):
 * Combo Merdiveni'nin on basamak adı (SPARK · COMBO · HIGH COMBO · … ·
 * ABSOLUTE) unvan setidir, iki dilde EN birebir kalır — o set ADIYLA istisna
 * tablosunda, sessiz istisna yok.
 *
 *  K1 TR ⓘ — `src/content/sk/info-tr/*.json` her metin değeri.
 *  K2 TR i18n — `src/content/sk/i18n/tr/*.json` her değer.
 *  K3 TR ALANI — `src/**\/*.ts` içinde adı `tr` olan ya da `Tr`/`TR` ile biten
 *     alanın dize değeri (`adTr`, `sablonTR`, `loreTR`, `tr:` …). Yorum satırı
 *     ve iç not alanları (`neYapar`, `kanal`, `kapi`, `kanit`) bakılmaz.
 *  K4 TR ÇEVİRİ TOHUMU — `src/seed/content-translation.seed.ts` yorum dışı her satır.
 *  K5 TR SAYFA — tanıtım/site/yasal rotalarında Türkçe harf taşıyan yorum dışı satır.
 *  K6 İSTİSNA TABLOSU CANLI — her istisna değeri kendi dosyasında birebir durur.
 *  K7 VAKUM — taranan yüzey sayıları tabanın altına düşmez (keşif boş geçmez).
 *
 * "combo" büyük/küçük harf, ek dahil (combo'n, combolar, COMBO'YU). Kod adı
 * (`comboDamageBonus`, `lfa.peakCombo`, `PEAK_COMBO`) bir DEĞER içinde değil,
 * anahtar ya da sembol olarak durur → bakılmaz.
 *
 * Sınır (ölçülemeyen): K3 dize birleştirmesinin (`'…' + '…'`) ikinci satırını
 * görmez; K5 Türkçe harfsiz ASCII TR satırını görmez. Bu yüzeylerde bugün
 * ikisi de yok (2026-10-08 elle tarandı).
 *
 * Saf test: veritabanı ve Redis yok.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

const KOK = join(__dirname, '../..');
const SRC = join(KOK, 'src');
const COMBO = /combo/i;
const TR_HARF = /[çğıöşüÇĞİÖŞÜ]/;

/** İstisna: dosya (KOK'a göre), değer (dosyada birebir), KARAR. */
const ISTISNA: { dosya: string; deger: string; karar: string }[] = [
  {
    dosya: 'src/content/sk/info-tr/overlay.icerik.tr.json',
    deger: "Kademeler 10'da COMBO'dan HIGH COMBO, MASSIVE",
    karar: '59 d′ + 58 b — ⓘ basamak adlarını ekrandaki EN unvanla anar (iOS ⓘ aynası aynı satırı taşır)',
  },
  {
    dosya: 'src/features/app/legal.route.ts',
    deger: "skorları, combolar, drop'lar",
    karar: "hukuki metin — değişikliği Reader'da (CLAUDE.md; rapor)",
  },
  {
    dosya: 'src/features/app/legal.route.ts',
    deger: "combolar, drop'lar, tier'lar ve lider tablosu",
    karar: "hukuki metin — değişikliği Reader'da (CLAUDE.md; rapor)",
  },
  {
    dosya: 'src/features/app/legal.route.ts',
    deger: 'kaç dokunuş yapıldığı, en yüksek combo.',
    karar: "hukuki metin — değişikliği Reader'da (CLAUDE.md; rapor)",
  },
];

function istisnasiz(dosya: string, metin: string): string {
  for (const i of ISTISNA) if (i.dosya === dosya) metin = metin.split(i.deger).join('');
  return metin;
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

type Ihlal = string;

function jsonTara(dizin: string): { ihlal: Ihlal[]; deger: number; dosya: number } {
  const ihlal: Ihlal[] = [];
  let deger = 0;
  const dosyalar = readdirSync(dizin).filter((f) => f.endsWith('.json'));
  for (const f of dosyalar) {
    const yol = join(dizin, f);
    const goreli = relative(KOK, yol);
    for (const [anahtar, v] of jsonDegerleri(JSON.parse(readFileSync(yol, 'utf-8')))) {
      deger++;
      if (COMBO.test(istisnasiz(goreli, v))) ihlal.push(`${goreli} ${anahtar}: ${v.slice(0, 120)}`);
    }
  }
  return { ihlal, deger, dosya: dosyalar.length };
}

// `tr:` · `adTr:` · `sablonTR:` · `'tr':` → aynı satırdaki ilk dize değeri.
const TR_ALAN = /(?:^|[^A-Za-z0-9_])['"]?(tr|[A-Za-z0-9_]+(?:Tr|TR))['"]?\s*:\s*(['"`])((?:\\.|(?!\2).)*)\2/;

function trAlanTara(): { ihlal: Ihlal[]; alan: number } {
  const ihlal: Ihlal[] = [];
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
        if (COMBO.test(istisnasiz(goreli, m[3]))) ihlal.push(`${goreli}:${i + 1} ${m[1]}: ${m[3].slice(0, 120)}`);
      });
  }
  return { ihlal, alan };
}

function satirTara(dosya: string, yalnizTurkce: boolean): { ihlal: Ihlal[]; satir: number } {
  const ihlal: Ihlal[] = [];
  let satir = 0;
  readFileSync(join(KOK, dosya), 'utf-8')
    .split('\n')
    .forEach((s, i) => {
      if (yorumMu(s)) return;
      if (yalnizTurkce && !TR_HARF.test(s)) return;
      satir++;
      if (COMBO.test(istisnasiz(dosya, s))) ihlal.push(`${dosya}:${i + 1} ${s.trim().slice(0, 140)}`);
    });
  return { ihlal, satir };
}

const TOHUM = 'src/seed/content-translation.seed.ts';
const SAYFALAR = ['src/features/app/site.route.ts', 'src/features/app/landing.route.ts', 'src/features/app/legal.route.ts'];

describe('TR kombo — KARAR 59 d + 59 d′', () => {
  it('K1 TR ⓘ metninde mekanik "combo" yok', () => {
    const r = jsonTara(join(SRC, 'content/sk/info-tr'));
    expect(r.ihlal).toEqual([]);
  });

  it('K2 TR i18n değerinde "combo" yok', () => {
    const r = jsonTara(join(SRC, 'content/sk/i18n/tr'));
    expect(r.ihlal).toEqual([]);
  });

  it('K3 TR alanının dize değerinde "combo" yok', () => {
    expect(trAlanTara().ihlal).toEqual([]);
  });

  it('K4 eski CH TR çeviri tohumunda "combo" yok', () => {
    expect(satirTara(TOHUM, false).ihlal).toEqual([]);
  });

  it('K5 TR site/tanıtım/yasal satırında "combo" yok (hukuki istisna adıyla)', () => {
    const ihlal = SAYFALAR.flatMap((d) => satirTara(d, true).ihlal);
    expect(ihlal).toEqual([]);
  });

  it('K6 istisna tablosu canlı: her değer kendi dosyasında birebir', () => {
    const curuk = ISTISNA.filter((i) => !readFileSync(join(KOK, i.dosya), 'utf-8').includes(i.deger)).map(
      (i) => `${i.dosya}: «${i.deger}» (${i.karar})`,
    );
    expect(curuk).toEqual([]);
  });

  it('K7 vakum: taranan yüzey tabanın altına düşmez', () => {
    const bilgi = jsonTara(join(SRC, 'content/sk/info-tr'));
    const i18n = jsonTara(join(SRC, 'content/sk/i18n/tr'));
    expect(bilgi.dosya).toBeGreaterThanOrEqual(30);
    expect(i18n.dosya).toBeGreaterThanOrEqual(10);
    expect(trAlanTara().alan).toBeGreaterThanOrEqual(300);
    expect(satirTara(TOHUM, false).satir).toBeGreaterThanOrEqual(40);
    for (const d of SAYFALAR) expect(satirTara(d, true).satir).toBeGreaterThanOrEqual(5);
  });
});
