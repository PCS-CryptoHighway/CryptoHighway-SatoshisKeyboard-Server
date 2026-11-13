/**
 * X165-S3c · kalp atışı fiyat karesi BOŞLUĞUNA dayanıklı (KARAR 153 Ek 2 (i) · K3)
 *
 * Canlı ölçüm (3000 = S3b, 22:10–22:12, 120 sn, $5 BTC SK_1): `pcs:update` ve
 * `equity:update` en uzun aralık 6,52 sn; kanal başına beş aralık > 5 sn.
 * Kök: `market:price_update` 0,5 sn ızgarasında ama boşluklu (92 sn, 143 kare:
 * medyan 0,50 · p95 1,50 · p99 2,00 · en uzun 2,51 sn) — `flushPricesToRedis`
 * o dilimde işlem gelmediyse kare yayınlamaz. Kalp yalnız tikte sınanır →
 * aralık = `KALP_MS` (4 sn) + tik boşluğu (2,5 sn) = 6,5 sn.
 * Onarım: `KALP_MS` = `TAZE_MS − TIK_BOSLUGU_PAYI_MS` = 2 sn (pcs ve equity aynı).
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  B1 — 0,5 sn ızgarası + 1,0 / 1,5 / 2,0 / 2,5 sn boşluk, boşluk her N tikte
 *       bir (N = 1…8, her evre), 120 sn sanal süre: ardışık pcs ve equity
 *       karelerinin `asOf` aralığı ≤ 4,6 sn; istemci yaşı (yeni kare anı −
 *       önceki `asOf`) < `TAZE_MS`.
 *  B2 — ölçülen dağılıma yakın karışık dizi (5 tohum, 120 sn): aynı sınır.
 *  B3 — en kötü evre elle: kalp vakti gelir gelmez 2,5 sn boşluk → aralık ≤ 4,5 sn.
 *  B4 — akış `TAZE_MS`'ten uzun susarsa (tik yok / bayat tik, nabız koşar) kare YOK;
 *       her karenin `asOf`'u verilmiş bir tikin `meta.ts`'i (uydurma an yok).
 *  B5 — tavanlar aynen: değişen değerde pcs ardışık ≥ 1 sn, equity ≥ 2 sn.
 *  Y  — yük (yazılır): pozisyon başına pcs karesi/dk, kullanıcı başına equity
 *       yayını + memoryCore okuması/dk (600 sn karışık dizi; değişmeyen ve değişen değer).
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
import {
  EQUITY_YAYIN_ARALIGI_MS,
  KALP_MS,
  PNL_YAYIN_ARALIGI_MS,
  TIK_BOSLUGU_PAYI_MS,
  TerminalGozcusu,
} from '../../src/features/sk-terminal/terminal.gozcu';

const yayin = publisher.publish as unknown as jest.Mock;
const T0 = Date.UTC(2025, 5, 2, 12, 0, 0);
const BTC = MARKETS.find((m) => m.id === 'BTC')!;
const IZGARA_MS = 500;
const BOSLUKLAR = [1_000, 1_500, 2_000, 2_500];
const SURE_MS = 120_000;
/** Kabul sınırı: ardışık karelerin `asOf` aralığı en çok 4,6 sn. */
const ASOF_SINIRI = 4_600;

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
/** Bir tik: `now` = işlenme anı; `metaTs` = fiyatın anı (null = meta yok); `nabiz` = yalnız nabız koşar. */
type Tik = { now: number; metaTs: number | null; nabiz?: boolean };

/** Izgara anlarından tik dizisi: `meta.ts` 20–120 ms geride (tohumlu). */
function tikler(anlar: number[], tohum: number): Tik[] {
  const r = rastgele(tohum);
  return anlar.map((now) => ({ now, metaTs: now - (20 + Math.floor(r() * 100)) }));
}

/** 0,5 sn ızgarası; her `n` taban tikten sonra bir `bosluk` (evre `evre` tik kaydırılmış). */
function duzenliBosluk(bosluk: number, n: number, evre: number): number[] {
  const anlar: number[] = [];
  let t = T0 + 1_000;
  let i = 0;
  while (t < T0 + 1_000 + SURE_MS) {
    anlar.push(t);
    t += (i + evre) % n === n - 1 ? bosluk : IZGARA_MS;
    i += 1;
  }
  return anlar;
}

/**
 * Ölçülen dağılıma yakın karışık dizi (143 kare: medyan 0,5 · p95 1,5 · p99 2,0 ·
 * en uzun 2,51 sn; 142 aralığın 27'si > 1 sn): 0,5 sn %76 · 1,0 %5 · 1,5 %13 · 2,0 %4 · 2,5 %2.
 */
