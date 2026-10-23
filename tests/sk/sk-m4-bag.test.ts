/**
 * M4 BAĞLARI · S5-c' (2026-10-02) — Arena + Merge Fall + BTC Fall, gerçek hesaplarla uçtan uca.
 * Kaynak: `DENETIM-EKSILTME-2026-10-01.json` dilim #7; `M4-MIMARI-NOTU.md` :19 · §3.6 · :308.
 *
 *  B0  — LEAGUE · AROUND YOU kimse dereceli değilken DÜRÜST BOŞ (bot yok).
 *  B1  — İKİ HESAP DÜELLO: kuşanılmış klavye (Paragon +3 → 2,3×, batarya 2 gold)
 *        ↔ klavyesiz (1,0×, 1 gold) · seçilen piyasa · görünümde iki klavye ·
 *        canlıyken REMATCH 409 · bitiş → iki oyuncunun tek Daily Streak'i bir
 *        adım; ikinci tik seriyi ikinci kez ilerletmez.
 *  B2  — VOID iadesi ÖDENEN bataryayı geri verir (2 gold), K1 sabitini değil;
 *        süresi geçmiş deneme klavyesi kuşanılı olsa da bataryayı büyütmez.
 *  B3  — piyasa seçimi eşleşme anahtarıdır (BTC ↔ ETH eşleşmez) · seçmeyen
 *        oyuncu rotasyonu seçenle eşleşir · geçersiz piyasa 400/422 · REMATCH
 *        aynı piyasa + süre ile kuyruk (yabancı 404).
 *  B4  — ROYALE KÜRSÜSÜ: 1. epic, 2. rare `SK_COSMETIC` olarak ÖDEMEYLE basılır
 *        (seçim deterministik) · iki oyuncunun serisi · ikinci tik basmaz ·
 *        `/me` geçmişinde kozmetik + seri no.
 *  B5  — GERİYE DÖNÜK BASIM, İDEMPOTENT: S5-f dönemi `cosmeticRarity` koltuğu
 *        `/me`de basılır · katalog yokken biten Merge Fall oyunu (`PENDING_M2`)
 *        `games` okumasında AYNI kozmetiklerle basılır · ikinci okuma basmaz
 *        (satır sayısı ve seri sayacı aynı).
 *  B6  — MERGE FALL bitişi drop'ları basar (EARNED_DROP) + seri; VOID seri yok.
 *  B7  — BTC FALL v2 kabul edilen skor seriyi ilerletir; VOID ilerletmez.
 *  B8  — LEAGUE · AROUND YOU: yalnız gerçek dereceli oyuncular, ELO azalan,
 *        sen dahil; kum havuzu hesabı yok.
 *  B9  — kurul satırları kuşanılmış klavyenin kademe + plus'ını taşır (arena +
 *        Merge Fall); klavyesiz oyuncuda null.
 *  B10 — GUIDE: M4 adımları bayrakla görünür, bitti kontrolleri gerçek satırdan.
 *  B11 — commit-sonrası seri kuyruğu: geri sarılan ödeme seriyi İLERLETMEZ;
 *        aynı ödeme iki kez kuyruğa girse de bir kez sayılır.
 *
 * ⚠ CANLI ANAHTARA YAZILMAZ: `terminal.fiyat` süreç başına TEST önekine yönlendirilir.
 * ⚠ Saat: `arena.saat` mock'lanır; terminal REST'i gerçek saati okur → tik iki zamana yazılır.
 */
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient, { publisher } from '../../src/core/config/redis';
import { leaderboardQueue } from '../../src/features/leaderboard/leaderboard.queue';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { PHOTON_FLAG } from '../../src/features/photon/photon.route';
import type { BtcFallEvent } from '../../src/features/photon/mergefall/v2.denetim';
import { SK_BTC_FALL_BAYRAGI } from '../../src/features/photon/mergefall/v2.route';
import { finishBtcFall, startBtcFall } from '../../src/features/photon/mergefall/v2.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { SK_TERMINAL_KLAVYE_BAYRAGI } from '../../src/features/sk-klavye/kusanma.service';
import { SK_ARENA_BAYRAGI } from '../../src/features/sk-arena/arena.route';
import { ARENA } from '../../src/features/sk-arena/arena.rules';
import { BTC_FALL, dropTier, mergePoints, openingTier } from '../../src/features/sk-arena/btc-fall.rules';
import { duelloPiyasasi } from '../../src/features/sk-arena/duel';
import { MF_DROP_ANAHTARI, ROYALE_KURSU_ANAHTARI, royaleKursuBas, royaleKursuKozmetigi } from '../../src/features/sk-arena/m4.kozmetik';
import { bekleyenSerileriIsle, seriyiCommitSonrasinaBirak } from '../../src/features/sk-arena/m4.seri';
import { MAC_BATARYASI_GOLD, macBataryasi } from '../../src/features/sk-arena/mac.rules';
import { kuyrugaGir } from '../../src/features/sk-arena/queue';
import { royaleTakvimi } from '../../src/features/sk-arena/royale';
import { MODULE_FLAG } from '../../src/features/sk-cekirdek/sk.config';
import { yolDurumu } from '../../src/features/sk-ilerleme/yol.service';
import { leverageOf } from '../../src/features/sk-klavye/keyboard.rules';
import { klavyeYarat } from '../../src/features/sk-klavye/klavye.service';
import { pickCosmetic } from '../../src/features/sk-klavye/packs.rules';
import { basla, bitir, kurul, oyunlarim } from '../../src/features/sk-merge-fall/merge-fall.service';
import type { MfMove } from '../../src/features/sk-merge-fall/replay.rules';
import { terminalFiyatKaynagi } from '../../src/features/sk-terminal/terminal.fiyat';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { pozisyonAc } from '../../src/features/sk-terminal/terminal.service';
import { SK_TERMINAL_BAYRAGI } from '../../src/features/sk-terminal/terminal.route';
import { tikle, yeniBellek } from '../../src/workers/sk-arena.worker';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { resetDatabase } from '../utils/resetDatabase';
import vektorler from './vektorler/merge-fall.json';

