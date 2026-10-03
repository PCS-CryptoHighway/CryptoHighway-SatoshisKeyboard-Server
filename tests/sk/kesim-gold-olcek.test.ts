/**
 * NÖBET · kesim imzası saklanan satırla aynı sayıdan kurulur (DENETIM-FLOAT-2026-10-02 › C).
 *
 * `digest = sha256(id:totalKey:h2o:gold)` bellekteki kayıttan imzalanır;
 * `goldQty` `Decimal(18,2)` sütununa, `h2o` `h2oCenti` tamsayısına yazılır.
 * İkisi yalnız `gold`/`h2o` 2 haneye yuvarlanmışken (`iki()`) aynıdır —
 * yarım sınırda DB ile JS ayrı yuvarlar (ölçüldü: ~%48). Bu nöbet, bütün
 * kulvar bileşimlerinde saklanan değerden yeniden kurulan digest'in
 * imzalanan digest'e eşit olduğunu sabitler.
 */
import { Prisma } from '@prisma/client';

import { sha256Hex } from '../../src/features/sk-cekirdek/sha256.rules';
import { buildCutoffRecord, h2oCenti, type CutoffInput } from '../../src/features/sk-kesim/kesim.rules';

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `Decimal(18,2)` sütununun yazımı: Postgres yarımı sıfırdan uzağa yuvarlar. */
const goldSutunu = (gold: number) => new Prisma.Decimal(gold).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP).toNumber();

describe('kesim · gold/h2o ölçeği', () => {
  it('20 000 kulvar bileşimi: saklanan goldQty/h2oCenti ile kurulan digest = imzalanan digest', () => {
    const r = rng(1002);
    const sira = () => (r() < 0.35 ? { rank: null } : { rank: 1 + Math.floor(r() * 120) });
    let altinli = 0;
    for (let i = 0; i < 20_000; i++) {
      const ws = Date.UTC(2026, 9, 1) + i * 86_400_000;
      const a: CutoffInput = {
        id: `cutoff-${ws}-${ws + 86_400_000}`, cutoffAt: ws + 86_400_000, windowStart: ws, scheduled: true,
        craft: null, play: { rank: sira().rank, value: null }, arcade: sira(), manip: sira(), lfa: sira(), mergeFall: sira(), arena: sira(),
        weekly: null, monthly: null, firstKeysPaid: true, solUsd: 0, craftTrades: 0,
      };
      const k = buildCutoffRecord(a);
      if (k.gold > 0) altinli++;
      const gold = goldSutunu(k.gold);
      const h2o = h2oCenti(k.h2o) / 100;
      expect(gold).toBe(k.gold);
      expect(h2o).toBe(k.h2o);
      expect(sha256Hex(`${a.id}:${k.totalKey}:${h2o}:${gold}`)).toBe(k.digest);
    }
    expect(altinli).toBeGreaterThan(10_000); // vakum değil: çoğu bileşim gold taşır
  });
});
