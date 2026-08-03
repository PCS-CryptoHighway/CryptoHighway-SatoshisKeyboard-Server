/**
 * LİKİDASYON GÜVENLİK PENCERESİ — decimalize düzeltmesinin CANLI YAN ETKİSİ.
 *
 * `hydratePubSubMission` düzeltmesinden önce, `activeMissions:change`
 * kanalından gelen pozisyonlar `calculatePnL`'de throw ediyor ve watcher onları
 * atlıyordu ⇒ o pozisyonlar HİÇ likidasyon kontrolü görmedi. Düzeltme canlıya
 * çıktığı an birikmiş sualtı pozisyonlar İLK TICK'te topluca likide olurdu.
 *
 * Bu dosya güvenlik penceresini + EŞİK BİRLEŞTİRMESİNİ pinler:
 *   • TEK eşik = 1,0 (teminatın tamamı); hiçbir pozisyon bugünkünden ERKEN
 *     likide olmaz (S1),
 *   • pencere açıkken eşiği aşan pozisyon KAPATILMAZ (yalnız gözlem),
 *   • pencere kapanınca aynı pozisyon normal yoldan likide olur,
 *   • pencere = 0 ⇒ bugünkü davranışın birebir aynısı,
 *   • gözlem kararı eşik ALTINDAKİ pozisyonu ETKİLEMEZ (sağlıklı pozisyon
 *     pencere yüzünden farklı davranmaz),
 *   • süreçte TEK pencere açılır; ikinci gözlemci pencereyi uzatamaz (S6).
 */

import { Decimal } from '@prisma/client/runtime/library';

import {
  DEFAULT_OBSERVE_WINDOW_MS,
  LIQUIDATION_THRESHOLD_RATIO,
  PREVIOUS_WATCHER_THRESHOLD_RATIO,
  __resetObserveWindowForTests,
  beginObserveWindow,
  decideLiquidation,
  getObserveWindow,
  isPastLiquidationThreshold,
  readObserveWindowMs,
} from '../../src/features/leverage/activeMission/liquidation.safety';

const D = (n: number | string) => new Decimal(n);
const MARGIN = D(100);
const T0 = 1_000_000; // watcher start (ms epoch, sabit)

/** Birleştirmeden ÖNCEKİ watcher eşiği (0,995), birebir kopya. */
const legacyWatcherRule = (pnl: Decimal, baseEnergy: Decimal) => {
  if (!pnl.isNegative()) return false;
  return !pnl.abs().lt(new Decimal(baseEnergy).mul(0.995));
};

/** Birleştirmeden ÖNCEKİ worker eşiği (ham 1,0), birebir kopya. */
const legacyWorkerRule = (pnl: Decimal, baseEnergy: Decimal) =>
  pnl.isNegative() && pnl.abs().gte(new Decimal(baseEnergy));

