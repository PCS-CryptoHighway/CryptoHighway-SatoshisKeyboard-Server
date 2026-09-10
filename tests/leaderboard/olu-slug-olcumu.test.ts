/**
 * ÖLÜ SLUG ÖLÇÜMÜ — indeks:1.11 (2026-09-10)
 *
 * ═══ ALET BOŞLUĞU ═══════════════════════════════════════════════════════
 * Üç ölü tahta (`dailychallenge` / `achievements` / `wallet`) sunucuda boş
 * stub; iOS'tan 2026-09-04'te söküldü. Stub'ı silmek için "saha artık
 * istemiyor" kanıtı gerek; prod logu istek yolu taşımıyor. Bu alet: ölü
 * slug istendiğinde TEK yapısal satır → `leaderboard.olu_slug { slug, appBuild }`.
 *
 * ═══ YASALAR ═══════════════════════════════════════════════════════════
 *  Y1 Ölü slug → satır TAM BİR KEZ; yük `{ slug, appBuild }`; boş tahta döner
 *     (400 YOK — Guideline 2.1, eski istemci).
 *  Y2 Canlı slug (lfa · streak · market · mindleague) → satır YOK.
 *  Y3 PII YOK — yük anahtarları tam olarak `slug` + `appBuild`.
 *  Y4 appBuild yoksa `null` — uydurma yok.
 *  Y5 appBuild User-Agent'tan (`CryptoHighway/<build> CFNetwork/…`); ham UA
 *     çıktıya geçmez; kontrolör ayrıştırıp servise geçirir.
 *  VAKUM: liste boşsa KIRMIZI; liste ↔ switch parite (getEmptyLeaderboard'a
 *     düşen `case` etiketleri = liste — iOS muhurlu_tahta_guard ile aynı desen).
 */
import fs from 'fs';
import path from 'path';
import type { Response } from 'express';
import logger from '../../src/core/config/logger';
import prisma from '../../src/core/config/db';
import type { AuthRequest } from '../../src/core/types/request';
import type { ListItemRequest } from '../../src/core/types/schema';
import { getLeaderboard } from '../../src/features/leaderboard/leaderboard.service';
import { getLeaderboardHandler } from '../../src/features/leaderboard/leaderboard.controller';
import { OLU_TAHTA_SLUGLARI, OLU_SLUG_OLAYI, appBuildFromUserAgent } from '../../src/features/leaderboard/olu-slug';
import { resetDatabase } from '../utils/resetDatabase';

const SERVIS = path.join(process.cwd(), 'src/features/leaderboard/leaderboard.service.ts');
const CANLI = ['lfa', 'streak', 'market', 'mindleague'];
const UA = 'CryptoHighway/362 CFNetwork/1568.100.1 Darwin/24.0.0';

const req = (): ListItemRequest =>
  ({ query: { size: 20, limit: 20, query: 'periodType==DAILY' } } as unknown as ListItemRequest);

function casus() {
  return jest.spyOn(logger, 'info').mockImplementation((() => logger) as never);
}
function oluCagrilar(spy: jest.SpyInstance): unknown[][] {
  return spy.mock.calls.filter(c => c[0] === OLU_SLUG_OLAYI);
}
/** Yorumları düşür — iOS nöbetinin `yorumsuz` mantığıyla aynı amaç. */
function yorumsuz(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      if (i < 0) return l;
      const once = l.slice(0, i);
      return (once.match(/'/g) ?? []).length % 2 === 1 ? l : once;
    })
    .join('\n');
}

beforeAll(async () => {
  await resetDatabase();
}, 120_000);
afterAll(async () => {
  await prisma.$disconnect();
});

describe('VAKUM — ölü slug listesi', () => {
  it('liste BOŞ DEĞİL', () => {
    expect(OLU_TAHTA_SLUGLARI.length).toBeGreaterThan(0);
  });

  it('liste ↔ switch parite: getEmptyLeaderboard’a düşen case etiketleri = liste', () => {
    const kod = yorumsuz(fs.readFileSync(SERVIS, 'utf8'));
    const m = /((?:\s*case\s+'[a-zA-Z]+'\s*:)+)\s*return\s+getEmptyLeaderboard/.exec(kod);
    expect(m).not.toBeNull();
    const etiketler = [...m![1].matchAll(/case\s+'([a-zA-Z]+)'/g)].map(x => x[1]).sort();
    expect(etiketler).toEqual([...OLU_TAHTA_SLUGLARI].sort());
  });
});

