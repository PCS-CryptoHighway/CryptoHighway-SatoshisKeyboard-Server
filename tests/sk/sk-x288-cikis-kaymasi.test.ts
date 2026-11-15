/**
 * X288 · KARAR 161 (a) — kotasyon çıkış kaymasını da söyler (`exitSlippageUsd`).
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  C1 — $50 LONG BTC (TF 2017 / B93): giriş 0,0049995 · çıkış tahmini ≈ 0,0050;
 *       kotasyon satırlarının toplamı karnenin $0,11'iyle tutarlı (önce $0,10).
 *  C2 — SHORT: çıkış fiyatı mark'ın üstünde; tutar yine artı, kapanışın kuralı
 *       (SHORT girişi mark × (1 − bp) ⇒ size × bp ÷ (1 − bp)).
 *  C3 — büyük teminat: fiyat etkisi görünür (açılışta), çıkış kaymasına girmez
 *       (kapanışta fiyat etkisi yok) — tutar büyüklükle doğrusal.
 *  C4 — coin başına bp: BTC 1 · ETH 1 · SOL 2 · JUP 6 (literal tutarlar).
 *  C5 — ızgara: her pazar × yön × teminat × kaldıraç × fiyat → sonlu, > 0,
 *       ve kapanışın (`closePosition`) aynı mark'taki çıkış payına eşit.
 *
 * Saf: DB / Redis yok. Uç (servis) yolu `sk-terminal.test.ts` T3'te.
 */
import { MARKET_BY_ID, MARKETS, type Market } from '../../src/features/sk-cekirdek/sk.config';
import { closePosition, openPosition, quote, type Side } from '../../src/features/sk-piyasa/perps.rules';
import { cikisKaymasiTahminiUsd } from '../../src/features/sk-terminal/terminal.rules';

/** Kapanışın kendisi: aynı mark'ta kapanan pozisyonun çıkış kayması payı (karne `costs.slippage` − giriş). */
function kapanistakiCikis(market: Market, side: Side, margin: number, leverage: number, mark: number, kapanisMark = mark) {
  const pos = openPosition({ id: 't', market, side, margin, leverage, markPrice: mark, now: 0, keyboardId: 'k' });
  const c = closePosition(pos, kapanisMark, 0, 'manual');
  return { pos, c, cikis: c.costs.slippage - pos.entrySlippageUsd };
}

const cent = (x: number) => Math.round(x * 100) / 100;

describe('C1 · $50 LONG BTC (B93)', () => {
  const m = MARKET_BY_ID.BTC;
  const mark = 64_426.95;
  const q = quote(m, 'long', 50, 1, mark);
  const cikis = cikisKaymasiTahminiUsd(m, 'long', 50, 1, mark);

  it('giriş 0,0049995 · çıkış tahmini ≈ 0,0050 (size × bp ÷ (1 + bp))', () => {
    expect(q.slippageUsd).toBeCloseTo(0.0049995, 7);
    expect(cikis).toBeCloseTo(50 * 1e-4 / 1.0001, 12);
    expect(cikis).toBeCloseTo(0.0049995, 7);
  });

  it('kapanışın kuralıyla aynı (aynı mark)', () => {
    expect(cikis).toBeCloseTo(kapanistakiCikis(m, 'long', 50, 1, mark).cikis, 12);
  });

  it('kotasyon toplamı karnenin $0,11ine tutarlı (önce satırlar $0,10)', () => {
    // Karne (TF 2017): kapanış 64.479,66, ≈ 70 sn.
    const pos = openPosition({ id: 't', market: m, side: 'long', margin: 50, leverage: 1, markPrice: mark, now: 0, keyboardId: 'k' });
    const k = closePosition(pos, 64_479.66, 70_000, 'manual');
    expect(cent(k.costs.total)).toBe(0.11);
    const once = cent(q.openFee) + cent(q.impactFee) + cent(q.slippageUsd) + cent(q.closeFee);
    expect(cent(once)).toBe(0.1); // ölçülen kusur: çıkış kayması hiçbir satırda yok
    const sonra = cent(q.openFee) + cent(q.impactFee) + cent(q.slippageUsd + cikis) + cent(q.closeFee);
    expect(cent(sonra)).toBe(0.11); // iOS «Kayma (tahmini)» = giriş + çıkış, 2 hane
    expect(cent(q.openCosts + cikis + q.closeFee)).toBe(0.11);
    // Gerçek çıkış (kapanış mark'ı) tahminden yalnız mark farkı kadar sapar (bu mark'ta 0,0050036).
    const gercek = k.costs.slippage - pos.entrySlippageUsd;
    expect(gercek).toBeCloseTo(cikis * (64_479.66 / mark), 12);
    expect(Math.abs(gercek - cikis)).toBeLessThan(1e-5);
  });
});

