/**
 * FAZ-3 — Season rollover (Highway Pass). SADECE `status` yönetir; `active`
 * bayrağı admin'in dark-launch kararıdır (getActiveSeason çift kapı: status
 * ACTIVE + active true). İdempotent updateMany'ler → tekrar çalıştırma güvenli.
 *
 *  - endsAt geçmiş ACTIVE sezon → ENDED (HXP zaten sezon-scoped, sıfırlama
 *    gerekmez: yeni sezonun UserSeasonProgress'i ayrı satır).
 *  - startsAt gelmiş SCHEDULED sezon (pencere içinde) → ACTIVE.
 */

import prisma from '../core/config/db';
import logger from '../core/config/logger';

export async function processSeasonRollover(now: Date = new Date()): Promise<void> {
  try {
    const ended = await prisma.seasonDefinition.updateMany({
      where: { status: 'ACTIVE', endsAt: { lte: now } },
      data: { status: 'ENDED' },
    });

    const activated = await prisma.seasonDefinition.updateMany({
      where: { status: 'SCHEDULED', startsAt: { lte: now }, endsAt: { gt: now } },
      data: { status: 'ACTIVE' },
    });

    if (ended.count > 0 || activated.count > 0) {
      logger.info('season.rollover', { ended: ended.count, activated: activated.count });
    }
  } catch (err) {
    logger.error('season.rollover_failed', { err: String(err) });
  }
}
