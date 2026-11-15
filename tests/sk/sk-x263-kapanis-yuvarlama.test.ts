/**
 * X263 · SK Terminal kapanış ödemesi cent'e AŞAĞI + karnede «Brüt» fiyatlardan
 * (DERSLER KARAR 160 (a) + (b), 2026-11-15; ölçüm TF-2017 AYRISTIRMA § S3 · S6)
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  Y1 — `kapanisOdemesiAsagiP1x` saf: cent'e aşağı (99,595 → 99; 100,4 → 100;
 *       100,6 → 100), tam cent değer kayan nokta yüzünden düşmez (0,29 $ →
 *       29; 1,00 $ − 1e-10 → 100; 0 … 2.000 $ her cent; 1e7 $'a kadar örnek),
 *       negatif / NaN / sonsuz `usdToP1x` gibi RangeError. Genel `usdToP1x`
 *       DEĞİŞMEDİ (en yakın).
 *  Y2 — defter zinciri (açılış → satır → kapanış → ödeme → imzalı kayıt →
 *       karne), servisin yazdığı sütunlarla birebir: $1 LONG (TF 2017 fiyatları)
 *       ödeme 99 cent, net −0,01, brüt EKSİ · $1 SHORT · sıfır fiyat hareketi ·
 *       alt-cent kâr (100,4 → 100) · $500 LONG/SHORT · tetik sebepleri.
 *       Her vakada brüt = yön × adet × (closeMark − markAtOpen) ve
 *       0 ≤ (brüt − maliyetler) − net < 1 cent (yuvarlamayı net taşır).
 *  Y3 — likidasyon: ödeme 0; brüt yine fiyatlardan; fark yuvarlama değil
 *       kalan equity'nin el konması (karne yorumundaki istisna).
 *  Y4 — GERÇEK DB: manuel uç ($1 LONG) ve gözcü stop-loss ($1 SHORT) aynı
 *       aşağı ödemeyi yazar; cüzdan hareketi = payoutP1x; karne brütü eksi.
 */
process.env.LIQUIDATION_OBSERVE_ONLY_MS = '0';

jest.mock('bullmq', () => ({
  Queue: class {
    add = jest.fn().mockResolvedValue(undefined);
    addBulk = jest.fn().mockResolvedValue(undefined);
    close = jest.fn().mockResolvedValue(undefined);
  },
  Worker: class {
    on() {
      return this;
    }
    close = jest.fn().mockResolvedValue(undefined);
  },
}));

jest.mock('../../src/core/config/redis', () => ({
  __esModule: true,
  default: { get: jest.fn(), set: jest.fn(), del: jest.fn(), isOpen: false },
  redisOptions: { url: 'redis://localhost:6379' },
  publisher: { publish: jest.fn().mockResolvedValue(1), setEx: jest.fn().mockResolvedValue('OK') },
  subscriber: { subscribe: jest.fn().mockResolvedValue(undefined), unsubscribe: jest.fn().mockResolvedValue(undefined) },
}));

jest.mock('../../src/features/notification/notification.queue', () => ({
  NOTIFICATION_QUEUE_NAME: 'notification-event-queue',
  notificationQueue: { add: jest.fn().mockResolvedValue(undefined) },
  sendNotificationEvent: jest.fn().mockResolvedValue(undefined),
  sendNotificationEventBulk: jest.fn().mockResolvedValue(undefined),
}));

import prisma from '../../src/core/config/db';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { MARKETS, type MarketId } from '../../src/features/sk-cekirdek/sk.config';
import { closePosition, markPosition, openPosition, type CloseReason, type Position } from '../../src/features/sk-piyasa/perps.rules';
import { kapanisOdemesiAsagiP1x, pozisyonP1x, usdToP1x } from '../../src/features/sk-terminal/p1x';
import {
  pozisyondanSatir,
  satirdanKapanis,
  satirdanPozisyon,
  sebeptenDb,
  type KapanmisSatir,
  type TerminalKapanisSebebi,
} from '../../src/features/sk-terminal/terminal.adapter';
import { TAZE_MS, type TerminalFiyatKaynagi } from '../../src/features/sk-terminal/terminal.fiyat';
import { TerminalGozcusu } from '../../src/features/sk-terminal/terminal.gozcu';
import { imzaliKayit, karne } from '../../src/features/sk-terminal/terminal.rules';
import { pozisyonAc, pozisyonuKapatUc } from '../../src/features/sk-terminal/terminal.service';
import { resetDatabase } from '../utils/resetDatabase';

