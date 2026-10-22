/**
 * SÖZ DİLİMİ · Blok 372 (2026-10-16; orkestra) — iki küçük söz düzeltmesi, kod mantığı aynı.
 * ══════════════════════════════════════════════════════════════════════════
 *
 * (A) relic'e TR ek yok — DERSLER KARAR 57 (d) "İngilizce kelimeye TR ek takılmaz" + KARAR 116 (c)
 *     "relic TR'de RELIC kalır; RELIC'LER 0". Onay 71 §D-1 (`DENETIM-TR-ONAY-71-RELIC-2026-10-16.md`)
 *     `kanit-raflari.katalog.ts`te 5 TR satırı buldu (kıvrık ’ ile) ve baytı önerdi:
 *       loreTR «Yaldız bir relic’e eklenmez…» → «Yaldız bir relic üstüne eklenmez…» (kalanı aynı)
 *       GILD COUNT karo şartı «BİR RELIC’İ YALDIZLA.» → «BİR RELIC YALDIZLA.» (belirtisiz nesne)
 *       «BEŞ <HAT> RELIC’İNİN HEPSİNİ YALDIZLA.» → «<HAT> HATTINDAN BEŞ RELIC YALDIZLA.» (BUSHIDO · TEMPEST · TETSU)
 *
 *  R1 BAYT — beş satır onay 71 §D-1 baytıyla.
 *  R2 TARAMA — Server'ın TR oyuncu metninde `relic` + kesme (' ya da ’) + harf 0:
 *     i18n `tr/*.json` · ⓘ `info-tr/*.json` (her değer) · TR alanlı defter modülleri (`src/content` +
 *     `tr-tablo-lansman`ın dört dosyası; anahtarı `tr` / `…TR` / `…Tr` / `trMetin` olan her dize ve
 *     `tr: {…}` alt nesnesinin her dizesi).
 *  R3 HAM TARAMA — `src/**` .ts (yorumsuz) ve `src/content/**` .json: aynı desen 0; tek istisna adıyla
 *     (`ISTISNA`, gerekçe alanı = oyuncu metni değil, onay 71 §D-1). İstisna ölürse kırmızı.
 *     EN iyelik "relic's" (`'s` + sözcük sonu) TR eki değildir, sayılmaz.
 *  R4 VAKUM — taranan TR değer sayısı tabanın altına düşmez; kataloğun beş alanı taramada.
 *
 * (B) ⓘ `wallet.activity` reforge sözü = etiketin sözü — DERSLER KARAR 58 (b) "ⓘ bir etiketi o dilde ekranda
 *     göründüğü sözle anar" + KARAR 57 (bir rol, bir söz; QUANTUM REFORGE yer adı). Aynı satırın üç
 *     istemcideki onaylı etiketi `SK_FORGE_COST` EN "Quantum Reforge strike" / TR «Quantum Reforge vuruşu»
 *     (iOS `sk-ios-gecmis-363` SKUyanis.strings:207/208; web ile onaylı bayt, onay 63 §D-2). ⓘ `nasil[0]`
 *     "reforge costs" / «reforge bedelleri» diyordu → "Quantum Reforge strikes" / «Quantum Reforge vuruşları»;
 *     cümlenin geri kalanı aynen.
 *
 *  W1 BAYT — EN + TR nasil[0] yeni bayt; eski söz ⓘ'de 0.
 *  W2 ETİKET — ⓘ'nin andığı söz etiketin kökünü taşır (EN çoğul -s, TR çoğul -ları).
 *  W3 DEFTER — yazan onaylamaz (KARAR 81 c); onay 72 (`DENETIM-TR-ONAY-72-SERVER-2026-10-16.md` §A #1, başka göz)
 *     ONAY → satır defterden çıktı; ters kural: satır deftere geri yazılırsa kırmızı, mühür = onaylı değer.
 *
 * Saf test: veritabanı ve Redis yok.
 */
import crypto from 'crypto';
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

import { KANIT_RAFLARI } from '../../src/features/user/item/kanit-raflari.katalog';

const KOK = join(__dirname, '../..');
const SRC = join(KOK, 'src');
const SK = join(SRC, 'content/sk');

