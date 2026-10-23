/**
 * KARAR 128 (Blok 421, `OLCUM-420-SEFER-SLOT3-2026-10-23.md` §4 a · §6) —
 * SEFER KALİBRASYONU MOTORLA TUTULUR.
 *
 * ═══ SÖZ ═════════════════════════════════════════════════════════════════
 *  Merdiven (K0→K3) iki kazanılmış girdiyle ilerler: basamağı açmak için
 *  P1X YATIRILIR (25M · 120M · 500M, sink) ve O PENCEREDE 50 · 150 · 400
 *  ZİNCİR atılır. Zincir = temiz LFA koşusu: ALL_TIME `LfaLeaderboard.playCount`
 *  (Gold dokunamaz). Slot 3, K2'de açılır. Satılamaz: GOLD · nakit · bekleme
 *  sayacı ilerletmez. Basamaklar sırayla açılır, iade yok, basamak yalnız yukarı.
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  K0 — BAYRAK KAPALI = BUGÜN: durum gövdesi bugünkü anahtarlar (kalibrasyon
 *       alanı YOK), basamak 0, taban 250.000, kayıtlı basamak 2 olsa bile
 *       Slot 3 kapalı; yatır ucu 404; P1X değişmez.
 *  K1 — yatır K1: 25.000.000 P1X düşer, pencere açılır, taban = o anki playCount.
 *  K2 — pencere açıkken ikinci yatır 409, ikinci bedel YOK.
 *  K3 — 49 zincir pencereyi kapatmaz; 50. zincir K1'i mühürler (oran 320.000).
 *  K4 — sırayla K2: 120.000.000 düşer, taban yeniden alınır; 150 zincirle K2 →
 *       Slot 3 açık (slotTavani +1), oran 400.000.
 *  K5 — bakiye yetmezse reddedilir: pencere açılmaz, P1X ve satır değişmez.
 *  K6 — K3'teki oyuncu: 409 tavan.
 *  K7 — sayaç kaynağı: yalnız ALL_TIME playCount; `totalExecutions` /
 *       `dailyChainCount` okunmaz (KARAR 129 ile ayrı ama aynı yasa).
 *  K8 — gönderim anı: açılan sefer kırılımı basamağın oranını taşır.
 *  K9 — eşzamanlı iki yatırım: biri açar, öteki 409; tek bedel.
 */
import fs from 'fs';
import path from 'path';

import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { SEFER_KALIBRASYON_BAYRAGI } from '../../src/features/sefer/sefer.kalibrasyon';
import { seferDurumu, seferGonder } from '../../src/features/sefer/sefer.service';
import { createMockIdToken } from '../../src/test-support/firebase-auth.mock';
import { getStartsOfAllTime } from '../../src/utils/time';

const KAPALI = 'kalib421_kapali_000000000001';
const OYUNCU = 'kalib421_oyuncu_000000000001';
const FAKIR = 'kalib421_fakir_0000000000001';
const TAVAN = 'kalib421_tavan_0000000000001';
const YARIS = 'kalib421_yaris_0000000000001';

const token = (uid: string) => `Bearer ${createMockIdToken(uid, `${uid}@test.local`, true)}`;

async function bayrak(enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key: SEFER_KALIBRASYON_BAYRAGI },
    update: { enabled, rolloutPercent: 100, payload: null as never },
    create: { key: SEFER_KALIBRASYON_BAYRAGI, enabled, rolloutPercent: 100, description: 'test', payload: null as never },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* önbellek yumuşak bağımlılık */ }
}

async function kullanici(id: string, p1x: number) {
  await prisma.user.create({
    data: {
      id, username: id.slice(0, 20), email: `${id}@test.local`, identities: { email: [`${id}@test.local`] },
      provider: 'password', platform: 'IOS', isVerified: true, isGuest: false, status: 'ACTIVE',
      birthDate: new Date('1990-01-01'),
    },
  });
  await createMemoryCore(id);
  if (p1x > 0) {
    await applyMutation({ userId: id, kind: 'ADMIN_ADJUSTMENT', source: 'SYSTEM', deltaP1x: p1x, idempotencyKey: `kalib421-tohum:${id}` });
  }
  // Seri 1. gün ⇒ Slot 1 açık, en kısa pencere 4 saat.
  await prisma.userMissionProgress.create({ data: { userId: id, currentStreak: 1, lastActiveDate: new Date() } });
}

