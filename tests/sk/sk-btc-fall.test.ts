/**
 * BTC Fall v2 — `/photon/mergefall/v2/*` (M4 · S5-d, 2026-09-29)
 *
 * Sözleşme: `Server-btcfall/DURUM.md` › S5-d · `M4-MIMARI-NOTU.md` §2.4 · §4.4.
 * Saf denetimin kendisi `tests/sk/vektorler/btc-fall.json`dadır (9 vektör);
 * bu süit uçları, veritabanını, parayı ve 1.3 uçlarının korunmasını ölçer.
 *
 *  B1 — KAPALI DOĞAR: `SK_BTC_FALL_ENABLED` ya da `PHOTON_ENABLED` kapalıyken
 *       v2 uçları 404; satır yazılmaz.
 *  B2 — START: 201 · sözleşme anahtarları · satır SK_2, sunucu tohumu, ACTIVE ·
 *       güç stoğu sunucudan (rezerv düşülmüş).
 *  B3 — TEMİZ BİTİŞ: `serverScore = Σ` (birleşme + güç puanı, kural tablosu) ·
 *       P1X + serverScore · `SK_BTC_FALL_PAYOUT` satırı, anahtar
 *       `sk-btc-fall:<id>` · güç stoğu düştü · defter kaydedildi · sıralama işi
 *       · şeffaflık rollup'ı ödemeyi sayar (anahtar öneki kararı).
 *  B4 — İSTEMCİ SKORU OKUNMAZ: gövdedeki `score` / `serverScore` yok sayılır.
 *  B5 — TEK ÖDEME: ikinci bitiş 409 MERGEFALL_RACE; eşzamanlı iki bitişten
 *       biri 200, biri 409; para bir kez.
 *  B6 — VOID: imkânsız defter → 200 `valid:false` + `voidReason`; ödül yok,
 *       mutasyon yok, stok oynamaz, sıralamaya gitmez, kayıt kalır.
 *  B7 — BİÇİM BOZUK → 400, koşu ACTIVE kalır (istemci düzeltip gönderebilir).
 *  B8 — SAHİPLİK: başkasının koşusu 403, olmayan 404.
 *  B9 — YARIM KOŞU: yeni `start` eskisini CANCELLED + `ABANDONED#-` yapar.
 *  B10 — 1.3 UÇLARI AYNEN: UNITY_13 koşusu eski uçla oynar ve `mergefall:<id>`
 *       ile öder; eski `/score` `/finish` SK_2 satırına 409 MERGEFALL_RULES;
 *       v2 bitişi UNITY_13 satırına 409 MERGEFALL_RULES.
 *  B11 — SUNUCU SAATİ: geç bitiş (son olaydan 10 dk sonra) ve saat
 *       hızlandırma (EVENT_RATE) servis katmanında enjekte `now` ile VOID.
 *  B12 — STOK BİTİŞTE OKUNUR: start'tan sonra stok azaldıysa POWER_STOCK VOID,
 *       eksiye düşmez.
 *  B13 — ⓘ `btcfall.*` (5 sayfa, EN + TR): sayılar kural tablosundan ölçülür
 *       (aralık, tehlike, bekleme, açılış, ağırlık, puan, ödeme, geç bitiş);
 *       metinde coin marka adı ve motor adı yok (yalnız oyunun adı "BTC Fall").
 */
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { leaderboardQueue } from '../../src/features/leaderboard/leaderboard.queue';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { PHOTON_FLAG } from '../../src/features/photon/photon.route';
import { SK_BTC_FALL_BAYRAGI } from '../../src/features/photon/mergefall/v2.route';
import { BTC_FALL_GUC_ESYASI, finishBtcFall, startBtcFall } from '../../src/features/photon/mergefall/v2.service';
import type { BtcFallEvent } from '../../src/features/photon/mergefall/v2.denetim';
import { BTC_FALL, dropTier, mergePoints, openingTier, powerPoints } from '../../src/features/sk-arena/btc-fall.rules';
import { seffaflik } from '../../src/features/sk-seffaflik/seffaflik.service';
import { BTC_FALL_GEC_BITIS_MS } from '../../src/features/photon/mergefall/v2.denetim';
import { readFileSync } from 'fs';
import { join } from 'path';
import { BTC_FALL_TIERS, tierPoints } from '../../src/features/sk-arena/btc-fall.rules';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { resetDatabase } from '../utils/resetDatabase';
import { gercekSaatte } from '../utils/gercek-saat';

