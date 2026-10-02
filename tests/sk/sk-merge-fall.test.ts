/**
 * `/sk/merge-fall/*` — SK Merge Fall: tohum + tam replay (M4 · S5-b, 2026-09-29)
 *
 * Kaynak: `M4-MIMARI-NOTU.md` §2.2 · §3.2 · §3.5 · §4.2 · §4.5 · §7 · §9 D5.
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  MF1 — KAPALI DOĞAR: `SK_MERGE_FALL_ENABLED` kapalı → dört uç 404, satır yok.
 *  MF2 — start: 201 gövdesi, 32 bit tohum, oyun öncesi 60 sn örnekleri
 *        sunucuda; ikinci start öncekini VOID (ABANDONED) yapar ve o oyun
 *        sonradan bitirilemez (ödül yok).
 *  MF2b — ISITMA (bulgu I5-c): start gövdesindeki `volSamples` =
 *        `volSamplesJson`a yazılan dizinin AYNISI (yeni hesap yok; pencere
 *        dışı tik yok, saniyede bir, eskiden yeniye); finish'in süre sınırı
 *        aynı örnekleri okur (kayıtlı dizinin başı değişmez).
 *  MF3 — OFFLINE (D5): taze tik yok → 409 MARKET_OFFLINE, satır yok;
 *        hesap yok → 409 ACCOUNT_REQUIRED.
 *  MF4 — TAM REPLAY: vektör `merge-fall.yeni.replay-03` defteri (tek kaynak)
 *        HTTP'den → skor 48.190, 2 PAL, gold 25 (tavan), `SK_MERGE_FALL_REWARD`
 *        bir kez (anahtar `sk-merge-fall-reward:<id>`), GOLD +25.
 *  MF5 — AYNI TOHUM + AYNI HAMLE = AYNI SKOR: iki oyuncu, iki oyun, aynı
 *        sonuç; ikinci finish aynı gövde, ikinci mutasyon yok.
 *  MF6 — İSTEMCİ İDDİASI OKUNMAZ: gövdedeki `score`/`volPct` yok sayılır;
 *        hız sunucunun kendi tiklerinden (`speed`).
 *  MF7 — VOID: sütun dışı · sıra dışı · taşmadan sonra hamle → VOID, ödül
 *        yok, gold yok; boş/biçimsiz defter 400.
 *  MF8 — SÜRE SINIRI: sunucu örnekleriyle ölçülen en yavaş düşüşten uzun
 *        süren oyun VOID (TOO_SLOW); sınırın içindeki DONE; OFFLINE süre
 *        sınırı uzatır (istemci o arada durur).
 *  MF9 — DROP: ilk drop garantili (prototip), `dropTier` yazılır,
 *        `dropsGrant: PENDING_M2` (bu süitte `SK_COSMETIC` tohumlanmaz →
 *        basım bekler; basımın kendisi `sk-m4-bag.test.ts` B-süitinde).
 *  MF10 — games · board: yalnız gerçek satırlar; boş kurul dürüst boş;
 *         VOID sayılmaz; başkasının oyunu 404.
 *
 * ⚠ CANLI ANAHTARA YAZILMAZ: `merge-fall.fiyat` `jest.mock` ile süreç başına
 *   bir TEST anahtarına yönlendirilir; tikler oraya yazılır ve silinir.
 */
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { MF, PAL_TIER, mfGold } from '../../src/features/sk-arena/merge-fall.rules';
import { redisMergeFallKaynagi } from '../../src/features/sk-merge-fall/merge-fall.fiyat';
import { basla, bitir, kurul, MF_ODUL_ANAHTARI } from '../../src/features/sk-merge-fall/merge-fall.service';
import { MF_PAL_PAUSE_MS, MF_SLACK_MS, MF_SLOWEST_FALL_MS, MF_STEPS_PER_KEYCAP, mfDrops, mfMaxDurationMs, mfReplay, mfSpeed, type MfMove } from '../../src/features/sk-merge-fall/replay.rules';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import vektorler from './vektorler/merge-fall.json';
import { resetDatabase } from '../utils/resetDatabase';

