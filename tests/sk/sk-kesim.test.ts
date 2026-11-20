/**
 * `/sk/boards*` · `/sk/cutoff*` + kesim runner'ı — M3 · S3-A (2026-09-28)
 *
 * Sözleşme: `M3-MIMARI-NOTU.md` §4.1 sk-kesim · §5.1 · §9 D7; DTO tablosu
 * `Server-m3-kesim/DURUM.md`. Plan kabulü: *3 günlük simüle kesim harmonik
 * tutarları bir kez öder, tekrar koşu ödemez.*
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  K1  KAPALI DOĞAR: `SK_CUTOFF_ENABLED` kapalıyken 5 uç 404; şemsiye kapalı
 *      404; seed satırı kapalı; göç yalnız ekleme (DROP yok).
 *  K2  GET boards (play, bugün canlı): sözleşme anahtarları · `lanes` yalnız
 *      kurulu kaynaklar (play · arcade) · sıra Fun tahtasıyla AYNI ölçü
 *      (Σ net / Σ teminat) · `me` · kaynaksız kulvar 404 LANE_NOT_INSTALLED.
 *  K3  GET boards (arcade): `SkArcadeEntry.profit` toplamı; eşit skor
 *      deterministik (userId artan).
 *  K4  boards/me + cutoff/next: sıram, saf `laneReward` önizlemesi, havuzlar
 *      DEĞİŞMEMİŞ (1000/500 · 400/250 · 625), `notInstalled`, kaynak izi
 *      kodları, sıradaki 00:00 UTC.
 *  K5  Tick pencere bitmeden hiçbir şey yapmaz; `SK_CLOCK_OFFSET_MS` test
 *      dışında BOOT'U DÜŞÜRÜR.
 *  K6  3 PENCERE TEK ÖDEME (`SK_CLOCK_OFFSET_MS` +3 gün): her oyuncuya
 *      pencere başına TEK `SkCutoff` + TEK mutasyon; H2O centi ve gold
 *      harmonik eğriden (`laneReward`), gold tam sayı `goldPaid` ile `goldQty`
 *      yan yana; defter 3 COMPLETED; TEKRAR KOŞU 0 mutasyon, bakiye aynı.
 *  K7  Kaçan pencereler SIRAYLA yakalanır (2 gün birden, artan periodStart).
 *  K8  Kaynağı kurulmamış kulvar için `SkLaneEntry` doğmaz, KEYS basılmaz
 *      (`keyUnits` 0), seyrek board'da havuzun kalanı BASILMAZ; "havuzun %x'i
 *      ödendi" meta'da (= Σ laneReward(sıra) / havuz).
 *  K9  Harmonik toplam = havuz (saf; 4 havuz), `kulvarOnizleme` aynı eğri.
 *  K10 Kira yalnız ilk KEYS ödülünde + KEYS façade: fixture KEYS kulvarı →
 *      `rentKey = rentInKeys(SOL)`; SOL OFFLINE → pencere FAILED, ödeme yok,
 *      sonraki tick tamamlar; ikinci KEYS penceresinde kira 0; `SkWallet.keyUnits`
 *      = Σ totalKey; `deltaKeyUnits` satırda; IAP/AD_SSV pozitif KEYS 422
 *      KEYS_NOT_FOR_SALE; bakiye üstü harcama 409 NO_KEYS.
 *  K11 Keeper kalkanı ≤ 1 KEYS kesimde (protected / vulnerable).
 *  K12 İmza Ed25519 `sk-cutoff:<digest>` doğrulanır; `digest` = sha256(id:total:h2o:gold);
 *      history/`:windowStart` uçları; anahtar yokken üç alan null, ödeme YİNE olur.
 *  ── sk-craft-kulvar (2026-10-02): Craft kulvarları gerçek Ranked kapanışından,
 *     girişi Ranked kapısına bağlı (`terminal.kapi` › `rankedAcikMi`, bugün false) ──
 *  K13 KAPI KAPALI + DB'de Ranked kapanışları VAR → tradeAvg/account listelenmez
 *      (404), `notInstalled`da, `keysKazanilir()` yanlış; kesim `SkLaneEntry`
 *      yazmaz, KEYS basmaz; `/sk/terminal/lanes` oyuncunun kendi sayısını yine verir.
 *  K14 KAPI AÇIK (enjekte) → iki kulvar katalog sırasıyla listelenir; yalnız
 *      SK_1·RANKED·CLOSED·matchId null·[windowStart, cutoffAt) satırları; FUN,
 *      maç, teminatı 0 ve sınır (= cutoffAt) satırları dışarıda; `board.me.score`
 *      = `kulvar()` (tek kural); `boards/me` önizleme `laneReward`; `keysKazanilir()` doğru.
 *  K15 Pencere KEYS öder: `keyUnits` = Σ laneReward(sıra)·1e8 − kira (ilk), lane
 *      meta `paidPct.key`, `craftTrades` gerçek (kayıt + DTO), tekrar koşu 0; daha
 *      önce kapalıyken işlenen pencere YENİDEN HESAPLANMAZ.
 *  K16 Kapı yeniden kapanınca sonraki pencerede Craft satırı doğmaz (Ranked satırı
 *      olsa da), `craftTrades` 0; `enEskiKayit` en eski Ranked kapanışı.
 *
 * ⚠ Redis'e yazılmaz: SOL fiyatı `bagimliliklariKur` ile enjekte edilir.
 * ⚠ `Item 'H2O'` bu testte yaratılır (üretimde M2 S2-a seed'i; yoksa kesim
 *   penceresi 404 ile DÜŞER — kısmi ödeme yok; DURUM'da yazılı).
 */
import { generateKeyPairSync, createPublicKey, verify as cVerify } from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { PHASE_FLAG_SEED } from '../../src/features/configuration/feature-flag.service';
import { KEY_PER_KEYS } from '../../src/features/sk-cekirdek/sk.config';
import { sha256Hex } from '../../src/features/sk-cekirdek/sha256.rules';
import { LANE_POOL_KEYS, laneReward, rentInKeys } from '../../src/features/sk-ilerleme/rewards.rules';
import { PROTECTION_KEY } from '../../src/features/sk-topluluk/legend.rules';
import { imzaAnahtariniKur } from '../../src/features/sk-terminal/terminal.imza';
import { kaynakSok, kaynakTak, keysKazanilir, type LaneSource } from '../../src/features/sk-kesim/kesim.kaynak';
import { ACCOUNT_KAYNAGI, TRADE_AVG_KAYNAGI } from '../../src/features/sk-kesim/kesim.craft.kaynak';
import { rankedKapisiniKur, rankedKapisiniSifirla } from '../../src/features/sk-terminal/terminal.kapi';
import { kulvar } from '../../src/features/sk-terminal/terminal.service';
import { DAY_MS, KULVARLAR, kesimOzetMetni, kulvarOnizleme, nextCutoffAt, utcMidnight, type SkorSatiri } from '../../src/features/sk-kesim/kesim.rules';
import { SAAT_OFSET_DEGISKENI } from '../../src/features/sk-kesim/kesim.saat';
import { KESIM_DEFTERI, KESIM_IMZA_SURUMU, ODEME_ANAHTARI, bagimliliklariKur, bagimliliklariSifirla, kesimKanonu, kesimTik } from '../../src/features/sk-kesim/kesim.service';
import { SK_KESIM_BAYRAGI } from '../../src/features/sk-kesim/kesim.route';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { hamJsonlar, kirpilir, sutundaOnYediHane } from '../utils/kesin-json';
import { resetDatabase } from '../utils/resetDatabase';

const A = 'sk_kesim_player_a_00000000001';
const B = 'sk_kesim_player_b_00000000001';
const C = 'sk_kesim_player_c_00000000001'; // hiç oynamaz

const tok = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;
const anahtarlar = (o: object) => Object.keys(o).sort();
const iki = (n: number) => Math.round(n * 100) / 100;

/** Sözleşme tablosu (DURUM.md › S3-A sözleşme) — anahtar kümeleri, birebir. */
const SOZLESME = {
  board: ['lane', 'lanes', 'window', 'windowStart', 'cutoffAt', 'frozen', 'source', 'players', 'rows', 'me'],
  boardSatiri: ['rank', 'userId', 'handle', 'score', 'you', 'reward'],
  me: ['windowStart', 'cutoffAt', 'lanes', 'notInstalled'],
  meKulvar: ['lane', 'label', 'rank', 'score', 'players', 'preview'],
  next: ['nextCutoffAt', 'windowStart', 'remainingMs', 'closesWeek', 'closesMonth', 'lanes', 'notInstalled', 'rentDue', 'lastCutoffAt', 'kaynakIzi'],
  kayit: ['windowStart', 'cutoffAt', 'scheduled', 'lines', 'grossKeyUnits', 'rentKeyUnits', 'shieldKeyUnits', 'totalKeyUnits', 'keys', 'h2o', 'goldQty', 'goldPaid', 'solUsd', 'craftTrades', 'summary', 'digest', 'signature', 'signatureKeyId', 'signatureVersion', 'mutationId', 'paidAt'],
} as const;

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
    data: { id, username: id.slice(0, 20), email: null, isGuest: true, identities: { anonymous: [id] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
  });
  await createMemoryCore(id);
}