function karisik(tohum: number, sure = SURE_MS): number[] {
  const r = rastgele(tohum);
  const anlar: number[] = [];
  let t = T0 + 1_000;
  while (t < T0 + 1_000 + sure) {
    anlar.push(t);
    const x = r();
    t += x < 0.76 ? 500 : x < 0.81 ? 1_000 : x < 0.94 ? 1_500 : x < 0.98 ? 2_000 : 2_500;
  }
  return anlar;
}

async function benzet(dizi: Tik[], o: { degisen?: boolean } = {}) {
  yayin.mockClear();
  const memoryCore = { poolBalances: [{ p1xBalance: new Decimal('2000'), p1xReserved: new Decimal('0') }] };
  const findUnique = jest.fn().mockResolvedValue(memoryCore);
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
  const pos = openPosition({ id: 'pos-s3c', market: BTC, side: 'long', margin: 5, leverage: 10, markPrice: 100, now: T0, keyboardId: 'default' });
  g.ekle({ id: 'pos-s3c', userId: 'u-s3c', status: 'OPEN', ...pozisyondanSatir(pos, BTC, 'ck-s3c') } as never);

  let i = 0;
  for (const t of dizi) {
    if (t.nabiz) {
      g.nabiz(t.now);
      continue;
    }
    await g.tik({ BTC: o.degisen ? 100 + i * 0.05 : 100.2 }, t.metaTs, t.now);
    i += 1;
  }
  const pcs: Kare[] = yayin.mock.calls
    .filter((c) => c[0] === 'pcs:update')
    .map((c) => JSON.parse(c[1] as string))
    .map((e) => ({ now: Date.parse(e.meta.ts), asOf: Date.parse(e.payload.asOf) }));
  return { equity, pcs, okuma: findUnique.mock.calls.length };
}

const asOfAraligi = (k: Kare[]) => Math.max(...k.slice(1).map((x, j) => x.asOf - k[j].asOf));
const istemciYasi = (k: Kare[]) => Math.max(...k.slice(1).map((x, j) => x.now - k[j].asOf));

