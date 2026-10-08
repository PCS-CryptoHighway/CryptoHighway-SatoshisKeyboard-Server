/**
 * ÖDÜLSÜZ TAHTA KAPISI — Blok 51 (2026-10-08, KARAR 74)
 *
 * ═══ NEDEN VAR — RN-tahta-sekme ÖLÇÜMÜ ════════════════════════════════════
 * Admin `streak` / `mindleague` için ödül tanımlayabiliyordu (`leaderboardId:
 * z.string()`), cron o tahtaları hiç gezmiyordu (`ACTIVE_LEADERBOARDS`),
 * elle dağıtım `fetchLeaderboardRankings → []` ile deftere **`SKIPPED_NO_DATA
 * · leaderboard_empty`** yazıyordu (tahta boş değil, desteklenmiyor), oyuncu
 * önizlemesi ise yanlış tanımı "ödül var" diye gösteriyordu. Sessiz hata.
 *
 * ═══ NE ÇİVİLER ═══════════════════════════════════════════════════════════
 * ① TEK KAYNAK — `ODUL_TAHTALARI` = `ACTIVE_LEADERBOARDS` = switch `case`
 *    listesi (kaynak okunur). streak · mindleague · ölü slug'lar kümede YOK.
 * ② KAPI 1 — tanım açılmaz: 400 `BOARD_NOT_REWARDABLE`, satır 0.
 * ③ KAPI 2 — kapıyı atlayan ham satır dağıtılmaz: `SKIPPED_NOT_REWARDABLE`,
 *    defterde satır 0 (`leaderboard_empty` yalanı yok), grant 0.
 * ④ KAPI 3 — önizleme: ödülsüz tahtada aktif satır dursa bile `active:false`.
 * ⑤ SON KAPI — switch `default` fırlatır, `return []` geri gelmez (kaynak).
 * ⑥ ÖLÇÜM — her ret tek yapısal satır, yalnız `{leaderboardId, kapi}`.
 */
import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import logger from '../../src/core/config/logger';
import { HttpError } from '../../src/core/types/error';
import { ACTIVE_LEADERBOARDS } from '../../src/features/leaderboard/leaderboard.config';
import { OLU_TAHTA_SLUGLARI } from '../../src/features/leaderboard/olu-slug';
import {
  ODUL_TAHTALARI,
  ODULSUZ_TAHTA_KODU,
  ODULSUZ_TAHTA_OLAYI,
  odulTahtasiMi,
} from '../../src/features/leaderboard/reward/odul-tahtasi';
import {
  createRewardConfig,
  distributeLeaderboardRewards,
} from '../../src/features/leaderboard/reward/leaderboard.reward.service';
import { getRewardPreviewHandler } from '../../src/features/leaderboard/reward/leaderboard.reward.controller';
import { resetDatabase } from '../utils/resetDatabase';

const KOK = path.resolve(__dirname, '..', '..');
const SERVIS = fs.readFileSync(
  path.join(KOK, 'src/features/leaderboard/reward/leaderboard.reward.service.ts'),
  'utf-8',
);

/** RN nöbeti K9 ile AYNI regex (`tools/nobet/tahta_sekme.py`): switch'in case listesi. */
function switchTahtalari(): string[] {
  const m = /async function fetchLeaderboardRankings\b[\s\S]*?switch \(leaderboardId\) \{([\s\S]*?)\n {2}\}/.exec(
    SERVIS,
  );
  if (!m) throw new Error('fetchLeaderboardRankings switch bulunamadı (vakum)');
  return Array.from(m[1].matchAll(/case '([^']+)':/g), x => x[1]);
}

const TIER = [{ minRank: 1, maxRank: 1, rewards: [{ type: 'GOLD', amount: 5 }] }];