const mockSaat = { now: Date.now() };
jest.mock('../../src/features/sk-arena/arena.saat', () => ({
  arenaSimdi: () => new Date(mockSaat.now),
  saatKaydirmasiMs: () => 0,
}));
jest.mock('../../src/features/sk-terminal/terminal.fiyat', () => {
  const gercek = jest.requireActual('../../src/features/sk-terminal/terminal.fiyat');
  return { ...gercek, terminalFiyatKaynagi: (r?: unknown) => gercek.terminalFiyatKaynagi(r, `test:sk-m4bag:${process.pid}`) };
});
const ONEK = `test:sk-m4bag:${process.pid}`;
const kaynak = terminalFiyatKaynagi();
const PIYASALAR = ['BTC', 'ETH', 'SOL', 'JUP'] as const;

const A = 'sk_m4bag_player_a_00000000001'; // Paragon +3 kuşanılmış
const B = 'sk_m4bag_player_b_00000000001'; // klavyesiz
const P = 'sk_m4bag_player_p_00000000001'; // VOID çifti (Paragon +3)
const Q = 'sk_m4bag_player_q_00000000001';
const R = 'sk_m4bag_player_r_00000000001'; // piyasa seçimi çifti
const S = 'sk_m4bag_player_s_00000000001';
const C = 'sk_m4bag_player_c_00000000001'; // geriye dönük basım
const D = 'sk_m4bag_player_d_00000000001'; // Merge Fall (Standard +2)
const E = 'sk_m4bag_player_e_00000000001'; // BTC Fall
const K = 'sk_m4bag_player_k_00000000001'; // kum havuzu
const F = 'sk_m4bag_player_f_00000000001'; // rehber, hiç oynamamış
const HERKES = [A, B, P, Q, R, S, C, D, E, K, F];

const tok = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;
let anahtarNo = 0;
const simdi = () => new Date(mockSaat.now);
const ilerle = (ms: number) => {
  mockSaat.now += ms;
};

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({ where: { key }, update: { enabled, rolloutPercent: 100 }, create: { key, enabled, rolloutPercent: 100, description: 'test' } });
  try { await redisClient.del('feature-flags:all'); } catch { /* önbellek yumuşak bağımlılık */ }
}

async function hesapAc(id: string) {
  await prisma.user.create({
    data: {
      id, username: id.slice(10, 28), email: null, isGuest: true, identities: { anonymous: [id] },
      provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01'),
    },
  });
  await createMemoryCore(id);
}
const goldVer = (uid: string, n: number) => prisma.$transaction((tx) => addUserItemByCode(tx, uid, 'GOLD', n, 0, 'EARNED', 'UNKNOWN'));
const dolarVer = (uid: string, usd: number) =>
  applyMutation({ userId: uid, kind: 'GENERIC_REWARD', source: 'GAMEPLAY', deltaP1x: usd * 100, idempotencyKey: `test:sk-m4bag:${process.pid}:${uid}:${++anahtarNo}`, pool: 'MAIN' });
const klavyeTak = (uid: string, tier: 'paragon' | 'standard', plus: number) =>
  prisma.$transaction((tx) => klavyeYarat(tx, uid, { kind: 'KEYBOARD', tier, plus, equipped: true, origin: 'EARNED', acquisition: 'UNKNOWN' }));

async function gold(uid: string): Promise<number> {
  const s = await prisma.userItem.findMany({ where: { userId: uid, item: { itemCode: 'GOLD' } } });
  return s.reduce((n, r) => n + r.quantity, 0);
}
async function seri(uid: string) {
  // KARAR 129: SK eylemi zincir saymaz (`totalExecutions` sabit); seri çağrısının tanığı XP_EXECUTE (10) adımı.
  const p = await prisma.userMissionProgress.findUnique({ where: { userId: uid }, select: { currentStreak: true, signalXp: true, lastActiveDate: true } });
  return { streak: p?.currentStreak ?? 0, execs: (p?.signalXp ?? 0) / 10, gun: p?.lastActiveDate?.toISOString().slice(0, 10) ?? null };
}
const bugun = () => new Date().toISOString().slice(0, 10);
async function kozmetikler(uid: string) {
  return prisma.userItem.findMany({
    where: { userId: uid, item: { itemCode: 'SK_COSMETIC' } },
    select: { level: true, cosmeticVariant: true, acquisition: true, quantity: true },
    orderBy: { level: 'asc' },
  });
}
const seriSayaci = async (uid: string) => (await prisma.skWallet.findUnique({ where: { userId: uid }, select: { serialCounter: true } }))?.serialCounter ?? 0;