jest.mock('../../src/features/sk-merge-fall/merge-fall.fiyat', () => {
  const gercek = jest.requireActual('../../src/features/sk-merge-fall/merge-fall.fiyat');
  return {
    ...gercek,
    redisMergeFallKaynagi: (r?: unknown) => gercek.redisMergeFallKaynagi(r, `test:sk-merge-fall:${process.pid}`),
  };
});
const TIK = `test:sk-merge-fall:${process.pid}`;
const BAYRAK = 'SK_MERGE_FALL_ENABLED';

const A = 'sk_mf_player_a_000000000001';
const B = 'sk_mf_player_b_000000000001';
const YOK = 'sk_mf_player_nohesap_000001';

const SOZLESME = {
  start: ['id', 'seed', 'startedAt', 'cols', 'rows', 'market', 'price', 'abandoned', 'volSamples'],
  sonuc: ['id', 'status', 'seed', 'startedAt', 'finishedAt', 'voidReason', 'score', 'merges', 'chainMax', 'tierMax', 'pals', 'keycaps', 'overflow', 'gold', 'drops', 'dropsGrant', 'dropsMinted', 'speed'],
  speed: ['volPctMax', 'fallMsMin', 'fallMsMax', 'offlineMs', 'samples'],
  oyun: ['id', 'status', 'startedAt', 'finishedAt', 'score', 'chainMax', 'tierMax', 'gold', 'dropTier', 'voidReason'],
  kurul: ['rows', 'you', 'total', 'dayStart'],
} as const;

/** Vektör `replay-03`ün defteri — aynı JSON, üç tüketici (not §7). */
function vektorDefteri(id: string): { seed: number; moves: MfMove[] } {
  const v = (vektorler as any).vektorler.find((x: any) => x.id === id)
  const cols: number[] = v.adimlar.find((a: any) => a.ad === 'cols').ifade
  const r = v.adimlar.find((a: any) => a.ad === 'r' || a.ad === 'a').ifade.args[0]
  return { seed: r, moves: cols.map((col, i) => ({ i, col })) }
}
const PAL = vektorDefteri('merge-fall.yeni.replay-03');
const KISA = vektorDefteri('merge-fall.yeni.replay-01');

const tok = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;
const anahtarlar = (o: object) => Object.keys(o).sort();

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({ where: { key }, update: { enabled, rolloutPercent: 100 }, create: { key, enabled, rolloutPercent: 100, description: 'test' } });
  try { await redisClient.del('feature-flags:all'); } catch { /* cache soft-dep */ }
}

async function hesapAc(id: string) {
  await prisma.user.create({
    data: { id, username: id.slice(0, 20), email: null, isGuest: true, identities: { anonymous: [id] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
  });
  await createMemoryCore(id);
}

async function tikYaz(price: number, at = Date.now()) {
  await redisClient.zAdd(TIK, { score: at, value: `${at}:${price}` });
  await redisClient.pExpire(TIK, 15 * 60_000);
}

async function gold(uid: string): Promise<number> {
  const s = await prisma.userItem.findMany({ where: { userId: uid, item: { itemCode: 'GOLD' } } });
  return s.reduce((n, r) => n + r.quantity, 0);
}

const mutasyonlar = (uid: string) => prisma.economyMutation.findMany({ where: { userId: uid, kind: 'SK_MERGE_FALL_REWARD' } });

/** Başlat + tohumu sabitle (tohum rastgele doğar; testte bilinen defter için yeniden yazılır). */
async function httpBaslat(uid: string, seed?: number): Promise<string> {
  const r = await request(app).post('/sk/merge-fall/start').set('Authorization', tok(uid));
  expect(r.status).toBe(201);
  if (seed != null) await prisma.skMergeFallGame.update({ where: { id: r.body.id }, data: { seed: String(seed) } });
  return r.body.id;
}
const httpBitir = (uid: string, id: string, body: object) => request(app).post(`/sk/merge-fall/${id}/finish`).set('Authorization', tok(uid)).send(body);

const kaynak = () => redisMergeFallKaynagi();

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await redisClient.del(TIK);
  await resetDatabase();
  for (const id of [A, B]) await hesapAc(id);
  const game = await prisma.game.create({ data: { name: 'gskmf', slug: 'gskmf', description: 'merge fall test', status: 'ACTIVE', icon: '', gameCode: 'GSKMF' } });
  await prisma.item.create({ data: { name: 'Gold', itemCode: 'GOLD', gameId: game.id, description: 'merge fall test', imageUrl: '', status: 'ACTIVE' } });
  await bayrak(SK_KAPI_BAYRAGI, true);
}, 60_000);

