/**
 * Onay 287 · Server içerik baytları (2026-11-16)
 *
 * `DENETIM-TR-ONAY-287.md` «Kesin baytlar» birebir uygulanırsa onaylıdır; bu süit
 * Server evindeki baytları sha256[:12] + karakter / UTF-8 bayt sayısıyla çiviler
 * (katalog biçimi: yer tutucu `{{p1}}`; iOS `%@` biçiminin sha'sı da tabloda).
 *   (1) Costs — toplamın TR sözü «Maliyetler / maliyet», tek kalem «ücret» kalır; EN değişmez.
 *       ⓘ `terminal.position.nasil[3]` aynı inişte (mühür `info-tr-onay-defteri` N11).
 *   (2) Borrow — maliyet kalemi «Borçlanma / borçlanma» («ödünç» TR'de lend / on loan rolünde dolu);
 *       Onay 286 dipnotu `k.toplamDipnot` aynı kelimeyi alır (`x288c-soz` S1 izler).
 *   (2d) Kaynak balonları — `kaynak-izi/kayit.json` dokuz `tr` alanı «borrow» → «borçlanma» (EN değişmez);
 *       mühür `tools/nobet/kaynak-izi-tr-onay.json` onay 287 (`kaynak-izi-tr-onay` M2 izler).
 *   (7a) `sk.paket.magaza` — «Store» rol sözü, TR «Mağaza paketleri» (mühürlü ⓘ `packs` «mağaza paketleri» ile aynı).
 *   (9) `sk.cekmece.sicil` — EN satır açtığı sayfanın adını taşır `PROOF SHELF` (eski `SICIL`, TR'nin ASCII katlaması);
 *       TR `SİCİL` değişmez.
 */
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '../..');
const oku = (y: string) => JSON.parse(fs.readFileSync(path.join(KOK, y), 'utf8'));
const sha = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 12);
const olcu = (s: string) => [sha(s), [...s].length, Buffer.byteLength(s, 'utf8')];
const ios = (s: string) => s.replace(/\{\{p1\}\}/g, '%@');
/** #430 · KARAR 172: kotasyon etiketi baş harfi büyük — Onay 287 baytı ilk harf dışında aynı kalır (tr-TR büyütme: ö→Ö, b→B). */
const ilkKucuk = (s: string) => s.charAt(0).toLocaleLowerCase('tr-TR') + s.slice(1);

type Balon = Record<string, { en: string; tr: string } | null>;
const KAYIT = oku('src/content/sk/kaynak-izi/kayit.json').kayitlar as Array<{ kod: string; balon: Balon }>;
const balon = (kod: string, alan: string) => KAYIT.find((k) => k.kod === kod)!.balon[alan]!;

const EN_T = oku('src/content/sk/i18n/en/terminal.json');
const TR_T = oku('src/content/sk/i18n/tr/terminal.json');