async function tikYaz(price: number) {
  for (const s of PIYASALAR) {
    const k = `${ONEK}:${s}:1s`;
    await redisClient.zAdd(k, [{ score: mockSaat.now, value: `${mockSaat.now}:${price}` }, { score: Date.now(), value: `${Date.now()}:${price}` }]);
    await redisClient.pExpire(k, 600_000);
  }
}
async function tikSil() {
  for (const s of PIYASALAR) await redisClient.del(`${ONEK}:${s}:1s`);
}

const get = (uid: string, yol: string) => request(app).get(`/sk/arena${yol}`).set('Authorization', tok(uid));
const post = (uid: string, yol: string, govde: object = {}) => request(app).post(`/sk/arena${yol}`).set('Authorization', tok(uid)).send(govde);
const del = (uid: string, yol: string) => request(app).delete(`/sk/arena${yol}`).set('Authorization', tok(uid));

/** Merge Fall fiyat kaynağı: sabit taze tik (oyun hızı sakin piyasa). */
const mfKaynak = {
  async olc(t: number) { return { price: 100_000, at: t }; },
  async aralik(from: number, to: number) {
    const out: Array<{ t: number; price: number }> = [];
    for (let t = Math.ceil(from / 1000) * 1000; t <= to; t += 1000) out.push({ t, price: 100_000 });
    return out;
  },
};
function vektorDefteri(id: string): { seed: number; moves: MfMove[] } {
  const v = (vektorler as any).vektorler.find((x: any) => x.id === id);
  const cols: number[] = v.adimlar.find((a: any) => a.ad === 'cols').ifade;
  const r = v.adimlar.find((a: any) => a.ad === 'r' || a.ad === 'a').ifade.args[0];
  return { seed: r, moves: cols.map((col, i) => ({ i, col })) };
}
const PAL = vektorDefteri('merge-fall.yeni.replay-03');

/** Merge Fall oyununu tohumu bilinen hâle getir (start sunucu tohumu üretir; test defteri sabit tohum ister). */
async function mfOyna(uid: string, moves: MfMove[], seed: number) {
  const t0 = new Date();
  const s = await basla(uid, mfKaynak as never, t0);
  await prisma.skMergeFallGame.update({ where: { id: s.id }, data: { seed: String(seed) } });
  return bitir(uid, s.id, moves, mfKaynak as never, new Date(t0.getTime() + 5_000));
}

/** BTC Fall: tohumdan mümkün, gücsüz defter (açılış + `n` düşürme + birleşmeler). */
function btcDefter(seed: string, n = 3) {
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
  let son = -Infinity;
  for (let i = 0; i < n; i++) {
    const tier = dropTier(seed, i);
    t = Math.max(t, son + 585);
    son = t;
    events.push(['d', i, tier, 0.5, t]);
    sayi[tier]!++;
    birlestir();
  }
  return { events, skor, sonT: t };
}

let publishSpy: jest.SpyInstance;
let lbSpy: jest.SpyInstance;

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await resetDatabase();
  for (const u of HERKES) await hesapAc(u);
  const game = await prisma.game.create({ data: { name: 'MergeFall', slug: 'mergefall', description: 'm4 bag test', status: 'ACTIVE', icon: '', gameCode: 'MERGEFALL' } });
  for (const kod of ['GOLD', 'SK_KEYBOARD', 'SK_COSMETIC']) {
    await prisma.item.create({ data: { name: kod, itemCode: kod, gameId: game.id, description: 'm4 bag test', imageUrl: '', status: 'ACTIVE' } });
  }
  for (const u of HERKES) await goldVer(u, 20);
  for (const u of HERKES) await dolarVer(u, 5_000);
  await klavyeTak(A, 'paragon', 3);
  await klavyeTak(P, 'paragon', 3);
  await klavyeTak(D, 'standard', 2);
  // Server-3 birleşimi: maçın klavyesi S2-b′ bayrağına bağlı (`mac.klavye`); kapalıyken herkes Fun 1,0×.
  for (const b of [SK_KAPI_BAYRAGI, SK_TERMINAL_BAYRAGI, SK_ARENA_BAYRAGI, 'SK_MERGE_FALL_ENABLED', SK_BTC_FALL_BAYRAGI, PHOTON_FLAG, SK_TERMINAL_KLAVYE_BAYRAGI]) await bayrak(b, true);
  publishSpy = jest.spyOn(publisher, 'publish').mockImplementation(async () => 0);
  lbSpy = jest.spyOn(leaderboardQueue, 'add').mockImplementation(async () => ({}) as never);
}, 120_000);

afterAll(async () => {
  await bekleyenSerileriIsle();
  publishSpy?.mockRestore();
  lbSpy?.mockRestore();
  try { await tikSil(); } catch { /* teardown istemciyi kapatmış olabilir */ }
  await leaderboardQueue.close();
});

