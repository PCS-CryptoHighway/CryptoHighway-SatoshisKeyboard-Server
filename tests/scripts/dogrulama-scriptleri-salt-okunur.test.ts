/**
 * DOĞRULAMA SCRIPT'LERİ SALT-OKUR MUDUR? — nöbet (2026-08-22)
 *
 * NEDEN VAR: `scripts/` altında adında "verify" / "audit" geçen dosyalar
 * okunduğunda salt-okur SANILIR. Ölçüldü, değillerdi:
 *   • scripts/verify-rewards.ts  → 10 yazma çağrısı, korkuluk YOK
 *   • scripts/verify-signup.ts   → 1 yazma çağrısı (kendi sonda hesabını
 *     siler), korkuluk YOK — dosyada `process.argv` vardı ama sembolü
 *     `argValue(flag)`, yalnız bayrak DEĞERİNİ okuyan yardımcı.
 *   • scripts/audit-storefront-integrity.ts → 2 yazma çağrısı, korkuluk VAR
 *     (`const APPLY = process.argv.includes('--apply')`). Desen depoda
 *     ZATEN vardı, iki script'e uygulanmamıştı.
 *
 * NÖBET İKİ KATMANDIR — ikisi de gerekli:
 *   (1) KAYNAK TARAMASI: yazma çağrısı taşıyan HER `verify-` / `audit-` dosyada
 *       `--apply`/`--execute` korkuluk deseni aranır. Yeni bir script
 *       korkuluksuz doğarsa burada kırmızı yanar.
 *   (2) DAVRANIŞ KAPISI: script GERÇEKTEN koşturulur (tsx), Prisma bir
 *       preload ile sahte istemciye çevrilir ve yazma çağrıları SAYILIR.
 *       Kaynak taraması "kelime var mı" der; davranış kapısı "kapı gerçekten
 *       kapanıyor mu" der. Yalnız (1) olsaydı, korkuluğu yazıp yanlış yere
 *       koymak nöbeti yeşil bırakırdı.
 *
 * VAKUM KORUMASI (bkz. [[feedback-vakum-basari]]): boş liste üstünde koşan
 * bir nöbet de yeşil yanar. Bu yüzden tarayıcı İKİ SAYI basar — "taranan"
 * ve "yazma taşıyan" — ve ikisinden biri 0 ise DÜŞER. Ayrıca tarayıcı
 * çift taraflı sınanır: bilinen bir POZİTİF (audit-storefront-integrity.ts,
 * gerçekten yazar) ve bilinen bir NEGATİF (audit-underwater-positions.core.ts,
 * gerçekten salt-okur) dosya üzerinde doğrulanır. Tek taraflı bir sınama
 * "her şeye evet diyen" bozuk bir regex'i yakalayamazdı.
 *
 * DAVRANIŞ KAPISI HER İKİ YÖNÜ DE İDDİA EDER: yalnız "engelledi mi"
 * sorulsaydı, her koşumu kesen bir korkuluk (ör. `process.exit(1)` en başta)
 * da yeşil yanardı. Bu yüzden "izin verilen" hâl de ayrıca sınanır.
 */

import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const SCRIPTS_DIR = path.join(REPO_ROOT, 'scripts');
const TSX_BIN = path.join(REPO_ROOT, 'node_modules', '.bin', 'tsx');

/** Adı doğrulama/denetim vaat eden script'ler. */
const SCRIPT_NAME = /^(?:verify|audit)-.*\.ts$/;

/**
 * Prisma YAZMA çağrısı. Bu bir TABANDIR, tavan değil: `$executeRaw`,
 * `$transaction` içindeki dolaylı yazmalar veya farklı isimli bir istemci
 * değişkeni buraya düşmez. Yeni bir kaçak biçim görülürse desen genişletilir;
 * daraltılmaz.
 */