describe('Onay 287 · Server içerik baytları', () => {
  test('(1a) karne.ucret — EN Costs b88fc5fc4765 · TR Maliyetler 5f1b714a4b43 10/10', () => {
    expect(olcu(EN_T['karne.ucret'])).toEqual(['b88fc5fc4765', 5, 5]);
    expect(olcu(TR_T['karne.ucret'])).toEqual(['5f1b714a4b43', 10, 10]);
  });

  test('(1b) poz.odenen — EN costs paid ca4209254185 · TR ödenen maliyet a58b7e51f028 14/15', () => {
    expect(olcu(ilkKucuk(EN_T['poz.odenen']))).toEqual(['ca4209254185', 10, 10]);
    expect(olcu(ilkKucuk(TR_T['poz.odenen']))).toEqual(['a58b7e51f028', 14, 15]);
    expect([EN_T['poz.odenen'], TR_T['poz.odenen']]).toEqual(['Costs paid', 'Ödenen maliyet']); // #430 DENETIM-TR-ONAY-430 satır 5
  });

  test('(1c) kayit.ayMaliyeti — TR 2e3633b50972 28/29 (iOS biçimi ad93ab8a2454); EN değişmez', () => {
    expect(EN_T['kayit.ayMaliyeti']).toBe('This month you paid {{p1}} in costs.');
    expect(olcu(TR_T['kayit.ayMaliyeti'])).toEqual(['2e3633b50972', 28, 29]);
    expect(olcu(ios(TR_T['kayit.ayMaliyeti']))).toEqual(['ad93ab8a2454', 24, 25]);
  });

  test('(1d) kayit.sutunlar — EN 62e22e086604 · TR «… MALİYETLER …» 7fd4e3e296d3 47/62 (çoğul: DÜZELT baytı)', () => {
    expect(olcu(EN_T['kayit.sutunlar'])).toEqual(['62e22e086604', 46, 52]);
    expect(olcu(TR_T['kayit.sutunlar'])).toEqual(['7fd4e3e296d3', 47, 62]);
  });

  test('(1e) kayit.maliyet — TR maliyet {{p1}} f9b7eebdd023 14/14 (iOS biçimi 47050c46918a); EN değişmez', () => {
    expect(EN_T['kayit.maliyet']).toBe('costs {{p1}}');
    expect(olcu(TR_T['kayit.maliyet'])).toEqual(['f9b7eebdd023', 14, 14]);
    expect(olcu(ios(TR_T['kayit.maliyet']))).toEqual(['47050c46918a', 10, 10]);
  });

  test('(1f) ⓘ terminal.position.nasil[3] — TR 0f5c5e8edf96 240/270; dizi 4 öğe; EN değişmez 42969959bcc5', () => {
    const tr = oku('src/content/sk/info-tr/terminal.icerik.tr.json').sayfalar['terminal.position'].nasil as string[];
    const en = oku('src/content/sk/info/terminal.icerik.json').sayfalar['terminal.position'].nasil as string[];
    expect(tr).toHaveLength(4);
    expect(olcu(tr[3])).toEqual(['0f5c5e8edf96', 240, 270]);
    expect(olcu(en[3])).toEqual(['42969959bcc5', 227, 228]);
  });

  test('(2a) k.borrow — EN Borrow 2edfb168b38b · TR Borçlanma 0f4b4f6b5ce7 9/10 (eski Ödünç 73a22b2fc87c)', () => {
    expect(olcu(EN_T['k.borrow'])).toEqual(['2edfb168b38b', 6, 6]);
    expect(olcu(TR_T['k.borrow'])).toEqual(['0f4b4f6b5ce7', 9, 10]);
  });

  test('(2b) poz.odunc — EN borrow so far 3886a2b95973 · TR borçlanma 9529a8a17edd 9/10 (eski ödünç 50235fdbd346)', () => {
    expect(olcu(ilkKucuk(EN_T['poz.odunc']))).toEqual(['3886a2b95973', 13, 13]);
    expect(olcu(ilkKucuk(TR_T['poz.odunc']))).toEqual(['9529a8a17edd', 9, 10]);
    expect([EN_T['poz.odunc'], TR_T['poz.odunc']]).toEqual(['Borrow so far', 'Borçlanma']); // #430 DENETIM-TR-ONAY-430 satır 6
  });

  test('(2c) k.toplamDipnot — TR 0e15d9373ec8 121/134 (iOS biçimi bf8501c45da6 117/130); EN değişmez', () => {
    expect(olcu(TR_T['k.toplamDipnot'])).toEqual(['0e15d9373ec8', 121, 134]);
    expect(olcu(ios(TR_T['k.toplamDipnot']))).toEqual(['bf8501c45da6', 117, 130]);
  });

  test('(2) — maliyet kalemi «ödünç» terminal TR kataloğunda 0', () => {
    expect(Object.entries(TR_T as Record<string, string>).filter(([, v]) => /ödünç/i.test(v))).toEqual([]);
  });

  const BALON: Array<[string, string, string, number, number]> = [
    ['FKZ0F78W', 'kisa', 'b2b50ce98daf', 123, 131],
    ['FNJD63KB', 'kisa', 'f9a5c49deed4', 120, 128],
    ['FNZ6PKMD', 'kisa', 'b8a441a328ec', 100, 106],
    ['LK259C7F', 'oyunda', '05bcaaa81b0c', 30, 32],
    ['LK259C7F', 'gercekte', 'e17cc76e39b4', 42, 46],
    ['LKAPXC38', 'kisa', '405d8d89149a', 135, 152],
    ['UC280WX8', 'kisa', '5da9a30841e4', 108, 119],
    ['UC280WX8', 'oyunda', '1c84810612c2', 29, 30],
    ['UCFVRK48', 'kisa', '579a65513de1', 121, 131],
  ];
  test('(2d) dokuz balon alanı — TR baytı tablodaki gibi, mühür onay 287', () => {
    const defter = oku('tools/nobet/kaynak-izi-tr-onay.json');
    expect(defter.onaylar['287'].belge).toBe('DENETIM-TR-ONAY-287.md');
    for (const [kod, alan, h, kr, b] of BALON) {
      expect([kod, alan, ...olcu(balon(kod, alan).tr)]).toEqual([kod, alan, h, kr, b]);
      expect(defter.muhur[`${kod}.balon.${alan}`]).toEqual({ sha: h, onay: 287 });
    }
  });

  test('(2d) — balon TR alanlarında «borrow» 0 (vakum: balon TR alanı > 400)', () => {
    let sayi = 0;
    const isabet: string[] = [];
    for (const k of KAYIT) {
      for (const [alan, d] of Object.entries(k.balon ?? {})) {
        if (!d) continue;
        sayi++;
        if (/borrow/i.test(d.tr)) isabet.push(`${k.kod}.${alan}`);
      }
    }
    expect(isabet).toEqual([]);
    expect(sayi).toBeGreaterThan(400);
  });

  test('(7a) paket magaza — EN Store bundles d3379c104c4f 13/13 · TR Mağaza paketleri fe0b13e11916 16/17', () => {
    expect(olcu(oku('src/content/sk/i18n/en/paket.json').magaza)).toEqual(['d3379c104c4f', 13, 13]);
    expect(olcu(oku('src/content/sk/i18n/tr/paket.json').magaza)).toEqual(['fe0b13e11916', 16, 17]);
  });

  test('(9) cekmece sicil — EN PROOF SHELF 20659575d951 11/11 (eski SICIL 437cbbe05d70) · TR SİCİL 7b3e9b46f322 5/7', () => {
    expect(olcu(oku('src/content/sk/i18n/en/cekmece.json').sicil)).toEqual(['20659575d951', 11, 11]);
    expect(olcu(oku('src/content/sk/i18n/tr/cekmece.json').sicil)).toEqual(['7b3e9b46f322', 5, 7]);
  });
});
