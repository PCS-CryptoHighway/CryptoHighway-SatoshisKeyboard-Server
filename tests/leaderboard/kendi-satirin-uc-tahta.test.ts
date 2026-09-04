/**
 * İÇ-A4 — KENDİ SATIRIN SABİT (2026-09-04): market · streak · mind league
 * zarfına da `me` gelir; oyuncu hangi sekmeye geçerse geçsin kendi sırasını
 * ve skorunu görür.
 *
 * ═══ ÖLÇÜM ═══════════════════════════════════════════════════════════════
 * `me` yalnız `getLfaLeaderboard` zarfındaydı (F25.6). Üç kardeş tahtada
 * oyuncu SAYISIZ bir konum cümlesi görüyordu. `/intel/leaderboard/streak
 * #userRank` hazırdı ama eşitlik formülü listeyle farklı (yalnız
 * currentStreak) — aynı ekranda iki sıra anlatırdı; KULLANILMADI.
 *
 * ═══ NE ÇİVİLER ═══════════════════════════════════════════════════════════
 * ① Üç tahtada `me.rank` LİSTEDEKİ satırın konumuyla BİREBİR; skor da
 *    listenin `score` metniyle aynı (market: `scoreText`, yuvarlama yok).
 * ② Beraberlikte İKİNCİL anahtar listeninkiyle aynı: market positionsCount ·
 *    streak longestStreak · mindleague userId.
 * ③ Dışlama kümesi listeyle AYNI: streak'te bot ve misafir ne listede ne
 *    sayımda; dışlanan oyuncunun KENDİ `me`si null.
 * ④ Anonim çağrıda ve ikinci sayfada `me` YOK; tahtada olmayanda `null`
 *    (streak'te seri 0 = tahtada değil).
 * ⑤ `above` bu tahtalarda null — hemen üstteki kişi LFA'ya özgü.
 */
import prisma from '../../src/core/config/db';
import { ListItemRequest } from '../../src/core/types/schema';
import { getLeaderboard } from '../../src/features/leaderboard/leaderboard.service';
import { setSecureContext } from '../../src/core/config/context';
import { invalidateBotIdentityCache } from '../../src/features/bots/bot.identity';
import { resolveCurrentPeriod } from '../../src/utils/time';
import { resetDatabase } from '../utils/resetDatabase';
import type { SiraDurumu } from '../../src/features/leaderboard/leaderboard.types';

type Satir = { username: string; score: string };
type Zarf = { data: Satir[]; cursor?: string | null; me?: SiraDurumu | null };
type Tahta = 'market' | 'streak' | 'mindleague';
const TAHTALAR: Tahta[] = ['market', 'streak', 'mindleague'];

let seq = 0;
async function mkUser(tag: string, opts: { isBot?: boolean; isGuest?: boolean } = {}): Promise<string> {
  seq += 1;
  const on = opts.isBot ? 'bot_' : opts.isGuest ? 'gst_' : '';
  const id = `${on}ks${String(seq).padStart(3, '0')}${tag}`.slice(0, 40);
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
      ...(opts.isBot ? { isBot: true } : {}),
      ...(opts.isGuest ? { isGuest: true } : {}),
    } as any,
  });
  return id;
}

const { periodStart } = resolveCurrentPeriod('DAILY');
async function marketSatir(userId: string, avgPnlPercent: number, positionsCount: number) {
  await prisma.marketLeaderboard.create({
    data: {
      userId,
      periodType: 'DAILY',
      periodStart,
      positionsCount,
      sumPnlPercent: avgPnlPercent * positionsCount,
      avgPnlPercent,
      lastPositionClosedAt: periodStart,
    },
  });
}
async function streakSatir(userId: string, currentStreak: number, longestStreak: number) {
  await prisma.userMissionProgress.create({ data: { userId, currentStreak, longestStreak } });
}
async function mindSatir(userId: string, mindScore: number) {
  await prisma.tmeState.create({ data: { userId, mindScore } });
}

