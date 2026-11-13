/**
 * X165-S3 · KARAR 153 Ek 2 (i) — gözcü «kalp atışı»
 *
 * Canlı karede bulunan kusur: WS bağlı, akış canlı, PnL 2 hanede değişmiyor →
 * yayın yok (K1 «yalnız değişince») → istemcide `now − asOf` 5 sn'yi aşıyor ve
 * CANLI satır «son görülen» yazıp soluyor. Kural: `asOf` değerin DOĞRU olduğu
 * son tik anıdır; tik canlıyken değişmeyen değer en geç `KALP_MS`de yeni `asOf`
 * ile yeniden yayınlanır. Tik bayatsa kalp yok (KARAR 97).
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  K0 — `KALP_MS < TAZE_MS` (istemci eşiği); 2 sn (S3c; S3'te 4 sn); ≥ PnL alt aralığı.
 *  K1 — değişmeyen değer + canlı tik (1/sn, 13 sn) → 0·2·4·…·12 sn'de yayın;
 *       `pcs` aynı, `asOf` her yayında ilerler; ardışık yaş ≤ KALP_MS.
 *  K2 — bayat tik (6 sn eski / meta yok) → kalp yok; nabız da yayınlamaz.
 *  K3 — sel sınırı: 5 tik/sn değişmeyen değer 12 sn → ≤ 1/KALP_MS; değişende
 *       ≤ 1/sn bozulmaz; değişim kalbi sıfırlar (değişimden KALP_MS sonra).
 *  K4 — equity (gerçek `publishProjected`): değişmeyen projected canlı tikte
 *       ≥ 1/KALP_MS yeni `asOf` ile; değişende ≤ 1/2 sn; bayat tikte 0.
 *  K5 — worker çağrısı (`kalp` yok) aynen: aynı projected hiç tekrar yok.
 *  K6 — S2 tek toplam bozulmaz: karışık kullanıcıda SK_1 kalp kareleri yeni
 *       birleşik kare doğurmaz (kısmi 0, asOf yok); yalnız-SK_1 kullanıcıya
 *       kalp kareleri yeni `asOf` ile geçer.
 *  Y1 — yük: 100 izlenen pozisyon, 60 sn, 1 tik/sn → saniyede yayın sayısı
 *       (değişmeyen ≈ 100/KALP_MS = 50/sn, değişen ≤ 100/sn) + tik başına süre (yazılır).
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
import { publishProjected, EQUITY_UPDATE_CHANNEL } from '../../src/features/leverage/activeMission/equity.projected';
import { MARKETS } from '../../src/features/sk-cekirdek/sk.config';
import { openPosition } from '../../src/features/sk-piyasa/perps.rules';
import { pozisyondanSatir } from '../../src/features/sk-terminal/terminal.adapter';
import { TAZE_MS } from '../../src/features/sk-terminal/terminal.fiyat';
import {
  EQUITY_YAYIN_ARALIGI_MS,
  KALP_MS,
  PNL_YAYIN_ARALIGI_MS,
  TerminalGozcusu,
} from '../../src/features/sk-terminal/terminal.gozcu';
import { EquityBirlestirici, type EquityKaresi, type EquityTuru } from '../../src/sockets/equityBirlestir';

const yayin = publisher.publish as unknown as jest.Mock;
type Zarf = { payload: Record<string, string>; meta: { ts: string } };
const kanal = (k: string): Zarf[] =>
  yayin.mock.calls.filter((c) => c[0] === k).map((c) => JSON.parse(c[1] as string) as Zarf);
const pnlYayinlari = () => kanal('pcs:update');

const T0 = Date.UTC(2025, 5, 2, 12, 0, 0);
const BTC = MARKETS.find((m) => m.id === 'BTC')!;

function satir(id: string, side: 'long' | 'short' = 'long', userId = 'u-s3') {
  const pos = openPosition({ id, market: BTC, side, margin: 10, leverage: 10, markPrice: 100, now: T0, keyboardId: 'default' });
  return { id, userId, status: 'OPEN', ...pozisyondanSatir(pos, BTC, `ck-${id}`) };
}

/** Gözcü; equity yayını GERÇEK `publishProjected` ile, yalnız prisma sahte (bakiye sabit). */
function gozcu() {
  const memoryCore = { poolBalances: [{ p1xBalance: new Decimal('2000'), p1xReserved: new Decimal('0') }] };
  const prisma = { memoryCore: { findUnique: jest.fn().mockResolvedValue(memoryCore) } };
  const proj = jest.fn((_deps: unknown, uid: string, parcalar: Parameters<typeof publishProjected>[2], s: Parameters<typeof publishProjected>[3]) =>
    publishProjected({ prisma, publisher }, uid, parcalar, s),
  );
  const g = new TerminalGozcusu(
    jest.fn().mockResolvedValue(false),
    jest.fn().mockResolvedValue(0),
    jest.fn().mockResolvedValue(0),
    () => true,
    proj as unknown as typeof publishProjected,
  );
  return { g, proj };
}

