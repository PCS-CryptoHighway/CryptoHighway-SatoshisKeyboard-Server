/**
 * İKİ LİKİDASYON YOLU — TEK KAPI, TEK EŞİK.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * DENETİM BULGUSU (2026-08-03)
 *
 * B1: `activeMission.worker.handlePriceUpdate` içinde İKİNCİ ve KAPISIZ bir
 *     likidasyon yolu vardı:
 *         if (pnl.isNegative() && pnl.abs().gte(new Decimal(pos.baseEnergy)))
 *             void this.safeClose(pos, mid, 'LIQUIDATION');
 *     Bu dal gözlem penceresinden GEÇMİYORDU ⇒ pencere açıkken watcher
 *     bekliyor, worker aynı pozisyonu kapatıyordu. Mekanizma "önlemiyor",
 *     BYPASS EDİLİYORDU.
 *
 * B2: Aynı dal eşiği ham `1,0` ile karşılaştırıyordu; watcher ise `0,995`
 *     kullanıyordu ⇒ aynı pozisyon, hangi süreç değerlendirirse ona göre
 *     FARKLI noktada likide oluyordu.
 *
 * Bu dosya ikisini birden pinler: worker yolu pencereye UYAR ve TEK eşiği
 * kullanır. Test worker'ı GERÇEKTEN kurar ve gerçek `handlePriceUpdate`'i
 * çağırır — kural kopyalanmaz, davranış ölçülür.
 */

// `GRID_STREAM_ENABLED=false` ⇒ `start()` polling kurmadan erken döner.
// Pencerenin bu erken dönüşten ÖNCE açıldığını da doğrulamış oluyoruz.
process.env.GRID_STREAM_ENABLED = 'false';

import { Decimal } from '@prisma/client/runtime/library';

const SERVICE_PATH = '../../src/features/leverage/activeMission/activeMission.service';
const NOTIF_PATH = '../../src/features/notification/notification.queue';
const GRID_PATH = '../../src/features/leverage/data-provider/grid-feed.service';
const SAFETY_PATH = '../../src/features/leverage/activeMission/liquidation.safety';
const WORKER_PATH = '../../src/workers/activeMission.worker';

const D = (n: number | string) => new Decimal(n);

/** margin 100 · kaldıraç 10 · giriş 100 ⇒ positionSize 10 ⇒ pnl = (fiyat-100)×10 */
const makePosition = (id: string) => ({
  id,
  userId: `user-${id}`,
  symbol: 'BTCUSDT',
  side: 'REINFORCE',
  status: 'OPEN',
  baseEnergy: D(100),
  powerMultiplier: D(10),
  deploymentIndex: D(100),
});

/** pnl = -100 ⇒ teminatın TAMAMI yandı (birleştirilmiş eşik tam burada). */
const PRICE_AT_FULL_LOSS = D(90);
/** pnl = -99,6 ⇒ eski watcher eşiğini (0,995) aşar, birleşik eşiği AŞMAZ. */
const PRICE_AT_996 = D('90.04');
/** pnl = -50 ⇒ sağlıklı. */
const PRICE_HEALTHY = D(95);

type Harness = {
  worker: any;
  closeActiveMission: jest.Mock;
  safety: typeof import('../../src/features/leverage/activeMission/liquidation.safety');
  logger: { warn: jest.Mock; info: jest.Mock; error: jest.Mock; debug: jest.Mock };
};

const boot = async (observeWindowMs: string, now: number): Promise<Harness> => {
  jest.resetModules();

  const closeActiveMission = jest.fn().mockResolvedValue(undefined);
  jest.doMock(SERVICE_PATH, () => ({ closeActiveMission }));
  jest.doMock(NOTIF_PATH, () => ({ sendNotificationEvent: jest.fn().mockResolvedValue(undefined) }));
  jest.doMock(GRID_PATH, () => ({ getCurrentPrice: jest.fn() }));

  process.env.LIQUIDATION_OBSERVE_ONLY_MS = observeWindowMs;

  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const safety = require(SAFETY_PATH);
  safety.__resetObserveWindowForTests();

  const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(now);

  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { ActiveMissionWorker } = require(WORKER_PATH);

  const logger = { warn: jest.fn(), info: jest.fn(), error: jest.fn(), debug: jest.fn() };
  const worker = new ActiveMissionWorker({
    prisma: { activeMission: { findMany: jest.fn().mockResolvedValue([]) } },
    logger,
    publisher: { publish: jest.fn().mockResolvedValue(0), setEx: jest.fn().mockResolvedValue('OK') },
    subscriber: { subscribe: jest.fn().mockResolvedValue(undefined), unsubscribe: jest.fn() },
  });

  await worker.start();
  nowSpy.mockRestore();

  return { worker, closeActiveMission, safety, logger };
};

