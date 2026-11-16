/**
 * SCROLL AÇIKLAMASI ONARIM BETİĞİ (Onay 288 G15 · KARAR 120 a) — gerçek izole `_test` DB.
 *
 * Master seed `update: {}` olduğu için var olan DB satırı seed'le düzelmez; Reader
 * `scripts/scroll-aciklama-288-onar.sh` koşar. Bu test betiği KENDİ `_test` DB'sinde
 * (`ESYA_DB_URL` = süreç ortamındaki izole adres; değer basılmaz) sınar:
 *   O1 bayraksız koşu (varsayılan KURU=1) ÖNCE basar, yazmaz; bağlantı dizesi basılmaz;
 *      KURU=1 de yazmaz · O2 KURU=0 yazar: iki EN açıklama = seed, iki TR satırı yaratılır
 *      (= ITEM_TR); ad ve kontrol eşyası aynen · O3 ikinci koşu 0 (idempotent) · O4 EN değeri
 *      ESKİ değilse, TR satırı başka değer taşıyorsa dokunulmaz · O5 betik + iki seed dosyası
 *      + ITEM_TR bayt bayt aynı · O6 `_test` dışı ESYA_DB_URL reddedilir.
 * Paylaşılan satırlar afterAll'da önceki hâline döner (bu süitin yarattıkları silinir).
 */