const CENT = 0.01;
const BTC = MARKETS.find((m) => m.id === 'BTC')!;

// TF 2017 ölçümü (AYRISTIRMA § S6 tablosu): mark fiyatları.
const LONG_ACILIS_MARK = 64_479.96;
const LONG_KAPANIS_MARK = 64_360.45;
const SHORT_ACILIS_MARK = 64_348.21;
const SHORT_KAPANIS_MARK = 64_381.73;

// ── Y1 · saf fonksiyon ───────────────────────────────────────────────────────
describe('Y1 — kapanisOdemesiAsagiP1x: cent\'e aşağı, kayan nokta payı', () => {
  it('alt-cent kesir oyuncu lehine yukarı gitmez (KARAR 160 a; en yakına yuvarlama 100 ve 101 derdi)', () => {
    expect(kapanisOdemesiAsagiP1x(0.99595)).toBe(99);
    expect(kapanisOdemesiAsagiP1x(1.004)).toBe(100);
    expect(kapanisOdemesiAsagiP1x(1.006)).toBe(100);
    expect(kapanisOdemesiAsagiP1x(0.0099)).toBe(0);
    expect(kapanisOdemesiAsagiP1x(0.99999)).toBe(99); // 99,999 cent gerçek kesirdir, pay onu yutmaz
  });

  it('tam cent değer kayan nokta yüzünden bir cent DÜŞMEZ (çıplak Math.floor 0,29 $ → 28 derdi)', () => {
    expect(Math.floor(0.29 * 100)).toBe(28); // tuzağın kendisi (ölçüldü)
    expect(kapanisOdemesiAsagiP1x(0.29)).toBe(29);
    expect(kapanisOdemesiAsagiP1x(0.1 + 0.2)).toBe(30);
    expect(kapanisOdemesiAsagiP1x(1 - 1e-10)).toBe(100); // 99,99999999 cent → 100
    expect(kapanisOdemesiAsagiP1x(1)).toBe(100);
    for (let c = 0; c <= 200_000; c++) {
      if (kapanisOdemesiAsagiP1x(c / 100) !== c) throw new Error(`exact cent ${c} lost`);
    }
    for (let c = 200_000; c <= 1_000_000_000; c += 99_991) {
      if (kapanisOdemesiAsagiP1x(c / 100) !== c) throw new Error(`exact cent ${c} lost`);
    }
  });

  it('negatif / NaN / sonsuz: bugünkü davranış korunur (usdToP1x gibi RangeError); −0 → 0', () => {
    for (const x of [-0.01, -1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(() => usdToP1x(x)).toThrow(RangeError);
      expect(() => kapanisOdemesiAsagiP1x(x)).toThrow(RangeError);
    }
    expect(kapanisOdemesiAsagiP1x(-0)).toBe(0);
    expect(kapanisOdemesiAsagiP1x(0)).toBe(0);
  });

  it('genel usdToP1x DEĞİŞMEDİ: en yakın cent (teminat ve öteki para yolları)', () => {
    expect(usdToP1x(0.99595)).toBe(100);
    expect(usdToP1x(1.006)).toBe(101);
    expect(usdToP1x(0.015)).toBe(2);
  });
});

// ── Y2 / Y3 · defter zinciri (servisin yazdığı sütunlarla) ───────────────────
const T0 = Date.UTC(2026, 10, 15, 3, 0, 0);

function ac(side: 'long' | 'short', margin: number, mark: number, leverage = 1): Position {
  const p = openPosition({ id: `x263-${side}-${margin}`, market: BTC, side, margin, leverage, markPrice: mark, now: T0, keyboardId: 'std-default' });
  // Satır gidiş-dönüşü: servis kapanışı satırdan kurulan pozisyonla yapar.
  const d = pozisyondanSatir(p, BTC, 'ck');
  return satirdanPozisyon({ id: p.id, ...d, feeSnapshot: JSON.parse(JSON.stringify(d.feeSnapshot)) });
}

/** `terminal.service › kapanisTransaction`ın yazdığı sütunlar → `satirdanKapanis` → imzalı kayıt + karne. */
function kapat(pos: Position, price: number, now: number, reason: TerminalKapanisSebebi) {
  const t = closePosition(pos, price, now, reason as CloseReason);
  const odemeP1x = kapanisOdemesiAsagiP1x(t.payout);
  const d = pozisyondanSatir(pos, BTC, 'ck');
  const satir = {
    id: pos.id, ...d, feeSnapshot: JSON.parse(JSON.stringify(d.feeSnapshot)),
    closedAt: new Date(now),
    closePrice: price.toFixed(6),
    closeReason: sebeptenDb(reason),
    payoutP1x: String(odemeP1x),
    costBorrowP1x: pozisyonP1x(t.costs.borrow),
    costCloseP1x: pozisyonP1x(t.costs.close),
    costSlipExitP1x: pozisyonP1x(pos.qty * Math.abs(price - t.exitPrice)),
  } as unknown as KapanmisSatir;
  const k = satirdanKapanis(satir);
  const kayit = imzaliKayit(k.d);
  return { t, odemeP1x, kayit, k: karne(kayit, k.pos.markAtOpen, k.closeMark), markAtOpen: k.pos.markAtOpen, closeMark: k.closeMark };
}

function brutFiyattan(pos: Position, markAtOpen: number, closeMark: number) {
  return (pos.side === 'long' ? 1 : -1) * (pos.size / pos.entryPrice) * (closeMark - markAtOpen);
}

/** Karne tutarlılığı: brüt fiyatlardan; yuvarlamayı net taşır, fark [0, 1 cent). */
function tutarli(pos: Position, r: ReturnType<typeof kapat>) {
  expect(Math.abs(r.k.gross - brutFiyattan(pos, r.markAtOpen, r.closeMark))).toBeLessThan(1e-12);
  expect(r.kayit.pnlNet).toBeCloseTo(r.odemeP1x / 100 - pos.margin, 10);
  const fark = r.k.gross - r.kayit.costs.total - r.kayit.pnlNet;
  expect(fark).toBeGreaterThanOrEqual(-1e-6);
  expect(fark).toBeLessThan(CENT);
}

/** Hedef equity'yi veren kapanış mark'ı (markPosition formülünün tersi; `liqPriceOf` deseni). */
function equityIcinMark(pos: Position, hedef: number, now: number) {
  const s = pos.slippageBps / 10_000;
  const f = pos.closeFeeBps / 10_000;
  const borrow = ((pos.size * pos.borrowPctPerHour) / 100) * ((now - pos.openedAt) / 3_600_000);
  return pos.side === 'long'
    ? (hedef - pos.collateral + pos.qty * pos.entryPrice + borrow) / (pos.qty * (1 - s) * (1 - f))
    : (pos.collateral + pos.qty * pos.entryPrice - borrow - hedef) / (pos.qty * (1 + s) * (1 + f));
}

describe('Y2 — kapanış zinciri: ödeme aşağı, brüt fiyatlardan', () => {
  it('$1 LONG (TF 2017): gerçek değer ≈ 99,59 cent → ödeme 99, net −0,01, brüt EKSİ (eski formül +0,0022 derdi)', () => {
    const pos = ac('long', 1, LONG_ACILIS_MARK);
    const r = kapat(pos, LONG_KAPANIS_MARK, T0 + 20_000, 'manual');
    expect(r.t.payout * 100).toBeGreaterThan(99.5); // en yakına yuvarlama 100 derdi
    expect(r.t.payout * 100).toBeLessThan(99.7);
    expect(r.odemeP1x).toBe(99);
    expect(r.kayit.payout).toBe(0.99);
    expect(r.kayit.pnlNet).toBe(-0.01);
    expect(r.kayit.pnlPct).toBeCloseTo(-1, 10);
    expect(r.k.gross).toBeLessThan(0);
    expect(r.k.gross).toBeCloseTo(-0.00185, 5);
    // Eski formül (yuvarlanmış net + maliyetler) burada −0,0078 derdi: brütten ≥ 0,5 cent uzak.
    expect(Math.abs(r.kayit.pnlNet + r.kayit.costs.total - r.k.gross)).toBeGreaterThan(0.005);
    tutarli(pos, r);
  });

  it('$1 SHORT (TF 2017): fiyat aleyhe, ödeme aşağı, brüt eksi', () => {
    const pos = ac('short', 1, SHORT_ACILIS_MARK);
    const r = kapat(pos, SHORT_KAPANIS_MARK, T0 + 20_000, 'manual');
    expect(r.odemeP1x).toBe(Math.floor(r.t.payout * 100 + 1e-6));
    expect(r.odemeP1x).toBeLessThan(100);
    expect(r.k.gross).toBeLessThan(0);
    tutarli(pos, r);
  });

  it('sıfır fiyat hareketi: brüt 0, net = maliyetin aşağı yuvarlanmışı (ücret silinmez)', () => {
    for (const side of ['long', 'short'] as const) {
      const pos = ac(side, 1, LONG_ACILIS_MARK);
      const r = kapat(pos, LONG_ACILIS_MARK, T0 + 1_000, 'manual');
      expect(Math.abs(r.k.gross)).toBeLessThan(1e-9);
      expect(r.odemeP1x).toBe(99); // 1 − ≈0,0022 = 99,78 cent; en yakına 100 derdi
      expect(r.kayit.pnlNet).toBe(-0.01);
      tutarli(pos, r);
    }
  });

  it('alt-cent kâr: gerçek değer 100,4 cent → ödeme 100 (net 0), brüt artı ve maliyetten büyük', () => {
    for (const side of ['long', 'short'] as const) {
      const pos = ac(side, 1, LONG_ACILIS_MARK);
      const now = T0 + 20_000;
      const r = kapat(pos, equityIcinMark(pos, 1.004, now), now, 'manual');
      expect(r.t.payout).toBeCloseTo(1.004, 9);
      expect(r.odemeP1x).toBe(100);
      expect(r.kayit.pnlNet).toBe(0);
      expect(r.k.gross).toBeGreaterThan(r.kayit.costs.total);
      tutarli(pos, r);
      // 100,6 cent → yine 100 (en yakına 101 derdi)
      const r2 = kapat(pos, equityIcinMark(pos, 1.006, now), now, 'manual');
      expect(r2.odemeP1x).toBe(100);
      tutarli(pos, r2);
    }
  });

  it('$500 LONG/SHORT, 1× ve 5×, fiyat ızgarası: ödeme = aşağı cent, fark < 1 cent', () => {
    for (const side of ['long', 'short'] as const) {
      for (const lev of [1, 5]) {
        const pos = ac(side, 500, LONG_ACILIS_MARK, lev);
        for (const k of [-0.03, -0.004, -0.0001, 0, 0.0001, 0.0017, 0.02, 0.15]) {
          const now = T0 + 3_600_000;
          const r = kapat(pos, LONG_ACILIS_MARK * (1 + k), now, 'manual');
          if (r.t.reason === 'liquidation' || r.t.payout === 0) continue;
          expect(r.odemeP1x).toBe(Math.floor(r.t.payout * 100 + 1e-6));
          expect(r.odemeP1x).toBeLessThanOrEqual(r.t.payout * 100 + 1e-6);
          expect(r.t.payout * 100 - r.odemeP1x).toBeLessThan(1);
          tutarli(pos, r);
        }
      }
    }
  });

  it('tetik sebepleri (TP · SL · trailing · trial · legend) aynı aşağı ödeme ve aynı brüt', () => {
    const pos = ac('long', 1, LONG_ACILIS_MARK);
    for (const reason of ['take-profit', 'stop-loss', 'trailing-stop', 'trial-ended', 'legend-lost'] as const) {
      const r = kapat(pos, LONG_KAPANIS_MARK, T0 + 20_000, reason);
      expect(r.odemeP1x).toBe(99);
      expect(r.k.gross).toBeLessThan(0);
      tutarli(pos, r);
    }
  });
});

describe('Y3 — likidasyon: ödeme 0, brüt yine fiyatlardan', () => {
  it('5× LONG likidasyon: ödeme 0, net −teminat; brüt mark → mark; fark kalan equity (yuvarlama değil)', () => {
    const pos = ac('long', 1, LONG_ACILIS_MARK, 5);
    const now = T0 + 60_000;
    const fiyat = equityIcinMark(pos, pos.size * 0.002 * 0.99, now); // bakımın hemen altı
    const r = kapat(pos, fiyat, now, 'liquidation');
    expect(r.odemeP1x).toBe(0);
    expect(r.kayit.pnlNet).toBe(-1);
    expect(Math.abs(r.k.gross - brutFiyattan(pos, r.markAtOpen, r.closeMark))).toBeLessThan(1e-12);
    const kalanEquity = markPosition(pos, fiyat, now).equity;
    expect(r.k.gross - r.kayit.costs.total - r.kayit.pnlNet).toBeCloseTo(kalanEquity, 6);
  });
});

// ── Y4 · GERÇEK DB: manuel uç + gözcü ────────────────────────────────────────
const tikler = new Map<MarketId, { price: number; at: number }>();
const kaynak: TerminalFiyatKaynagi = {
  async olc(sym, t) {
    const x = tikler.get(sym);
    return x && x.at <= t && t - x.at <= TAZE_MS ? x : null;
  },
  async son(sym) {
    return tikler.get(sym) ?? null;
  },
};

let seq = 0;
async function oyuncu(): Promise<string> {
  const id = `sk_x263_${process.pid}_${String(++seq).padStart(3, '0')}`;
  await prisma.user.create({
    data: {
      id, username: id.slice(-20), email: null, isGuest: true, identities: { anonymous: [id] },
      provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01'),
    },
  });
  await createMemoryCore(id);
  await prisma.$transaction((tx) => addUserItemByCode(tx, id, 'GOLD', 5, 0, 'EARNED', 'UNKNOWN'));
  return id;
}

const kapanisHareketi = (id: string) => prisma.economyMutation.findFirst({ where: { idempotencyKey: `sk-pos-close:${id}` } });

describe('Y4 — gerçek DB: servis aşağı öder', () => {
  beforeAll(async () => {
    await resetDatabase();
    const game = await prisma.game.create({
      data: { name: 'x263g', slug: 'x263g', description: 'x263 test', status: 'ACTIVE', icon: '', gameCode: 'X263G' },
    });
    await prisma.item.create({
      data: { name: 'Gold', itemCode: 'GOLD', gameId: game.id, description: 'x263 test', imageUrl: '', status: 'ACTIVE' },
    });
  }, 120_000);

  afterAll(async () => {
    delete process.env.LIQUIDATION_OBSERVE_ONLY_MS;
    await prisma.$disconnect();
  });

  it('manuel uç, $1 LONG (TF 2017): payoutP1x 99, cüzdan +99, karne net −0,01 ve brüt eksi', async () => {
    const u = await oyuncu();
    const t0 = Date.now();
    tikler.set('BTC', { price: LONG_ACILIS_MARK, at: t0 });
    const { dto } = await pozisyonAc(u, { marketId: 'BTC', side: 'long', margin: 1, mode: 'fun', clientKey: `open-${u}` }, kaynak, new Date(t0));
    const t1 = t0 + 20_000;
    tikler.set('BTC', { price: LONG_KAPANIS_MARK, at: t1 });
    const karneDto = await pozisyonuKapatUc(u, dto.id, `close-${u}`, kaynak, new Date(t1));
    const s = await prisma.activeMission.findUniqueOrThrow({ where: { id: dto.id } });
    expect(Number(s.payoutP1x)).toBe(99);
    expect(Number((await kapanisHareketi(dto.id))!.deltaP1x)).toBe(99);
    expect(Number(s.craftedP1x)).toBe(-1);
    expect(karneDto.payoutUsd).toBe(0.99);
    expect(karneDto.pnlNetUsd).toBe(-0.01);
    expect(karneDto.gross).toBeLessThan(0);
    const fark = karneDto.gross - karneDto.costs.total - karneDto.pnlNetUsd;
    expect(fark).toBeGreaterThanOrEqual(-1e-6);
    expect(fark).toBeLessThan(CENT);
  });

  it('gözcü stop-loss, $1 SHORT: aynı aşağı ödeme (tek kapanış yolu)', async () => {
    const g = new TerminalGozcusu();
    try {
      const u = await oyuncu();
      const t0 = Date.now();
      tikler.set('BTC', { price: SHORT_ACILIS_MARK, at: t0 });
      const { dto } = await pozisyonAc(u, { marketId: 'BTC', side: 'short', margin: 1, mode: 'fun', clientKey: `open-${u}`, sl: SHORT_KAPANIS_MARK - 1 }, kaynak, new Date(t0));
      const r = await prisma.activeMission.findUniqueOrThrow({ where: { id: dto.id } });
      g.ekle(r);
      const t1 = t0 + 500;
      const beklenen = kapanisOdemesiAsagiP1x(closePosition(satirdanPozisyon(r), SHORT_KAPANIS_MARK, t1, 'stop-loss').payout);
      await g.tik({ BTC: SHORT_KAPANIS_MARK }, t1, t1);
      const s = await prisma.activeMission.findUniqueOrThrow({ where: { id: dto.id } });
      expect(s.closeReason).toBe('STOP_LOSS');
      expect(beklenen).toBeLessThan(100);
      expect(Number(s.payoutP1x)).toBe(beklenen);
      expect(Number((await kapanisHareketi(dto.id))!.deltaP1x)).toBe(beklenen);
    } finally {
      g.durdur();
    }
  });
});