afterAll(async () => {
  if (redisClient.isOpen) {
    await redisClient.del(TIK);
    await redisClient.close();
  }
  await prisma.$disconnect();
});

beforeEach(async () => {
  await redisClient.del(TIK);
  await bayrak(BAYRAK, true);
});

describe('/sk/merge-fall (HTTP)', () => {
  it('MF1 · kapalı doğar: bayrak kapalı → dört uç 404, satır yok', async () => {
    await tikYaz(100_000);
    await bayrak(BAYRAK, false);
    expect((await request(app).post('/sk/merge-fall/start').set('Authorization', tok(A))).status).toBe(404);
    expect((await httpBitir(A, 'x', { moves: [{ i: 0, col: 0 }] })).status).toBe(404);
    expect((await request(app).get('/sk/merge-fall/games').set('Authorization', tok(A))).status).toBe(404);
    expect((await request(app).get('/sk/merge-fall/board').set('Authorization', tok(A))).status).toBe(404);
    expect(await prisma.skMergeFallGame.count()).toBe(0);
  });

  it('MF2 · start: sözleşme gövdesi, 32 bit tohum, öncesi 60 sn sunucuda; ikinci start öncekini ABANDONED yapar, o oyun bitirilemez', async () => {
    const t = Date.now();
    await tikYaz(100_000, t - 90_000); // pencere dışı
    await tikYaz(100_010, t - 30_000);
    await tikYaz(100_020, t - 500);
    const r = await request(app).post('/sk/merge-fall/start').set('Authorization', tok(A));
    expect(r.status).toBe(201);
    expect(anahtarlar(r.body)).toEqual([...SOZLESME.start].sort());
    expect(r.body).toMatchObject({ cols: MF.cols, rows: MF.rows, market: 'BTC', price: { price: 100_020 }, abandoned: [] });
    expect(Number.isInteger(r.body.seed) && r.body.seed >= 0 && r.body.seed < 2 ** 32).toBe(true);
    const g = await prisma.skMergeFallGame.findUniqueOrThrow({ where: { id: r.body.id } });
    expect(g).toMatchObject({ userId: A, status: 'OPEN', seed: String(r.body.seed) });
    expect((g.volSamplesJson as any).samples.map((s: any) => s.price)).toEqual([100_010, 100_020]);

    const r2 = await request(app).post('/sk/merge-fall/start').set('Authorization', tok(A));
    expect(r2.body.abandoned).toEqual([r.body.id]);
    expect(await prisma.skMergeFallGame.findUniqueOrThrow({ where: { id: r.body.id } })).toMatchObject({ status: 'VOID', voidReason: 'ABANDONED' });
    const f = await httpBitir(A, r.body.id, { moves: KISA.moves });
    expect(f.status).toBe(200);
    expect(f.body).toMatchObject({ status: 'VOID', voidReason: 'ABANDONED', score: null, gold: 0 });
    expect(await mutasyonlar(A)).toHaveLength(0);
    await prisma.skMergeFallGame.deleteMany({ where: { userId: A } });
  });

  it('MF2b · ısıtma (I5-c): start volSamples = sunucunun volSamplesJson\'a yazdığı dizi, aynen; finish aynı örnekleri okur', async () => {
    const C = 'sk_mf_player_c_000000000001';
    await hesapAc(C);
    const t = Date.now();
    const sn = Math.floor(t / 1_000) * 1_000; // saniye sınırı: aynı-saniye tikleri belirlenimci
    await tikYaz(99_000, sn - 61_000); // pencere dışı
    await tikYaz(100_000, sn - 45_000 + 100);
    await tikYaz(100_050, sn - 45_000 + 400);
    await tikYaz(100_100, sn - 45_000 + 700); // aynı saniye: sonuncusu kalır
    await tikYaz(100_200, sn - 12_000 + 500);
    await tikYaz(100_300, t - 300);
    const r = await request(app).post('/sk/merge-fall/start').set('Authorization', tok(C));
    expect(r.status).toBe(201);
    const g = await prisma.skMergeFallGame.findUniqueOrThrow({ where: { id: r.body.id } });
    expect(r.body.volSamples).toEqual((g.volSamplesJson as any).samples); // yeni hesap yok: saklanan dizi aynen
    expect(r.body.volSamples).toEqual([
      { t: sn - 45_000 + 700, price: 100_100 },
      { t: sn - 12_000 + 500, price: 100_200 },
      { t: t - 300, price: 100_300 },
    ]);
    // finish'in süre sınırı AYNI kayıtlı diziyi okur: baş kısım değişmeden kalır
    await prisma.skMergeFallGame.update({ where: { id: r.body.id }, data: { seed: String(KISA.seed) } });
    expect((await httpBitir(C, r.body.id, { moves: KISA.moves })).status).toBe(200);
    const sonra = (await prisma.skMergeFallGame.findUniqueOrThrow({ where: { id: r.body.id } })).volSamplesJson as any;
    expect(sonra.samples.slice(0, r.body.volSamples.length)).toEqual(r.body.volSamples);
    // Pencerede yalnız taze tik varsa dizi dürüst: tek örnek, uydurma yok
    await redisClient.del(TIK);
    const t2 = Date.now();
    await tikYaz(100_400, t2 - 100);
    const r2 = await request(app).post('/sk/merge-fall/start').set('Authorization', tok(C));
    expect(r2.body.volSamples).toEqual([{ t: t2 - 100, price: 100_400 }]);
    await prisma.skMergeFallGame.deleteMany({ where: { userId: C } }); // kurul testleri yalnız A/B'yi sayar
  });

  it('MF3 · OFFLINE (D5): taze tik yok → 409 MARKET_OFFLINE, satır yok; hesap yok → 409 ACCOUNT_REQUIRED', async () => {
    await tikYaz(100_000, Date.now() - 6_000); // TAZE_MS (5 sn) dışında
    const r = await request(app).post('/sk/merge-fall/start').set('Authorization', tok(A));
    expect(r.status).toBe(409);
    expect(r.body.code ?? r.body.error?.code ?? JSON.stringify(r.body)).toContain('MARKET_OFFLINE');
    expect(await prisma.skMergeFallGame.count()).toBe(0);
    await tikYaz(100_000);
    const y = await request(app).post('/sk/merge-fall/start').set('Authorization', tok(YOK));
    expect(y.status).toBe(409);
    expect(JSON.stringify(y.body)).toContain('ACCOUNT_REQUIRED');
  });

  it('MF4 · tam replay: vektör replay-03 defteri → 48.190, 2 PAL, gold 25; ödül mutasyonu bir kez', async () => {
    await tikYaz(100_000);
    const id = await httpBaslat(A, PAL.seed);
    const once = await gold(A);
    const r = await httpBitir(A, id, { moves: PAL.moves });
    expect(r.status).toBe(200);
    expect(anahtarlar(r.body)).toEqual([...SOZLESME.sonuc].sort());
    expect(anahtarlar(r.body.speed)).toEqual([...SOZLESME.speed].sort());
    expect(r.body).toMatchObject({ status: 'DONE', voidReason: null, seed: PAL.seed, score: 48_190, pals: 2, tierMax: PAL_TIER, keycaps: PAL.moves.length, overflow: false, gold: 25 });
    expect(mfGold(48_190)).toBe(25);
    expect(await gold(A)).toBe(once + 25);
    const m = await mutasyonlar(A);
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ idempotencyKey: MF_ODUL_ANAHTARI(id), refId: id, deltaGold: 25 });
    const g = await prisma.skMergeFallGame.findUniqueOrThrow({ where: { id } });
    expect(g).toMatchObject({ status: 'DONE', score: 48_190, tierMax: PAL_TIER, gold: 25 });
    expect(g.movesJson).toEqual(PAL.moves);
  });

  it('MF5 · aynı tohum + aynı hamle = aynı skor (iki oyuncu); ikinci finish aynı gövde, ikinci mutasyon yok', async () => {
    await tikYaz(100_000);
    const a = await httpBaslat(A, KISA.seed);
    const b = await httpBaslat(B, KISA.seed);
    const ra = await httpBitir(A, a, { moves: KISA.moves });
    const rb = await httpBitir(B, b, { moves: KISA.moves });
    const beklenen = mfReplay(KISA.seed, KISA.moves) as any;
    expect(ra.body.score).toBe(870);
    expect(ra.body.score).toBe(beklenen.score);
    expect(rb.body.score).toBe(ra.body.score);
    for (const k of ['merges', 'chainMax', 'tierMax', 'pals', 'gold', 'keycaps'] as const) expect(rb.body[k]).toBe(ra.body[k]);
    const nA = (await mutasyonlar(A)).length;
    const tekrar = await httpBitir(A, a, { moves: [{ i: 0, col: 5 }] }); // farklı defter: kayıtlı sonuç döner
    expect(tekrar.body).toEqual(ra.body);
    expect(await mutasyonlar(A)).toHaveLength(nA);
  });

  it('MF6 · istemcinin skor/hız iddiası okunmaz: gövdedeki score/volPct yok sayılır; hız sunucunun tiklerinden', async () => {
    const t = Date.now();
    // Sunucunun gördüğü piyasa: son dakikada %0,2 aralık → 760/(1+2) ≈ 253 ms/satır.
    await tikYaz(100_000, t - 40_000);
    await tikYaz(100_200, t - 20_000);
    await tikYaz(100_000, t - 1_000);
    const id = await httpBaslat(A, KISA.seed);
    await tikYaz(100_100, Date.now());
    const r = await httpBitir(A, id, { moves: KISA.moves, score: 999_999, volPct: 0, fallMs: 760 });
    expect(r.status).toBe(200);
    expect(r.body.score).toBe(870);
    expect(r.body.speed.samples).toBeGreaterThanOrEqual(3);
    expect(r.body.speed.volPctMax).toBeCloseTo(0.2, 2);
    expect(r.body.speed.fallMsMin).toBe(Math.round(760 / (1 + 2)));
    expect((await prisma.skMergeFallGame.findUniqueOrThrow({ where: { id } })).score).toBe(870);
  });

  it('MF7 · VOID: sütun dışı · sıra dışı · taşmadan sonra hamle; ödül yok; boş/biçimsiz defter 400', async () => {
    await tikYaz(100_000);
    const vakalar: Array<[MfMove[], string]> = [
      [[{ i: 0, col: 0 }, { i: 1, col: MF.cols }], 'MOVE_OUT_OF_COLUMNS'],
      [[{ i: 0, col: -1 }], 'MOVE_OUT_OF_COLUMNS'],
      [[{ i: 0, col: 0 }, { i: 2, col: 1 }], 'MOVE_OUT_OF_ORDER'],
    ];
    // Taşma: aynı sütuna birleşmeden kapak yığılır; taşan kapaktan sonra bir hamle daha.
    const tasma: MfMove[] = []
    for (let i = 0; ; i++) {
      tasma.push({ i, col: 0 })
      const r = mfReplay(KISA.seed, tasma) as any
      if (r.overflow) break
      if (i > 5_000) throw new Error('taşma bulunamadı')
    }
    vakalar.push([[...tasma, { i: tasma.length, col: 1 }], 'MOVE_AFTER_OVERFLOW']);
    const onceGold = await gold(B);
    const onceM = (await mutasyonlar(B)).length;
    for (const [moves, neden] of vakalar) {
      const id = await httpBaslat(B, KISA.seed);
      const r = await httpBitir(B, id, { moves });
      expect({ neden, status: r.status, body: { status: r.body.status, voidReason: r.body.voidReason, score: r.body.score, gold: r.body.gold } }).toEqual({ neden, status: 200, body: { status: 'VOID', voidReason: neden, score: null, gold: 0 } });
      expect(await prisma.skMergeFallGame.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: 'VOID', voidReason: neden, score: null, gold: null });
    }
    // taşmayla biten defter geçerli: DONE, overflow true
    const id = await httpBaslat(B, KISA.seed);
    expect((await httpBitir(B, id, { moves: tasma })).body).toMatchObject({ status: 'DONE', overflow: true });
    expect(await gold(B)).toBe(onceGold); // taşma defterinin skoru 0 → gold 0
    expect((await mutasyonlar(B)).length).toBe(onceM + 1); // DONE oyun 0 gold'da da yazar (streak tetiği §3.6)

    const bos = await httpBaslat(B);
    expect((await httpBitir(B, bos, { moves: [] })).status).toBe(400);
    expect((await httpBitir(B, bos, {})).status).toBe(400);
    expect((await httpBitir(B, bos, { moves: [{ i: '0', col: 1 }] })).status).toBe(400);
    expect((await httpBitir(B, bos, { moves: [{ i: 0, col: 1, tier: 6 }] })).status).toBe(400); // kapak kademesi istemciden alınmaz
    expect((await prisma.skMergeFallGame.findUniqueOrThrow({ where: { id: bos } })).status).toBe('OPEN');
  });
});