const PARAGON3 = leverageOf('paragon', 3); // 2,3×

describe('B0 · lig — kimse dereceli değilken dürüst boş', () => {
  it('rows [] · sen 1200, dereceli değil', async () => {
    const r = await get(A, '/league');
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ you: { elo: 1200, league: expect.objectContaining({ id: expect.any(String) }), rated: false }, rows: [] });
  });
});

let duelId = '';

describe('B1 · iki hesap düello — kuşanılmış klavye, seçilen piyasa, tek Daily Streak', () => {
  it('kuruluş: A 2,3× / 2 gold, B 1,0× / 1 gold; piyasa ETH; görünümde iki klavye', async () => {
    expect(PARAGON3).toBe(2.3);
    expect(macBataryasi(PARAGON3)).toBe(2);
    await tikYaz(100_000);
    const goldA = await gold(A);
    const goldB = await gold(B);
    const qa = await post(A, '/queue', { durationS: 60, market: 'ETH' });
    expect([qa.status, qa.body.market, qa.body.marketChoice]).toEqual([201, 'ETH', 'ETH']);
    expect(qa.body.markets).toEqual(['BTC', 'ETH', 'SOL']);
    expect((await post(B, '/queue', { durationS: 60, market: 'eth' })).status).toBe(201); // büyük/küçük harf
    expect((await tikle(kaynak, simdi(), yeniBellek(mockSaat.now))).eslesen).toBe(1);

    const d = await prisma.skDuel.findFirstOrThrow({ where: { status: 'LIVE', OR: [{ aUserId: A }, { bUserId: A }] } });
    duelId = d.id;
    const benA = d.aUserId === A;
    expect(d.market).toBe('ETH');
    expect([benA ? d.aTier : d.bTier, benA ? d.aPlus : d.bPlus, Number(benA ? d.aLeverage : d.bLeverage), benA ? d.aBatteryGold : d.bBatteryGold]).toEqual(['paragon', 3, 2.3, 2]);
    expect([benA ? d.bTier : d.aTier, benA ? d.bPlus : d.aPlus, Number(benA ? d.bLeverage : d.aLeverage), benA ? d.bBatteryGold : d.aBatteryGold]).toEqual([null, null, 1, MAC_BATARYASI_GOLD]);
    expect(await gold(A)).toBe(goldA - 2);
    expect(await gold(B)).toBe(goldB - MAC_BATARYASI_GOLD);

    const g = await get(A, `/duel/${d.id}`);
    expect(g.body.you.keyboard).toEqual({ tier: 'paragon', plus: 3, leverage: 2.3, batteryGold: 2 });
    expect(g.body.them.keyboard).toEqual({ tier: null, plus: null, leverage: 1, batteryGold: 1 });
    const gb = await get(B, `/duel/${d.id}`);
    expect(gb.body.them.keyboard).toEqual({ tier: 'paragon', plus: 3, leverage: 2.3, batteryGold: 2 });

    // Canlı maçta REMATCH yok; yabancı maç 404.
    expect((await post(A, `/duel/${d.id}/rematch`)).body.code).toBe('DUEL_LIVE');
    expect((await post(C, `/duel/${d.id}/rematch`)).status).toBe(404);
  });

  it('bitiş: iki oyuncunun serisi BİR adım; ikinci tik ikinci kez ilerletmez', async () => {
    const onA = await seri(A);
    const onB = await seri(B);
    expect(onA.execs).toBe(0);
    ilerle(61_000);
    await tikYaz(100_000);
    expect((await tikle(kaynak, simdi(), yeniBellek(mockSaat.now))).duello).toBe(1);
    await bekleyenSerileriIsle();
    expect((await prisma.skDuel.findUniqueOrThrow({ where: { id: duelId } })).status).toBe('DONE');
    expect(await seri(A)).toEqual({ streak: 1, execs: onA.execs + 1, gun: bugun() });
    expect(await seri(B)).toEqual({ streak: 1, execs: onB.execs + 1, gun: bugun() });
    ilerle(1_000);
    await tikYaz(100_000);
    await tikle(kaynak, simdi(), yeniBellek(mockSaat.now));
    await bekleyenSerileriIsle();
    expect((await seri(A)).execs).toBe(onA.execs + 1);
    expect((await seri(B)).execs).toBe(onB.execs + 1);
  });
});

