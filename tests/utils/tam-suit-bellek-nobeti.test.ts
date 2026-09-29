/**
 * TAM SÜİT BELLEK NÖBETİ — tam süit TEK KOMUTTA sonuna dek koşar (2026-09-29)
 *
 * ═══ KUSUR ═══════════════════════════════════════════════════════════════
 * `npm run test:full` (`--runInBand`) 553 dosyanın 220–386'sında "JavaScript
 * heap out of memory" ile düştü; `Tests:` satırı hiç basılmadı. Ölçüm
 * (`--logHeapUsage --expose-gc` + heap snapshot, dal sk-tam-suit): her DB
 * süitinin sandbox'ı (~80 MB) GC köküne bağlı kalıyor —
 *   (Global handles) → @prisma/client/runtime/library.js `n=>{r.deref()?.logger(n)}`
 * yani Prisma'nın native QueryEngine'e verdiği log callback'i. `node_modules`
 * içinde; `$disconnect` bırakmıyor.
 *
 * ═══ ONARIM VE ÇİVİSİ ════════════════════════════════════════════════════
 * Heap BÜYÜTÜLMEDİ. `jest.config.js › workerIdleMemoryLimit` süiti tek işçi
 * süreçte koşturur ve eşiği aşan işçiyi yeniler; sızan sandbox'lar süreçle
 * atılır. Bu nöbet onarımın geri alınamayacağını çiviler:
 *  Y1 · tam süit koşan her komut `--runInBand`/`-i` TAŞIMAZ (taşırsa jest
 *       `workerIdleMemoryLimit`i YOK SAYAR ve sızıntı geri gelir).
 *  Y2 · `workerIdleMemoryLimit` tanımlı ve komutun `--max-old-space-size`
 *       tavanının ALTINDA (üstündeyse yenileme OOM'dan sonra gelirdi).
 *  Y3 · `maxWorkers` 1 — paylaşılan test DB'si sırayla koşar (yenileme
 *       paralellik değildir).
 */
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '../..');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const jestAyari = require('../../jest.config.js') as { workerIdleMemoryLimit?: string | number; maxWorkers?: number };
const betikler = (JSON.parse(fs.readFileSync(path.join(KOK, 'package.json'), 'utf8')) as { scripts: Record<string, string> }).scripts;
const kapi = fs.readFileSync(path.join(KOK, 'scripts/test-gate.sh'), 'utf8');

/** Tam süiti koşan komutlar: npm betikleri + prod test kapısının jest satırı. */
const TAM_SUIT: Record<string, string> = {
  'test:full': betikler['test:full'],
  'test:shuffle': betikler['test:shuffle'],
  'test:coverage': betikler['test:coverage'],
  'scripts/test-gate.sh': (kapi.match(/node --max-old-space-size="\$HEAP_TAVAN" \.\/node_modules\/jest\/bin\/jest\.js[^\n]*\\\n[^\n]*/) ?? [''])[0],
};

/** jest-config'in bellek dizesi okuması (`3GB` = 3e9; `GiB` 1024 tabanlı). */
function bayta(d: string | number): number {
  if (typeof d === 'number') return d;
  const m = /^(\d+(?:\.\d+)?)\s*(b|kb|kib|mb|mib|gb|gib)?$/i.exec(d.trim());
  if (!m) return NaN;
  const c: Record<string, number> = { b: 1, kb: 1e3, kib: 1024, mb: 1e6, mib: 1024 ** 2, gb: 1e9, gib: 1024 ** 3 };
  return Number(m[1]) * c[(m[2] ?? 'b').toLowerCase()];
}

describe('tam süit bellek nöbeti', () => {
  it('VAKUM: dört komut da bulundu ve jest koşuyor', () => {
    for (const [ad, komut] of Object.entries(TAM_SUIT)) {
      expect({ ad, jest: /jest\/bin\/jest\.js/.test(komut ?? '') }).toEqual({ ad, jest: true });
    }
  });

  it('🔴 Y1 · tam süit komutu --runInBand / -i TAŞIMAZ', () => {
    const tasiyan = Object.entries(TAM_SUIT)
      .filter(([, komut]) => /(^|\s)(--runInBand|-i)(\s|$)/.test(komut))
      .map(([ad]) => ad);
    expect(tasiyan).toEqual([]);
  });

  it('🔴 Y2 · workerIdleMemoryLimit tanımlı ve heap tavanının altında', () => {
    expect(jestAyari.workerIdleMemoryLimit).toBeDefined();
    const esik = bayta(jestAyari.workerIdleMemoryLimit!);
    expect(Number.isFinite(esik)).toBe(true);
    for (const ad of ['test:full', 'test:shuffle', 'test:coverage']) {
      const mb = Number((/--max-old-space-size=(\d+)/.exec(TAM_SUIT[ad]) ?? [])[1]);
      expect({ ad, altinda: esik < mb * 1024 * 1024 }).toEqual({ ad, altinda: true });
    }
  });

  it('🔴 Y3 · maxWorkers 1 (paylaşılan DB sırayla)', () => {
    expect(jestAyari.maxWorkers).toBe(1);
  });

  it('KONTROL: dedektör --runInBand ve -i yi GERÇEKTEN görür, benzer bayrağı görmez', () => {
    const re = /(^|\s)(--runInBand|-i)(\s|$)/;
    expect(re.test('node jest.js --runInBand --verbose=false')).toBe(true);
    expect(re.test('node jest.js -i')).toBe(true);
    expect(re.test('node jest.js --inspect-brk --verbose=false')).toBe(false);
    expect(bayta('3GB')).toBe(3e9);
    expect(bayta('512MiB')).toBe(512 * 1024 ** 2);
  });
});