async function esya(uid: string, kod: 'GOLD' | 'H2O'): Promise<number> {
  const s = await prisma.userItem.findMany({ where: { userId: uid, item: { itemCode: kod } } });
  return s.reduce((n, r) => n + r.quantity, 0);
}

async function keyUnits(uid: string): Promise<bigint> {
  const w = await prisma.skWallet.findUnique({ where: { userId: uid }, select: { keyUnits: true } });
  return w?.keyUnits ?? 0n;
}

/** Fun (skMode FUN) kapanmış SK_1 pozisyonu: teminat ve ödeme $ (100 P1X = 1 $). */
async function funKapanis(uid: string, marginUsd: number, payoutUsd: number, closedAt: Date) {
  await prisma.activeMission.create({
    data: {
      userId: uid, symbol: 'BTC', side: 'REINFORCE', powerMultiplier: 1,
      deploymentIndex: '100000', energyP1x: String(marginUsd * 100), baseEnergy: String(marginUsd * 100),
      status: 'CLOSED', closedAt, openedAt: new Date(closedAt.getTime() - 60_000),
      rulesVersion: 'SK_1', skMode: 'FUN', payoutP1x: String(payoutUsd * 100),
    },
  });
}

/** Kapanmış RANKED SK_1 pozisyonu (sk-craft-kulvar fikstürü; Ranked bugün 409 — satır doğrudan deftere). */
async function rankedKapanis(uid: string, marginUsd: number, payoutUsd: number, closedAt: Date, ek: { matchId?: string } = {}) {
  await prisma.activeMission.create({
    data: {
      userId: uid, symbol: 'ETH', side: 'REINFORCE', powerMultiplier: 1,
      deploymentIndex: '100000', energyP1x: String(marginUsd * 100), baseEnergy: String(marginUsd * 100),
      status: 'CLOSED', closedAt, openedAt: new Date(closedAt.getTime() - 60_000),
      rulesVersion: 'SK_1', skMode: 'RANKED', payoutP1x: String(payoutUsd * 100), matchId: ek.matchId ?? null,
    },
  });
}

/** Uzlaşmış arcade girişi (kendi turu). */
async function arcadeSonuc(uid: string, profit: number, settledAt: Date) {
  const lockAt = new Date(settledAt.getTime() - 60_000);
  const id = `BTC-1m-${lockAt.getTime()}-${uid.slice(-4)}`;
  await prisma.skArcadeRound.upsert({
    where: { id },
    update: {},
    create: { id, market: 'BTC', roundMs: 60_000, openAt: new Date(lockAt.getTime() - 60_000), lockAt, closeAt: settledAt, status: 'SETTLED', lockPrice: 100, closePrice: 101, poolUp: 10, poolDown: 10, lockedAt: lockAt, settledAt },
  });
  await prisma.skArcadeEntry.create({
    data: { roundId: id, userId: uid, side: 'up', stake: 10, entryGold: 1, outcome: profit >= 0 ? 'win' : 'loss', payout: 10 + profit, profit, jackpot: false, settledAt },
  });
}

const D0 = utcMidnight(Date.now());
const gun = (n: number, saat = 1) => new Date(D0 + n * DAY_MS + saat * 3_600_000);
/** Kesim "şimdi"si = D0 + n gün + 1 dk — MUTLAK an (Blok 136; eskiden gerçek ana göreli: UTC 23:59'da bir pencere fazla). */
const ofset = (gunSayisi: number) => { process.env[SAAT_OFSET_DEGISKENI] = String(D0 + gunSayisi * DAY_MS + 60_000 - Date.now()); };
const ofsetKaldir = () => { delete process.env[SAAT_OFSET_DEGISKENI]; };

/** Test-only KEYS kulvarı: pencereye göre sabit satırlar (gerçek craft kaynağı M2 ile takılır). */
const KEYS_FIXTURE: Record<number, SkorSatiri[]> = {};
const keysKaynagi: LaneSource = {
  lane: 'tradeAvg',
  source: 'test:fixture:tradeAvg',
  skorlar: async (ws) => KEYS_FIXTURE[ws] ?? [],
  enEskiKayit: async () => null,
};

const solFiyati = (price: number | null) => bagimliliklariKur({ solFiyat: { olc: async (t) => (price == null ? null : { price, at: t }) } });

const ed = () => generateKeyPairSync('ed25519');
const anahtarCifti = ed();
const pem = anahtarCifti.privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;
const acikHam = Buffer.from((createPublicKey(anahtarCifti.privateKey).export({ type: 'spki', format: 'der' }) as Buffer).subarray(12));

async function mutasyonlar(uid?: string) {
  return prisma.economyMutation.findMany({ where: { kind: 'SK_CUTOFF_REWARD', ...(uid ? { userId: uid } : {}) }, orderBy: { createdAt: 'asc' } });
}
async function defter() {
  return prisma.leaderboardRewardDistribution.findMany({ where: { leaderboardId: KESIM_DEFTERI }, orderBy: { periodStart: 'asc' } });
}

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await resetDatabase();
  for (const id of [A, B, C]) await hesapAc(id);
  const game = await prisma.game.create({ data: { name: 'gskk', slug: 'gskk', description: 'kesim test', status: 'ACTIVE', icon: '', gameCode: 'GSKK' } });
  for (const [itemCode, name] of [['GOLD', 'Gold'], ['H2O', 'H2O']] as const) {
    await prisma.item.create({ data: { name, itemCode, gameId: game.id, description: 'kesim test', imageUrl: '', status: 'ACTIVE' } });
  }
  await bayrak(SK_KAPI_BAYRAGI, true);
  imzaAnahtariniKur(pem);
  solFiyati(150);
}, 60_000);

afterAll(async () => {
  ofsetKaldir();
  kaynakSok('tradeAvg');
  imzaAnahtariniKur(undefined);
  bagimliliklariSifirla();
  // #416: dosya sonraki dosyaya artık bırakmaz (A/B/C kullanıcıları, GSKK oyunu, bayraklar) — her yolda
  // (test kırmızı olsa da) temizlenir; bayrak önbelleği de silinir ki sonraki dosya bayat bayrak okumasın.
  try {
    await resetDatabase();
    if (redisClient.isOpen) await redisClient.del('feature-flags:all');
  } finally {
    if (redisClient.isOpen) await redisClient.close();
    await prisma.$disconnect();
  }
});

// ── K1 ───────────────────────────────────────────────────────────────────────
describe('K1 · kapalı doğar', () => {
  it('bayrak kapalı → 5 uç 404; şemsiye kapalı → 404; seed kapalı; göç yalnız ekleme', async () => {
    await bayrak(SK_KESIM_BAYRAGI, false);
    for (const yol of ['/sk/boards', '/sk/boards/me', '/sk/cutoff/next', '/sk/cutoff/history', `/sk/cutoff/${D0}`]) {
      expect((await request(app).get(yol).set('Authorization', tok(A))).status).toBe(404);
    }
    await bayrak(SK_KESIM_BAYRAGI, true);
    await bayrak(SK_KAPI_BAYRAGI, false);
    expect((await request(app).get('/sk/boards').set('Authorization', tok(A))).status).toBe(404);
    await bayrak(SK_KAPI_BAYRAGI, true);

    const seed = PHASE_FLAG_SEED.find((f) => f.key === SK_KESIM_BAYRAGI);
    expect(seed).toBeDefined();
    expect((seed as { enabled?: boolean }).enabled ?? false).toBe(false);

    const goc = readFileSync(join(__dirname, '../../prisma/migrations/20260930230000_sk_m3_kesim/migration.sql'), 'utf8');
    expect(goc).not.toMatch(/\bDROP\b/i);
    expect(goc).toMatch(/ADD COLUMN IF NOT EXISTS "deltaKeyUnits" BIGINT NOT NULL DEFAULT 0/);
    expect(goc).toMatch(/ADD COLUMN IF NOT EXISTS "keyUnits" BIGINT NOT NULL DEFAULT 0/);
    expect(await prisma.skLaneEntry.count()).toBe(0);
    expect(await prisma.skCutoff.count()).toBe(0);
  });

  it('hesap yoksa 409 ACCOUNT_REQUIRED', async () => {
    const r = await request(app).get('/sk/boards').set('Authorization', tok('sk_kesim_yok_000000000000001'));
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('ACCOUNT_REQUIRED');
  });
});