describe('B2 · VOID iadesi ödenen bataryayı geri verir', () => {
  it('P (2 gold) ve Q (1 gold) VOID sonrası bataryalarının tamamını geri alır; seri ilerlemez', async () => {
    // Q'nun kuşanılı klavyesi süresi GEÇMİŞ bir deneme Paragon +3'tür → maça Fun 1,0× ile girer.
    await prisma.$transaction((tx) => klavyeYarat(tx, Q, { kind: 'KEYBOARD', tier: 'paragon', plus: 3, equipped: true, trialEndsAt: new Date(Date.now() - 60_000), origin: 'EARNED', acquisition: 'UNKNOWN' }));
    await tikYaz(100_000);
    const goldP = await gold(P);
    const goldQ = await gold(Q);
    expect((await post(P, '/queue', { durationS: 300, market: 'SOL' })).status).toBe(201);
    expect((await post(Q, '/queue', { durationS: 300, market: 'SOL' })).status).toBe(201);
    const bellek = yeniBellek(mockSaat.now);
    expect((await tikle(kaynak, simdi(), bellek)).eslesen).toBe(1);
    const d = await prisma.skDuel.findFirstOrThrow({ where: { status: 'LIVE', OR: [{ aUserId: P }, { bUserId: P }] } });
    expect(await gold(P)).toBe(goldP - 2);
    expect(await gold(Q)).toBe(goldQ - MAC_BATARYASI_GOLD);
    await tikSil();
    ilerle(61_000);
    expect((await tikle(kaynak, simdi(), bellek)).duello).toBe(1);
    await bekleyenSerileriIsle();
    expect((await prisma.skDuel.findUniqueOrThrow({ where: { id: d.id } })).status).toBe('VOID');
    expect(await gold(P)).toBe(goldP);
    expect(await gold(Q)).toBe(goldQ);
    const iade = await prisma.economyMutation.findUniqueOrThrow({ where: { idempotencyKey: `sk-arena-refund:${d.id}:${P}` } });
    expect(iade.deltaGold).toBe(2);
    expect((await seri(P)).execs).toBe(0);
  });
});

describe('B3 · piyasa seçimi eşleşme anahtarı + REMATCH', () => {
  it('BTC ↔ ETH eşleşmez; aynı piyasa eşleşir; seçmeyen rotasyonla eşleşir; geçersiz piyasa reddedilir', async () => {
    await tikYaz(100_000);
    expect((await post(R, '/queue', { durationS: 180, market: 'BTC' })).status).toBe(201);
    expect((await post(S, '/queue', { durationS: 180, market: 'ETH' })).status).toBe(201);
    const bellek = yeniBellek(mockSaat.now);
    expect((await tikle(kaynak, simdi(), bellek)).eslesen).toBe(0);
    expect((await get(R, '/queue')).body).toMatchObject({ inQueue: true, market: 'BTC', marketChoice: 'BTC', queued: 1 });
    expect((await post(S, '/queue', { durationS: 180, market: 'BTC' })).status).toBe(201);
    ilerle(2_000); // worker eşleşmeyi 2 s'de bir koşar
    await tikYaz(100_000);
    expect((await tikle(kaynak, simdi(), bellek)).eslesen).toBe(1);
    const d = await prisma.skDuel.findFirstOrThrow({ where: { status: 'LIVE', OR: [{ aUserId: R }, { bUserId: R }] } });
    expect(d.market).toBe('BTC');

    // Geçersiz piyasa: uç 400 (şema), servis 422 MARKET_INVALID.
    expect((await post(C, '/queue', { durationS: 60, market: 'DOGE' })).status).toBe(400);
    await expect(kuyrugaGir(C, 60, kaynak, simdi(), 'DOGE')).rejects.toMatchObject({ code: 'MARKET_INVALID' });

    // Seçmeyen (null) oyuncu, o anki rotasyonu seçenle eşleşir.
    // Rotasyon 10 dk'da döner: sınıra 15 s'den yakınsa sınırı geç (aralıklı kırmızı olmasın).
    const kalan = ARENA.royaleEveryMs - (mockSaat.now % ARENA.royaleEveryMs);
    if (kalan < 15_000) {
      ilerle(kalan + 1_000);
      await tikYaz(100_000);
    }
    const rot = duelloPiyasasi(simdi());
    expect((await post(C, '/queue', { durationS: 60, market: rot })).status).toBe(201);
    const qe = await post(E, '/queue', { durationS: 60 });
    expect([qe.body.market, qe.body.marketChoice, qe.body.queued]).toEqual([rot, null, 2]);
    ilerle(2_000);
    await tikYaz(100_000);
    expect((await tikle(kaynak, simdi(), bellek)).eslesen).toBe(1);
    const d2 = await prisma.skDuel.findFirstOrThrow({ where: { status: 'LIVE', OR: [{ aUserId: C }, { bUserId: C }] } });
    expect(d2.market).toBe(rot);

    ilerle(181_000);
    await tikYaz(100_000);
    expect((await tikle(kaynak, simdi(), yeniBellek(mockSaat.now))).duello).toBe(2);
    await bekleyenSerileriIsle();
    expect((await prisma.skDuel.findUniqueOrThrow({ where: { id: d.id } })).status).toBe('DONE');
  });

  it('REMATCH: biten düellonun piyasası ve süresiyle kuyruk; kuyruktan çıkış', async () => {
    const d = await prisma.skDuel.findFirstOrThrow({ where: { status: 'DONE', OR: [{ aUserId: R }, { bUserId: R }] } });
    const r = await post(R, `/duel/${d.id}/rematch`);
    expect([r.status, r.body.inQueue, r.body.durationS, r.body.market, r.body.marketChoice]).toEqual([201, true, 180, 'BTC', 'BTC']);
    expect((await del(R, '/queue')).body).toEqual({ removed: true });
  });
});