function req(q: Partial<{ cursor: string; limit: number; query: string | string[] }> = {}) {
  return { query: { size: 20, limit: q.limit ?? 20, query: 'periodType==DAILY', ...q } } as unknown as ListItemRequest;
}
async function tahta(slug: Tahta, userId: string | null, q?: Parameters<typeof req>[0]): Promise<Zarf> {
  if (!userId) return (await getLeaderboard(slug, req(q))) as Zarf;
  return setSecureContext({ userId, roles: [], permissions: [] }, () => getLeaderboard(slug, req(q))) as Promise<Zarf>;
}

let A = '', BOT = '', B = '', C = '', D = '', E = '', F = '', GUEST = '';
const INSANLAR = () => [A, B, C, D];

beforeAll(async () => {
  await resetDatabase();
  invalidateBotIdentityCache();
  A = await mkUser('a');
  BOT = await mkUser('bot', { isBot: true });
  B = await mkUser('b'); // userId(B) < userId(C): mindleague beraberliği B'ye
  C = await mkUser('c');
  D = await mkUser('d');
  E = await mkUser('e'); // hiçbir tahtada YOK
  F = await mkUser('f'); // streak satırı var ama seri 0 → tahtada değil
  GUEST = await mkUser('g', { isGuest: true });
  invalidateBotIdentityCache();

  // MARKET — B ve C aynı ortalama; positionsCount (ikincil) B'yi öne alır.
  await marketSatir(A, 50.5, 3);
  await marketSatir(B, 20.5, 5);
  await marketSatir(C, 20.5, 2);
  await marketSatir(D, -5.25, 1);

  // STREAK — B ve C aynı canlı seri; longestStreak (ikincil) B'yi öne alır.
  // Bot ve misafir herkesten yüksek: listeyle AYNI küme dışlanmazsa sıra kayar.
  await streakSatir(A, 30, 40);
  await streakSatir(B, 12, 50);
  await streakSatir(C, 12, 20);
  await streakSatir(D, 3, 3);
  await streakSatir(BOT, 100, 100);
  await streakSatir(GUEST, 99, 99);
  await streakSatir(F, 0, 7);

  // MIND LEAGUE — B ve C aynı mindScore; userId ASC (ikincil) B'yi öne alır.
  await mindSatir(A, 500);
  await mindSatir(B, 300);
  await mindSatir(C, 300);
  await mindSatir(D, 10);
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('🔴 VAKUM: üç tahta gerçekten dolu ve beklenen sırada', () => {
  it('market: A · B · C · D (B, C ile beraber; positionsCount öne alır)', async () => {
    const res = await tahta('market', null);
    expect(res.data.map(r => r.username)).toEqual([A, B, C, D].map(u => u.toLowerCase()));
    expect(res.data.map(r => Number(r.score))).toEqual([50.5, 20.5, 20.5, -5.25]);
  }, 60000);

  it('streak: A · B · C · D — bot ve misafir listede YOK', async () => {
    const res = await tahta('streak', null);
    expect(res.data.map(r => r.username)).toEqual([A, B, C, D].map(u => u.toLowerCase()));
    expect(res.data.map(r => r.score)).toEqual(['30', '12', '12', '3']);
  }, 60000);

  it('mindleague: A · B · C · D (B, C ile beraber; userId öne alır)', async () => {
    const res = await tahta('mindleague', null);
    expect(res.data.map(r => r.username)).toEqual([A, B, C, D].map(u => u.toLowerCase()));
    expect(res.data.map(r => r.score)).toEqual(['500', '300', '300', '10']);
  }, 60000);
});

describe('① LİSTEYLE TUTARLI — her oyuncunun `me.rank`i listedeki konumu', () => {
  it.each(TAHTALAR)('%s: dört insanın sırası ve skoru listeyle birebir', async slug => {
    const liste = (await tahta(slug, null)).data;
    for (const u of INSANLAR()) {
      const res = await tahta(slug, u);
      const idx = liste.findIndex(r => r.username === u.toLowerCase());
      expect(idx).toBeGreaterThan(-1); // vakum: oyuncu listede
      const satir = liste[idx];
      expect({
        tahta: slug,
        oyuncu: u,
        rank: res.me?.rank,
        skor: slug === 'market' ? res.me?.scoreText : String(res.me?.score),
        above: res.me?.above,
      }).toEqual({ tahta: slug, oyuncu: u, rank: idx + 1, skor: satir.score, above: null });
    }
  }, 60000);

  it('market: `score` yuvarlanmaz — sayı da metin de listenin değeriyle aynı', async () => {
    const res = await tahta('market', D);
    expect(res.me?.score).toBe(-5.25);
    expect(res.me?.scoreText).toBe((await tahta('market', null)).data[3].score);
  }, 60000);
});

describe('② BERABERLİK — ikincil anahtar listeninkiyle aynı', () => {
  it('market: B (5 pozisyon) 2., C (2 pozisyon) 3. — ortalama eşit', async () => {
    expect((await tahta('market', B)).me?.rank).toBe(2);
    expect((await tahta('market', C)).me?.rank).toBe(3);
  }, 60000);

  it('streak: B (rekor 50) 2., C (rekor 20) 3. — canlı seri eşit', async () => {
    expect((await tahta('streak', B)).me?.rank).toBe(2);
    expect((await tahta('streak', C)).me?.rank).toBe(3);
  }, 60000);

  it('mindleague: B 2., C 3. — mindScore eşit, userId ASC', async () => {
    expect(B < C).toBe(true); // fikstürün öncülü açıkça
    expect((await tahta('mindleague', B)).me?.rank).toBe(2);
    expect((await tahta('mindleague', C)).me?.rank).toBe(3);
  }, 60000);
});

describe('③ DIŞLAMA KÜMESİ — streak\'te bot ve misafir ne listede ne sayımda', () => {
  it('🔴 A 1. sıradadır: bot (100) ve misafir (99) sayılmaz', async () => {
    const res = await tahta('streak', A);
    expect(res.me).toEqual({ rank: 1, score: 30, above: null });
  }, 60000);

  it('🔒 misafirin kendi `me`si null — listede olmayan sıra alamaz', async () => {
    const res = await tahta('streak', GUEST);
    expect(res.data.some(r => r.username === GUEST.toLowerCase())).toBe(false);
    expect(res.me).toBeNull();
  }, 60000);
});

describe('④ UYDURMA SIRA YOK · anonim/sayfalı çağrıda `me` yok', () => {
  it.each(TAHTALAR)('%s: tahtada olmayan oyuncu → `me` null', async slug => {
    const res = await tahta(slug, E);
    expect(res.me).toBeNull();
  }, 60000);

  it('streak: satırı var ama serisi 0 olan oyuncu → `me` null (liste onu göstermez)', async () => {
    const res = await tahta('streak', F);
    expect(res.data.some(r => r.username === F.toLowerCase())).toBe(false);
    expect(res.me).toBeNull();
  }, 60000);

  it.each(TAHTALAR)('%s: anonim çağrıda `me` YOK', async slug => {
    const res = await tahta(slug, null);
    expect('me' in res).toBe(false);
  }, 60000);

  it.each(TAHTALAR)('%s: ikinci sayfada `me` YOK (yalnız ilk sayfada hesaplanır)', async slug => {
    const ilk = await tahta(slug, C, { limit: 2 });
    expect(ilk.cursor).toBeTruthy(); // vakum: sayfa gerçekten devam ediyor
    expect(ilk.me?.rank).toBe(3); // ilk sayfada VAR — sayfada görünmese de
    const ikinci = await tahta(slug, C, { limit: 2, cursor: ilk.cursor! });
    expect('me' in ikinci).toBe(false);
  }, 60000);
});
