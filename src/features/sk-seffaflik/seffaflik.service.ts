/**
 * SK ŞEFFAFLIK — servis + günlük rollup (M3 · S4-D, 2026-09-28; M3-MIMARI-NOTU §4.1 · §4.2 · §5.7)
 * ══════════════════════════════════════════════════════════════════════════
 *
 *   GET /sk/transparency            bugün (canlı, imzasız, `partial`) + son 30 gün
 *   GET /sk/transparency/day/:day   bir günün tam izi (tür başına satır)
 *   cron `sk.treasury.rollup`       00:10 UTC — dünü ve eksik günleri yazar
 *
 * Kural `seffaflik.rules.ts`. Satırlar yalnız `EconomyMutation`dan toplanır
 * (tek istisna `burnedP1x`, rules başlığında). Bugünün satırı TABLOYA
 * YAZILMAZ: gün kapanmadan yazılan toplam, "günün toplamı" diye okunurdu.
 * Oyunun ilk SK mutasyonundan önceki günler için satır doğmaz (oyun yokken
 * "0" yazmak, olmayan bir günü varmış gibi gösterirdi); ilk günden sonraki
 * sessiz günler `rows: 0` ile yazılır — defter o gün gerçekten boştu.
 */
import { createPublicKey, sign, verify } from 'crypto';

import { Prisma } from '@prisma/client';

import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { kesinJsonYaz } from '../../utils/kesinJson';
import { imzaAnahtari } from '../sk-terminal/terminal.imza';
import {
  GUN_MS,
  KEYS_BASIM_TURU,
  SATIR_ADLARI,
  SEFFAFLIK_GUN_SAYISI,
  SEFFAFLIK_IMZA_SURUMU,
  SEFFAFLIK_ONEKI,
  dolar,
  gunAdi,
  gunBasi,
  gunKanonu,
  gunuKur,
  havuzOdemeYuzdesi,
  mikro,
  mikrodanDize,
  type GunToplami,
  type SatirAdi,
  type TurHaritasi,
} from './seffaflik.rules';

const ONEK = `${SEFFAFLIK_ONEKI}%`;

// ⚠ SAAT DİLİMİ: `createdAt` `timestamp(3)` (dilimsiz, Prisma UTC yazar); JS `Date`
//   parametresi `timestamptz` gider ve dilimsiz sütunla OTURUMUN saat dilimiyle
//   karşılaştırılır. Test DB'sinde gün sınırı bu yüzden 3 saat kaydı (ölçüldü:
//   14 satırın 1'i sayıldı). Her ham karşılaştırma `AT TIME ZONE 'UTC'` taşır.

// ── Toplama (tek gün) ───────────────────────────────────────────────────────
async function turHaritasi(bas: Date, son: Date): Promise<TurHaritasi> {
  const temel = await prisma.$queryRaw<{ kind: string; rows: number; p1x: Prisma.Decimal | null; gold: number | null }[]>`
    SELECT "kind", COUNT(*)::int AS "rows", SUM("deltaP1x") AS "p1x", SUM(GREATEST("deltaGold", 0))::int AS "gold"
    FROM "EconomyMutation"
    WHERE "idempotencyKey" LIKE ${ONEK} AND ("createdAt" AT TIME ZONE 'UTC') >= ${bas} AND ("createdAt" AT TIME ZONE 'UTC') < ${son}
    GROUP BY "kind"`;
  const h2o = await prisma.$queryRaw<{ kind: string; h2o: Prisma.Decimal | null }[]>`
    SELECT em."kind", SUM((i->>'quantity')::numeric) AS "h2o"
    FROM "EconomyMutation" em,
         jsonb_array_elements(CASE WHEN jsonb_typeof(em."itemsJson") = 'array' THEN em."itemsJson" ELSE '[]'::jsonb END) AS i
    WHERE em."idempotencyKey" LIKE ${ONEK} AND (em."createdAt" AT TIME ZONE 'UTC') >= ${bas} AND (em."createdAt" AT TIME ZONE 'UTC') < ${son}
      AND i->>'itemCode' = 'H2O' AND (i->>'quantity')::numeric > 0
    GROUP BY em."kind"`;
  const h2oTur = new Map(h2o.map((r) => [r.kind, r.h2o]));
  const harita: TurHaritasi = {};
  for (const r of temel) {
    harita[r.kind] = {
      rows: r.rows,
      p1x: new Prisma.Decimal(r.p1x ?? 0).toFixed(6),
      gold: r.gold ?? 0,
      h2o: new Prisma.Decimal(h2oTur.get(r.kind) ?? 0).toFixed(6),
    };
  }
  return harita;
}

