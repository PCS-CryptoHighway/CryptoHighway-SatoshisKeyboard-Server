/**
 * ⓘ TR ONAY DEFTERİ — `src/content/sk/info-tr-onay.json` (Blok 241 eki, 2026-10-15)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * DERSLER KARAR 81'in ⓘ uzantısı (orkestra KARARI): i18n'deki `i18n.onaysiz.tr`
 * gibi, ⓘ TR alanlarının da kalıcı onay defteri olur. Alan yolu
 * `katalog:anahtar.alan[indeks]` (ör. `bar:bar.trial.prototip`,
 * `lfa:lfa.focus.nasil[1]`).
 *
 *   onaysiz.tr — yazılmış, başka göz okumamış TR alanları. Onay = satırı
 *                listeden ÇIKARMAK (okuyan yapar, yazan değil).
 *   muhur.tr   — her TR ⓘ alanının sha256 özeti (ilk 12 hane). Değer değişince
 *                tutmaz; nöbet `tests/sk/info-tr-onay-defteri.test.ts` kırmızı.
 *
 * Kullanım:
 *   node tools/sk-icerik/info-tr-onay.mjs --denetle   # yazmaz; fark varsa rc 1
 *   node tools/sk-icerik/info-tr-onay.mjs --yaz       # TR yazan koşar: değişen ya
 *        da yeni alanın mührü yenilenir VE alan onaysiz.tr'ye girer; silinen alan
 *        iki listeden de çıkar. Onaylı bir satırı listeden çıkarmaz.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TR_DIR = path.join(KOK, 'src/content/sk/info-tr');
const DEFTER = path.join(KOK, 'src/content/sk/info-tr-onay.json');
const ALANLAR = ['baslik', 'nedir', 'nasil', 'prototip', 'dengeler'];

const muhur = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 12);

function katalog() {
  const m = new Map();
  for (const f of fs.readdirSync(TR_DIR).filter((x) => x.endsWith('.icerik.tr.json')).sort()) {
    const g = f.replace('.icerik.tr.json', '');
    const { sayfalar } = JSON.parse(fs.readFileSync(path.join(TR_DIR, f), 'utf8'));
    for (const [k, s] of Object.entries(sayfalar)) {
      for (const a of ALANLAR) {
        const v = s[a];
        if (typeof v === 'string') m.set(`${g}:${k}.${a}`, v);
        else if (Array.isArray(v)) v.forEach((x, i) => m.set(`${g}:${k}.${a}[${i}]`, String(x)));
      }
    }
  }
  return m;
}

const BOS = {
  aciklama:
    'ⓘ TR onay defteri (DERSLER KARAR 81 ⓘ uzantısı). onaysiz.tr: okunmamış TR alanları; onay = listeden çıkarmak. ' +
    'muhur.tr: her alanın sha256 ilk 12 hanesi. TR yazan `node tools/sk-icerik/info-tr-onay.mjs --yaz` koşar.',
  bicim: 'katalog:anahtar.alan[indeks]',
  onaysiz: { tr: [] },
  muhur: { tr: {} },
};

const mod = process.argv.includes('--yaz') ? 'yaz' : 'denetle';
const d = fs.existsSync(DEFTER) ? JSON.parse(fs.readFileSync(DEFTER, 'utf8')) : structuredClone(BOS);
const k = katalog();
const eski = d.muhur.tr;
const degisen = [...k].filter(([y, v]) => eski[y] !== muhur(v)).map(([y]) => y);
const silinen = Object.keys(eski).filter((y) => !k.has(y));
const yetim = d.onaysiz.tr.filter((y) => !k.has(y));

if (mod === 'denetle') {
  const sorun = degisen.length + silinen.length + yetim.length;
  console.log(JSON.stringify({ alan: k.size, onaysiz: d.onaysiz.tr.length, degisen, silinen, yetim }));
  process.exit(sorun === 0 ? 0 : 1);
}

const ilkKurulum = Object.keys(eski).length === 0;
const muhurYeni = {};
for (const [y, v] of [...k].sort(([a], [b]) => a.localeCompare(b))) muhurYeni[y] = muhur(v);
// İlk kurulumda bütün katalog "onaylı taban" sayılır (index.json tr.durum = onayli); sonra her değişen alan deftere girer.
const ekle = ilkKurulum ? [] : degisen;
const liste = [...new Set([...d.onaysiz.tr.filter((y) => k.has(y)), ...ekle])].sort();
const yeni = { ...BOS, ...d, onaysiz: { tr: liste }, muhur: { tr: muhurYeni } };
fs.writeFileSync(DEFTER, JSON.stringify(yeni, null, 1) + '\n');
console.log(JSON.stringify({ alan: k.size, onaysiz: liste.length, eklenen: ekle, silinen }));
