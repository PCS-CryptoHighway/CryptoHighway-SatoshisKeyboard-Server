/**
 * SİNYAL BORUSU — oyuncunun kaydırdığı yüzdeler sunucuya ULAŞIR (2026-09-10)
 *
 * ═══ KUSUR NEYDİ (cuzdan-havuz ①, SESSİZ KAYIP) ═══════════════════════
 * iOS `ApplySignalSheet` varlık başına yüzde kaydırıcısı verip "Total must be
 * 100%" kapısı koyuyordu; `SignalService.executeSignal` isteği GÖVDESİZ atıyor,
 * sunucu `executeSignal(userId)` sinyalin varsayılan yüzdeleriyle pozisyon
 * açıyordu. Oyuncunun kararı cihazda ölüyordu. Defter bunu "KAPANMADI — yüzey
 * engeli" diye dürüstçe yazmıştı; sunucu ucu bu turda bağlandı.
 *
 * ═══ YASALAR ═══════════════════════════════════════════════════════════
 *  YASA-1 SAF: `uygulaOyuncuDagitimi` döngü yüzdelerini oyuncununkiyle EZER;
 *         anılmayan sembol %0; bilinmeyen sembol / tekrar / toplam≠100 → 400
 *         (kendi hata koduyla). Boş dağıtım = döngü yüzdeleri birebir.
 *  YASA-2 DB: `computeTargetForUser` dağıtımla hedef marjı DEĞİŞTİRİR
 *         (9000 kullanılabilir, BTC/ETH 50-50 → 4500/4500; oyuncu 80-20 →
 *         7200/1800). Kontrol: dağıtımsız çağrı eski sayıyı verir.
 *  YASA-3 KAPI: `executeSignalHandler` gövdeyi ŞEMADAN geçirip servise verir;
 *         bozuk gövde 400 ile DÜŞER ve servis ÇAĞRILMAZ; gövdesiz istek
 *         null dağıtımla geçer (eski davranış).
 *  YASA-4 ŞEMA: biçim sınırı — yüzde 0..100, en çok 20 satır, sembol boş olamaz.
 *
 * Mutasyon kanıtı: tools/plan/kanit/sinyal-borusu-mutasyon-2026-09-10.txt
 */
import prisma from '../../src/core/config/db';
import {
  computeTargetForUser,
  uygulaOyuncuDagitimi,
  type OyuncuDagitimi,
} from '../../src/features/mission/mission.cycle.service';
import { executeSignalRequestSchema } from '../../src/features/mission/mission.schema';
import { HttpError } from '../../src/core/types/error';

jest.mock('../../src/features/mission/mission.service', () => {
  const gercek = jest.requireActual('../../src/features/mission/mission.service');
  return { ...gercek, executeSignal: jest.fn(async () => ({ applied: true })) };
});
// eslint-disable-next-line @typescript-eslint/no-var-requires
const servis = require('../../src/features/mission/mission.service') as { executeSignal: jest.Mock };
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { executeSignalHandler } = require('../../src/features/mission/mission.controller');

const BASE = [
  { symbol: 'BTC', percentage: 50 },
  { symbol: 'ETH', percentage: 50 },
];

const kod = (fn: () => unknown): string | undefined => {
  try {
    fn();
  } catch (e) {
    return (e as HttpError).code;
  }
  return undefined;
};