// ── K2 · K3 ──────────────────────────────────────────────────────────────────
describe('K2 · K3 · boards (bugün canlı)', () => {
  /**
   * `sn` saniye önce — ama bugünün penceresinden (D0) önce değil (Blok 136): UTC 00:00–00:01:30'da
   * kapanış dünkü pencereye düşüyordu. O dakikada D0'ın ilk saniyesine sıralı ms'lerle yerleşir
   * (arcade turu kimliği ms'dir; eşit an olmaz).
   */
  const simdiEksi = (sn: number) => {
    const t = Date.now() - sn * 1000;
    return new Date(t >= D0 ? t : Math.min(Date.now(), D0 + 1_000 - sn));
  };

  it('K2 · play: sözleşme anahtarları, yalnız kurulu kulvarlar, Fun tahtasıyla aynı ölçü, me', async () => {
    // A: 100 $ teminat → 130 $ ödeme (+%30) · B: 100 → 110 ve 100 → 95 (+%7,5) · C oynamaz
    await funKapanis(A, 100, 130, simdiEksi(90));
    await funKapanis(B, 100, 110, simdiEksi(80));
    await funKapanis(B, 100, 95, simdiEksi(70));
    const r = await request(app).get('/sk/boards?lane=play').set('Authorization', tok(B));
    expect(r.status).toBe(200);
    expect(anahtarlar(r.body)).toEqual([...SOZLESME.board].sort());
    expect(r.body.lanes).toEqual(['play', 'arcade']);
    expect(r.body).toMatchObject({ lane: 'play', window: 'today', frozen: false, source: 'ActiveMission:SK_1:FUN:CLOSED', players: 2 });
    expect(r.body.windowStart).toBe(new Date(D0).toISOString());
    expect(r.body.cutoffAt).toBe(new Date(nextCutoffAt(D0)).toISOString());
    expect(r.body.rows.map((x: { userId: string }) => x.userId)).toEqual([A, B]);
    expect(anahtarlar(r.body.rows[0])).toEqual([...SOZLESME.boardSatiri].sort());
    expect(r.body.rows[0]).toMatchObject({ rank: 1, handle: A.slice(0, 20), score: 30, you: false });
    expect(r.body.rows[1].score).toBeCloseTo(2.5, 9); // (10 − 5) / 200 × 100 — Σ net / Σ teminat
    expect(r.body.me).toMatchObject({ rank: 2, userId: B, you: true });
    // Blok 87 · satır kendi ödülünü taşır (KARAR 76 b): play havuzu 1.000 H2O / 500 Gold, harmonik eğri
    expect(r.body.rows.map((x: { reward: unknown }) => x.reward)).toEqual([
      { key: 0, h2o: iki(laneReward(1, 1_000)), gold: iki(laneReward(1, 500)) },
      { key: 0, h2o: iki(laneReward(2, 1_000)), gold: iki(laneReward(2, 500)) },
    ]);
    expect(r.body.me.reward).toEqual(r.body.rows[1].reward);
    const mePlay = (await request(app).get('/sk/boards/me').set('Authorization', tok(B))).body.lanes.find((x: { lane: string }) => x.lane === 'play');
    expect(mePlay.preview).toEqual(r.body.me.reward); // tek kaynak: boards/me önizlemesi = satır ödülü

    // Varsayılan kulvar ilk kurulu (play); kurulmamış kulvar LİSTELENMEZ → 404
    expect((await request(app).get('/sk/boards').set('Authorization', tok(A))).body.lane).toBe('play');
    for (const lane of ['tradeAvg', 'manip', 'lfa', 'mergeFall', 'arena', 'weeklyTradeAvg']) {
      const k = await request(app).get(`/sk/boards?lane=${lane}`).set('Authorization', tok(A));
      expect(k.status).toBe(404);
      expect(k.body.code).toBe('LANE_NOT_INSTALLED');
    }
    expect(await prisma.skLaneEntry.count()).toBe(0); // canlı board yazmaz
  });

  it('K3 · arcade: profit toplamı; eşit skor deterministik (userId artan)', async () => {
    await arcadeSonuc(A, 5, simdiEksi(60));
    await arcadeSonuc(B, 8, simdiEksi(50));
    await arcadeSonuc(B, -3, simdiEksi(40)); // B toplam 5 = A → eşitlik
    const r = await request(app).get('/sk/boards?lane=arcade').set('Authorization', tok(A));
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ lane: 'arcade', source: 'SkArcadeEntry.profit', players: 2 });
    expect(r.body.rows.map((x: { userId: string; score: number; rank: number }) => [x.userId, x.score, x.rank])).toEqual([[A, 5, 1], [B, 5, 2]]);
    expect(r.body.rows[0].reward).toEqual({ key: 0, h2o: iki(laneReward(1, 400)), gold: iki(laneReward(1, 250)) }); // arcade havuzu, play'inki değil
    expect(r.body.me).toMatchObject({ rank: 1, you: true });
  });
});

// ── K4 ───────────────────────────────────────────────────────────────────────
describe('K4 · boards/me + cutoff/next', () => {
  it('sıram, saf önizleme, havuzlar değişmemiş, notInstalled, kaynak izi, sıradaki 00:00 UTC', async () => {
    const me = await request(app).get('/sk/boards/me').set('Authorization', tok(B));
    expect(me.status).toBe(200);
    expect(anahtarlar(me.body)).toEqual([...SOZLESME.me].sort());
    expect(me.body.lanes.map((l: { lane: string }) => l.lane)).toEqual(['play', 'arcade']);
    expect(anahtarlar(me.body.lanes[0])).toEqual([...SOZLESME.meKulvar].sort());
    expect(me.body.lanes[0]).toMatchObject({ lane: 'play', rank: 2, players: 2, preview: { key: 0, h2o: iki(laneReward(2, 1_000)), gold: iki(laneReward(2, 500)) } });
    expect(me.body.lanes[1]).toMatchObject({ lane: 'arcade', rank: 2, preview: { key: 0, h2o: iki(laneReward(2, 400)), gold: iki(laneReward(2, 250)) } });
    expect(me.body.notInstalled).toEqual(KULVARLAR.map((k) => k.id).filter((id) => id !== 'play' && id !== 'arcade'));

    const next = await request(app).get('/sk/cutoff/next').set('Authorization', tok(C));
    expect(next.status).toBe(200);
    expect(anahtarlar(next.body)).toEqual([...SOZLESME.next].sort());
    expect(next.body.nextCutoffAt).toBe(new Date(nextCutoffAt(D0)).toISOString());
    expect(next.body.remainingMs).toBeGreaterThan(0);
    expect(next.body.remainingMs).toBeLessThanOrEqual(DAY_MS);
    expect(next.body.lanes[0]).toMatchObject({ lane: 'play', rank: null, preview: { key: 0, h2o: 0, gold: 0 }, pool: { key: 0, h2o: 1_000, gold: 500 } });
    expect(next.body.lanes[1].pool).toEqual({ key: 0, h2o: 400, gold: 250 });
    expect(next.body).toMatchObject({ rentDue: true, lastCutoffAt: null, kaynakIzi: { keysHavuzu: 'EO3FX7NX', kesimSaati: 'SZAYXQBK', kira: 'UC704WC1' } });
    // Havuzlar prototipten AYNEN (KARAR 10): kaynak metin
    const cfg = readFileSync(join(__dirname, '../../src/features/sk-cekirdek/sk.config.ts'), 'utf8');
    expect(cfg).toMatch(/playH2OPool: 1_000, playGoldPool: 500, arcadeH2OPool: 400, arcadeGoldPool: 250/);
    expect(LANE_POOL_KEYS).toBe(625);
  });
});

// ── K5 ───────────────────────────────────────────────────────────────────────
describe('K5 · saat', () => {
  it('pencere bitmeden tick hiçbir şey yapmaz', async () => {
    const r = await kesimTik(); // gerçek şimdi: bugünün penceresi bitmedi
    expect(r).toEqual({ islenen: [], atlanan: [] });
    expect(await prisma.skCutoff.count()).toBe(0);
    expect(await defter()).toHaveLength(0);
  });

  it('SK_CLOCK_OFFSET_MS test dışında modül yüklenirken fırlatır (boot düşer)', () => {
    const env = { ...process.env };
    try {
      process.env.NODE_ENV = 'production';
      process.env[SAAT_OFSET_DEGISKENI] = '86400000';
      jest.isolateModules(() => {
        expect(() => require('../../src/features/sk-kesim/kesim.saat')).toThrow(/test-only/);
      });
      process.env.NODE_ENV = 'test';
      jest.isolateModules(() => {
        const m = require('../../src/features/sk-kesim/kesim.saat');
        expect(m.saatOfsetiMs()).toBe(86_400_000);
      });
    } finally {
      process.env = env;
    }
  });
});

