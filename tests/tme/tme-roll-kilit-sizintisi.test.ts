/**
 * TME roll kilidi SIZMAZ — 2026-10-02.
 *
 * ═══ NEDEN VAR ════════════════════════════════════════════════════════════
 * Tam süitte (dal `sk-royale-yaris`, 2026-10-01) `tme.cron` 3 testle kırmızı
 * düştü: ilk dört test geçti, CHUNK'tan itibaren her parti `skipped: true`
 * aldı ve testin `holder`ı kilidi alamadı. Kilidi tutan, aynı dosyanın kendi
 * Prisma havuzundaki bir bağlantıydı (dosya bitince `$disconnect` bıraktı,
 * sonraki dosyalar yeşildi).
 *
 * Kök (ölçüldü): `rollTmeDays` oturum düzeyi `pg_try_advisory_lock`u bir
 * `$queryRaw` ile, `pg_advisory_unlock`u AYRI bir `$queryRaw` ile yapıyordu.
 * Havuz ikisini aynı bağlantıya vermek zorunda değil. Unlock başka bağlantıya
 * düşünce `false` döner (`.catch` yutuyordu) ve kilit ilk bağlantıda kalır.
 *   · eşzamanlı sorgu yokken: 200 partide sızıntı 0 (önceki sonda bu yüzden
 *     boş döndü) — ama yük altında ardışık iki sorgu 3000'de 3 kez farklı
 *     backend'e düştü;
 *   · aynı istemcide TEK eşzamanlı sorgu döngüsüyle: 200 partinin 92'si sızdı;
 *     üç döngüyle 134'ü (yük ~170). Düşük yükte (~180) kalıbın 200 turunun
 *     55'inde unlock başka backend'e düştü → `false` → kilit, kilidi alan
 *     backend'de kaldı (55/55). Üretimde cron'lar ve HTTP aynı istemciyi paylaşır.
 *   · sızan kilit boşta 330 sn yaşadı; havuz o bağlantıyı kapatmadı.
 * Sızan kilit, bağlantı yaşadıkça her partiyi `skipped` yapar: cron SESSİZCE
 * durur (`processTmeRoll` skipped'i loglamaz).
 *
 * Onarım: kilit `pg_try_advisory_xact_lock` ile tek interactive transaction'da
 * alınır; commit/rollback onu Postgres'in kendisi bırakır.
 *
 * ═══ NE ÇİVİLENİR ═════════════════════════════════════════════════════════
 *   K1 · Gürültülü havuzda hiçbir partiden sonra kilit kalmaz. Aynı gürültü
 *        altında eski kalıp (lock → sorgu → ayrı unlock) KONTROL olarak koşar
 *        ve en az bir kez sızmak ZORUNDADIR — sızmazsa gürültü havuzu
 *        ayrıştırmıyor demektir ve test "ÖLÇÜLEMEDİ" ile kırmızı düşer.
 *   K2 · Parti sürerken (satır kilidinde duraklatılmış) ikinci parti kilidi
 *        ALAMAZ; parti bitince kilit kalmaz. Kilidi alıp hemen bırakan bir
 *        "onarım" (kısa transaction) burada yakalanır.
 *   K3 · Zaman bütçesi bitince parti yeni oyuncuya başlamaz, loglar, kilidi
 *        bırakır; kalan oyuncular sonraki partide devredilir.
 *   K4 · Parti hata atarsa da kilit kalmaz.
 *   K5 · Kilit transaction'ı Prisma'nın 5 sn varsayılanıyla açılmaz (aşılırsa
 *        Prisma geri alır, kilit parti sürerken düşer); tavan bütçeden büyüktür.
 */

import prisma from '../../src/core/config/db';
import logger from '../../src/core/config/logger';
import {
  TME_ROLL_ADVISORY_LOCK_KEY,
  TME_ROLL_LOCK_TX_TIMEOUT_MS,
  TME_ROLL_TIME_BUDGET_MS,
  rollTmeDays,
} from '../../src/features/tme/tme.service';
import { DAY_MS } from '../../src/utils/time';
import { resetDatabase } from '../utils/resetDatabase';