import { execFileSync, spawnSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';
import prisma from '../../src/core/config/db';

const KOK = join(__dirname, '../..');
const BETIK = 'scripts/scroll-aciklama-288-onar.sh';
const oku = (yol: string) => readFileSync(join(KOK, yol), 'utf-8');

const KODLAR = ['REFINEMENT_BOOST_SCROLL', 'REFINEMENT_COPY_SCROLL'] as const;
type Kod = (typeof KODLAR)[number];
const ESKI: Record<Kod, string> = {
  REFINEMENT_BOOST_SCROLL: 'Increases the success chance of your next refinement attempt. Use up to 5 per try.',
  REFINEMENT_COPY_SCROLL: 'A special scroll that acts as a duplicate of the item you are refining. Required for Paragon levels.',
};
const KONTROL = 'REFINE_MASTER'; // aynı ESKİ cümleyi taşıyan BAŞKA eşya — betik ona dokunmaz

const DIZE = `'(?:[^'\\\\\\n]|\\\\.)*'|"(?:[^"\\\\\\n]|\\\\.)*"`;
const coz = (lit: string) => lit.slice(1, -1).replace(/\\(['"\\])/g, '$1');
const seedEn = (yol: string, kod: Kod) =>
  coz(oku(yol).match(new RegExp(`itemCode: '${kod}',[\\s\\S]{0,220}?description:\\s*(${DIZE})`))![1]);
const seedTr = (kod: Kod) => coz(oku('src/seed/content-translation.seed.ts').match(new RegExp(`\\b${kod}:\\s*(${DIZE})`))![1]);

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

const ids: Record<string, string> = {};
type Once = { yaratildi: boolean; name: string; description: string; tr: string | undefined };
const once: Record<string, Once> = {};

const esya = (itemCode: string) => prisma.item.findUniqueOrThrow({ where: { itemCode }, select: { name: true, description: true } });
const trAnahtar = (kod: string) => ({ entityType: 'ITEM', entityId: ids[kod], locale: 'tr', field: 'description' });
const trOku = async (kod: string) => (await prisma.contentTranslation.findFirst({ where: trAnahtar(kod) }))?.value;
async function trYaz(kod: string, value: string) {
  await prisma.contentTranslation.upsert({
    where: { entityType_entityId_locale_field: trAnahtar(kod) },
    update: { value },
    create: { ...trAnahtar(kod), value },
  });
}

describe('Onay 288 G15 — Reader onarım betiği: Boost / Copy Scroll açıklaması (EN + TR)', () => {
  beforeAll(async () => {
    expect(process.env.DATABASE_URL ?? '').toMatch(/_test(\?|$)/);
    for (const kod of [...KODLAR, KONTROL]) {
      const var_ = await prisma.item.findUnique({ where: { itemCode: kod }, select: { id: true, name: true, description: true } });
      const aciklama = kod === KONTROL ? ESKI.REFINEMENT_BOOST_SCROLL : ESKI[kod as Kod];
      const r = await prisma.item.upsert({
        where: { itemCode: kod },
        update: { description: aciklama },
        create: { itemCode: kod, name: `ad ${kod}`, description: aciklama, imageUrl: 'https://example.invalid/x.png', status: 'ACTIVE' },
      });
      ids[kod] = r.id;
      once[kod] = {
        yaratildi: !var_,
        name: var_?.name ?? r.name,
        description: var_?.description ?? aciklama,
        tr: undefined,
      };
      once[kod].tr = await trOku(kod);
    }
    for (const kod of KODLAR) await prisma.contentTranslation.deleteMany({ where: trAnahtar(kod) });
  }, 60_000);

  afterAll(async () => {
    for (const kod of [...KODLAR, KONTROL]) {
      await prisma.contentTranslation.deleteMany({ where: trAnahtar(kod) });
      const o = once[kod];
      if (!o) continue;
      if (o.tr !== undefined) await trYaz(kod, o.tr);
      if (o.yaratildi) await prisma.item.deleteMany({ where: { itemCode: kod } });
      else await prisma.item.update({ where: { itemCode: kod }, data: { description: o.description } });
    }
    await prisma.$disconnect();
  });

  it('O1 — bayraksız koşu (varsayılan KURU=1) ve KURU=1 ÖNCE basar, yazmaz; bağlantı dizesi basılmaz', async () => {
    for (const kuru of [undefined, '1'] as const) {
      const cikti = kos(kuru);
      for (const kod of KODLAR) {
        expect(cikti).toContain(`${kod} = "${ESKI[kod]}"`);
        expect(cikti).toContain(`TR ${kod} = (satır yok)`);
      }
      expect(cikti).toContain('KURU KOŞUM');
      expect(cikti).not.toContain('── YAZ');
      expect(/:\/\/|postgres/i.test(cikti)).toBe(false);
    }
    for (const kod of KODLAR) {
      expect((await esya(kod)).description).toBe(ESKI[kod]);
      expect(await trOku(kod)).toBeUndefined();
    }
  }, 240_000);

  it('O2 — KURU=0 yazar: iki EN = seed, iki TR satırı yaratılır = ITEM_TR; ad ve kontrol eşyası aynen', async () => {
    const adOnce: Record<string, string> = {};
    for (const kod of KODLAR) adOnce[kod] = (await esya(kod)).name;
    const cikti = kos('0');
    expect(cikti).toContain('TOPLAM: 4');
    expect(/:\/\/|postgres/i.test(cikti)).toBe(false);
    for (const kod of KODLAR) {
      const e = await esya(kod);
      expect(e.description).toBe(seedEn('src/seed/start.ts', kod));
      expect(e.name).toBe(adOnce[kod]);
      expect(await trOku(kod)).toBe(seedTr(kod));
    }
    expect((await esya(KONTROL)).description).toBe(ESKI.REFINEMENT_BOOST_SCROLL);
  }, 120_000);

  it('O3 — ikinci koşu 0 satır yazar (idempotent)', () => {
    const cikti = kos('0');
    expect(cikti).toContain('TOPLAM: 0');
    expect(cikti).toContain('aynı, yazılmadı: 0');
  }, 120_000);

  it('O4 — EN değeri ESKİ değilse, TR satırı başka değer taşıyorsa dokunulmaz', async () => {
    await prisma.item.update({ where: { itemCode: 'REFINEMENT_BOOST_SCROLL' }, data: { description: 'elle düzeltildi' } });
    await trYaz('REFINEMENT_COPY_SCROLL', 'elle yazılmış TR');
    const cikti = kos('0');
    expect(cikti).toContain('TOPLAM: 0');
    expect(cikti).toContain('TR REFINEMENT_COPY_SCROLL → başka değer var, DOKUNULMADI: 0');
    expect((await esya('REFINEMENT_BOOST_SCROLL')).description).toBe('elle düzeltildi');
    expect(await trOku('REFINEMENT_COPY_SCROLL')).toBe('elle yazılmış TR');
  }, 120_000);

  it('O5 — betikteki eski + yeni cümleler: iki seed dosyası ve ITEM_TR ile bayt bayt aynı', () => {
    const betik = oku(BETIK);
    for (const kod of KODLAR) {
      const en = seedEn('src/seed/start.ts', kod);
      expect(seedEn('src/seed/master-items.seed.ts', kod)).toBe(en);
      expect(betik).toContain(`export YENI_${kod}="${en}"`);
      expect(betik).toContain(`export ESKI_${kod}="${ESKI[kod]}"`);
      expect(betik).toContain(`export YENI_TR_${kod}="${seedTr(kod)}"`);
    }
    expect(betik).toMatch(/^KURU="\$\{KURU:-1\}"$/m); // varsayılan yalnız okur
  });

  it('O6 — _test dışı ESYA_DB_URL reddedilir, hiçbir şey okunmaz', () => {
    const r = spawnSync('bash', [BETIK, 'dev'], {
      cwd: KOK,
      env: { ...process.env, ESYA_DB_URL: 'postgresql://x@127.0.0.1:5433/cryptohighway_sk', KURU: '0' },
      encoding: 'utf-8',
      timeout: 30_000,
      killSignal: 'SIGKILL',
    });
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('yalnız _test DB için');
    expect(r.stdout).not.toContain('ÖNCE');
  });
});