// ── K6 · K7 · K8 ─────────────────────────────────────────────────────────────
describe('K6 · K7 · K8 · üç pencere tek ödeme, kaçan pencereler, kurulmamış kulvar', () => {
  it('K6 · 3 pencere: her oyuncuya tek kayıt + tek mutasyon, harmonik tutarlar, tekrar koşu 0', async () => {
    // Gün 1 ve 2'ye de veri: A play 1. (+%20), B play 2. (+%5); arcade yalnız B
    for (const g of [1, 2]) {
      await funKapanis(A, 100, 120, gun(g));
      await funKapanis(B, 100, 105, gun(g));
      await arcadeSonuc(B, 4, gun(g, 2));
    }
    const goldOnceA = await esya(A, 'GOLD');
    const h2oOnceA = await esya(A, 'H2O');
    ofset(3); // şimdi = D3 00:01 → D0, D1, D2 bitti
    const r = await kesimTik();
    expect(r.islenen.map((p) => p.windowStart)).toEqual([D0, D0 + DAY_MS, D0 + 2 * DAY_MS]);
    expect(r.atlanan).toEqual([]);

    // Defter: 3 COMPLETED, sıralı
    const d = await defter();
    expect(d.map((x) => [x.periodStart.getTime(), x.status])).toEqual([[D0, 'COMPLETED'], [D0 + DAY_MS, 'COMPLETED'], [D0 + 2 * DAY_MS, 'COMPLETED']]);

    // A: 3 pencere × play 1. → h2o 192,78 · gold 96,39 (goldPaid 96); D0'da arcade 1. de var
    const kayitlarA = await prisma.skCutoff.findMany({ where: { userId: A }, orderBy: { windowStart: 'asc' } });
    expect(kayitlarA).toHaveLength(3);
    const playH2o = iki(laneReward(1, 1_000));
    const playGold = iki(laneReward(1, 500));
    expect(kayitlarA[1]).toMatchObject({ h2oCenti: Math.round(playH2o * 100), goldPaid: Math.round(playGold), totalKey: 0n, grossKey: 0n, rentKey: 0n });
    expect(kayitlarA[1]!.goldQty.toNumber()).toBe(playGold);
    expect(kayitlarA[0]!.h2oCenti).toBe(Math.round(iki(playH2o + iki(laneReward(1, 400))) * 100));
    // Blok 113 (KARAR 79 F-2): özet VERİLEN gold'u söyler (`goldPaid` = `Math.round`), `goldQty` ondalıklı kalır.
    expect(kayitlarA[0]!.summary).toBe(`+${(playH2o + iki(laneReward(1, 400))).toFixed(2)} H2O · +${Math.round(playGold + iki(laneReward(1, 250)))} gold`);
    expect(kayitlarA[0]!.summary.endsWith(`+${kayitlarA[0]!.goldPaid} gold`)).toBe(true);
    const satirlar = kayitlarA[1]!.lines as Array<{ lane: string; rank: number | null; key: number; h2o: number; gold: number }>;
    expect(satirlar.find((l) => l.lane === 'play')).toMatchObject({ rank: 1, key: 0, h2o: playH2o, gold: playGold });
    expect(satirlar.some((l) => l.lane === 'arcade')).toBe(false); // D1'de A arcade oynamadı

    // Her (oyuncu, pencere) için TEK mutasyon; cüzdan toplamları = kayıt toplamları
    const mA = await mutasyonlar(A);
    expect(mA).toHaveLength(3);
    expect(new Set(mA.map((m) => m.idempotencyKey))).toEqual(new Set(kayitlarA.map((k) => ODEME_ANAHTARI(A, k.windowStart.getTime()))));
    expect(mA.every((m) => m.source === 'GAMEPLAY' && m.deltaKeyUnits === 0n)).toBe(true);
    expect((await esya(A, 'H2O')) - h2oOnceA).toBe(kayitlarA.reduce((n, k) => n + k.h2oCenti, 0));
    expect((await esya(A, 'GOLD')) - goldOnceA).toBe(kayitlarA.reduce((n, k) => n + k.goldPaid, 0));
    // C hiç oynamadı → kayıt yok; B 3 kayıt
    expect(await prisma.skCutoff.count({ where: { userId: C } })).toBe(0);
    expect(await prisma.skCutoff.count({ where: { userId: B } })).toBe(3);

    // TEKRAR KOŞU: 0 mutasyon, 0 yeni kayıt, bakiye aynı
    const once = { m: (await mutasyonlar()).length, k: await prisma.skCutoff.count(), h2o: await esya(A, 'H2O'), gold: await esya(A, 'GOLD') };
    const r2 = await kesimTik();
    expect(r2).toEqual({ islenen: [], atlanan: [] });
    expect((await mutasyonlar()).length).toBe(once.m);
    expect(await prisma.skCutoff.count()).toBe(once.k);
    expect(await esya(A, 'H2O')).toBe(once.h2o);
    expect(await esya(A, 'GOLD')).toBe(once.gold);
  });

  it('K7 · kaçan iki pencere sırayla yakalanır', async () => {
    await funKapanis(A, 100, 110, gun(3));
    await funKapanis(B, 100, 140, gun(4));
    ofset(5); // D3 ve D4 bitti
    const r = await kesimTik();
    expect(r.islenen.map((p) => p.windowStart)).toEqual([D0 + 3 * DAY_MS, D0 + 4 * DAY_MS]);
    const d = await defter();
    expect(d).toHaveLength(5);
    expect(d.every((x) => x.status === 'COMPLETED')).toBe(true);
    expect(d.map((x) => x.periodStart.getTime())).toEqual([0, 1, 2, 3, 4].map((n) => D0 + n * DAY_MS));
    // D3'te yalnız A (1.), D4'te yalnız B (1.)
    expect(await prisma.skCutoff.count({ where: { windowStart: new Date(D0 + 3 * DAY_MS) } })).toBe(1);
    expect((await prisma.skCutoff.findFirst({ where: { windowStart: new Date(D0 + 4 * DAY_MS) } }))?.userId).toBe(B);
  });

  it('K8 · kurulmamış kulvar için satır doğmaz, KEYS basılmaz, kalan havuz basılmaz, %x meta\'da', async () => {
    const kulvarlar = await prisma.skLaneEntry.groupBy({ by: ['lane'], _count: true });
    expect(kulvarlar.map((k) => k.lane).sort()).toEqual(['arcade', 'play']);
    expect(await keyUnits(A)).toBe(0n);
    expect(await keyUnits(B)).toBe(0n);
    expect(await prisma.economyMutation.count({ where: { deltaKeyUnits: { not: 0n } } })).toBe(0);

    // D1: play 2 oyuncu → ödenen = laneReward(1)+laneReward(2); kalan BASILMAZ
    const d1 = (await defter()).find((x) => x.periodStart.getTime() === D0 + DAY_MS)!;
    const meta = d1.meta as { players: number; paidUsers: number; lanes: Record<string, { players: number; paid: { h2o: number; gold: number }; pool: { h2o: number }; paidPct: { h2o: number; gold: number } }> };
    expect(meta).toMatchObject({ players: 2, paidUsers: 2 });
    expect(meta.lanes.play!.players).toBe(2);
    expect(meta.lanes.play!.paid.h2o).toBeCloseTo(iki(laneReward(1, 1_000)) + iki(laneReward(2, 1_000)), 6);
    expect(meta.lanes.play!.paidPct.h2o).toBeCloseTo((iki(laneReward(1, 1_000)) + iki(laneReward(2, 1_000))) / 1_000, 6);
    expect(meta.lanes.play!.paidPct.h2o).toBeLessThan(0.3); // 1000 H2O'nun ~%29'u; kalanı yok
    expect(meta.lanes.arcade!.players).toBe(1);
    expect(meta.lanes.arcade!.paidPct.h2o).toBeCloseTo(iki(laneReward(1, 400)) / 400, 6);
    expect(Object.keys(meta.lanes).sort()).toEqual(['arcade', 'play']);
    // H2O toplamı gerçekten ödenen: A + B centi
    const kayitlar = await prisma.skCutoff.findMany({ where: { windowStart: new Date(D0 + DAY_MS) } });
    expect(kayitlar.reduce((n, k) => n + k.h2oCenti, 0)).toBe(Number((d1.meta as { h2oCenti: number }).h2oCenti));
  });
});