describe('B4 · royale kürsüsü ödemeyle basılır + seri', () => {
  it('1. epic, 2. rare SK_COSMETIC (EARNED_RANK); seçim deterministik; ikinci tik basmaz; /me geçmişinde kozmetik', async () => {
    ilerle(1_000);
    await tikYaz(100_000);
    const onA = await seri(A);
    const onB = await seri(B);
    const kA = (await kozmetikler(A)).length;
    const t = royaleTakvimi(simdi());
    expect((await post(A, '/royale/join')).status).toBe(201);
    const bj = await post(B, '/royale/join');
    expect(bj.status).toBe(201);
    const id: string = bj.body.id;

    mockSaat.now = t.slotAt.getTime();
    await tikYaz(100_000);
    const bellek = yeniBellek(mockSaat.now);
    expect((await tikle(kaynak, simdi(), bellek)).royale).toBe(1);
    const p = await pozisyonAc(A, { marketId: t.market, side: 'long', margin: 1_000, mode: 'fun', clientKey: `royale-${++anahtarNo}`, matchId: id } as never, kaynak, simdi());
    expect(p.yeni).toBe(true);
    ilerle(1_000);
    await tikYaz(99_000);
    await tikle(kaynak, simdi(), bellek);
    mockSaat.now = t.slotAt.getTime() + 60_000;
    await tikYaz(99_000);
    expect((await tikle(kaynak, simdi(), bellek)).royale).toBe(1);
    await bekleyenSerileriIsle();

    const bitti = await prisma.skRoyale.findUniqueOrThrow({ where: { id }, include: { seats: true } });
    expect(bitti.status).toBe('DONE');
    const yer = new Map(bitti.seats.map((k) => [k.userId, k]));
    expect([yer.get(B)!.place, yer.get(B)!.cosmeticRarity, yer.get(A)!.place, yer.get(A)!.cosmeticRarity]).toEqual([1, 'epic', 2, 'rare']);

    const beklenenB = royaleKursuKozmetigi(id, 1, 'epic')!;
    const beklenenA = royaleKursuKozmetigi(id, 2, 'rare')!;
    const kozB = await kozmetikler(B);
    const kozA = await kozmetikler(A);
    expect(kozB.map((k) => [k.cosmeticVariant, k.acquisition, k.quantity])).toEqual([[beklenenB, 'EARNED_RANK', 1]]);
    expect(kozA.length).toBe(kA + 1);
    expect(kozA[kozA.length - 1]).toMatchObject({ cosmeticVariant: beklenenA, acquisition: 'EARNED_RANK', quantity: 1 });
    expect(await prisma.economyMutation.count({ where: { idempotencyKey: { in: [ROYALE_KURSU_ANAHTARI(id, A), ROYALE_KURSU_ANAHTARI(id, B)] }, kind: 'SK_M4_COSMETIC' } })).toBe(2);
    expect((await seri(A)).execs).toBe(onA.execs + 1);
    expect((await seri(B)).execs).toBe(onB.execs + 1);

    // İkinci tik: maç DONE, ödeme ve basım tekrarlanmaz.
    ilerle(1_000);
    await tikYaz(99_000);
    await tikle(kaynak, simdi(), bellek);
    await bekleyenSerileriIsle();
    expect((await kozmetikler(B)).length).toBe(1);
    expect((await seri(B)).execs).toBe(onB.execs + 1);

    const me = await get(B, '/me');
    const satir = me.body.history.royales.find((x: { id: string }) => x.id === id);
    expect(satir.cosmetic).toMatchObject({ id: beklenenB, rarity: 'epic', serial: kozB[0]!.level });
    expect(satir.cosmeticMinted).toBe(true);
  });
});

