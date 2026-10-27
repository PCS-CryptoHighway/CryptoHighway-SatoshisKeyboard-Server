/**
 * SK TR ONAY OKUMASI 4 · Server uygulaması · Blok 206 (2026-10-12; KARAR 81, 90, 91)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Kaynak: `DENETIM-TR-ONAY-4-2026-10-12.md` §L "SERVER" (1)–(5) · §E · §F (F1, F13)
 * · §G-7 · §H. Kodsuz-metin dilimi: denetimdeki metin birebir yazılır, yeni metin yok.
 *
 *   O  §E: 166'nın 8 TR `_one` satırı okundu (8/8 ONAY) → `i18n.onaysiz.tr` boş;
 *      okunan cümle bayt bayt kilitli (TR `_one` = `_other`).
 *   F1 arcade.pool nasil[4]: tek bir tahmin piyasasının ücreti (KARAR 10 — çoğul
 *      genelleme yok), EN + TR.
 *   F13 vote.markets nasil[0]: okunmayan fiyat kaynağının adı yok (KARAR 90) →
 *      "on-chain price oracle / zincir üstü fiyat oracle'ı"; ⓘ + i18n'de "Pyth" 0.
 *   G7 marka sözlüğü: `disarida`dan Pyth düşer; `roller.{en,tr}.priceOracle`.
 *   H  KARAR 91: kesme işareti iki dilde tek karakter, düz ' (U+0027) — ⓘ (EN + TR)
 *      ve i18n (EN + TR) değerlerinde kıvrık ’ 0; çıkarıcının ek sayfa kaynağı ve
 *      marka sözlüğünün kalıpları da tek karakter (`['’]` ikilisi kalkar).
 */
import fs from 'fs';
import path from 'path';
import { SOZ_374_I18N_ONAYSIZ } from './soz-374.defter';

const KOK = path.resolve(__dirname, '../..');
const SK = path.join(KOK, 'src/content/sk');

const oku = (...p: string[]) => JSON.parse(fs.readFileSync(path.join(SK, ...p), 'utf8'));

