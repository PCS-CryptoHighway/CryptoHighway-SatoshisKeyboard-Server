/**
 * TR DENETİMİ — bir ⓘ grubunun TR'si onaylanmadan önceki makine ölçümü
 * ══════════════════════════════════════════════════════════════════════════
 *
 * 2026-09-28 TR denetiminin (DURUM › "(b) TR denetimi") makine katı, betik
 * olarak. Yazan kendini onaylamaz: bu betik AYRI bir denetim turunda koşar,
 * çıktısı DURUM'a yazılır; okuma katı (EN–TR yan yana) elle yapılır.
 *
 * Kullanım:
 *   node tools/sk-icerik/tr-denetim.mjs terminal          # tek grup
 *   node tools/sk-icerik/tr-denetim.mjs terminal --yan    # + yan yana döküm (okuma katı)
 *
 * Ölçütler (hepsi 0 olmalı; 4 ve 5 yalnız adaydır, okunarak kapanır):
 *   1 sayı kayması — dize dize sayı çoklukümesi, TR biçimi normalleştirilerek
 *     (1.000 ↔ 1,000 · 0,25 ↔ 0.25 · 1.0x ↔ 1.0x)
 *   2 tasarım işareti — "Design, not in the game yet:" ↔ "Tasarım, henüz oyunda değil:"
 *   3 yapı — sayfa/alan/dizi boyu birebir
 *   4 çevrilmemiş dize — EN ile aynı TR dizesi (aday; özel ad/rol terimi olabilir)
 *   5 olumsuzluk kaybı — EN olumsuz, TR'de olumsuzluk izi yok (aday)
 *
 * Saf betik: yalnız katalog dosyalarını okur, hiçbir şey yazmaz.
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const KOK = resolve(dirname(fileURLToPath(import.meta.url)), '../../src/content/sk');
const grup = process.argv[2];
const yan = process.argv.includes('--yan');
if (!grup) {
  console.error('kullanım: node tools/sk-icerik/tr-denetim.mjs <grup> [--yan]');
  process.exit(2);
}

const oku = (y) => JSON.parse(readFileSync(join(KOK, y), 'utf8')).sayfalar;
const EN = oku(`info/${grup}.icerik.json`);
const TR = oku(`info-tr/${grup}.icerik.tr.json`);
const ALANLAR = ['baslik', 'nedir', 'nasil', 'prototip', 'dengeler'];

/** (kimlik, dize) çiftleri; yapı farkı ayrıca sayılır. */
function ciftler() {
  const out = [];
  const yapi = [];
  for (const k of Object.keys(EN)) {
    if (!TR[k]) { yapi.push(`${k} (TR'de yok)`); continue; }
    for (const a of ALANLAR) {
      const e = EN[k][a];
      const t = TR[k][a];
      if (e == null && t == null) continue;
      if ((e == null) !== (t == null)) { yapi.push(`${k}.${a}`); continue; }
      if (Array.isArray(e)) {
        if (!Array.isArray(t) || t.length !== e.length) { yapi.push(`${k}.${a} (dizi boyu)`); continue; }
        e.forEach((x, i) => out.push([`${k}.${a}[${i}]`, x, t[i]]));
      } else out.push([`${k}.${a}`, e, t]);
    }
  }
  for (const k of Object.keys(TR)) if (!EN[k]) yapi.push(`${k} (EN'de yok)`);
  return { out, yapi };
}

const enSayilari = (s) =>
  [...s.matchAll(/\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g)].map((m) => Number(m[0].replace(/,/g, '')));
const trSayilari = (s) =>
  [...s.matchAll(/\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+,\d+|\d+(?:\.\d+)?/g)].map((m) => {
    const x = m[0];
    if (/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(x)) return Number(x.replace(/\./g, '').replace(',', '.'));
    return Number(x.replace(',', '.'));
  });
const esit = (a, b) => JSON.stringify([...a].sort((x, y) => x - y)) === JSON.stringify([...b].sort((x, y) => x - y));

const EN_OLUMSUZ = /n[’']t\b|\bnot\b|\bno\b|\bnever\b|\bnothing\b|\bnone\b|\bwithout\b/i;
const TR_OLUMSUZ = /değil|yok|asla|hiç|olmadan|m[ae]z|m[ae]dan|m[ae]yen|ma[sy]|me[sy]|mıyor|miyor|muyor|müyor|m[ae]d[ıi]|reddedilir/i;

const { out, yapi } = ciftler();
const sayi = out.filter(([, e, t]) => !esit(enSayilari(e), trSayilari(t))).map(([id, e, t]) => ({ id, en: enSayilari(e), tr: trSayilari(t) }));
const isaret = out
  .filter(([, e, t]) => (e.match(/Design, not in the game yet:/g) ?? []).length !== (t.match(/Tasarım, henüz oyunda değil:/g) ?? []).length)
  .map(([id]) => id);
const ayni = out.filter(([, e, t]) => e === t).map(([id, e]) => `${id} “${e}”`);
const olumsuz = out.filter(([, e, t]) => EN_OLUMSUZ.test(e) && !TR_OLUMSUZ.test(t)).map(([id]) => id);

console.log(JSON.stringify({ grup, sayfa: Object.keys(EN).length, dize: out.length, yapi, sayiKaymasi: sayi, tasarimIsareti: isaret, ayniDize: ayni, olumsuzlukAdayi: olumsuz }, null, 1));

if (yan)
  for (const [id, e, t] of out) console.log(`\n${id}\n  EN ${e}\n  TR ${t}`);

process.exit(yapi.length || sayi.length || isaret.length ? 1 : 0);