beforeAll(async () => {
  await resetDatabase();
}, 90000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('① TEK KAYNAK', () => {
  it('ODUL_TAHTALARI = ACTIVE_LEADERBOARDS = switch case listesi (kopya liste yok)', () => {
    const switchKumesi = switchTahtalari();
    expect(switchKumesi.length).toBeGreaterThan(0); // vakum
    expect(new Set(switchKumesi)).toEqual(new Set(ACTIVE_LEADERBOARDS));
    expect(ODUL_TAHTALARI).toEqual(new Set(ACTIVE_LEADERBOARDS));
  });

  it('streak · mindleague · ölü slug\'lar ödül kümesinde YOK — görünürlük ≠ ödül', () => {
    for (const slug of ['streak', 'mindleague', ...OLU_TAHTA_SLUGLARI]) {
      expect(odulTahtasiMi(slug)).toBe(false);
    }
    expect(odulTahtasiMi('lfa')).toBe(true);
    expect(odulTahtasiMi('market')).toBe(true);
  });
});

describe('② KAPI 1 — ödül tanımı', () => {
  it.each(['streak', 'mindleague'])('%s için tanım 400 BOARD_NOT_REWARDABLE, satır 0', async slug => {
    const once = await prisma.leaderboardRewardConfig.count({ where: { leaderboardId: slug } });
    let hata: unknown;
    try {
      await createRewardConfig({ leaderboardId: slug, periodType: 'DAILY', tiers: TIER });
    } catch (e) {
      hata = e;
    }
    expect(hata).toBeInstanceOf(HttpError);
    expect((hata as HttpError).statusCode).toBe(400);
    expect((hata as HttpError).code).toBe(ODULSUZ_TAHTA_KODU);
    const sonra = await prisma.leaderboardRewardConfig.count({ where: { leaderboardId: slug } });
    expect(sonra).toBe(once);
  });

  it('ödüllü tahta (lfa) geçer — kapı daraltma değil, doğru küme', async () => {
    const c = await createRewardConfig({ leaderboardId: 'lfa', periodType: 'MONTHLY', tiers: TIER });
    expect(c.leaderboardId).toBe('lfa');
    await prisma.leaderboardRewardConfig.delete({ where: { id: c.id } });
  });
});

describe('③ KAPI 2 — dağıtım', () => {
  it('kapıyı atlayan ham streak tanımı: SKIPPED_NOT_REWARDABLE, defterde satır 0, grant 0', async () => {
    // Kapı 1'i atla (eski bir satır ya da doğrudan DB yazımı senaryosu).
    await prisma.leaderboardRewardConfig.create({
      data: {
        leaderboardId: 'streak',
        periodType: 'DAILY',
        isActive: true,
        tiers: { createMany: { data: TIER } },
      },
    });
    const uyar = jest.spyOn(logger, 'warn');
    const r = await distributeLeaderboardRewards('streak', 'DAILY', 1);
    expect(r.status).toBe('SKIPPED_NOT_REWARDABLE');
    // `leaderboard_empty` yalanı YOK — defter satırı hiç yazılmaz.
    const defter = await prisma.leaderboardRewardDistribution.count({
      where: { leaderboardId: 'streak' },
    });
    expect(defter).toBe(0);
    // ⑥ Ölçüm: tek yapısal satır, yalnız iki anahtar.
    const cagrilar = uyar.mock.calls as unknown as Array<[string, Record<string, unknown>]>;
    const satir = cagrilar.find(c => c[0] === ODULSUZ_TAHTA_OLAYI);
    expect(satir).toBeDefined();
    expect(satir![1]).toEqual({ leaderboardId: 'streak', kapi: 'distribute' });
    uyar.mockRestore();
  });
});

describe('④ KAPI 3 — oyuncu önizlemesi', () => {
  it('ödülsüz tahtada AKTİF satır dursa bile active:false + boş liste (vaat yok)', async () => {
    // ③ içinde yazılan ham streak tanımı duruyor — tam da "eski yanlış satır" hâli.
    const tanim = await prisma.leaderboardRewardConfig.findUnique({
      where: { leaderboardId_periodType: { leaderboardId: 'streak', periodType: 'DAILY' } },
    });
    expect(tanim?.isActive).toBe(true); // vakum: satır gerçekten var ve aktif

    const govde: { status?: number; body?: unknown } = {};
    const res = {
      status(n: number) {
        govde.status = n;
        return this;
      },
      json(b: unknown) {
        govde.body = b;
        return this;
      },
    };
    const next = jest.fn();
    await getRewardPreviewHandler(
      { query: { leaderboardId: 'streak', periodType: 'DAILY' }, locale: 'en' } as never,
      res as never,
      next,
    );
    expect(next).not.toHaveBeenCalled();
    expect(govde.status).toBe(200);
    expect(govde.body).toEqual({
      data: { leaderboardId: 'streak', periodType: 'DAILY', active: false, tiers: [] },
    });
  });
});

describe('⑤ SON KAPI — kaynak', () => {
  it('fetchLeaderboardRankings `default` fırlatır; `return []` geri gelmez', () => {
    const bas = SERVIS.indexOf('async function fetchLeaderboardRankings');
    expect(bas).toBeGreaterThan(-1); // vakum
    const govde = SERVIS.slice(bas);
    const sw = /switch \(leaderboardId\) \{([\s\S]*?)\n {2}\}/.exec(govde);
    expect(sw).not.toBeNull();
    expect(sw![1]).toMatch(/default:[\s\S]*?throw new Error\(`BOARD_NOT_REWARDABLE:/);
    expect(sw![1]).not.toMatch(/default:[\s\S]*?return \[\]/);
  });
});