const anlar = (e: Zarf[]) => e.map((x) => Date.parse(x.meta.ts));
const araliklar = (a: number[]) => a.slice(1).map((t, i) => t - a[i]);

beforeEach(() => yayin.mockClear());

describe('X165-S3 · gözcü kalp atışı (pcs:update)', () => {
  it('K0 KALP_MS istemci eşiğinin (TAZE_MS) altında, PnL alt aralığının üstünde', () => {
    expect(KALP_MS).toBeLessThan(TAZE_MS);
    expect(KALP_MS).toBe(2_000); // S3c: 4 sn + 2,5 sn tik boşluğu canlıda 6,52 sn verdi
    expect(TAZE_MS).toBe(5_000);
    expect(KALP_MS).toBeGreaterThanOrEqual(PNL_YAYIN_ARALIGI_MS);
  });

  it('K1 değişmeyen değer + canlı tik → en geç KALP_MS\'de aynı pcs, ilerleyen asOf', async () => {
    const { g } = gozcu();
    g.ekle(satir('pos-k1'));
    const bas = T0 + 1_000;
    for (let i = 0; i <= 13; i++) {
      const now = bas + i * 1_000;
      await g.tik({ BTC: 100.2 }, now - 150, now);
    }
    const e = pnlYayinlari();
    expect(anlar(e).map((t) => t - bas)).toEqual([0, 2_000, 4_000, 6_000, 8_000, 10_000, 12_000]);
    expect(new Set(e.map((x) => x.payload.pcs)).size).toBe(1);
    const asOflar = e.map((x) => Date.parse(x.payload.asOf));
    for (let k = 1; k < asOflar.length; k++) expect(asOflar[k]).toBeGreaterThan(asOflar[k - 1]);
    for (const d of araliklar(asOflar)) expect(d).toBeLessThanOrEqual(KALP_MS);
    // asOf = tikin anı (now değil), kalpte de.
    expect(e[1].payload.asOf).toBe(new Date(bas + 2_000 - 150).toISOString());
  });

  it('K2 bayat tik → kalp yok (yaş istemcide büyür)', async () => {
    const { g, proj } = gozcu();
    g.ekle(satir('pos-k2'));
    const bas = T0 + 1_000;
    await g.tik({ BTC: 100.2 }, bas, bas);
    expect(pnlYayinlari()).toHaveLength(1);
    yayin.mockClear();
    proj.mockClear();
    for (let i = 1; i <= 15; i++) {
      const now = bas + i * 1_000;
      await g.tik({ BTC: 100.2 }, i % 2 ? now - 6_000 : null, now); // 6 sn eski / meta yok
      g.nabiz(now);
    }
    expect(pnlYayinlari()).toHaveLength(0);
    expect(kanal(EQUITY_UPDATE_CHANNEL)).toHaveLength(0);
    expect(proj).not.toHaveBeenCalled();
    // Akış dönünce ilk canlı tikte (son yayından > KALP_MS) kalp hemen gelir.
    await g.tik({ BTC: 100.2 }, bas + 16_000, bas + 16_000);
    expect(pnlYayinlari()).toHaveLength(1);
  });

  it('K3 sel sınırı: değişmeyen ≤ 1/4 sn, değişen ≤ 1/sn; değişim kalbi sıfırlar', async () => {
    const { g } = gozcu();
    g.ekle(satir('pos-sabit'));
    g.ekle(satir('pos-oynak', 'short', 'u-oynak'));
    const bas = T0 + 1_000;
    for (let i = 0; i < 60; i++) {
      const now = bas + i * 200; // 5 tik/sn, 12 sn
      await g.tik({ BTC: 100.2 }, now - 20, now);
    }
    const sabit = anlar(pnlYayinlari().filter((x) => x.payload.positionId === 'pos-sabit'));
    expect(sabit.length).toBeLessThanOrEqual(Math.ceil(12_000 / KALP_MS) + 1);
    for (const d of araliklar(sabit)) expect(d).toBeGreaterThanOrEqual(KALP_MS);

    yayin.mockClear();
    const { g: g2 } = gozcu();
    g2.ekle(satir('pos-oynak2'));
    for (let i = 0; i < 60; i++) {
      const now = bas + i * 200;
      await g2.tik({ BTC: 100 + i * 0.37 }, now - 20, now);
    }
    const oynak = anlar(pnlYayinlari());
    expect(oynak.length).toBe(12);
    for (const d of araliklar(oynak)) expect(d).toBeGreaterThanOrEqual(PNL_YAYIN_ARALIGI_MS);

    // Değişim kalbi sıfırlar: 0'da yayın, 1,4 sn'de değişim → yayın, sonra sabit → 3,4 · 5,4 sn'de kalp
    // (sıfırlanmasa 2 · 4 sn'de olurdu).
    yayin.mockClear();
    const { g: g3 } = gozcu();
    g3.ekle(satir('pos-sifir'));
    for (let i = 0; i <= 30; i++) {
      const now = bas + i * 200;
      await g3.tik({ BTC: i < 7 ? 100.2 : 100.9 }, now, now);
    }
    expect(anlar(pnlYayinlari()).map((t) => t - bas)).toEqual([0, 1_400, 3_400, 5_400]);
  });
});

