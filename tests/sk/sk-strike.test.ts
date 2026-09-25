/**
 * `/sk/onboarding/strike` — uyanışın ilk strike'ı (M1-C, 2026-09-25)
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  S1 — KAPALI DOĞAR: şemsiye/modül kapalıyken üç uç 404, satır yazılmaz.
 *  S2 — Saf kural: 5× · marj 1.000 · 15 sn · ücret %0,1 HER dolumda, af YOK
 *       (KARAR 3 · h.30 · KARAR 10); brüt = net + maliyet; düz fiyatta net
 *       ücret kadar eksi ve `won=false`.
 *  S3 — Fiyat yoksa 409 PRICE_OFFLINE, satır yok; bayat tik (> TAZE_MS) de yok.
 *  S4 — Açılış 201 (canlı tikten); ikinci açılış 409 STRIKE_OPEN; side 400.
 *  S5 — GET canlı PnL = kuralın işaretlemesi; tik bayatlayınca live=false,
 *       sayılar null (uydurulmaz).
 *  S6 — Manuel kapanış: sonuç + döküm; gold İLK sonuca bir kez (GOLD satırı);
 *       alan boş (strikers 0, percentile null) — kalabalık üretilmez.
 *  S7 — "Revenge": kapanıştan sonra aynı uç 201; ikinci sonuç gold 0.
 *  S8 — Süre dolumu: kapanış fiyatı `endsAt` ANININ fiyatı, geç okunsa bile.
 *  S9 — O an fiyat yoksa VOID: sonuç null, gold 0; sonraki strike ilk gold'u alır.
 *  S10 — Alan gerçek oyuncudan: öteki hesabın sonucu sayılır, kendi sayılmaz.
 *  S11 — Başkasının strike'ı 404.
 *  S12 — "players live" gerçek çevrimiçi kümeden (SCARD); anahtar
 *        `wssOnline.ts` ile aynı; okunamazsa null.
 *
 * ⚠ CANLI ANAHTARA YAZILMAZ: yerel sunucu aynı Redis'teki
 *   `market:ticks:BTC:1s`i okuyor. HTTP testleri okuyucuyu süreç başına bir
 *   TEST anahtarına yönlendirir (`jest.mock`), tikleri oraya yazar ve siler.
 */
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { SK_ONBOARDING_BAYRAGI } from '../../src/features/sk/sk.kimlikli.route';
import { readFileSync } from 'fs';
import { join } from 'path';

import { CEVRIMICI_KUME, TAZE_MS, type StrikeFiyatKaynagi } from '../../src/features/sk-onboarding/strike.fiyat';
import {
  SK_UCRET_BPS,
  STRIKE_GOLD,
  STRIKE_KALDIRAC,
  STRIKE_MARJ,
  STRIKE_SURE_MS,
  strikeAc,
  strikeIsaretle,
  strikeKapat,
} from '../../src/features/sk-onboarding/strike.rules';
import { strikeBaslat, strikeDurumu, strikeKapatUc } from '../../src/features/sk-onboarding/strike.service';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { resetDatabase } from '../utils/resetDatabase';

jest.mock('../../src/features/sk-onboarding/strike.fiyat', () => {
  const gercek = jest.requireActual('../../src/features/sk-onboarding/strike.fiyat');
  return {
    ...gercek,
    redisFiyatKaynagi: (r?: unknown) => gercek.redisFiyatKaynagi(r, `test:sk-strike:${process.pid}`),
    canliOyuncuSayisi: () => gercek.canliOyuncuSayisi(undefined, `test:sk-online:${process.pid}`),
  };
});
const TIK = `test:sk-strike:${process.pid}`;
const CEVRIMICI = `test:sk-online:${process.pid}`;

const A = 'sk_strike_player_a_0000000001';
const B = 'sk_strike_player_b_0000000001';
const C = 'sk_strike_player_c_0000000001';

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
}

async function tikYaz(price: number, at = Date.now()) {
  await redisClient.zAdd(TIK, { score: at, value: `${at}:${price}` });
  await redisClient.pExpire(TIK, 120_000); // temizlik kaçarsa anahtar kendiliğinden düşer
}