const D0 = new Date('2026-08-02T21:00:00Z');
const AFTER_D0 = new Date(D0.getTime() + DAY_MS + 60_000);

/** Eski kalıbın kontrolü için AYRI anahtar — TME'nin kilidine dokunmaz. */
const KONTROL_ANAHTARI = 872_310_042;

let seq = 0;
async function seedDueUser(tag: string): Promise<string> {
  seq += 1;
  const id = `tmek${String(seq).padStart(3, '0')}${tag}`.slice(0, 40);
  await prisma.user.create({
    data: {
      id,
      username: id.toLowerCase(),
      email: `${id.toLowerCase()}@cryptohighway.com`,
      name: id,
      identities: { email: [`${id.toLowerCase()}@cryptohighway.com`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
    },
  });
  await prisma.tmeState.create({
    data: {
      userId: id,
      dayAnchorHourUtc: D0.getUTCHours(),
      currentDayKeyUtc: D0,
      nextRollAt: new Date(D0.getTime() + DAY_MS),
    },
  });
  await prisma.tmeDay.create({
    data: {
      userId: id,
      dayKeyUtc: D0,
      planVolume: 2,
      sessionsToday: 2,
      sessionTargetSnap: 1,
      extraTargetSnap: 1,
    },
  });
  return id;
}

/**
 * Anahtarı tutan backend'ler — bu veritabanında, hangi düzeyde olursa olsun.
 * `pg_locks` her bağlantıdan bütün oturumları gösterir; ayrı istemci gerekmez.
 * Anahtar < 2^32: `classid` 0, `objid` anahtar, `objsubid` 1 (bigint biçimi).
 */
async function kilitSahipleri(anahtar: number): Promise<number[]> {
  const rows = await prisma.$queryRawUnsafe<Array<{ pid: number }>>(
    `SELECT pid FROM pg_locks
      WHERE locktype = 'advisory' AND classid = 0 AND objid = ${Number(anahtar)}
        AND objsubid = 1 AND granted
        AND database = (SELECT oid FROM pg_database WHERE datname = current_database())`,
  );
  return rows.map(r => r.pid);
}

/** Aynı istemcide eşzamanlı sorgu döngüleri — üretimde cron + HTTP'nin yaptığı. */
function gurultuBaslat(donguSayisi: number): () => Promise<void> {
  let dur = false;
  const donguler = Array.from({ length: donguSayisi }, async () => {
    while (!dur) await prisma.$queryRaw`SELECT pg_sleep(0.002)::text AS s`;
  });
  return async () => {
    dur = true;
    await Promise.all(donguler);
  };
}

/** ESKİ KALIP — kontrol: oturum kilidi al, partinin ilk sorgusu, ayrı unlock. */
async function eskiKalipSizdiMi(): Promise<boolean> {
  const got = await prisma.$queryRaw<Array<{ locked: boolean }>>`
    SELECT pg_try_advisory_lock(${KONTROL_ANAHTARI}::bigint) AS locked`;
  if (!got[0]?.locked) throw new Error('kontrol kilidi alınamadı — önceki tur temizlenmemiş');
  await prisma.tmeState.findMany({ take: 1, select: { userId: true } });
  await prisma.$queryRaw`SELECT pg_advisory_unlock(${KONTROL_ANAHTARI}::bigint)::text AS ok`;
  return (await kilitSahipleri(KONTROL_ANAHTARI)).length > 0;
}

async function bekle(kosul: () => Promise<boolean>, ms: number): Promise<boolean> {
  const son = Date.now() + ms;
  while (Date.now() < son) {
    if (await kosul()) return true;
    await new Promise(r => setTimeout(r, 25));
  }
  return false;
}

/** Bu veritabanında `TmeState` satır kilidinde bekleyen bir backend var mı? */
async function satirKilidindeBekleyen(): Promise<boolean> {
  const rows = await prisma.$queryRawUnsafe<Array<{ n: number }>>(
    `SELECT count(*)::int AS n FROM pg_stat_activity
      WHERE datname = current_database() AND wait_event_type = 'Lock'
        AND query LIKE '%"TmeState"%FOR UPDATE%'`,
  );
  return (rows[0]?.n ?? 0) > 0;
}

beforeAll(async () => {
  await resetDatabase();
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('tme roll kilidi — sızıntı yok', () => {
  it('K1 · gürültülü havuzda hiçbir partiden sonra kilit kalmaz (kontrol: eski kalıp sızar)', async () => {
    // ── KONTROL: aynı gürültü eski kalıbı sızdırıyor mu? ──
    let durdur = gurultuBaslat(1);
    let kontrolTur = 0;
    let kontrolSizdi = false;
    try {
      while (!kontrolSizdi && kontrolTur < 300) {
        kontrolTur += 1;
        kontrolSizdi = await eskiKalipSizdiMi();
      }
    } finally {
      await durdur();
    }
    // Sızan kontrol kilidi bağlantılar kapanınca gider (kalırsa sonraki iddialar kirlenir).
    await prisma.$disconnect();
    expect(await kilitSahipleri(KONTROL_ANAHTARI)).toEqual([]);
    if (!kontrolSizdi) {
      throw new Error(
        `ÖLÇÜLEMEDİ: ${kontrolTur} turda eski kalıp hiç sızmadı — gürültü havuzu ayrıştırmıyor, K1 kör.`,
      );
    }

    // ── ASIL: aynı gürültü altında rollTmeDays ──
    const kullanicilar = [await seedDueUser('k1a'), await seedDueUser('k1b'), await seedDueUser('k1c')];
    const ihlaller: string[] = [];
    let islenen = 0;
    durdur = gurultuBaslat(1);
    try {
      for (let i = 0; i < 100; i++) {
        const res = await rollTmeDays(AFTER_D0);
        islenen += res.processed;
        if (res.skipped) ihlaller.push(`parti ${i}: skipped`);
        const sahipler = await kilitSahipleri(TME_ROLL_ADVISORY_LOCK_KEY);
        if (sahipler.length) ihlaller.push(`parti ${i} sonrası kilit backend ${sahipler.join(',')}'de`);
      }
    } finally {
      await durdur();
    }
    expect({ ihlaller, islenen }).toEqual({ ihlaller: [], islenen: kullanicilar.length });
    expect(kontrolTur).toBeGreaterThanOrEqual(1);
  }, 180000);

  it('K2 · parti sürerken ikinci parti kilidi ALAMAZ; parti bitince kilit kalmaz', async () => {
    await prisma.tmeDay.deleteMany({});
    await prisma.tmeState.deleteMany({});
    const u = await seedDueUser('k2');

    // u'nun satırını başka transaction'da tut → R1'in devri FOR UPDATE'te bekler.
    let birak: () => void = () => undefined;
    const kapi = new Promise<void>(r => (birak = r));
    let tutuldu: () => void = () => undefined;
    const tutuyor = new Promise<void>(r => (tutuldu = r));
    const engel = prisma.$transaction(
      async tx => {
        await tx.$queryRaw`SELECT 1 FROM "TmeState" WHERE "userId" = ${u} FOR UPDATE`;
        tutuldu();
        await kapi;
      },
      { timeout: 60_000 },
    );
    await tutuyor;

    const r1 = rollTmeDays(AFTER_D0);
    let saat: NodeJS.Timeout | undefined;
    try {
      // Ön koşul: R1 partinin İÇİNDE, devirde duraklamış. Görülmezse K2 kör.
      if (!(await bekle(satirKilidindeBekleyen, 10_000))) {
        throw new Error('ÖLÇÜLEMEDİ: R1 devirde (satır kilidinde) beklerken görülmedi.');
      }
      // Asıl iddia 1: parti sürerken kilit TUTULUYOR.
      expect(await kilitSahipleri(TME_ROLL_ADVISORY_LOCK_KEY)).toHaveLength(1);

      // Asıl iddia 2: ikinci parti kilidi alamaz (alırsa o da devirde takılır → süre).
      const r2 = await Promise.race([
        rollTmeDays(AFTER_D0),
        new Promise<never>((_, red) => {
          saat = setTimeout(
            () => red(new Error('R2 kilidi aldı ve devirde bekliyor — parti kilidi TUTMUYOR')),
            5_000,
          );
        }),
      ]);
      expect(r2).toEqual({ processed: 0, skipped: true });
    } finally {
      clearTimeout(saat);
      birak();
      await engel;
    }

    expect(await r1).toEqual({ processed: 1, skipped: false });
    expect(await kilitSahipleri(TME_ROLL_ADVISORY_LOCK_KEY)).toEqual([]);
    expect((await prisma.tmeState.findUnique({ where: { userId: u } }))?.debt).toBe(2);
  }, 60000);

  it('K3 · bütçe bitince parti yeni oyuncuya başlamaz, loglar ve kilidi bırakır', async () => {
    await prisma.tmeDay.deleteMany({});
    await prisma.tmeState.deleteMany({});
    const a = await seedDueUser('k3a');
    const b = await seedDueUser('k3b');
    const warn = jest.spyOn(logger, 'warn');
    try {
      const kesik = await rollTmeDays(AFTER_D0, 500, 50, 0);
      expect(kesik).toEqual({ processed: 0, skipped: false });
      expect(warn).toHaveBeenCalledWith('tme.roll.budget_reached', { processed: 0, budgetMs: 0 });
    } finally {
      warn.mockRestore();
    }
    expect(await kilitSahipleri(TME_ROLL_ADVISORY_LOCK_KEY)).toEqual([]);
    for (const u of [a, b]) {
      expect((await prisma.tmeState.findUnique({ where: { userId: u } }))?.debt).toBe(0);
    }

    const tam = await rollTmeDays(AFTER_D0);
    expect(tam).toEqual({ processed: 2, skipped: false });
    for (const u of [a, b]) {
      expect((await prisma.tmeState.findUnique({ where: { userId: u } }))?.debt).toBe(2);
    }
  });

  it('K4 · parti hata atarsa da kilit kalmaz; sonraki parti işini yapar', async () => {
    await prisma.tmeDay.deleteMany({});
    await prisma.tmeState.deleteMany({});
    const u = await seedDueUser('k4');
    const findMany = jest
      .spyOn(prisma.tmeState, 'findMany')
      .mockRejectedValueOnce(new Error('k4: tarama düştü'));
    try {
      await expect(rollTmeDays(AFTER_D0)).rejects.toThrow('k4: tarama düştü');
    } finally {
      findMany.mockRestore();
    }
    expect(await kilitSahipleri(TME_ROLL_ADVISORY_LOCK_KEY)).toEqual([]);
    expect(await rollTmeDays(AFTER_D0)).toEqual({ processed: 1, skipped: false });
    expect((await prisma.tmeState.findUnique({ where: { userId: u } }))?.debt).toBe(2);
  });

  it('K5 · kilit transaction\'ı uzun tavanla açılır; bütçe tavandan önce biter', async () => {
    expect(TME_ROLL_TIME_BUDGET_MS).toBeLessThan(TME_ROLL_LOCK_TX_TIMEOUT_MS);
    const tx = jest.spyOn(prisma, '$transaction');
    try {
      await rollTmeDays(AFTER_D0);
      // İlk $transaction çağrısı kilidi taşıyandır (oyuncu devirleri sonra gelir).
      expect(tx.mock.calls[0]?.[1]).toEqual({ maxWait: 10_000, timeout: TME_ROLL_LOCK_TX_TIMEOUT_MS });
    } finally {
      tx.mockRestore();
    }
  });
});