describe('C2 · SHORT', () => {
  it('ETH SHORT $20 × 2: artı, kapanışın kuralı', () => {
    const m = MARKET_BY_ID.ETH;
    const cikis = cikisKaymasiTahminiUsd(m, 'short', 20, 2, 3_000);
    const { c, cikis: beklenen } = kapanistakiCikis(m, 'short', 20, 2, 3_000);
    expect(c.exitPrice).toBeGreaterThan(3_000); // SHORT çıkışı aleyhine: mark'ın üstü
    expect(cikis).toBeGreaterThan(0);
    expect(cikis).toBeCloseTo(beklenen, 12);
    expect(cikis).toBeCloseTo(40 * 1e-4 / 0.9999, 12); // SHORT girişi mark × (1 − bp) ⇒ ÷ (1 − bp)
  });

  it('SOL SHORT $12,35 (T3 vakası): 2 bp', () => {
    const cikis = cikisKaymasiTahminiUsd(MARKET_BY_ID.SOL, 'short', 12.35, 1, 150);
    expect(cikis).toBeCloseTo(12.35 * 2e-4 / 0.9998, 12);
  });
});

describe('C3 · büyük teminat', () => {
  it('JUP $500 × 10: fiyat etkisi görünür, çıkışa girmez', () => {
    const m = MARKET_BY_ID.JUP;
    const q = quote(m, 'long', 500, 10, 0.3341);
    expect(cent(q.impactFee)).toBeGreaterThan(0); // 5.000 × (5.000 / 150.000) bp ≈ $0,0167 → «$0,02»
    const cikis = cikisKaymasiTahminiUsd(m, 'long', 500, 10, 0.3341);
    expect(cikis).toBeCloseTo(5_000 * 6e-4 / 1.0006, 10);
    expect(cikis).toBeCloseTo(kapanistakiCikis(m, 'long', 500, 10, 0.3341).cikis, 10);
    expect(cent(cikis)).toBe(3); // satırda görünür
  });

  it('BTC $10.000 × 5 SHORT: kapanışın kuralı', () => {
    const m = MARKET_BY_ID.BTC;
    const cikis = cikisKaymasiTahminiUsd(m, 'short', 10_000, 5, 100_000);
    expect(cikis).toBeCloseTo(kapanistakiCikis(m, 'short', 10_000, 5, 100_000).cikis, 9);
    expect(cikis).toBeCloseTo(50_000 * 1e-4 / 0.9999, 9);
  });
});

describe('C4 · coin başına bp', () => {
  // $100 büyüklük, 1×: size × bp ÷ (1 + bp). Literaller elle (formül tekrarı değil).
  it.each([
    ['BTC', 0.0099990001],
    ['ETH', 0.0099990001],
    ['SOL', 0.0199960008],
    ['JUP', 0.0599640216],
  ] as const)('%s → %d', (id, beklenen) => {
    expect(MARKET_BY_ID[id].slippageBps).toBe({ BTC: 1, ETH: 1, SOL: 2, JUP: 6 }[id]);
    expect(cikisKaymasiTahminiUsd(MARKET_BY_ID[id], 'long', 100, 1, 1_234.5)).toBeCloseTo(beklenen, 9);
  });
});

describe('C5 · ızgara: sonlu, artı, kapanışın kuralı', () => {
  it('pazar × yön × teminat × kaldıraç × fiyat', () => {
    let n = 0;
    for (const m of MARKETS) {
      for (const side of ['long', 'short'] as const) {
        for (const margin of [0.01, 1, 12.35, 50, 500, 10_000]) {
          for (const lev of [1, 1.3, 5, 10]) {
            for (const mark of [0.0001, 0.3341, 150, 64_426.95]) {
              const x = cikisKaymasiTahminiUsd(m, side, margin, lev, mark);
              expect(Number.isFinite(x)).toBe(true);
              expect(x).toBeGreaterThan(0);
              const b = kapanistakiCikis(m, side, margin, lev, mark).cikis;
              expect(Math.abs(x - b)).toBeLessThanOrEqual(1e-9 * Math.max(1, b));
              n++;
            }
          }
        }
      }
    }
    expect(n).toBe(MARKETS.length * 2 * 6 * 4 * 4);
  });
});
