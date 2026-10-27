/**
 * Blok 517 A4 · P18 `hist` budama + kayıt doğrulama — KARAR-NOTU-517 §3 · §4 (H1–H3).
 * Eşikler LİTERAL (mutasyon kendini tutarlı yapamasın): 15 dk = 900000, 7 gün = 604800000.
 */
import { P18_HIST_TAVAN, evKaydiGecerli, histBuda, histGirdisiGecerli } from '../../src/features/sk-train/p18.kayit';

const WIN = 900_000;
const GUN7 = 604_800_000;
const SIMDI = 1_800_000_000_000; // 900000'e bölünür
const W = SIMDI - 2 * WIN; // kapanmış pencere
const ok = (x: Record<string, unknown> = {}) => ({ W, sym: 'BTCUSDT', read: 'H', pX: 0.4, dX: 0.2, ...x });

describe('H1 · budama 7 gün / 2016', () => {
  it('7 gün sınırı dâhil, ötesi düşer; W sırasıyla; (sym, W) başına tek, sonraki kazanır', () => {
    const sinir = SIMDI - GUN7;
    const g = histBuda(
      [ok({ W: sinir - WIN }), ok({ W: sinir }), ok({ W, read: 'A' }), ok({ W, read: 'D' }), ok({ W, sym: 'ETHUSDT', lost: true, read: undefined }), ok({ W: sinir + WIN, sym: 'SOLUSDT' })],
      SIMDI,
    );
    expect(g.map((x) => [x.W - SIMDI, x.sym])).toEqual([
      [-GUN7, 'BTCUSDT'],
      [-GUN7 + WIN, 'SOLUSDT'],
      [-2 * WIN, 'BTCUSDT'],
      [-2 * WIN, 'ETHUSDT'],
    ]);
    expect(g[2]).toEqual({ W, sym: 'BTCUSDT', read: 'D', pX: 0.4, dX: 0.2 });
    expect(g[3]).toEqual({ W, sym: 'ETHUSDT', lost: true });
  });
  it('tavan 2016 = 3 × 96 × 7; 7 günün bütün kapanmış pencereleri (3 sembol) tam tavana sığar', () => {
    expect(P18_HIST_TAVAN).toBe(2016);
    const hepsi: unknown[] = [];
    for (const sym of ['BTCUSDT', 'ETHUSDT', 'SOLUSDT']) for (let w = SIMDI - GUN7 - 3 * WIN; w + WIN <= SIMDI; w += WIN) hepsi.push(ok({ W: w, sym }));
    expect(histBuda(hepsi, SIMDI)).toHaveLength(2016);
  });
});

describe('H2 · girdi doğrulama (NOT-D2)', () => {
  it('geçerli okuma ve lost kalır', () => {
    expect(histGirdisiGecerli(ok(), SIMDI)).toBe(true);
    expect(histGirdisiGecerli({ W, sym: 'SOLUSDT', lost: true }, SIMDI)).toBe(true);
    expect(histGirdisiGecerli(ok({ W: SIMDI - WIN }), SIMDI)).toBe(true); // tam kapanmış: W + WIN = simdi
  });
  it.each([
    ['nesne değil', 'x'],
    ['dizi', [W]],
    ['ZZ sembol', ok({ sym: 'ZZUSDT' })],
    ['W hizasız', ok({ W: W + 1 })],
    ['W tamsayı değil', ok({ W: W + 0.5 })],
    ['açık pencere (W + WIN > simdi)', ok({ W: SIMDI })],
    ['gelecek pencere', ok({ W: SIMDI + WIN })],
    ['okuma yok', ok({ read: 'X' })],
    ['pX NaN', ok({ pX: NaN })],
    ['dX sonsuz', ok({ dX: Infinity })],
    ['lost=1 (true değil) ve okuma yok', { W, sym: 'BTCUSDT', lost: 1 }],
  ])('%s → düşer', (_ad, x) => {
    expect(histGirdisiGecerli(x, SIMDI)).toBe(false);
    expect(histBuda([x], SIMDI)).toEqual([]);
  });
});

describe('H3 · S.ev doğrulama', () => {
  const ev = (x: Record<string, unknown> = {}) => ({ id: `${W}-BTCUSDT`, sym: 'BTCUSDT', W, t: W + WIN + 1000, choice: null, done: false, need: true, ...x });
  it('pilotun ürettiği kayıtlar geçer (seçimsiz, none, okuma + meas)', () => {
    expect(evKaydiGecerli(ev(), SIMDI)).toBe(true);
    expect(evKaydiGecerli(ev({ choice: 'none', done: true }), SIMDI)).toBe(true);
    expect(evKaydiGecerli(ev({ choice: 'H', done: true, meas: { read: 'A', pX: 0.1, dX: -0.3, o: 1, c: 2 } }), SIMDI)).toBe(true);
  });
  it.each([
    ['id W/sym ile uyuşmuyor', ev({ id: `${W}-ETHUSDT` })],
    ['sembol', ev({ sym: 'ZZUSDT', id: `${W}-ZZUSDT` })],
    ['W hizasız', ev({ W: W + 1, id: `${W + 1}-BTCUSDT` })],
    ['W açık pencere', ev({ W: SIMDI, id: `${SIMDI}-BTCUSDT` })],
    ['t gelecekte', ev({ t: SIMDI + 1 })],
    ['t NaN', ev({ t: NaN })],
    ['choice bilinmiyor', ev({ choice: 'X' })],
    ['done boolean değil', ev({ done: 'yes' })],
    ['meas okuması bozuk', ev({ meas: { read: 'Q', pX: 0, dX: 0 } })],
    ['meas pX NaN', ev({ meas: { read: 'H', pX: NaN, dX: 0 } })],
  ])('%s → düşer', (_ad, e) => {
    expect(evKaydiGecerli(e, SIMDI)).toBe(false);
  });
});
