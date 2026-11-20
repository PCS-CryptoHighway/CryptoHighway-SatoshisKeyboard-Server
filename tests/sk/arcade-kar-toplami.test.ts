/**
 * NÖBET · arcade tahtası ve kesim kulvarı Σ kârı tamsayı P1X ile toplar (DENETIM-FLOAT-2026-10-02 › C).
 * Sıra bağımsız, ödenen P1X'e eşit, tahta ile kesim aynı fonksiyon.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { arcadeKarToplami, havuzlar, uzlas, type ArcadeSide } from '../../src/features/sk-arcade/arcade-tur.rules';
import { dolardanP1x } from '../../src/features/sk-cekirdek/para.rules';

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STAKES = [10, 50, 100, 500];
const t16 = (x: number) => Number(x.toPrecision(16)); // Prisma Float yazımı (ölçüldü: 20 000/20 000)

describe('arcadeKarToplami', () => {
  const r = rng(77);
  const kayitlar: { profit: number; payout: number; stake: number }[] = [];
  for (let t = 0; t < 5_000; t++) {
    const g = Array.from({ length: 2 + Math.floor(r() * 12) }, () => ({ side: (r() < 0.5 ? 'up' : 'down') as ArcadeSide, stake: STAKES[Math.floor(r() * 4)]! }));
    const pools = havuzlar(g);
    const close = r() < 0.05 ? 100 : 100 + (r() < 0.5 ? -1 : 1);
    for (const x of g) {
      const s = uzlas(pools, x.side, x.stake, 100, close);
      kayitlar.push({ profit: t16(s.profit), payout: s.payout, stake: x.stake });
    }
  }

  it('her girişte = ödenen P1X − stake (saklanmış, 16 haneye kırpılmış kârdan)', () => {
    for (const k of kayitlar) expect(arcadeKarToplami([k.profit])).toBe((dolardanP1x(k.payout) - k.stake * 100) / 100);
  });

  it('toplama sırası sonucu değiştirmez (eşit kâr çokluğu → eşit skor → userId kuralı)', () => {
    const r2 = rng(78);
    let gurultuluDouble = 0;
    for (let i = 0; i < 5_000; i++) {
      const l = Array.from({ length: 3 + Math.floor(r2() * 20) }, () => kayitlar[Math.floor(r2() * kayitlar.length)]!.profit);
      const k = [...l].sort(() => r2() - 0.5);
      if (l.reduce((a, b) => a + b, 0) !== k.reduce((a, b) => a + b, 0)) gurultuluDouble++;
      expect(arcadeKarToplami(k)).toBe(arcadeKarToplami(l));
    }
    expect(gurultuluDouble).toBeGreaterThan(0); // vakum değil: düz double toplamı bu örnekte sıraya bağlı
  });

  it('tahta (`arcade.service` › board) ve kesim (`kesim.kaynak` › ARCADE_KAYNAGI) aynı fonksiyonla toplar', () => {
    const kok = join(__dirname, '../../src/features');
    const tahta = readFileSync(join(kok, 'sk-arcade/arcade.service.ts'), 'utf8');
    const kesim = readFileSync(join(kok, 'sk-kesim/kesim.kaynak.ts'), 'utf8');
    // #428: #272 sonrası tahta da kesimin `siralamaYap`ına `score: arcadeKarToplami(…)` verir ve satırın
    // `profit`i o skordan gelir (eski `profit: arcadeKarToplami(` biçimi artık yok).
    expect(tahta).toMatch(/score:\s*arcadeKarToplami\(/);
    expect(tahta).toMatch(/profit:\s*t\.score\b/);
    expect(kesim).toMatch(/score:\s*arcadeKarToplami\(/);
    expect(tahta).not.toMatch(/_sum:\s*\{\s*profit/);
  });
});
