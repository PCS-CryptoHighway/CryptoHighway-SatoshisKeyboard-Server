/**
 * `/sk/onboarding/arcade/*` — uyanışın arcade turu (M1-C · C5d, 2026-09-26)
 *
 * Sözleşme: `IOS-m1c/DURUM.md` › "C5d · arcade ×3" tablosu. Bu süit o
 * tabloyu ALAN ALAN ölçer: uç çıktısının anahtar kümesi tablodaki kümeyle
 * BİREBİR eşit olmalı (fazla alan da eksik alan da kırmızı).
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  A1 — KAPALI DOĞAR: `SK_ARCADE_ENABLED` kapalıyken üç uç 404; onboarding
 *       şemsiyesi kapalıyken de 404 (iki kapı üst üste). Satır yazılmaz.
 *  A2 — GET round: sözleşme anahtarları · BTC · 60 sn · kilit en az
 *       `callLeadMs` ilerde · saat hizalı kimlik · havuz 0/0, giriş 0,
 *       `myEntryId` null · fiyat yoksa `live:false`.
 *  A3 — POST entry: 201 gövdesi · gold −1 · sanal $ −stake (100 P1X = 1 $,
 *       h.34) · havuz YALNIZ gerçek girişten · `myEntryId` dolar ·
 *       ikinci giriş 409 ALREADY_IN · başka turun kimliği 409 ROUND_LOCKED ·
 *       stake listede değilse 400 · side geçersiz 400.
 *  A4 — NO_GOLD: gold'suz hesap 409, para oynamaz, satır yok.
 *       NO_FUNDS: gold var ama $ yetmez → 409, gold DÜŞMEZ (tek transaction).
 *  A5 — PRICE_OFFLINE: taze tik yoksa giriş 409 (kilit fiyatı ölçülemeyecek
 *       tura giriş alınmaz), round `live:false`.
 *  A6 — GET entry/:id OPEN gövdesi: sözleşme anahtarları, `multiple` kendi
 *       stake'i dâhil havuzdan; başkasının girişi 404.
 *  A7 — Kilit `lockAt` ANININ fiyatıyla (geç işlense bile) → LOCKED,
 *       `lockPrice`; seri CH kapısından (`UserMissionProgress.currentStreak`).
 *  A8 — Kapanış `closeAt` anının fiyatıyla → SETTLED: kural `settle`
 *       birebir (win/loss/refund), ödeme bir kez (tekrar okuma ödemez),
 *       `finalPools` iki gerçek oyuncunun toplamı, kazanan küçük havuzdaysa
 *       `jackpot`.
 *  A9 — VOID: kilit anında fiyat ölçülemezse tur VOID, stake ve gold İADE;
 *       kapanış anında ölçülemezse de VOID + iade. Sonuç uydurulmaz.
 *  A10 — Kalabalık YOK: `crowdPools` servise girmez (kaynak metin).
 *
 * ⚠ CANLI ANAHTARA YAZILMAZ: fiyat okuyucu strike'ınkiyle AYNI modüldür
 *   (`strike.fiyat`) ve `jest.mock` onu süreç başına bir TEST anahtarına
 *   yönlendirir; tikler oraya yazılır ve silinir.
 */
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { SK_ONBOARDING_BAYRAGI } from '../../src/features/sk/sk.kimlikli.route';
import { girisDurumu, girisYap, turleriIsle, turuOku } from '../../src/features/sk-onboarding/arcade.service';
import { cagriTuru } from '../../src/features/sk-onboarding/arcade-tur.rules';
import { settle } from '../../src/features/sk-arena/arcade.rules';
import { TAZE_MS, type StrikeFiyatKaynagi } from '../../src/features/sk-onboarding/strike.fiyat';
import { readFileSync } from 'fs';
import { join } from 'path';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { resetDatabase } from '../utils/resetDatabase';

