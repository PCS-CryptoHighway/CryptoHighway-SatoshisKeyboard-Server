/**
 * `/sk/transparency/*` + `sk.treasury.rollup` — oyun içi defter (M3 · S4-D, 2026-09-28; §5.7 · §7 · §9 D9)
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  T1 — KAPALI DOĞAR: `SK_TRANSPARENCY_ENABLED` kapalıyken iki uç 404.
 *  T2 — TOPLAM = MUTASYON TOPLAMI: her sütun, o günün `sk-` önekli
 *       `EconomyMutation` satırlarından BAĞIMSIZ bir sorguyla ölçülen
 *       toplama eşit; net = Σ deltaP1x; SK dışı mutasyon ve komşu gün
 *       sayılmaz; burned = kapanan pozisyonun maliyet sütunları; H2O eşya
 *       yığınından; KEYS sütunu bu yapıda yok → null (0 uydurulmaz);
 *       "havuzun %x'i ödendi" = (ödeme + iade) ÷ yatırılan.
 *  T3 — ROLLUP: iki koşu tek satır; silinen gün aynı sayılarla geri gelir;
 *       ilk SK gününden önce satır yok; sessiz gün rows 0; bugün yazılmaz.
 *  T4 — İMZA + DTO: satır terminal anahtarıyla doğrulanır, bozulunca düşer;
 *       anahtar yoksa imza null; uç: bugün partial + imzasız, günler imzalı;
 *       gün ucu 400/404; boş defterde days boş.
 */
import { generateKeyPairSync } from 'crypto';
import request from 'supertest';

import { Prisma } from '@prisma/client';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { SK_TRANSPARENCY_BAYRAGI } from '../../src/features/sk-seffaflik/seffaflik.route';
import { GUN_MS, SATIRLAR, dolar, gunBasi, gunAdi, havuzOdemeYuzdesi, mikro, mikrodanDize, type SatirAdi } from '../../src/features/sk-seffaflik/seffaflik.rules';
import { gunImzasiDogrula, gunuTopla, rollup, satirdanGun } from '../../src/features/sk-seffaflik/seffaflik.service';
import { imzaAnahtari, imzaAnahtariniKur } from '../../src/features/sk-terminal/terminal.imza';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { resetDatabase } from '../utils/resetDatabase';

const DTO = {
  kok: ['scope', 'today', 'days', 'at'],
  kapsam: ['ledger', 'keyPrefix', 'timezone', 'days'],
  gun: ['day', 'partial', 'rows', 'netUsd', 'mintedUsd', 'burnedUsd', 'arcade', 'positions', 'events', 'launch', 'keysMinted', 'h2oPaid', 'goldPaid', 'trace', 'signature', 'signatureKeyId', 'signatureVersion'],
  arcade: ['stakedUsd', 'paidUsd', 'refundedUsd', 'paidPct'],
  iz: ['kind', 'rows', 'usd', 'gold', 'h2o'],
} as const;
/** Mikro-P1X → P1X sayısı (fikstür karşılaştırması). */
const P = (b: bigint) => Number(mikrodanDize(b));
const anahtarlar = (o: object) => Object.keys(o).sort();
const kume = (a: readonly string[]) => [...a].sort();

const A = 'sk_seff_player_a_000000001';
const B = 'sk_seff_player_b_000000001';
const tok = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;
const al = (yol: string) => request(app).get(yol).set('Authorization', tok(A));

const SIMDI = new Date();
const BUGUN = gunBasi(SIMDI.getTime());
const DUN = new Date(BUGUN.getTime() - GUN_MS);
const ONCEKI = new Date(BUGUN.getTime() - 3 * GUN_MS); // ilk SK günü; arada bir sessiz gün
let no = 0;

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100 },
    create: { key, enabled, rolloutPercent: 100, description: 'test' },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* cache soft-dep */ }
}

async function hesapAc(id: string) {
  await prisma.user.create({
    data: {
      id, username: id.slice(0, 20), email: null, isGuest: true, identities: { anonymous: [id] },
      provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01'),
    },
  });
  await createMemoryCore(id);
}

