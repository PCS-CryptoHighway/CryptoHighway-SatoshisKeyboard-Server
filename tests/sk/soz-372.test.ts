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
 *  R5 «relik» — DERSLER KARAR 116 (f): eşya türü relic TR'de RELIC; «relik / relikleri» (söz başı sınırıyla) 0.
 *     Süpürülen: ⓘ `ch.activity.lfa.nasil[4]` «Doktrin relikleri düşmez; kazanılır.» → «Doktrin hattından relic düşmez;
 *     kazanılır.» · `koken-muhru` loreTR «Relik yalnız…» → «Relic yalnız…» (onay 72 §D-2 önerisi).
 *  R6 «kalıntı» — KARAR 116 (g): yalnız nadirlik derecesi yüzeylerinde (adıyla liste).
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
 * (C) GILT GROUND hat koşulu = motor — DERSLER KARAR 117 (`GILT-GROUND-KOSUL-MIMARI-NOTU.md`). Karoyu hesaplayan
 *     tek kod iOS `KanitKozmetikleri.swift` `yaldizRafi` + RN `kanitKozmetikleri.ts` `yaldizRafi`: hat başına bir karo,
 *     hattın herhangi bir parçası yaldızlıysa açık (3 karo, `n / 3`). Katalogdaki "ALL FIVE" (4 karo, hedef 15) motoru
 *     olmayan tasarımdır → silinmez, `kapiliTasarim` (`durum: 'MOTORU_YOK'`) altında durur.
 *  G1 canlı karolar EN + TR bayt, hedef 3 · G2 motor iOS kaynağından ölçülür · G3 "ALL FIVE" yalnız kapılıda, oyuncu
 *     metnine girmez · G4 kapılı tasarım eksiksiz.
 *
 * Saf test: veritabanı ve Redis yok.
 */
import crypto from 'crypto';
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

import { KANIT_RAFLARI, tumOyuncuMetinleri } from '../../src/features/user/item/kanit-raflari.katalog';
import { SOZ_374_INFO_ONAYSIZ } from './soz-374.defter';

const KOK = join(__dirname, '../..');
const SRC = join(KOK, 'src');
const SK = join(SRC, 'content/sk');

