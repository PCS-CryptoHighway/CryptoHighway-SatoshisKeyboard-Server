/**
 * Blok 481 · DERSLER KARAR 57 eki (onay 118 §B · onay 120 Y-1) — paket ekranında roll = «atış», dice = «zar»
 * ══════════════════════════════════════════════════════════════════════════
 *
 * `paket.json` TR'de EN «roll / rolls» üç satırda «zar» (nesne sözü) diye kalmıştı: `alt` «doğrulanabilir zar»,
 * `defterBos` «Açılışların zarı …», `defterBosKapi` «Zar nasıl doğrulanır ›». Zar nesnedir; atılan sayı ve açılışın
 * sonucu atıştır. EN değişmez.
 *
 *   Z1 üç TR satırı yeni baytta, EN aynen
 *   Z2 rol: EN `paket.json`ta «dice» yok → TR `paket.json`ta «zar» 0
 *   D1 defter: yazan onaylamaz (KARAR 81 c); onay 124 (`DENETIM-TR-ONAY-124-SERVER-WEB-481-ZAR-2026-10-26.md`, başka göz)
 *      9/9 ONAY → üç satır `index.json › i18n.onaysiz.tr`den çıktı; onaylı bayt sha ile mühürlü (ters kural)
 * Saf test: veritabanı, Redis ve ağ yok.
 */
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';

const SK = path.resolve(__dirname, '../../src/content/sk');
const oku = (p: string) => JSON.parse(fs.readFileSync(path.join(SK, p), 'utf8'));

const TR_481: Record<string, string> = {
  alt: 'Açık oranlar, doğrulanabilir atışlar, açılışta %85 geri.',
  defterBos: "Açılışların atışı ve nonce'uyla burada görünür.",
  defterBosKapi: 'Atışlar nasıl doğrulanır ›',
};
/** Onay 124 §A: okurun ölçtüğü onaylı bayt (sha256[:12]). */
const ONAY_124: Record<string, string> = { alt: '1066cf9210ef', defterBos: 'ccd2425ca9ec', defterBosKapi: '2551d672d4b3' };
const EN_481: Record<string, string> = {
  alt: 'Public odds, verifiable rolls, 85% back at opening.',
  defterBos: 'Your openings appear here with their roll and nonce.',
  defterBosKapi: 'How rolls are checked ›',
};

describe('Blok 481 · paket roll = atış', () => {
  test('Z1 üç TR satırı yeni baytta, EN aynen', () => {
    const tr = oku('i18n/tr/paket.json');
    const en = oku('i18n/en/paket.json');
    for (const k of Object.keys(TR_481)) {
      expect(tr[k]).toBe(TR_481[k]);
      expect(en[k]).toBe(EN_481[k]);
    }
  });

  test('Z2 EN paket.json «dice» anmıyor → TR paket.json «zar» 0', () => {
    const en = Object.values(oku('i18n/en/paket.json')) as string[];
    expect(en.filter((v) => /\bdice\b/i.test(v))).toEqual([]);
    const tr = Object.entries(oku('i18n/tr/paket.json') as Record<string, string>);
    expect(tr.filter(([, v]) => /(^|[^a-zçğıöşü])zar/i.test(v)).map(([k]) => k)).toEqual([]);
  });

  test('D1 onay 124: üç satır defterde yok, canlı bayt onaylı baytın sha256[:12]sine eşit', () => {
    const d: string[] = oku('index.json').i18n.onaysiz.tr;
    const tr = oku('i18n/tr/paket.json');
    const sha12 = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 12);
    for (const [k, sha] of Object.entries(ONAY_124)) {
      expect(d).not.toContain(`paket:${k}`);
      expect([k, sha12(tr[k])]).toEqual([k, sha]);
    }
  });
});