describe('SK Merge Fall — süre sınırı (sunucu örnekleri, enjekte saat)', () => {
  const kisaSinir = (perRow: number) => KISA.moves.length * MF_STEPS_PER_KEYCAP * perRow + MF_SLACK_MS;

  it('MF8a · fiyat kesilince (OFFLINE, istemci durur) süre sınırı uzar; hiç ölçüm yoksa en sakin hız varsayılır (oyuncu lehine)', async () => {
    // Saf: örnek yok → hız ölçülemedi → en sakin satır süresi + pencerenin tamamı OFFLINE.
    const hic = mfSpeed([], 0, 60_000);
    expect(hic).toEqual({ volPctMax: null, fallMsMin: null, fallMsMax: null, offlineMs: 60_000, samples: 0 });
    expect(mfMaxDurationMs({ keycaps: 20, pals: 1, speed: hic })).toBe(20 * MF_STEPS_PER_KEYCAP * MF_SLOWEST_FALL_MS + MF_PAL_PAUSE_MS + 60_000 + MF_SLACK_MS);

    // Uçtan uca: yalnız başlangıç anında tik var, sonra akış kesik. Oyun sakin sınırın iki katı sürer → DONE.
    const t0 = Date.now() - 9 * 60_000;
    await redisClient.zAdd(TIK, { score: t0, value: `${t0}:100000` });
    const g1 = await basla(A, kaynak(), new Date(t0));
    await prisma.skMergeFallGame.update({ where: { id: g1.id }, data: { seed: String(KISA.seed) } });
    const sure = 2 * kisaSinir(MF_SLOWEST_FALL_MS);
    const r1 = await bitir(A, g1.id, KISA.moves, kaynak(), new Date(t0 + sure));
    expect(r1).toMatchObject({ status: 'DONE', score: 870 });
    expect(r1.speed.fallMsMax).toBe(760); // yalnız tikin taze olduğu ilk saniyeler ölçüldü
    expect(r1.speed.offlineMs).toBeGreaterThan(sure - 10_000);
  });

  it('MF8b · canlı fiyatla ölçülen hızdan uzun süren oyun TOO_SLOW; OFFLINE aralığı sınırı uzatır', async () => {
    const t0 = Date.now() - 8 * 60_000;
    // her saniye tik, sakin piyasa (aralık 0) → 760 ms/satır; 20 kapak × 10 × 760 + 15 sn
    const sakinSinir = kisaSinir(760);
    for (let t = t0 - 60_000; t <= t0 + sakinSinir + 5_000; t += 1_000) await redisClient.zAdd(TIK, { score: t, value: `${t}:100000` });
    const g1 = await basla(A, kaynak(), new Date(t0));
    await prisma.skMergeFallGame.update({ where: { id: g1.id }, data: { seed: String(KISA.seed) } });
    const icinde = await bitir(A, g1.id, KISA.moves, kaynak(), new Date(t0 + sakinSinir - 1_000));
    expect(icinde).toMatchObject({ status: 'DONE', score: 870 });
    expect(icinde.speed).toMatchObject({ fallMsMax: 760, offlineMs: 0 });

    const g2 = await basla(A, kaynak(), new Date(t0));
    await prisma.skMergeFallGame.update({ where: { id: g2.id }, data: { seed: String(KISA.seed) } });
    const disinda = await bitir(A, g2.id, KISA.moves, kaynak(), new Date(t0 + sakinSinir + 2_000));
    expect(disinda).toMatchObject({ status: 'VOID', voidReason: 'TOO_SLOW', score: null, gold: 0 });

    // Aynı süre, ama oyunun ortasında 30 sn tik yok (OFFLINE, istemci durur) → sınır 30 sn uzar → DONE.
    await redisClient.zRemRangeByScore(TIK, t0 + 60_000, t0 + 90_000);
    const g3 = await basla(A, kaynak(), new Date(t0));
    await prisma.skMergeFallGame.update({ where: { id: g3.id }, data: { seed: String(KISA.seed) } });
    const offline = await bitir(A, g3.id, KISA.moves, kaynak(), new Date(t0 + sakinSinir + 2_000));
    expect(offline.status).toBe('DONE');
    expect(offline.speed.offlineMs).toBeGreaterThanOrEqual(25_000);
  });
});