/** Günün kapanan SK pozisyonlarının maliyetleri (kapanış mutasyonunun `refId`'si). */
async function yananP1x(bas: Date, son: Date): Promise<bigint> {
  const r = await prisma.$queryRaw<{ burned: Prisma.Decimal | null }[]>`
    SELECT SUM(COALESCE(am."costOpenP1x", 0) + COALESCE(am."costImpactP1x", 0) + COALESCE(am."costSlipEntryP1x", 0)
             + COALESCE(am."costBorrowP1x", 0) + COALESCE(am."costCloseP1x", 0) + COALESCE(am."costSlipExitP1x", 0)) AS "burned"
    FROM "EconomyMutation" em
    JOIN "ActiveMission" am ON am."id" = em."refId"
    WHERE em."kind" = 'SK_POSITION_CLOSE' AND em."idempotencyKey" LIKE ${ONEK}
      AND (em."createdAt" AT TIME ZONE 'UTC') >= ${bas} AND (em."createdAt" AT TIME ZONE 'UTC') < ${son}`;
  return mikro(new Prisma.Decimal(r[0]?.burned ?? 0).toFixed(6));
}

let keysSutunuVar: boolean | undefined;

/** `EconomyMutation.deltaKeyUnits` bu yapıda var mı (S3-A ekler)? Yoksa KEYS ÖLÇÜLMEDİ → null. */
async function keysBasimi(bas: Date, son: Date): Promise<bigint | null> {
  if (keysSutunuVar === undefined) {
    const r = await prisma.$queryRaw<{ n: number }[]>`
      SELECT COUNT(*)::int AS "n" FROM information_schema.columns
      WHERE table_name = 'EconomyMutation' AND column_name = 'deltaKeyUnits'`;
    keysSutunuVar = (r[0]?.n ?? 0) > 0;
  }
  if (!keysSutunuVar) return null;
  const r = await prisma.$queryRaw<{ keys: bigint | null }[]>(Prisma.sql`
    SELECT SUM(GREATEST("deltaKeyUnits", 0))::bigint AS "keys" FROM "EconomyMutation"
    WHERE "kind" = ${KEYS_BASIM_TURU} AND "idempotencyKey" LIKE ${ONEK}
      AND ("createdAt" AT TIME ZONE 'UTC') >= ${bas} AND ("createdAt" AT TIME ZONE 'UTC') < ${son}`);
  return r[0]?.keys ?? 0n;
}

export async function gunuTopla(day: Date): Promise<GunToplami> {
  const bas = gunBasi(day.getTime());
  const son = new Date(bas.getTime() + GUN_MS);
  const [byKind, burned, keys] = await Promise.all([turHaritasi(bas, son), yananP1x(bas, son), keysBasimi(bas, son)]);
  return gunuKur(bas, byKind, burned, keys);
}

// ── İmza ────────────────────────────────────────────────────────────────────
type GunImzasi = { signature: string; signatureKeyId: string; signatureVersion: string };

/** Anahtar yoksa null (K4 emsali: kayıt yine yazılır, imzasız; sonradan geriye dönük imzalanmaz). */
function gunuImzala(g: GunToplami): GunImzasi | null {
  const k = imzaAnahtari();
  if (!k) return null;
  const imza = sign(null, Buffer.from(gunKanonu(g), 'utf8'), k.ozel);
  return { signature: imza.toString('base64'), signatureKeyId: k.keyId, signatureVersion: SEFFAFLIK_IMZA_SURUMU };
}

const ED25519_SPKI_ONEKI = Buffer.from('302a300506032b6570032100', 'hex');

/** İstemcinin yapacağı doğrulamanın sunucu karşılığı (testler + denetim). */
export function gunImzasiDogrula(g: GunToplami, signatureB64: string, acikHamB64: string): boolean {
  const ham = Buffer.from(acikHamB64, 'base64');
  if (ham.length !== 32) return false;
  const acik = createPublicKey({ key: Buffer.concat([ED25519_SPKI_ONEKI, ham]), format: 'der', type: 'spki' });
  return verify(null, Buffer.from(gunKanonu(g), 'utf8'), acik, Buffer.from(signatureB64, 'base64'));
}

// ── Rollup (cron) ───────────────────────────────────────────────────────────
async function ilkSkGunu(): Promise<Date | null> {
  const r = await prisma.economyMutation.findFirst({
    where: { idempotencyKey: { startsWith: SEFFAFLIK_ONEKI } },
    orderBy: { createdAt: 'asc' },
    select: { createdAt: true },
  });
  return r ? gunBasi(r.createdAt.getTime()) : null;
}

