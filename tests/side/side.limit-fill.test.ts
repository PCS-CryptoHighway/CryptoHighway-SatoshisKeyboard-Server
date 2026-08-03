/**
 * LIMIT DOLUM YÖNÜ — kapı, emrin KALICI SÖZLÜK İŞARETİNE bağlı; zamana DEĞİL.
 *
 * Denetim gerekçesi: dolum yönü emrin DB enum'una değil, o emri AÇAN
 * İSTEMCİNİN niyetine bağlı. V1 istemcisi "Long" için ATTACK yazar, V2
 * istemcisi REINFORCE yazar; ikisi de limitini piyasanın ALTINA koyar. Eski
 * istemci kesim anından SONRA da emir açtığı için `createdAt` tabanlı bir kapı
 * o emirleri V2 sayar ve gerçek teminatla ters yönde doldurur.
 *
 * `Deployment.sideSemantics` kolonu ARTIK GERÇEK (schema.prisma + migration
 * `20260803120000_side_semantics_marker`), worker select'inde seçiliyor ve
 * `X-Side-Semantics: 2` başlığından yazılıyor. Yani V2 dalı ERİŞİLEBİLİR.
 * Bu dosya iki şeyi birden pinler:
 *   • işaretsiz emir (eski istemci) ⇒ HEAD kuralı bit-birebir,
 *   • başlığı gönderen istemcinin emri ⇒ V2 kuralı, uçtan uca (başlık →
 *     kolon değeri → dolum kararı).
 */

import { DeploymentSide } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';

import {
  hydratePubSubOrder,
  orderDictionary,
  shouldFillLimitOrder,
  sideSemanticsFromHeader,
  remapSideForClient,
} from '../../src/features/leverage/sanitize-side';

/** HEAD'deki worker kuralı, birebir kopya — ALTIN DAVRANIŞ. */
const legacyWorkerRule = (side: string, mid: Decimal, limit: Decimal) => {
  const isAttack = side === 'ATTACK';
  return (isAttack && mid.lte(limit)) || (!isAttack && mid.gte(limit));
};

const D = (n: number) => new Decimal(n);
const MIDS = [80, 95, 99, 100, 101, 105, 120];
const LIMIT = D(100);

describe('L1 — işaretsiz emir (bugün sahadaki HER emir) → V1', () => {
  it('kolon yok / null / undefined / "V1" ⇒ V1', () => {
    expect(orderDictionary({} as never)).toBe('V1');
    expect(orderDictionary({ sideSemantics: null })).toBe('V1');
    expect(orderDictionary({ sideSemantics: undefined })).toBe('V1');
    expect(orderDictionary({ sideSemantics: 'V1' })).toBe('V1');
  });

  it('yalnız açık "V2" işareti V2 yapar (tanınmayan değer V1\'e düşer)', () => {
    expect(orderDictionary({ sideSemantics: 'V2' })).toBe('V2');
    expect(orderDictionary({ sideSemantics: 'v2' })).toBe('V1');
    expect(orderDictionary({ sideSemantics: 'whatever' })).toBe('V1');
  });
});

describe('L2 — KABUL KRİTERİ: V1 kuralı HEAD ile bit-birebir aynı', () => {
  for (const side of [DeploymentSide.ATTACK, DeploymentSide.REINFORCE]) {
    it(`${side}: tüm mid değerlerinde eski worker kuralıyla aynı sonuç`, () => {
      for (const m of MIDS) {
        const mid = D(m);
        expect(
          shouldFillLimitOrder({ side, dictionary: 'V1', mid, limit: LIMIT }),
        ).toBe(legacyWorkerRule(side, mid, LIMIT));
      }
    });
  }

  it('worker\'ın bugün çağırdığı hâl (işaretsiz emir) = eski kural', () => {
    for (const side of [DeploymentSide.ATTACK, DeploymentSide.REINFORCE]) {
      for (const m of MIDS) {
        const mid = D(m);
        const order = { side, sideSemantics: undefined };
        expect(
          shouldFillLimitOrder({
            side: order.side,
            dictionary: orderDictionary(order),
            mid,
            limit: LIMIT,
          }),
        ).toBe(legacyWorkerRule(side, mid, LIMIT));
      }
    }
  });

  it('bekleyen emirlerin toplu dolma riski YOK: deploy anında karar değişmiyor', () => {
    // ATTACK, limit 100, piyasa 120 → eski kural doldurmaz; yeni kod da doldurmaz.
    expect(
      shouldFillLimitOrder({ side: DeploymentSide.ATTACK, dictionary: 'V1', mid: D(120), limit: LIMIT }),
    ).toBe(false);
    // REINFORCE, limit 100, piyasa 80 → eski kural doldurmaz; yeni kod da doldurmaz.
    expect(
      shouldFillLimitOrder({ side: DeploymentSide.REINFORCE, dictionary: 'V1', mid: D(80), limit: LIMIT }),
    ).toBe(false);
  });
});