jest.mock('../../src/features/sk-onboarding/strike.fiyat', () => {
  const gercek = jest.requireActual('../../src/features/sk-onboarding/strike.fiyat');
  return {
    ...gercek,
    redisFiyatKaynagi: (r?: unknown) => gercek.redisFiyatKaynagi(r, `test:sk-arcade:${process.pid}`),
  };
});
const TIK = `test:sk-arcade:${process.pid}`;

/** Sözleşme tablosu (IOS-m1c/DURUM.md › C5d) — anahtar kümeleri, birebir. */
const SOZLESME = {
  round: ['id', 'market', 'openAt', 'lockAt', 'closeAt', 'roundMs', 'callLeadMs', 'entryGold', 'stakes', 'defaultStake', 'pools', 'entries', 'live', 'myEntryId'],
  entry201: ['id', 'round', 'side', 'stake', 'lockAt', 'closeAt'],
  durumOrtak: ['status', 'side', 'stake', 'lockAt', 'closeAt', 'remainingMs', 'live'],
  durumOpen: ['multiple'],
  durumLocked: ['lockPrice', 'price', 'multiple', 'streakDays'],
  durumSettled: ['lockPrice', 'finalPools', 'multiple', 'outcome', 'winningSide', 'payout', 'profit', 'jackpot', 'closePrice', 'streakDays'],
} as const;

const ARCADE_BAYRAGI = 'SK_ARCADE_ENABLED';
const P1X_PER_DOLAR = 100; // h.34 KARAR: 100 P1X = 1 $

const A = 'sk_arcade_player_a_0000000001';
const B = 'sk_arcade_player_b_0000000001';
const C = 'sk_arcade_player_c_0000000001'; // gold'suz

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100 },
    create: { key, enabled, rolloutPercent: 100, description: 'test' },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* cache soft-dep */ }
}

const tok = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;

async function hesapAc(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id.slice(0, 20),
      email: null,
      isGuest: true,
      identities: { anonymous: [id] },
      provider: 'anonymous',
      platform: 'IOS',
      isVerified: false,
      status: 'ACTIVE',
      birthDate: new Date('2000-01-01'),
    },
  });
  await createMemoryCore(id); // MAIN 3.000 P1X = 30 $
}

async function goldVer(uid: string, n: number) {
  await prisma.$transaction((tx) => addUserItemByCode(tx, uid, 'GOLD', n, 0, 'EARNED', 'UNKNOWN'));
}

async function dolarVer(uid: string, usd: number, anahtar: string) {
  await applyMutation({
    userId: uid,
    kind: 'GENERIC_REWARD',
    source: 'GAMEPLAY',
    deltaP1x: usd * P1X_PER_DOLAR,
    idempotencyKey: `test:sk-arcade:${process.pid}:${anahtar}`,
    pool: 'MAIN',
  });
}

async function tikYaz(price: number, at = Date.now()) {
  await redisClient.zAdd(TIK, { score: at, value: `${at}:${price}` });
  await redisClient.pExpire(TIK, 120_000);
}

async function gold(uid: string): Promise<number> {
  const s = await prisma.userItem.findMany({ where: { userId: uid, item: { itemCode: 'GOLD' } } });
  return s.reduce((n, r) => n + r.quantity, 0);
}

/** Toplam P1X (havuzların toplamı, `MemoryCore.p1xBalance`). */
async function p1x(uid: string): Promise<number> {
  const m = await prisma.memoryCore.findUniqueOrThrow({ where: { userId: uid }, select: { p1xBalance: true } });
  return Number(m.p1xBalance);
}

const anahtarlar = (o: object) => Object.keys(o).sort();

/** Servis testleri için: ana göre fiyat; `null` = o an ölçüm yok. */
function kaynak(fiyat: (t: number) => number | null): StrikeFiyatKaynagi & { sorulan: number[] } {
  const sorulan: number[] = [];
  return {
    sorulan,
    olc: async (t) => {
      sorulan.push(t);
      const p = fiyat(t);
      return p == null ? null : { price: p, at: t };
    },
  };
}