async function gold(uid: string): Promise<number> {
  const s = await prisma.userItem.findMany({ where: { userId: uid, item: { itemCode: 'GOLD' } } });
  return s.reduce((n, r) => n + r.quantity, 0);
}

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

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await redisClient.del(TIK);
  await redisClient.del(CEVRIMICI);
  await redisClient.sAdd(CEVRIMICI, ['u1', 'u2', 'u3']);
  await redisClient.pExpire(CEVRIMICI, 120_000);
  await resetDatabase();
  for (const id of [A, B, C]) await hesapAc(id);
  const game = await prisma.game.create({
    data: { name: 'gsk', slug: 'gsk', description: 'strike test', status: 'ACTIVE', icon: '', gameCode: 'GSK' },
  });
  await prisma.item.create({
    data: { name: 'Gold', itemCode: 'GOLD', gameId: game.id, description: 'strike test', imageUrl: '', status: 'ACTIVE' },
  });
}, 60_000);

afterAll(async () => {
  if (redisClient.isOpen) {
    await redisClient.del(TIK);
    await redisClient.del(CEVRIMICI);
    await redisClient.close();
  }
  await prisma.$disconnect();
});

describe('strike kuralı (saf)', () => {
  it('S2 · 5× · 1.000 · 15 sn · %0,1 her dolumda, af yok', () => {
    expect(STRIKE_KALDIRAC).toBe(5);
    expect(STRIKE_MARJ).toBe(1_000);
    expect(STRIKE_SURE_MS).toBe(15_000);
    expect(SK_UCRET_BPS).toBe(10);

    const p = strikeAc({ id: 'x', side: 'long', markPrice: 100_000, now: 0 });
    expect(p.waived).toBe(false);
    expect(p.size).toBe(5_000);
    expect(p.openFee).toBeCloseTo(5, 10); // 5.000 × %0,1
    expect(p.collateral).toBeLessThan(1_000);

    const d = strikeKapat(p, 100_000, 15_000, 'strike-timer');
    expect(d.costs.open).toBeCloseTo(5, 10);
    expect(d.costs.close).toBeGreaterThan(4.99); // çıkış dolumu da %0,1
    expect(d.gross + -d.costs.total).toBeCloseTo(d.pnlNet, 9);
    expect(d.pnlNet).toBeLessThan(-10); // düz piyasa: ücret + kayma kadar zarar
    expect(d.won).toBe(false);
    expect(d.movePct).toBe(0);
    expect(d.breakEvenMovePct).toBeCloseTo((d.costs.total / 5_000) * 100, 12);

    // Short da aynı ücreti öder; fiyat oyuncu yönünde başa baştan çok giderse kazanır.
    const s = strikeAc({ id: 'y', side: 'short', markPrice: 100_000, now: 0 });
    expect(strikeKapat(s, 99_000, 10_000, 'manual').won).toBe(true);
    expect(strikeIsaretle(s, 99_000, 10_000).pnlNet).toBeCloseTo(strikeKapat(s, 99_000, 10_000, 'manual').pnlNet, 9);
  });
});

