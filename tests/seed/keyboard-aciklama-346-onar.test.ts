/**
 * KEYBOARD AÇIKLAMASI ONARIM BETİĞİ (Blok 346 · onay 47 D-8 · KARAR 109 · 111) — gerçek izole test DB.
 *
 * Var olan DB satırı yalnız tam seed koşusunda düzelir; Reader `scripts/keyboard-aciklama-346-onar.sh` koşar.
 * Bu test betiği KENDİ `_test` DB'sinde (`ESYA_DB_URL` = süreç ortamındaki izole adres; değer basılmaz) sınar:
 *   O1 KURU koşu yazmaz, bağlantı dizesi basılmaz · O2 yazar: KEYBOARD `description` + TR satırı = seed;
 *   ad ve başka eşyanın TR'si aynen; 346 eki: `metadata.maxLevel` 999 → 11010, öteki anahtarlar aynen ·
 *   O3 ikinci koşu 0 (idempotent) · O4 TR satırı yoksa yaratılır.
 */
import { execFileSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';
import prisma from '../../src/core/config/db';

const KOK = join(__dirname, '../..');
const BETIK = 'scripts/keyboard-aciklama-346-onar.sh';
const oku = (yol: string) => readFileSync(join(KOK, yol), 'utf-8');

const ESKI = 'Equip in slot 3 to unlock trading. Enhancement level determines your leverage multiplier: +0 = 1x, +1 = 2x, ..., +999 = 1000x.';
const ESKI_TR = "Trade'i açmak için 3. yuvaya kuşan. Geliştirme seviyesi kaldıraç çarpanını belirler: +0 = 1x, +1 = 2x, … +999 = 1000x.";
const KONTROL = 'REFINE_MASTER';
const ESKI_META = { slot: 3, maxLevel: 999, color: '#00FF88', type: 'leverage_key' };
const KONTROL_TR = 'denetim satırı — dokunulmamalı';

const seedEn = () =>
  (JSON.parse(oku('src/seed/item.seed.json')) as Array<{ itemCode?: string; description?: string }>).find(
    (i) => i.itemCode === 'KEYBOARD',
  )!.description!;
const seedTr = () =>
  oku('src/seed/content-translation.seed.ts').match(/\n {2}KEYBOARD:\s*\n?\s*(['"])((?:(?!\1).)*)\1,/)![2]!;

function kos(kuru: boolean): string {
  return execFileSync('bash', [BETIK, 'dev'], {
    cwd: KOK,
    env: { ...process.env, ESYA_DB_URL: process.env.DATABASE_URL ?? '', KURU: kuru ? '1' : '0' },
    encoding: 'utf-8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 120_000,
  });
}

const ids: Record<string, string> = {};
const anahtar = (kod: string) => ({ entityType: 'ITEM', entityId: ids[kod]!, locale: 'tr', field: 'description' });
async function trYaz(kod: string, value: string) {
  await prisma.contentTranslation.upsert({
    where: { entityType_entityId_locale_field: anahtar(kod) },
    update: { value },
    create: { ...anahtar(kod), value },
  });
}
const trOku = async (kod: string) => (await prisma.contentTranslation.findFirst({ where: anahtar(kod) }))?.value;
const esya = (itemCode: string) =>
  prisma.item.findUniqueOrThrow({ where: { itemCode }, select: { name: true, description: true } });

describe('Blok 346 — Reader onarım betiği: KEYBOARD açıklaması + TR çeviri', () => {
  beforeAll(async () => {
    expect(process.env.DATABASE_URL ?? '').toMatch(/_test(\?|$)/);
    for (const [itemCode, description] of [
      ['KEYBOARD', ESKI],
      [KONTROL, 'kontrol'],
    ] as const) {
      const metadata = itemCode === 'KEYBOARD' ? ESKI_META : { kontrol: 1 };
      const r = await prisma.item.upsert({
        where: { itemCode },
        update: { description, name: `ad ${itemCode}`, metadata },
        create: { itemCode, name: `ad ${itemCode}`, description, metadata, imageUrl: 'https://example.invalid/x.png', status: 'ACTIVE' },
      });
      ids[itemCode] = r.id;
    }
    await trYaz('KEYBOARD', ESKI_TR);
    await trYaz(KONTROL, KONTROL_TR);
  }, 60_000);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('O1 — KURU koşu ÖNCE basar, yazmaz; bağlantı dizesi basılmaz', async () => {
    const cikti = kos(true);
    expect(cikti).toContain(`KEYBOARD = "${ESKI}"`);
    expect(cikti).toContain(`TR KEYBOARD = "${ESKI_TR}"`);
    expect(cikti).toContain('KEYBOARD maxLevel = 999');
    expect(cikti).toContain('KURU KOŞUM');
    expect(/:\/\/|postgres/i.test(cikti)).toBe(false);
    expect((await esya('KEYBOARD')).description).toBe(ESKI);
    expect(await trOku('KEYBOARD')).toBe(ESKI_TR);
  }, 120_000);

  it('O2 — yazar: açıklama + maxLevel + TR = seed; ad, öteki metadata ve kontrol aynen', async () => {
    expect(kos(false)).toContain('TOPLAM: 3');
    const m = (await prisma.item.findUniqueOrThrow({ where: { itemCode: 'KEYBOARD' }, select: { metadata: true } })).metadata;
    expect(m).toEqual({ ...ESKI_META, maxLevel: 11010 });
    const seedMeta = (JSON.parse(oku('src/seed/item.seed.json')) as Array<{ itemCode?: string; metadata?: unknown }>).find(
      (i) => i.itemCode === 'KEYBOARD',
    )!.metadata;
    expect(m).toEqual(seedMeta);
    expect((await prisma.item.findUniqueOrThrow({ where: { itemCode: KONTROL }, select: { metadata: true } })).metadata).toEqual({ kontrol: 1 });
    const e = await esya('KEYBOARD');
    expect(e.description).toBe(seedEn());
    expect(e.name).toBe('ad KEYBOARD');
    expect(await trOku('KEYBOARD')).toBe(seedTr());
    expect(await trOku(KONTROL)).toBe(KONTROL_TR);
    expect((await esya(KONTROL)).description).toBe('kontrol');
  }, 120_000);

  it('O3 — ikinci koşu 0 satır yazar (idempotent)', () => {
    expect(kos(false)).toContain('TOPLAM: 0');
  }, 120_000);

  it('O4 — TR satırı yoksa yaratılır, sonra 0', async () => {
    await prisma.contentTranslation.deleteMany({ where: anahtar('KEYBOARD') });
    expect(kos(false)).toContain('TOPLAM: 1');
    expect(await trOku('KEYBOARD')).toBe(seedTr());
    expect(kos(false)).toContain('TOPLAM: 0');
  }, 180_000);
});
