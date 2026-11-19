/**
 * #204 (K07) · FK / sıralama indeksleri — kaynak metin nöbeti (DB yok).
 *
 * Eklenen dört indeks (ölçüm: sk-orkestra#204 triyajı, taban db5b9b7c):
 *  - Friend.friendId — PK `(ownerId, friendId)` `ownerId` ile başlar; `friendId`
 *    tek başına indekssizdi. `Friend_friendId_fkey` ON DELETE CASCADE →
 *    `user.service.ts` `tx.user.delete` ve `guest-prune.service.ts` toplu misafir
 *    silmesi her kullanıcı için tabloyu sıralı tarıyordu.
 *  - MissionAsset.missionId — FK CASCADE + `mission.service.ts` deleteMany/include.
 *  - Prompt.userId — FK CASCADE (kullanıcı silmesi).
 *  - Mission.createdAt — `findFirst({ orderBy: { createdAt: 'desc' } })`.
 *
 * BİLEREK EKLENMEYENLER (gerekçe):
 *  - RolePermission: sorgular `roleId` ile (`auth.ts`, `role.service.ts`) →
 *    PK `(roleId, permissionId)` öneki zaten karşılar.
 *  - AppInfo (`where: { platform }`) ve RefinementConfig (`isActive`): platform /
 *    sürüm başına birkaç satırlık tablolar; indeks bakım maliyetinden başka şey katmaz.
 */
import fs from 'fs';
import path from 'path';

const KOK = path.join(__dirname, '../..');
const oku = (rel: string) => fs.readFileSync(path.join(KOK, rel), 'utf8');
const SEMA = 'prisma/schema.prisma';
const GOC = 'prisma/migrations/20261120120000_k07_fk_indeksleri/migration.sql';
const TABAN = 'prisma/migrations/0_baseline/migration.sql';

const INDEKSLER = [
  { model: 'Friend', alan: 'friendId', ad: 'Friend_friendId_idx' },
  { model: 'MissionAsset', alan: 'missionId', ad: 'MissionAsset_missionId_idx' },
  { model: 'Prompt', alan: 'userId', ad: 'Prompt_userId_idx' },
  { model: 'Mission', alan: 'createdAt', ad: 'Mission_createdAt_idx' },
] as const;

const modelBlogu = (sema: string, model: string): string => {
  const bas = sema.indexOf(`\nmodel ${model} {`);
  expect(bas).toBeGreaterThan(-1);
  // Yorum satırı iddiayı taklit etmesin (`// @@index(...)`).
  return sema
    .slice(bas, sema.indexOf('\n}', bas))
    .split('\n')
    .filter((l) => !l.trim().startsWith('//'))
    .join('\n');
};

/** SQL yorumlarını atar (yorumdaki «DROP» iddiayı taklit etmesin). */
const yorumsuz = (sql: string) =>
  sql
    .split('\n')
    .filter((l) => !l.trim().startsWith('--'))
    .join('\n');

describe('#204 K07 indeksleri', () => {
  it('(d) VAKUM: dosyalar gerçekten okunuyor', () => {
    expect(oku(SEMA).length).toBeGreaterThan(10_000);
    expect(oku(GOC).length).toBeGreaterThan(100);
    expect(oku(TABAN).length).toBeGreaterThan(10_000);
  });

  it('(a) şemada dört @@index var', () => {
    const sema = oku(SEMA);
    for (const { model, alan } of INDEKSLER) {
      expect(modelBlogu(sema, model)).toMatch(new RegExp(`@@index\\(\\[${alan}\\]\\)`));
    }
  });

  it('(b) göç dört CREATE INDEX IF NOT EXISTS taşır; DROP / ALTER / UPDATE / CONCURRENTLY yok', () => {
    const sql = yorumsuz(oku(GOC));
    for (const { model, alan, ad } of INDEKSLER) {
      expect(sql).toContain(`CREATE INDEX IF NOT EXISTS "${ad}" ON "${model}"("${alan}");`);
    }
    expect(sql).not.toMatch(/\bDROP\b/i);
    expect(sql).not.toMatch(/\bALTER\b/i);
    expect(sql).not.toMatch(/\bUPDATE\b/i);
    expect(sql).not.toMatch(/\bCONCURRENTLY\b/i);
    expect(sql.match(/CREATE INDEX/g)?.length).toBe(4);
  });

  it('(c) 0_baseline aynası dört adı taşır', () => {
    const taban = oku(TABAN);
    for (const { model, alan, ad } of INDEKSLER) {
      expect(taban).toContain(`CREATE INDEX "${ad}" ON "${model}"("${alan}");`);
    }
  });

  it('(e) bilerek eklenmeyenler: RolePermission / AppInfo / RefinementConfig ikincil indekssiz kalır', () => {
    const sema = oku(SEMA);
    for (const model of ['RolePermission', 'AppInfo', 'RefinementConfig']) {
      expect(modelBlogu(sema, model)).not.toMatch(/@@index/);
    }
    // Gerekçe bu dosyanın başlığında yazılı.
    expect(oku('tests/ops/k07-fk-indeksleri.test.ts')).toMatch(/BİLEREK EKLENMEYENLER/);
  });
});
