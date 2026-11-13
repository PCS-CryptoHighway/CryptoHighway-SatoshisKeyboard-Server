/**
 * SK ARCADE WORKER — 22 havuzun kilit/kapanış işleyicisi (M3 · S4-A, 2026-09-28)
 *
 * Neden: uyanış turunda kilit/kapanış API sürecinde `setTimeout` ile
 * kuruluyordu — süreç yeniden başlayınca kayboluyor, 22 havuzda her okumada
 * tembel işleme yetmiyordu (M3-MIMARI-NOTU §1.1 G4). Tek kanonik yol (S8):
 * bu worker 1 sn'de bir `turleriIsle` çağırır; API tarafındaki tembel
 * işleme YEDEK kalır (worker ölüyse tur yine `lockAt`/`closeAt` ANININ
 * fiyatıyla kapanır; `FOR UPDATE` iki yolu yarıştırmaz, ödeme bir kez).
 *
 * Ölçüm: `olcumlu()` cron'ları içindir (scheduler); burada aynı disiplin —
 * iş yapan her tik `sk.arcade.tick.duration` satırı basar (`durationMs`,
 * `islenen`), boş tik sessizdir (1 Hz log gürültüsü olmaz). Hata tik'i
 * durdurmaz, bir sonraki saniye yeniden dener; üst üste hata sayılır.
 *
 * Testler `tikle()`yi enjekte saatle çağırır; döngü test ortamında kurulmaz.
 */
import logger from '../core/config/logger';
import { redisArcadeKaynagi, type ArcadeFiyatKaynagi } from '../features/sk-arcade/arcade.fiyat';
import { turleriIsle } from '../features/sk-arcade/arcade.service';
import { ucustakiIs } from '../core/process/surec-kapanisi';

export const SK_ARCADE_TIK_MS = 1_000;

/** Tek tik: vadesi gelmiş turları işler; işlenen tur sayısını döner. */
export async function tikle(kaynak: ArcadeFiyatKaynagi, now: Date = new Date()): Promise<number> {
  const bas = Date.now();
  const islenen = await turleriIsle(kaynak, now);
  if (islenen > 0) logger.info('sk.arcade.tick.duration', { durationMs: Date.now() - bas, islenen });
  return islenen;
}

export function startSkArcadeWorker(kaynak: ArcadeFiyatKaynagi = redisArcadeKaynagi(), periyotMs = SK_ARCADE_TIK_MS): () => void {
  let mesgul = false;
  let ustUsteHata = 0;
  const zamanlayici = setInterval(() => {
    if (mesgul) return; // önceki tik bitmediyse üst üste binme
    mesgul = true;
    ucustakiIs(tikle(kaynak))
      .then(() => {
        ustUsteHata = 0;
      })
      .catch((error) => {
        ustUsteHata += 1;
        logger.error('sk.arcade.tick_failed', { ustUsteHata, error: String((error as Error)?.message ?? error) });
      })
      .finally(() => {
        mesgul = false;
      });
  }, periyotMs);
  logger.info('[SkArcadeWorker] started', { periyotMs });
  return () => clearInterval(zamanlayici);
}
