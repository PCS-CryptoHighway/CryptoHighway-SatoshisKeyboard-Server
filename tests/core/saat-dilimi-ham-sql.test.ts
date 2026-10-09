/**
 * HAM SQL SAAT DİLİMİ TARAMASI — sk-tz-tarama (2026-09-29)
 *
 * ═══ KUSUR SINIFI ═══════════════════════════════════════════════════════
 * Şemadaki bütün `DateTime` sütunları `timestamp(3)` (dilimsiz) ve Prisma
 * onlara UTC duvar saati yazar. Ham SQL'de iki yol OTURUM saat dilimine kayar:
 *   1. `NOW()` (timestamptz) dilimsiz sütuna yazılınca oturumun YEREL saatine
 *      çevrilir → Europe/Istanbul oturumunda satır 3 saat ileride doğar.
 *   2. Dilimsiz sütun, Prisma'nın `timestamptz` bağladığı JS `Date`
 *      parametresiyle karşılaştırılınca sütun oturum dilimiyle yorumlanır →
 *      sınır 3 saat kayar (S4-D `sk-m3-akis`te bulundu, orada düzeltildi).
 *
 * Her test, DB oturumu Europe/Istanbul iken UTC doğruyu ister. Oturum dilimi
 * `ALTER ROLE CURRENT_USER IN DATABASE … SET timezone` ile açıkça kurulur
 * (sunucu varsayılanına güvenilmez: UTC bir makinede test vakum yeşil olurdu)
 * ve `afterAll`da önceki hâline döner. Yalnız `*_test` DB'de koşar (kilit).
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { publisher } from '../../src/core/config/redis';
import { yuksekSuIsaretiYaz, REKOR_ANAHTARLARI } from '../../src/features/user/user-record.service';
import { createClash, acceptClash, retreat, CLASH_FLAG } from '../../src/features/clash/clash.service';
import { getUsdMemoryCoreLeaderboard } from '../../src/features/memoryCore/memoryCore.service';
import { founderHunisi } from '../../scripts/report-founder-funnel.core';
import { gercekSaatte } from '../utils/gercek-saat';

const DILIM = 'Europe/Istanbul';
const SAAT_MS = 60 * 60 * 1000;
/** Yazılan zaman "şimdi"ye bu kadar yakın olmalı; kusur 3 saat kaydırır. */
const TOLERANS_MS = 60 * 1000;

let oncekiRolAyari: string | null = null;
let kullanicilar: string[] = [];
let spy: jest.SpyInstance;

async function rolDilimiKur(deger: string | null) {
  const komut =
    deger === null
      ? `EXECUTE format('ALTER ROLE CURRENT_USER IN DATABASE %I RESET timezone', current_database());`
      : `EXECUTE format('ALTER ROLE CURRENT_USER IN DATABASE %I SET timezone TO %L', current_database(), '${deger.replace(/'/g, "''")}');`;
  await prisma.$executeRawUnsafe(`DO $$ BEGIN ${komut} END $$`);
  // Ayar yalnız YENİ oturumlara geçer → havuz kapatılır, sonraki sorgu yeniden bağlanır.
  await prisma.$disconnect();
}

const yakinMi = (d: Date) => Math.abs(d.getTime() - Date.now()) < TOLERANS_MS;

beforeAll(async () => {
  await resetDatabase();
  await seed();
  kullanicilar = (await prisma.user.findMany({ take: 3, orderBy: { id: 'asc' }, select: { id: true } })).map(
    u => u.id,
  );
  expect(kullanicilar.length).toBe(3);
  await prisma.featureFlag.upsert({
    where: { key: CLASH_FLAG },
    update: { enabled: true, rolloutPercent: 100 },
    create: { key: CLASH_FLAG, enabled: true, rolloutPercent: 100, description: 'test' },
  });

  const [ayar] = await prisma.$queryRaw<{ tz: string | null }[]>`
    SELECT (SELECT substring(c FROM 'timezone=(.*)') FROM unnest(s.setconfig) c WHERE c LIKE 'timezone=%') AS tz
    FROM pg_db_role_setting s JOIN pg_database d ON d.oid = s.setdatabase
    WHERE d.datname = current_database() AND s.setrole = (SELECT oid FROM pg_roles WHERE rolname = current_user)`;
  oncekiRolAyari = ayar?.tz ?? null;
  await rolDilimiKur(DILIM);

  // 🔴 VAKUM: oturum gerçekten İstanbul'da ve yerel saat UTC'den 3 saat ileride.
  const [o] = await prisma.$queryRaw<{ tz: string; fark: number }[]>`
    SELECT current_setting('TimeZone') AS tz,
           EXTRACT(EPOCH FROM (LOCALTIMESTAMP - (now() AT TIME ZONE 'UTC')))::int AS fark`;
  expect(o).toEqual({ tz: DILIM, fark: 3 * 3600 });
}, 120000);

