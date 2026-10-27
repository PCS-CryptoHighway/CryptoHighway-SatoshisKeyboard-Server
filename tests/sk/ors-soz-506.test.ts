/**
 * Blok 506 · KUYRUK 4 · DERSLER KARAR 16 (tek söz) — ORS adalet kartında «revealed» = «açıklanan»
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Tohumun açıklanması (seed reveal) iki yüzeyde iki sözle söyleniyordu: ⓘ forge zarı (Server `info-tr/forge`, web
 * `forge.json` / `info.json`, iOS `SK/Bilgi`) «açıklanır / açıklanan», ORS adalet kartı (`i18n/tr/ors.json`, iOS
 * aynası) «açığa çıkan / açık atış / açılması». «Açık atış» ayrıca «açık = görünür, gizli değil» diye de okunur.
 * Kart ⓘ'nin sözüne döndü; EN değişmez.
 *
 *   S1 yedi TR satırı yeni baytta, EN aynen
 *   S2 rol: EN değeri seed/roll ile birlikte «reveal» diyen her i18n + ⓘ dizesinin TR'si «açıkla-» der;
 *      TR `ors.json`ta «açığa çık» · «açık atış» · «açılmas» 0
 *   D1 defter: yazan onaylamaz (KARAR 81 c); onay 152 (`DENETIM-TR-ONAY-152-2026-10-27.md`, başka göz) 7/7 ONAY →
 *      yedi satır `index.json › i18n.onaysiz.tr`den çıktı; onaylı bayt sha ile mühürlü (ters kural)
 * Saf test: veritabanı, Redis ve ağ yok.
 */
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';

const SK = path.resolve(__dirname, '../../src/content/sk');
const oku = (p: string) => JSON.parse(fs.readFileSync(path.join(SK, p), 'utf8'));

const TR_506: Record<string, string> = {
  'adalet.bekliyor': 'Doğrula, açıklanan her atışı bu telefonda yeniden hesaplar.',
  'adalet.donus': 'Tohumun açıklanmasına',
  'adalet.hicyok': 'Henüz açıklanan atış yok — tohum atışlarından sonra döner.',
  'adalet.tutmuyor_one': '{{p1}} / {{p2}} açıklanan atış tutuyor ✗',
  'adalet.tutmuyor_other': '{{p1}} / {{p2}} açıklanan atış tutuyor ✗',
  'adalet.tutuyor_one': '{{p1}} / {{p2}} açıklanan atış tutuyor ✓',
  'adalet.tutuyor_other': '{{p1}} / {{p2}} açıklanan atış tutuyor ✓',
};
/** Onay 152 §1: okurun ölçtüğü onaylı bayt (sha256[:12]); TR one = other → çift sha aynı. */
const ONAY_152: Record<string, string> = {
  'adalet.bekliyor': 'ac92da341f03',
  'adalet.donus': 'cca35769566a',
  'adalet.hicyok': 'e0133d0279f6',
  'adalet.tutmuyor_one': 'eb0631c65a97',
  'adalet.tutmuyor_other': 'eb0631c65a97',
  'adalet.tutuyor_one': 'ebe3d1fb671c',
  'adalet.tutuyor_other': 'ebe3d1fb671c',
};
const EN_506: Record<string, string> = {
  'adalet.bekliyor': 'Verify recomputes every revealed roll on this phone.',
  'adalet.donus': 'Seed reveals in',
  'adalet.hicyok': 'No revealed rolls yet — the seed turns after its rolls.',
  'adalet.tutmuyor_one': '{{p1}} of {{p2}} revealed roll matches ✗',
  'adalet.tutmuyor_other': '{{p1}} of {{p2}} revealed rolls match ✗',
  'adalet.tutuyor_one': '{{p1}} of {{p2}} revealed roll matches ✓',
  'adalet.tutuyor_other': '{{p1}} of {{p2}} revealed rolls match ✓',
};

/** Bir JSON değerindeki bütün dizeler (yol › dize). */
function dizeler(v: unknown, yer: string, out: Record<string, string>): Record<string, string> {
  if (typeof v === 'string') out[yer] = v;
  else if (Array.isArray(v)) v.forEach((x, i) => dizeler(x, `${yer}[${i}]`, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) dizeler(x, `${yer}.${k}`, out);
  return out;
}

/** EN dizesi tohum/atış açıklamasını mı söylüyor (paket/kimlik «reveal» = açılış ayrı roldür). */
const tohumAciklamasi = (en: string) => /\breveal/i.test(en) && /\b(seed|rolls?)\b/i.test(en);

describe('Blok 506 · ORS revealed = açıklanan', () => {
  test('S1 yedi TR satırı yeni baytta, EN aynen', () => {
    const tr = oku('i18n/tr/ors.json');
    const en = oku('i18n/en/ors.json');
    for (const k of Object.keys(TR_506)) {
      expect([k, tr[k]]).toEqual([k, TR_506[k]]);
      expect([k, en[k]]).toEqual([k, EN_506[k]]);
    }
  });

  test('S2 rol: seed/roll reveal diyen her EN dizesinin TR\'si «açıkla-»; ors TR\'de eski sözler 0', () => {
    const ciftler: Array<[string, string, string | undefined]> = [];
    for (const f of fs.readdirSync(path.join(SK, 'i18n/en')).filter((f) => f.endsWith('.json')).sort()) {
      const en = oku(`i18n/en/${f}`) as Record<string, string>;
      const trYol = path.join(SK, 'i18n/tr', f);
      const tr = fs.existsSync(trYol) ? (oku(`i18n/tr/${f}`) as Record<string, string>) : {};
      for (const [k, v] of Object.entries(en)) ciftler.push([`i18n/${f}:${k}`, v, tr[k]]);
    }
    for (const f of fs.readdirSync(path.join(SK, 'info')).filter((f) => f.endsWith('.icerik.json')).sort()) {
      const ad = f.replace('.icerik.json', '');
      const en = dizeler(oku(`info/${f}`), ad, {});
      const trYol = path.join(SK, 'info-tr', `${ad}.icerik.tr.json`);
      const tr = fs.existsSync(trYol) ? dizeler(oku(`info-tr/${ad}.icerik.tr.json`), ad, {}) : {};
      for (const [k, v] of Object.entries(en)) ciftler.push([`info/${k}`, v, tr[k]]);
    }
    const kapsam = ciftler.filter(([, en, tr]) => tohumAciklamasi(en) && tr !== undefined);
    // ors 7 + ⓘ forge.dice 3 (nasil[2], nasil[3], prototip); `urun` TR'siz (ⓘ TR'de o alan yok).
    expect(kapsam.length).toBe(10);
    expect(kapsam.filter(([, , tr]) => !/açıkla/i.test(tr ?? '')).map(([k]) => k)).toEqual([]);

    const ors = Object.entries(oku('i18n/tr/ors.json') as Record<string, string>);
    expect(ors.filter(([, v]) => /açığa çık|açık atış|açılmas/i.test(v)).map(([k]) => k)).toEqual([]);
  });

  test('D1 onay 152: yedi satır defterde yok, canlı bayt onaylı baytın sha256[:12]sine eşit', () => {
    const d: string[] = oku('index.json').i18n.onaysiz.tr;
    const tr = oku('i18n/tr/ors.json');
    const sha12 = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 12);
    expect(Object.keys(ONAY_152).sort()).toEqual(Object.keys(TR_506).sort());
    for (const [k, sha] of Object.entries(ONAY_152)) {
      expect(d).not.toContain(`ors:${k}`);
      expect([k, sha12(tr[k])]).toEqual([k, sha]);
    }
  });
});