/** Görev metninin deseni (onay 71 A.3): relic + düz ya da kıvrık kesme + harf. */
const RELIC_EK = /relic['’][a-zçğıöşüA-ZÇĞİÖŞÜ]/i;
/** Ham taramada EN iyelik "relic's" TR eki değildir. */
const RELIC_EK_HAM = /relic['’](?![sS]\b)[a-zçğıöşüA-ZÇĞİÖŞÜ]/i;

/** (dosya · satırın baytı) → gerekçe. Eklemek karardır; ölü satır kırmızı. */
const ISTISNA: Record<string, string> = {
  "features/user/item/kanit-raflari.katalog.ts · 'Ön koşul: takılı bir kimlik hattı relic’i.',":
    '`gunSayisiGerekce` gerekçe alanı, oyuncu metni değil (onay 71 §D-1); hiçbir yüzey okumaz',
};

/** TR alanlı defter modülleri — `tr-tablo-lansman.test.ts` ile aynı küme. */
const DEFTER_DIZINLERI = ['content'];
const DEFTER_DOSYALARI = [
  'features/user/item/kanit-raflari.katalog.ts',
  'features/user/item/kanal-haritasi.ts',
  'features/items/kunye/kunye.katalog.ts',
  'features/showcase/seyirci/seyirci.icerik.ts',
];

type Deger = { yuzey: string; tr: string };

function dosyalar(dizin: string, uzanti: string, cik: string[] = []): string[] {
  for (const ad of readdirSync(dizin)) {
    const yol = join(dizin, ad);
    if (statSync(yol).isDirectory()) dosyalar(yol, uzanti, cik);
    else if (ad.endsWith(uzanti) && !ad.endsWith('.d.ts') && !ad.endsWith('.test.ts')) cik.push(yol);
  }
  return cik;
}

function tumDizeler(o: unknown, yol: string, cik: Deger[]): void {
  if (typeof o === 'string') cik.push({ yuzey: yol, tr: o });
  else if (Array.isArray(o)) o.forEach((x, i) => tumDizeler(x, `${yol}[${i}]`, cik));
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) tumDizeler(v, `${yol}.${k}`, cik);
}

function jsonTr(dizin: string, etiket: string): Deger[] {
  const cik: Deger[] = [];
  for (const f of readdirSync(dizin).filter((x) => x.endsWith('.json'))) {
    tumDizeler(JSON.parse(readFileSync(join(dizin, f), 'utf-8')), `${etiket}:${f}`, cik);
  }
  return cik;
}

const TR_ANAHTAR = /^(?:tr|.+TR|.+Tr|trMetin|.+TRMetin|.+TrMetin)$/;

function nesneTr(o: unknown, yol: string, cik: Deger[], gorulen: Set<unknown>): void {
  if (!o || typeof o !== 'object' || gorulen.has(o)) return;
  gorulen.add(o);
  for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
    if (TR_ANAHTAR.test(k)) tumDizeler(v, `${yol}.${k}`, cik);
    else if (v && typeof v === 'object') nesneTr(v, `${yol}.${k}`, cik, gorulen);
  }
}

function defterTr(): Deger[] {
  const yollar = [
    ...DEFTER_DIZINLERI.flatMap((d) => dosyalar(join(SRC, d), '.ts')),
    ...DEFTER_DOSYALARI.map((f) => join(SRC, f)),
  ];
  const cik: Deger[] = [];
  const gorulen = new Set<unknown>();
  for (const y of yollar) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    nesneTr(require(y), `defter:${relative(SRC, y)}`, cik, gorulen);
  }
  return cik;
}