/** Mutasyonu gerçek geçitten yazar, sonra zamanını fikstür gününe çeker. */
async function yaz(gun: Date, uid: string, kind: string, anahtar: string, p1x: number, extra: Partial<{ deltaGold: number; items: { itemCode: string; quantity: number }[]; refId: string }> = {}) {
  const r = await applyMutation({
    userId: uid, kind: kind as any, source: kind === 'SK_STARTER_PACK' ? 'SYSTEM' : 'GAMEPLAY', deltaP1x: p1x,
    idempotencyKey: `${anahtar}:${++no}`, pool: 'MAIN', ...extra,
  });
  await prisma.economyMutation.update({ where: { id: r.mutationId }, data: { createdAt: new Date(gun.getTime() + 3_600_000 + no * 1000) } });
}

/** Bağımsız ölçüm: o günün sk- satırlarından tür başına Σ deltaP1x. */
async function olc(gun: Date, kinds?: readonly string[]) {
  const a = await prisma.economyMutation.aggregate({
    where: {
      idempotencyKey: { startsWith: 'sk-' },
      createdAt: { gte: gun, lt: new Date(gun.getTime() + GUN_MS) },
      ...(kinds ? { kind: { in: [...kinds] } } : {}),
    },
    _sum: { deltaP1x: true },
    _count: true,
  });
  return { p1x: new Prisma.Decimal(a._sum.deltaP1x ?? 0), rows: a._count };
}

let pozisyonId = '';

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await resetDatabase();
  const game = await prisma.game.create({
    data: { name: 'gsks', slug: 'gsks', description: 'seffaflik test', status: 'ACTIVE', icon: '', gameCode: 'GSKS' },
  });
  for (const code of ['GOLD', 'H2O']) {
    await prisma.item.create({ data: { name: code, itemCode: code, gameId: game.id, description: 'test', imageUrl: '', status: 'ACTIVE' } });
  }
  for (const u of [A, B]) await hesapAc(u);
  await bayrak(SK_KAPI_BAYRAGI, true);

  // ÖNCEKİ gün (ilk SK günü): bir başlangıç paketi.
  await yaz(ONCEKI, A, 'SK_STARTER_PACK', 'sk-starter-pack:A', 1_000_000);
  // DÜN: paket, iki taraflı arcade turu (%100 ödenir) + kazananı olmayan tur (yanar),
  // pozisyon aç/kapa (maliyetli), olay alım/ödeme, lansman ücreti, H2O + gold verişi.
  await yaz(DUN, B, 'SK_STARTER_PACK', 'sk-starter-pack:B', 1_000_000);
  await yaz(DUN, A, 'SK_ARCADE_STAKE', 'sk-arcade-stake:r1a', -100_000);
  await yaz(DUN, B, 'SK_ARCADE_STAKE', 'sk-arcade-stake:r1b', -100_000);
  await yaz(DUN, A, 'SK_ARCADE_PAYOUT', 'sk-arcade-payout:r1a', 200_000);
  await yaz(DUN, B, 'SK_ARCADE_STAKE', 'sk-arcade-stake:r2b', -50_000);
  await yaz(DUN, A, 'SK_ARCADE_STAKE', 'sk-arcade-stake:r3a', -25_000);
  await yaz(DUN, A, 'SK_ARCADE_REFUND', 'sk-arcade-refund:r3a', 25_000, { deltaGold: 1 });
  const poz = await prisma.activeMission.create({
    data: {
      userId: A, symbol: 'BTC', side: 'REINFORCE', deploymentIndex: '100000', energyP1x: '200000', baseEnergy: '200000',
      rulesVersion: 'SK_1', skMode: 'FUN', status: 'CLOSED', closeReason: 'MANUAL', closedAt: DUN,
      costOpenP1x: '200', costImpactP1x: '8', costSlipEntryP1x: '20', costBorrowP1x: '1.5', costCloseP1x: '210', costSlipExitP1x: '21',
    },
  });
  pozisyonId = poz.id;
  await yaz(DUN, A, 'SK_POSITION_OPEN', 'sk-pos-open:p1', -200_000, { refId: poz.id });
  await yaz(DUN, A, 'SK_POSITION_CLOSE', 'sk-pos-close:p1', 209_539.5, { refId: poz.id });
  await yaz(DUN, B, 'SK_EVENT_BUY', 'sk-event-buy:e1', -30_000);
  await yaz(DUN, B, 'SK_EVENT_PAYOUT', 'sk-event-payout:e1', 45_000);
  await yaz(DUN, A, 'SK_LAUNCH_FEE', 'sk-launch-fee:l1', -10_000);
  await yaz(DUN, B, 'MINIGAME_REWARD', 'sk-first-strike:B', 0, { deltaGold: 5 });
  await yaz(DUN, B, 'SK_GIFT_CLAIM', 'sk-gift-claim:g1', 0, { items: [{ itemCode: 'H2O', quantity: 250 }] });
  // SK dışı: aynı gün, sayılmaz.
  await yaz(DUN, A, 'GENERIC_REWARD', 'test:not-sk', 777_000, { deltaGold: 9 });
  // BUGÜN: canlı gün, tabloya yazılmaz.
  await yaz(BUGUN, A, 'SK_ARCADE_STAKE', 'sk-arcade-stake:t1', -10_000);
}, 60_000);

