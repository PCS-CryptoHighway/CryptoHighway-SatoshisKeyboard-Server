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
 */
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '../..');
const oku = (y: string) => JSON.parse(fs.readFileSync(path.join(KOK, y), 'utf8'));
const sha = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 12);
const olcu = (s: string) => [sha(s), [...s].length, Buffer.byteLength(s, 'utf8')];
const ios = (s: string) => s.replace(/\{\{p1\}\}/g, '%@');

const EN_T = oku('src/content/sk/i18n/en/terminal.json');
const TR_T = oku('src/content/sk/i18n/tr/terminal.json');

describe('Onay 287 · Server içerik baytları', () => {
  test('(1a) karne.ucret — EN Costs b88fc5fc4765 · TR Maliyetler 5f1b714a4b43 10/10', () => {
    expect(olcu(EN_T['karne.ucret'])).toEqual(['b88fc5fc4765', 5, 5]);
    expect(olcu(TR_T['karne.ucret'])).toEqual(['5f1b714a4b43', 10, 10]);
  });

  test('(1b) poz.odenen — EN costs paid ca4209254185 · TR ödenen maliyet a58b7e51f028 14/15', () => {
    expect(olcu(EN_T['poz.odenen'])).toEqual(['ca4209254185', 10, 10]);
    expect(olcu(TR_T['poz.odenen'])).toEqual(['a58b7e51f028', 14, 15]);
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
    expect(olcu(EN_T['poz.odunc'])).toEqual(['3886a2b95973', 13, 13]);
    expect(olcu(TR_T['poz.odunc'])).toEqual(['9529a8a17edd', 9, 10]);
  });

  test('(2c) k.toplamDipnot — TR 0e15d9373ec8 121/134 (iOS biçimi bf8501c45da6 117/130); EN değişmez', () => {
    expect(olcu(TR_T['k.toplamDipnot'])).toEqual(['0e15d9373ec8', 121, 134]);
    expect(olcu(ios(TR_T['k.toplamDipnot']))).toEqual(['bf8501c45da6', 117, 130]);
  });

  test('(2) — maliyet kalemi «ödünç» terminal TR kataloğunda 0', () => {
    expect(Object.entries(TR_T as Record<string, string>).filter(([, v]) => /ödünç/i.test(v))).toEqual([]);
  });
});