afterAll(async () => {
  await rolDilimiKur(oncekiRolAyari);
});

beforeEach(() => {
  spy = jest.spyOn(publisher, 'publish').mockImplementation(async () => 1) as unknown as jest.SpyInstance;
});
afterEach(() => spy.mockRestore());

describe('ham SQL saat dilimi (oturum Europe/Istanbul)', () => {
  it('UserRecord: yuksekSuIsaretiYaz createdAt/updatedAt UTC şimdi', async () => {
    const key = REKOR_ANAHTARLARI.find(k => k !== 'vow.bareChain')!;
    await yuksekSuIsaretiYaz(kullanicilar[0], key, '7');
    let r = await prisma.userRecord.findUniqueOrThrow({ where: { userId_key: { userId: kullanicilar[0], key } } });
    await gercekSaatte(async () => { // Postgres now() ↔ süreç saati: kaydırmada ölçülmez (Blok 136)
      expect(yakinMi(r.createdAt)).toBe(true);
      expect(yakinMi(r.updatedAt)).toBe(true);
    });
    // ON CONFLICT dalı da (güncelleme) UTC yazmalı.
    await prisma.userRecord.update({ where: { id: r.id }, data: { updatedAt: new Date(0) } });
    await yuksekSuIsaretiYaz(kullanicilar[0], key, '9');
    r = await prisma.userRecord.findUniqueOrThrow({ where: { id: r.id } });
    await gercekSaatte(async () => { // Postgres now() ↔ süreç saati: kaydırmada ölçülmez (Blok 136)
      expect(yakinMi(r.updatedAt)).toBe(true);
    });
  });

  it('ClashRank: maç kapanışı updatedAt UTC şimdi (INSERT + UPDATE yolları)', async () => {
    await prisma.clashRank.deleteMany({});
    const [a, b] = kullanicilar;
    const c = await createClash({ challengerId: a, opponentId: b, seed: 'tz-tohum-1' });
    await acceptClash({ clashId: c.id, userId: b });
    await retreat({ clashId: c.id, userId: a });
    const satirlar = await prisma.clashRank.findMany({ where: { userId: { in: [a, b] } } });
    expect(satirlar).toHaveLength(2);
    await gercekSaatte(async () => { // Postgres now() ↔ süreç saati: kaydırmada ölçülmez (Blok 136)
      for (const s of satirlar) expect(yakinMi(s.updatedAt)).toBe(true);
    });
  });

  it('MemoryCore sıralaması: imleçle sayfalama her kaydı bir kez verir', async () => {
    // Eşit puan (0) → sıra `createdAt`e düşer; saat dilimi yolu tam burası.
    // Havuz satırı burada saat dilimini yalıtmak için; havuzsuz çekirdeğin
    // imleçte düşmesi ayrı kusurdu → tests/leaderboard/memory-core-imlec-havuzsuz.test.ts.
    await prisma.memoryCore.deleteMany({});
    for (const userId of kullanicilar) {
      const mc = await prisma.memoryCore.create({ data: { userId } });
      await prisma.memoryCorePoolBalance.create({ data: { memoryCoreId: mc.id, pool: 'MAIN', p1xBalance: 0 } });
    }
    const hepsi = (await prisma.memoryCore.findMany({ select: { id: true } })).map(m => m.id).sort();
    expect(hepsi.length).toBeGreaterThanOrEqual(3);

    const gorulen: string[] = [];
    let cursor: string | undefined;
    for (let i = 0; i < hepsi.length + 2; i++) {
      const sayfa = await getUsdMemoryCoreLeaderboard({ cursor, limit: 1 });
      if (sayfa.data.length === 0) break;
      gorulen.push(...sayfa.data.map(d => d.id));
      cursor = sayfa.cursor;
    }
    expect([...gorulen].sort()).toEqual(hepsi);
  });

  it('Founder hunisi raporu: "son N saat" sınırı UTC', async () => {
    await prisma.analyticsEvent.deleteMany({ where: { name: 'founder_offer_view' } });
    const simdi = Date.now();
    await prisma.analyticsEvent.createMany({
      data: [
        { name: 'founder_offer_view', userId: kullanicilar[0], createdAt: new Date(simdi - 1 * SAAT_MS) },
        { name: 'founder_offer_view', userId: kullanicilar[1], createdAt: new Date(simdi - 5 * SAAT_MS) },
      ],
    });
    const h = await founderHunisi(new Date(simdi - 2 * SAAT_MS));
    expect(h.viewers).toBe(1);
  });
});