const A = 'sk_btcfall_player_a_00000001';
const B = 'sk_btcfall_player_b_00000001';

const SOZLESME = {
  start: ['id', 'rulesVersion', 'seed', 'startedAt', 'stock'],
  finish: ['finishedAt', 'id', 'payoutP1x', 'powersUsed', 'rulesVersion', 'serverScore', 'status', 'summary', 'valid', 'voidReason'],
  guc: ['DUST_SWEEP', 'P2P_SWAP', 'PUMP_IT', 'TOKEN_BURN'],
} as const;

const tok = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;
const anahtarlar = (o: object) => Object.keys(o).sort();

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100 },
    create: { key, enabled, rolloutPercent: 100, description: 'test' },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* önbellek yumuşak bağımlılık */ }
}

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
  await createMemoryCore(id);
}

async function p1x(uid: string): Promise<number> {
  const m = await prisma.memoryCore.findUniqueOrThrow({ where: { userId: uid }, select: { p1xBalance: true } });
  return Number(m.p1xBalance);
}

async function stok(uid: string, kod: string): Promise<number> {
  const s = await prisma.userItem.findFirst({ where: { userId: uid, level: 0, item: { itemCode: kod } } });
  return s?.quantity ?? 0;
}

/**
 * Tohumdan GERÇEKTEN mümkün bir defter: açılış 12 top + `n` düşürme (585 ms
 * arayla, tohumun kademesi), her düşürmeden sonra eşleşen iki top birleşir;
 * sonda en düşük kademeye bir TOKEN_BURN. Beklenen skor kural tablosundan.
 */
function temizDefter(seed: string, n = 3) {
  const sayi = new Array<number>(BTC_FALL.maxTier + 1).fill(0);
  for (let i = 0; i < BTC_FALL.opening.count; i++) sayi[openingTier(seed, i)]!++;
  const events: BtcFallEvent[] = [];
  let skor = 0;
  let t = 0;
  const birlestir = () => {
    for (let k = 1; k < BTC_FALL.maxTier; k++) {
      while (sayi[k]! >= 2) {
        sayi[k]! -= 2;
        sayi[k + 1]!++;
        t += 5;
        events.push(['m', k, t]);
        skor += mergePoints(k);
      }
    }
  };
  birlestir();
  let sonDusus = -Infinity;
  for (let i = 0; i < n; i++) {
    const tier = dropTier(seed, i);
    t = Math.max(t, sonDusus + 585);
    sonDusus = t;
    events.push(['d', i, tier, 0.5, t]);
    sayi[tier]!++;
    birlestir();
  }
  const hedef = sayi.findIndex((x, k) => k > 0 && k < BTC_FALL.maxTier && x > 0);
  t += 5;
  events.push(['p', 'TOKEN_BURN', t, hedef]);
  skor += powerPoints('TOKEN_BURN', hedef);
  return { events, skor, sonT: t };
}

const baslat = (uid = A) => request(app).post('/photon/mergefall/v2/start').set('Authorization', tok(uid)).send({});
const bitir = (id: string, body: object, uid = A) =>
  request(app).post(`/photon/mergefall/v2/${id}/finish`).set('Authorization', tok(uid)).send(body);

let lbSpy: jest.SpyInstance;

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await resetDatabase();
  for (const id of [A, B]) await hesapAc(id);
  const game = await prisma.game.create({
    data: { name: 'MergeFall', slug: 'mergefall', description: 'btc fall test', status: 'ACTIVE', icon: '', gameCode: 'MERGEFALL' },
  });
  for (const kod of Object.values(BTC_FALL_GUC_ESYASI)) {
    await prisma.item.create({ data: { name: kod, itemCode: kod, gameId: game.id, description: 'btc fall test', imageUrl: '', status: 'ACTIVE' } });
  }
  for (const uid of [A, B]) {
    await prisma.$transaction(tx => addUserItemByCode(tx, uid, 'ITEM_TOKEN_BURN', 10, 0, 'EARNED', 'UNKNOWN'));
  }
  await bayrak(PHOTON_FLAG, true);
  await bayrak(SK_BTC_FALL_BAYRAGI, true);
  lbSpy = jest.spyOn(leaderboardQueue, 'add').mockResolvedValue(undefined as never);
}, 60_000);