/** Bir JSON dizinindeki bütün dize değerleri (dosya › yol). */
function dizeler(dizin: string, uzanti = '.json'): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  const yuru = (v: unknown, yer: string) => {
    if (typeof v === 'string') out.push([yer, v]);
    else if (Array.isArray(v)) v.forEach((x, i) => yuru(x, `${yer}[${i}]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) yuru(x, `${yer}.${k}`);
  };
  for (const f of fs.readdirSync(dizin).filter((f) => f.endsWith(uzanti)).sort()) {
    yuru(JSON.parse(fs.readFileSync(path.join(dizin, f), 'utf8')), f);
  }
  return out;
}

const KIVRIK = '’';
const YUZEYLER = ['info', 'info-tr', 'i18n/en', 'i18n/tr'] as const;

describe('Blok 206 · O — §E onaysız defter', () => {
  const OKUNAN: ReadonlyArray<readonly [string, string, string]> = [
    ['arcade', 'tahta.oyuncu', 'bugün {{p1}} oyuncu'],
    ['arcade', 'tahta.tur', '{{p1}} tur'],
    ['boards', 'puan', '{{p1}} puan'],
    ['ors', 'adalet.atis', '{{p1}} atış'],
    // Blok 506: iki ORS satırı «açık atış» → «açıklanan atış» (tek söz); onay 4'ün okuduğu cümlenin yalnız sıfatı değişti, onay 152 okur.
    ['ors', 'adalet.tutuyor', '{{p1}} / {{p2}} açıklanan atış tutuyor ✓'],
    ['ors', 'adalet.tutmuyor', '{{p1}} / {{p2}} açıklanan atış tutuyor ✗'],
    ['ors', 'merdiven.seviye', '{{p1}} seviye'],
    ['train', 'p02.olcum', '{{p1}} işlemde açılır · şu an {{p2}}/{{p3}}'],
  ];

  it('O1 i18n.onaysiz.tr: 8 `_one` okundu (8/8 ONAY), defterde yalnız sonraki blokların yazdığı', () => {
    // Blok 241 eki 3: KARAR 103 çekmece satırları («İŞLEM» · «PİYASA · İŞLEM») + KARAR 104 (c) `pro:tus.realizeAll`
    // «Tümünü Kapat» yazıldı (yazan onaylamaz, KARAR 81); onay 25 §B #5–#7 (`DENETIM-TR-ONAY-25-SERVER-2026-10-15.md`)
    // üçünü de ONAY'ladı → liste boş. Ajan «Gerçek swap» 251 ile bayt bayt, onay 20 §B #11 ONAY → listede yok.
    // Blok 321 (KARAR 110 c): `m3:piyasa.board.bos` «SONUÇLANMIŞ İŞLEM» yazıldı; onay 41 §B #5 ONAY → liste yine boş.
    // Blok 366 (KARAR 59 g) i18n `ajan:sozluk.keeper` TR «sahibinin» → «koruyucunun» yazdı; onay 66 (başka göz) ONAY → defter yine boş
    // (`rol-366` P2 · P4)
    // Blok 374 (KARAR 118 a) i18n `ajan:sozluk.leverage` «ekipmandır» → «teçhizattır» yazdı; onay 76 ONAY → defter yine boş (`soz-374` L2); KARAR 59 e 2 anahtar yazdı, onay 79 → boş (`soz-374` L4)
    expect(oku('index.json').i18n.onaysiz.tr).toEqual(SOZ_374_I18N_ONAYSIZ);
  });

  it('O2 okunan cümle bayt bayt: TR `_one` = `_other` = denetimin okuduğu', () => {
    for (const [g, k, cumle] of OKUNAN) {
      const tr = oku('i18n', 'tr', `${g}.json`);
      expect([`${g}:${k}`, tr[`${k}_one`], tr[`${k}_other`]]).toEqual([`${g}:${k}`, cumle, cumle]);
    }
  });
});

describe('Blok 206 · F — §F DÜZELT (F1 · F13)', () => {
  const SATIRLAR: ReadonlyArray<readonly [string, string, number, string, string]> = [
    ['arcade', 'arcade.pool', 4,
      'No fee comes out of winnings (a real prediction market takes 1%; this game takes none).',
      'Kazançtan ücret kesilmez (gerçek bir tahmin piyasası %1 alır; bu oyun almaz).'],
    ['vote', 'vote.markets', 0,
      "A price from an on-chain price oracle, verified on the swap router's token list, above the organic score bar, and enough volume and pool depth.",
      "Zincir üstü bir fiyat oracle'ından fiyat, swap yönlendiricisinin token listesinde doğrulanmış, organik skor çıtasının üstünde, yeterli hacim ve havuz derinliği."],
  ];

  it('F1/F13 EN + TR bayt bayt', () => {
    for (const [g, k, i, en, tr] of SATIRLAR) {
      expect([k, oku('info', `${g}.icerik.json`).sayfalar[k].nasil[i]]).toEqual([k, en]);
      expect([k, oku('info-tr', `${g}.icerik.tr.json`).sayfalar[k].nasil[i]]).toEqual([k, tr]);
    }
  });

  it('F1 aynı rol: ⓘ + i18n\'de çoğul genelleme ("prediction markets take" · "tahmin piyasaları %") 0', () => {
    const bul = YUZEYLER.flatMap((y) => dizeler(path.join(SK, y)))
      .filter(([, s]) => /prediction markets take|tahmin piyasaları %/.test(s))
      .map(([yer]) => yer);
    expect(bul).toEqual([]);
  });

  it('F13 ⓘ (EN + TR, her alan) + i18n\'de "Pyth" 0', () => {
    const bul = YUZEYLER.flatMap((y) => dizeler(path.join(SK, y)).map(([yer, s]) => [`${y}/${yer}`, s] as const))
      .filter(([, s]) => /\bPyth\b/.test(s))
      .map(([yer]) => yer);
    expect(bul).toEqual([]);
  });
});

describe('Blok 206 · G7 — marka sözlüğü', () => {
  const S = oku('marka', 'sozluk.json');

  it('G7a disarida\'da Pyth yok; okunan kaynak ve gerçek dünya sayıları kalır', () => {
    const anahtarlar = Object.keys(S.disarida);
    expect(anahtarlar.filter((a) => /\bPyth\b/.test(a))).toEqual([]);
    expect(anahtarlar).toContain('Binance, OKX, Bitget, Hyperliquid');
  });

  it('G7b roller.priceOracle EN + TR (landing urun ile tek söz)', () => {
    expect([S.roller.en.priceOracle, S.roller.tr.priceOracle]).toEqual(['on-chain price oracle', "zincir üstü fiyat oracle'ı"]);
    expect(oku('info', 'landing.icerik.json').sayfalar['landing.price'].urun).toContain(S.roller.en.priceOracle);
  });
});

describe('Blok 206 · H — KARAR 91 kesme tek karakter', () => {
  it.each(YUZEYLER)('H1 %s değerlerinde kıvrık ’ 0', (y) => {
    const bul = dizeler(path.join(SK, y)).filter(([, s]) => s.includes(KIVRIK)).map(([yer]) => yer);
    expect(bul).toEqual([]);
  });

  it('H2 ⓘ ek sayfa kaynağı (tools/sk-icerik/ek) kıvrık ’ 0', () => {
    const bul = dizeler(path.join(KOK, 'tools/sk-icerik/ek')).filter(([, s]) => s.includes(KIVRIK)).map(([yer]) => yer);
    expect(bul).toEqual([]);
  });

  it('H3 marka sözlüğü: kalıplarda `[\'’]` ikilisi yok, rol kelimelerinde ve korunan ifadelerde kıvrık ’ 0', () => {
    const ham = fs.readFileSync(path.join(SK, 'marka', 'sozluk.json'), 'utf8');
    expect(ham.match(/\['’\]/g) ?? []).toEqual([]);
    const S = JSON.parse(ham);
    const bul = dizeler(path.join(SK, 'marka'))
      .filter(([yer, s]) => /^sozluk\.json\.(roller|kurallar|koru)/.test(yer) && s.includes(KIVRIK))
      .map(([yer]) => yer);
    expect(bul).toEqual([]);
    expect(S.roller.en['walletProvider.gen']).toBe("the wallet-connection provider's");
  });

  it('H4 düz kesme EN\'de gerçekten yazılı (süpürme metni silmedi): örnek satırlar', () => {
    const vote = oku('info', 'vote.icerik.json').sayfalar;
    expect(vote['vote.markets'].nasil[1]).toBe(
      "Organic score is the swap router's 0–100 score that filters out bot and copy trades, keeping bot-inflated tokens out.",
    );
    const arcade = oku('info', 'arcade.icerik.json').sayfalar['arcade.pool'].nasil;
    expect(arcade[0]).toMatch(/^The losers' stakes go to the winners/);
  });
});