describe('X165-S3c · kalp fiyat karesi boşluğuna dayanıklı', () => {
  it('K kalp sabiti: 2 sn = TAZE_MS − tik boşluğu payı (3 sn); ölçülen en uzun boşluk payın altında', () => {
    expect(TAZE_MS).toBe(5_000);
    expect(TIK_BOSLUGU_PAYI_MS).toBe(3_000);
    expect(KALP_MS).toBe(TAZE_MS - TIK_BOSLUGU_PAYI_MS);
    expect(KALP_MS).toBe(2_000);
    expect(Math.max(...BOSLUKLAR)).toBeLessThan(TIK_BOSLUGU_PAYI_MS);
    // K1 / K2 tavanları aynen.
    expect(PNL_YAYIN_ARALIGI_MS).toBe(1_000);
    expect(EQUITY_YAYIN_ARALIGI_MS).toBe(2_000);
  });

  const DUZENLI = BOSLUKLAR.flatMap((b) => [1, 2, 3, 4, 5, 6, 7, 8].map((n) => [b, n] as const));

  it.each(DUZENLI)('B1 boşluk %i ms her %i tikte, her evre: asOf aralığı ≤ 4,6 sn, yaş < 5 sn', async (bosluk, n) => {
    for (let evre = 0; evre < n; evre++) {
      const { pcs, equity } = await benzet(tikler(duzenliBosluk(bosluk, n, evre), bosluk * 10 + n * 100 + evre));
      for (const [ad, k] of [['pcs', pcs], ['equity', equity]] as const) {
        expect({ ad, evre, kare: k.length > 10 }).toEqual({ ad, evre, kare: true });
        expect({ ad, evre, aralik: asOfAraligi(k) <= ASOF_SINIRI }).toEqual({ ad, evre, aralik: true });
        expect({ ad, evre, yas: istemciYasi(k) < TAZE_MS }).toEqual({ ad, evre, yas: true });
      }
    }
  });

  const TOHUMLAR = [1, 7, 42, 1337, 20261113];

  it.each(TOHUMLAR)('B2 ölçülen dağılıma yakın karışık dizi (tohum %i): aynı sınır', async (tohum) => {
    const { pcs, equity } = await benzet(tikler(karisik(tohum), tohum));
    for (const k of [pcs, equity]) {
      expect(k.length).toBeGreaterThan(SURE_MS / ASOF_SINIRI);
      expect(asOfAraligi(k)).toBeLessThanOrEqual(ASOF_SINIRI);
      expect(istemciYasi(k)).toBeLessThan(TAZE_MS);
    }
  });

  it('B3 en kötü evre: kalp vakti gelir gelmez 2,5 sn boşluk → aralık = KALP_MS + 2,5 sn ≤ 4,5 sn', async () => {
    // 0'da yayın; 0,5 … 1,5 sn tikleri kalpten önce; 1,5 → 4,0 sn boşluk (kalp vakti 2,0'da geldi, tik yok).
    const bas = T0 + 1_000;
    const anlar = [0, 500, 1_000, 1_500, 4_000, 4_500, 5_000].map((d) => bas + d);
    const dizi = anlar.map((now) => ({ now, metaTs: now }));
    const { pcs, equity } = await benzet(dizi);
    expect(pcs.map((k) => k.asOf - bas)).toEqual([0, 4_000]);
    expect(equity.map((k) => k.asOf - bas)).toEqual([0, 4_000]);
    expect(KALP_MS + 2_500).toBeLessThanOrEqual(4_500);
  });

  it('B4 akış TAZE_MS\'ten uzun susarsa kare yok; her asOf bir tikin meta.ts\'i', async () => {
    const bas = T0 + 1_000;
    const dizi: Tik[] = [];
    for (let d = 0; d <= 3_000; d += 500) dizi.push({ now: bas + d, metaTs: bas + d - 40 });
    // 3,0 → 12,0 sn: tik yok; nabız koşar; araya bayat ve metasız tik.
    for (let d = 3_500; d < 12_000; d += 500) dizi.push({ now: bas + d, metaTs: null, nabiz: true });
    dizi.push({ now: bas + 9_000, metaTs: bas + 9_000 - 6_000 }); // 6 sn eski
    dizi.push({ now: bas + 10_000, metaTs: null });
    for (let d = 12_000; d <= 14_000; d += 500) dizi.push({ now: bas + d, metaTs: bas + d - 40 });
    dizi.sort((a, b) => a.now - b.now);
    const { pcs, equity } = await benzet(dizi);
    const verilen = new Set(dizi.filter((t) => t.metaTs != null).map((t) => t.metaTs));
    for (const k of [pcs, equity]) {
      expect(k.filter((x) => x.now > bas + 3_000 && x.now < bas + 12_000)).toHaveLength(0);
      for (const x of k) expect(verilen.has(x.asOf)).toBe(true);
      // Akış dönünce ilk canlı tikte kalp (son yayından > KALP_MS).
      expect(k.some((x) => x.now === bas + 12_000)).toBe(true);
    }
  });

  it('B5 değişen değerde tavanlar aynen: pcs ardışık ≥ 1 sn, equity ≥ 2 sn', async () => {
    const { pcs, equity } = await benzet(tikler(karisik(99), 99), { degisen: true });
    expect(pcs.length).toBeGreaterThan(60);
    for (let j = 1; j < pcs.length; j++) expect(pcs[j].now - pcs[j - 1].now).toBeGreaterThanOrEqual(PNL_YAYIN_ARALIGI_MS);
    for (let j = 1; j < equity.length; j++) expect(equity[j].now - equity[j - 1].now).toBeGreaterThanOrEqual(EQUITY_YAYIN_ARALIGI_MS);
  });

  it('Y yük: pozisyon başına pcs/dk, kullanıcı başına equity/dk + memoryCore okuması/dk (yazılır)', async () => {
    const dk = 10;
    const satir = async (degisen: boolean) => {
      const { pcs, equity, okuma } = await benzet(tikler(karisik(2026, dk * 60_000), 2026), { degisen });
      return {
        pcsDk: +(pcs.length / dk).toFixed(1),
        equityDk: +(equity.length / dk).toFixed(1),
        okumaDk: +(okuma / dk).toFixed(1),
        pcsEnUzunAsOfMs: asOfAraligi(pcs),
        equityEnUzunAsOfMs: asOfAraligi(equity),
        pcs5snUstu: pcs.slice(1).filter((x, j) => x.now - pcs[j].asOf > TAZE_MS).length,
        equity5snUstu: equity.slice(1).filter((x, j) => x.now - equity[j].asOf > TAZE_MS).length,
      };
    };
    const sabit = await satir(false);
    const oynak = await satir(true);
    // eslint-disable-next-line no-console
    console.log(
      `X165-S3c YÜK (KALP_MS ${KALP_MS} ms · 1 pozisyon / 1 bağlı kullanıcı · ${dk} dk karışık tik dizisi)\n` +
        `  değişmeyen değer: ${JSON.stringify(sabit)}\n  değişen değer:    ${JSON.stringify(oynak)}`,
    );
    // Tavanlar: pcs ≤ 60/dk (≤ 1/sn), equity ≤ 30/dk (≤ 1/2 sn), okuma ≤ 30/dk (deneme kapısı).
    for (const s of [sabit, oynak]) {
      expect(s.pcsDk).toBeLessThanOrEqual(60);
      expect(s.equityDk).toBeLessThanOrEqual(30);
      expect(s.okumaDk).toBeLessThanOrEqual(30);
    }
  });
});