/** Sabit bir andan çağrılan tur ve o turun anları. */
function turAnlari(t0: Date) {
  const r = cagriTuru(t0.getTime());
  return { r, t0, lockAt: r.lockAt, closeAt: r.closeAt, kilitSonrasi: new Date(r.lockAt + 40_000), kapanisSonrasi: new Date(r.closeAt + 5 * 60_000) };
}

/** Tablo sayımı ham SQL ile: tablo yoksa (uç henüz yokken) test KIRMIZI düşer, derleme değil. */
async function sayim(tablo: 'SkArcadeEntry' | 'SkArcadeRound', kosul = ''): Promise<number> {
  const r = await prisma.$queryRawUnsafe<{ n: bigint }[]>(`SELECT count(*)::bigint AS n FROM "${tablo}" ${kosul}`);
  return Number(r[0].n);
}

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await redisClient.del(TIK);
  await resetDatabase();
  for (const id of [A, B, C]) await hesapAc(id);
  const game = await prisma.game.create({
    data: { name: 'gska', slug: 'gska', description: 'arcade test', status: 'ACTIVE', icon: '', gameCode: 'GSKA' },
  });
  await prisma.item.create({
    data: { name: 'Gold', itemCode: 'GOLD', gameId: game.id, description: 'arcade test', imageUrl: '', status: 'ACTIVE' },
  });
  await goldVer(A, 5);
  await goldVer(B, 5);
  await dolarVer(A, 1_000, 'a'); // 30 + 1.000 $
  await dolarVer(B, 1_000, 'b');
  await bayrak(SK_KAPI_BAYRAGI, true);
  await bayrak(SK_ONBOARDING_BAYRAGI, true);
}, 60_000);

afterAll(async () => {
  if (redisClient.isOpen) {
    await redisClient.del(TIK);
    await redisClient.close();
  }
  await prisma.$disconnect();
});

