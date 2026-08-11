/**
 * TRUE MIND (TME) FAZ 1a-ii — MIND LEAGUE leaderboard'u.
 *
 * 2026-08-11 — SLUG TAŞINDI: bu defter artık `leaderboards/mindleague`.
 * `streak` slug'ı GERÇEK seri tahtasına verildi; ikisi aynı adı paylaşırken
 * oyuncu "Streak" seçtiğinde (TME kapalı olduğu için) BOŞ liste görüyordu.
 * Mind League silinmedi, kendi adını aldı.
 *
 * Sıralama `TmeState.mindScore DESC, userId ASC`; dönem barı TME'de anlamsızdır
 * (tek ve ALL-TIME defter) — `periodType` token'ı ayıklanır ve ATILIR.
 *
 * Pinlenen değişmezler:
 *   - keyset ikinci kademesi BENZERSİZ (`userId`) → sayfa atlama/tekrar YOK.
 *   - üç `periodType` de AYNI listeyi döner, Prisma hatası ÜRETMEZ.
 *   - board ÖDÜLSÜZ: `ACTIVE_LEADERBOARDS`'a girmez (ödül cron'u ona bakar).
 *   - satır yoksa (TME karanlıkta) boş liste — 400 yok, empty state korunur.
 */

import prisma from '../../src/core/config/db';
import { ListItemRequest } from '../../src/core/types/schema';
import { getLeaderboard } from '../../src/features/leaderboard/leaderboard.service';
import {
  ACTIVE_LEADERBOARDS,
  TME_LEADERBOARD_CURSOR_DEFAULTS,
} from '../../src/features/leaderboard/leaderboard.config';
import { resetDatabase } from '../utils/resetDatabase';

type LbRow = { id: string; username: string; score: string };

let seq = 0;
async function mkUser(tag: string): Promise<string> {
  seq += 1;
  const id = `tmel${String(seq).padStart(3, '0')}${tag}`.slice(0, 40);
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
    },
  });
  return id;
}

async function mkState(userId: string, mindScore: number) {
  await prisma.tmeState.create({ data: { userId, mindScore } });
}

function req(q: Partial<{ cursor: string; limit: number; query: string | string[] }> = {}) {
  return { query: { size: 20, limit: q.limit ?? 20, ...q } } as unknown as ListItemRequest;
}

async function board(q?: Parameters<typeof req>[0]) {
  const res = (await getLeaderboard('mindleague', req(q))) as {
    data: LbRow[];
    cursor?: string | null;
    limit: number;
  };
  return res;
}

beforeAll(async () => {
  await resetDatabase();
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('MIND LEAGUE — leaderboards/mindleague', () => {
  it('satır yokken boş liste döner (karanlık TME = empty state, 400 YOK)', async () => {
    const res = await board();
    expect(res.data).toEqual([]);
    expect(res.limit).toBe(20);
  });

  it('sıralama mindScore DESC; eşit skorda userId ASC (benzersiz tiebreaker)', async () => {
    const low = await mkUser('a');
    const tieB = await mkUser('b');
    const tieA = await mkUser('c');
    const top = await mkUser('d');
    await mkState(low, 12);
    await mkState(tieB, 500);
    await mkState(tieA, 500);
    await mkState(top, 900);

    const res = await board();
    expect(res.data.map(r => r.score)).toEqual(['900', '500', '500', '12']);
    // Eşit skorlu ikilinin sırası userId ASC ile DETERMİNİSTİK.
    const tieOrder = [tieB, tieA].sort();
    expect(res.data.slice(1, 3).map(r => r.username)).toEqual(
      tieOrder.map(u => u.toLowerCase()),
    );
  });

  it('keyset sayfalaması: 3 sayfa boyunca satır atlamaz/tekrarlamaz', async () => {
    const all = await prisma.tmeState.findMany({
      orderBy: [{ mindScore: 'desc' }, { userId: 'asc' }],
      select: { id: true },
    });
    expect(all.length).toBe(4);

    const seen: string[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 3; page++) {
      const res = await board({ limit: 2, cursor });
      seen.push(...res.data.map(r => r.id));
      cursor = res.cursor ?? undefined;
      if (!res.data.length) break;
    }
    expect(seen).toEqual(all.map(r => r.id)); // sıra + kapsam birebir
    expect(new Set(seen).size).toBe(seen.length); // tekrar yok
  });

  it('periodType==DAILY / WEEKLY / MONTHLY — üçü de AYNI all-time listeyi döner', async () => {
    const base = (await board()).data.map(r => r.id);
    for (const p of ['DAILY', 'WEEKLY', 'MONTHLY', 'ALL_TIME']) {
      const res = await board({ query: `periodType==${p}` });
      expect(res.data.map(r => r.id)).toEqual(base);
    }
  });

  it('skor mindScore\'un TAM sayısıdır — kısaltma/ölçekleme yok', async () => {
    const u = await mkUser('big');
    await mkState(u, 7291);
    const res = await board({ limit: 1 });
    expect(res.data[0].score).toBe('7291');
  });

  it('board ÖDÜLSÜZDÜR: ACTIVE_LEADERBOARDS ne "mindleague" ne "streak" içerir', () => {
    expect(ACTIVE_LEADERBOARDS).not.toContain('mindleague');
    // Seri tahtası da görünür oldu ama ÖDÜLSÜZ kalır — görünürlük ≠ ödül.
    expect(ACTIVE_LEADERBOARDS).not.toContain('streak');
    expect(TME_LEADERBOARD_CURSOR_DEFAULTS).toEqual([
      { key: 'mindScore', dir: 'desc' },
      { key: 'userId', dir: 'asc' },
    ]);
  });
});