describe('YASA-1 · uygulaOyuncuDagitimi (saf)', () => {
  it('🔴 VAKUM KORUMASI: boş/undefined dağıtım döngü yüzdelerini BİREBİR bırakır', () => {
    expect(uygulaOyuncuDagitimi(BASE, undefined)).toEqual(BASE);
    expect(uygulaOyuncuDagitimi(BASE, null)).toEqual(BASE);
    expect(uygulaOyuncuDagitimi(BASE, [])).toEqual(BASE);
  });

  it('oyuncu yüzdesi döngü yüzdesini EZER; anılmayan sembol %0', () => {
    const r = uygulaOyuncuDagitimi(BASE, [{ symbol: 'btc', percentage: 100 }]);
    expect(r).toEqual([
      { symbol: 'BTC', percentage: 100 },
      { symbol: 'ETH', percentage: 0 },
    ]);
  });

  it('🔴 ÖLÇEK: döngü `BTCUSD` saklar, istemci `BTC` yollar — ikisi AYNI varlıktır', () => {
    // `getCurrentSignal` ham sembolü döner, döngü `normalizeTradingSymbol` ile
    // saklar. Ölçek eşitlenmezse HER gerçek istek "bilinmeyen sembol" ile düşerdi.
    const dongu = [{ symbol: 'BTCUSD', percentage: 50 }, { symbol: 'ETHUSD', percentage: 50 }];
    const r = uygulaOyuncuDagitimi(dongu, [{ symbol: 'btc', percentage: 30 }, { symbol: 'ETH', percentage: 70 }]);
    expect(r).toEqual([{ symbol: 'BTCUSD', percentage: 30 }, { symbol: 'ETHUSD', percentage: 70 }]);
  });

  it('bilinmeyen sembol → ALLOCATION_SYMBOL_UNKNOWN', () => {
    expect(kod(() => uygulaOyuncuDagitimi(BASE, [{ symbol: 'SOL', percentage: 100 }])))
      .toBe('ALLOCATION_SYMBOL_UNKNOWN');
  });

  it('aynı sembol iki kez → ALLOCATION_DUPLICATE', () => {
    expect(kod(() => uygulaOyuncuDagitimi(BASE, [
      { symbol: 'BTC', percentage: 50 }, { symbol: 'btc', percentage: 50 },
    ]))).toBe('ALLOCATION_DUPLICATE');
  });

  it('toplam 100 değilse → ALLOCATION_TOTAL_NOT_100 (±0.5 tolerans)', () => {
    expect(kod(() => uygulaOyuncuDagitimi(BASE, [{ symbol: 'BTC', percentage: 60 }, { symbol: 'ETH', percentage: 30 }])))
      .toBe('ALLOCATION_TOTAL_NOT_100');
    expect(kod(() => uygulaOyuncuDagitimi(BASE, [{ symbol: 'BTC', percentage: 60.3 }, { symbol: 'ETH', percentage: 40 }])))
      .toBeUndefined();
  });
});

describe('YASA-2 · computeTargetForUser dağıtımı hedefe taşır (DB)', () => {
  let USER = '';
  beforeAll(async () => {
    USER = `sb${Date.now()}`.slice(0, 20);
    await prisma.user.create({
      data: {
        id: USER, username: USER.toLowerCase(), email: `${USER.toLowerCase()}@cryptohighway.com`,
        name: USER, identities: {}, provider: 'password', platform: 'IOS',
        isVerified: true, status: 'ACTIVE',
      },
    });
    const core = await prisma.memoryCore.create({ data: { userId: USER, p1xBalance: 0, strategyMode: 'BARBELL' } });
    await prisma.memoryCorePoolBalance.createMany({
      data: [
        { memoryCoreId: core.id, pool: 'MAIN', p1xBalance: 9000, p1xReserved: 0 },
        { memoryCoreId: core.id, pool: 'MARKET', p1xBalance: 1000, p1xReserved: 0 },
      ],
    });
  }, 60000);
  afterAll(async () => {
    await prisma.memoryCore.deleteMany({ where: { userId: USER } });
    await prisma.user.deleteMany({ where: { id: USER } });
    await prisma.$disconnect();
  });

  const cycle = { assets: BASE } as unknown as Parameters<typeof computeTargetForUser>[1];

  it('🔴 KONTROL: dağıtımsız çağrı eski sayıyı verir (BARBELL %90 → 9000, 50-50 → 4500/4500)', async () => {
    const c = await computeTargetForUser(USER, cycle);
    expect(c.usableBalance).toBe(9000);
    expect(c.targetMargins.get('BTC')).toBe(4500);
    expect(c.targetMargins.get('ETH')).toBe(4500);
  }, 60000);

  it('oyuncu 80-20 → 7200/1800; tek varlık 100 → ötekine hedef YOK', async () => {
    const d: OyuncuDagitimi = [{ symbol: 'BTC', percentage: 80 }, { symbol: 'ETH', percentage: 20 }];
    const c = await computeTargetForUser(USER, cycle, d);
    expect(c.targetMargins.get('BTC')).toBe(7200);
    expect(c.targetMargins.get('ETH')).toBe(1800);
    const tek = await computeTargetForUser(USER, cycle, [{ symbol: 'ETH', percentage: 100 }]);
    expect(tek.targetMargins.get('ETH')).toBe(9000);
    expect(tek.targetMargins.has('BTC')).toBe(false);
  }, 60000);
});

