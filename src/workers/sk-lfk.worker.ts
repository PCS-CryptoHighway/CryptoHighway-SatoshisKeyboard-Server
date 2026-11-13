/**
 * SK LFK WORKER — LSA odak seanslarının bitişi + süresi dolan LASER koşuları (M4 · S5-a, 2026-09-29)
 *
 * M4-MIMARI-NOTU §4.2: 1 sn döngü, tek worker süreci (`run-worker.ts`, arcade
 * emsali; BullMQ değil). Her tik: vadesi gelen (`endsAt`) ya da equity'si
 * 1 $'ın altına inen açık seansları bitirir (`odaklariIsle`), 10 dk'da
 * bitmemiş LASER koşularını VOID eder (`laserleriSurele`). API tarafında
 * `GET /sk/lfk/focus/:id` tembel bitirme YEDEKtir; `FOR UPDATE` + ödeme
 * anahtarı iki yolu yarıştırmaz, ödeme bir kez.
 *
 * Ölçüm: iş yapan tik `sk.lfk.tick.duration` basar; boş tik sessiz. Hata
 * tik'i durdurmaz. Testler `tikle()`yi enjekte köprü + saatle çağırır.
 */
import logger from '../core/config/logger';
import { varsayilanKopru, type OdakTerminalKoprusu } from '../features/sk-lfk/lfk.odak-koprusu';
import { laserleriSurele, odaklariIsle } from '../features/sk-lfk/lfk.service';
import { terminalFiyatKaynagi } from '../features/sk-terminal/terminal.fiyat';
import { ucustakiIs } from '../core/process/surec-kapanisi';

export const SK_LFK_TIK_MS = 1_000;

/** Tek tik: dönüş `{ odak, laser }` = biten seans ve süpürülen koşu sayısı. */
export async function tikle(kopru: OdakTerminalKoprusu, now: Date = new Date()): Promise<{ odak: number; laser: number }> {
  const bas = Date.now();
  const odak = await odaklariIsle(kopru, now);
  const laser = await laserleriSurele(now);
  if (odak + laser > 0) logger.info('sk.lfk.tick.duration', { durationMs: Date.now() - bas, odak, laser });
  return { odak, laser };
}

export function startSkLfkWorker(kopru: OdakTerminalKoprusu = varsayilanKopru(terminalFiyatKaynagi()), periyotMs = SK_LFK_TIK_MS): () => void {
  let mesgul = false;
  let ustUsteHata = 0;
  const zamanlayici = setInterval(() => {
    if (mesgul) return;
    mesgul = true;
    ucustakiIs(tikle(kopru))
      .then(() => {
        ustUsteHata = 0;
      })
      .catch((error) => {
        ustUsteHata += 1;
        logger.error('sk.lfk.tick_failed', { ustUsteHata, error: String((error as Error)?.message ?? error) });
      })
      .finally(() => {
        mesgul = false;
      });
  }, periyotMs);
  logger.info('[SkLfkWorker] started', { periyotMs });
  return () => clearInterval(zamanlayici);
}
