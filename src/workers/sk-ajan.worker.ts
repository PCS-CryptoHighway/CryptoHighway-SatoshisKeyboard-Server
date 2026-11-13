/**
 * SK AJAN WORKER — SK·AI izleme/koşul uyarıları + üç an (S6 · sk-ajan, 2026-10-01)
 *
 * Tek worker süreci (`run-worker.ts`, arcade/lfk emsali; BullMQ değil). Üç ritim:
 *  · 1 sn  `fiyatTik`  — hızlı hareket · koşul · likidasyon yakın
 *  · 10 sn `boardTik`  — ilk 100'den düşüş (prototip `engine.ts:331` aralığı)
 *  · 60 sn `kesimTara` — kesim haberi yedeği; hızlı yol `sk:update` aboneliği
 *    (`sk:cutoff {windowStart}`)
 * Bayrak kapalıyken tikler iş yapmaz (`herhangiAcikMi`). Hata tiki durdurmaz;
 * üst üste hata sayılır. İş yapan tik `sk.ajan.tick.duration` basar.
 */
import logger from '../core/config/logger';
import { subscriber } from '../core/config/redis';
import { AjanIzleyici, SK_YAYIN_KANALI } from '../features/sk-ajan/ajan.izleyici';
import { ucustakiIs } from '../core/process/surec-kapanisi';

export const SK_AJAN_FIYAT_MS = 1_000;
export const SK_AJAN_BOARD_MS = 10_000;
export const SK_AJAN_KESIM_MS = 60_000;

function ritim(ad: string, periyotMs: number, is: () => Promise<Record<string, unknown>>): NodeJS.Timeout {
  let mesgul = false;
  let ustUsteHata = 0;
  return setInterval(() => {
    if (mesgul) return;
    mesgul = true;
    const bas = Date.now();
    ucustakiIs(is())
      .then((sonuc) => {
        ustUsteHata = 0;
        const sayilar = Object.values(sonuc).filter((v) => typeof v === 'number') as number[];
        if (sayilar.some((n) => n > 0)) logger.info('sk.ajan.tick.duration', { ad, durationMs: Date.now() - bas, ...sonuc });
      })
      .catch((error) => {
        ustUsteHata += 1;
        logger.error('sk.ajan.tick_failed', { ad, ustUsteHata, error: String((error as Error)?.message ?? error) });
      })
      .finally(() => {
        mesgul = false;
      });
  }, periyotMs);
}

export function startSkAjanWorker(izleyici: AjanIzleyici = new AjanIzleyici()): () => void {
  const zamanlayicilar = [
    ritim('fiyat', SK_AJAN_FIYAT_MS, () => izleyici.fiyatTik()),
    ritim('board', SK_AJAN_BOARD_MS, () => izleyici.boardTik()),
    ritim('kesim', SK_AJAN_KESIM_MS, () => izleyici.kesimTara()),
  ];
  // Hızlı yol: kesim runner'ı `sk:cutoff` yayınlayınca hemen haber. En iyi çaba —
  // abonelik kurulamazsa 60 sn'lik tarama aynı mesajları yazar.
  subscriber
    .subscribe(SK_YAYIN_KANALI, (message) => {
      izleyici.kanalMesaji(message).catch((error) => logger.error('sk.ajan.cutoff_message_failed', { error: String((error as Error)?.message ?? error) }));
    })
    .catch((error) => logger.warn('sk.ajan.subscribe_failed', { error: String((error as Error)?.message ?? error) }));
  logger.info('[SkAjanWorker] started', { fiyatMs: SK_AJAN_FIYAT_MS, boardMs: SK_AJAN_BOARD_MS, kesimMs: SK_AJAN_KESIM_MS });
  return () => zamanlayicilar.forEach((z) => clearInterval(z));
}