describe('X165-S3 · equity kalp atışı (gerçek publishProjected)', () => {
  it('K4 değişmeyen projected ≥ 1/KALP_MS yeni asOf ile; değişen ≤ 1/2 sn; bayatta 0', async () => {
    const { g } = gozcu();
    g.ekle(satir('pos-e1'));
    const bas = T0 + 1_000;
    for (let i = 0; i <= 13; i++) {
      const now = bas + i * 1_000;
      await g.tik({ BTC: 100.2 }, now - 100, now);
    }
    const e = kanal(EQUITY_UPDATE_CHANNEL);
    expect(e.map((x) => Date.parse(x.payload.asOf) - bas)).toEqual([-100, 1_900, 3_900, 5_900, 7_900, 9_900, 11_900]);
    for (const d of araliklar(e.map((x) => Date.parse(x.payload.asOf)))) expect(d).toBeLessThanOrEqual(KALP_MS);
    expect(new Set(e.map((x) => x.payload.projectedP1x)).size).toBe(1);
    expect(e.every((x) => x.payload.rulesVersion === 'SK_1')).toBe(true);
    // ilk ve son kalp arası asOf ilerler
    expect(Date.parse(e[e.length - 1].payload.asOf)).toBeGreaterThan(Date.parse(e[0].payload.asOf));

    yayin.mockClear();
    const { g: g2 } = gozcu();
    g2.ekle(satir('pos-e2', 'long', 'u-e2'));
    for (let i = 0; i < 50; i++) {
      const now = bas + i * 200; // 10 sn, her tik farklı
      await g2.tik({ BTC: 100 + i * 0.37 }, now - 20, now);
    }
    // equity zarfının meta.ts'i duvar saatidir (publishProjected); gözcü saati asOf'ta.
    const oynak = kanal(EQUITY_UPDATE_CHANNEL).map((x) => Date.parse(x.payload.asOf));
    expect(oynak.length).toBe(5);
    for (const d of araliklar(oynak)) expect(d).toBeGreaterThanOrEqual(EQUITY_YAYIN_ARALIGI_MS);

    yayin.mockClear();
    for (let i = 1; i <= 10; i++) {
      const now = bas + 20_000 + i * 1_000;
      await g.tik({ BTC: 100.2 }, now - 6_000, now);
    }
    expect(kanal(EQUITY_UPDATE_CHANNEL)).toHaveLength(0);
  });

  it('K5 worker çağrısı (kalp yok) aynen: aynı projected saatlerce tekrar yok', async () => {
    const prisma = {
      memoryCore: { findUnique: jest.fn().mockResolvedValue({ poolBalances: [{ p1xBalance: new Decimal('100'), p1xReserved: new Decimal('0') }] }) },
    };
    const pub = { publish: jest.fn().mockResolvedValue(1) };
    const parca = [{ marginP1x: new Decimal(10), pnlP1x: new Decimal(1) }];
    const sonYayin = new Map<string, string>();
    for (let i = 0; i < 5; i++) await publishProjected({ prisma, publisher: pub }, 'u-w', parca, { source: 'position-worker', sonYayin });
    expect(pub.publish).toHaveBeenCalledTimes(1);

    // Kalp verilirse: aralık dolmadan tekrar yok, dolunca tekrar.
    const sonAn = new Map<string, number>();
    const s = (simdi: number) => ({ source: 'terminal-gozcu', sonYayin: new Map([['u-k', '111.00']]), kalp: { sonAn, ms: KALP_MS, simdi } });
    const sy = new Map<string, string>();
    const kalpli = (simdi: number) => publishProjected({ prisma, publisher: pub }, 'u-k', parca, { ...s(simdi), sonYayin: sy });
    expect(await kalpli(0)).not.toBeNull();
    expect(await kalpli(KALP_MS - 1)).toBeNull();
    expect(await kalpli(KALP_MS)).not.toBeNull();
    expect(sonAn.get('u-k')).toBe(KALP_MS);
  });
});

