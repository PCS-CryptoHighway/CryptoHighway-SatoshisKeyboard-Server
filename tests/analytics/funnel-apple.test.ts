/**
 * HUNİ — Apple inceleme trafiği (src=apple) paydadan DÜŞER (2026-09-05, HAT ⑮ · K1'')
 *
 * Ölçüldü: 30 günün "81 dış kurulumu"nun 77'si Apple'ın beta inceleme makineleri
 * (139.178.128.0/17); aktivasyon paydasının ~%59'u buydu. Ingest `src=apple`
 * damgalar; huni o kimlikleri her adımdan düşer ve `excludedApple` ile SAYAR
 * (sessizce değil, gözün önünde).
 *
 * MUTASYON: `for (const id of appleIds) s.delete(id)` satırı silinir ⇒ T1 kırmızı
 * (base 2 olur); `appleIds.add` silinir ⇒ T1 kırmızı (excludedApple 0).
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { computeFunnel } from '../../src/features/analytics/funnel.service';
import { gercekSaatte } from '../utils/gercek-saat';

const satir = (install: string, event: string, ek: Record<string, unknown> = {}) =>
  prisma.uiErrorLog.create({
    data: {
      message: `funnel ${event}`,
      meta: { event, install_id: install, sim: '0', dbg: '0', platform: 'ios', build: '290', ...ek },
    },
  });

describe("K1'' — huni Apple inceleme kimliklerini düşer", () => {
  beforeAll(async () => {
    await resetDatabase();
  }, 120_000);

  it('🔴 T1 src=apple satırı taşıyan kimlik hiçbir adımda sayılmaz; excludedApple onu sayar', async () => {
    await satir('INSAN-0001-xxxx', 'app_launch');
    await satir('APPLE-0001-xxxx', 'app_launch', { src: 'apple' });
    await satir('APPLE-0001-xxxx', 'reached_game'); // damgasız satır — kimlik yine dışlanır
    const r = await computeFunnel(30);
    await gercekSaatte(async () => { // Postgres now() ↔ süreç saati: kaydırmada ölçülmez (Blok 136)
      expect(r.excludedApple).toBe(1);
      expect(r.base).toBe(1);
    });
    const reached = r.steps.find((s) => s.event === 'reached_game');
    expect(reached?.people ?? 0).toBe(0);
  });
});