describe('B5 · geriye dönük basım, idempotent', () => {
  it('S5-f dönemi kürsü kaydı /me okumasında basılır; ikinci okuma basmaz', async () => {
    const slot = new Date(Date.UTC(2026, 8, 30, 10, 0, 0));
    const r = await prisma.skRoyale.create({ data: { slotAt: slot, lobbyOpenAt: new Date(slot.getTime() - 300_000), market: 'BTC', bankrollP1x: '100000', status: 'DONE', seatCount: 2 } });
    await prisma.skRoyaleSeat.create({ data: { royaleId: r.id, userId: C, joinedAt: slot, outAt: slot, place: 1, gold: 50, points: 600, cosmeticRarity: 'epic' } });
    expect(await kozmetikler(C)).toEqual([]);
    const me = await get(C, '/me');
    expect(me.status).toBe(200);
    const koz = await kozmetikler(C);
    expect(koz.map((k) => k.cosmeticVariant)).toEqual([royaleKursuKozmetigi(r.id, 1, 'epic')]);
    const sayac = await seriSayaci(C);
    await get(C, '/me');
    expect((await kozmetikler(C)).length).toBe(1);
    expect(await seriSayaci(C)).toBe(sayac);
    // İç kapı: süzgeçsiz doğrudan ikinci basım (bitiş ↔ geriye dönük yarışı) hiçbir şey basmaz, seri no harcamaz.
    expect(await prisma.$transaction((tx) => royaleKursuBas(tx, r.id, C))).toBe('ZATEN');
    expect((await kozmetikler(C)).length).toBe(1);
    expect(await seriSayaci(C)).toBe(sayac);
  });

  it('katalog yokken biten Merge Fall oyunu PENDING_M2 kalır; games okumasında AYNI kozmetiklerle basılır; ikinci okuma basmaz', async () => {
    await prisma.item.update({ where: { itemCode: 'SK_COSMETIC' }, data: { itemCode: 'SK_COSMETIC_YOK' } });
    let sonuc;
    try {
      sonuc = await mfOyna(C, PAL.moves, PAL.seed);
    } finally {
      await prisma.item.update({ where: { itemCode: 'SK_COSMETIC_YOK' }, data: { itemCode: 'SK_COSMETIC' } });
    }
    expect(sonuc.status).toBe('DONE');
    expect(sonuc.drops.length).toBeGreaterThanOrEqual(1);
    expect([sonuc.dropsGrant, sonuc.dropsMinted]).toEqual(['PENDING_M2', false]);
    expect(sonuc.drops.every((d) => d.cosmetic?.serial === null)).toBe(true);
    const beklenen = sonuc.drops.map((d) => pickCosmetic(d.rarity, d.pickBps).id);
    expect(sonuc.drops.map((d) => d.cosmetic?.id)).toEqual(beklenen);
    const once = (await kozmetikler(C)).length;

    await oyunlarim(C);
    const koz = await kozmetikler(C);
    expect(koz.length).toBe(once + beklenen.length);
    expect(koz.slice(-beklenen.length).map((k) => [k.cosmeticVariant, k.acquisition])).toEqual(beklenen.map((id) => [id, 'EARNED_DROP']));
    const tekrar = await bitir(C, sonuc.id, PAL.moves, mfKaynak as never);
    expect([tekrar.dropsGrant, tekrar.dropsMinted]).toEqual([null, true]);
    const seriler = tekrar.drops.map((d) => d.cosmetic!.serial!);
    expect(seriler).toEqual(koz.slice(-beklenen.length).map((k) => k.level));

    const sayac = await seriSayaci(C);
    await oyunlarim(C);
    expect((await kozmetikler(C)).length).toBe(once + beklenen.length);
    expect(await seriSayaci(C)).toBe(sayac);
    expect(await prisma.economyMutation.count({ where: { idempotencyKey: MF_DROP_ANAHTARI(sonuc.id) } })).toBe(1);
  });
});

describe('B6 · Merge Fall bitişi: drop basımı + seri', () => {
  it('DONE: drop\'lar bitişte basılır (EARNED_DROP), seri bir adım; VOID oyun seriyi ilerletmez', async () => {
    const on = await seri(D);
    const r = await mfOyna(D, PAL.moves, PAL.seed);
    expect(r.status).toBe('DONE');
    expect([r.dropsGrant, r.dropsMinted]).toEqual([null, true]);
    const koz = await kozmetikler(D);
    expect(koz.map((k) => k.cosmeticVariant)).toEqual(r.drops.map((d) => pickCosmetic(d.rarity, d.pickBps).id));
    expect(koz.every((k) => k.acquisition === 'EARNED_DROP')).toBe(true);
    expect(r.drops.map((d) => d.cosmetic!.serial)).toEqual(koz.map((k) => k.level));
    expect(await seri(D)).toEqual({ streak: 1, execs: on.execs + 1, gun: bugun() });

    const v = await mfOyna(D, [{ i: 0, col: 9 }], PAL.seed);
    expect(v.status).toBe('VOID');
    expect((await seri(D)).execs).toBe(on.execs + 1);
  });
});

describe('B7 · BTC Fall v2: kabul edilen skor seriyi ilerletir', () => {
  it('geçerli bitiş +1; VOID bitiş ilerletmez', async () => {
    const on = await seri(E);
    const t0 = new Date();
    const s = await startBtcFall({ userId: E }, t0);
    const d = btcDefter(s.seed);
    const r = await finishBtcFall({ userId: E, mergefallId: s.id, events: d.events }, new Date(t0.getTime() + d.sonT + 2_000));
    expect([r.valid, r.serverScore]).toEqual([true, d.skor]);
    expect((await seri(E)).execs).toBe(on.execs + 1);

    const s2 = await startBtcFall({ userId: E }, new Date());
    const v = await finishBtcFall({ userId: E, mergefallId: s2.id, events: [['m', BTC_FALL.maxTier - 1, 5]] as BtcFallEvent[] }, new Date(Date.now() + 2_000));
    expect(v.valid).toBe(false);
    expect((await seri(E)).execs).toBe(on.execs + 1);
  });
});