// ── K9 ───────────────────────────────────────────────────────────────────────
describe('K9 · harmonik toplam = havuz (saf)', () => {
  it.each([[1_000], [500], [400], [250], [625], [1_250], [2_500]])('havuz %d: Σ laneReward(1..100) = havuz; 101. sıra 0', (pool) => {
    let toplam = 0;
    for (let r = 1; r <= 100; r++) toplam += laneReward(r, pool);
    expect(toplam).toBeCloseTo(pool, 9);
    expect(laneReward(101, pool)).toBe(0);
  });
  it('kulvarOnizleme aynı eğri; 1. sıra ≈ havuz / 5,187', () => {
    expect(kulvarOnizleme('play', 1)).toEqual({ key: 0, h2o: iki(laneReward(1, 1_000)), gold: iki(laneReward(1, 500)) });
    expect(kulvarOnizleme('tradeAvg', 1).key).toBe(Math.round(laneReward(1) * KEY_PER_KEYS));
    expect(laneReward(1)).toBeCloseTo(120.49, 1);
    expect(kulvarOnizleme('arcade', null)).toEqual({ key: 0, h2o: 0, gold: 0 });
    expect(kulvarOnizleme('arena', 101)).toEqual({ key: 0, h2o: 0, gold: 0 });
  });
});

// ── K10 · K11 ────────────────────────────────────────────────────────────────
describe('K10 · K11 · KEYS: kira ilk ödülde, façade, keeper kalkanı', () => {
  const D5 = D0 + 5 * DAY_MS;
  const D6 = D0 + 6 * DAY_MS;
  const D7 = D0 + 7 * DAY_MS;
  const brut = Math.round(laneReward(1) * KEY_PER_KEYS);
  const kira = Math.round(rentInKeys(150, 1) * KEY_PER_KEYS);

  beforeAll(() => {
    kaynakTak(keysKaynagi);
    KEYS_FIXTURE[D5] = [{ userId: A, score: 9 }];
    KEYS_FIXTURE[D6] = [{ userId: A, score: 9 }];
    KEYS_FIXTURE[D7] = [{ userId: A, score: 9 }];
  });

  it('K10a · SOL OFFLINE → pencere FAILED, ödeme yok; sonraki tick fiyatla tamamlar; kira = rentInKeys(SOL)', async () => {
    ofset(6); // D5 bitti
    solFiyati(null);
    await expect(kesimTik()).rejects.toMatchObject({ code: 'RENT_PRICE_OFFLINE' });
    const d5 = (await defter()).find((x) => x.periodStart.getTime() === D5)!;
    expect(d5.status).toBe('FAILED');
    expect((d5.meta as { code: string }).code).toBe('RENT_PRICE_OFFLINE');
    expect(await prisma.skCutoff.count({ where: { windowStart: new Date(D5) } })).toBe(0);
    expect(await keyUnits(A)).toBe(0n);
    // Donmuş sıra yazıldı (yeniden hesaplanmaz)
    expect(await prisma.skLaneEntry.count({ where: { lane: 'tradeAvg', windowStart: new Date(D5) } })).toBe(1);

    solFiyati(150);
    const r = await kesimTik();
    expect(r.islenen.map((p) => p.windowStart)).toEqual([D5]);
    const k = await prisma.skCutoff.findUniqueOrThrow({ where: { userId_windowStart: { userId: A, windowStart: new Date(D5) } } });
    expect(k.grossKey).toBe(BigInt(brut));
    expect(k.rentKey).toBe(BigInt(kira));
    expect(k.totalKey).toBe(BigInt(brut - kira));
    expect(k.solUsd).toBe(150);
    expect(k.shieldKey).toBe(0n);
    expect(await keyUnits(A)).toBe(BigInt(brut - kira));
    const m = (await mutasyonlar(A)).find((x) => x.idempotencyKey === ODEME_ANAHTARI(A, D5))!;
    expect(m.deltaKeyUnits).toBe(BigInt(brut - kira));
    expect(k.mutationId).toBe(m.id);
    expect(k.summary).toMatch(/^\+\d+\.\d{4} KEYS$/); // KARAR 79: 4 sabit hane
    expect(((await defter()).find((x) => x.periodStart.getTime() === D5))!.status).toBe('COMPLETED');
  });

  it('K10b · ikinci KEYS penceresinde kira 0 (hesap açık); bakiye birikir', async () => {
    ofset(7);
    const onceki = await keyUnits(A);
    const r = await kesimTik();
    expect(r.islenen.map((p) => p.windowStart)).toEqual([D6]);
    const k = await prisma.skCutoff.findUniqueOrThrow({ where: { userId_windowStart: { userId: A, windowStart: new Date(D6) } } });
    expect(k.rentKey).toBe(0n);
    expect(k.solUsd).toBeNull();
    expect(k.totalKey).toBe(BigInt(brut));
    expect(await keyUnits(A)).toBe(onceki + BigInt(brut));
    const next = await request(app).get('/sk/cutoff/next').set('Authorization', tok(A));
    expect(next.body.rentDue).toBe(false);
    expect(next.body.lastCutoffAt).toBe(new Date(D6).toISOString());
  });

  it('K10c · façade: IAP/AD_SSV pozitif KEYS 422 KEYS_NOT_FOR_SALE; bakiye üstü 409 NO_KEYS; bakiye içi düşer', async () => {
    for (const source of ['IAP', 'TOPUP', 'CARAVAN', 'AD_SSV'] as const) {
      await expect(applyMutation({ userId: A, kind: 'GENERIC_REWARD', source, deltaKeyUnits: 1n, idempotencyKey: `test:sk-kesim:${process.pid}:yasak:${source}` }))
        .rejects.toMatchObject({ statusCode: 422, code: 'KEYS_NOT_FOR_SALE' });
    }
    const bakiye = await keyUnits(A);
    await expect(applyMutation({ userId: A, kind: 'GENERIC_REWARD', source: 'GAMEPLAY', deltaKeyUnits: -(bakiye + 1n), idempotencyKey: `test:sk-kesim:${process.pid}:fazla` }))
      .rejects.toMatchObject({ statusCode: 409, code: 'NO_KEYS' });
    expect(await keyUnits(A)).toBe(bakiye);
    await applyMutation({ userId: A, kind: 'GENERIC_REWARD', source: 'GAMEPLAY', deltaKeyUnits: -1n, idempotencyKey: `test:sk-kesim:${process.pid}:bir` });
    expect(await keyUnits(A)).toBe(bakiye - 1n);
    // C'nin SkWallet satırı yok → negatif 409, pozitif satırı DOĞURUR
    await expect(applyMutation({ userId: C, kind: 'GENERIC_REWARD', source: 'GAMEPLAY', deltaKeyUnits: -1n, idempotencyKey: `test:sk-kesim:${process.pid}:c-eksi` }))
      .rejects.toMatchObject({ code: 'NO_KEYS' });
    await applyMutation({ userId: C, kind: 'GENERIC_REWARD', source: 'GAMEPLAY', deltaKeyUnits: 5n, idempotencyKey: `test:sk-kesim:${process.pid}:c-arti` });
    expect(await keyUnits(C)).toBe(5n);
    expect((await prisma.economyMutation.findUnique({ where: { idempotencyKey: `test:sk-kesim:${process.pid}:c-arti` } }))!.deltaKeyUnits).toBe(5n);
  });

  it('K11 · keeper kalkanı: ≤ 1 KEYS kesimde (protected); KEYS yoksa vulnerable; kayıt tutmazsa ödeme düşer', async () => {
    // Dalga 3: üretim bağımlılıkları — bekçi gerçek `SkKeeper` satırından, kalkan
    // S3-B `kalkanUygula` ile ödeme transaction'ında yazılır. SOL yine enjekte.
    const bekci = await prisma.skKeeper.create({ data: { no: 1, userId: A, since: gun(0), how: 'test: kesim kalkanı', paidKeyUnits: 0n } });
    await funKapanis(B, 100, 110, gun(7)); // B: play 1. → H2O/gold, KEYS yok; bekçi değil
    ofset(8);
    const onceki = await keyUnits(A);

    // (a) Kalkan bekçinin satırına yazılamadıysa (kesilen ≠ kayıt) ödeme YOK: kalkan öder de korunmaz durumu doğmaz.
    bagimliliklariKur({ kalkan: async () => 0n });
    await expect(kesimTik()).rejects.toMatchObject({ code: 'KEEPER_SHIELD_MISMATCH' });
    expect(await prisma.skCutoff.count({ where: { userId: A, windowStart: new Date(D7) } })).toBe(0);
    expect(await keyUnits(A)).toBe(onceki);
    expect((await defter()).find((x) => x.periodStart.getTime() === D7)!.status).toBe('FAILED');

    // (b) Üretim kalkanı: sonraki tick tamamlar.
    bagimliliklariSifirla();
    solFiyati(150);
    const r = await kesimTik();
    expect(r.islenen.map((p) => p.windowStart)).toEqual([D7]);
    const a = await prisma.skCutoff.findUniqueOrThrow({ where: { userId_windowStart: { userId: A, windowStart: new Date(D7) } } });
    expect(a.shieldKey).toBe(BigInt(PROTECTION_KEY));
    expect(a.totalKey).toBe(BigInt(brut - PROTECTION_KEY));
    expect(await keyUnits(A)).toBe(onceki + BigInt(brut - PROTECTION_KEY));
    const k = await prisma.skKeeper.findUniqueOrThrow({ where: { id: bekci.id } });
    expect(k.protectedUntil?.getTime()).toBe(a.cutoffAt.getTime() + DAY_MS);
    expect(k.lastShieldWindow?.getTime()).toBe(a.cutoffAt.getTime());
    expect(k.shieldKeyUnits).toBe(BigInt(PROTECTION_KEY));
    const b = await prisma.skCutoff.findUniqueOrThrow({ where: { userId_windowStart: { userId: B, windowStart: new Date(D7) } } });
    expect(b.shieldKey).toBe(0n);
    expect(b.grossKey).toBe(0n);
    await prisma.skKeeper.delete({ where: { id: bekci.id } });
  });
});