describe('SK Merge Fall — drop · games · board', () => {
  it('MF9 · ilk drop garantili; dropTier yazılır; dropsGrant PENDING_M2; sonraki oyunda garanti yok', async () => {
    await tikYaz(100_000);
    await prisma.skMergeFallGame.deleteMany({ where: { userId: B } });
    const id = await httpBaslat(B, PAL.seed);
    const r = await httpBitir(B, id, { moves: PAL.moves });
    expect(r.body.drops.length).toBeGreaterThanOrEqual(1);
    expect(r.body.drops[0]).toMatchObject({ index: 0, tier: expect.any(Number), rarity: expect.stringMatching(/^(common|rare|epic|relic)$/) });
    expect(r.body.dropsGrant).toBe('PENDING_M2');
    const g = await prisma.skMergeFallGame.findUniqueOrThrow({ where: { id } });
    expect(g.dropTier).toBe(Math.max(...r.body.drops.map((d: any) => d.tier)));
    // Aynı tohum + defter, ama artık "ilk drop" geçmişte: garanti yok. Zar oyun
    // kimliğine bağlı (her oyun yeni cuid) → sayı karşılaştırması DEĞİL; sunucu
    // sonucu, garantisiz (`firstDropDone: true`) saf hesapla BİREBİR (S5-f: eski
    // "≤ öncekinin" iddiası ~%10 koşuda kırmızıydı).
    const id2 = await httpBaslat(B, PAL.seed);
    const r2 = await httpBitir(B, id2, { moves: PAL.moves });
    expect(r2.body.score).toBe(r.body.score);
    const aday = mfReplay(Number(PAL.seed), PAL.moves as MfMove[]);
    expect(aday.ok).toBe(true);
    const garantisiz = mfDrops({ seed: String(PAL.seed), gameId: id2, candidates: (aday as any).dropCandidates, firstDropDone: true });
    expect(r2.body.drops.map(({ cosmetic: _k, ...d }: any) => d)).toEqual(garantisiz);
    // ve aynı oyun ilk oyun olsaydı garanti ilk uygun adayı düşürürdü — fark yalnız garanti bayrağından
    const garantili = mfDrops({ seed: String(PAL.seed), gameId: id2, candidates: (aday as any).dropCandidates, firstDropDone: false });
    expect(garantili.length).toBeGreaterThanOrEqual(1);
  });

  it('MF10 · games ve board yalnız gerçek satırlar; VOID sayılmaz; başkasının oyunu 404; boş kurul dürüst boş', async () => {
    await prisma.skMergeFallGame.deleteMany({});
    const bos = await kurul(A, new Date());
    expect(bos).toMatchObject({ rows: [], you: null, total: 0 });

    await tikYaz(100_000);
    const a = await httpBaslat(A, KISA.seed);
    await httpBitir(A, a, { moves: KISA.moves }); // 870
    const b = await httpBaslat(B, PAL.seed);
    await httpBitir(B, b, { moves: PAL.moves }); // 48.190
    const v = await httpBaslat(B, KISA.seed);
    await httpBitir(B, v, { moves: [{ i: 0, col: 99 }] }); // VOID

    expect((await httpBitir(A, b, { moves: KISA.moves })).status).toBe(404);

    const k = await request(app).get('/sk/merge-fall/board').set('Authorization', tok(A));
    expect(k.status).toBe(200);
    expect(anahtarlar(k.body)).toEqual([...SOZLESME.kurul].sort());
    expect(k.body.total).toBe(2);
    expect(k.body.rows.map((x: any) => [x.rank, x.userId, x.score, x.games])).toEqual([[1, B, 48_190, 1], [2, A, 870, 1]]);
    expect(k.body.you).toMatchObject({ rank: 2, userId: A, you: true });

    const o = await request(app).get('/sk/merge-fall/games').set('Authorization', tok(B));
    expect(o.status).toBe(200);
    expect(o.body.games).toHaveLength(2);
    expect(anahtarlar(o.body.games[0])).toEqual([...SOZLESME.oyun].sort());
    expect(o.body.games.map((x: any) => x.status)).toEqual(['VOID', 'DONE']);
  });
});