describe('/sk/onboarding/arcade (HTTP)', () => {
  it('A1 · kapalı doğar: modül kapalı → 404; onboarding şemsiyesi kapalı → 404; satır yok', async () => {
    await tikYaz(100_000);
    await bayrak(ARCADE_BAYRAGI, false);
    expect((await request(app).get('/sk/onboarding/arcade/round').set('Authorization', tok(A))).status).toBe(404);
    expect((await request(app).post('/sk/onboarding/arcade/entry').set('Authorization', tok(A)).send({ roundId: 'x', side: 'up', stake: 10 })).status).toBe(404);
    expect((await request(app).get('/sk/onboarding/arcade/entry/x').set('Authorization', tok(A))).status).toBe(404);

    await bayrak(ARCADE_BAYRAGI, true);
    await bayrak(SK_ONBOARDING_BAYRAGI, false);
    expect((await request(app).get('/sk/onboarding/arcade/round').set('Authorization', tok(A))).status).toBe(404);
    await bayrak(SK_ONBOARDING_BAYRAGI, true);

    expect(await sayim('SkArcadeEntry')).toBe(0);
    expect(await sayim('SkArcadeRound')).toBe(0);
  });

  it('A2 · GET round: sözleşme anahtarları, saat hizalı BTC turu, en az callLeadMs ilerde, dürüst boş havuz', async () => {
    await tikYaz(100_000);
    const once = Date.now();
    const r = await request(app).get('/sk/onboarding/arcade/round').set('Authorization', tok(A));
    expect(r.status).toBe(200);
    expect(anahtarlar(r.body)).toEqual([...SOZLESME.round].sort());
    expect(r.body).toMatchObject({
      market: 'BTC',
      roundMs: 60_000,
      callLeadMs: 12_000,
      entryGold: 1,
      stakes: [10, 50, 100, 500],
      defaultStake: 100,
      pools: { up: 0, down: 0 },
      entries: 0,
      live: true,
      myEntryId: null,
    });
    const lockAt = new Date(r.body.lockAt).getTime();
    const closeAt = new Date(r.body.closeAt).getTime();
    const openAt = new Date(r.body.openAt).getTime();
    expect(lockAt % 60_000).toBe(0); // saat hizalı: dakikanın başında kilit
    expect(lockAt - once).toBeGreaterThanOrEqual(12_000);
    expect(lockAt - once).toBeLessThanOrEqual(72_000 + 2_000);
    expect(closeAt - lockAt).toBe(60_000);
    expect(lockAt - openAt).toBe(60_000);
    expect(r.body.id).toBe(`BTC-60s-${lockAt}`);

    // Fiyat yoksa tur var ama canlı değil — tuşlar bekler (iOS `tur.live`).
    await redisClient.del(TIK);
    const kapali = await request(app).get('/sk/onboarding/arcade/round').set('Authorization', tok(A));
    expect(kapali.status).toBe(200);
    expect(kapali.body.live).toBe(false);
  });

  it('A5 · fiyat yok ya da bayat → giriş 409 PRICE_OFFLINE, satır yok', async () => {
    await redisClient.del(TIK);
    const t = await request(app).get('/sk/onboarding/arcade/round').set('Authorization', tok(A));
    let r = await request(app).post('/sk/onboarding/arcade/entry').set('Authorization', tok(A)).send({ roundId: t.body.id, side: 'up', stake: 10 });
    expect(r.status).toBe(409);
    expect(JSON.stringify(r.body)).toContain('PRICE_OFFLINE');
    await tikYaz(100_000, Date.now() - TAZE_MS - 1_000);
    r = await request(app).post('/sk/onboarding/arcade/entry').set('Authorization', tok(A)).send({ roundId: t.body.id, side: 'up', stake: 10 });
    expect(r.status).toBe(409);
    expect(await sayim('SkArcadeEntry')).toBe(0);
  });

  it('A3 · A4 · A6 · giriş 201 → gold −1, $ −stake → havuz gerçek → ALREADY_IN → NO_GOLD/NO_FUNDS → OPEN gövdesi', async () => {
    await tikYaz(100_000);
    const t = await request(app).get('/sk/onboarding/arcade/round').set('Authorization', tok(A));
    expect(t.status).toBe(200);
    const goldOnce = await gold(A);
    const p1xOnce = await p1x(A);

    // Gövde doğrulaması
    expect((await request(app).post('/sk/onboarding/arcade/entry').set('Authorization', tok(A)).send({ roundId: t.body.id, side: 'long', stake: 10 })).status).toBe(400);
    expect((await request(app).post('/sk/onboarding/arcade/entry').set('Authorization', tok(A)).send({ roundId: t.body.id, side: 'up', stake: 33 })).status).toBe(400);

    const g = await request(app).post('/sk/onboarding/arcade/entry').set('Authorization', tok(A)).send({ roundId: t.body.id, side: 'up', stake: 100 });
    expect(g.status).toBe(201);
    expect(anahtarlar(g.body)).toEqual([...SOZLESME.entry201].sort());
    expect(g.body).toMatchObject({ round: t.body.id, side: 'up', stake: 100, lockAt: t.body.lockAt, closeAt: t.body.closeAt });
    expect(await gold(A)).toBe(goldOnce - 1);
    expect(await p1x(A)).toBe(p1xOnce - 100 * P1X_PER_DOLAR);

    // Havuz YALNIZ gerçek girişten; kendi girişin görünür
    const t2 = await request(app).get('/sk/onboarding/arcade/round').set('Authorization', tok(A));
    expect(t2.body).toMatchObject({ id: t.body.id, pools: { up: 100, down: 0 }, entries: 1, myEntryId: g.body.id });
    const tb = await request(app).get('/sk/onboarding/arcade/round').set('Authorization', tok(B));
    expect(tb.body).toMatchObject({ id: t.body.id, pools: { up: 100, down: 0 }, entries: 1, myEntryId: null });

    // ALREADY_IN — para oynamaz
    const iki = await request(app).post('/sk/onboarding/arcade/entry').set('Authorization', tok(A)).send({ roundId: t.body.id, side: 'down', stake: 10 });
    expect(iki.status).toBe(409);
    expect(JSON.stringify(iki.body)).toContain('ALREADY_IN');
    expect(await gold(A)).toBe(goldOnce - 1);
    expect(await p1x(A)).toBe(p1xOnce - 100 * P1X_PER_DOLAR);

    // Başka (geçmiş) turun kimliği → ROUND_LOCKED
    const eski = `BTC-60s-${new Date(t.body.lockAt).getTime() - 60_000}`;
    const kilitli = await request(app).post('/sk/onboarding/arcade/entry').set('Authorization', tok(B)).send({ roundId: eski, side: 'up', stake: 10 });
    expect(kilitli.status).toBe(409);
    expect(JSON.stringify(kilitli.body)).toContain('ROUND_LOCKED');

    // NO_GOLD — C'nin gold'u yok; $ ve satır dokunulmaz
    const cP1x = await p1x(C);
    const goldsuz = await request(app).post('/sk/onboarding/arcade/entry').set('Authorization', tok(C)).send({ roundId: t.body.id, side: 'down', stake: 10 });
    expect(goldsuz.status).toBe(409);
    expect(JSON.stringify(goldsuz.body)).toContain('NO_GOLD');
    expect(await p1x(C)).toBe(cP1x);

    // NO_FUNDS — B'nin gold'u var, 1.030 $ var, 500 $ ister ama önce hepsini harcamış olsun: 1.030 < 1.500?
    // B: 1.030 $ → 500 girişi mümkün; NO_FUNDS'ı ölçmek için B'nin bakiyesini düşürmüyoruz,
    // gold'suz-olmayan ama $'sız hesap C'ye gold veriyoruz: 30 $ ile 50 $ ister → NO_FUNDS, gold DÜŞMEZ.
    await goldVer(C, 1);
    const yetmez = await request(app).post('/sk/onboarding/arcade/entry').set('Authorization', tok(C)).send({ roundId: t.body.id, side: 'down', stake: 50 });
    expect(yetmez.status).toBe(409);
    expect(JSON.stringify(yetmez.body)).toContain('NO_FUNDS');
    expect(await gold(C)).toBe(1); // tek transaction: gold geri
    expect(await p1x(C)).toBe(cP1x);
    expect(await sayim('SkArcadeEntry', `WHERE "userId" = '${C}'`)).toBe(0);

    // A6 · OPEN gövdesi
    const d = await request(app).get(`/sk/onboarding/arcade/entry/${g.body.id}`).set('Authorization', tok(A));
    expect(d.status).toBe(200);
    expect(anahtarlar(d.body)).toEqual([...SOZLESME.durumOrtak, ...SOZLESME.durumOpen].sort());
    expect(d.body).toMatchObject({ status: 'OPEN', side: 'up', stake: 100, lockAt: t.body.lockAt, closeAt: t.body.closeAt, live: true, multiple: 1 });
    expect(d.body.remainingMs).toBeGreaterThan(0);
    expect(d.body.remainingMs).toBeLessThanOrEqual(new Date(t.body.lockAt).getTime() - Date.now() + 1_000);

    // Başkasının girişi 404
    expect((await request(app).get(`/sk/onboarding/arcade/entry/${g.body.id}`).set('Authorization', tok(B))).status).toBe(404);

    // B karşı tarafa girer: multiple kendi stake'i dâhil havuzdan (up 100 / down 50 → up ×1,5 · down ×3)
    const gb = await request(app).post('/sk/onboarding/arcade/entry').set('Authorization', tok(B)).send({ roundId: t.body.id, side: 'down', stake: 50 });
    expect(gb.status).toBe(201);
    const da = await request(app).get(`/sk/onboarding/arcade/entry/${g.body.id}`).set('Authorization', tok(A));
    expect(da.body.multiple).toBeCloseTo(1.5, 9);
    const db = await request(app).get(`/sk/onboarding/arcade/entry/${gb.body.id}`).set('Authorization', tok(B));
    expect(db.body.multiple).toBeCloseTo(3, 9);
  });
});

