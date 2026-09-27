/**
 * Giriş noktası ortam kapısı: `.env` her süreçte İLK yüklenir (2026-09-27)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * ═══ ÖLÇÜLEN (DENETIM-WORKER-ENV-2026-09-27 §B) ══════════════════════════
 * `src/server.ts:1` `import './core/config/env'` taşıyordu; `workers/run-worker.ts`
 * hiç taşımadı. Worker sürecinde `REDIS_URL` boş kaldı, `redis.ts:5`
 * localhost:6379'a düştü: 26 Eylül'e kadar başka hattın Redis'inde "çalışır"
 * göründü, 27'de bootstrap 4/4 başarısız. Prisma kurtarmaz: üretilen istemci
 * `relativeEnvPaths.rootEnvPath: null` → `@prisma/client` çalışma zamanında
 * `.env` okumaz (ölçüldü: `node -e "require('@prisma/client')"` sonrası
 * `process.env.DATABASE_URL` undefined). Kabuk ortamında da yoktu.
 *
 * ═══ NE ÇİVİLER ══════════════════════════════════════════════════════════
 *  G1 — package.json'daki her `dev:*` / `start:*` süreç betiğinin dosyası
 *       (`dist/x.js` → `src/x.ts`) ilk yorum-dışı import olarak ortam
 *       yükleyiciyi taşır.
 *  G2 — `scripts/` ve `src/scripts/` altında `core/config/redis`i doğrudan
 *       import eden her betik (süreç olarak koşar) ortam yükleyiciyle başlar.
 *       Redis'i olmayan DB betikleri kapsam dışı: Prisma bağlantısı tembeldir,
 *       bu kapının ölçtüğü kusur Redis'in modül yüklenirken URL okumasıdır.
 *  G3 — `core/config/env.ts` logger'ı `dotenv.config`tan SONRA yükler; import
 *       olarak taşısaydı hoisting yüzünden logger `.env`deki `LOG_LEVEL`i
 *       göremezdi.
 *
 * Kabul edilen yükleyiciler: `core/config/env` (asıl) ve `src/scripts/_bootstrap`
 * (aynı `.env` dosyası, 2026-06-12'den kalan CLI deseni). Test DB/Redis istemez.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

const KOK = join(__dirname, '../..');
const YUKLEYICI = /^import '[./]+(?:src\/)?(?:core\/config\/env|scripts\/_bootstrap|_bootstrap)';/;

/** Yorumları ve boş satırları atlayıp ilk anlamlı satırı döner (shebang dâhil atlanır). */
function ilkAnlamliSatir(kod: string): string {
  let blokIcinde = false;
  for (const ham of kod.split('\n')) {
    let satir = ham.trim();
    if (blokIcinde) {
      const kapanis = satir.indexOf('*/');
      if (kapanis === -1) continue;
      blokIcinde = false;
      satir = satir.slice(kapanis + 2).trim();
    }
    while (satir.startsWith('/*')) {
      const kapanis = satir.indexOf('*/', 2);
      if (kapanis === -1) {
        blokIcinde = true;
        satir = '';
        break;
      }
      satir = satir.slice(kapanis + 2).trim();
    }
    if (satir === '' || satir.startsWith('//') || satir.startsWith('#!')) continue;
    return satir;
  }
  return '';
}

function ilkImport(dosya: string): string {
  return ilkAnlamliSatir(readFileSync(dosya, 'utf8'));
}

function tsDosyalari(kok: string): string[] {
  if (!existsSync(kok)) return [];
  const out: string[] = [];
  for (const ad of readdirSync(kok)) {
    const yol = join(kok, ad);
    if (statSync(yol).isDirectory()) {
      if (ad === '_bayat' || ad === 'lib') continue;
      out.push(...tsDosyalari(yol));
    } else if (ad.endsWith('.ts')) out.push(yol);
  }
  return out;
}

describe('Giriş noktası ortam kapısı', () => {
  it('G0 — yorum atlayıcı: blok, satır ve shebang yorumlarından sonra ilk import', () => {
    expect(ilkAnlamliSatir("#!/usr/bin/env tsx\n/**\n * a\n */\n// b\n\nimport x from 'y';")).toBe("import x from 'y';");
    expect(ilkAnlamliSatir("/* tek satır */ import x from 'y';")).toBe("import x from 'y';");
    expect(ilkAnlamliSatir("const a = 1;\nimport x from 'y';")).toBe('const a = 1;');
  });

  it('G1 — package.json dev:* / start:* süreçleri ortam yükleyiciyle başlar', () => {
    const pkg = JSON.parse(readFileSync(join(KOK, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    const girisler: string[] = [];
    for (const [ad, komut] of Object.entries(pkg.scripts)) {
      if (!/^(dev|start):/.test(ad)) continue;
      const m = komut.match(/\b(src|dist)\/([\w./-]+)\.(ts|js)\b/);
      if (!m) continue; // concurrently sarmalayıcıları (dev, start) dosya taşımaz
      girisler.push(`src/${m[2]}.ts`);
    }
    // İki uzun ömürlü süreç: API ve worker. Yeni bir süreç eklenirse liste büyür, kapı onu da ölçer.
    expect(new Set(girisler)).toEqual(new Set(['src/server.ts', 'src/workers/run-worker.ts']));
    const ihlal = girisler.filter((g) => !YUKLEYICI.test(ilkImport(join(KOK, g)))).map((g) => `${g}: ${ilkImport(join(KOK, g))}`);
    expect(ihlal).toEqual([]);
  });

  it('G2 — core/config/redis import eden her betik ortam yükleyiciyle başlar', () => {
    const REDIS = /from '(?:\.\.\/)+(?:src\/)?core\/config\/redis'/;
    const betikler = [...tsDosyalari(join(KOK, 'scripts')), ...tsDosyalari(join(KOK, 'src/scripts'))];
    const redisli = betikler.filter((d) => REDIS.test(readFileSync(d, 'utf8')));
    // Ölçülen küme (2026-09-27): 4 kök betik + 2 src/scripts. Azalırsa kapı yalanlanmış olabilir.
    expect(redisli.length).toBeGreaterThanOrEqual(6);
    const ihlal = redisli
      .filter((d) => !YUKLEYICI.test(ilkImport(d)))
      .map((d) => `${relative(KOK, d)}: ${ilkImport(d)}`);
    expect(ihlal).toEqual([]);
  });

  it('G3 — env.ts: dotenv.config logger yüklenmeden ÖNCE koşar', () => {
    const kod = readFileSync(join(KOK, 'src/core/config/env.ts'), 'utf8');
    expect(kod).not.toMatch(/^import .* from '\.\/logger';/m);
    const yukle = kod.indexOf('dotenv.config(');
    const logger = kod.indexOf("require('./logger')");
    expect(yukle).toBeGreaterThan(-1);
    expect(logger).toBeGreaterThan(yukle);
  });
});
