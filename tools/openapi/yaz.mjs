#!/usr/bin/env node
/* global process, console */
// tools/openapi/yaz.mjs — Swagger sözleşmesini dosyaya yazar (S-A1, ANDROID-MIMARI-NOTU §4).
//
// Kaynak TEK: `src/core/config/swagger.ts` › `options` (çalışma anında /api-docs'u
// besleyen ayarın kendisi). Burada ikinci bir tanım yazılmaz; yalnız
// `failOnErrors: true` eklenir → bozuk bir `@openapi` YAML bloğu sessizce
// düşmez, betik kırmızı çıkar (drift = derleme hatası).
//
// Çıktı üretilir, commit'lenmez (`tools/openapi/.gitignore`). Tüketici: RN
// `openapi-typescript` tip üretimi (A-1).
//
// Kullanım:
//   npm run openapi                          → tools/openapi/openapi.json
//   node tools/openapi/yaz.mjs --cikti <yol> → başka yere
//   node tools/openapi/yaz.mjs --ozet-json   → yalnız özet (stdout, JSON; test için)
import { register } from 'tsx/cjs/api';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
// swagger-jsdoc `apis` kalıpları cwd'ye göredir (`./src/features/**/*.ts`).
process.chdir(KOK);

const argv = process.argv.slice(2);
const ciktiIndex = argv.indexOf('--cikti');
const cikti = path.resolve(
  KOK,
  ciktiIndex >= 0 && argv[ciktiIndex + 1] ? argv[ciktiIndex + 1] : 'tools/openapi/openapi.json',
);
const yalnizOzet = argv.includes('--ozet-json');

// Repo CommonJS (tsconfig `module: commonjs`); swagger.ts tsx'in CJS kancasıyla yüklenir.
register();
const gerek = createRequire(path.join(KOK, 'package.json'));
const { options } = gerek('./src/core/config/swagger.ts');
const swaggerJsdoc = gerek('swagger-jsdoc');

let spec;
try {
  spec = swaggerJsdoc({ ...options, failOnErrors: true });
} catch (hata) {
  console.error('[openapi] ✗ bir @openapi bloğu okunamadı — spec yazılmadı.\n');
  console.error(String(hata?.message ?? hata));
  process.exit(1);
}

// Kaynaktaki bloklar ve operasyonlar — swagger-jsdoc'un kendi ayrıştırıcısıyla
// (aynı dosya kalıbı, aynı `yaml`/`doctrine`). Spec'teki operasyon sayısı bununla
// eşleşmezse iki blok aynı yol+metodu yazıyor demektir: biri sessizce ezilir.
const jsdocGerek = createRequire(gerek.resolve('swagger-jsdoc'));
const { extractAnnotations } = jsdocGerek('./src/utils');
const doctrine = jsdocGerek('doctrine');
const YAML = jsdocGerek('yaml');
const METOTLAR = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];

const dosyalar = options.apis.flatMap((kalip) => fs.globSync(kalip)).sort();
let blok = 0;
let blokluDosya = 0;
const kaynakOperasyon = new Map(); // "get /sk/time" → dosya
const cakisan = [];
for (const dosya of dosyalar) {
  const onceki = blok;
  for (const yorum of extractAnnotations(dosya, 'utf-8').jsdoc) {
    for (const etiket of doctrine.parse(yorum, { unwrap: true }).tags) {
      if (etiket.title !== 'openapi') continue;
      blok += 1;
      const govde = YAML.parse(etiket.description) ?? {};
      for (const [yol, tanim] of Object.entries(govde)) {
        if (!yol.startsWith('/')) continue;
        for (const metot of Object.keys(tanim ?? {}).filter((m) => METOTLAR.includes(m))) {
          const anahtar = `${metot.toUpperCase()} ${yol}`;
          if (kaynakOperasyon.has(anahtar)) cakisan.push(`${anahtar} (${kaynakOperasyon.get(anahtar)} ↔ ${dosya})`);
          else kaynakOperasyon.set(anahtar, dosya);
        }
      }
    }
  }
  if (blok > onceki) blokluDosya += 1;
}

const yollar = Object.keys(spec.paths ?? {}).sort();
const operasyon = yollar.reduce(
  (toplam, yol) => toplam + Object.keys(spec.paths[yol]).filter((m) => METOTLAR.includes(m)).length,
  0,
);
const ozet = {
  dosya: blokluDosya,
  blok,
  yol: yollar.length,
  operasyon,
  sema: Object.keys(spec.components?.schemas ?? {}).length,
};

if (cakisan.length || operasyon !== kaynakOperasyon.size) {
  console.error(
    `[openapi] ✗ kaynakta ${kaynakOperasyon.size} operasyon, spec'te ${operasyon} — spec yazılmadı.\n` +
      cakisan.map((c) => `  aynı yol+metot iki blokta: ${c}`).join('\n'),
  );
  process.exit(1);
}

if (yalnizOzet) {
  process.stdout.write(`${JSON.stringify({ ...ozet, yollar })}\n`);
  process.exit(0);
}

fs.mkdirSync(path.dirname(cikti), { recursive: true });
fs.writeFileSync(cikti, `${JSON.stringify(spec, null, 2)}\n`);
console.log(
  `[openapi] ✓ ${path.relative(KOK, cikti)} · ${ozet.blok} @openapi blok (${ozet.dosya} dosya) → ` +
    `${ozet.yol} yol · ${ozet.operasyon} operasyon · ${ozet.sema} şema`,
);