describe('/sk/onboarding/strike (HTTP)', () => {
  it('S1 · kapalı doğar: üç uç 404, satır yok', async () => {
    await bayrak(SK_KAPI_BAYRAGI, true);
    await bayrak(SK_ONBOARDING_BAYRAGI, false);
    await tikYaz(100_000);
    const ac = await request(app).post('/sk/onboarding/strike').set('Authorization', tok(A)).send({ side: 'long' });
    expect(ac.status).toBe(404);
    expect((await request(app).get('/sk/onboarding/strike/x').set('Authorization', tok(A))).status).toBe(404);
    expect((await request(app).post('/sk/onboarding/strike/x/close').set('Authorization', tok(A))).status).toBe(404);
    expect(await prisma.skStrike.count()).toBe(0);
    await bayrak(SK_ONBOARDING_BAYRAGI, true);
  });

  it('S3 · fiyat yok ya da bayat → 409 PRICE_OFFLINE, satır yok', async () => {
    await redisClient.del(TIK);
    let r = await request(app).post('/sk/onboarding/strike').set('Authorization', tok(A)).send({ side: 'long' });
    expect(r.status).toBe(409);
    expect(JSON.stringify(r.body)).toContain('PRICE_OFFLINE');
    await tikYaz(100_000, Date.now() - TAZE_MS - 1_000);
    r = await request(app).post('/sk/onboarding/strike').set('Authorization', tok(A)).send({ side: 'long' });
    expect(r.status).toBe(409);
    expect(await prisma.skStrike.count()).toBe(0);
  });

  it('S4 · S5 · S6 · aç (201) → ikinci 409 → canlı PnL → kapat → gold bir kez, alan boş', async () => {
    expect((await request(app).post('/sk/onboarding/strike').set('Authorization', tok(A)).send({ side: 'up' })).status).toBe(400);

    await tikYaz(100_000);
    const ac = await request(app).post('/sk/onboarding/strike').set('Authorization', tok(A)).send({ side: 'long' });
    expect(ac.status).toBe(201);
    expect(ac.body).toMatchObject({ side: 'long', marketId: 'BTC', margin: 1_000, leverage: 5, markAtOpen: 100_000, feeBps: 10, waived: false });
    expect(new Date(ac.body.endsAt).getTime() - new Date(ac.body.openedAt).getTime()).toBe(15_000);
    const id = ac.body.strikeId as string;

    const iki = await request(app).post('/sk/onboarding/strike').set('Authorization', tok(A)).send({ side: 'short' });
    expect(iki.status).toBe(409);
    expect(JSON.stringify(iki.body)).toContain('STRIKE_OPEN');

    await tikYaz(100_400);
    const canli = await request(app).get(`/sk/onboarding/strike/${id}`).set('Authorization', tok(A));
    expect(canli.status).toBe(200);
    expect(canli.body).toMatchObject({ status: 'OPEN', live: true, price: 100_400 });
    const satir = await prisma.skStrike.findUniqueOrThrow({ where: { id } });
    const beklenen = strikeIsaretle(satir.position as never, 100_400, Date.now());
    expect(canli.body.pnlNet).toBeCloseTo(beklenen.pnlNet, 2);

    await redisClient.del(TIK); // akış durdu
    const bayat = await request(app).get(`/sk/onboarding/strike/${id}`).set('Authorization', tok(A));
    expect(bayat.body).toMatchObject({ status: 'OPEN', live: false, price: null, pnlNet: null, pnlPct: null });
    const kapaliKapanis = await request(app).post(`/sk/onboarding/strike/${id}/close`).set('Authorization', tok(A));
    expect(kapaliKapanis.status).toBe(409); // fiyatsız manuel kapanış yok; strike açık kalır
    expect((await prisma.skStrike.findUniqueOrThrow({ where: { id } })).status).toBe('OPEN');

    await tikYaz(100_400);
    const kapat = await request(app).post(`/sk/onboarding/strike/${id}/close`).set('Authorization', tok(A));
    expect(kapat.status).toBe(200);
    expect(kapat.body).toMatchObject({ status: 'SETTLED', reason: 'manual' });
    expect(kapat.body.gross + -(kapat.body.costs.total as number)).toBeCloseTo(kapat.body.pnlNet, 6);
    const odul = kapat.body.won ? STRIKE_GOLD.win : STRIKE_GOLD.loss;
    expect(kapat.body.gold).toBe(odul);
    expect(await gold(A)).toBe(odul);
    expect(kapat.body.field).toEqual({ strikers: 0, windowHours: 24, percentile: null, rankAfter: 1, rankAtZero: 1, top: [], playersLive: 3 });

    const tekrar = await request(app).post(`/sk/onboarding/strike/${id}/close`).set('Authorization', tok(A));
    expect(tekrar.status).toBe(200);
    expect(tekrar.body.pnlNet).toBe(kapat.body.pnlNet);
    expect(await gold(A)).toBe(odul); // ikinci çağrı ödemez

    // S11 · başkasının strike'ı
    expect((await request(app).get(`/sk/onboarding/strike/${id}`).set('Authorization', tok(B))).status).toBe(404);

    // S7 · revenge: aynı uç, gold 0
    await tikYaz(100_400);
    const rev = await request(app).post('/sk/onboarding/strike').set('Authorization', tok(A)).send({ side: 'short' });
    expect(rev.status).toBe(201);
    await tikYaz(100_300);
    const revKapat = await request(app).post(`/sk/onboarding/strike/${rev.body.strikeId}/close`).set('Authorization', tok(A));
    expect(revKapat.body.status).toBe('SETTLED');
    expect(revKapat.body.gold).toBe(0);
    expect(await gold(A)).toBe(odul);
  });
});