// ── K12 ──────────────────────────────────────────────────────────────────────
describe('K12 · imza, history, kayıt ucu, anahtarsız', () => {
  it('imza Ed25519 `sk-cutoff:<digest>` doğrulanır; digest sha256(id:total:h2o:gold); uçlar', async () => {
    const h = await request(app).get('/sk/cutoff/history?limit=3').set('Authorization', tok(A));
    expect(h.status).toBe(200);
    expect(h.body.records).toHaveLength(3);
    expect(h.body.nextCursor).toBe(String(h.body.records[2].windowStart ? Date.parse(h.body.records[2].windowStart) : 0));
    const kayit = h.body.records[0];
    expect(anahtarlar(kayit)).toEqual([...SOZLESME.kayit].sort());
    expect(kayit.signatureVersion).toBe(KESIM_IMZA_SURUMU);
    // KARAR 79 b: `summary` isteğin dilinde, kaydın sayılarından; EN yeni kayıtta saklı summary ile bayt bayt.
    const ozet = (r: { totalKeyUnits: string; h2o: number; goldQty: number }, dil: 'en' | 'tr') => kesimOzetMetni({ keyUnits: Number(r.totalKeyUnits), h2o: r.h2o, gold: r.goldQty }, dil);
    for (const r of h.body.records) {
      const satir = await prisma.skCutoff.findUniqueOrThrow({ where: { userId_windowStart: { userId: A, windowStart: new Date(r.windowStart) } } });
      expect(r.summary).toBe(satir.summary);
      expect(r.summary).toBe(ozet(r, 'en'));
    }
    const trH = await request(app).get('/sk/cutoff/history?limit=3').set('Authorization', tok(A)).set('Accept-Language', 'tr-TR,tr;q=0.9');
    expect(trH.body.records.map((r: { summary: string }) => r.summary)).toEqual(h.body.records.map((r: Parameters<typeof ozet>[0]) => ozet(r, 'tr')));
    expect(trH.body.records[0].summary).not.toBe(kayit.summary);
    expect(trH.body.records[0].summary).toMatch(/\d,\d/);
    expect(cVerify(null, Buffer.from(kesimKanonu(kayit.digest), 'utf8'), createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), acikHam]), format: 'der', type: 'spki' }), Buffer.from(kayit.signature, 'base64'))).toBe(true);
    const ws = Date.parse(kayit.windowStart);
    const id = `cutoff-${ws}-${nextCutoffAt(ws)}`;
    expect(kayit.digest).toBe(sha256Hex(`${id}:${Number(kayit.totalKeyUnits)}:${kayit.h2o}:${kayit.goldQty}`));
    // DENETIM-FLOAT C: süitin yazdığı BÜTÜN kesim satırlarında digest saklanan sütunlardan yeniden kurulur.
    const satirlar = await prisma.skCutoff.findMany({ select: { windowStart: true, cutoffAt: true, totalKey: true, h2oCenti: true, goldQty: true, digest: true } });
    expect(satirlar.length).toBeGreaterThan(3);
    for (const s of satirlar) {
      const sid = `cutoff-${s.windowStart.getTime()}-${s.cutoffAt.getTime()}`;
      expect(sha256Hex(`${sid}:${Number(s.totalKey)}:${s.h2oCenti / 100}:${s.goldQty.toNumber()}`)).toBe(s.digest);
    }

    // ikinci sayfa imleçle; geçersiz imleç 400
    const h2 = await request(app).get(`/sk/cutoff/history?cursor=${h.body.nextCursor}&limit=50`).set('Authorization', tok(A));
    expect(h2.status).toBe(200);
    expect(h2.body.records.length + 3).toBe(await prisma.skCutoff.count({ where: { userId: A } }));
    expect(h2.body.nextCursor).toBeNull();
    expect((await request(app).get('/sk/cutoff/history?cursor=abc').set('Authorization', tok(A))).status).toBe(400);

    // tek kayıt: epoch ms ya da ISO; başkasının penceresi → kendi kaydım yoksa 404
    const t = await request(app).get(`/sk/cutoff/${ws}`).set('Authorization', tok(A));
    expect(t.status).toBe(200);
    expect(t.body).toMatchObject({ digest: kayit.digest, canon: kesimKanonu(kayit.digest) });
    expect((await request(app).get(`/sk/cutoff/${ws}`).set('Authorization', tok(A)).set('Accept-Language', 'tr')).body.summary).toBe(ozet(kayit, 'tr'));
    expect((await request(app).get(`/sk/cutoff/${new Date(ws).toISOString()}`).set('Authorization', tok(A))).body.digest).toBe(kayit.digest);
    const yok = await request(app).get(`/sk/cutoff/${D0 + 4 * DAY_MS}`).set('Authorization', tok(A)); // D4'te yalnız B
    expect(yok.status).toBe(404);
    expect(yok.body.code).toBe('CUTOFF_NOT_FOUND');
    expect((await request(app).get('/sk/cutoff/abc').set('Authorization', tok(A))).status).toBe(400);

    // Donmuş board geçmiş pencerede SkLaneEntry'den
    const b = await request(app).get(`/sk/boards?lane=play&window=${D0 + DAY_MS}`).set('Authorization', tok(B));
    expect(b.status).toBe(200);
    expect(b.body).toMatchObject({ frozen: true, window: new Date(D0 + DAY_MS).toISOString(), players: 2 });
    expect(b.body.rows.map((x: { userId: string }) => x.userId)).toEqual([A, B]);
    // Donmuş satırın ödülü = o pencerede o sıraya gerçekten ödenen play satırı
    const odenen = (await request(app).get(`/sk/cutoff/${D0 + DAY_MS}`).set('Authorization', tok(A))).body.lines.find((x: { lane: string }) => x.lane === 'play');
    expect(odenen.rank).toBe(1);
    expect(b.body.rows[0].reward).toEqual({ key: odenen.key, h2o: odenen.h2o, gold: odenen.gold });
  });

  it('anahtar yokken üç imza alanı null, ödeme YİNE olur', async () => {
    imzaAnahtariniKur(null);
    await funKapanis(A, 100, 120, gun(8));
    ofset(9);
    const r = await kesimTik();
    expect(r.islenen.map((p) => p.windowStart)).toEqual([D0 + 8 * DAY_MS]);
    const k = await prisma.skCutoff.findUniqueOrThrow({ where: { userId_windowStart: { userId: A, windowStart: new Date(D0 + 8 * DAY_MS) } } });
    expect([k.signature, k.signatureKeyId, k.signatureVersion]).toEqual([null, null, null]);
    expect(k.mutationId).not.toBeNull();
    expect(k.h2oCenti).toBe(Math.round(iki(laneReward(1, 1_000)) * 100));
    imzaAnahtariniKur(pem);
  });
});

