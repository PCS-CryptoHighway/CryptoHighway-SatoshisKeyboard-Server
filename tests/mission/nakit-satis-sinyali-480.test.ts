/**
 * #480 · NAKİT SATIRI POZİSYON DEĞİLDİR · UYGULAMA SESSİZ BAŞARI DÖNMEZ (2026-11-23)
 *
 * ═══ KUSUR (ölçüldü, yerel API günlüğü 11-23 03:07:34) ═══════════════════
 * Panelin «Hepsini sat» biçimi tek satır `USDT %100` yazar ve panel «sunucu bunu
 * satış sinyali sayar ve açık sinyal pozisyonlarını kapatır» der
 * (`intel-panel.html.ts:169`). Sunucunun nakit kümesi yalnız `P1X`/`CASH`
 * tanıyordu ve süzgeç normalize'dan SONRA koşuyordu (`USDT` → `USDTUSD`): satış
 * sinyali alış sayıldı, `createOrder` «Unknown symbol: USDTUSD» ile düştü ve
 * execute yine `200 · NOOP_FOLLOWING` döndü; FAILED satırının `error` alanı ham
 * `HttpError` nesnesiydi (iç ayrıntı sızıyordu, iOS `String?` çözemiyordu).
 *
 * ═══ YASALAR ═══════════════════════════════════════════════════════════
 *  YASA-1 SAF: `USDT`/`CASH`/`P1X` ham ve normalize iki ölçekte nakittir;
 *         `normalizeSignalAssets` onları süzer; oyuncu dağıtımındaki nakit payı
 *         toplama sayılır, «bilinmeyen sembol» değildir. Kontrol: BTC süzülmez.
 *  YASA-2 SATIŞ: `USDT %100` → emir AÇILMAZ, açık sinyal pozisyonları kapanır,
 *         açık oturum kapanır, yanıt `SOLD_ALL`.
 *  YASA-3 DÜRÜST HATA: hiçbir varlık açılamadıysa yanıt 200 değil
 *         `500 · SIGNAL_APPLY_FAILED`; sayaç/bildirim/ödül yazılmaz; bu istekte
 *         doğan oturum geri alınır.
 *  YASA-4 KISMİ: bir varlık açılıp biri düşerse 200 · APPLIED_FIRST_TIME, düşen
 *         satırın `error`u yalnız KOD (dize) — iOS `ExecuteResult.error: String?`.
 */

