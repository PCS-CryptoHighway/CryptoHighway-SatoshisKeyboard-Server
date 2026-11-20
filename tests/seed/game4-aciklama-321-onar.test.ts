/**
 * sk-orkestra#321 — onarım betiği: game-4 (MARKET) EN açıklaması «Simulated market…» →
 * seed değeri; TR çeviri satırı dokunulmaz. Kalıp `h2o-aciklama-290-onar.test.ts`.
 * Yalnız izole `_test` DB'de (ESYA_DB_URL) koşar.
 */
import { execFileSync, spawnSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';
import prisma from '../../src/core/config/db';

const KOK = join(__dirname, '../..');
const BETIK = 'scripts/game4-aciklama-321-onar.sh';
const oku = (yol: string) => readFileSync(join(KOK, yol), 'utf-8');

const ID = 'game-4';
const ESKI = 'Simulated market. Real discipline.';
const KONTROL = 'x321-kontrol-oyun'; // aynı ESKİ cümleyi taşıyan BAŞKA oyun — betik ona dokunmaz
const TR_DEGER = 'Canlı Veri · Sanal Para · Gerçek Disiplin';
const seedEn = () =>
  (JSON.parse(oku('src/seed/game.seed.json')) as Array<{ id: string; description: string }>).find((g) => g.id === ID)!
    .description;

function kos(kuru: '0' | '1' | undefined): string {
  const env: NodeJS.ProcessEnv = { ...process.env, ESYA_DB_URL: process.env.DATABASE_URL ?? '' };
  delete env.KURU;
  if (kuru !== undefined) env.KURU = kuru;
  return execFileSync('bash', [BETIK, 'dev'], {
    cwd: KOK,
    env,
    encoding: 'utf-8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 120_000,
    killSignal: 'SIGKILL',
  });
}

const oyun = (id: string) => prisma.game.findUniqueOrThrow({ where: { id }, select: { name: true, description: true } });
const trAnahtar = { entityType: 'GAME', entityId: ID, locale: 'tr', field: 'description' };
const trOku = async () => (await prisma.contentTranslation.findFirst({ where: trAnahtar }))?.value;

describe('#321 — onarım betiği: game-4 EN açıklaması, TR satırı dokunulmaz', () => {
  // Var olan satır (izole DB'de seed'li olabilir, bağlı satırları olabilir) SİLİNMEZ:
  // güncellenir, sonunda eski hâline döner (emsal 290 testi).
  let once: { name: string; slug: string | null; description: string } | null = null;
  let onceTr: string | undefined;
  beforeAll(async () => {
    expect(process.env.DATABASE_URL ?? '').toMatch(/_test(\?|$)/);
    once = await prisma.game.findUnique({ where: { id: ID }, select: { name: true, slug: true, description: true } });
    onceTr = await trOku();
    await prisma.game.upsert({
      where: { id: ID },
      update: { name: 'Market', description: ESKI },
      create: { id: ID, name: 'Market', slug: 'crypto', description: ESKI, status: 'ACTIVE', icon: '', gameCode: 'MARKET' },
    });
    await prisma.game.deleteMany({ where: { id: KONTROL } });
    await prisma.game.create({
      data: { id: KONTROL, name: 'Kontrol', slug: 'x321-kontrol', description: ESKI, status: 'ACTIVE', icon: '', gameCode: 'X321_KONTROL' },
    });
    await prisma.contentTranslation.upsert({
      where: { entityType_entityId_locale_field: trAnahtar },
      update: { value: TR_DEGER },
      create: { ...trAnahtar, value: TR_DEGER },
    });
  }, 60_000);

  afterAll(async () => {
    await prisma.contentTranslation.deleteMany({ where: trAnahtar });
    if (onceTr !== undefined) {
      await prisma.contentTranslation.create({ data: { ...trAnahtar, value: onceTr } });
    }
    await prisma.game.deleteMany({ where: { id: KONTROL } });
    if (once) await prisma.game.update({ where: { id: ID }, data: once });
    else await prisma.game.deleteMany({ where: { id: ID } });
    await prisma.$disconnect();
  });

  it('O1 — bayraksız koşu (KURU=1 varsayılan) ÖNCE basar, yazmaz; bağlantı dizesi basılmaz', async () => {
    for (const kuru of [undefined, '1'] as const) {
      const cikti = kos(kuru);
      expect(cikti).toContain(`GAME ${ID} | MARKET | `);
      expect(cikti).toContain(`| "${ESKI}"`);
      expect(cikti).toContain(`TR ${ID} = "${TR_DEGER}" (dokunulmaz)`);
      expect(cikti).toContain('KURU KOŞUM');
      expect(cikti).not.toContain('── YAZ');
      expect(/:\/\/|postgres/i.test(cikti)).toBe(false);
    }
    expect((await oyun(ID)).description).toBe(ESKI);
  }, 240_000);

  it('O2 — KURU=0 yazar: EN = seed; ad, TR satırı ve kontrol oyunu aynen', async () => {
    const cikti = kos('0');
    expect(cikti).toContain('TOPLAM: 1');
    expect(cikti).toContain(`| "${seedEn()}"`);
    expect(/:\/\/|postgres/i.test(cikti)).toBe(false);
    const g = await oyun(ID);
    expect(g.description).toBe(seedEn());
    expect(g.name).toBe('Market');
    expect(await trOku()).toBe(TR_DEGER);
    expect((await oyun(KONTROL)).description).toBe(ESKI);
  }, 120_000);

  it('O3 — ikinci koşu 0 satır yazar (idempotent)', () => {
    expect(kos('0')).toContain('TOPLAM: 0');
  }, 120_000);

  it('O4 — EN değeri ESKİ değilse (elle düzeltilmiş) dokunulmaz', async () => {
    await prisma.game.update({ where: { id: ID }, data: { description: 'elle düzeltildi' } });
    expect(kos('0')).toContain('TOPLAM: 0');
    expect((await oyun(ID)).description).toBe('elle düzeltildi');
    expect(await trOku()).toBe(TR_DEGER);
  }, 120_000);

  it('O5 — betikteki yeni cümle seed ile aynı; TR\'ye yazım yok; varsayılan yalnız okur', () => {
    const betik = oku(BETIK);
    expect(betik).toContain(`export YENI_GAME4="${seedEn()}"`);
    expect(betik).toContain(`export ESKI_GAME4="${ESKI}"`);
    expect(betik).not.toMatch(/contentTranslation\.(create|update|upsert|delete)/);
    expect(betik).toMatch(/^KURU="\$\{KURU:-1\}"$/m);
  });

  it('O6 — _test dışı ESYA_DB_URL reddedilir', () => {
    const r = spawnSync('bash', [BETIK, 'dev'], {
      cwd: KOK,
      env: { ...process.env, ESYA_DB_URL: 'postgresql://x@127.0.0.1:1/cryptohighway_sk' },
      encoding: 'utf-8',
      timeout: 60_000,
      killSignal: 'SIGKILL',
    });
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('yalnız _test');
  });
});