// ── K13 · K14 · K15 · K16 · Craft kulvarları (sk-craft-kulvar, 2026-10-02) ───
describe('K13–K16 · Craft (Ranked) kulvarları: kapı, tek ölçü, KEYS ödemesi, craftTrades', () => {
  const D9 = D0 + 9 * DAY_MS;
  const D10 = D0 + 10 * DAY_MS;
  const D11 = D0 + 11 * DAY_MS;
  const saat = (ms: number) => { process.env[SAAT_OFSET_DEGISKENI] = String(ms - Date.now()); };
  const kira = Math.round(rentInKeys(150, 1) * KEY_PER_KEYS);
  const birim = (keys: number) => Math.round(keys * KEY_PER_KEYS);
  const kulvarSira = async (lane: string, uid: string, window?: string) =>
    request(app).get(`/sk/boards?lane=${lane}${window ? `&window=${window}` : ''}`).set('Authorization', tok(uid));

  beforeAll(() => {
    // K10 fikstürü `tradeAvg`i ezmişti; gerçek Craft kaynakları geri takılır. Kapı üretim (kapalı).
    kaynakTak(TRADE_AVG_KAYNAGI);
    kaynakTak(ACCOUNT_KAYNAGI);
    rankedKapisiniSifirla();
    solFiyati(150);
    imzaAnahtariniKur(pem);
  });
  afterAll(() => { rankedKapisiniSifirla(); ofsetKaldir(); });

  it('K13 · kapı kapalı: Ranked kayıtları olsa da listelenmez, dondurulmaz, KEYS basılmaz; keysKazanilir yanlış; terminal lanes yine sayar', async () => {
    const onceC = await keyUnits(C); // K10c façade testinin 5 birimi; kesim dokunmamalı
    await rankedKapanis(C, 100, 110, new Date(D9 + 3_600_000)); // +10 %
    await rankedKapanis(C, 300, 306, new Date(D9 + 7_200_000)); // +2 % → tradeAvg 6 · account 16/400 = 4 (teminatlar EŞİT DEĞİL: iki ölçü ayrışır)
    saat(D9 + 10_800_000); // bugün = D9
    expect(await keysKazanilir()).toBe(false);
    const b = await request(app).get('/sk/boards').set('Authorization', tok(C));
    expect(b.body.lanes).toEqual(['play', 'arcade']);
    for (const lane of ['tradeAvg', 'account']) {
      const k = await kulvarSira(lane, C);
      expect(k.status).toBe(404);
      expect(k.body.code).toBe('LANE_NOT_INSTALLED');
    }
    const me = await request(app).get('/sk/boards/me').set('Authorization', tok(C));
    expect(me.body.lanes.map((x: { lane: string; rank: number | null }) => [x.lane, x.rank])).toEqual([['play', null], ['arcade', null]]);
    expect(me.body.notInstalled).toEqual(expect.arrayContaining(['tradeAvg', 'account', 'team']));
    // Oyuncunun KENDİ Ranked sayısı terminalden okunur — kapıdan bağımsız (kendi defteri).
    const l = await kulvar(C, new Date(D9 + 10_800_000));
    expect(l.tradePnlAvg).toBeCloseTo(6, 9);
    expect(l.accountPct).toBeCloseTo(4, 9);

    ofset(10); // D9 bitti
    const r = await kesimTik();
    expect(r.islenen.map((p) => p.windowStart)).toEqual([D9]);
    expect(await prisma.skLaneEntry.count({ where: { lane: { in: ['tradeAvg', 'account'] }, windowStart: new Date(D9) } })).toBe(0);
    expect(await keyUnits(C)).toBe(onceC);
    expect(await prisma.skCutoff.count({ where: { userId: C } })).toBe(0); // hiçbir kulvarda yok
    expect(Object.keys(r.islenen[0]!.lanes).sort()).toEqual(['arcade', 'play']);
  });

  it('K14 · kapı açık: iki kulvar katalog sırasıyla, yalnız gerçek Ranked satırları, board.me = kulvar() (tek kural), önizleme, keysKazanilir doğru', async () => {
    rankedKapisiniKur(async () => true);
    await rankedKapanis(C, 100, 110, new Date(D10 + 3_600_000)); // +10 %
    await rankedKapanis(C, 300, 306, new Date(D10 + 7_200_000)); // +2 %  → tradeAvg 6 · account 4 (teminatlar eşit değil)
    await rankedKapanis(B, 50, 60, new Date(D10 + 3_600_000)); // +20 % → 20 · 20
    await funKapanis(C, 100, 150, new Date(D10 + 3_600_000)); // FUN → Craft'a girmez
    await rankedKapanis(C, 100, 200, new Date(D10 + 3_600_000), { matchId: 'mac-fikstur' }); // maç → girmez
    await rankedKapanis(C, 0, 5, new Date(D10 + 3_600_000)); // teminat 0 → girmez
    await rankedKapanis(C, 100, 50, new Date(D11)); // = cutoffAt → D11'in satırı, D10'a girmez
    saat(D10 + 10_800_000); // bugün = D10
    expect(await keysKazanilir()).toBe(true);

    const b = await request(app).get('/sk/boards').set('Authorization', tok(C));
    expect(b.body.lanes).toEqual(['tradeAvg', 'account', 'play', 'arcade']);
    expect(b.body.lane).toBe('tradeAvg'); // ilk açık kulvar
    const t = await kulvarSira('tradeAvg', C);
    expect(t.status).toBe(200);
    expect(anahtarlar(t.body)).toEqual([...SOZLESME.board].sort());
    expect(t.body).toMatchObject({ lane: 'tradeAvg', frozen: false, source: 'ActiveMission:SK_1:RANKED:CLOSED:tradeAvg', players: 2 });
    expect(t.body.rows.map((x: { userId: string; score: number; rank: number }) => [x.userId, x.score, x.rank])).toEqual([[B, 20, 1], [C, 6, 2]]);
    expect(t.body.me).toMatchObject({ rank: 2, userId: C, you: true });
    expect(t.body.rows.map((x: { reward: unknown }) => x.reward)).toEqual([
      { key: birim(laneReward(1, 625)), h2o: 0, gold: 0 },
      { key: birim(laneReward(2, 625)), h2o: 0, gold: 0 },
    ]); // KEYS kulvarı: 625 KEYS havuzu, anahtar birimiyle
    const a = await kulvarSira('account', C);
    expect(a.body).toMatchObject({ lane: 'account', source: 'ActiveMission:SK_1:RANKED:CLOSED:account', players: 2 });
    expect(a.body.rows.map((x: { userId: string; score: number; rank: number }) => [x.userId, x.score, x.rank])).toEqual([[B, 20, 1], [C, 4, 2]]);
    // Tek kural: terminal `lanes` ile aynı sayı
    const l = await kulvar(C, new Date(D10 + 10_800_000));
    expect(l.tradePnlAvg).toBe(t.body.me.score);
    expect(l.accountPct).toBe(a.body.me.score);

    const me = await request(app).get('/sk/boards/me').set('Authorization', tok(C));
    expect(me.body.lanes.map((x: { lane: string }) => x.lane)).toEqual(['tradeAvg', 'account', 'play', 'arcade']);
    expect(me.body.lanes[0]).toMatchObject({ lane: 'tradeAvg', label: 'Craft · trade PnL average', rank: 2, score: 6, players: 2, preview: { key: birim(laneReward(2)), h2o: 0, gold: 0 } });
    expect(me.body.notInstalled).not.toEqual(expect.arrayContaining(['tradeAvg']));
    expect(me.body.notInstalled).toEqual(expect.arrayContaining(['team', 'weeklyTradeAvg']));
    expect(await prisma.skLaneEntry.count({ where: { lane: { in: ['tradeAvg', 'account'] }, windowStart: new Date(D10) } })).toBe(0); // canlı board yazmaz (K10 fikstürü D5–D7)
    const next = await request(app).get('/sk/cutoff/next').set('Authorization', tok(C));
    expect(next.body.lanes[0]).toMatchObject({ lane: 'tradeAvg', pool: { key: LANE_POOL_KEYS, h2o: 0, gold: 0 } });
  });

  it('K15 · pencere KEYS öder: harmonik eğri − kira, meta paidPct, craftTrades gerçek, tekrar 0, kapalı pencere yeniden hesaplanmaz', async () => {
    const onceB = await keyUnits(B);
    const onceC = await keyUnits(C); // K10c façade testi C'ye 5 birim vermişti; farklar ölçülür
    const mutOnce = (await mutasyonlar()).length;
    ofset(11); // D10 bitti
    const r = await kesimTik();
    expect(r.islenen.map((p) => p.windowStart)).toEqual([D10]);
    const oz = r.islenen[0]!;
    expect(Object.keys(oz.lanes).sort()).toEqual(['account', 'arcade', 'play', 'tradeAvg']);
    expect(oz.lanes.tradeAvg).toMatchObject({ players: 2, pool: { key: LANE_POOL_KEYS, h2o: 0, gold: 0 } });
    expect(oz.lanes.tradeAvg!.paid.key).toBeCloseTo(laneReward(1) + laneReward(2), 6);
    expect(oz.lanes.tradeAvg!.paidPct.key).toBeCloseTo((laneReward(1) + laneReward(2)) / LANE_POOL_KEYS, 6);
    expect(oz.lanes.tradeAvg!.paidPct.key).toBeLessThan(0.3); // kalan BASILMAZ
    expect(oz.lanes.account!.paid.key).toBeCloseTo(laneReward(1) + laneReward(2), 6);
    expect(await prisma.skLaneEntry.count({ where: { lane: 'tradeAvg', windowStart: new Date(D10) } })).toBe(2);
    expect((await prisma.skLaneEntry.findFirst({ where: { lane: 'account', windowStart: new Date(D10), userId: B } }))?.source).toBe('ActiveMission:SK_1:RANKED:CLOSED:account');

    // B: iki kulvarda 1. · C: iki kulvarda 2.; ikisi de ilk KEYS → kira
    const brutB = 2 * birim(laneReward(1));
    const brutC = 2 * birim(laneReward(2));
    const kB = await prisma.skCutoff.findUniqueOrThrow({ where: { userId_windowStart: { userId: B, windowStart: new Date(D10) } } });
    const kC = await prisma.skCutoff.findUniqueOrThrow({ where: { userId_windowStart: { userId: C, windowStart: new Date(D10) } } });
    expect([kB.grossKey, kB.rentKey, kB.totalKey, kB.craftTrades]).toEqual([BigInt(brutB), BigInt(kira), BigInt(brutB - kira), 1]);
    expect([kC.grossKey, kC.rentKey, kC.totalKey, kC.craftTrades]).toEqual([BigInt(brutC), BigInt(kira), BigInt(brutC - kira), 2]);
    expect(await keyUnits(B)).toBe(onceB + BigInt(brutB - kira));
    expect(await keyUnits(C)).toBe(onceC + BigInt(brutC - kira));
    const satirlar = kC.lines as Array<{ lane: string; rank: number | null; value: number | null; key: number }>;
    expect(satirlar.find((x) => x.lane === 'tradeAvg')).toMatchObject({ rank: 2, value: 6, key: birim(laneReward(2)) });
    expect(satirlar.find((x) => x.lane === 'account')).toMatchObject({ rank: 2, value: 4, key: birim(laneReward(2)) });
    expect(satirlar.find((x) => x.lane === 'team')).toMatchObject({ rank: null, key: 0 });
    // C aynı pencerede Fun'da da sıralı (h2o + gold > 0): digest aynı kanon, Craft satırı yeni alan eklemez
    expect(kC.h2oCenti).toBeGreaterThan(0);
    expect(kC.digest).toBe(sha256Hex(`cutoff-${D10}-${D11}:${brutC - kira}:${kC.h2oCenti / 100}:${kC.goldQty.toNumber()}`));
    const m = (await mutasyonlar(C)).find((x) => x.idempotencyKey === ODEME_ANAHTARI(C, D10))!;
    expect(m.deltaKeyUnits).toBe(BigInt(brutC - kira));
    // DTO: craftTrades sözleşmede
    const dto = await request(app).get(`/sk/cutoff/${D10}`).set('Authorization', tok(C));
    expect(anahtarlar(dto.body)).toEqual([...SOZLESME.kayit, 'canon'].sort());
    expect(dto.body.craftTrades).toBe(2);
    expect(dto.body.keys).toBeCloseTo((brutC - kira) / KEY_PER_KEYS, 9);

    // Tekrar koşu 0 · kapalıyken işlenen D9 yeniden hesaplanmaz
    const r2 = await kesimTik();
    expect(r2.islenen).toEqual([]);
    expect((await mutasyonlar()).length).toBe(mutOnce + 2);
    expect(await prisma.skLaneEntry.count({ where: { lane: 'tradeAvg', windowStart: new Date(D9) } })).toBe(0);
    // Donmuş geçmiş pencere okunur
    const d = await kulvarSira('tradeAvg', C, String(D10));
    expect(d.body).toMatchObject({ frozen: true, players: 2 });
    expect(d.body.rows.map((x: { userId: string }) => x.userId)).toEqual([B, C]);
  });

  it('K16 · kapı yeniden kapanır: Ranked satırı olsa da Craft satırı doğmaz, craftTrades 0; enEskiKayit en eski Ranked kapanışı', async () => {
    rankedKapisiniSifirla();
    await rankedKapanis(C, 100, 130, new Date(D11 + 3_600_000));
    await funKapanis(C, 100, 120, new Date(D11 + 3_600_000)); // play'de olsun ki kaydı doğsun
    ofset(12); // D11 bitti
    const r = await kesimTik();
    expect(r.islenen.map((p) => p.windowStart)).toEqual([D11]);
    expect(Object.keys(r.islenen[0]!.lanes).sort()).toEqual(['arcade', 'play']);
    expect(await prisma.skLaneEntry.count({ where: { lane: { in: ['tradeAvg', 'account'] }, windowStart: new Date(D11) } })).toBe(0);
    const k = await prisma.skCutoff.findUniqueOrThrow({ where: { userId_windowStart: { userId: C, windowStart: new Date(D11) } } });
    expect(k.craftTrades).toBe(0);
    expect(k.totalKey).toBe(0n);
    expect(await keysKazanilir()).toBe(false);
    expect(await TRADE_AVG_KAYNAGI.enEskiKayit()).toBe(D9 + 3_600_000);
    expect(await TRADE_AVG_KAYNAGI.girisAcik!()).toBe(false);
  });
});

