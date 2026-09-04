/**
 * F25.6 — ÜSTÜNDEKİ İNSAN (2026-09-04): oyuncu soyut bir sıra değil, hemen
 * üstündeki KİŞİYİ ve aradaki ÇİĞ TIK farkını görür.
 *
 * ═══ ÖLÇÜM ═══════════════════════════════════════════════════════════════
 * LFA tahtası Postgres `LfaLeaderboard.bestScore` (çiğ tık, `scoreBN += 1n`)
 * ile okunur; kendi sırasını/üstündekini veren uç YOKTU. Sinyal zinciri
 * (publish → WS → iOS yeniden çekme) hazırdı, tüketicisi yoktu.
 *
 * ═══ NE ÇİVİLER ═══════════════════════════════════════════════════════════
 * ① `me.above` = HEMEN üstteki (zirve değil); `gap = above.score − me.score`.
 * ② 1. sıradaysan `above: null`; tahtada değilsen `me: null` (uydurma sayı yok).
 * ③ BOT hem sayıma hem seçime girmez (sahte rakip yasak).
 * ④ Yalnız ilk sayfa + kimlikli çağrı: sayfalarken ve anonimken `me` yok.
 * ⑤ Sıralama anahtarı listeyle AYNI (bestScore · mr · bestScoredAt).
 */
import prisma from '../../src/core/config/db';
import { ListItemRequest } from '../../src/core/types/schema';
import { getLeaderboard } from '../../src/features/leaderboard/leaderboard.service';
import { setSecureContext } from '../../src/core/config/context';
import { invalidateBotIdentityCache } from '../../src/features/bots/bot.identity';
import { resolveCurrentPeriod } from '../../src/utils/time';
import { resetDatabase } from '../utils/resetDatabase';
import type { SiraDurumu } from '../../src/features/leaderboard/leaderboard.types';

type Zarf = { data: Array<{ username: string; score: string }>; cursor?: string | null; me?: SiraDurumu | null };

let seq = 0;
async function mkUser(tag: string, isBot = false): Promise<string> {
  seq += 1;
  const id = `${isBot ? 'bot_' : ''}ust${String(seq).padStart(3, '0')}${tag}`.slice(0, 40);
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
      ...(isBot ? { isBot: true } : {}),
    } as any,
  });
  return id;
}

const { periodStart } = resolveCurrentPeriod('DAILY');
async function satir(userId: string, bestScore: number, mr = 10) {
  await prisma.lfaLeaderboard.create({
    data: { userId, periodType: 'DAILY', periodStart, bestScore, mr, bestScoredAt: periodStart, playCount: 1 },
  });
}

function req(q: Partial<{ cursor: string; limit: number; query: string | string[] }> = {}) {
  return { query: { size: 20, limit: q.limit ?? 20, query: 'periodType==DAILY', ...q } } as unknown as ListItemRequest;
}
async function tahta(userId: string | null, q?: Parameters<typeof req>[0]): Promise<Zarf> {
  if (!userId) return (await getLeaderboard('lfa', req(q))) as Zarf;
  return setSecureContext({ userId, roles: [], permissions: [] }, () => getLeaderboard('lfa', req(q))) as Promise<Zarf>;
}

let A = '', BOT = '', B = '', C = '', D = '', E = '';