describe('Y1/Y3/Y4 — ölü slug → TEK yapısal satır, PII yok', () => {
  it.each([...OLU_TAHTA_SLUGLARI])('%s → logger.info(leaderboard.olu_slug, { slug, appBuild }) bir kez; boş tahta', async slug => {
    const spy = casus();
    try {
      const r = await getLeaderboard(slug, req(), { appBuild: '362' });
      expect(r.data).toEqual([]);
      const c = oluCagrilar(spy);
      expect(c).toHaveLength(1);
      expect(c[0][1]).toEqual({ slug, appBuild: '362' });
    } finally {
      spy.mockRestore();
    }
  });

  it('Y3: yük anahtarları TAM OLARAK slug + appBuild (userId/e-posta/IP/UA yok)', async () => {
    const spy = casus();
    try {
      await getLeaderboard(OLU_TAHTA_SLUGLARI[0], req(), { appBuild: '362' });
      const yuk = oluCagrilar(spy)[0][1] as Record<string, unknown>;
      expect(Object.keys(yuk).sort()).toEqual(['appBuild', 'slug']);
    } finally {
      spy.mockRestore();
    }
  });

  it('Y4: build bilinmiyorsa appBuild=null — üçüncü argüman verilmese de', async () => {
    const spy = casus();
    try {
      await getLeaderboard(OLU_TAHTA_SLUGLARI[0], req());
      await getLeaderboard(OLU_TAHTA_SLUGLARI[1], req(), {});
      const c = oluCagrilar(spy);
      expect(c).toHaveLength(2);
      expect(c[0][1]).toEqual({ slug: OLU_TAHTA_SLUGLARI[0], appBuild: null });
      expect(c[1][1]).toEqual({ slug: OLU_TAHTA_SLUGLARI[1], appBuild: null });
    } finally {
      spy.mockRestore();
    }
  });
});

describe('Y2 — canlı slug → satır YOK', () => {
  it.each(CANLI)('%s', async slug => {
    const spy = casus();
    try {
      await getLeaderboard(slug, req(), { appBuild: '362' });
      expect(oluCagrilar(spy)).toHaveLength(0);
    } finally {
      spy.mockRestore();
    }
  });
});

describe('Y5 — appBuild User-Agent’tan', () => {
  it.each<[string | undefined, string | null]>([
    [UA, '362'],
    ['CryptoHighway/1.2 CFNetwork/1568.100.1 Darwin/24.0.0', '1.2'],
    ['  CryptoHighway/7 CFNetwork/1 Darwin/2', '7'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X)', null],
    ['CryptoHighwayX/362 CFNetwork/1', null],
    ['', null],
    [undefined, null],
  ])('%s → %s', (ua, bekl) => {
    expect(appBuildFromUserAgent(ua)).toBe(bekl);
  });

  it('kontrolör UA’yı ayrıştırıp servise geçirir — satırda appBuild=362, ham UA yok', async () => {
    const spy = casus();
    try {
      const fakeReq = {
        params: { title: OLU_TAHTA_SLUGLARI[2] },
        query: {},
        get: (h: string) => (h.toLowerCase() === 'user-agent' ? UA : undefined),
      } as unknown as AuthRequest;
      const json = jest.fn();
      const res = { json } as unknown as Response;
      const next = jest.fn();
      await getLeaderboardHandler(fakeReq, res, next);
      expect(next).not.toHaveBeenCalled();
      expect(json).toHaveBeenCalledTimes(1);
      const c = oluCagrilar(spy);
      expect(c).toHaveLength(1);
      expect(c[0][1]).toEqual({ slug: OLU_TAHTA_SLUGLARI[2], appBuild: '362' });
      expect(JSON.stringify(c[0][1])).not.toContain('CFNetwork');
    } finally {
      spy.mockRestore();
    }
  });
});
