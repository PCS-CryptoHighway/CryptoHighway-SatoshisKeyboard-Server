/**
 * EŞYA AÇIKLAMASI ONARIM BETİĞİ (Blok 318 · onay 37 §I b · onay 38 D-2 · KARAR 109) — gerçek izole test DB.
 *
 * Master seed `update: {}` olduğu için var olan DB satırı seed'le düzelmez; Reader
 * `scripts/seed-aciklama-318-onar.sh` koşar. Bu test betiği KENDİ `_test` DB'sinde
 * (`ESYA_DB_URL` = süreç ortamındaki izole adres; değer basılmaz) sınar:
 *   O1 KURU koşu yazmaz · O2 yazar: yalnız dört eşyanın `description`ı + iki TR satırının
 *   `value`su + üç yeni TR satırı (APS · OMEGATSU · FIRE; ad, FIRE açıklaması, başka eşyanın
 *   TR'si aynen) · O3 ikinci koşu 0 satır (idempotent) · O4 betikteki cümleler seed
 *   kaynaklarıyla bayt bayt aynı · O5 ATACK/PRISM TR satırı yoksa yaratılmaz · O6 üç yeni
 *   TR satırı yoksa yaratılır, farklıysa güncellenir, aynıysa 0 (orkestra eki 3).
 */
import { execFileSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';
import prisma from '../../src/core/config/db';

const KOK = join(__dirname, '../..');
const BETIK = 'scripts/seed-aciklama-318-onar.sh';
const oku = (yol: string) => readFileSync(join(KOK, yol), 'utf-8');

const ESKI: Record<string, string> = {
  APS_MASTER: 'Amplifies damage based on your current APS. Limit equals item level.',
  OMEGATSU_MASTER: 'Multiplies damage during Omegatsu boss phase. Level determines multiplier.',
  ATACK_MASTER: 'Amplifies all combo damage by its enhancement level.',
  PRISM_REFRACTOR: 'Increases laser efficiency by 1.5x.',
};
const ESKI_TR: Record<string, string> = {
  ATACK_MASTER: 'Tüm kombo hasarını geliştirme seviyesi kadar yükseltir.',
  PRISM_REFRACTOR: 'Laser verimliliğini 1,5x artırır.',
};
const FIRE = 'Every 10 APS adds a fire stack. Each fire stack adds +1 combo every 0.1s. 100s lifetime.';
const KONTROL = 'ULTIMATE_MASTER';
const KONTROL_TR = 'denetim satırı — dokunulmamalı';
const YENI_TR = ['APS_MASTER', 'OMEGATSU_MASTER', 'FIRE_MASTER'];

const DIZE = `'(?:[^'\\\\\\n]|\\\\.)*'|"(?:[^"\\\\\\n]|\\\\.)*"`;
const coz = (lit: string) => lit.slice(1, -1).replace(/\\(['"\\])/g, '$1');

/** Seed kaynağındaki doğru cümle: master'lar `start.ts`, ATACK/PRISM `item.seed.json`, TR çeviri tohumu. */
function seed(kod: string): string {
  if (kod === 'APS_MASTER' || kod === 'OMEGATSU_MASTER') {
    const m = oku('src/seed/start.ts').match(new RegExp(`itemCode: '${kod}',[\\s\\S]{0,220}?description:\\s*(${DIZE})`));
    return coz(m![1]);
  }
  const s = (JSON.parse(oku('src/seed/item.seed.json')) as Array<{ itemCode?: string; description?: string }>).find(
    x => x.itemCode === kod,
  );
  return s!.description!;
}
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

async function trYaz(kod: string, value: string) {
  await prisma.contentTranslation.upsert({
    where: { entityType_entityId_locale_field: { entityType: 'ITEM', entityId: ids[kod], locale: 'tr', field: 'description' } },
    update: { value },
    create: { entityType: 'ITEM', entityId: ids[kod], locale: 'tr', field: 'description', value },
  });
}
const trOku = async (kod: string) =>
  (await prisma.contentTranslation.findFirst({
    where: { entityType: 'ITEM', entityId: ids[kod], locale: 'tr', field: 'description' },
  }))?.value;
const esya = (itemCode: string) =>
  prisma.item.findUniqueOrThrow({ where: { itemCode }, select: { name: true, description: true } });

describe('Blok 318 — Reader onarım betiği: dört eşya açıklaması + iki TR çeviri', () => {
  beforeAll(async () => {
    expect(process.env.DATABASE_URL ?? '').toMatch(/_test(\?|$)/);
    for (const [itemCode, description] of [...Object.entries(ESKI), ['FIRE_MASTER', FIRE]]) {
      const r = await prisma.item.upsert({
        where: { itemCode },
        update: { description, name: `ad ${itemCode}` }, // paylaşılan DB'de başka süit adı değiştirmiş olabilir
        create: { itemCode, name: `ad ${itemCode}`, description, imageUrl: 'https://example.invalid/x.png', status: 'ACTIVE' },
      });
      ids[itemCode] = r.id;
    }
    const u = await prisma.item.upsert({
      where: { itemCode: KONTROL },
      update: {},
      create: { itemCode: KONTROL, name: 'ad kontrol', description: 'kontrol', imageUrl: 'https://example.invalid/x.png', status: 'ACTIVE' },
    });
    ids[KONTROL] = u.id;
    for (const [kod, v] of Object.entries(ESKI_TR)) await trYaz(kod, v);
    await trYaz(KONTROL, KONTROL_TR);
    for (const kod of YENI_TR) await prisma.contentTranslation.deleteMany({ where: { entityType: 'ITEM', entityId: ids[kod] } });
  }, 60_000);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('O1 — KURU koşu ÖNCE basar, yazmaz; bağlantı dizesi basılmaz', async () => {
    const cikti = kos(true);
    for (const [kod, v] of Object.entries(ESKI)) expect(cikti).toContain(`${kod} = "${v}"`);
    for (const [kod, v] of Object.entries(ESKI_TR)) expect(cikti).toContain(`TR ${kod} = "${v}"`);
    expect(cikti).toContain('KURU KOŞUM');
    expect(/:\/\/|postgres/i.test(cikti)).toBe(false);
    expect((await esya('APS_MASTER')).description).toBe(ESKI.APS_MASTER);
    expect(await trOku('ATACK_MASTER')).toBe(ESKI_TR.ATACK_MASTER);
  }, 120_000);

  it('O2 — yazar: dört açıklama + iki TR + üç yeni TR = seed; ad, FIRE açıklaması ve kontrol TR aynen', async () => {
    const adOnce: Record<string, string> = {};
    for (const kod of Object.keys(ESKI)) adOnce[kod] = (await esya(kod)).name;
    for (const kod of YENI_TR) expect(await trOku(kod)).toBeUndefined();
    expect(kos(false)).toContain('TOPLAM: 9');
    for (const kod of Object.keys(ESKI)) {
      const e = await esya(kod);
      expect(e.description).toBe(seed(kod));
      expect(e.name).toBe(adOnce[kod]); // betik adı yazmaz
    }
    for (const kod of Object.keys(ESKI_TR)) expect(await trOku(kod)).toBe(seedTr(kod));
    expect((await esya('FIRE_MASTER')).description).toBe(FIRE);
    for (const kod of YENI_TR) expect(await trOku(kod)).toBe(seedTr(kod));
    expect(await trOku(KONTROL)).toBe(KONTROL_TR);
  }, 120_000);

  it('O3 — ikinci koşu 0 satır yazar (idempotent)', () => {
    expect(kos(false)).toContain('TOPLAM: 0');
  }, 120_000);

  it('O4 — betikteki dokuz cümle seed kaynaklarıyla bayt bayt aynı', () => {
    const betik = oku(BETIK);
    for (const kod of Object.keys(ESKI)) expect(betik).toContain(`export YENI_${kod}="${seed(kod)}"`);
    for (const kod of [...Object.keys(ESKI_TR), ...YENI_TR]) expect(betik).toContain(`export YENI_TR_${kod}="${seedTr(kod)}"`);
  });

  it('O5 — TR satırı yoksa yaratılmaz', async () => {
    await prisma.contentTranslation.deleteMany({ where: { entityType: 'ITEM', entityId: ids.PRISM_REFRACTOR } });
    expect(kos(false)).toContain('TOPLAM: 0');
    expect(await trOku('PRISM_REFRACTOR')).toBeUndefined();
  }, 120_000);

  it('O6 — üç yeni TR satırı: yoksa yaratılır, farklıysa güncellenir, aynıysa 0', async () => {
    await prisma.contentTranslation.deleteMany({ where: { entityType: 'ITEM', entityId: ids.APS_MASTER } });
    await trYaz('FIRE_MASTER', 'eski değer');
    expect(kos(false)).toContain('TOPLAM: 2');
    expect(await trOku('APS_MASTER')).toBe(seedTr('APS_MASTER'));
    expect(await trOku('FIRE_MASTER')).toBe(seedTr('FIRE_MASTER'));
    expect(kos(false)).toContain('TOPLAM: 0');
  }, 180_000);
});