/** Satır metni (`::text`) ile Prisma okuması aynı değer; 17 haneli sayı adedi döner. */
async function kesinDenetle(tablo: 'SkLfkRun' | 'SkFocusSession' | 'SkLfkForgeLog' | 'SkCutoff', sutun: 'resultJson' | 'beforeJson' | 'afterJson' | 'lines'): Promise<{ satir: number; hane17: number }> {
  const hamlar = await hamJsonlar(tablo as never, sutun as never);
  const okuyucu = { SkLfkRun: prisma.skLfkRun, SkFocusSession: prisma.skFocusSession, SkLfkForgeLog: prisma.skLfkForgeLog, SkCutoff: prisma.skCutoff }[tablo] as unknown as {
    findUniqueOrThrow: (a: { where: { id: string } }) => Promise<Record<string, unknown>>;
  };
  for (const h of hamlar) expect((await okuyucu.findUniqueOrThrow({ where: { id: h.id } }))[sutun]).toEqual(h.deger);
  return sutundaOnYediHane(tablo as never, sutun as never);
}

describe('PJ · kesin Json (sk-prisma-kesin): kesim satırları', () => {
  // Birleşim (sk-dalga-s4): K13–K16 gerçek Craft kaynaklarını takıp D9–D11'i kullanır; bu blok
  // test fikstürü KEYS kaynağını geri takar ve sıradaki boş pencereyi (D12) kullanır.
  beforeAll(() => { kaynakTak(keysKaynagi); });
  afterAll(() => { ofsetKaldir(); });

  // DENETIM-PRISMA-JSON-2026-10-02 › B: `lines[].value` (PnL ortalaması, hesap %) Prisma Json yazımında kırpılıyordu.
  it('kırpmaya duyarlı kulvar değeri (KEYS tradeAvg skoru): satır metni birebir, Prisma okuması aynı', async () => {
    // `value` = kulvar skoru, yuvarlanmadan (keysBoard). Play kulvarı yüzdeyi yuvarlar; KEYS
    // kulvarı (K10–K12'nin test kaynağı) ham PnL ortalamasını taşır.
    const skor = (0.1 + 0.2) * 7;
    expect(kirpilir(skor)).toBe(true); // Prisma Json yazımı bu sayıyı değiştirirdi
    KEYS_FIXTURE[D0 + 12 * DAY_MS] = [{ userId: A, score: skor }];
    await funKapanis(A, 100, 120, gun(12));
    ofset(13);
    const r = await kesimTik();
    expect(r.islenen.map((p) => p.windowStart)).toEqual([D0 + 12 * DAY_MS]);
    const k = await prisma.skCutoff.findUniqueOrThrow({ where: { userId_windowStart: { userId: A, windowStart: new Date(D0 + 12 * DAY_MS) } } });
    const satir = (k.lines as Array<{ lane: string; value: number | null }>).find((l) => l.lane === 'tradeAvg')!;
    expect(satir.value).toBe(skor);
    const ham = (await hamJsonlar('SkCutoff', 'lines')).find((x) => x.id === k.id)!;
    expect(ham.deger).toEqual(k.lines);
  });

  it('SkCutoff.lines: metin = Prisma okuması; 17 haneli değer var', async () => {
    const k = await kesinDenetle('SkCutoff', 'lines');
    expect(k.satir).toBeGreaterThan(0);
    expect(k.hane17).toBeGreaterThan(0);
  });
});