const writeCallPattern = () =>
  /\b(?:prisma|tx|trx|db|client)\.[A-Za-z_$][\w$]*\.(?:create|createMany|update|updateMany|upsert|delete|deleteMany)\s*\(/g;

/** `const APPLY = process.argv.includes('--apply')` — korkuluğun DOĞUM yeri. */
const guardDeclPattern = () =>
  /const\s+([A-Za-z_$][\w$]*)\s*=\s*process\.argv\.includes\(\s*['"]--(?:apply|execute)['"]\s*\)/;

type Scanned = { name: string; source: string; writes: number };

function scanScripts(): Scanned[] {
  return fs
    .readdirSync(SCRIPTS_DIR)
    .filter(name => SCRIPT_NAME.test(name))
    .sort()
    .map(name => {
      const source = fs.readFileSync(path.join(SCRIPTS_DIR, name), 'utf8');
      return { name, source, writes: (source.match(writeCallPattern()) ?? []).length };
    });
}

/** Korkuluk VAR mı: bayrak yakalanmış VE olumsuz dalında kullanılmış mı? */
function guardVerdict(source: string): { ok: boolean; detail: string } {
  const decl = guardDeclPattern().exec(source);
  if (!decl) return { ok: false, detail: "process.argv.includes('--apply'|'--execute') YOK" };
  const name = decl[1];
  // Bayrağı okumak yetmez; okunanın YOKLUĞUNDA dallanmayan bir sabit,
  // korkuluk değil süstür.
  const used = new RegExp(`!\\s*${name}\\b`).test(source);
  if (!used) return { ok: false, detail: `${name} yakalanmış ama "!${name}" dalı YOK` };
  const exits = /process\.exit\(\s*1\s*\)/.test(source);
  if (!exits) return { ok: false, detail: `!${name} dalı var ama process.exit(1) YOK` };
  return { ok: true, detail: `${name}` };
}

/* ───────────────────────── DAVRANIŞ KAPISI ALTYAPISI ─────────────────────── */

/**
 * Preload: Node'un modül yükleyicisini kesip `@prisma/client` ve uygulama
 * bağlantılarını SAHTE istemciye çevirir, her çağrıyı sayar ve süreç çıkarken
 * JSON'a yazar. Böylece script GERÇEKTEN koşar ama tek bir satır bile veriye
 * dokunmaz — "kaç yazma denedi" ölçülebilir hâle gelir.
 *
 * `fetch` de sayılır ve daima reddeder: verify-signup.ts'in yerel bir sunucuya
 * gerçekten kayıt olmasını (ve gerçek bir Firebase hesabı açmasını) ENGELLER.
 */
const PRELOAD_SOURCE = `
const fs = require('fs');
const Module = require('module');
const OUT = process.env.SALT_OKUR_PROBE_OUT;
const calls = [];
let fetchCalls = 0;
const WRITE = new Set(['create','createMany','update','updateMany','upsert','delete','deleteMany']);

function fakeClient() {
  return new Proxy({}, {
    get: function (_t, model) {
      if (model === 'then') return undefined;
      if (typeof model === 'string' && model.charAt(0) === '$') return async function () { return null; };
      return new Proxy({}, {
        get: function (_t2, method) {
          if (method === 'then') return undefined;
          return async function () {
            calls.push(String(model) + '.' + String(method));
            if (String(method) === 'create') return { id: 'sahte-' + calls.length };
            if (String(method).indexOf('find') === 0) return null;
            return { count: 0 };
          };
        },
      });
    },
  });
}

const fakeRedis = {
  isOpen: true,
  connect: async function () {},
  get: async function () { return null; },
  del: async function () { return 0; },
  close: async function () {},
  quit: async function () {},
  scanIterator: function () { return { [Symbol.asyncIterator]: function () { return { next: async function () { return { done: true, value: undefined }; } }; } }; },
};
const fakeAdmin = { auth: function () { return { deleteUser: async function () {} }; } };

const orig = Module._load;
Module._load = function (request) {
  if (request === '@prisma/client') return { PrismaClient: function () { return fakeClient(); }, RewardCampaignType: {} };
  if (/reward\\.service$/.test(request)) return { handleRewardEvent: async function () {} };
  if (/core\\/config\\/db$/.test(request)) return { __esModule: true, default: fakeClient() };
  if (/core\\/config\\/redis$/.test(request)) return { __esModule: true, default: fakeRedis, subscriber: fakeRedis, publisher: fakeRedis };
  if (/core\\/config\\/firebase$/.test(request)) return { __esModule: true, default: fakeAdmin };
  return orig.apply(this, arguments);
};

global.fetch = async function () {
  fetchCalls++;
  throw new Error('SALT-OKUR-PROBE: ag erisimi kapali');
};

process.on('exit', function () {
  try {
    fs.writeFileSync(OUT, JSON.stringify({
      writes: calls.filter(function (c) { return WRITE.has(c.split('.')[1]); }).length,
      total: calls.length,
      fetchCalls: fetchCalls,
      calls: calls,
    }));
  } catch (e) { /* yut: ölçüm dosyası yazılamazsa test zaten düşer */ }
});
`;

type ProbeResult = {
  code: number | null;
  stdout: string;
  stderr: string;
  writes: number;
  fetchCalls: number;
};

let tmpDir = '';
let preloadPath = '';

function runGuardedScript(
  scriptRelPath: string,
  args: string[],
  extraEnv: Record<string, string>,
): ProbeResult {
  const outPath = path.join(
    tmpDir,
    `probe-${Date.now()}-${Math.random().toString(36).slice(2)}.json`,
  );
  const result = spawnSync(TSX_BIN, ['--require', preloadPath, scriptRelPath, ...args], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    timeout: 60_000,
    env: { ...process.env, ...extraEnv, SALT_OKUR_PROBE_OUT: outPath },
  });

  // VAKUM: ölçüm dosyası yoksa "0 yazma" DEMEK DEĞİLDİR — preload hiç
  // koşmamış olabilir. Bu ayrımı yutmak, bozuk kapıyı yeşil gösterirdi.
  if (!fs.existsSync(outPath)) {
    throw new Error(
      `preload ölçüm dosyası YOK (${scriptRelPath}) — sayım yapılamadı.\n` +
        `stdout: ${result.stdout}\nstderr: ${result.stderr}`,
    );
  }
  const probe = JSON.parse(fs.readFileSync(outPath, 'utf8')) as {
    writes: number;
    fetchCalls: number;
  };
  return {
    code: result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
    writes: probe.writes,
    fetchCalls: probe.fetchCalls,
  };
}

const UZAK_DB = 'postgresql://kullanici:parola@db.uretim.internal:5432/cryptohighway';
const YEREL_DB = 'postgresql://kullanici:parola@localhost:5432/salt-okur-probe';

beforeAll(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'salt-okur-'));
  preloadPath = path.join(tmpDir, 'preload.js');
  fs.writeFileSync(preloadPath, PRELOAD_SOURCE, 'utf8');
});