// ─────────────────────────────────────────────────────────────────────────────
describe('S1 — TEK eşik: 1,0 (teminatın tamamı) ve kimse ERKEN likide olmuyor', () => {
  it('birleştirilmiş oran = 1,0', () => {
    expect(LIQUIDATION_THRESHOLD_RATIO).toBe(1);
  });

  it('worker\'ın bugünkü ham kuralıyla BİREBİR aynı ⇒ worker yolunda davranış değişmedi', () => {
    for (const p of [50, 0, -1, -50, -99, -99.4, -99.5, -99.6, -99.9, -100, -100.01, -250]) {
      expect(isPastLiquidationThreshold(D(p), MARGIN)).toBe(legacyWorkerRule(D(p), MARGIN));
    }
  });

  it('HİÇBİR pnl değerinde eski watcher kuralından ERKEN tetiklenmiyor (oyuncu aleyhine kayma YOK)', () => {
    for (const p of [0, -1, -50, -99, -99.4, -99.5, -99.6, -99.9, -100, -250]) {
      const now = isPastLiquidationThreshold(D(p), MARGIN);
      const before = legacyWatcherRule(D(p), MARGIN);
      // now ⇒ before  (yani yeni kural eskiden ÖNCE tetiklenemez)
      expect(!now || before).toBe(true);
    }
  });

  it('%99,5–%100 aralığı ARTIK kapatılmıyor — watcher yolu gevşedi (kurtarılan aralık)', () => {
    for (const p of [-99.5, -99.6, -99.9, -99.99]) {
      expect(legacyWatcherRule(D(p), MARGIN)).toBe(true); // eskiden likide olurdu
      expect(isPastLiquidationThreshold(D(p), MARGIN)).toBe(false); // artık olmuyor
    }
  });

  it('TAM EŞİTLİK yakalanıyor — 0,995 epsilon\'una determinizm için gerek yoktu', () => {
    expect(isPastLiquidationThreshold(D(-100), D(100))).toBe(true);
    expect(isPastLiquidationThreshold(D('-100.0000000001'), D(100))).toBe(true);
    expect(isPastLiquidationThreshold(D('-99.9999999999'), D(100))).toBe(false);
  });

  it('pozitif pnl asla eşiği aşmaz', () => {
    expect(isPastLiquidationThreshold(D(500), MARGIN)).toBe(false);
  });

  it('ölçüm için eski oran parametreyle çağrılabilir (karar için DEĞİL)', () => {
    expect(isPastLiquidationThreshold(D(-99.6), MARGIN, PREVIOUS_WATCHER_THRESHOLD_RATIO)).toBe(true);
    expect(isPastLiquidationThreshold(D(-99.6), MARGIN)).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('S2 — pencere açıkken TOPLU LİKİDASYON OLMAZ', () => {
  const WINDOW = 120_000;

  it('boot anında eşiği aşan pozisyon KAPATILMAZ, gözlenir', () => {
    expect(
      decideLiquidation({
        pnl: D(-100),
        baseEnergy: MARGIN,
        observerStartedAt: T0,
        now: T0, // ilk tick
        observeWindowMs: WINDOW,
      }),
    ).toBe('OBSERVE_ONLY');
  });

  it('pencere boyunca (her an) kapatılmaz', () => {
    for (const dt of [0, 1, 1000, 60_000, WINDOW - 1]) {
      expect(
        decideLiquidation({
          pnl: D(-250),
          baseEnergy: MARGIN,
          observerStartedAt: T0,
          now: T0 + dt,
          observeWindowMs: WINDOW,
        }),
      ).toBe('OBSERVE_ONLY');
    }
  });

  it('pencere kapanınca AYNI pozisyon normal yoldan likide olur', () => {
    for (const dt of [WINDOW, WINDOW + 1, WINDOW + 3_600_000]) {
      expect(
        decideLiquidation({
          pnl: D(-100),
          baseEnergy: MARGIN,
          observerStartedAt: T0,
          now: T0 + dt,
          observeWindowMs: WINDOW,
        }),
      ).toBe('LIQUIDATE');
    }
  });

  it('SAĞLIKLI pozisyon pencereden ETKİLENMEZ (gözlem sadece eşik üstü için)', () => {
    for (const dt of [0, WINDOW - 1, WINDOW + 1]) {
      expect(
        decideLiquidation({
          pnl: D(-10),
          baseEnergy: MARGIN,
          observerStartedAt: T0,
          now: T0 + dt,
          observeWindowMs: WINDOW,
        }),
      ).toBe('HEALTHY');
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('S3 — pencere KAPALI (0) ⇒ bugünkü davranışın birebir aynısı', () => {
  it('eşiği aşan her pozisyon anında LIQUIDATE', () => {
    for (const dt of [0, 1, 999_999]) {
      expect(
        decideLiquidation({
          pnl: D(-100),
          baseEnergy: MARGIN,
          observerStartedAt: T0,
          now: T0 + dt,
          observeWindowMs: 0,
        }),
      ).toBe('LIQUIDATE');
    }
  });

  it('karar, pencere kapalıyken BİRLEŞTİRİLMİŞ eşik kuralıyla BİREBİR örtüşür', () => {
    for (const p of [10, 0, -50, -99.4, -99.5, -100, -400]) {
      const decision = decideLiquidation({
        pnl: D(p),
        baseEnergy: MARGIN,
        observerStartedAt: T0,
        now: T0,
        observeWindowMs: 0,
      });
      expect(decision === 'LIQUIDATE').toBe(legacyWorkerRule(D(p), MARGIN));
      expect(decision).not.toBe('OBSERVE_ONLY');
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('S6 — SÜREÇ-BAŞINA TEK PENCERE (iki yol aynı pencereyi paylaşır)', () => {
  beforeEach(() => __resetObserveWindowForTests());
  afterAll(() => __resetObserveWindowForTests());

  it('ikinci çağıran pencereyi YENİDEN BAŞLATMAZ — aynı pencereyi alır', () => {
    const first = beginObserveWindow({
      env: { LIQUIDATION_OBSERVE_ONLY_MS: '120000' } as NodeJS.ProcessEnv,
      now: T0,
    });
    // Watcher'dan 30 sn sonra ayağa kalkan worker:
    const second = beginObserveWindow({
      env: { LIQUIDATION_OBSERVE_ONLY_MS: '120000' } as NodeJS.ProcessEnv,
      now: T0 + 30_000,
    });
    expect(second).toEqual(first);
    expect(second.startedAt).toBe(T0);
    expect(getObserveWindow()).toEqual(first);
  });

  it('pencere ikinci çağıranla UZAMAZ: ilk boot + süre anında ikisi de LIQUIDATE der', () => {
    beginObserveWindow({
      env: { LIQUIDATION_OBSERVE_ONLY_MS: '120000' } as NodeJS.ProcessEnv,
      now: T0,
    });
    const w = beginObserveWindow({ now: T0 + 30_000 });
    const decision = decideLiquidation({
      pnl: D(-100),
      baseEnergy: MARGIN,
      observerStartedAt: w.startedAt,
      now: T0 + 120_000,
      observeWindowMs: w.windowMs,
    });
    expect(decision).toBe('LIQUIDATE');
  });

  it('pencere hiç açılmadıysa mekanizma YOK sayılır (windowMs=0 ⇒ anında karar)', () => {
    expect(getObserveWindow()).toEqual({ startedAt: 0, windowMs: 0 });
  });

  it('env "0" ⇒ pencere kapalı; iki yol da anında likide eder', () => {
    const w = beginObserveWindow({
      env: { LIQUIDATION_OBSERVE_ONLY_MS: '0' } as NodeJS.ProcessEnv,
      now: T0,
    });
    expect(w.windowMs).toBe(0);
    for (const startedAt of [w.startedAt, w.startedAt + 5_000]) {
      expect(
        decideLiquidation({
          pnl: D(-100),
          baseEnergy: MARGIN,
          observerStartedAt: startedAt,
          now: T0,
          observeWindowMs: w.windowMs,
        }),
      ).toBe('LIQUIDATE');
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('S4 — env okuma: belirsizlik GÜVENLİ tarafa yuvarlanır', () => {
  it('tanımsız/boş ⇒ varsayılan pencere (mekanizma kazayla kapanmaz)', () => {
    expect(readObserveWindowMs({} as NodeJS.ProcessEnv)).toBe(DEFAULT_OBSERVE_WINDOW_MS);
    expect(
      readObserveWindowMs({ LIQUIDATION_OBSERVE_ONLY_MS: '  ' } as NodeJS.ProcessEnv),
    ).toBe(DEFAULT_OBSERVE_WINDOW_MS);
  });

  it('geçersiz/negatif ⇒ varsayılan (yazım hatası pencereyi kapatamaz)', () => {
    for (const v of ['abc', '-1', 'NaN']) {
      expect(
        readObserveWindowMs({ LIQUIDATION_OBSERVE_ONLY_MS: v } as NodeJS.ProcessEnv),
      ).toBe(DEFAULT_OBSERVE_WINDOW_MS);
    }
  });

  it('AÇIKÇA "0" ⇒ kapalı (operatörün bilinçli kararı)', () => {
    expect(readObserveWindowMs({ LIQUIDATION_OBSERVE_ONLY_MS: '0' } as NodeJS.ProcessEnv)).toBe(0);
  });

  it('geçerli sayı okunur', () => {
    expect(
      readObserveWindowMs({ LIQUIDATION_OBSERVE_ONLY_MS: '30000' } as NodeJS.ProcessEnv),
    ).toBe(30_000);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('S5 — senaryo: deploy anında birikmiş sualtı pozisyon yığını', () => {
  /** Bugüne kadar hiç kontrol edilmemiş, hepsi eşiğin çok altında. */
  const backlog = Array.from({ length: 50 }, (_, i) => ({
    id: `pos-${i}`,
    pnl: D(-100 - i),
    margin: MARGIN,
  }));

  const run = (now: number, observeWindowMs: number) =>
    backlog.map(p =>
      decideLiquidation({
        pnl: p.pnl,
        baseEnergy: p.margin,
        observerStartedAt: T0,
        now,
        observeWindowMs,
      }),
    );

  it('ilk tick: 50 pozisyonun HİÇBİRİ kapatılmaz (toplu likidasyon önlendi)', () => {
    const decisions = run(T0, 120_000);
    expect(decisions.filter(d => d === 'LIQUIDATE')).toHaveLength(0);
    expect(decisions.filter(d => d === 'OBSERVE_ONLY')).toHaveLength(50);
  });

  it('pencere kapandıktan sonra hepsi normal kurala döner (lütuf kalıcı değil)', () => {
    const decisions = run(T0 + 120_001, 120_000);
    expect(decisions.filter(d => d === 'LIQUIDATE')).toHaveLength(50);
  });

  it('pencere olmasaydı ilk tick\'te 50\'si birden likide olurdu — mekanizmanın değeri', () => {
    const decisions = run(T0, 0);
    expect(decisions.filter(d => d === 'LIQUIDATE')).toHaveLength(50);
  });
});
