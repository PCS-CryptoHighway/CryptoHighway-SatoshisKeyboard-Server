/**
 * REFORGE AÇIKLAMASI ONARIM BETİĞİ (Blok 494 · KARAR 57 f · onay 147) — gerçek `_test` DB.
 *
 * Var olan DB satırı seed'le düzelmez (`start.ts` packDefinition satırını korur; item açıklaması
 * deploy'da senkronlanmaz); Reader `scripts/reforge-aciklama-494-onar.sh` koşar. Bu test betiği
 * `_test` DB'sinde (`ESYA_DB_URL` = süreç ortamındaki adres; değer basılmaz) sınar:
 *   O1 KURU koşu ÖNCE basar, yazmaz; bağlantı dizesi basılmaz · O2 yazar: starter_499 + REFINE_MASTER
 *   `description` = seed; ad ve kontrol satırları aynen · O3 ikinci koşu 0 (idempotent) ·
 *   O4 değer ESKİ değilse (elle düzeltilmiş) dokunulmaz · O5 betik `_test` dışı ESYA_DB_URL'i reddeder.
 * Paylaşılan satırlar afterAll'da önceki hâline döner.
 */
import { execFileSync, spawnSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';
import prisma from '../../src/core/config/db';

const KOK = join(__dirname, '../..');
const BETIK = 'scripts/reforge-aciklama-494-onar.sh';
const oku = (yol: string) => readFileSync(join(KOK, yol), 'utf-8');

const ESKI_PAKET = 'First forge provisions. One-time.';
const ESKI_RM = 'Unlocks the refinement level gate. Without it the target level cannot be forged. Exempt from the gate itself.';
const KONTROL_PAKET = 'kontrol-494';

type Paket = { key: string; appleProductId: string; googleProductId: string; name: string; description: string };
const seedPaket = () => (JSON.parse(oku('src/seed/packdefinition.seed.json')) as Paket[]).find((p) => p.key === 'starter_499')!;
const seedRm = () =>
  (JSON.parse(oku('src/seed/item.seed.json')) as Array<{ itemCode?: string; description?: string }>).find(
    (i) => i.itemCode === 'REFINE_MASTER',
  )!.description!;

function kos(kuru: boolean): string {
  return execFileSync('bash', [BETIK, 'dev'], {
    cwd: KOK,
    env: { ...process.env, ESYA_DB_URL: process.env.DATABASE_URL ?? '', KURU: kuru ? '1' : '0' },
    encoding: 'utf-8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 120_000,
  });
}
const paket = (key: string) => prisma.packDefinition.findUnique({ where: { key }, select: { name: true, description: true } });
const esya = (itemCode: string) => prisma.item.findUnique({ where: { itemCode }, select: { name: true, description: true } });

let oncekiPaket: { name: string; description: string | null } | null = null;
let oncekiRm: { name: string; description: string } | null = null;

describe('Blok 494 — Reader onarım betiği: starter_499 + REFINE_MASTER açıklaması', () => {
  beforeAll(async () => {
    expect(process.env.DATABASE_URL ?? '').toMatch(/_test(\?|$)/);
    oncekiPaket = await paket('starter_499');
    oncekiRm = await esya('REFINE_MASTER');
    const s = seedPaket();
    await prisma.packDefinition.upsert({
      where: { key: s.key },
      update: { description: ESKI_PAKET },
      create: { key: s.key, appleProductId: s.appleProductId, googleProductId: s.googleProductId, name: s.name, description: ESKI_PAKET },
    });
    // Kontrol: aynı eski cümleyi taşıyan BAŞKA paket — betik yalnız starter_499'a dokunur.
    await prisma.packDefinition.upsert({
      where: { key: KONTROL_PAKET },
      update: { description: ESKI_PAKET },
      create: {
        key: KONTROL_PAKET,
        appleProductId: 'test.kontrol.494',
        googleProductId: 'test.kontrol.494.google',
        name: 'Kontrol 494',
        description: ESKI_PAKET,
      },
    });
    await prisma.item.upsert({
      where: { itemCode: 'REFINE_MASTER' },
      update: { description: ESKI_RM },
      create: { itemCode: 'REFINE_MASTER', name: 'Refine Master', description: ESKI_RM, imageUrl: 'https://example.invalid/x.png', status: 'ACTIVE' },
    });
  }, 60_000);

  afterAll(async () => {
    await prisma.packDefinition.deleteMany({ where: { key: KONTROL_PAKET } });
    if (oncekiPaket) await prisma.packDefinition.update({ where: { key: 'starter_499' }, data: { description: oncekiPaket.description } });
    else await prisma.packDefinition.deleteMany({ where: { key: 'starter_499' } });
    if (oncekiRm) await prisma.item.update({ where: { itemCode: 'REFINE_MASTER' }, data: { description: oncekiRm.description } });
    await prisma.$disconnect();
  });

  it('O1 — KURU koşu ÖNCE basar, yazmaz; bağlantı dizesi basılmaz', async () => {
    const cikti = kos(true);
    expect(cikti).toContain(`PAKET starter_499 = "${ESKI_PAKET}"`);
    expect(cikti).toContain(`REFINE_MASTER = "${ESKI_RM}"`);
    expect(cikti).toContain('KURU KOŞUM');
    expect(/:\/\/|postgres/i.test(cikti)).toBe(false);
    expect((await paket('starter_499'))!.description).toBe(ESKI_PAKET);
    expect((await esya('REFINE_MASTER'))!.description).toBe(ESKI_RM);
  }, 120_000);

  it('O2 — yazar: iki açıklama = seed; ad ve kontrol paketi aynen', async () => {
    const cikti = kos(false);
    expect(cikti).toContain('TOPLAM: 2');
    expect(/:\/\/|postgres/i.test(cikti)).toBe(false);
    expect((await paket('starter_499'))!.description).toBe(seedPaket().description);
    expect((await paket('starter_499'))!.description).toBe('First reforge provisions. One-time.');
    expect((await esya('REFINE_MASTER'))!.description).toBe(seedRm());
    expect((await esya('REFINE_MASTER'))!.name).toBe(oncekiRm?.name ?? 'Refine Master');
    expect((await paket(KONTROL_PAKET))!.description).toBe(ESKI_PAKET);
  }, 120_000);

  it('O3 — ikinci koşu 0 satır yazar (idempotent)', () => {
    expect(kos(false)).toContain('TOPLAM: 0');
  }, 120_000);

  it('O4 — değer ESKİ değilse dokunulmaz', async () => {
    await prisma.packDefinition.update({ where: { key: 'starter_499' }, data: { description: 'elle düzeltildi' } });
    expect(kos(false)).toContain('TOPLAM: 0');
    expect((await paket('starter_499'))!.description).toBe('elle düzeltildi');
  }, 120_000);

  it('O5 — _test dışı ESYA_DB_URL reddedilir, hiçbir şey okunmaz', () => {
    const r = spawnSync('bash', [BETIK, 'dev'], {
      cwd: KOK,
      env: { ...process.env, ESYA_DB_URL: 'postgresql://x@127.0.0.1:5433/cryptohighway_sk', KURU: '1' },
      encoding: 'utf-8',
    });
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('yalnız _test DB için');
    expect(r.stdout).not.toContain('ÖNCE');
  });
});