/** Görev metninin deseni (onay 71 A.3): relic + düz ya da kıvrık kesme + harf. */
const RELIC_EK = /relic['’][a-zçğıöşüA-ZÇĞİÖŞÜ]/i;
/**
 * DERSLER KARAR 116 (f): eşya türü relic'in TR adı her yüzeyde RELIC; Türkçeleşmiş «relik / relikleri / RELİK» aynı
 * rolün ikinci sözüdür. Söz başı sınırıyla («bir kere-lik» sayılmaz); TR küçük harfe çevrilip aranır (İ → i).
 */
const RELIK_TR = /(?<![a-zçğıöşü])relik/;
/**
 * KARAR 116 (g): nadirlik derecesi «Kalıntı» ayrı roldür (Sıradan · Nadir · Destansı · Kalıntı) ve kalır. Eşya türü
 * için «KALINTI» yasak (116 f) → «kalıntı» yalnız bu nadirlik yüzeylerinde. Eklemek karardır; ölü satır kırmızı.
 */
const KALINTI_NADIRLIK = [
  'i18n:paket.json.nadirlik.relic',
  'i18n:paket.json.oran.cosmetic.relic',
  'info:inventory.icerik.tr.json.sayfalar.inventory.cosmetics.nasil[1]',
  'info:lfa.icerik.tr.json.sayfalar.lfa.drops.nasil[2]',
  'info:lfa.icerik.tr.json.sayfalar.lfa.items.nasil[2]',
];
/** Ham taramada EN iyelik "relic's" TR eki değildir. */
const RELIC_EK_HAM = /relic['’](?![sS]\b)[a-zçğıöşüA-ZÇĞİÖŞÜ]/i;

/** (dosya · satırın baytı) → gerekçe. Eklemek karardır; ölü satır kırmızı. */
const ISTISNA: Record<string, string> = {
  'features/user/item/kanit-raflari.katalog.ts · "Ön koşul: takılı bir kimlik hattı relic\'i.",':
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
  // KARAR 117: hat karoları motora çekildi; worn floor + "ALL FIVE" kapılı tasarımda (silinmedi)
  const tumKarolar = () => [...gild.karolar, ...(gild.kapiliTasarim?.karolar ?? [])];
  const sart = (kod: string) => tumKarolar().find((k) => k.kod === kod)!.sart.tr;

  it('R1 onaylı satırlar (onay 71 §D-1 + onay 72 §A #2–#3) baytıyla', () => {
    expect(gild.loreTR).toBe(
      'Yaldız bir relic üstüne eklenmez, ondan çıkarılır. Yirmi beş zincirin, o şey ' +
        'üzerindeyken bitmesi gerekir; yani sayaç yalnızca döngünün ortasında ' +
        'ilerler — kimsenin bakmadığı ve hiçbir şeyin duyurulmadığı yerde. ' +
        'Meselenin tamamı budur. Yaldızla dolu bir raf, atlamadığın sıradan ' +
        'günlerle dolu bir raftır.',
    );
    expect(sart('gild_count_worn_floor')).toBe('BİR RELIC YALDIZLA.'); // onay 72 #3 ONAY (kapılı tasarımda)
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

  it('R5 «relik» biçimi 0 (KARAR 116 f) — i18n · ⓘ · TR alanlı defter modülleri', () => {
    const ihlal = degerler
      .filter((d) => RELIK_TR.test(d.tr.toLocaleLowerCase('tr')))
      .map((d) => `${d.yuzey}: ${d.tr.slice(0, 120)}`);
    expect(ihlal).toEqual([]);
    const bul = (y: string) => degerler.find((d) => d.yuzey === y)?.tr;
    expect(bul('info:ch.icerik.tr.json.sayfalar.ch.activity.lfa.nasil[4]')).toBe('Doktrin hattından relic düşmez; kazanılır.');
    expect(bul('defter:content/koken-muhru/koken-muhru.icerik.ts.AILE_DEFTERI.0.loreTR')).toBe(
      'Relic yalnız rütbeye cevap verir. Bunu hiçbir rastlantı taşımadı.',
    );
  });

  it('R6 «kalıntı» yalnız nadirlik rolünde (KARAR 116 g); ölü istisna kırmızı', () => {
    const isabet = degerler
      .filter((d) => /kalıntı/.test(d.tr.toLocaleLowerCase('tr')))
      .map((d) => d.yuzey);
    expect(isabet.filter((y) => !KALINTI_NADIRLIK.includes(y))).toEqual([]);
    expect(KALINTI_NADIRLIK.filter((y) => !isabet.includes(y))).toEqual([]);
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
    for (const k of tumKarolar()) expect(metin).toContain(k.sart.tr);
    expect(tumKarolar().length).toBe(7); // 3 canlı + 4 kapılı
  });
});

/** KARAR 117 (a): canlı motorun hat karosu — kod, EN, TR. Hat sırası iOS `IdentitySet.allCases`. */
const HAT_KAROLARI = [
  { kod: 'gild_count_bushido', en: 'GILD ONE BUSHIDO RELIC.', tr: 'BİR BUSHIDO RELIC YALDIZLA.' },
  { kod: 'gild_count_tempest', en: 'GILD ONE TEMPEST RELIC.', tr: 'BİR TEMPEST RELIC YALDIZLA.' },
  { kod: 'gild_count_tetsu', en: 'GILD ONE TETSU RELIC.', tr: 'BİR TETSU RELIC YALDIZLA.' },
];

describe('Blok 372 (C) · GILT GROUND hat koşulu = motor; "ALL FIVE" kapılı — DERSLER KARAR 117 (a)+(c)', () => {
  const gild = KANIT_RAFLARI.find((r) => r.kod === 'gild_count')!;

  it('G1 canlı karolar motorun üç hat karosu: EN + TR bayt, hedef 3 = karo sayısı', () => {
    expect(gild.karolar.map((k) => ({ kod: k.kod, en: k.sart.en, tr: k.sart.tr }))).toEqual(HAT_KAROLARI);
    expect(gild.hedef).toBe(3);
    expect(gild.hedef).toBe(gild.karolar.length);
    expect(gild.hedefGerekce).toContain('HERHANGİ');
    expect(gild.hedefGerekce).toContain('KARAR 117');
  });

  it('G2 motor ölçülür: iOS `yaldizRafi` hat başına bir karo, hattın herhangi bir parçası yaldızlıysa açık', () => {
    // RN `kanitKozmetikleri.ts` `yaldizRafi` aynı kural (`hattinkiler.some(yaldizliMi)`; 10-22 okundu, nöbet kökü yok).
    const iosKok = process.env.CHW_IOS_KOK ?? join(KOK, '../IOS');
    const yol = join(iosKok, 'CryptoHighway/Components/Kanit/KanitKozmetikleri.swift');
    let kaynak: string;
    try {
      kaynak = readFileSync(yol, 'utf-8');
    } catch {
      throw new Error(`ölçülemedi: ${yol} yok (CHW_IOS_KOK?) — temiz DEĞİL`);
    }
    const i = kaynak.indexOf('static func yaldizRafi(');
    expect(i).toBeGreaterThan(-1);
    const govde = kaynak.slice(i, kaynak.indexOf('\n    }\n', i));
    expect(govde).toContain('IdentitySet.allCases.map');
    expect(govde).toContain('hattinkiler.contains(where: \\.isGilded)');
    // Server'ın hat sayısı = karo sayısı (leaderboard.service.ts IDENTITY_SETS, 3 hat)
    const lb = readFileSync(join(SRC, 'features/leaderboard/leaderboard.service.ts'), 'utf-8');
    for (const h of ['BUSHIDO', 'TEMPEST', 'TETSU']) expect(lb).toContain(`${h}_`);
  });

  it('G3 "ALL FIVE" yalnız kapılı alanda; kapılı tasarım "motoru yok" adıyla durur ve oyuncu metnine girmez', () => {
    const tumSart = KANIT_RAFLARI.flatMap((r) => r.karolar.map((k) => k.sart.en));
    expect(tumSart.filter((s) => /ALL FIVE/i.test(s))).toEqual([]);
    const k = gild.kapiliTasarim!;
    expect(k.durum).toBe('MOTORU_YOK');
    expect(k.kararRef).toContain('KARAR 117');
    expect(k.hedef).toBe(15);
    const oyuncu = tumOyuncuMetinleri();
    for (const karo of k.karolar) {
      expect(oyuncu).not.toContain(karo.sart.en);
      expect(oyuncu).not.toContain(karo.sart.tr);
    }
    // Öteki raflarda kapılı alan yok (yalnız motoru olmayan tasarım işaretlenir)
    expect(KANIT_RAFLARI.filter((r) => r.kapiliTasarim).map((r) => r.kod)).toEqual(['gild_count']);
  });

  it('G4 eksiltme yok: kapılı tasarım worn floor + üç "ALL FIVE" karosunu aynen taşır', () => {
    const k = gild.kapiliTasarim!;
    expect(k.karolar.map((x) => [x.kod, x.sart.en])).toEqual([
      ['gild_count_worn_floor', 'GILD ONE RELIC.'],
      ['gild_count_bushido_all_five', 'GILD ALL FIVE BUSHIDO RELICS.'],
      ['gild_count_tempest_all_five', 'GILD ALL FIVE TEMPEST RELICS.'],
      ['gild_count_tetsu_all_five', 'GILD ALL FIVE TETSU RELICS.'],
    ]);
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

  it('W3 onay 72 §A #1 + onay 73 §A #1 ONAY: iki satır ⓘ defterinde değil (ters kural), mühür = onaylı değer', () => {
    const d = JSON.parse(readFileSync(join(SK, 'info-tr-onay.json'), 'utf-8'));
    expect(d.onaysiz.tr).not.toContain('wallet:wallet.activity.nasil[0]');
    // Blok 372 (KARAR 116 f) ⓘ `ch.activity.lfa.nasil[4]` «Doktrin relikleri» → «Doktrin hattından relic» yazdı;
    // yazan onaylamaz (KARAR 81 c); onay 73 (`DENETIM-TR-ONAY-73-SERVER-2026-10-22.md` §A #1, başka göz) ONAY → defter yine boş
    // (onaylı bayt `soz-372` R5; ters kural: satır deftere geri yazılırsa kırmızı)
    expect(d.onaysiz.tr).not.toContain('ch:ch.activity.lfa.nasil[4]');
    // Blok 374 (KARAR 118 a · d + onay 73 §D-1) 20 ⓘ alanı yazdı; onay 76 (başka göz) 21/21 ONAY → defterde değil
    // (ters kural `soz-374` L1 + mutasyon M16). Blok 374 devamı (KARAR 118 d kalanı) 6 ⓘ alanı yazdı; onay 77 5 ONAY +
    // 1 DÜZELT; KARAR 59 e 12 ⓘ + 2 i18n yazdı; onay 79 13 ONAY + 2 DÜZELT (bayt == belge) → ortak liste `soz-374.defter.ts` boş
    expect(d.onaysiz.tr).toEqual(SOZ_374_INFO_ONAYSIZ);
    const muhur = crypto.createHash('sha256').update(YENI.tr, 'utf8').digest('hex').slice(0, 12);
    expect(d.muhur.tr['wallet:wallet.activity.nasil[0]']).toBe(muhur);
  });
});