beforeAll(async () => {
  await resetDatabase();
  invalidateBotIdentityCache();
  A = await mkUser('a');
  BOT = await mkUser('bot', true);
  B = await mkUser('b');
  C = await mkUser('c');
  D = await mkUser('d');
  E = await mkUser('e'); // tahtada YOK
  invalidateBotIdentityCache();
  await satir(A, 500);
  await satir(BOT, 450);
  await satir(B, 400);
  await satir(C, 300);
  await satir(D, 100);
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('F25.6 · üstündeki insan', () => {
  it('🔴 VAKUM: tahta gerçekten dolu ve sıralı', async () => {
    const res = await tahta(null);
    expect(res.data.map(r => r.score)).toEqual(['500', '450', '400', '300', '100']);
  }, 60000);

  it('🔴 ortadaki oyuncu HEMEN üstündekini görür (zirveyi değil) ve fark ÇİĞ TIK', async () => {
    const res = await tahta(C);
    expect(res.me).toBeTruthy();
    expect(res.me!.score).toBe(300);
    expect(res.me!.above?.username).toBe(B.toLowerCase());
    expect(res.me!.above?.score).toBe(400);
    expect(res.me!.above?.gap).toBe(100);
    expect(res.me!.above?.username).not.toBe(A.toLowerCase());
  }, 60000);

  it('🔴 BOT sayılmaz: C 4. değil 3. sıradadır ve üstündeki bot olamaz', async () => {
    const res = await tahta(C);
    expect(res.me!.rank).toBe(3);
    expect(res.me!.above?.username.startsWith('bot_')).toBe(false);
  }, 60000);

  it('🔴 en alttaki: üstündeki C, fark 200, sıra 4', async () => {
    const res = await tahta(D);
    expect({ rank: res.me!.rank, ust: res.me!.above?.username, gap: res.me!.above?.gap }).toEqual({
      rank: 4,
      ust: C.toLowerCase(),
      gap: 200,
    });
  }, 60000);

  it('🔒 zirvedeki: sıra 1, üstünde KİMSE yok (uydurma isim değil, null)', async () => {
    const res = await tahta(A);
    expect(res.me).toEqual({ rank: 1, score: 500, above: null });
  }, 60000);

  it('🔒 tahtada olmayan oyuncu: `me` null — satır çizilmez, sayı uydurulmaz', async () => {
    const res = await tahta(E);
    expect(res.me).toBeNull();
  }, 60000);

  it('🔒 anonim çağrıda `me` yok', async () => {
    const res = await tahta(null);
    expect('me' in res).toBe(false);
  }, 60000);

  it('🔒 ikinci sayfada `me` yok (yalnız ilk sayfada hesaplanır)', async () => {
    const ilk = await tahta(C, { limit: 2 });
    expect(ilk.cursor).toBeTruthy(); // vakum: sayfa gerçekten devam ediyor
    const ikinci = await tahta(C, { limit: 2, cursor: ilk.cursor! });
    expect('me' in ikinci).toBe(false);
  }, 60000);
});

/**
 * 🆕 F25.8 — RAKİP: oyun onu ADLANDIRIR. Aynı kişi bu hafta kaç günlük dönemde
 * önümdeydi (bugün dahil) — mevcut satırlardan türetilir; yeni tablo yok.
 * Fikstür haftanın GEÇMİŞ günlerine yazar: hafta başındaysak (Pazartesi)
 * geçmiş gün yoktur ve test o hâli açıkça söyler (sessiz yeşil değil).
 */
describe('F25.8 · rakip', () => {
  const GUN = 24 * 3600 * 1000;
  const haftaBasi = resolveCurrentPeriod('WEEKLY').periodStart.getTime();
  const bugun = periodStart.getTime();
  const gecmisGunler = Math.min(2, Math.max(0, Math.round((bugun - haftaBasi) / GUN)));

  beforeAll(async () => {
    for (let i = 1; i <= gecmisGunler; i++) {
      const gun = new Date(bugun - i * GUN);
      // B önde: rakiplik günü.
      await prisma.lfaLeaderboard.createMany({
        data: [
          { userId: B, periodType: 'DAILY', periodStart: gun, bestScore: 400, mr: 10, bestScoredAt: gun, playCount: 1 },
          { userId: C, periodType: 'DAILY', periodStart: gun, bestScore: 300, mr: 10, bestScoredAt: gun, playCount: 1 },
        ],
      });
    }
  }, 60000);

  it('🔴 rakip günleri = geçmiş günler + bugün; ters gün SAYILMAZ; satırsız gün SAYILMAZ', async () => {
    if (gecmisGunler === 0) {
      console.warn('F25.8 testi: hafta başı — geçmiş gün yok, yalnız "bugün=1" doğrulanır');
    }
    const res = await tahta(C);
    expect(res.me!.above?.username).toBe(B.toLowerCase());
    expect(res.me!.above?.rivalDays).toBe(gecmisGunler + 1);

    // D için üstteki C; geçmişte C/D satırı yok ⇒ yalnız bugün.
    const d = await tahta(D);
    expect(d.me!.above?.rivalDays).toBe(1);
  }, 60000);

  it('🔒 rakiplik yönlüdür: geçmişte C, B\'nin ÖNÜNDEYSE o gün B\'nin rakip günü sayılmaz', async () => {
    if (gecmisGunler < 1) return;
    // En eski geçmiş günü tersine çevir: C 900 (B 400'ün önünde).
    const gun = new Date(bugun - gecmisGunler * GUN);
    await prisma.lfaLeaderboard.updateMany({
      where: { userId: C, periodType: 'DAILY', periodStart: gun },
      data: { bestScore: 900 },
    });
    const res = await tahta(C);
    expect(res.me!.above?.rivalDays).toBe(gecmisGunler); // bir gün düştü
  }, 60000);
});