/** Temiz LFA koşusu = ALL_TIME `playCount` (lfa.socket → leaderboard.handler'ın yazdığı satır). */
async function lfaKosusu(uid: string, adet: number) {
  const periodStart = getStartsOfAllTime();
  await prisma.lfaLeaderboard.upsert({
    where: { userId_periodType_periodStart: { userId: uid, periodType: 'ALL_TIME', periodStart } },
    create: { userId: uid, periodType: 'ALL_TIME', periodStart, bestScore: 1, playCount: adet },
    update: { playCount: { increment: adet } },
  });
}

async function p1x(uid: string): Promise<bigint> {
  const m = await prisma.memoryCore.findUniqueOrThrow({ where: { userId: uid }, select: { p1xBalance: true } });
  return BigInt(m.p1xBalance.toFixed(0));
}

const durum = (uid: string) => request(app).get('/sefer/durum').set('Authorization', token(uid));
const yatir = (uid: string) => request(app).post('/sefer/kalibrasyon').set('Authorization', token(uid)).send({});

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await bayrak(false);
  await kullanici(KAPALI, 1_000_000_000);
  await kullanici(OYUNCU, 1_000_000_000);
  await kullanici(FAKIR, 0);
  await kullanici(TAVAN, 1_000_000_000);
  await kullanici(YARIS, 1_000_000_000);
  await lfaKosusu(OYUNCU, 7);
}, 120_000);