afterAll(() => {
  if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('scripts/verify-*.ts · audit-*.ts — yazma yapan her doğrulama script’i korkuluk taşır', () => {
  describe('(1) kaynak taraması', () => {
    it('tarayıcı BOŞLUĞA bakmıyor: taranan ve yazma taşıyan sayıları > 0', () => {
      const scanned = scanScripts();
      const writing = scanned.filter(s => s.writes > 0);

      // eslint-disable-next-line no-console
      console.log(
        `[salt-okur nöbeti] taranan script: ${scanned.length} · yazma taşıyan: ${writing.length}\n` +
          scanned
            .map(s => `   ${s.writes > 0 ? '✎' : '·'} ${s.name} (${s.writes} yazma)`)
            .join('\n'),
      );

      expect(scanned.length).toBeGreaterThan(0);
      expect(writing.length).toBeGreaterThan(0);
    });

    it('tarayıcı ÇİFT TARAFLI doğru: bilinen yazan pozitif, bilinen salt-okur negatif', () => {
      const byName = new Map(scanScripts().map(s => [s.name, s]));

      // POZİTİF emsal: gerçekten `caravanItem.update` + `packDefinition.update` yapar.
      const positive = byName.get('audit-storefront-integrity.ts');
      expect(positive).toBeDefined();
      expect(positive!.writes).toBeGreaterThan(0);

      // NEGATİF emsal: yalnız okur/hesaplar. Burada yazma "bulmak" tarayıcının
      // her şeye evet dediğinin kanıtı olurdu.
      const negative = byName.get('audit-underwater-positions.core.ts');
      expect(negative).toBeDefined();
      expect(negative!.writes).toBe(0);
    });

    it('yazma taşıyan HER script’te --apply/--execute korkuluğu var', () => {
      const failures = scanScripts()
        .filter(s => s.writes > 0)
        .map(s => ({ name: s.name, writes: s.writes, verdict: guardVerdict(s.source) }))
        .filter(r => !r.verdict.ok)
        .map(r => `${r.name} (${r.writes} yazma) → ${r.verdict.detail}`);

      expect(failures).toEqual([]);
    });

    it('KARŞI EMSAL bozulmadı: audit-storefront-integrity.ts hâlâ yeşil', () => {
      const source = fs.readFileSync(
        path.join(SCRIPTS_DIR, 'audit-storefront-integrity.ts'),
        'utf8',
      );
      expect(guardVerdict(source)).toEqual({ ok: true, detail: 'APPLY' });
    });
  });

  describe('(2) davranış kapısı — verify-rewards.ts gerçekten koşturulur', () => {
    it('UZAK DATABASE_URL + bayrak YOK → exit 1 ve SIFIR yazma', () => {
      const r = runGuardedScript('scripts/verify-rewards.ts', [], { DATABASE_URL: UZAK_DB });

      expect(r.writes).toBe(0);
      expect(r.code).toBe(1);
      expect(r.stderr).toContain('SALT-OKUR MOD');
      // main() HİÇ başlamamalı — bu satır ilk yazmadan hemen öncedir.
      expect(r.stdout).not.toContain('Starting Reward Verification');
    }, 90_000);

    it('YEREL DATABASE_URL + --execute → kapı AÇILIR, yazmalar gerçekleşir', () => {
      const r = runGuardedScript('scripts/verify-rewards.ts', ['--execute'], {
        DATABASE_URL: YEREL_DB,
      });

      // Bu iddia olmasaydı, her koşumu kesen bir korkuluk da yeşil yanardı.
      expect(r.stderr).not.toContain('SALT-OKUR MOD');
      expect(r.stdout).toContain('Starting Reward Verification');
      expect(r.writes).toBeGreaterThan(0);
      expect(r.code).toBe(0);
    }, 90_000);

    it('YEREL DATABASE_URL ama bayrak YOK → yine kapalı (host tek başına yetmez)', () => {
      const r = runGuardedScript('scripts/verify-rewards.ts', [], { DATABASE_URL: YEREL_DB });
      expect(r.writes).toBe(0);
      expect(r.code).toBe(1);
    }, 90_000);

    it('UZAK DATABASE_URL ama --execute VAR → yine kapalı (niyet tek başına yetmez)', () => {
      const r = runGuardedScript('scripts/verify-rewards.ts', ['--execute'], {
        DATABASE_URL: UZAK_DB,
      });
      expect(r.writes).toBe(0);
      expect(r.code).toBe(1);
    }, 90_000);
  });

  describe('(2) davranış kapısı — verify-signup.ts gerçekten koşturulur', () => {
    /* Bu script tasarımı gereği ÜRETİME karşı koşar (prod sondası); kapısı
     * DATABASE_URL host'u değil, açık NİYETTİR. Ölçüt "ağa çıktı mı":
     * sonda 1. adımda `POST /auth/check-email` ile ağa çıkar. */
    it('bayrak YOK → exit 1, ağa HİÇ çıkmaz, sıfır yazma', () => {
      const r = runGuardedScript('scripts/verify-signup.ts', [], {
        PROBE_BASE_URL: 'http://127.0.0.1:1',
      });

      expect(r.fetchCalls).toBe(0);
      expect(r.writes).toBe(0);
      expect(r.code).toBe(1);
      expect(r.stderr).toContain('SALT-OKUR MOD');
      expect(r.stdout).not.toContain('KAYIT KANITI');
    }, 90_000);

    it('--execute → kapı AÇILIR, sonda başlar ve ağa çıkar', () => {
      const r = runGuardedScript('scripts/verify-signup.ts', ['--execute'], {
        PROBE_BASE_URL: 'http://127.0.0.1:1',
      });

      expect(r.stderr).not.toContain('SALT-OKUR MOD');
      expect(r.stdout).toContain('KAYIT KANITI');
      // Preload `fetch`i reddettiği için sonda 1. adımda düşer (exit 1) —
      // ölçülen şey kapının AÇILDIĞIDIR, sondanın geçtiği değil.
      expect(r.fetchCalls).toBeGreaterThan(0);
    }, 90_000);
  });
});