const setClock = (t: number) => jest.spyOn(Date, 'now').mockReturnValue(t);

const feed = async (h: Harness, positions: any[], price: Decimal) => {
  (h.worker as any).openMissions.set('BTCUSDT', positions);
  await (h.worker as any).handlePriceUpdate('BTCUSDT', price);
  // safeClose fire-and-forget (`void`) — mikro-görev kuyruğunu boşalt.
  await Promise.resolve();
  await Promise.resolve();
};

const T0 = 5_000_000;
const WINDOW = 120_000;

afterEach(() => {
  jest.restoreAllMocks();
  delete process.env.LIQUIDATION_OBSERVE_ONLY_MS;
});

afterAll(() => {
  delete process.env.GRID_STREAM_ENABLED;
});

// ─────────────────────────────────────────────────────────────────────────────
describe('P1 — worker yolu ARTIK gözlem penceresine uyuyor (B1 kapandı)', () => {
  it('pencere AÇIKKEN teminatı tamamen yanmış pozisyon KAPATILMAZ', async () => {
    const h = await boot(String(WINDOW), T0);
    setClock(T0 + 1);
    await feed(h, [makePosition('p1')], PRICE_AT_FULL_LOSS);
    expect(h.closeActiveMission).not.toHaveBeenCalled();
  });

  it('pencere açıkken WOULD_LIQUIDATE künyesi loglanır (operatör sayabilsin)', async () => {
    const h = await boot(String(WINDOW), T0);
    setClock(T0 + 1);
    await feed(h, [makePosition('p1')], PRICE_AT_FULL_LOSS);
    const warned = h.logger.warn.mock.calls.find(c => String(c[0]).includes('WOULD_LIQUIDATE (safety window)'));
    expect(warned).toBeDefined();
    expect(warned![1]).toMatchObject({ positionId: 'p1', symbol: 'BTCUSDT' });
  });

  it('aynı pozisyon pencere boyunca TEKRAR TEKRAR loglanmaz (tek künye)', async () => {
    const h = await boot(String(WINDOW), T0);
    setClock(T0 + 1);
    const pos = [makePosition('p1')];
    await feed(h, pos, PRICE_AT_FULL_LOSS);
    await feed(h, pos, D('89.5'));
    await feed(h, pos, D('89'));
    const warns = h.logger.warn.mock.calls.filter(c => String(c[0]).includes('WOULD_LIQUIDATE (safety window)'));
    expect(warns).toHaveLength(1);
    expect(h.closeActiveMission).not.toHaveBeenCalled();
  });

  it('pencere KAPANINCA aynı pozisyon normal yoldan likide olur (lütuf kalıcı değil)', async () => {
    const h = await boot(String(WINDOW), T0);
    setClock(T0 + WINDOW + 1);
    await feed(h, [makePosition('p1')], PRICE_AT_FULL_LOSS);
    expect(h.closeActiveMission).toHaveBeenCalledTimes(1);
    expect(h.closeActiveMission.mock.calls[0][0]).toMatchObject({
      positionId: 'p1',
      closeReason: 'LIQUIDATION',
    });
  });

  it('pencere KAPALI (0) ⇒ eski davranış birebir: anında likide', async () => {
    const h = await boot('0', T0);
    setClock(T0);
    await feed(h, [makePosition('p1')], PRICE_AT_FULL_LOSS);
    expect(h.closeActiveMission).toHaveBeenCalledTimes(1);
  });

  it('50 pozisyonluk sualtı yığını pencere içinde HİÇ kapatılmaz, sonrasında hepsi kapanır', async () => {
    const backlog = Array.from({ length: 50 }, (_, i) => makePosition(`p${i}`));

    const inWindow = await boot(String(WINDOW), T0);
    setClock(T0 + 1);
    await feed(inWindow, backlog, PRICE_AT_FULL_LOSS);
    expect(inWindow.closeActiveMission).not.toHaveBeenCalled();
    jest.restoreAllMocks();

    const afterWindow = await boot(String(WINDOW), T0);
    setClock(T0 + WINDOW + 1);
    await feed(afterWindow, backlog, PRICE_AT_FULL_LOSS);
    expect(afterWindow.closeActiveMission).toHaveBeenCalledTimes(50);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('P2 — TEK eşik: worker artık watcher ile AYNI noktada karar veriyor (B2 kapandı)', () => {
  it('worker, eşiği `isPastLiquidationThreshold` ile aynı noktada tetikler', async () => {
    const h = await boot('0', T0);
    setClock(T0);

    // -99,6: eski watcher (0,995) kapatırdı; birleşik eşik kapatmaz.
    await feed(h, [makePosition('p1')], PRICE_AT_996);
    expect(h.closeActiveMission).not.toHaveBeenCalled();
    expect(h.safety.isPastLiquidationThreshold(D('-99.6'), D(100))).toBe(false);

    // -100: tam eşik ⇒ kapatılır.
    await feed(h, [makePosition('p2')], PRICE_AT_FULL_LOSS);
    expect(h.closeActiveMission).toHaveBeenCalledTimes(1);
    expect(h.safety.isPastLiquidationThreshold(D(-100), D(100))).toBe(true);
  });

  it('sağlıklı pozisyon hiçbir pencerede kapatılmaz', async () => {
    for (const win of ['0', String(WINDOW)]) {
      const h = await boot(win, T0);
      setClock(T0 + 1);
      await feed(h, [makePosition('p1')], PRICE_HEALTHY);
      expect(h.closeActiveMission).not.toHaveBeenCalled();
      jest.restoreAllMocks();
    }
  });

  it('worker ve watcher AYNI süreç penceresini paylaşır (beginObserveWindow idempotent)', async () => {
    const h = await boot(String(WINDOW), T0);
    // Worker `start()` sırasında pencereyi açtı; watcher sonra kalksa bile
    // AYNI pencereyi alır — pencere uzamaz, ikinci bir pencere açılmaz.
    const shared = h.safety.getObserveWindow();
    expect(shared).toEqual({ startedAt: T0, windowMs: WINDOW });
    expect(h.safety.beginObserveWindow({ now: T0 + 60_000 })).toEqual(shared);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
/**
 * P3 — HAM EŞİK KARŞILAŞTIRMASI GERİ GELMESİN (regresyon kapanı)
 *
 * DENETİM BULGUSU (2026-08-03, M1/M2): kapan İKİ AÇIDAN DARDI.
 *   • Kaynak listesi yalnız iki dosya sayıyordu; `closeReason = LIQUIDATION`
 *     üreten ÜÇÜNCÜ yol (`src/scripts/liquidate-underwater-positions.ts`,
 *     operatör aracı) listede YOKTU ⇒ kendi ham eşiğini taşıyordu ve kapan
 *     bunu görmüyordu.
 *   • Desen yalnız kaldırılmış TAM biçimi (`pnl.abs().gte(...)`) yasaklıyordu;
 *     script'teki TERS biçim (`pnl.abs().lt(pos.baseEnergy)` + continue) aynı
 *     ham karşılaştırmadır ama regex'e TAKILMIYORDU.
 * Artık: liste üç yolu da sayar, desen `gte` VE `lt` biçimlerini ve
 * `baseEnergy` ile yapılan her ham Decimal karşılaştırmasını yakalar.
 */
describe('P3 — HAM EŞİK KARŞILAŞTIRMASI GERİ GELMESİN (regresyon kapanı)', () => {
  const fs = require('fs') as typeof import('fs');
  const path = require('path') as typeof import('path');
  const read = (rel: string) =>
    fs.readFileSync(path.join(__dirname, '../../src', rel), 'utf8');
  /** Yorum satırları hariç — açıklamalarda ESKİ kod alıntılanabilir. */
  const codeOf = (rel: string) =>
    read(rel)
      .split('\n')
      .filter(l => !l.trim().startsWith('*') && !l.trim().startsWith('//') && !l.trim().startsWith('/*'))
      .join('\n');

  /** `closeReason = LIQUIDATION` üreten TÜM yollar (üçü de tek eşiği kullanır). */
  const LIQUIDATION_SOURCES = [
    'workers/activeMission.worker.ts',
    'features/leverage/activeMission/liquidation.watcher.ts',
    'scripts/liquidate-underwater-positions.ts',
  ];

  /** Bunlardan yalnız SÜREKLİ çalışanlar gözlem penceresine tabidir. */
  const WINDOWED_SOURCES = [
    'workers/activeMission.worker.ts',
    'features/leverage/activeMission/liquidation.watcher.ts',
  ];

  /** Pencereyi bilerek atlayan operatör aracı (gerekçe: liquidation.safety.ts). */
  const OPERATOR_TOOL = 'scripts/liquidate-underwater-positions.ts';

  /** Ham eşik karşılaştırmasının BİLİNEN TÜM biçimleri. */
  const RAW_THRESHOLD_PATTERNS: Array<[string, RegExp]> = [
    ['pnl.abs().gte(...)', /pnl\.abs\(\)\s*\.\s*gte\s*\(/],
    ['pnl.abs().lt(...)', /pnl\.abs\(\)\s*\.\s*lt\s*\(/],
    ['pnl.abs().gt/lte(...)', /pnl\.abs\(\)\s*\.\s*(gt|lte)\s*\(/],
    // Değişken adı ne olursa olsun: baseEnergy ile yapılan her Decimal karşılaştırması.
    ['<decimal>.gte/gt/lt/lte(baseEnergy)', /\.\s*(gte|gt|lt|lte)\s*\(\s*[^)]*baseEnergy/],
    ['eski eşik değişkeni', /\.\s*(gte|lt)\s*\(\s*liquidationThreshold/],
  ];

  it('TÜM likidasyon yollarında (script dahil) ham eşik karşılaştırması YOK', () => {
    for (const rel of LIQUIDATION_SOURCES) {
      const code = codeOf(rel);
      for (const [label, re] of RAW_THRESHOLD_PATTERNS) {
        if (re.test(code)) {
          throw new Error(`${rel}: ham eşik karşılaştırması bulundu → ${label}`);
        }
      }
    }
  });

  it('kapan gerçekten yakalıyor — eski script biçimi (ters `lt`) yasak desene TAKILIR', () => {
    const legacy = 'if (pnl.abs().lt(pos.baseEnergy)) continue;';
    const hit = RAW_THRESHOLD_PATTERNS.filter(([, re]) => re.test(legacy));
    expect(hit.length).toBeGreaterThan(0);
    // Kaldırılmış TAM biçim de takılmalı (kapan iki yönlü).
    const legacyWorker = 'if (pnl.isNegative() && pnl.abs().gte(new Decimal(pos.baseEnergy)))';
    expect(RAW_THRESHOLD_PATTERNS.filter(([, re]) => re.test(legacyWorker)).length).toBeGreaterThan(0);
  });

  it('TÜM likidasyon yolları eşiği `isPastLiquidationThreshold` üzerinden okur', () => {
    for (const rel of LIQUIDATION_SOURCES) {
      expect(codeOf(rel)).toMatch(/isPastLiquidationThreshold|decideLiquidation/);
    }
    // Operatör aracı pencere kullanmadığı için eşiği DOĞRUDAN çağırmalı.
    expect(codeOf(OPERATOR_TOOL)).toMatch(/isPastLiquidationThreshold\(/);
  });

  it('SÜREKLİ likidasyon yolları `decideLiquidation` çağırır', () => {
    for (const rel of WINDOWED_SOURCES) {
      expect(read(rel)).toMatch(/decideLiquidation\(\{/);
    }
  });

  it('SÜREKLİ likidasyon yolları pencereyi `beginObserveWindow` ile alır', () => {
    for (const rel of WINDOWED_SOURCES) {
      expect(read(rel)).toMatch(/beginObserveWindow\(/);
    }
  });

  it('operatör aracı pencereyi atladığını AÇIKÇA yazar (sessiz bypass yasak)', () => {
    const src = read(OPERATOR_TOOL);
    // Dosya başlığında uyarı + denetim script'ine yönlendirme.
    expect(src).toMatch(/GÖZLEM PENCERESİNİ.*ATLAR/s);
    expect(src).toMatch(/audit-underwater-positions/);
    // Uyarı yalnız yorumda kalmaz — çalıştırınca EKRANA da basılır.
    expect(codeOf(OPERATOR_TOOL)).toMatch(/printWindowBypassWarning\s*\(/);
    // Pencereyi açıyormuş gibi yapmaz (sahte güvence yok). Yorumda gerekçe
    // olarak GEÇEBİLİR; yasak olan KODDA çağrılmasıdır.
    expect(codeOf(OPERATOR_TOOL)).not.toMatch(/beginObserveWindow\(/);
  });

  it('operatör aracı uydurma fiyatla (grid-feed fallback) likidasyon yapmaz', () => {
    // `grid-feed.getCurrentPrice` Redis boşsa sabit FALLBACK_PRICES döner —
    // likidasyon kararı için ölümcül. Araç canlı kaynak modülünü kullanmalı.
    const code = codeOf(OPERATOR_TOOL);
    expect(code).not.toMatch(/getCurrentPrice/);
    expect(code).toMatch(/liquidation-price-source/);
  });
});
