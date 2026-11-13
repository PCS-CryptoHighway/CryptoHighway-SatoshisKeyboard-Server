/**
 * X165-S3b · kalp atışı GERÇEK tik ızgarasında (KARAR 153 Ek 2 (i))
 *
 * Canlı ölçüm (3000 = S3 4c2d9572, 20:04–20:05): `pcs:update` en uzun 4,51 sn ✅;
 * `equity:update` en uzun 5,51 sn (5,02 ve 5,51 > 5 sn) → üst bar ~0,5 sn soluyordu.
 * S3'ün K4'ü sentetik 1 sn adımla geçiyordu; gerçek tik 0,5 sn + kayma, equity
 * denemesi 2 sn kapısında → kalp yalnız o kapı noktalarında sınanıyordu.
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  Benzetim: tik ≈ 0,5 sn (−80…+150 ms kayma), `meta.ts` 20–120 ms geride, 120 sn,
 *  5 tohum; fiyat sabit (değer değişmez → yalnız kalp yayını). İstemcinin gördüğü
 *  yaş = yeni kare geldiği an − önceki karenin `asOf`'u.
 *  G1 — equity: en büyük yaş < TAZE_MS (5 sn) ve ≤ KALP_MS + bir tik + `meta.ts` gecikmesi
 *       (S3c: KALP_MS 2 sn → 2,77 sn; S3'te 4 sn → 4,77 sn).
 *  G2 — pcs: aynı sınır (S3'te canlıda geçti; sınır sabitlenir).
 *  G3 — değişen değerde equity tavanı bozulmaz: ardışık yayın ≥ 2 sn.
 *  G4 — memoryCore yoksa ya da oturum ortasında kaybolursa DB okuması tik başına koşmaz: ≤ 1/2 sn
 *       (kalp denemesi kalp başına bir kez).
 */