describe('L3 — V2 dalı (ERİŞİLEBİLİR: X-Side-Semantics başlığı ile açılır)', () => {
  it('ATTACK = SHORT ⇒ satım limiti piyasanın ÜSTÜNDE bekler (mid ≥ limit)', () => {
    expect(shouldFillLimitOrder({ side: DeploymentSide.ATTACK, dictionary: 'V2', mid: D(105), limit: LIMIT })).toBe(true);
    expect(shouldFillLimitOrder({ side: DeploymentSide.ATTACK, dictionary: 'V2', mid: D(95), limit: LIMIT })).toBe(false);
  });

  it('REINFORCE = LONG ⇒ alım limiti piyasanın ALTINDA bekler (mid ≤ limit)', () => {
    expect(shouldFillLimitOrder({ side: DeploymentSide.REINFORCE, dictionary: 'V2', mid: D(95), limit: LIMIT })).toBe(true);
    expect(shouldFillLimitOrder({ side: DeploymentSide.REINFORCE, dictionary: 'V2', mid: D(105), limit: LIMIT })).toBe(false);
  });

  it('V2, V1\'in enum-swap\'idir: aynı mid\'de tam ters karar', () => {
    for (const side of [DeploymentSide.ATTACK, DeploymentSide.REINFORCE]) {
      for (const m of [80, 95, 105, 120]) {
        const mid = D(m);
        expect(shouldFillLimitOrder({ side, dictionary: 'V2', mid, limit: LIMIT })).toBe(
          !shouldFillLimitOrder({ side, dictionary: 'V1', mid, limit: LIMIT }),
        );
      }
    }
  });

  it('sınırda (mid == limit) her iki sözlükte de dolar — eski davranış korunur', () => {
    for (const side of [DeploymentSide.ATTACK, DeploymentSide.REINFORCE]) {
      expect(shouldFillLimitOrder({ side, dictionary: 'V1', mid: LIMIT, limit: LIMIT })).toBe(true);
      expect(shouldFillLimitOrder({ side, dictionary: 'V2', mid: LIMIT, limit: LIMIT })).toBe(true);
    }
  });

  it('iki istemcinin "Long" niyeti V2 altında AYNI kurala düşer', () => {
    // V1 istemcisi "Long" ⇒ ATTACK yazar, limitini piyasanın altına koyar.
    expect(shouldFillLimitOrder({ side: DeploymentSide.ATTACK, dictionary: 'V1', mid: D(95), limit: LIMIT })).toBe(true);
    // V2 istemcisi "Long" ⇒ REINFORCE yazar, limitini yine altına koyar.
    expect(shouldFillLimitOrder({ side: DeploymentSide.REINFORCE, dictionary: 'V2', mid: D(95), limit: LIMIT })).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// L4 — BAŞLIK ÇÖZÜMLEMESİ
// ─────────────────────────────────────────────────────────────────────────────
describe('L4 — X-Side-Semantics başlığı', () => {
  it('"2" ⇒ V2 (yeni istemcinin gönderdiği tam değer)', () => {
    expect(sideSemanticsFromHeader('2')).toBe('V2');
  });

  it('gürültüye toleranslı: " 2 ", "v2", "V2"', () => {
    expect(sideSemanticsFromHeader(' 2 ')).toBe('V2');
    expect(sideSemanticsFromHeader('v2')).toBe('V2');
    expect(sideSemanticsFromHeader('V2')).toBe('V2');
  });

  it('başlık YOK / tanınmayan değer ⇒ undefined ⇒ kolon NULL ⇒ V1', () => {
    for (const v of [undefined, null, '', '1', '3', 'yes', 42, {}]) {
      expect(sideSemanticsFromHeader(v)).toBeUndefined();
      expect(orderDictionary({ sideSemantics: sideSemanticsFromHeader(v) })).toBe('V1');
    }
  });

  it('dizi gelirse ilk değer okunur (Node başlık dizisi)', () => {
    expect(sideSemanticsFromHeader(['2'])).toBe('V2');
    expect(sideSemanticsFromHeader(['1', '2'])).toBeUndefined();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// L5 — GERÇEK CONTROLLER: başlık → komut → DB kolonu
//      Servis mock'lanır (DB/Redis'e dokunulmaz); ölçülen şey CONTROLLER'ın
//      komuta ne koyduğudur. Bu dal "erişilemez" olamaz: uç noktanın kendisi.
// ─────────────────────────────────────────────────────────────────────────────
const createOrderMock = jest.fn(async (cmd: unknown) => ({ id: 'ord-1', ...(cmd as object) }));

jest.mock('../../src/features/leverage/deployment/deployment.service', () => ({
  createOrder: (cmd: unknown) => createOrderMock(cmd),
  getOrders: jest.fn(),
  closeOrder: jest.fn(),
  editOrder: jest.fn(),
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { createOrderHandler } = require('../../src/features/leverage/deployment/deployment.controller');

const runCreate = async (headers: Record<string, unknown>) => {
  createOrderMock.mockClear();
  const req = {
    user: { uid: 'user-1' },
    headers,
    body: {
      symbol: 'BTCUSD',
      side: 'REINFORCE', // V2 istemcisinin "Long" butonu (ham enum gönderir)
      type: 'LIMIT',
      mode: 'MARKET',
      price: '100',
      baseEnergy: '50',
    },
  };
  const res = { status: () => res, json: () => res } as never;
  const next = jest.fn();
  await createOrderHandler(req as never, res, next as never);
  expect(next).not.toHaveBeenCalled();
  return createOrderMock.mock.calls[0][0] as Record<string, unknown>;
};

describe('L5 — controller başlığı kalıcı işarete çevirir', () => {
  it('X-Side-Semantics: 2 ⇒ komutta sideSemantics = "V2"', async () => {
    const cmd = await runCreate({ 'x-side-semantics': '2' });
    expect(cmd.sideSemantics).toBe('V2');
  });

  it('başlıksız (ESKİ İSTEMCİ) ⇒ sideSemantics undefined ⇒ kolon NULL ⇒ V1', async () => {
    const cmd = await runCreate({});
    expect(cmd.sideSemantics).toBeUndefined();
    expect(orderDictionary(cmd)).toBe('V1');
  });

  it('tanınmayan başlık değeri ⇒ V1 (belirsizlik güvenli tarafa yuvarlanır)', async () => {
    const cmd = await runCreate({ 'x-side-semantics': '99' });
    expect(cmd.sideSemantics).toBeUndefined();
    expect(orderDictionary(cmd)).toBe('V1');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// L6 — KABUL KRİTERİ (2): yeni istemci + yeni backend, uçtan uca
//      "Long limiti piyasanın ALTINA konur ve ANINDA DOLMAZ."
//      Zincir: başlık → komut → DB satırı → worker → dolum kararı.
// ─────────────────────────────────────────────────────────────────────────────
describe('L6 — uçtan uca: yeni istemcinin Long limiti beklemeye devam eder', () => {
  /** Worker'ın gerçek çağrı şekli (deployment.worker.pollPrices). */
  const workerWouldFill = (row: Record<string, unknown>, mid: Decimal) =>
    shouldFillLimitOrder({
      side: row.side,
      dictionary: orderDictionary(row),
      mid,
      limit: new Decimal(row.price as string),
    });

  it('YENİ istemci: Long @ 95, piyasa 100 ⇒ DOLMAZ (delik 1 burada kapanır)', async () => {
    const cmd = await runCreate({ 'x-side-semantics': '2' });
    // Yeni istemcinin "Long"u = REINFORCE, limit piyasanın ALTINDA.
    const row = { ...cmd, side: DeploymentSide.REINFORCE, price: '95', sideSemantics: 'V2' };
    expect(orderDictionary(row)).toBe('V2');
    expect(workerWouldFill(row, D(100))).toBe(false); // ANINDA DOLMAZ
    expect(workerWouldFill(row, D(95))).toBe(true); // fiyat limite inince dolar
    expect(workerWouldFill(row, D(90))).toBe(true);
  });

  it('İŞARET OLMASAYDI aynı emir ANINDA dolardı — kapının değerinin kanıtı', () => {
    const unmarked = { side: DeploymentSide.REINFORCE, price: '95' };
    expect(orderDictionary(unmarked)).toBe('V1');
    expect(workerWouldFill(unmarked, D(100))).toBe(true); // ← düzeltilmemiş hâl
  });

  it('YENİ istemci: Short @ 105, piyasa 100 ⇒ DOLMAZ, 105\'e çıkınca dolar', async () => {
    const cmd = await runCreate({ 'x-side-semantics': '2' });
    const row = { ...cmd, side: DeploymentSide.ATTACK, price: '105', sideSemantics: 'V2' };
    expect(workerWouldFill(row, D(100))).toBe(false);
    expect(workerWouldFill(row, D(105))).toBe(true);
  });

  it('KABUL KRİTERİ (1): ESKİ istemcinin emri HEAD kuralıyla birebir', async () => {
    const cmd = await runCreate({}); // başlık yok
    for (const side of [DeploymentSide.ATTACK, DeploymentSide.REINFORCE]) {
      for (const m of MIDS) {
        const row = { ...cmd, side, price: '100' };
        expect(workerWouldFill(row, D(m))).toBe(legacyWorkerRule(side, D(m), LIMIT));
      }
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// L7 — PUB/SUB YOLU: taze emir worker restart'ı beklemeden DOĞRU değerlendirilir
//      Kök neden: `orders:change` payload'ı yayın sınırında DONMUŞ tel
//      kelimesine çevriliyor ("LONG"/"SHORT"). Ham hâliyle cache'e konursa
//      `side === 'ATTACK'` HİÇ tutmaz ⇒ eski istemcinin Long limiti bile
//      anında dolardı.
// ─────────────────────────────────────────────────────────────────────────────
describe('L7 — orders:change payload\'ı DB satırına eşitlenir', () => {
  const throughRedis = (row: Record<string, unknown>) =>
    JSON.parse(JSON.stringify(remapSideForClient(row)));

  const dbRow = (side: DeploymentSide, sideSemantics?: string) => ({
    id: 'o1',
    symbol: 'btcusd',
    side,
    type: 'LIMIT',
    status: 'PENDING',
    price: '95',
    ...(sideSemantics ? { sideSemantics } : {}),
  });

  it('yayın sınırı `side`i gerçekten bozuyor (kök nedenin kanıtı)', () => {
    expect(throughRedis(dbRow(DeploymentSide.ATTACK)).side).toBe('LONG');
    expect(throughRedis(dbRow(DeploymentSide.REINFORCE)).side).toBe('SHORT');
  });

  it('hydratePubSubOrder DB enum\'unu geri getirir + sembolü normalize eder', () => {
    for (const side of [DeploymentSide.ATTACK, DeploymentSide.REINFORCE]) {
      const hydrated = hydratePubSubOrder(throughRedis(dbRow(side)));
      expect(hydrated.side).toBe(side);
      expect(hydrated.symbol).toBe('BTCUSD');
    }
  });

  it('sözlük işareti tel üzerinden SAĞ SALİM geçer (restart beklenmez)', () => {
    const hydrated = hydratePubSubOrder(throughRedis(dbRow(DeploymentSide.REINFORCE, 'V2')));
    expect(orderDictionary(hydrated)).toBe('V2');
  });

  it('ESKİ istemcinin Long limiti (ATTACK @ 95, piyasa 100) artık ANINDA DOLMAZ', () => {
    const raw = throughRedis(dbRow(DeploymentSide.ATTACK));
    // Ham payload (düzeltilmemiş hâl): side "LONG" ⇒ isAttack false ⇒ mid≥limit ⇒ dolar
    expect(
      shouldFillLimitOrder({ side: raw.side, dictionary: 'V1', mid: D(100), limit: D(95) }),
    ).toBe(true);
    // Hidratlanmış payload = DB'den yüklenen hâl ⇒ ATTACK ⇒ mid≤limit ⇒ beklemeye devam
    const hydrated = hydratePubSubOrder(raw);
    expect(
      shouldFillLimitOrder({
        side: hydrated.side,
        dictionary: orderDictionary(hydrated),
        mid: D(100),
        limit: D(95),
      }),
    ).toBe(false);
  });

  it('pub/sub yolu ile DB yolu AYNI kararı verir (restart bağımlılığı biter)', () => {
    for (const side of [DeploymentSide.ATTACK, DeploymentSide.REINFORCE]) {
      for (const semantics of [undefined, 'V2']) {
        const fromDb = dbRow(side, semantics);
        const fromPubSub = hydratePubSubOrder(throughRedis(fromDb));
        for (const m of MIDS) {
          const decide = (r: Record<string, unknown>) =>
            shouldFillLimitOrder({
              side: r.side,
              dictionary: orderDictionary(r),
              mid: D(m),
              limit: D(95),
            });
          expect(decide(fromPubSub)).toBe(decide(fromDb));
        }
      }
    }
  });
});