describe('X165-S3 · S2 tek toplam bozulmaz', () => {
  const kare = (uid: string, tur: EquityTuru, pnl: string, asOf?: string): EquityKaresi => ({
    userId: uid,
    balanceP1x: '2000.00',
    reservedP1x: '0.00',
    baseEnergy: '1000.00',
    pendingCraftP1x: pnl,
    projectedP1x: (3000 + Number(pnl)).toFixed(2),
    ...(tur === 'SK_1' ? { asOf, rulesVersion: 'SK_1' } : {}),
  });

  it('K6 karışık kullanıcıda kalp karesi yeni birleşik kare doğurmaz; yalnız-SK_1 kullanıcıya geçer', async () => {
    const giden: EquityKaresi[] = [];
    const turler: Record<string, EquityTuru[]> = { karma: ['CH_13', 'SK_1'], sk: ['SK_1'] };
    let saat = T0;
    const b = new EquityBirlestirici(
      async (uid) => new Set(turler[uid]),
      (_u, p) => giden.push(p),
      () => undefined,
      () => saat,
    );
    await b.kare(kare('karma', 'CH_13', '5.00'));
    await b.kare(kare('karma', 'SK_1', '2.00', new Date(T0).toISOString()));
    expect(giden).toHaveLength(1);
    expect(giden[0]).toMatchObject({ baseEnergy: '2000.00', pendingCraftP1x: '7.00', projectedP1x: '4007.00' });
    expect(giden[0]).not.toHaveProperty('asOf');
    for (let i = 1; i <= 5; i++) {
      saat = T0 + i * KALP_MS;
      await b.kare(kare('karma', 'SK_1', '2.00', new Date(saat).toISOString()));
    }
    expect(giden).toHaveLength(1); // kalp: değer aynı → birleşik kare aynı → yollanmaz; kısmi 0

    await b.kare(kare('sk', 'SK_1', '3.00', new Date(T0).toISOString()));
    await b.kare(kare('sk', 'SK_1', '3.00', new Date(T0 + KALP_MS).toISOString()));
    const sk = giden.filter((k) => k.userId === 'sk');
    expect(sk.map((k) => k.asOf)).toEqual([new Date(T0).toISOString(), new Date(T0 + KALP_MS).toISOString()]);
  });
});

describe('X165-S3 · yük ölçümü (100 izlenen pozisyon)', () => {
  it('Y1 saniyede yayın sayısı + tik başına süre', async () => {
    const olc = async (degisen: boolean) => {
      yayin.mockClear();
      const { g } = gozcu();
      for (let p = 0; p < 100; p++) g.ekle(satir(`pos-y${p}`, p % 2 ? 'short' : 'long', `u-y${p % 25}`));
      const bas = T0 + 1_000;
      const sure: number[] = [];
      for (let i = 0; i < 60; i++) {
        const now = bas + i * 1_000;
        const t = process.hrtime.bigint();
        await g.tik({ BTC: degisen ? 100 + i * 0.05 : 100.2 }, now - 50, now); // ≤ %3: tetik/likidasyon yok
        sure.push(Number(process.hrtime.bigint() - t) / 1e6);
      }
      sure.sort((a, b) => a - b);
      return {
        pcsPerSn: pnlYayinlari().length / 60,
        equityPerSn: kanal(EQUITY_UPDATE_CHANNEL).length / 60,
        tikMedyanMs: Number(sure[30].toFixed(2)),
        tikP95Ms: Number(sure[56].toFixed(2)),
      };
    };
    const sabit = await olc(false);
    const oynak = await olc(true);
    // eslint-disable-next-line no-console
    console.log(`X165-S3 YÜK 100 poz / 25 kullanıcı · 60 sn · 1 tik/sn\n  sabit:  ${JSON.stringify(sabit)}\n  oynak:  ${JSON.stringify(oynak)}`);
    expect(sabit.pcsPerSn).toBeLessThanOrEqual(100 / (KALP_MS / 1_000) + 100 / 60);
    expect(sabit.pcsPerSn).toBeGreaterThanOrEqual(100 / (KALP_MS / 1_000) - 1);
    expect(oynak.pcsPerSn).toBeLessThanOrEqual(100);
    expect(oynak.pcsPerSn).toBeGreaterThan(sabit.pcsPerSn);
    expect(sabit.equityPerSn).toBeLessThanOrEqual(25 / (KALP_MS / 1_000) + 25 / 60);
    expect(oynak.equityPerSn).toBeLessThanOrEqual(25 / (EQUITY_YAYIN_ARALIGI_MS / 1_000));
  });
});