jest.mock('bullmq', () => ({
  Queue: class {
    add = jest.fn().mockResolvedValue(undefined);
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
  sendNotificationEvent: jest.fn().mockResolvedValue(undefined),
  sendNotificationEventBulk: jest.fn().mockResolvedValue(undefined),
}));

import { Decimal } from '@prisma/client/runtime/library';

import { publisher } from '../../src/core/config/redis';
import { publishProjected } from '../../src/features/leverage/activeMission/equity.projected';
import { MARKETS } from '../../src/features/sk-cekirdek/sk.config';
import { openPosition } from '../../src/features/sk-piyasa/perps.rules';
import { pozisyondanSatir } from '../../src/features/sk-terminal/terminal.adapter';
import { TAZE_MS } from '../../src/features/sk-terminal/terminal.fiyat';
import { EQUITY_YAYIN_ARALIGI_MS, KALP_MS, TerminalGozcusu } from '../../src/features/sk-terminal/terminal.gozcu';

const yayin = publisher.publish as unknown as jest.Mock;
const T0 = Date.UTC(2025, 5, 2, 12, 0, 0);
const BTC = MARKETS.find((m) => m.id === 'BTC')!;
const TIK_MS = 500;
const KAYMA_ALT = -80;
const KAYMA_UST = 150;
const META_GECIKME_UST = 120;
/** En büyük yaş = KALP_MS + en uzun tik aralığı + `meta.ts` gecikmesi (S3c: 2,77 sn). */
const SINIR = KALP_MS + TIK_MS + KAYMA_UST + META_GECIKME_UST;

/** Belirlenimli sözde rastgele (mulberry32). */
function rastgele(tohum: number) {
  let a = tohum >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Kare = { now: number; asOf: number };

async function benzet(tohum: number, o: { degisen?: boolean; memoryCoreYok?: boolean; memoryCoreKaybolur?: boolean } = {}) {
  yayin.mockClear();
  const r = rastgele(tohum);
  const memoryCore = { poolBalances: [{ p1xBalance: new Decimal('2000'), p1xReserved: new Decimal('0') }] };
  const findUnique = jest.fn().mockResolvedValue(o.memoryCoreYok || o.memoryCoreKaybolur ? null : memoryCore);
  if (o.memoryCoreKaybolur) findUnique.mockResolvedValueOnce(memoryCore).mockResolvedValueOnce(memoryCore);
  const prisma = { memoryCore: { findUnique } };
  const equity: Kare[] = [];
  const proj = jest.fn(async (_d: unknown, uid: string, parcalar: Parameters<typeof publishProjected>[2], s: Parameters<typeof publishProjected>[3]) => {
    const p = await publishProjected({ prisma, publisher }, uid, parcalar, s);
    if (p) equity.push({ now: s.kalp!.simdi, asOf: Date.parse(s.asOf!) });
    return p;
  });
  const g = new TerminalGozcusu(
    jest.fn().mockResolvedValue(false),
    jest.fn().mockResolvedValue(0),
    jest.fn().mockResolvedValue(0),
    () => true,
    proj as unknown as typeof publishProjected,
  );
  const pos = openPosition({ id: 'pos-iz', market: BTC, side: 'long', margin: 5, leverage: 10, markPrice: 100, now: T0, keyboardId: 'default' });
  g.ekle({ id: 'pos-iz', userId: 'u-iz', status: 'OPEN', ...pozisyondanSatir(pos, BTC, 'ck-iz') } as never);

  let now = T0 + 1_000;
  let i = 0;
  const son = now + 120_000;
  while (now < son) {
    const gecikme = 20 + Math.floor(r() * (META_GECIKME_UST - 20));
    await g.tik({ BTC: o.degisen ? 100 + i * 0.05 : 100.2 }, now - gecikme, now);
    now += TIK_MS + KAYMA_ALT + Math.floor(r() * (KAYMA_UST - KAYMA_ALT));
    i += 1;
  }
  const pcs: Kare[] = yayin.mock.calls
    .filter((c) => c[0] === 'pcs:update')
    .map((c) => JSON.parse(c[1] as string))
    .map((e) => ({ now: Date.parse(e.meta.ts), asOf: Date.parse(e.payload.asOf) }));
  return { equity, pcs, okuma: findUnique.mock.calls.length, tik: i };
}

/** İstemcinin gördüğü en büyük yaş: yeni kare anı − önceki karenin asOf'u. */
const enBuyukYas = (k: Kare[]) => Math.max(...k.slice(1).map((x, j) => x.now - k[j].asOf));

const TOHUMLAR = [1, 7, 42, 1337, 20261113];

describe('X165-S3b · kalp gerçek tik ızgarasında', () => {
  it.each(TOHUMLAR)('G1 equity kalbi: en büyük yaş < 5 sn ve ≤ KALP_MS + bir tik (tohum %i)', async (tohum) => {
    const { equity } = await benzet(tohum);
    expect(equity.length).toBeGreaterThanOrEqual(120_000 / SINIR - 1);
    const yas = enBuyukYas(equity);
    expect(yas).toBeLessThan(TAZE_MS);
    expect(yas).toBeLessThanOrEqual(SINIR);
  });

  it.each(TOHUMLAR)('G2 pcs kalbi aynı sınırda (tohum %i)', async (tohum) => {
    const { pcs } = await benzet(tohum);
    expect(pcs.length).toBeGreaterThanOrEqual(120_000 / SINIR - 1);
    const yas = enBuyukYas(pcs);
    expect(yas).toBeLessThan(TAZE_MS);
    expect(yas).toBeLessThanOrEqual(SINIR);
  });

  it('G3 değişen değerde equity tavanı: ardışık yayın ≥ 2 sn', async () => {
    const { equity } = await benzet(99, { degisen: true });
    expect(equity.length).toBeGreaterThan(40);
    for (let j = 1; j < equity.length; j++) expect(equity[j].now - equity[j - 1].now).toBeGreaterThanOrEqual(EQUITY_YAYIN_ARALIGI_MS);
  });

  it('Ö ölçüm özeti (yazılır): tohum başına en büyük yaş', async () => {
    const satirlar: string[] = [];
    let eqMax = 0;
    let pcsMax = 0;
    for (const t of TOHUMLAR) {
      const { equity, pcs } = await benzet(t);
      const e = enBuyukYas(equity);
      const p = enBuyukYas(pcs);
      eqMax = Math.max(eqMax, e);
      pcsMax = Math.max(pcsMax, p);
      satirlar.push(`tohum ${t}: equity ${equity.length} kare, en büyük yaş ${e} ms · pcs ${pcs.length} kare, en büyük yaş ${p} ms`);
    }
    // eslint-disable-next-line no-console
    console.log(`X165-S3b IZGARA (120 sn, tik 0,5 sn −80…+150 ms)\n  ${satirlar.join('\n  ')}\n  EN BÜYÜK: equity ${eqMax} ms · pcs ${pcsMax} ms`);
    expect(Math.max(eqMax, pcsMax)).toBeLessThanOrEqual(SINIR);
  });

  it('G4 memoryCore yoksa DB okuması tik başına koşmaz (≤ 1/2 sn)', async () => {
    const { equity, okuma } = await benzet(5, { memoryCoreYok: true });
    expect(equity).toHaveLength(0);
    expect(okuma).toBeLessThanOrEqual(Math.ceil(120_000 / EQUITY_YAYIN_ARALIGI_MS) + 1);
    // Oturum ortasında kaybolursa da: kalp denemesi kalp başına bir kez, sonra 2 sn kapısı.
    const k = await benzet(6, { memoryCoreKaybolur: true });
    expect(k.equity.length).toBeGreaterThanOrEqual(1);
    expect(k.okuma).toBeLessThanOrEqual(Math.ceil(120_000 / EQUITY_YAYIN_ARALIGI_MS) + 2);
  });
});