beforeEach(async () => {
  await bayrak(SK_TRANSPARENCY_BAYRAGI, true);
  const k = generateKeyPairSync('ed25519');
  imzaAnahtariniKur(k.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString());
});

afterAll(async () => {
  imzaAnahtariniKur(undefined);
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('T1 · kapalı doğar', () => {
  it('SK_TRANSPARENCY_ENABLED kapalı → iki uç 404', async () => {
    await bayrak(SK_TRANSPARENCY_BAYRAGI, false);
    expect((await al('/sk/transparency')).status).toBe(404);
    expect((await al(`/sk/transparency/day/${gunAdi(DUN)}`)).status).toBe(404);
  });
});

describe('T2 · toplam = mutasyon toplamı', () => {
  it('her sütun bağımsız ölçüme eşit; net = Σ; SK dışı ve komşu gün sayılmaz', async () => {
    const g = await gunuTopla(DUN);
    const hepsi = await olc(DUN);
    expect(g.rows).toBe(hepsi.rows);
    expect(g.rows).toBe(14); // 15 fikstür satırından SK dışı 1 düşer
    expect(mikrodanDize(g.netP1x)).toBe(hepsi.p1x.toFixed(6));
    for (const [ad, { kinds, isaret }] of Object.entries(SATIRLAR) as [SatirAdi, (typeof SATIRLAR)[SatirAdi]][]) {
      const o = await olc(DUN, kinds);
      expect({ ad, deger: mikrodanDize(g[ad]) }).toEqual({ ad, deger: o.p1x.times(Number(isaret)).toFixed(6) });
    }
    expect(P(g.mintedP1x)).toBe(1_000_000);
    expect(P(g.arcadeStakedP1x)).toBe(275_000);
    expect(P(g.arcadePaidP1x)).toBe(200_000);
    expect(P(g.arcadeRefundedP1x)).toBe(25_000);
    expect(P(g.positionMarginP1x)).toBe(200_000);
    expect(P(g.positionPaidP1x)).toBe(209_539.5);
    expect(P(g.eventStakedP1x)).toBe(30_000);
    expect(P(g.eventPaidP1x)).toBe(45_000);
    expect(P(g.launchFeesP1x)).toBe(10_000);
    // İz: tür başına satırların toplamı = gün toplamı.
    const izToplami = Object.values(g.byKind).reduce((n, i) => n + mikro(i.p1x), 0n);
    expect(izToplami).toBe(g.netP1x);
    expect(Object.values(g.byKind).reduce((n, i) => n + i.rows, 0)).toBe(g.rows);
    expect(g.byKind.GENERIC_REWARD).toBeUndefined();
  });

  it('burned = kapanan pozisyonun maliyetleri; gold ve H2O verişi; KEYS ölçülür (bu gün 0)', async () => {
    const g = await gunuTopla(DUN);
    const p = await prisma.activeMission.findUniqueOrThrow({ where: { id: pozisyonId } });
    const maliyet = ['costOpenP1x', 'costImpactP1x', 'costSlipEntryP1x', 'costBorrowP1x', 'costCloseP1x', 'costSlipExitP1x']
      .reduce((n, k) => n.plus((p as any)[k] ?? 0), new Prisma.Decimal(0));
    expect(mikrodanDize(g.burnedP1x)).toBe(maliyet.toFixed(6));
    expect(P(g.burnedP1x)).toBe(460.5);
    expect(g.goldPaid).toBe(6); // arcade iadesi 1 + ilk strike 5; SK dışı 9 sayılmaz
    expect(P(g.h2oPaid)).toBe(250);
    // Dalga 3: S3-A `deltaKeyUnits` sütunu var → KEYS ÖLÇÜLÜR; bu günde kesim KEYS basmadı = 0.
    expect(g.keysMintedUnits).toBe(0n);
  });

  it('komşu gün ayrı: önceki günde yalnız bir paket, bugün yalnız canlı', async () => {
    const o = await gunuTopla(ONCEKI);
    expect(o.rows).toBe(1);
    expect(P(o.mintedP1x)).toBe(1_000_000);
    const b = await gunuTopla(BUGUN);
    expect(b.rows).toBe(1);
    expect(P(b.arcadeStakedP1x)).toBe(10_000);
  });
  it('saf tutar kuralları: mikro ↔ dize kayıpsız; dolar ve yüzde yarım yukarı; 0/0 yok', () => {
    for (const x of ['0.000000', '1.000001', '-209539.500000', '123456789012.345678']) expect(mikrodanDize(mikro(x))).toBe(x);
    expect(mikro('-5')).toBe(-5_000_000n);
    expect(() => mikro('1.1234567')).toThrow();
    expect(dolar(mikro('460.5'))).toBe(4.61); // 460,5 cent → 4,61 $
    expect(dolar(mikro('460.49'))).toBe(4.6);
    expect(dolar(mikro('-250.5'))).toBe(-2.51);
    expect(havuzOdemeYuzdesi(mikro('275000'), mikro('200000'), mikro('25000'))).toBe(81.82);
    expect(havuzOdemeYuzdesi(0n, 0n, 0n)).toBeNull();
  });
});

describe('T3 · rollup', () => {
  it('ilk SK gününden düne: eksik günler yazılır, sessiz gün rows 0, bugün yazılmaz; ikinci koşu hiçbir şey yazmaz', async () => {
    const r = await rollup(SIMDI);
    expect(r.yazilan).toEqual([gunAdi(ONCEKI), gunAdi(new Date(ONCEKI.getTime() + GUN_MS)), gunAdi(DUN)]);
    const satirlar = await prisma.skTreasuryDaily.findMany({ orderBy: { day: 'asc' } });
    expect(satirlar.map((s) => gunAdi(s.day))).toEqual(r.yazilan);
    expect(satirlar[1].rows).toBe(0);
    expect(await prisma.skTreasuryDaily.count({ where: { day: { gte: BUGUN } } })).toBe(0);
    expect(await prisma.skTreasuryDaily.count({ where: { day: { lt: ONCEKI } } })).toBe(0);

    const ikinci = await rollup(SIMDI);
    expect(ikinci.yazilan).toEqual([]);
    expect(await prisma.skTreasuryDaily.count()).toBe(3);
  });

  it('silinen gün aynı sayılarla geri gelir (mutasyonlar değişmez → toplam değişmez)', async () => {
    const once = await prisma.skTreasuryDaily.findUniqueOrThrow({ where: { day: DUN } });
    await prisma.skTreasuryDaily.delete({ where: { day: DUN } });
    const r = await rollup(SIMDI);
    expect(r.yazilan).toEqual([gunAdi(DUN)]);
    const sonra = await prisma.skTreasuryDaily.findUniqueOrThrow({ where: { day: DUN } });
    for (const k of ['rows', 'netP1x', 'mintedP1x', 'burnedP1x', 'arcadeStakedP1x', 'h2oPaid', 'goldPaid'] as const) {
      expect(String(sonra[k])).toBe(String(once[k]));
    }
    expect(sonra.byKind).toEqual(once.byKind);
  });
});

describe('T4 · imza + DTO', () => {
  it('satır terminal anahtarıyla doğrulanır; bir sayı bozulunca düşer; anahtar yoksa imza null', async () => {
    const acik = imzaAnahtari()!.acikHam.toString('base64');
    await prisma.skTreasuryDaily.delete({ where: { day: DUN } });
    await rollup(SIMDI);
    const r = await prisma.skTreasuryDaily.findUniqueOrThrow({ where: { day: DUN } });
    expect(r.signatureVersion).toBe('sk-treasury-v1-ed25519');
    expect(r.signatureKeyId).toBe(imzaAnahtari()!.keyId);
    const g = satirdanGun(r);
    expect(gunImzasiDogrula(g, r.signature!, acik)).toBe(true);
    expect(gunImzasiDogrula({ ...g, netP1x: g.netP1x + 1n }, r.signature!, acik)).toBe(false);
    expect(gunImzasiDogrula({ ...g, byKind: { ...g.byKind, SK_STARTER_PACK: { ...g.byKind.SK_STARTER_PACK, rows: 2 } } }, r.signature!, acik)).toBe(false);

    imzaAnahtariniKur(null);
    await prisma.skTreasuryDaily.delete({ where: { day: DUN } });
    await rollup(SIMDI);
    const imzasiz = await prisma.skTreasuryDaily.findUniqueOrThrow({ where: { day: DUN } });
    expect([imzasiz.signature, imzasiz.signatureKeyId, imzasiz.signatureVersion]).toEqual([null, null, null]);
  });

  it('GET /sk/transparency: sözleşme birebir; bugün partial + imzasız; havuzun yüzde 81,82 ödendi', async () => {
    const r = await al('/sk/transparency');
    expect(r.status).toBe(200);
    expect(anahtarlar(r.body)).toEqual(kume(DTO.kok));
    expect(r.body.scope).toEqual({ ledger: 'EconomyMutation', keyPrefix: 'sk-', timezone: 'UTC', days: 30 });
    expect(anahtarlar(r.body.today)).toEqual(kume(DTO.gun));
    expect(r.body.today).toMatchObject({ day: gunAdi(BUGUN), partial: true, rows: 1, signature: null });
    expect(r.body.days.map((d: any) => d.day)).toEqual([gunAdi(DUN), gunAdi(new Date(ONCEKI.getTime() + GUN_MS)), gunAdi(ONCEKI)]);
    const dun = r.body.days[0];
    expect(anahtarlar(dun)).toEqual(kume(DTO.gun));
    expect(anahtarlar(dun.arcade)).toEqual(kume(DTO.arcade));
    for (const i of dun.trace) expect(anahtarlar(i)).toEqual(kume(DTO.iz));
    expect(dun).toMatchObject({
      partial: false, rows: 14, mintedUsd: 10_000, burnedUsd: 4.61, keysMinted: 0, h2oPaid: 250, goldPaid: 6,
      arcade: { stakedUsd: 2_750, paidUsd: 2_000, refundedUsd: 250, paidPct: 81.82 },
      positions: { marginUsd: 2_000, paidUsd: 2_095.4 }, events: { stakedUsd: 300, paidUsd: 450 }, launch: { feesUsd: 100 },
    });
    expect(dun.trace.find((i: any) => i.kind === 'SK_ARCADE_STAKE')).toEqual({ kind: 'SK_ARCADE_STAKE', rows: 4, usd: -2_750, gold: 0, h2o: 0 });
    expect(r.body.days[1]).toMatchObject({ rows: 0, netUsd: 0, trace: [], arcade: { paidPct: null } });
    expect(JSON.stringify(r.body)).not.toMatch(/buyback|reserve|address|userId/i);
  });

  it('gün ucu: geçmiş gün imzalı; bugün partial; gelecek 404; biçim 400; yazılmamış gün 404', async () => {
    const d = await al(`/sk/transparency/day/${gunAdi(ONCEKI)}`);
    expect(d.status).toBe(200);
    expect(d.body.day).toMatchObject({ day: gunAdi(ONCEKI), rows: 1, mintedUsd: 10_000, partial: false });
    expect((await al(`/sk/transparency/day/${gunAdi(BUGUN)}`)).body.day.partial).toBe(true);
    expect((await al(`/sk/transparency/day/${gunAdi(new Date(BUGUN.getTime() + GUN_MS))}`)).status).toBe(404);
    expect((await al('/sk/transparency/day/2026-13-40')).status).toBe(400);
    expect((await al('/sk/transparency/day/2020-01-01')).body.code).toBe('DAY_NOT_FOUND');
  });

  it('boş defter: rollup hiçbir gün yazmaz, days boş, bugün rows 0', async () => {
    await prisma.skTreasuryDaily.deleteMany({});
    await prisma.economyMutation.deleteMany({ where: { idempotencyKey: { startsWith: 'sk-' } } });
    expect((await rollup(SIMDI)).yazilan).toEqual([]);
    const r = await al('/sk/transparency');
    expect(r.body.days).toEqual([]);
    expect(r.body.today).toMatchObject({ rows: 0, netUsd: 0, trace: [], arcade: { paidPct: null } });
  });
});
