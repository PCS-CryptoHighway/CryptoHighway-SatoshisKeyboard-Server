/**
 * #484 · KARMA SİNYALDE NAKİT PAYI NAKİTTE KALIR (2026-11-26, alfa kararı (a))
 *
 * ═══ KUSUR ═══════════════════════════════════════════════════════════════
 * `normalizeSignalAssets` nakit satırını (`USDT`) atar; `buildTargetMargins`
 * kalan varlıkları her zaman `100 / toplam` ile ölçekliyordu. BTC 60 · USDT 40
 * sinyalinde BTC hedefi sermayenin %100'üne büyüyordu: sinyalin %40 nakit sözü
 * sessizce kayboluyor, oyuncu istenen BTC riskinin 1,67 katını alıyordu.
 *
 * ═══ KURAL (KARAR 16 kaynakları #484 alfa kararı yorumunda) ═══════════════
 *  YASA-1 SAF: toplam ≤ 100 → faktör 1 (yukarı büyütme YOK, fark havuzda);
 *         toplam > 100 → `100 / toplam` aşağı ölçek; tek varlık 100 değişmez.
 *  YASA-2 OYUNCU: oyuncunun USDT kaydırıcısı da aynı kurala uyar.
 *  YASA-3 BARBELL: %10 ayrımı aynen; karma sinyal %90'ın %60'ını alır.
 *
 * Mutasyon: faktör `100 / toplam`a geri çevrilince YASA-1 ①②, YASA-2, YASA-3
 * kırmızı düşer (kanıt #484 yorumunda). DB yok: prisma + çekirdek sahte.
 */
const prismaMock = { activeMission: { findMany: jest.fn() } };
jest.mock('../../src/core/config/db', () => ({ __esModule: true, default: prismaMock }));
jest.mock('../../src/features/leverage/data-provider/grid-feed.service', () => ({ getCurrentPrice: jest.fn() }));
jest.mock('../../src/features/memoryCore/memoryCore.service', () => ({ getMemoryCoreByUserId: jest.fn() }));

import {
  buildTargetMargins,
  computeTargetForUser,
  hedefOlcekFaktoru,
  normalizeSignalAssets,
  uygulaOyuncuDagitimi,
} from '../../src/features/mission/mission.cycle.service';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { getMemoryCoreByUserId } = require('../../src/features/memoryCore/memoryCore.service') as {
  getMemoryCoreByUserId: jest.Mock;
};

const hedef = (m: Map<string, number>) => Object.fromEntries(m);

describe('YASA-1 · toplam 100 altı yukarı ölçeklenmez (saf)', () => {
  it('🔴 ① BTC 60 · USDT 40 → BTC marjı sermayenin %60ı, %40 nakitte (eski ölçek %100 yapıyordu)', () => {
    const varliklar = normalizeSignalAssets([
      { symbol: 'BTC', percentage: 60 },
      { symbol: 'USDT', percentage: 40 },
    ]);
    expect(hedef(buildTargetMargins(10000, varliklar))).toEqual({ BTCUSD: 6000 });
  });

  it('🔴 ② BTC 60 · ETH 30 (toplam 90) → %60 / %30, %10 nakitte', () => {
    const m = buildTargetMargins(10000, [
      { symbol: 'BTCUSD', percentage: 60 },
      { symbol: 'ETHUSD', percentage: 30 },
    ]);
    expect(hedef(m)).toEqual({ BTCUSD: 6000, ETHUSD: 3000 });
  });

  it('③ toplam 120 (eski/bozuk veri) → 100e aşağı ölçeklenir', () => {
    const m = buildTargetMargins(12000, [
      { symbol: 'BTCUSD', percentage: 60 },
      { symbol: 'ETHUSD', percentage: 60 },
    ]);
    expect(hedef(m)).toEqual({ BTCUSD: 6000, ETHUSD: 6000 });
    expect(hedefOlcekFaktoru(120)).toBeCloseTo(100 / 120, 12);
  });

  it('④ kontrol: tek varlık 100 ve 50-50 değişmez; toplam 0 → hedef yok', () => {
    expect(hedef(buildTargetMargins(9000, [{ symbol: 'BTCUSD', percentage: 100 }]))).toEqual({ BTCUSD: 9000 });
    expect(hedef(buildTargetMargins(9000, [
      { symbol: 'BTCUSD', percentage: 50 },
      { symbol: 'ETHUSD', percentage: 50 },
    ]))).toEqual({ BTCUSD: 4500, ETHUSD: 4500 });
    expect(buildTargetMargins(9000, [{ symbol: 'BTCUSD', percentage: 0 }]).size).toBe(0);
    expect(hedefOlcekFaktoru(0)).toBe(0);
    expect(hedefOlcekFaktoru(100)).toBe(1);
  });
});

describe('YASA-2 · oyuncu dağıtımı aynı kurala uyar (saf)', () => {
  it('🔴 oyuncu BTC 30 · USDT 70 → BTC %30, %70 nakitte', () => {
    const dongu = [{ symbol: 'BTCUSD', percentage: 60 }];
    const varliklar = uygulaOyuncuDagitimi(dongu, [
      { symbol: 'BTC', percentage: 30 },
      { symbol: 'USDT', percentage: 70 },
    ]);
    expect(hedef(buildTargetMargins(10000, varliklar))).toEqual({ BTCUSD: 3000 });
  });
});

describe('YASA-3 · Barbell %10 aynen, karma sinyal %90ın payını alır (computeTargetForUser)', () => {
  const cekirdek = (strategyMode: 'BARBELL' | 'STANDARD') => ({
    userId: 'u484',
    strategyMode,
    poolBalances: [{ p1xBalance: 6000 }, { p1xBalance: 4000 }],
  });
  const cycle = {
    assets: [{ symbol: 'BTCUSD', percentage: 60 }],
  } as unknown as Parameters<typeof computeTargetForUser>[1];

  beforeEach(() => {
    prismaMock.activeMission.findMany.mockResolvedValue([]);
  });

  it('🔴 BARBELL · 10000 sermaye · BTC 60 (USDT 40) → usable 9000, BTC 5400, targetTotal 5400', async () => {
    getMemoryCoreByUserId.mockResolvedValue(cekirdek('BARBELL'));
    const c = await computeTargetForUser('u484', cycle);
    expect(c.usableBalance).toBe(9000);
    expect(hedef(c.targetMargins)).toEqual({ BTCUSD: 5400 });
    expect(c.targetTotal).toBe(5400);
  });

  it('🔴 oyuncu BTC 30 · USDT 70 (BARBELL değil) → BTC 3000, %70 havuzda', async () => {
    getMemoryCoreByUserId.mockResolvedValue(cekirdek('STANDARD'));
    const c = await computeTargetForUser('u484', cycle, [
      { symbol: 'BTC', percentage: 30 },
      { symbol: 'USDT', percentage: 70 },
    ]);
    expect(c.usableBalance).toBe(10000);
    expect(hedef(c.targetMargins)).toEqual({ BTCUSD: 3000 });
    expect(c.targetTotal).toBe(3000);
  });
});