afterAll(async () => {
  await bayrak(false);
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('KARAR 128 · Sefer kalibrasyonu', () => {
  it('K0 · bayrak kapalı = bugünkü davranış', async () => {
    await bayrak(false);
    const once = await p1x(KAPALI);
    const r = await durum(KAPALI);
    expect(r.status).toBe(200);
    expect(Object.keys(r.body.data).sort()).toEqual(['acik', 'kalibrasyonBasamagi', 'katalog', 'seriGun', 'slotTavani', 'temelSaatlikP1x']);
    expect([r.body.data.kalibrasyonBasamagi, r.body.data.temelSaatlikP1x, r.body.data.slotTavani]).toEqual([0, 250_000, 1]);

    // Kayıtlı basamak 2 olsa bile kapalı bayrak bugünü döndürür (Slot 3 kapalı).
    await prisma.seferKalibrasyon.create({ data: { userId: KAPALI, basamak: 2 } });
    const d = await seferDurumu(KAPALI);
    expect([d.kalibrasyonBasamagi, d.temelSaatlikP1x, d.slotTavani]).toEqual([0, 250_000, 1]);
    expect('kalibrasyon' in d).toBe(false);

    expect((await yatir(KAPALI)).status).toBe(404);
    expect(await p1x(KAPALI)).toBe(once);
  });

  it('K1 · yatır K1: bedel düşer, pencere açılır, taban = o anki playCount', async () => {
    await bayrak(true);
    const once = await p1x(OYUNCU);
    const r = await yatir(OYUNCU);
    expect(r.status).toBe(200);
    expect(await p1x(OYUNCU)).toBe(once - 25_000_000n);
    const satir = await prisma.seferKalibrasyon.findUniqueOrThrow({ where: { userId: OYUNCU } });
    expect([satir.basamak, satir.hedefBasamak, satir.taban]).toEqual([0, 1, 7]);
    const d = await durum(OYUNCU);
    expect(d.body.data.kalibrasyon).toEqual({ basamak: 0, pencere: { hedefBasamak: 1, atilan: 0, hedef: 50 } });
    expect(d.body.data.temelSaatlikP1x).toBe(250_000);
    const m = await prisma.economyMutation.findMany({ where: { userId: OYUNCU, kind: 'SEFER_KALIBRASYON' } });
    expect(m.map((x) => [x.idempotencyKey, x.deltaP1x.toFixed(0)])).toEqual([[`sefer-kalibrasyon:${OYUNCU}:1`, '-25000000']]);
  });

  it('K2 · pencere açıkken ikinci yatır 409, ikinci bedel yok', async () => {
    const once = await p1x(OYUNCU);
    const r = await yatir(OYUNCU);
    expect(r.status).toBe(409);
    expect(r.body.code ?? r.body.error?.code ?? r.body.errorCode).toBe('SEFER_KALIBRASYON_PENCERE_ACIK');
    expect(await p1x(OYUNCU)).toBe(once);
  });

  it('K3 · 49 zincir kapatmaz; 50. zincir K1 mühürler', async () => {
    await lfaKosusu(OYUNCU, 49);
    let d = (await durum(OYUNCU)).body.data;
    expect(d.kalibrasyon.pencere).toEqual({ hedefBasamak: 1, atilan: 49, hedef: 50 });
    expect(d.kalibrasyonBasamagi).toBe(0);
    await lfaKosusu(OYUNCU, 1);
    d = (await durum(OYUNCU)).body.data;
    expect(d.kalibrasyon).toEqual({ basamak: 1, pencere: null });
    expect([d.kalibrasyonBasamagi, d.temelSaatlikP1x]).toEqual([1, 320_000]);
  });

  it('K4 · sırayla K2: yeni taban, 150 zincir → Slot 3 açık', async () => {
    const once = await p1x(OYUNCU);
    expect((await yatir(OYUNCU)).status).toBe(200);
    expect(await p1x(OYUNCU)).toBe(once - 120_000_000n);
    const satir = await prisma.seferKalibrasyon.findUniqueOrThrow({ where: { userId: OYUNCU } });
    expect([satir.basamak, satir.hedefBasamak, satir.taban]).toEqual([1, 2, 57]);
    const slotOnce = (await durum(OYUNCU)).body.data.slotTavani;
    await lfaKosusu(OYUNCU, 150);
    const d = (await durum(OYUNCU)).body.data;
    expect([d.kalibrasyonBasamagi, d.temelSaatlikP1x]).toEqual([2, 400_000]);
    expect(d.slotTavani).toBe(slotOnce + 1);
  });

  it('K5 · bakiye yetmez: reddedilir, hiçbir şey değişmez', async () => {
    const once = await p1x(FAKIR);
    const r = await yatir(FAKIR);
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(r.status).not.toBe(404); // uç VAR; red bakiyeden
    expect(await p1x(FAKIR)).toBe(once);
    const satir = await prisma.seferKalibrasyon.findUnique({ where: { userId: FAKIR } });
    expect(satir?.hedefBasamak ?? null).toBeNull();
    expect(satir?.basamak ?? 0).toBe(0);
    expect(await prisma.economyMutation.count({ where: { userId: FAKIR, kind: 'SEFER_KALIBRASYON' } })).toBe(0);
  });

  it('K6 · K3 oyuncusu: tavan 409', async () => {
    await prisma.seferKalibrasyon.create({ data: { userId: TAVAN, basamak: 3 } });
    const once = await p1x(TAVAN);
    const r = await yatir(TAVAN);
    expect(r.status).toBe(409);
    expect(await p1x(TAVAN)).toBe(once);
  });

  it('K7 · sayaç yalnız ALL_TIME playCount okur', () => {
    const kaynak = fs.readFileSync(path.join(__dirname, '../../src/features/sefer/sefer.kalibrasyon.ts'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    expect(kaynak).toMatch(/playCount/);
    expect(kaynak).toMatch(/ALL_TIME/);
    expect(kaynak).not.toMatch(/totalExecutions|dailyChainCount|currentChainCount|longestChainCount/);
  });

  it('K8 · gönderim anı: kırılım basamağın oranını taşır', async () => {
    const t = Date.now();
    const game = await prisma.game.create({
      data: { name: `g421${t}`, slug: `g421${t}`, description: 'kalib421', status: 'ACTIVE', icon: '', gameCode: `G421${t}` },
    });
    const item = await prisma.item.create({
      data: { name: `i421${t}`, itemCode: `SEFER421_${t}`, gameId: game.id, description: 'kalib421', imageUrl: '', status: 'ACTIVE' },
    });
    const ui = await prisma.userItem.create({
      data: { userId: OYUNCU, itemId: item.id, quantity: 1, level: 0, acquisition: 'EARNED_DROP' },
    });
    const s = await seferGonder(OYUNCU, ui.id, 4);
    expect(s.kirilim.temelSaatlikP1x).toBe(400_000);
    const satir = await prisma.sefer.findUniqueOrThrow({ where: { id: s.seferId } });
    expect(satir.kalibrasyonBasamagi).toBe(2);
  });

  it('K9 · eşzamanlı iki yatırım: tek pencere, tek bedel', async () => {
    const once = await p1x(YARIS);
    const [a, b] = await Promise.all([yatir(YARIS), yatir(YARIS)]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(await p1x(YARIS)).toBe(once - 25_000_000n);
    expect(await prisma.economyMutation.count({ where: { userId: YARIS, kind: 'SEFER_KALIBRASYON' } })).toBe(1);
  });
});