describe('YASA-3 · executeSignalHandler gövdeyi şemadan geçirip servise verir', () => {
  const res = () => {
    const r: { statusCode?: number; body?: unknown; status: (c: number) => typeof r; json: (b: unknown) => typeof r } = {
      status(c: number) { r.statusCode = c; return r; },
      json(b: unknown) { r.body = b; return r; },
    };
    return r;
  };
  beforeEach(() => servis.executeSignal.mockClear());

  it('gövdeli istek → servise (uid, allocations) gider', async () => {
    const next = jest.fn();
    const req = { user: { uid: 'u1' }, body: { allocations: [{ symbol: 'BTC', percentage: 80 }, { symbol: 'ETH', percentage: 20 }] } };
    await executeSignalHandler(req, res(), next);
    expect(next).not.toHaveBeenCalled();
    expect(servis.executeSignal).toHaveBeenCalledWith('u1', [
      { symbol: 'BTC', percentage: 80 }, { symbol: 'ETH', percentage: 20 },
    ]);
  });

  it('gövdesiz istek → null dağıtım (eski davranış birebir)', async () => {
    const next = jest.fn();
    await executeSignalHandler({ user: { uid: 'u2' }, body: undefined }, res(), next);
    expect(next).not.toHaveBeenCalled();
    expect(servis.executeSignal).toHaveBeenCalledWith('u2', null);
  });

  it('🔴 bozuk gövde (yüzde 120) → next(400) ve servis ÇAĞRILMAZ', async () => {
    const next = jest.fn();
    await executeSignalHandler({ user: { uid: 'u3' }, body: { allocations: [{ symbol: 'BTC', percentage: 120 }] } }, res(), next);
    expect(servis.executeSignal).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledTimes(1);
    const err = next.mock.calls[0][0];
    expect(err?.name === 'ZodError' || err?.status === 400 || err?.statusCode === 400).toBe(true);
  });
});

describe('YASA-4 · şema biçim sınırı', () => {
  it('yüzde 0..100, en çok 20 satır, sembol boş olamaz; gövde isteğe bağlı', () => {
    expect(executeSignalRequestSchema.safeParse({ body: undefined }).success).toBe(true);
    expect(executeSignalRequestSchema.safeParse({ body: {} }).success).toBe(true);
    expect(executeSignalRequestSchema.safeParse({ body: { allocations: [] } }).success).toBe(false);
    expect(executeSignalRequestSchema.safeParse({ body: { allocations: [{ symbol: '', percentage: 10 }] } }).success).toBe(false);
    expect(executeSignalRequestSchema.safeParse({ body: { allocations: [{ symbol: 'BTC', percentage: -1 }] } }).success).toBe(false);
    expect(executeSignalRequestSchema.safeParse({
      body: { allocations: Array.from({ length: 21 }, (_, i) => ({ symbol: `S${i}`, percentage: 1 })) },
    }).success).toBe(false);
  });
});
