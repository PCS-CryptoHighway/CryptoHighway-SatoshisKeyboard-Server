/**
 * SK OY ÖNERİSİ — Reader'ın öneri listesini veritabanına yazar (M3 · S3-B).
 *
 * Öneriler YALNIZ Reader kararıyla yazılır (`M3-MIMARI-NOTU.md` §9 D8):
 * tohumdan öneri üretilmez; liste boşsa oy ekranı "no proposal this week" der.
 * Bu betik listenin YAPISINI taşır; içerik Reader'ındır.
 *
 * Dosya biçimi (JSON dizi):
 *   [{ "topic": "module", "title": "…", "body": "…", "appliedBy": "promise",
 *      "kararRef": "Reader KARARI 2026-10-04 · …", "weekOf": "2026-10-05",
 *      "options": [{ "key": "lfa", "label": "…", "detail": "…" }, …] }]
 *
 * Varsayılan KURU KOŞU: yalnız doğrular ve ne yazacağını basar. Yazmak için
 * `--yaz`. Hangi veritabanına yazacağı ortamdan gelir (`DATABASE_URL`);
 * dev/üretim yazması Reader'ın adımıdır.
 *   npx tsx scripts/sk-oy-onerisi.ts --dosya oneriler.json [--yaz]
 */
import '../src/core/config/env'; // ORTAM İLK (2026-09-27 kuralı)
import fs from 'fs';

import prisma from '../src/core/config/db';
import { oneriYaz, type OneriGirdisi } from '../src/features/sk-efsane/efsane.service';

const KONULAR = new Set(['theme', 'cosmetic', 'module', 'markets']);

function oku(yol: string): OneriGirdisi[] {
  const ham = JSON.parse(fs.readFileSync(yol, 'utf-8')) as unknown;
  if (!Array.isArray(ham)) throw new Error('Dosya bir JSON dizi olmalı');
  return ham.map((x, i) => {
    const o = x as Record<string, unknown>;
    const hata = (m: string) => new Error(`#${i}: ${m}`);
    if (!KONULAR.has(String(o.topic))) throw hata('topic theme|cosmetic|module|markets olmalı');
    if (o.appliedBy !== 'code' && o.appliedBy !== 'promise') throw hata('appliedBy code|promise olmalı');
    if (typeof o.title !== 'string' || !o.title.trim()) throw hata('title boş');
    if (typeof o.kararRef !== 'string' || !o.kararRef.trim()) throw hata('kararRef boş — kaynağı yazılmamış öneri girmez');
    const weekOf = new Date(String(o.weekOf));
    if (Number.isNaN(weekOf.getTime())) throw hata('weekOf tarih değil');
    if (!Array.isArray(o.options) || o.options.length < 2) throw hata('en az iki seçenek');
    return {
      topic: o.topic as OneriGirdisi['topic'],
      title: o.title,
      body: typeof o.body === 'string' ? o.body : undefined,
      appliedBy: o.appliedBy,
      kararRef: o.kararRef,
      weekOf,
      options: (o.options as Array<Record<string, unknown>>).map((s) => ({
        key: String(s.key),
        label: String(s.label),
        detail: String(s.detail),
        by: typeof s.by === 'string' ? s.by : undefined,
      })),
    };
  });
}

async function main() {
  const args = process.argv.slice(2);
  const ix = args.indexOf('--dosya');
  if (ix < 0 || !args[ix + 1]) {
    console.error('kullanım: npx tsx scripts/sk-oy-onerisi.ts --dosya <json> [--yaz]');
    process.exit(2);
  }
  const liste = oku(args[ix + 1]!);
  const yaz = args.includes('--yaz');
  for (const o of liste) {
    console.log(`${yaz ? 'YAZ' : 'KURU'} · ${o.weekOf.toISOString().slice(0, 10)} · ${o.topic} · ${o.title} · ${o.options.length} seçenek · ${o.kararRef}`);
    if (yaz) console.log(`   → ${(await oneriYaz(o)).id}`);
  }
  if (!yaz) console.log('Kuru koşu: hiçbir şey yazılmadı (--yaz ile yazar).');
}

main()
  .catch((e) => {
    console.error(String(e?.message ?? e));
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
