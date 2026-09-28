/**
 * SCHEMA ADD-ONLY — M2 göçü (`…_sk_m2`) yalnız EKLER (2026-09-28)
 * `M2-MIMARI-NOTU.md` §3.1 · §7.2 `schema_add_only`.
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  S1 — Göç dosyası yalnız ekler: DROP / RENAME / ALTER COLUMN / SET NOT NULL /
 *       TRUNCATE / DELETE / UPDATE yok; mevcut tabloya eklenen her sütun
 *       `IF NOT EXISTS` ve NOT NULL ise DEFAULT'lu.
 *  S2 — İdempotent kalıp: her CREATE TYPE / ADD CONSTRAINT `duplicate_object`
 *       bloğunda, her CREATE TABLE / INDEX `IF NOT EXISTS`.
 *  S3 — Kapsam: beş tablo, altı enum, SkWallet +6, UserMissionProgress +4,
 *       `ActiveMission.keyboardRef` FK, iki kısmi tekil.
 *  S4 — Taban aynası: beş yeni tablo `0_baseline`da da yaratılır
 *       (`tests/ops/kurulum-tabani.test.ts` sözleşmesi).
 *  S5 — Tek seri, tek scroll: `SkStreak` tablosu ve `SK_*_SCROLL` kodu doğmaz
 *       (Streak KARAR · Scroll KARAR; not §7.3 mutasyonları).
 *
 * DB İSTEMEZ: kaynak metne bakar. Göçün iki kez koşması DB'de ölçüldü
 * (DURUM 2026-09-28 · S2-a).
 */
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

const KOK = join(__dirname, '../..');
const GOC = join(KOK, 'prisma/migrations/20260928120000_sk_m2/migration.sql');
const TABAN = join(KOK, 'prisma/migrations/0_baseline/migration.sql');
const SEMA = join(KOK, 'prisma/schema.prisma');

const sql = readFileSync(GOC, 'utf8');
/** Yorumları at: yasak kelime yorum içinde geçebilir ("hiçbir sütun silinmez"). */
const kod = sql
  .split('\n')
  .filter((l) => !l.trim().startsWith('--'))
  .join('\n');

const YENI_TABLOLAR = ['SkKeyboard', 'SkSeed', 'SkRoll', 'SkForgeLog', 'SkPackOpening'];
const YENI_ENUMLAR = ['SkForgeKind', 'SkTier', 'SkKeyboardStatus', 'SkRollPurpose', 'SkPackId', 'SkPackCurrency'];

describe('M2 göçü yalnız ekler', () => {
  it('S1 · DROP / RENAME / daraltma / veri yazımı yok', () => {
    expect(kod.length).toBeGreaterThan(2_000); // vakum: dosya gerçekten okundu
    expect(kod).not.toMatch(/\bDROP\b|\bRENAME\b|\bALTER\s+COLUMN\b|\bSET\s+NOT\s+NULL\b|\bTRUNCATE\b|\bDELETE\s+FROM\b|\bUPDATE\s+"/i);
    const eklemeler = kod.match(/ADD COLUMN[^\n,;]*/g) ?? [];
    expect(eklemeler.length).toBe(11); // SkWallet 6 + UserMissionProgress 4 + keyboardRef 1
    for (const e of eklemeler) {
      expect(e).toMatch(/ADD COLUMN IF NOT EXISTS/);
      if (/NOT NULL/.test(e)) expect(e).toMatch(/DEFAULT/);
    }
  });

  it('S2 · idempotent kalıp', () => {
    const tipler = kod.match(/CREATE TYPE/g) ?? [];
    const kisitlar = kod.match(/ADD CONSTRAINT/g) ?? [];
    const bloklar = kod.match(/EXCEPTION WHEN duplicate_object THEN NULL/g) ?? [];
    expect(bloklar.length).toBe(tipler.length + kisitlar.length);
    expect(kod.match(/CREATE TABLE (?!IF NOT EXISTS)/g) ?? []).toEqual([]);
    expect(kod.match(/CREATE (UNIQUE )?INDEX (?!IF NOT EXISTS)/g) ?? []).toEqual([]);
  });

  it('S3 · kapsam: 5 tablo · 6 enum · FK · kısmi tekiller', () => {
    for (const t of YENI_TABLOLAR) expect(kod).toContain(`CREATE TABLE IF NOT EXISTS "${t}"`);
    for (const e of YENI_ENUMLAR) expect(kod).toContain(`CREATE TYPE "${e}"`);
    expect(kod).toMatch(/ALTER TABLE "SkWallet" ADD COLUMN IF NOT EXISTS "clientSeed"/);
    expect(kod).toMatch(/ADD COLUMN IF NOT EXISTS "serialCounter" INTEGER NOT NULL DEFAULT 0/);
    expect(kod).toMatch(/ALTER TABLE "UserMissionProgress" ADD COLUMN IF NOT EXISTS "skGoldClaimedDay"/);
    expect(kod).toMatch(/ALTER TABLE "ActiveMission" ADD COLUMN IF NOT EXISTS "keyboardRef" TEXT/);
    expect(kod).toMatch(/"ActiveMission_keyboardRef_fkey"\s+FOREIGN KEY \("keyboardRef"\) REFERENCES "SkKeyboard"\("id"\) ON DELETE SET NULL/);
    expect(kod).toMatch(/"SkKeyboard_one_equipped_per_user" ON "SkKeyboard"\("userId"\) WHERE "equipped"/);
    expect(kod).toMatch(/"SkSeed_one_open_per_user" ON "SkSeed"\("userId"\) WHERE "revealedAt" IS NULL/);
  });

  it('S4 · taban aynası yeni tabloları yaratır', () => {
    const taban = readFileSync(TABAN, 'utf8');
    for (const t of YENI_TABLOLAR) expect(taban).toMatch(new RegExp(`CREATE TABLE "${t}"`));
    // taban mevcut tabloya sütun EKLEMEZ (onlar göçte); ayna yalnız yeni nesneler
    const ayna = taban.slice(taban.indexOf('SK (2.0) · M2 çekirdek'));
    expect(ayna.length).toBeGreaterThan(1_000);
    expect(ayna).not.toMatch(/ADD COLUMN/);
  });

  it('S5 · tek seri, tek scroll: SkStreak ve SK_*_SCROLL doğmaz', () => {
    const sema = readFileSync(SEMA, 'utf8');
    expect(sema).not.toMatch(/model SkStreak\b/);
    const gocler = readdirSync(join(KOK, 'prisma/migrations'))
      .map((d) => join(KOK, 'prisma/migrations', d, 'migration.sql'))
      .filter((f) => {
        try { readFileSync(f); return true; } catch { return false; }
      })
      .map((f) => readFileSync(f, 'utf8'))
      .join('\n');
    expect(gocler).not.toMatch(/"SkStreak"/);
    const seed = readFileSync(join(KOK, 'src/seed/sk-items.seed.ts'), 'utf8');
    expect(seed).not.toMatch(/SK_[A-Z_]*SCROLL/);
    expect(seed).not.toMatch(/itemCode: 'KEYS'/); // h.42: KEYS M3
  });
});