describe('çağrı kuralı (saf)', () => {
  it('A2b · kilide callLeadMs (12 sn) kalmamış tur çağrılmaz, sonraki çağrılır; saat hizalı', () => {
    const kilit = 1_790_460_000_000; // dakika başı
    expect(cagriTuru(kilit - 12_000).lockAt).toBe(kilit);
    expect(cagriTuru(kilit - 59_000).lockAt).toBe(kilit);
    expect(cagriTuru(kilit - 11_999).lockAt).toBe(kilit + 60_000);
    expect(cagriTuru(kilit - 1).lockAt).toBe(kilit + 60_000);
    const r = cagriTuru(kilit - 30_000);
    expect(r).toEqual({ id: `BTC-60s-${kilit}`, market: 'BTC', openAt: kilit - 60_000, lockAt: kilit, closeAt: kilit + 60_000 });
  });
});

describe('kilit · uzlaşma · VOID (servis, saat enjekte)', () => {
  it('A7 · kilit lockAt ANININ fiyatıyla (geç işlense bile); havuz donar; multiple son havuzdan; seri CH kapısından', async () => {
    const { r, t0, lockAt, kilitSonrasi } = turAnlari(new Date('2026-09-26T10:00:05.000Z'));
    // lockAt anındaki fiyat 100.000; sonrası 90.000 — geç okuma 90.000'i ASLA kullanmamalı
    const k = kaynak((t) => (t <= lockAt ? 100_000 : 90_000));
    const ga = await girisYap(A, r.id, 'up', 100, k, t0);
    const gb = await girisYap(B, r.id, 'down', 50, k, new Date(t0.getTime() + 1_000));
    expect((await turuOku(A, k, t0)).myEntryId).toBe(ga.id);

    const da = await girisDurumu(A, ga.id, k, kilitSonrasi);
    expect(da.status).toBe('LOCKED');
    expect(anahtarlar(da)).toEqual([...SOZLESME.durumOrtak, ...SOZLESME.durumLocked].sort());
    expect(k.sorulan).toContain(lockAt);
    if (da.status !== 'LOCKED') throw new Error('locked bekleniyordu');
    expect(da.lockPrice).toBe(100_000);
    expect(da.price).toBe(90_000); // canlı fiyat okuma anının
    expect(da.remainingMs).toBe(r.closeAt - kilitSonrasi.getTime());
    expect(da.multiple).toBeCloseTo(1.5, 9); // up 100 / down 50 → 150/100
    const db = await girisDurumu(B, gb.id, k, kilitSonrasi);
    if (db.status !== 'LOCKED') throw new Error('locked bekleniyordu');
    expect(db.multiple).toBeCloseTo(3, 9);

    const tur = await prisma.skArcadeRound.findUniqueOrThrow({ where: { id: r.id } });
    expect(tur).toMatchObject({ status: 'LOCKED', lockPrice: 100_000, poolUp: 100, poolDown: 50 });

    // Seri: gerçek CH kaydı (UserMissionProgress) ile aynı sayı; misafire P1X ödenmez
    const ilerleme = await prisma.userMissionProgress.findUniqueOrThrow({ where: { userId: A } });
    expect(ilerleme.currentStreak).toBeGreaterThanOrEqual(1);
    expect(da.streakDays).toBe(ilerleme.currentStreak);

    // Kilitten sonra giriş yok
    await expect(girisYap(C, r.id, 'up', 10, k, kilitSonrasi)).rejects.toMatchObject({ code: 'ROUND_LOCKED' });
  });

  it('A8 · uzlaşma closeAt ANININ fiyatıyla: kural `settle` birebir, ödeme BİR KEZ, finalPools iki gerçek oyuncu', async () => {
    const { r, t0, lockAt, closeAt, kilitSonrasi, kapanisSonrasi } = turAnlari(new Date('2026-09-26T10:00:05.000Z'));
    const k = kaynak((t) => (t <= lockAt ? 100_000 : t <= closeAt ? 100_500 : 80_000));
    const ga = (await prisma.skArcadeEntry.findFirstOrThrow({ where: { roundId: r.id, userId: A } })).id;
    const gb = (await prisma.skArcadeEntry.findFirstOrThrow({ where: { roundId: r.id, userId: B } })).id;
    const aOnce = await p1x(A);
    const bOnce = await p1x(B);
    void kilitSonrasi;

    const da = await girisDurumu(A, ga, k, kapanisSonrasi);
    expect(da.status).toBe('SETTLED');
    expect(anahtarlar(da)).toEqual([...SOZLESME.durumOrtak, ...SOZLESME.durumSettled].sort());
    expect(k.sorulan).toContain(closeAt);
    if (da.status !== 'SETTLED') throw new Error('settled bekleniyordu');
    const beklenen = settle({ up: 100, down: 50 }, 'up', 100, 100_000, 100_500);
    expect(da).toMatchObject({
      lockPrice: 100_000,
      closePrice: 100_500, // 80.000 değil: kapanış anının fiyatı
      finalPools: { up: 100, down: 50 },
      outcome: 'win',
      winningSide: 'up',
      payout: beklenen.payout,
      profit: beklenen.profit,
      jackpot: false,
      remainingMs: 0,
    });
    expect(beklenen.payout).toBe(150);
    expect(await p1x(A)).toBe(aOnce + 150 * P1X_PER_DOLAR);

    const db = await girisDurumu(B, gb, k, kapanisSonrasi);
    expect(db).toMatchObject({ status: 'SETTLED', outcome: 'loss', winningSide: 'up', payout: 0, profit: -50 });
    expect(await p1x(B)).toBe(bOnce);

    // Tekrar okuma / tekrar işleme ödemez
    await turleriIsle(k, new Date(kapanisSonrasi.getTime() + 60_000));
    const tekrar = await girisDurumu(A, ga, k, new Date(kapanisSonrasi.getTime() + 60_000));
    expect(tekrar).toMatchObject({ status: 'SETTLED', payout: 150 });
    expect(await p1x(A)).toBe(aOnce + 150 * P1X_PER_DOLAR);
    expect(await prisma.economyMutation.count({ where: { userId: A, kind: 'SK_ARCADE_PAYOUT' } })).toBe(1);
    void t0;
  });

  it('A8b · jackpot (kazanan küçük havuzda) ve beraberlikte iade', async () => {
    // Jackpot turu
    const j = turAnlari(new Date('2026-09-26T10:03:05.000Z'));
    const kj = kaynak((t) => (t <= j.lockAt ? 100_000 : 100_001));
    const ga = await girisYap(A, j.r.id, 'up', 10, kj, j.t0);
    await girisYap(B, j.r.id, 'down', 100, kj, j.t0);
    const aOnce = await p1x(A);
    const da = await girisDurumu(A, ga.id, kj, j.kapanisSonrasi);
    expect(da).toMatchObject({ status: 'SETTLED', outcome: 'win', jackpot: true, payout: 110, profit: 100, finalPools: { up: 10, down: 100 } });
    expect(await p1x(A)).toBe(aOnce + 110 * P1X_PER_DOLAR);

    // Beraberlik turu: kapanış = kilit → iki tarafa da stake iadesi, kâr 0
    const b = turAnlari(new Date('2026-09-26T10:06:05.000Z'));
    const kb = kaynak(() => 100_000);
    const ea = await girisYap(A, b.r.id, 'up', 50, kb, b.t0);
    const eb = await girisYap(B, b.r.id, 'down', 10, kb, b.t0);
    const a2 = await p1x(A);
    const b2 = await p1x(B);
    const ra = await girisDurumu(A, ea.id, kb, b.kapanisSonrasi);
    const rb = await girisDurumu(B, eb.id, kb, b.kapanisSonrasi);
    expect(ra).toMatchObject({ status: 'SETTLED', outcome: 'refund', winningSide: null, payout: 50, profit: 0, jackpot: false });
    expect(rb).toMatchObject({ status: 'SETTLED', outcome: 'refund', payout: 10, profit: 0 });
    expect(await p1x(A)).toBe(a2 + 50 * P1X_PER_DOLAR);
    expect(await p1x(B)).toBe(b2 + 10 * P1X_PER_DOLAR);
  });

  it('A9 · VOID: kilit anında fiyat yoksa tur VOID, stake + gold iade; kapanış anında yoksa da VOID + iade; sonuç uydurulmaz', async () => {
    // Kilitte fiyat yok
    const v = turAnlari(new Date('2026-09-26T10:09:05.000Z'));
    const kv = kaynak((t) => (t < v.lockAt ? 100_000 : null));
    const goldOnce = await gold(A);
    const p1xOnce = await p1x(A);
    const ga = await girisYap(A, v.r.id, 'up', 100, kv, v.t0);
    expect(await gold(A)).toBe(goldOnce - 1);
    expect(await p1x(A)).toBe(p1xOnce - 100 * P1X_PER_DOLAR);
    const da = await girisDurumu(A, ga.id, kv, v.kilitSonrasi);
    expect(da.status).toBe('VOID');
    expect(anahtarlar(da)).toEqual([...SOZLESME.durumOrtak, ...SOZLESME.durumSettled].sort());
    expect(da).toMatchObject({ outcome: 'refund', winningSide: null, payout: 100, profit: 0, jackpot: false, lockPrice: null, closePrice: null, finalPools: { up: 100, down: 0 } });
    expect(await gold(A)).toBe(goldOnce);
    expect(await p1x(A)).toBe(p1xOnce);
    expect((await prisma.skArcadeRound.findUniqueOrThrow({ where: { id: v.r.id } })).status).toBe('VOID');
    // tekrar işleme ikinci iade yapmaz
    await turleriIsle(kv, v.kapanisSonrasi);
    expect(await gold(A)).toBe(goldOnce);
    expect(await p1x(A)).toBe(p1xOnce);

    // Kapanışta fiyat yok
    const w = turAnlari(new Date('2026-09-26T10:12:05.000Z'));
    const kw = kaynak((t) => (t <= w.lockAt ? 100_000 : t < w.closeAt ? 100_300 : null));
    const gb = await girisYap(B, w.r.id, 'down', 50, kw, w.t0);
    const bGold = await gold(B);
    const bP1x = await p1x(B);
    const kilitli = await girisDurumu(B, gb.id, kw, w.kilitSonrasi);
    expect(kilitli.status).toBe('LOCKED');
    const son = await girisDurumu(B, gb.id, kw, w.kapanisSonrasi);
    expect(son).toMatchObject({ status: 'VOID', outcome: 'refund', payout: 50, profit: 0, lockPrice: 100_000, closePrice: null, finalPools: { up: 0, down: 50 } });
    expect(await gold(B)).toBe(bGold + 1);
    expect(await p1x(B)).toBe(bP1x + 50 * P1X_PER_DOLAR);
    expect(await prisma.economyMutation.count({ where: { userId: B, kind: 'SK_ARCADE_REFUND' } })).toBe(1);
  });

  it('A10 · kalabalık YOK: tohum havuzu ve sunum zorlaması servise girmez', () => {
    const kok = join(__dirname, '../../src/features/sk-onboarding');
    for (const dosya of ['arcade.service.ts', 'arcade-tur.rules.ts', 'arcade.controller.ts']) {
      const metin = readFileSync(join(kok, dosya), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      for (const yasak of ['crowdPools', 'jackpotPools', 'simulatedResults', 'createRng', 'DEMO.field']) {
        expect({ dosya, yasak, var: metin.includes(yasak) }).toEqual({ dosya, yasak, var: false });
      }
    }
  });
});
