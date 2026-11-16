/**
 * H2O AÇIKLAMASI ONARIM BETİĞİ (Onay 290 (3a) · plan § 0.3 «Canlı dil») — gerçek izole `_test` DB.
 *
 * `sk-items.seed.ts` upsert'ü `update: {}` olduğu için var olan DB satırı seed'le düzelmez;
 * orkestra `scripts/h2o-aciklama-290-onar.sh` koşar. Bu test betiği KENDİ `_test` DB'sinde
 * (`ESYA_DB_URL` = süreç ortamındaki izole adres; değer basılmaz) sınar:
 *   O1 bayraksız koşu (varsayılan KURU=1) ve KURU=1 ÖNCE basar, yazmaz; bağlantı dizesi basılmaz
 *   O2 KURU=0 yazar: EN açıklama = seed; ad, TR çeviri satırı ve kontrol eşyası aynen
 *   O3 ikinci koşu 0 (idempotent) · O4 EN değeri ESKİ değilse dokunulmaz
 *   O5 betikteki eski + yeni cümle: seed + git geçmişi + okur baytı (sha256[:12]) ile aynı
 *   O6 `_test` dışı ESYA_DB_URL reddedilir.
 * Paylaşılan satırlar afterAll'da önceki hâline döner (bu süitin yarattıkları silinir).
 */
import { execFileSync, spawnSync } from 'child_process';
import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';
import prisma from '../../src/core/config/db';
import { SK_ITEMS } from '../../src/seed/sk-items.seed';

const KOK = join(__dirname, '../..');
const BETIK = 'scripts/h2o-aciklama-290-onar.sh';
const oku = (yol: string) => readFileSync(join(KOK, yol), 'utf-8');
const sha12 = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 12);

const KOD = 'H2O';
const ESKI = 'In-game currency for packs and Craft batteries. Stored in hundredths.';
const KONTROL = 'SK_COSMETIC'; // aynı ESKİ cümleyi taşıyan BAŞKA eşya — betik ona dokunmaz
const TR_DEGER = 'Paketler ve Ranked bataryaları için oyun içi para birimi. Yüzde birlik birimlerle tutulur.';
const seedEn = () => SK_ITEMS.find((i) => i.itemCode === KOD)!.description as string;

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

describe('Onay 290 (3a) — onarım betiği: H2O EN açıklaması (Craft → Ranked), TR satırı dokunulmaz', () => {
  beforeAll(async () => {
    expect(process.env.DATABASE_URL ?? '').toMatch(/_test(\?|$)/);
    for (const kod of [KOD, KONTROL]) {
      const var_ = await prisma.item.findUnique({ where: { itemCode: kod }, select: { id: true, name: true, description: true } });
      const r = await prisma.item.upsert({
        where: { itemCode: kod },
        update: { description: ESKI },
        create: { itemCode: kod, name: `ad ${kod}`, description: ESKI, imageUrl: '', status: 'ACTIVE' },
      });
      ids[kod] = r.id;
      once[kod] = { yaratildi: !var_, name: var_?.name ?? r.name, description: var_?.description ?? ESKI, tr: undefined };
      once[kod].tr = await trOku(kod);
    }
    await trYaz(KOD, TR_DEGER);
  }, 60_000);

  afterAll(async () => {
    for (const kod of [KOD, KONTROL]) {
      const o = once[kod];
      if (!o) continue;
      await prisma.contentTranslation.deleteMany({ where: trAnahtar(kod) });
      if (o.tr !== undefined) await trYaz(kod, o.tr);
      if (o.yaratildi) await prisma.item.deleteMany({ where: { itemCode: kod } });
      else await prisma.item.update({ where: { itemCode: kod }, data: { description: o.description } });
    }
    await prisma.$disconnect();
  });

  it('O1 — bayraksız koşu (varsayılan KURU=1) ve KURU=1 ÖNCE basar, yazmaz; bağlantı dizesi basılmaz', async () => {
    for (const kuru of [undefined, '1'] as const) {
      const cikti = kos(kuru);
      expect(cikti).toContain(`H2O = "${ESKI}"`);
      expect(cikti).toContain(`TR H2O = "${TR_DEGER}" (dokunulmaz)`);
      expect(cikti).toContain('KURU KOŞUM');
      expect(cikti).not.toContain('── YAZ');
      expect(/:\/\/|postgres/i.test(cikti)).toBe(false);
    }
    expect((await esya(KOD)).description).toBe(ESKI);
  }, 240_000);

  it('O2 — KURU=0 yazar: EN = seed; ad, TR çeviri satırı ve kontrol eşyası aynen', async () => {
    const adOnce = (await esya(KOD)).name;
    const cikti = kos('0');
    expect(cikti).toContain('TOPLAM: 1');
    expect(cikti).toContain(`H2O = "${seedEn()}"`);
    expect(/:\/\/|postgres/i.test(cikti)).toBe(false);
    const e = await esya(KOD);
    expect(e.description).toBe(seedEn());
    expect(e.name).toBe(adOnce);
    expect(await trOku(KOD)).toBe(TR_DEGER);
    expect((await esya(KONTROL)).description).toBe(ESKI);
  }, 120_000);

  it('O3 — ikinci koşu 0 satır yazar (idempotent)', () => {
    const cikti = kos('0');
    expect(cikti).toContain('TOPLAM: 0');
  }, 120_000);

  it('O4 — EN değeri ESKİ değilse (elle düzeltilmiş) dokunulmaz', async () => {
    await prisma.item.update({ where: { itemCode: KOD }, data: { description: 'elle düzeltildi' } });
    const cikti = kos('0');
    expect(cikti).toContain('TOPLAM: 0');
    expect((await esya(KOD)).description).toBe('elle düzeltildi');
    expect(await trOku(KOD)).toBe(TR_DEGER);
  }, 120_000);

  it('O5 — betikteki eski + yeni cümle: seed, TR seed ve okur baytı (sha256[:12]) ile aynı', () => {
    const betik = oku(BETIK);
    expect(betik).toContain(`export YENI_H2O="${seedEn()}"`);
    expect(betik).toContain(`export ESKI_H2O="${ESKI}"`);
    expect(sha12(seedEn())).toBe('8cc84b20d2ae'); // DENETIM-TR-ONAY-290 (3a) yeni · 70/70
    expect(sha12(ESKI)).toBe('93d7b6ca487c'); // satırdaki eski · 69/69
    expect(sha12(TR_DEGER)).toBe('85c9e50c85dc'); // TR değişmez · 90/94
    expect(oku('src/seed/content-translation.seed.ts')).toContain(`H2O: '${TR_DEGER}'`);
    expect(betik).not.toMatch(/contentTranslation\.(create|update|upsert|delete)/); // TR'ye yazım yok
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