function yorumsuz(kaynak: string): string {
  // Blok ve satır yorumları boşlukla değişir (satır numarası korunur); dize içindeki "//" (URL) satırı keser
  // ama yalnız taramayı daraltır, sahte isabet üretmez.
  return kaynak
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

const KATALOG_ESKI = [
  'Yaldız bir relic’e eklenmez, ondan çıkarılır.',
  'BİR RELIC’İ YALDIZLA.',
  'BEŞ BUSHIDO RELIC’İNİN HEPSİNİ YALDIZLA.',
  'BEŞ TEMPEST RELIC’İNİN HEPSİNİ YALDIZLA.',
  'BEŞ TETSU RELIC’İNİN HEPSİNİ YALDIZLA.',
];

describe('Blok 372 (A) · relic’e TR ek yok — KARAR 57 d + 116 c (onay 71 §D-1)', () => {
  const gild = KANIT_RAFLARI.find((r) => r.kod === 'gild_count')!;
  const sart = (kod: string) => gild.karolar.find((k) => k.kod === kod)!.sart.tr;

  it('R1 beş satır onay 71 §D-1 baytıyla', () => {
    expect(gild.loreTR).toBe(
      'Yaldız bir relic üstüne eklenmez, ondan çıkarılır. Yirmi beş zincirin, o şey ' +
        'üzerindeyken bitmesi gerekir; yani sayaç yalnızca döngünün ortasında ' +
        'ilerler — kimsenin bakmadığı ve hiçbir şeyin duyurulmadığı yerde. ' +
        'Meselenin tamamı budur. Yaldızla dolu bir raf, atlamadığın sıradan ' +
        'günlerle dolu bir raftır.',
    );
    expect([
      sart('gild_count_worn_floor'),
      sart('gild_count_bushido'),
      sart('gild_count_tempest'),
      sart('gild_count_tetsu'),
    ]).toEqual([
      'BİR RELIC YALDIZLA.',
      'BUSHIDO HATTINDAN BEŞ RELIC YALDIZLA.',
      'TEMPEST HATTINDAN BEŞ RELIC YALDIZLA.',
      'TETSU HATTINDAN BEŞ RELIC YALDIZLA.',
    ]);
    // EN değişmez (KARAR 57 g)
    expect(gild.karolar.map((k) => k.sart.en)).toEqual([
      'GILD ONE RELIC.',
      'GILD ALL FIVE BUSHIDO RELICS.',
      'GILD ALL FIVE TEMPEST RELICS.',
      'GILD ALL FIVE TETSU RELICS.',
    ]);
    const kaynak = readFileSync(join(SRC, 'features/user/item/kanit-raflari.katalog.ts'), 'utf-8');
    for (const eski of KATALOG_ESKI) expect(kaynak).not.toContain(eski);
  });

  const degerler = [
    ...jsonTr(join(SK, 'i18n/tr'), 'i18n'),
    ...jsonTr(join(SK, 'info-tr'), 'info'),
    ...defterTr(),
  ];

  it('R2 TR oyuncu metninde relic + kesme + ek 0 (i18n · ⓘ · defter modülleri)', () => {
    const ihlal = degerler.filter((d) => RELIC_EK.test(d.tr)).map((d) => `${d.yuzey}: ${d.tr.slice(0, 120)}`);
    expect(ihlal).toEqual([]);
  });

  it('R3 ham tarama: src .ts (yorumsuz) + src/content .json — yalnız adı yazılı istisna; ölü istisna kırmızı', () => {
    const isabet: string[] = [];
    for (const y of dosyalar(SRC, '.ts')) {
      const satirlar = yorumsuz(readFileSync(y, 'utf-8')).split('\n');
      for (const s of satirlar) if (RELIC_EK_HAM.test(s)) isabet.push(`${relative(SRC, y)} · ${s.trim()}`);
    }
    for (const y of dosyalar(join(SRC, 'content'), '.json')) {
      for (const s of readFileSync(y, 'utf-8').split('\n')) {
        if (RELIC_EK_HAM.test(s)) isabet.push(`${relative(SRC, y)} · ${s.trim()}`);
      }
    }
    expect(isabet.filter((x) => !(x in ISTISNA))).toEqual([]);
    expect(Object.keys(ISTISNA).filter((x) => !isabet.includes(x))).toEqual([]); // ölü istisna
  });

  it('R4 vakum: taranan TR değer sayısı tabanda; kataloğun beş alanı taramada', () => {
    // Ölçüm 2026-10-16 (aa040f07): i18n tr + ⓘ tr + defter TR değerleri birlikte 3467; taban 3400.
    expect(degerler.length).toBeGreaterThanOrEqual(3400);
    const katalog = degerler.filter((d) => d.yuzey.startsWith('defter:features/user/item/kanit-raflari.katalog.ts'));
    const metin = katalog.map((d) => d.tr);
    expect(metin).toContain(gild.loreTR);
    for (const k of ['gild_count_worn_floor', 'gild_count_bushido', 'gild_count_tempest', 'gild_count_tetsu']) {
      expect(metin).toContain(sart(k));
    }
  });
});

const ETIKET = {
  // iOS `sk-ios-gecmis-363` CryptoHighway/Localization/{en,tr}.lproj/SKUyanis.strings
  // "uyanis.cuzdan.hareket.SK_FORGE_COST" (onay 63 §D-2: web ile onaylı bayt)
  en: 'Quantum Reforge strike',
  tr: 'Quantum Reforge vuruşu',
};
const YENI = {
  en:
    'The starter pack, Quantum Reforge strikes, pack openings and sell-backs, H2O purchases, cutoff rewards, ' +
    'Daily Streak, Daily Op, Highway Pass, Live Events, VIP, Convergence wins and Laser Yield each get a line.',
  tr:
    'Başlangıç paketi, Quantum Reforge vuruşları, paket açılışları ve geri satışlar, H2O alımları, kesim ödülleri, ' +
    'Daily Streak, Günlük Operasyon, Highway Pass, Canlı Etkinlikler, VIP, Convergence galibiyetleri ve Laser Verimi ' +
    'birer satır alır.',
};

describe('Blok 372 (B) · ⓘ wallet.activity reforge sözü = etiketin sözü — KARAR 58 b + 57', () => {
  const sayfa = (yol: string) => {
    const k = JSON.parse(readFileSync(join(SK, yol), 'utf-8'));
    return (k.sayfalar ?? k)['wallet.activity'] as { nasil: string[] };
  };
  const en = sayfa('info/wallet.icerik.json');
  const tr = sayfa('info-tr/wallet.icerik.tr.json');

  it('W1 nasil[0] EN + TR yeni bayt; eski söz ⓘ kataloğunda 0', () => {
    expect(en.nasil[0]).toBe(YENI.en);
    expect(tr.nasil[0]).toBe(YENI.tr);
    const tumEn = readdirSync(join(SK, 'info')).map((f) => readFileSync(join(SK, 'info', f), 'utf-8')).join('\n');
    const tumTr = readdirSync(join(SK, 'info-tr')).map((f) => readFileSync(join(SK, 'info-tr', f), 'utf-8')).join('\n');
    expect(tumEn).not.toContain('reforge costs');
    expect(tumTr).not.toContain('reforge bedelleri');
  });

  it('W2 ⓘ etiketin sözünü taşır (çoğul: EN -s, TR -ları); cümlenin geri kalanı aynen', () => {
    expect(en.nasil[0]).toContain(`${ETIKET.en}s,`);
    expect(tr.nasil[0]).toContain(`${ETIKET.tr.replace(/u$/, 'ları')},`);
    expect(en.nasil[0].replace('Quantum Reforge strikes', 'reforge costs')).toBe(
      'The starter pack, reforge costs, pack openings and sell-backs, H2O purchases, cutoff rewards, Daily Streak, ' +
        'Daily Op, Highway Pass, Live Events, VIP, Convergence wins and Laser Yield each get a line.',
    );
    expect(tr.nasil[0].replace('Quantum Reforge vuruşları', 'reforge bedelleri')).toBe(
      'Başlangıç paketi, reforge bedelleri, paket açılışları ve geri satışlar, H2O alımları, kesim ödülleri, Daily Streak, ' +
        'Günlük Operasyon, Highway Pass, Canlı Etkinlikler, VIP, Convergence galibiyetleri ve Laser Verimi birer satır alır.',
    );
  });

  it('W3 onay 72 §A #1 ONAY: satır ⓘ defterinde değil (ters kural), mühür = onaylı değer', () => {
    const d = JSON.parse(readFileSync(join(SK, 'info-tr-onay.json'), 'utf-8'));
    expect(d.onaysiz.tr).not.toContain('wallet:wallet.activity.nasil[0]');
    expect(d.onaysiz.tr).toEqual([]);
    const muhur = crypto.createHash('sha256').update(YENI.tr, 'utf8').digest('hex').slice(0, 12);
    expect(d.muhur.tr['wallet:wallet.activity.nasil[0]']).toBe(muhur);
  });
});