describe('B8 · LEAGUE · AROUND YOU — gerçek dereceli oyuncular', () => {
  it('ELO azalan, sen dahil, kum havuzu yok; satırlar gerçek derece tablosundan', async () => {
    await prisma.skArenaRating.upsert({ where: { userId: K }, update: { elo: 1201 }, create: { userId: K, elo: 1201 } });
    await prisma.skKumHavuzu.create({ data: { userId: K, note: 'm4 bag test' } });
    await prisma.skArenaRating.upsert({ where: { userId: F }, update: { elo: 1500 }, create: { userId: F, elo: 1500 } });
    const dereceli = await prisma.skArenaRating.findMany({ where: { userId: { notIn: [A, K] } } });
    const r = await get(A, '/league');
    expect(r.status).toBe(200);
    const idler = r.body.rows.map((x: { userId: string }) => x.userId);
    expect(idler).toContain(A);
    expect(idler).not.toContain(K);
    expect(r.body.rows.filter((x: { you: boolean }) => x.you)).toHaveLength(1);
    const elolar = r.body.rows.map((x: { elo: number }) => x.elo);
    expect(elolar).toEqual([...elolar].sort((a: number, b: number) => b - a));
    expect(r.body.rows.length).toBe(Math.min(6, dereceli.length) + 1);
    for (const satir of r.body.rows.filter((x: { you: boolean }) => !x.you)) {
      expect(dereceli.find((d) => d.userId === satir.userId)!.elo).toBe(satir.elo);
    }
    expect(r.body.you).toMatchObject({ elo: expect.any(Number), rated: true });
  });
});

describe('B9 · kurul satırlarında kademe + plus', () => {
  it('arena: A paragon +3, B null; Merge Fall: D standard +2, C null', async () => {
    const b = await get(B, '/board');
    expect(b.status).toBe(200);
    const satirA = b.body.rows.find((r: { userId: string }) => r.userId === A);
    const satirB = b.body.rows.find((r: { userId: string }) => r.userId === B);
    expect([satirA.tier, satirA.plus]).toEqual(['paragon', 3]);
    expect([satirB.tier, satirB.plus]).toEqual([null, null]);
    expect([b.body.you.tier, b.body.you.plus]).toEqual([null, null]);
    const mf = await kurul(D, new Date(Date.now() + 10_000));
    const satirD = mf.rows.find((r) => r.userId === D)!;
    const satirC = mf.rows.find((r) => r.userId === C)!;
    expect([satirD.tier, satirD.plus, mf.you?.tier]).toEqual(['standard', 2, 'standard']);
    expect([satirC.tier, satirC.plus]).toEqual([null, null]);
  });
});

describe('B10 · GUIDE M4 adımları', () => {
  it('bayrakla görünür; bitti kontrolleri gerçek satırdan', async () => {
    for (const k of ['SK_ONBOARDING_ENABLED', 'SK_ARCADE_ENABLED', 'SK_FORGE_ENABLED', 'SK_PACKS_ENABLED', SK_TERMINAL_BAYRAGI]) await bayrak(k, false);
    await bayrak(MODULE_FLAG.lfa!, true);
    const yeni = await yolDurumu(F, new Date());
    expect(yeni.progress).toEqual({ done: 0, total: 4 });
    expect(yeni.steps.map((s) => s.id)).toEqual(['merge-fall', 'duel', 'lfa']);
    // A: düello bitti + royale koltuğu → iki adım bitti.
    const a = await yolDurumu(A, new Date());
    expect(a.progress).toEqual({ done: 2, total: 4 });
    expect(a.steps.map((s) => s.id)).toEqual(['merge-fall', 'lfa']);
    // D: Merge Fall DONE.
    expect((await yolDurumu(D, new Date())).steps.map((s) => s.id)).toEqual(['duel', 'lfa', 'royale']);
    // Bayrak kapanınca adım görünmez.
    await bayrak(MODULE_FLAG.lfa!, false);
    await bayrak(SK_ARENA_BAYRAGI, false);
    expect((await yolDurumu(F, new Date())).progress).toEqual({ done: 0, total: 1 });
    await bayrak(SK_ARENA_BAYRAGI, true);
    await bayrak(SK_TERMINAL_BAYRAGI, true);
  });
});

describe('B11 · commit-sonrası seri kuyruğu', () => {
  it('geri sarılan ödeme seriyi ilerletmez; aynı ödeme iki kez kuyruğa girse de bir kez sayılır', async () => {
    const on = await seri(F);
    await expect(
      prisma.$transaction(async (tx) => {
        await tx.economyMutation.create({ data: { idempotencyKey: `sk-arena-payout:geri-sarilan:${F}`, userId: F, kind: 'SK_ARENA_PAYOUT', source: 'GAMEPLAY' } });
        await seriyiCommitSonrasinaBirak(tx, F, `sk-arena-payout:geri-sarilan:${F}`);
        throw new Error('geri sar');
      }),
    ).rejects.toThrow('geri sar');
    expect(await bekleyenSerileriIsle()).toBe(1);
    expect((await seri(F)).execs).toBe(on.execs);

    const anahtar = `sk-arena-payout:yazilan:${F}`;
    for (let i = 0; i < 2; i++) {
      await prisma.$transaction(async (tx) => {
        if (i === 0) await tx.economyMutation.create({ data: { idempotencyKey: anahtar, userId: F, kind: 'SK_ARENA_PAYOUT', source: 'GAMEPLAY' } });
        await seriyiCommitSonrasinaBirak(tx, F, anahtar);
      });
    }
    expect(await bekleyenSerileriIsle()).toBe(2);
    expect((await seri(F)).execs).toBe(on.execs + 1);
  });
});
