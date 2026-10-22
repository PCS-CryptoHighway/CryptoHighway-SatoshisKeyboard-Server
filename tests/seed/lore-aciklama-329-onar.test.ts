/**
 * OKUYUCUSUZ EŞYA AÇIKLAMASI ONARIM BETİĞİ (Blok 329 · KARAR 111) — gerçek izole test DB.
 *
 * Reader `scripts/lore-aciklama-329-onar.sh` koşar; bu test betiği KENDİ `_test` DB'sinde
 * (`ESYA_DB_URL` = süreç ortamındaki izole adres; değer basılmaz) sınar:
 *   R1 KURU koşu yazmaz · R2 yazar: iki `description` + iki TR (ad, metadata, PRISM aynen)
 *   · R3 ikinci koşu 0 · R4 betik cümleleri seed baytı · R5 TR satırı yoksa yaratılır.
 */
import { execFileSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';
import prisma from '../../src/core/config/db';

const KOK = join(__dirname, '../..');
const BETIK = 'scripts/lore-aciklama-329-onar.sh';
const oku = (yol: string) => readFileSync(join(KOK, yol), 'utf-8');
const DIZE = `'(?:[^'\\\\\\n]|\\\\.)*'|"(?:[^"\\\\\\n]|\\\\.)*"`;
const coz = (lit: string) => lit.slice(1, -1).replace(/\\(['"\\])/g, '$1');

const KODLAR = ['MOMENTUM_LENS', 'CRITICAL_OVERDRIVE'];
const ESKI: Record<string, string> = {
  MOMENTUM_LENS: 'Every 10 manual combos grant a +1 APS bonus.',
  CRITICAL_OVERDRIVE: '5% chance of a 10x critical hit.',
};
const ESKI_TR: Record<string, string> = {
  MOMENTUM_LENS: 'Her 10 manuel kombo +1 APS bonusu kazandırır.',
  CRITICAL_OVERDRIVE: '%5 ihtimalle 10x kritik vuruş!',
};
const META = { effects: [{ type: 'KORUNUR', value: 1 }] };
const PRISM = 'Omegatsu phase base rises from 10x by +1x per item level.';

const seed = (kod: string) =>
  (JSON.parse(oku('src/seed/item.seed.json')) as Array<{ itemCode?: string; description?: string }>).find(s => s.itemCode === kod)!
    .description!;
const seedTr = (kod: string) => coz(oku('src/seed/content-translation.seed.ts').match(new RegExp(`\\b${kod}:\\s*(${DIZE})`))![1]);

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
const trOku = async (kod: string) =>
  (await prisma.contentTranslation.findFirst({ where: { entityType: 'ITEM', entityId: ids[kod], locale: 'tr', field: 'description' } }))
    ?.value;
const esya = (itemCode: string) =>
  prisma.item.findUniqueOrThrow({ where: { itemCode }, select: { name: true, description: true, metadata: true } });

describe('Blok 329 — Reader onarım betiği: LENS + OVERDRIVE açıklaması lore', () => {
  beforeAll(async () => {
    expect(process.env.DATABASE_URL ?? '').toMatch(/_test(\?|$)/);
    for (const [itemCode, description] of [...Object.entries(ESKI), ['PRISM_REFRACTOR', PRISM]]) {
      const r = await prisma.item.upsert({
        where: { itemCode },
        update: { description, name: `ad ${itemCode}`, metadata: META },
        create: { itemCode, name: `ad ${itemCode}`, description, imageUrl: 'https://example.invalid/x.png', status: 'ACTIVE', metadata: META },
      });
      ids[itemCode] = r.id;
    }
    for (const [kod, value] of Object.entries(ESKI_TR)) {
      await prisma.contentTranslation.upsert({
        where: { entityType_entityId_locale_field: { entityType: 'ITEM', entityId: ids[kod], locale: 'tr', field: 'description' } },
        update: { value },
        create: { entityType: 'ITEM', entityId: ids[kod], locale: 'tr', field: 'description', value },
      });
    }
  }, 60_000);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('R1 — KURU koşu ÖNCE basar, yazmaz; bağlantı dizesi basılmaz', async () => {
    const cikti = kos(true);
    for (const kod of KODLAR) {
      expect(cikti).toContain(`${kod} = "${ESKI[kod]}"`);
      expect(cikti).toContain(`TR ${kod} = "${ESKI_TR[kod]}"`);
    }
    expect(cikti).toContain('KURU KOŞUM');
    expect(/:\/\/|postgres/i.test(cikti)).toBe(false);
    expect((await esya('MOMENTUM_LENS')).description).toBe(ESKI.MOMENTUM_LENS);
  }, 120_000);

  it('R2 — yazar: iki açıklama + iki TR = seed; ad, metadata ve PRISM aynen', async () => {
    const once: Record<string, string> = {};
    for (const kod of KODLAR) once[kod] = (await esya(kod)).name;
    expect(kos(false)).toContain('TOPLAM: 4');
    for (const kod of KODLAR) {
      const e = await esya(kod);
      expect(e.description).toBe(seed(kod));
      expect(e.name).toBe(once[kod]);
      expect(e.metadata).toEqual(META);
      expect(await trOku(kod)).toBe(seedTr(kod));
    }
    expect((await esya('PRISM_REFRACTOR')).description).toBe(PRISM);
  }, 120_000);

  it('R3 — ikinci koşu 0 satır yazar (idempotent)', () => {
    expect(kos(false)).toContain('TOPLAM: 0');
  }, 120_000);

  it('R4 — betikteki dört cümle seed kaynaklarıyla bayt bayt aynı', () => {
    const betik = oku(BETIK);
    for (const kod of KODLAR) {
      expect(betik).toContain(`export YENI_${kod}="${seed(kod)}"`);
      expect(betik).toContain(`export YENI_TR_${kod}="${seedTr(kod)}"`);
    }
  });

  it('R5 — TR satırı yoksa yaratılır, sonra 0', async () => {
    await prisma.contentTranslation.deleteMany({ where: { entityType: 'ITEM', entityId: ids.CRITICAL_OVERDRIVE } });
    expect(kos(false)).toContain('TOPLAM: 1');
    expect(await trOku('CRITICAL_OVERDRIVE')).toBe(seedTr('CRITICAL_OVERDRIVE'));
    expect(kos(false)).toContain('TOPLAM: 0');
  }, 180_000);
});
