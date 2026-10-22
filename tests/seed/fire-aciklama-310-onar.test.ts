/**
 * FIRE MASTER AÇIKLAMASI ONARIM BETİĞİ (Blok 310 · KARAR 107 · onay 35 §D-4) — gerçek izole test DB.
 *
 * Seed `update: {}` olduğu için var olan DB satırı seed'le düzelmez; Reader
 * `scripts/fire-aciklama-310-onar.sh` koşar. Bu test betiği KENDİ `_test` DB'sinde
 * (`ESYA_DB_URL` = süreç ortamındaki izole adres; değer basılmaz) sınar:
 *   O1 KURU koşu yazmaz · O2 yazar: yalnız FIRE_MASTER `description` (ad + başka eşya aynen)
 *   · O3 ikinci koşu 0 satır (idempotent) · O4 betikteki cümle seed'deki cümleyle aynı.
 */
import { execFileSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';
import prisma from '../../src/core/config/db';

const KOK = join(__dirname, '../..');
const ESKI = 'Every 10 APS drops a fire charge. Each charge deals auto-combo damage every 0.1s. 100s lifetime.';
const BETIK = 'scripts/fire-aciklama-310-onar.sh';

function kos(kuru: boolean): string {
  return execFileSync('bash', [BETIK, 'dev'], {
    cwd: KOK,
    env: { ...process.env, ESYA_DB_URL: process.env.DATABASE_URL ?? '', KURU: kuru ? '1' : '0' },
    encoding: 'utf-8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 120_000,
  });
}

const seedCumlesi = () =>
  readFileSync(join(KOK, 'src/seed/start.ts'), 'utf-8').match(
    /itemCode: 'FIRE_MASTER',[\s\S]{0,120}?description: '([^']+)'/,
  )![1];

describe('Blok 310 — Reader onarım betiği: FIRE_MASTER açıklaması', () => {
  beforeAll(async () => {
    expect(process.env.DATABASE_URL ?? '').toMatch(/_test(\?|$)/);
    for (const [itemCode, name, description] of [
      ['FIRE_MASTER', 'Fire Master', ESKI],
      ['APS_MASTER', 'APS Master', 'Amplifies damage based on current APS. Limit equals item level.'],
    ]) {
      await prisma.item.upsert({
        where: { itemCode },
        update: { name, description },
        create: { itemCode, name, description, imageUrl: 'https://example.invalid/x.png', status: 'ACTIVE' },
      });
    }
  }, 60_000);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  const oku = (itemCode: string) =>
    prisma.item.findUniqueOrThrow({ where: { itemCode }, select: { name: true, description: true } });

  it('O1 — KURU koşu ÖNCE basar, yazmaz; bağlantı dizesi basılmaz', async () => {
    const cikti = kos(true);
    expect(cikti).toContain(`FIRE_MASTER = "${ESKI}"`);
    expect(cikti).toContain('KURU KOŞUM');
    expect(/:\/\/|postgres/i.test(cikti)).toBe(false); // dize basılmaz (değer iddiaya da girmez)
    expect((await oku('FIRE_MASTER')).description).toBe(ESKI);
  }, 120_000);

  it('O2 — yazar: yalnız FIRE_MASTER description; ad ve başka eşya aynen', async () => {
    const cikti = kos(false);
    expect(cikti).toContain('TOPLAM: 1');
    const f = await oku('FIRE_MASTER');
    expect(f.description).toBe(seedCumlesi());
    expect(f.name).toBe('Fire Master');
    expect((await oku('APS_MASTER')).description).toBe(
      'Amplifies damage based on current APS. Limit equals item level.',
    );
  }, 120_000);

  it('O3 — ikinci koşu 0 satır yazar (idempotent)', () => {
    expect(kos(false)).toContain('TOPLAM: 0');
  }, 120_000);

  it('O4 — betikteki cümle seed cümlesiyle bayt bayt aynı', () => {
    const betik = readFileSync(join(KOK, BETIK), 'utf-8');
    expect(betik).toContain(`YENI="${seedCumlesi()}"`);
  });
});
