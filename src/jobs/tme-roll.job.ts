/**
 * TRUE MIND (TME) — günlük pencere devri cron gövdesi (FAZ 1a-ii).
 *
 * Gövdenin kendisi `tme.service.ts` `rollTmeDays`'tir:
 *   - `pg_try_advisory_xact_lock` (tek transaction'da, commit'te kendiliğinden
 *     bırakılır) → aynı anda TEK koşucu (çok-instans güvenli),
 *   - DAR WHERE (`nextRollAt <= now`, indeksli) → çapa-agnostik, tarama yok,
 *   - 500'lük cursor CHUNK → tek sorguda tüm tablo çekilmez,
 *   - kullanıcı başına try/catch → bir kullanıcının hatası partiyi durdurmaz.
 *
 * DOĞRULUK BAĞIMLILIĞI DEĞİLDİR: `tickTme` ve `getTmeHome` kendi kullanıcısı
 * için aynı guard'larla LAZY-ROLL dener (güvenlik ağı korunur). Cron sadece
 * "hiç uğramayan" oyuncunun penceresini zamanında kapatan optimizasyondur —
 * bu yüzden hata YUTULUR ve asla scheduler'ı düşürmez.
 */

import logger from '../core/config/logger';
import { rollTmeDays, RollBatchResult } from '../features/tme/tme.service';

export async function processTmeRoll(now: Date = new Date()): Promise<RollBatchResult> {
  try {
    const result = await rollTmeDays(now);
    // Sessiz varsayılan: iş yoksa log yok (prod log gürültüsü yasak).
    if (result.processed > 0) {
      logger.info('tme.roll.batch', { processed: result.processed });
    }
    return result;
  } catch (err) {
    logger.error('tme.roll.batch_failed', { err: String(err) });
    return { processed: 0, skipped: true };
  }
}
