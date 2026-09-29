/**
 * MEMORY CORE SIRALAMASI — HAVUZSUZ ÇEKİRDEK İMLEÇTE DÜŞMEZ (sk-lb-imlec, 2026-09-29)
 *
 * ═══ ÖLÇÜM ═══════════════════════════════════════════════════════════════
 * `getUsdMemoryCoreLeaderboard` skoru `COALESCE(pb.total_p1x_balance, 0)` ile
 * sıralıyordu ama imleç koşulu `pb.total_p1x_balance`ı COALESCE'siz okuyordu.
 * `MemoryCorePoolBalance` satırı olmayan çekirdekte bu NULL → `NULL < skor` ve
 * `NULL = skor` ikisi de NULL → satır 2. sayfadan itibaren HİÇ gelmiyordu
 * (TZ süpürmesi `sk-tz-tarama` 7c47e0cd'de raporlandı).
 *
 * ═══ NE ÇİVİLER ═══════════════════════════════════════════════════════════
 * Havuz satırı olan (pozitif ve 0) ve olmayan çekirdekler, 0 puanlıların
 * `createdAt`i iç içe geçecek biçimde; `limit: 2` ile ≥ 3 sayfa gezilir.
 * Her çekirdek TAM BİR KEZ ve sıralamanın verdiği sırada gelir.
 */
import prisma from '../../src/core/config/db';
import { getUsdMemoryCoreLeaderboard } from '../../src/features/memoryCore/memoryCore.service';
import { resetDatabase } from '../utils/resetDatabase';

let seq = 0;
async function mkUser(): Promise<string> {
  seq += 1;
  const id = `mclb${String(seq).padStart(3, '0')}`;
  await prisma.user.create({
    data: {
      id,
      username: id,
      email: `${id}@cryptohighway.com`,
      name: id,
      identities: { email: [`${id}@cryptohighway.com`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
    } as any,
  });
  return id;
}

/** havuz: null = MemoryCorePoolBalance satırı YOK. */
async function mkCekirdek(havuz: number | null, dakika: number): Promise<string> {
  const userId = await mkUser();
  const mc = await prisma.memoryCore.create({
    data: { userId, createdAt: new Date(Date.UTC(2026, 8, 1, 12, dakika)) },
  });
  if (havuz !== null) {
    await prisma.memoryCorePoolBalance.create({ data: { memoryCoreId: mc.id, pool: 'MAIN', p1xBalance: havuz } });
  }
  return mc.id;
}

beforeAll(async () => {
  await resetDatabase();
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

it('havuz satırı olmayan çekirdekler imleçle sayfalamada kaybolmaz ve tekrarlanmaz', async () => {
  // Beklenen sıra: skor ↓, createdAt ↓, id ↓.
  const beklenen = [
    await mkCekirdek(500, 0),
    await mkCekirdek(100, 1),
    await mkCekirdek(null, 9), // 0 puan, en yeni
    await mkCekirdek(0, 8),
    await mkCekirdek(null, 7),
    await mkCekirdek(null, 6),
    await mkCekirdek(0, 5),
    await mkCekirdek(null, 4),
  ];

  const gorulen: string[] = [];
  let cursor: string | undefined;
  let sayfaSayisi = 0;
  for (let i = 0; i < beklenen.length + 2; i++) {
    const sayfa = await getUsdMemoryCoreLeaderboard({ cursor, limit: 2 });
    if (sayfa.data.length === 0) break;
    sayfaSayisi += 1;
    gorulen.push(...sayfa.data.map(d => d.id));
    cursor = sayfa.cursor;
  }

  expect(sayfaSayisi).toBeGreaterThanOrEqual(3);
  expect(new Set(gorulen).size).toBe(gorulen.length);
  expect(gorulen).toEqual(beklenen);
});