describe('strike süresi ve alan (servis, saat enjekte)', () => {
  it('S8 · süre dolumu endsAt ANININ fiyatıyla kapanır, geç okunsa bile', async () => {
    const t0 = new Date('2026-09-25T10:00:00.000Z');
    const endsAt = t0.getTime() + STRIKE_SURE_MS;
    const k = kaynak((t) => (t <= endsAt ? 100_000 + (t - t0.getTime()) / 100 : 90_000));
    const ac = await strikeBaslat(B, 'long', k, t0);
    const gec = new Date(endsAt + 5 * 60_000);
    const s = await strikeDurumu(B, ac.strikeId, k, gec);
    expect(s.status).toBe('SETTLED');
    expect(k.sorulan).toContain(endsAt);
    expect(k.sorulan).not.toContain(gec.getTime());
    const satir = await prisma.skStrike.findUniqueOrThrow({ where: { id: ac.strikeId } });
    expect(satir.closeReason).toBe('strike-timer');
    expect(satir.closedAt?.getTime()).toBe(endsAt);
    expect(satir.exitPrice).toBeCloseTo(100_150 * (1 - 1 / 10_000), 6); // 15 sn'deki fiyat, 90.000 değil
    expect(await gold(B)).toBe(satir.won ? STRIKE_GOLD.win : STRIKE_GOLD.loss);
  });

  it('S9 · o an fiyat yoksa VOID: sonuç yok, gold yok; sonraki strike ilk gold’u alır', async () => {
    const t0 = new Date('2026-09-25T11:00:00.000Z');
    const endsAt = t0.getTime() + STRIKE_SURE_MS;
    const k = kaynak((t) => (t < endsAt ? 100_000 : null));
    const ac = await strikeBaslat(C, 'short', k, t0);
    const s = await strikeKapatUc(C, ac.strikeId, k, new Date(endsAt + 1_000));
    expect(s).toMatchObject({ status: 'VOID', reason: 'price-offline', pnlNet: null, won: null, gold: 0, field: null });
    expect(await gold(C)).toBe(0);

    const k2 = kaynak(() => 100_000);
    const t1 = new Date(endsAt + 60_000);
    const ikinci = await strikeBaslat(C, 'short', k2, t1);
    const son = await strikeKapatUc(C, ikinci.strikeId, k2, new Date(t1.getTime() + 3_000));
    expect(son.gold).toBe(STRIKE_GOLD.loss); // düz fiyat: ücret kadar zarar
    expect(await gold(C)).toBe(STRIKE_GOLD.loss);
  });

  it('S10 · alan gerçek oyunculardan; kendi sonucu sayılmaz', async () => {
    const t0 = new Date('2026-09-25T11:30:00.000Z');
    const k = kaynak(() => 100_000);
    const ac = await strikeBaslat(A, 'long', k, t0);
    const s = await strikeKapatUc(A, ac.strikeId, k, new Date(t0.getTime() + 2_000));
    if (s.status !== 'SETTLED' || !s.field) throw new Error('settled bekleniyordu');
    // Penceredeki öteki gerçek hesaplar: B (S8) ve C (S9'un ikincisi); A'nın kendi iki eski strike'ı yok sayılır.
    expect(s.field.strikers).toBe(2);
    expect(s.field.top.map((r) => r.handle).sort()).toEqual([B.slice(0, 20), C.slice(0, 20)].sort());
    expect(s.field.top.some((r) => r.handle === A.slice(0, 20))).toBe(false);
  });
});

describe('players live (S12)', () => {
  it('S12 · anahtar wssOnline ile aynı; okunamazsa null', async () => {
    const ws = readFileSync(join(__dirname, '../../src/sockets/wssOnline.ts'), 'utf8');
    expect(ws).toContain(`const REDIS_ONLINE_SET = '${CEVRIMICI_KUME}';`);
    const { canliOyuncuSayisi } = jest.requireActual('../../src/features/sk-onboarding/strike.fiyat');
    expect(await canliOyuncuSayisi({ sCard: async () => { throw new Error('down'); } })).toBeNull();
    expect(await canliOyuncuSayisi(redisClient, CEVRIMICI)).toBe(3);
  });
});