afterAll(async () => {
  lbSpy.mockRestore();
  await leaderboardQueue.close();
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('BTC Fall v2 (HTTP)', () => {
  it('B1 · kapalı doğar: modül ya da Photon kapalıyken v2 404, satır yok', async () => {
    await bayrak(SK_BTC_FALL_BAYRAGI, false);
    expect((await baslat()).status).toBe(404);
    expect((await bitir('x', { events: [] })).status).toBe(404);
    await bayrak(SK_BTC_FALL_BAYRAGI, true);
    await bayrak(PHOTON_FLAG, false);
    expect((await baslat()).status).toBe(404);
    await bayrak(PHOTON_FLAG, true);
    expect(await prisma.mergefall.count()).toBe(0);
  });

  it('B2 · start: sözleşme, SK_2 satırı, sunucu tohumu, stok sunucudan', async () => {
    const r = await baslat();
    expect(r.status).toBe(201);
    expect(anahtarlar(r.body.data)).toEqual([...SOZLESME.start]);
    expect(anahtarlar(r.body.data.stock)).toEqual([...SOZLESME.guc]);
    expect(r.body.data.stock).toEqual({ TOKEN_BURN: 10, PUMP_IT: 0, P2P_SWAP: 0, DUST_SWEEP: 0 });
    expect(r.body.data.rulesVersion).toBe('SK_2');
    expect(r.body.data.seed).toMatch(/^[0-9a-f]{32}$/);
    const satir = await prisma.mergefall.findUniqueOrThrow({ where: { id: r.body.data.id } });
    expect([satir.status, satir.rulesVersion, satir.seed, satir.serverScore, satir.voidReason]).toEqual(['ACTIVE', 'SK_2', r.body.data.seed, null, null]);
    // İki koşu aynı tohumu almaz.
    const r2 = await baslat();
    expect(r2.body.data.seed).not.toBe(r.body.data.seed);
  });

  it('B3 · temiz bitiş: serverScore = Σ, bir kez ödenir (sk-btc-fall:<id>), stok düşer, sıralama + şeffaflık', async () => {
    const s = (await baslat()).body.data;
    const { events, skor } = temizDefter(s.seed);
    expect(skor).toBeGreaterThan(0);
    const once = await p1x(A);
    const stokOnce = await stok(A, 'ITEM_TOKEN_BURN');
    lbSpy.mockClear();

    const r = await bitir(s.id, { events });
    expect(r.status).toBe(200);
    const d = r.body.data;
    expect(anahtarlar(d)).toEqual([...SOZLESME.finish]);
    expect([d.valid, d.voidReason, d.serverScore, d.payoutP1x, d.status]).toEqual([true, null, skor, skor, 'FINISHED']);
    expect(d.powersUsed).toEqual({ TOKEN_BURN: 1, PUMP_IT: 0, P2P_SWAP: 0, DUST_SWEEP: 0 });
    expect((await p1x(A)) - once).toBe(skor);
    expect(await stok(A, 'ITEM_TOKEN_BURN')).toBe(stokOnce - 1);

    const m = await prisma.economyMutation.findMany({ where: { refId: s.id } });
    expect(m.map(x => [x.kind, x.idempotencyKey, Number(x.deltaP1x)])).toEqual([['SK_BTC_FALL_PAYOUT', `sk-btc-fall:${s.id}`, skor]]);
    const satir = await prisma.mergefall.findUniqueOrThrow({ where: { id: s.id } });
    expect([satir.status, satir.score, satir.serverScore, satir.voidReason]).toEqual(['FINISHED', skor, skor, null]);
    expect(satir.eventsJson).toEqual(events);
    expect(lbSpy).toHaveBeenCalledWith('entry', expect.objectContaining({ kind: 'MERGEFALL', runId: s.id, userId: A, score: skor }));

    // Anahtar öneki kararı: şeffaflık rollup'ı (`sk-` kapsamı) bu ödemeyi sayar.
    const bugun = (await seffaflik(new Date())).today;
    const iz = bugun.trace.find((x: { kind: string }) => x.kind === 'SK_BTC_FALL_PAYOUT');
    await gercekSaatte(async () => { // Postgres now() ↔ süreç saati: kaydırmada ölçülmez (Blok 136)
      expect(iz).toEqual(expect.objectContaining({ rows: 1, usd: skor / 100 }));
    });
  });

  it('B4 · istemci skoru okunmaz', async () => {
    const s = (await baslat()).body.data;
    const { events, skor } = temizDefter(s.seed, 2);
    const r = await bitir(s.id, { events, score: 999_999, serverScore: 999_999, clientScore: 999_999 });
    expect([r.status, r.body.data.serverScore, r.body.data.payoutP1x]).toEqual([200, skor, skor]);
  });

  it('B5 · tek ödeme: ikinci bitiş 409; eşzamanlı iki bitişten biri geçer', async () => {
    const s = (await baslat()).body.data;
    const { events, skor } = temizDefter(s.seed, 2);
    const once = await p1x(A);
    const [a, b] = await Promise.all([bitir(s.id, { events }), bitir(s.id, { events })]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    const tekrar = await bitir(s.id, { events });
    expect(tekrar.status).toBe(409);
    expect(JSON.stringify(tekrar.body)).toContain('MERGEFALL_RACE');
    expect((await p1x(A)) - once).toBe(skor);
    expect(await prisma.economyMutation.count({ where: { refId: s.id } })).toBe(1);
  });

  it('B6 · VOID: ödül yok, mutasyon yok, stok oynamaz, sıralamaya gitmez, kayıt kalır', async () => {
    const s = (await baslat()).body.data;
    const { events } = temizDefter(s.seed, 2);
    const bozuk: BtcFallEvent[] = [...events, ['m', 9, 3000]];
    const once = await p1x(A);
    const stokOnce = await stok(A, 'ITEM_TOKEN_BURN');
    lbSpy.mockClear();
    const r = await bitir(s.id, { events: bozuk });
    expect(r.status).toBe(200);
    expect([r.body.data.valid, r.body.data.serverScore, r.body.data.payoutP1x, r.body.data.voidReason]).toEqual([false, null, 0, `TOP_TIER#${bozuk.length - 1}`]);
    expect(r.body.data.powersUsed).toEqual({ TOKEN_BURN: 0, PUMP_IT: 0, P2P_SWAP: 0, DUST_SWEEP: 0 });
    expect(await p1x(A)).toBe(once);
    expect(await stok(A, 'ITEM_TOKEN_BURN')).toBe(stokOnce);
    expect(await prisma.economyMutation.count({ where: { refId: s.id } })).toBe(0);
    expect(lbSpy).not.toHaveBeenCalled();
    const satir = await prisma.mergefall.findUniqueOrThrow({ where: { id: s.id } });
    expect([satir.status, satir.score, satir.serverScore, satir.voidReason]).toEqual(['FINISHED', 0, null, `TOP_TIER#${bozuk.length - 1}`]);
    expect(satir.eventsJson).toEqual(bozuk);
  });

  it('B7 · biçim bozuk → 400, koşu ACTIVE kalır', async () => {
    const s = (await baslat()).body.data;
    for (const govde of [{}, { events: 'x' }, { events: [['z', 1, 2]] }, { events: [['d', 0, 1, 1.5, 0]] }, { events: [['m', 1, -5]] }, { events: [['p', 'NUKE', 0]] }, { events: [['m', 1, 1.5]] }]) {
      expect({ govde, status: (await bitir(s.id, govde)).status }).toEqual({ govde, status: 400 });
    }
    expect((await prisma.mergefall.findUniqueOrThrow({ where: { id: s.id } })).status).toBe('ACTIVE');
  });

  it('B8 · sahiplik: başkasının koşusu 403, olmayan 404', async () => {
    const s = (await baslat(A)).body.data;
    expect((await bitir(s.id, { events: [] }, B)).status).toBe(403);
    expect((await bitir('00000000-0000-0000-0000-000000000000', { events: [] })).status).toBe(404);
    expect((await prisma.mergefall.findUniqueOrThrow({ where: { id: s.id } })).status).toBe('ACTIVE');
  });

  it('B9 · yarım koşu: yeni start eskisini CANCELLED + ABANDONED yapar; eskisi bitirilemez', async () => {
    const eski = (await baslat(B)).body.data;
    const yeni = (await baslat(B)).body.data;
    const e = await prisma.mergefall.findUniqueOrThrow({ where: { id: eski.id } });
    expect([e.status, e.voidReason, e.cancelledAt !== null]).toEqual(['CANCELLED', 'ABANDONED#-', true]);
    expect((await bitir(eski.id, { events: [] }, B)).status).toBe(409);
    expect(await prisma.mergefall.count({ where: { userId: B, status: 'ACTIVE' } })).toBe(1);
    expect((await prisma.mergefall.findUniqueOrThrow({ where: { id: yeni.id } })).status).toBe('ACTIVE');
  });

  it('B10 · 1.3 uçları aynen; SK_2 satırına eski uç 409, UNITY_13 satırına v2 409', async () => {
    await prisma.mergefall.updateMany({ where: { userId: B, status: 'ACTIVE' }, data: { status: 'CANCELLED' } });
    // 1.3 yolu: create → score → finish, `mergefall:<id>` ile öder (MINIGAME_REWARD).
    const eski = await request(app).post('/photon/mergefall').set('Authorization', tok(B)).send({});
    expect(eski.status).toBe(201);
    expect(eski.body.data.rulesVersion).toBe('UNITY_13');
    expect((await request(app).post(`/photon/mergefall/${eski.body.data.id}/score`).set('Authorization', tok(B)).send({ tier: 'TIER_5' })).status).toBe(200);
    const once = await p1x(B);
    const eskiBitis = await request(app).post(`/photon/mergefall/${eski.body.data.id}/finish`).set('Authorization', tok(B)).send({});
    expect([eskiBitis.status, eskiBitis.body.data.score]).toEqual([200, 16]);
    expect((await p1x(B)) - once).toBe(16);
    const m = await prisma.economyMutation.findMany({ where: { refId: eski.body.data.id } });
    expect(m.map(x => [x.kind, x.idempotencyKey])).toEqual([['MINIGAME_REWARD', `mergefall:${eski.body.data.id}`]]);

    // v2 bitişi 1.3 satırına dokunamaz.
    const eski2 = await request(app).post('/photon/mergefall').set('Authorization', tok(B)).send({});
    const v2Eski = await bitir(eski2.body.data.id, { events: [] }, B);
    expect([v2Eski.status, JSON.stringify(v2Eski.body).includes('MERGEFALL_RULES')]).toEqual([409, true]);
    await prisma.mergefall.update({ where: { id: eski2.body.data.id }, data: { status: 'CANCELLED' } });

    // Eski uçlar SK_2 satırına dokunamaz (istemci skoru / denetimsiz ödeme yolu kapalı).
    const s = (await baslat(B)).body.data;
    const skor = await request(app).post(`/photon/mergefall/${s.id}/score`).set('Authorization', tok(B)).send({ tier: 'TIER_9' });
    const bitis = await request(app).post(`/photon/mergefall/${s.id}/finish`).set('Authorization', tok(B)).send({});
    expect([skor.status, bitis.status]).toEqual([409, 409]);
    expect(JSON.stringify(bitis.body)).toContain('MERGEFALL_RULES');
    const satir = await prisma.mergefall.findUniqueOrThrow({ where: { id: s.id } });
    expect([satir.status, satir.scoreSnapshot]).toEqual(['ACTIVE', 0]);
  });
});

describe('BTC Fall v2 (servis · sunucu saati)', () => {
  it('B11 · geç bitiş ve saat hızlandırma VOID; sınırın içi geçer', async () => {
    const t0 = new Date('2026-09-29T12:00:00Z');
    const kos = async (sonra: number, defter: (seed: string) => BtcFallEvent[]) => {
      const s = await startBtcFall({ userId: A }, t0);
      return finishBtcFall({ userId: A, mergefallId: s.id, events: defter(s.seed) }, new Date(t0.getTime() + sonra));
    };
    // 10 düşürme 585 ms arayla: son olay 5.265 ms; 10 × 580 = 5.800 ≤ süre + 2.000.
    const onDusus = (seed: string) => Array.from({ length: 10 }, (_, i): BtcFallEvent => ['d', i, dropTier(seed, i), 0.5, i * 585]);
    expect((await kos(3_800, onDusus)).valid).toBe(true);
    expect((await kos(3_799, onDusus)).voidReason).toBe('EVENT_RATE#-');
    // Boş defter: son olay 0 → bitiş en geç 10 dk sonra.
    expect((await kos(10 * 60_000, () => [])).valid).toBe(true);
    expect((await kos(10 * 60_000 + 1, () => [])).voidReason).toBe('LATE_FINISH#-');
  });

  it('B12 · stok bitişte okunur: arada azaldıysa POWER_STOCK, eksiye düşmez', async () => {
    await prisma.userItem.updateMany({ where: { userId: B, item: { itemCode: 'ITEM_TOKEN_BURN' } }, data: { quantity: 1 } });
    const s = await startBtcFall({ userId: B });
    expect(s.stock.TOKEN_BURN).toBe(1);
    const { events } = temizDefter(s.seed, 1);
    await prisma.userItem.updateMany({ where: { userId: B, item: { itemCode: 'ITEM_TOKEN_BURN' } }, data: { quantity: 0 } });
    const r = await finishBtcFall({ userId: B, mergefallId: s.id, events });
    expect([r.valid, r.voidReason, r.payoutP1x]).toEqual([false, 'POWER_STOCK#' + (events.length - 1), 0]);
    expect(await stok(B, 'ITEM_TOKEN_BURN')).toBe(0);
  });
});

describe('BTC Fall ⓘ (EN + TR) bugünün koduna uyar', () => {
  type Sayfa = { baslik: string; nedir: string; nasil?: string[]; prototip?: string; dengeler?: string[] };
  const oku = (yol: string) => (JSON.parse(readFileSync(join(__dirname, '../../src/content/sk', yol), 'utf8')) as { sayfalar: Record<string, Sayfa> }).sayfalar;
  const EN = oku('info/btcfall.icerik.json');
  const TR = oku('info-tr/btcfall.icerik.tr.json');
  const metin = (x: Sayfa) => [x.baslik, x.nedir, ...(x.nasil ?? []), x.prototip ?? '', ...(x.dengeler ?? [])].join('\n');
  const hepsi = (k: Record<string, Sayfa>) => Object.values(k).map(metin).join('\n');
  const sn = (ms: number, dil: 'en' | 'tr') => (dil === 'en' ? `${ms / 1000} s` : `${String(ms / 1000).replace('.', ',')} sn`);

  it('B13 · beş sayfa, iki dilde aynı iskelet', () => {
    const KIMLIK = ['btcfall.gameover', 'btcfall.page', 'btcfall.powers', 'btcfall.score', 'btcfall.tiers'];
    expect(Object.keys(EN).sort()).toEqual(KIMLIK);
    expect(Object.keys(TR).sort()).toEqual(KIMLIK);
  });

  it('B13 · sayılar kural tablosundan', () => {
    for (const [dil, k] of [['en', EN], ['tr', TR]] as const) {
      const m = hepsi(k);
      expect(m).toContain(sn(BTC_FALL.dropIntervalMs, dil));
      expect(m).toContain(sn(BTC_FALL.dangerGraceMs, dil));
      expect(m).toContain(sn(BTC_FALL.dangerMs, dil));
      expect(m).toContain(sn(BTC_FALL.powerCooldownMs, dil));
      expect(m).toContain(`${BTC_FALL.opening.count} coin`);
      expect(m).toContain(`${BTC_FALL_GEC_BITIS_MS / 60_000} ${dil === 'en' ? 'minutes' : 'dk'}`);
      // Puan satırı: T2 2, T3 4, … T9 256 — tablonun kendisi.
      expect(m).toContain(BTC_FALL_TIERS.slice(1).map(t => `T${t.tier} ${tierPoints(t.tier)}`).join(', '));
      // Ödeme: 1 puan = 1 P1X, 100 P1X = $1 (h.34) → T9 birleşmesi 256 puan = $2,56.
      const t9 = (tierPoints(9) / 100).toFixed(2);
      expect(m).toContain(dil === 'en' ? `$${t9}` : `$${t9.replace('.', ',')}`);
      expect(m).toContain(dil === 'en' ? '100 points = $1' : '100 puan = $1');
    }
    // Ağırlıklar 5/3/2 (düşen) ve 4/3/2/1 (açılış), onda bir biçiminde.
    expect(BTC_FALL.dropWeights).toEqual([5, 3, 2]);
    expect(EN['btcfall.tiers']!.nasil![0]).toBe('A falling coin is T1 five times in ten, T2 three times, T3 twice.');
    expect(TR['btcfall.tiers']!.nasil![0]).toBe('Düşen coin onda beş T1, onda üç T2, onda iki T3.');
    expect(BTC_FALL.opening.weights).toEqual([4, 3, 2, 1]);
    expect(EN['btcfall.tiers']!.nasil![1]).toContain('T1 four in ten, T2 three, T3 two, T4 one');
  });

  it('B13 · coin marka adı ve motor adı yok (yalnız oyunun adı)', () => {
    const YASAK = [...BTC_FALL_TIERS.map(t => t.art).filter(a => a !== 'BTC'), 'Unity', 'Binance', 'Polygon', 'Tether', 'Ripple', 'Solana', 'Ethereum', 'Bitcoin', 'Dogecoin'];
    for (const m of [hepsi(EN), hepsi(TR)]) {
      for (const ad of YASAK) expect({ ad, var: new RegExp(`\\b${ad}\\b`, 'i').test(m) }).toEqual({ ad, var: false });
      expect(m.replace(/BTC Fall/g, '')).not.toMatch(/\bBTC\b/);
    }
  });
});