/**
 * Dünü ve son 30 günün EKSİK satırlarını yazar (kaçan cron günleri yakalanır).
 * Yazılmış güne dokunmaz: mutasyonlar değişmez, kapanmış günün toplamı da
 * değişmez; imzalı satırı yeniden yazmak, eski imzayı sessizce silerdi.
 */
export async function rollup(now: Date = new Date()): Promise<{ yazilan: string[]; atlanan: number }> {
  const bugun = gunBasi(now.getTime());
  const ilk = await ilkSkGunu();
  if (!ilk) return { yazilan: [], atlanan: 0 };
  const bas = new Date(Math.max(ilk.getTime(), bugun.getTime() - SEFFAFLIK_GUN_SAYISI * GUN_MS));
  const var_ = await prisma.skTreasuryDaily.findMany({ where: { day: { gte: bas, lt: bugun } }, select: { day: true } });
  const yazili = new Set(var_.map((r) => gunAdi(r.day)));
  const yazilan: string[] = [];
  for (let t = bas.getTime(); t < bugun.getTime(); t += GUN_MS) {
    const gun = new Date(t);
    if (yazili.has(gunAdi(gun))) continue;
    const g = await gunuTopla(gun);
    await gunuYaz(g);
    yazilan.push(gunAdi(gun));
  }
  return { yazilan, atlanan: yazili.size };
}

/**
 * Günü yazar. Yarış: iki süreç aynı günü yazarsa ikinci yazma hiçbir şey değiştirmez
 * (ON CONFLICT DO NOTHING). Boş update'li upsert bunu SAĞLAMAZ: SELECT + INSERT koşar,
 * ikinci P2002 atardı. `byKind` Ed25519 kanonundadır → HAM `::jsonb` (Prisma Json yazımı
 * double'ı 16 haneye kırpar; DENETIM-PRISMA-JSON-2026-10-02 › C/M6: `gold: 0.1+0.2`
 * Prisma yolunda imzayı düşürür). Yer tutucu + kesin yazım aynı transaction'da: imzalı
 * satır `{}` gövdeyle hiç görünmez. Yalnız BU transaction'ın eklediği satır yazılır.
 * Dönüş: bu çağrı satırı yazdı mı.
 */
export async function gunuYaz(g: GunToplami): Promise<boolean> {
  const imza = gunuImzala(g);
  return prisma.$transaction(async (tx) => {
    const r = await tx.skTreasuryDaily.createMany({ data: satirVerisi(g, imza), skipDuplicates: true });
    if (r.count === 0) return false;
    const { id } = await tx.skTreasuryDaily.findUniqueOrThrow({ where: { day: g.day }, select: { id: true } });
    await kesinJsonYaz(tx, 'SkTreasuryDaily', id, { byKind: g.byKind });
    return true;
  });
}

function satirVerisi(g: GunToplami, imza: GunImzasi | null): Prisma.SkTreasuryDailyCreateInput {
  const satirlar = {} as Record<SatirAdi, string>;
  for (const a of SATIR_ADLARI) satirlar[a] = mikrodanDize(g[a]);
  return {
    day: g.day,
    rows: g.rows,
    netP1x: mikrodanDize(g.netP1x),
    burnedP1x: mikrodanDize(g.burnedP1x),
    keysMintedUnits: g.keysMintedUnits,
    h2oPaid: mikrodanDize(g.h2oPaid),
    goldPaid: g.goldPaid,
    byKind: {}, // gerçek değer `gunuYaz` › kesinJsonYaz
    signature: imza?.signature ?? null,
    signatureKeyId: imza?.signatureKeyId ?? null,
    signatureVersion: imza?.signatureVersion ?? null,
    ...satirlar,
  };
}

type Satir = Awaited<ReturnType<typeof prisma.skTreasuryDaily.findFirstOrThrow>>;

/** Tablo satırı → saf gün toplamı (imza doğrulaması aynı kanonu kurar). */
export function satirdanGun(r: Satir): GunToplami {
  const m = (x: Prisma.Decimal) => mikro(new Prisma.Decimal(x).toFixed(6));
  const satirlar = {} as Record<SatirAdi, bigint>;
  for (const a of SATIR_ADLARI) satirlar[a] = m(r[a]);
  return {
    day: r.day,
    rows: r.rows,
    netP1x: m(r.netP1x),
    burnedP1x: m(r.burnedP1x),
    keysMintedUnits: r.keysMintedUnits,
    h2oPaid: m(r.h2oPaid),
    goldPaid: r.goldPaid,
    byKind: r.byKind as unknown as TurHaritasi,
    ...satirlar,
  };
}