// ── Ağır bağımlılıklar sahte: DB yok, Redis yok, fiyat akışı yok ─────────────
const prismaMock = {
  mission: { findFirst: jest.fn(), update: jest.fn() },
  memoryCore: { findUnique: jest.fn() },
  userMissionSession: { findFirst: jest.fn(), update: jest.fn(), delete: jest.fn() },
  activeMission: { findMany: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
};
jest.mock('../../src/core/config/db', () => ({ __esModule: true, default: prismaMock }));
jest.mock('../../src/core/config/redis', () => ({ publisher: { publish: jest.fn(async () => 1) } }));
jest.mock('../../src/core/services/permission.service', () => ({ ensurePermission: jest.fn() }));
jest.mock('../../src/core/i18n/content-hydrate', () => ({ hydrateRows: jest.fn(async () => undefined) }));
jest.mock('../../src/features/leverage/deployment/deployment.service', () => ({ createOrder: jest.fn() }));
jest.mock('../../src/features/leverage/activeMission/activeMission.service', () => ({
  closeAllActiveMissions: jest.fn(async () => []),
}));
jest.mock('../../src/features/memoryCore/memoryCore.service', () => ({ withDrawFunds: jest.fn() }));
jest.mock('../../src/features/reward/reward.queue', () => ({ sendRewardEvent: jest.fn(async () => undefined) }));
jest.mock('../../src/features/notification/notification.queue', () => ({
  sendNotificationEventBulk: jest.fn(async () => undefined),
}));
jest.mock('../../src/features/mission/mission.progress.service', () => ({ getProgress: jest.fn() }));
jest.mock('../../src/features/mission/mission.cycle.service', () => {
  const gercek = jest.requireActual('../../src/features/mission/mission.cycle.service');
  return {
    ...gercek,
    ensureSignalCycleFromCurrentSignal: jest.fn(),
    ensureSignalCycleForSignal: jest.fn(),
    finalizeSession: jest.fn(async () => undefined),
    closeCycle: jest.fn(async () => undefined),
    createSession: jest.fn(),
    computeTargetForUser: jest.fn(),
  };
});

import { HttpError } from '../../src/core/types/error';
import {
  nakitSembolMu,
  normalizeSignalAssets,
  uygulaOyuncuDagitimi,
} from '../../src/features/mission/mission.cycle.service';
import { executeSignal } from '../../src/features/mission/mission.service';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const dongu = require('../../src/features/mission/mission.cycle.service') as Record<string, jest.Mock>;
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { createOrder } = require('../../src/features/leverage/deployment/deployment.service') as { createOrder: jest.Mock };
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { closeAllActiveMissions } = require('../../src/features/leverage/activeMission/activeMission.service') as {
  closeAllActiveMissions: jest.Mock;
};
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { sendNotificationEventBulk } = require('../../src/features/notification/notification.queue') as {
  sendNotificationEventBulk: jest.Mock;
};

const USER = 'u480';
const CYCLE = { id: 'cyc-480', startedAt: new Date('2026-11-23T00:00:00Z'), assets: [] as unknown[] };

const sinyal = (assets: { symbol: string; percentage: number }[]) => ({
  id: '92083a2d-0009-4a70-93ed-f900b01daf9e',
  truePositionLabel: 'LONG',
  marketTrend: 'BEARISH',
  executeAllowed: true,
  executeRules: [],
  assets: assets.map((a, i) => ({ id: `a${i}`, signalId: 's', ...a })),
});

beforeEach(() => {
  jest.clearAllMocks();
  prismaMock.memoryCore.findUnique.mockResolvedValue({ userId: USER, strategyMode: 'BARBELL' });
  prismaMock.mission.update.mockResolvedValue({});
  prismaMock.userMissionSession.update.mockResolvedValue({ deviatedAt: null });
  prismaMock.userMissionSession.delete.mockResolvedValue({});
  prismaMock.activeMission.findMany.mockResolvedValue([]);
  prismaMock.activeMission.findUnique.mockResolvedValue(null);
  prismaMock.activeMission.update.mockResolvedValue({});
  dongu.ensureSignalCycleFromCurrentSignal.mockResolvedValue(CYCLE);
  dongu.createSession.mockResolvedValue({ id: 'ses-yeni', lastSeenSignalId: 'x', deviatedAt: null });
});

describe('YASA-1 · nakit iki ölçekte tanınır (saf)', () => {
  it('USDT · CASH · P1X ham ve normalize hâlde nakit; BTC değil (kontrol)', () => {
    for (const s of ['USDT', 'usdt', 'USDTUSD', 'CASH', 'CASHUSD', 'P1X']) expect(nakitSembolMu(s)).toBe(true);
    for (const s of ['BTC', 'BTCUSD', 'USD', 'ETHUSD']) expect(nakitSembolMu(s)).toBe(false);
  });

  it('🔴 «Hepsini sat» (USDT %100) normalize sonrası BOŞ — satış sinyali', () => {
    expect(normalizeSignalAssets([{ symbol: 'USDT', percentage: 100 }])).toEqual([]);
  });

  it('karma sinyalde yalnız nakit süzülür', () => {
    expect(normalizeSignalAssets([
      { symbol: 'BTC', percentage: 60 },
      { symbol: 'USDT', percentage: 40 },
    ])).toEqual([{ symbol: 'BTCUSD', percentage: 60 }]);
  });

  it('oyuncu dağıtımındaki nakit payı toplama sayılır, «bilinmeyen sembol» değildir', () => {
    const r = uygulaOyuncuDagitimi([{ symbol: 'BTCUSD', percentage: 60 }], [
      { symbol: 'BTC', percentage: 70 },
      { symbol: 'USDT', percentage: 30 },
    ]);
    expect(r).toEqual([{ symbol: 'BTCUSD', percentage: 70 }]);
    // Kontrol: nakit olmayan yabancı sembol hâlâ reddedilir.
    expect(() => uygulaOyuncuDagitimi([{ symbol: 'BTCUSD', percentage: 100 }], [
      { symbol: 'BTC', percentage: 70 },
      { symbol: 'SOL', percentage: 30 },
    ])).toThrow(HttpError);
  });
});

describe('YASA-2 · USDT %100 satış sinyalidir', () => {
  it('🔴 emir AÇILMAZ, sinyal pozisyonları kapanır, açık oturum kapanır, yanıt SOLD_ALL', async () => {
    prismaMock.mission.findFirst.mockResolvedValue(sinyal([{ symbol: 'USDT', percentage: 100 }]));
    const acikOturum = { id: 'ses-acik', cycleId: CYCLE.id, cycle: CYCLE };
    prismaMock.userMissionSession.findFirst.mockResolvedValue(acikOturum);

    const r = await executeSignal(USER, [{ symbol: 'USDT', percentage: 100 }]);

    expect(r.action).toBe('SOLD_ALL');
    expect(r.applied).toBe(true);
    expect(createOrder).not.toHaveBeenCalled();
    expect(dongu.computeTargetForUser).not.toHaveBeenCalled();
    expect(closeAllActiveMissions).toHaveBeenCalledWith(USER, undefined, 'MISSION');
    expect(dongu.finalizeSession).toHaveBeenCalledWith(acikOturum);
    expect(dongu.closeCycle).toHaveBeenCalledWith(CYCLE.id);
  });
});

describe('YASA-3 · hiçbir varlık açılamadıysa yanıt dürüst hatadır', () => {
  it('🔴 500 · SIGNAL_APPLY_FAILED; sayaç, bildirim yazılmaz; doğan oturum geri alınır', async () => {
    prismaMock.mission.findFirst.mockResolvedValue(sinyal([{ symbol: 'BTC', percentage: 100 }]));
    prismaMock.userMissionSession.findFirst.mockResolvedValue(null);
    dongu.computeTargetForUser.mockResolvedValue({
      targetMargins: new Map([['BTCUSD', 1000]]),
      openMissionPositions: [],
      targetTotal: 1000,
    });
    createOrder.mockRejectedValue(new HttpError(500, 'Internal server error', { error: 'Unknown symbol' }, 'INTERNAL_ERROR'));

    await expect(executeSignal(USER, null)).rejects.toMatchObject({ statusCode: 500, code: 'SIGNAL_APPLY_FAILED' });
    expect(prismaMock.userMissionSession.delete).toHaveBeenCalledWith({ where: { id: 'ses-yeni' } });
    expect(prismaMock.mission.update).not.toHaveBeenCalled();
    expect(sendNotificationEventBulk).not.toHaveBeenCalled();
  });

  it('kontrol: var olan oturum yeniden kullanıldıysa SİLİNMEZ', async () => {
    prismaMock.mission.findFirst.mockResolvedValue(sinyal([{ symbol: 'BTC', percentage: 100 }]));
    prismaMock.userMissionSession.findFirst.mockResolvedValue({ id: 'ses-eski', cycleId: CYCLE.id, cycle: CYCLE, lastSeenSignalId: 'x' });
    dongu.computeTargetForUser.mockResolvedValue({
      targetMargins: new Map([['BTCUSD', 1000]]),
      openMissionPositions: [],
      targetTotal: 1000,
    });
    createOrder.mockRejectedValue(new Error('boom'));

    await expect(executeSignal(USER, null)).rejects.toMatchObject({ code: 'SIGNAL_APPLY_FAILED' });
    expect(prismaMock.userMissionSession.delete).not.toHaveBeenCalled();
  });
});

describe('YASA-4 · kısmi uygulamada düşen satır yalnız kod taşır', () => {
  it('🔴 200 · APPLIED_FIRST_TIME; FAILED.error = dize kod, iç ayrıntı yok', async () => {
    prismaMock.mission.findFirst.mockResolvedValue(sinyal([
      { symbol: 'BTC', percentage: 50 },
      { symbol: 'ETH', percentage: 50 },
    ]));
    prismaMock.userMissionSession.findFirst.mockResolvedValue(null);
    dongu.computeTargetForUser.mockResolvedValue({
      targetMargins: new Map([['BTCUSD', 500], ['ETHUSD', 500]]),
      openMissionPositions: [],
      targetTotal: 1000,
    });
    createOrder.mockImplementation(async (p: { symbol: string }) => {
      if (p.symbol === 'ETHUSD') {
        throw new HttpError(500, 'Internal server error', { error: 'Unknown symbol: ETHUSD' }, 'INTERNAL_ERROR');
      }
      return { id: 'ord-btc' };
    });
    prismaMock.activeMission.findUnique.mockResolvedValue({ id: 'poz-btc' });

    const r = await executeSignal(USER, null);

    expect(r.action).toBe('APPLIED_FIRST_TIME');
    const dusen = r.results.find(x => x.status === 'FAILED');
    expect(dusen).toEqual({ symbol: 'ETHUSD', status: 'FAILED', error: 'INTERNAL_ERROR' });
    expect(JSON.stringify(r)).not.toContain('Unknown symbol');
    expect(prismaMock.userMissionSession.delete).not.toHaveBeenCalled();
  });
});