// ── DTO ─────────────────────────────────────────────────────────────────────
export function gunDto(g: GunToplami, imza: GunImzasi | null, partial: boolean) {
  const trace = Object.keys(g.byKind)
    .sort()
    .map((kind) => ({ kind, rows: g.byKind[kind].rows, usd: dolar(mikro(g.byKind[kind].p1x)), gold: g.byKind[kind].gold, h2o: Number(g.byKind[kind].h2o) }));
  return {
    day: gunAdi(g.day),
    partial,
    rows: g.rows,
    netUsd: dolar(g.netP1x),
    mintedUsd: dolar(g.mintedP1x),
    burnedUsd: dolar(g.burnedP1x),
    arcade: {
      stakedUsd: dolar(g.arcadeStakedP1x),
      paidUsd: dolar(g.arcadePaidP1x),
      refundedUsd: dolar(g.arcadeRefundedP1x),
      paidPct: havuzOdemeYuzdesi(g.arcadeStakedP1x, g.arcadePaidP1x, g.arcadeRefundedP1x),
    },
    positions: { marginUsd: dolar(g.positionMarginP1x), paidUsd: dolar(g.positionPaidP1x) },
    events: { stakedUsd: dolar(g.eventStakedP1x), paidUsd: dolar(g.eventPaidP1x) },
    launch: { feesUsd: dolar(g.launchFeesP1x) },
    /** KEYS (1 KEYS = 1e8 birim); null = ölçülmedi (defter sütunu bu yapıda yok). */
    keysMinted: g.keysMintedUnits === null ? null : Number(g.keysMintedUnits) / 1e8,
    h2oPaid: Number(mikrodanDize(g.h2oPaid)),
    goldPaid: g.goldPaid,
    trace,
    signature: imza?.signature ?? null,
    signatureKeyId: imza?.signatureKeyId ?? null,
    signatureVersion: imza?.signatureVersion ?? null,
  };
}

const satirImzasi = (r: Satir): GunImzasi | null =>
  r.signature && r.signatureKeyId && r.signatureVersion
    ? { signature: r.signature, signatureKeyId: r.signatureKeyId, signatureVersion: r.signatureVersion }
    : null;

export const SEFFAFLIK_KAPSAMI = {
  ledger: 'EconomyMutation',
  keyPrefix: SEFFAFLIK_ONEKI,
  timezone: 'UTC',
  days: SEFFAFLIK_GUN_SAYISI,
} as const;

// ── GET /sk/transparency ────────────────────────────────────────────────────
export async function seffaflik(now: Date = new Date()) {
  const bugun = gunBasi(now.getTime());
  const [canli, satirlar] = await Promise.all([
    gunuTopla(bugun),
    prisma.skTreasuryDaily.findMany({
      where: { day: { gte: new Date(bugun.getTime() - SEFFAFLIK_GUN_SAYISI * GUN_MS), lt: bugun } },
      orderBy: { day: 'desc' },
    }),
  ]);
  return {
    scope: SEFFAFLIK_KAPSAMI,
    today: gunDto(canli, null, true),
    days: satirlar.map((r) => gunDto(satirdanGun(r), satirImzasi(r), false)),
    at: now.toISOString(),
  };
}

// ── GET /sk/transparency/day/:day ───────────────────────────────────────────
export async function seffaflikGunu(gun: string, now: Date = new Date()) {
  const d = new Date(`${gun}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(gun) || Number.isNaN(d.getTime()) || gunAdi(d) !== gun) {
    throw new HttpError(400, 'day must be YYYY-MM-DD (UTC)', undefined, 'DAY_INVALID');
  }
  const bugun = gunBasi(now.getTime());
  if (d.getTime() > bugun.getTime()) throw new HttpError(404, 'That day has not happened yet', undefined, 'DAY_NOT_FOUND');
  if (d.getTime() === bugun.getTime()) return { scope: SEFFAFLIK_KAPSAMI, day: gunDto(await gunuTopla(d), null, true) };
  const r = await prisma.skTreasuryDaily.findUnique({ where: { day: d } });
  if (!r) throw new HttpError(404, 'No ledger row for that day', undefined, 'DAY_NOT_FOUND');
  return { scope: SEFFAFLIK_KAPSAMI, day: gunDto(satirdanGun(r), satirImzasi(r), false) };
}

/** Cron gövdesi: asla fırlatmaz, dönüşü loglar (sessiz kayıp yok). */
export async function rollupKostur(now: Date = new Date()): Promise<void> {
  const r = await rollup(now);
  if (r.yazilan.length > 0) logger.info('cron:sk.treasury.rollup.written', r);
}
