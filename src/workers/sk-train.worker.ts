/**
 * SK TRAIN WORKER — oyuncu yokken açık turları yürütür (TS-1, 2026-10-02) —
 * TRAIN-MIMARI-NOTU §3.6 · DERSLER KARAR 5 + 33.
 *
 * `sk-arcade.worker.ts` kalıbı: `tikle()` test edilebilir (enjekte saat),
 * `setInterval` + `mesgul` (tikler üst üste binmez), periyot 1 sn. BullMQ ve
 * cron yok (SK emsali; API süreci yüklenmez).
 *
 * Her tik: açık turlar (sembol, aralık) gruplarına ayrılır; aralık sınırı +
 * `MUM_GECIKME_MS` geçmiş ve sıradaki mumu bekleyen grup için Binance geçmiş
 * kaydından KAPANMIŞ mumlar sırayla alınır, turlara verilir; kaynak veremezse
 * aralıklı yeniden deneme, `GERI_DOLUM_DENEME` sonra VOID (`mum.service.ts`).
 * Bayrak kapısı YOK: testçinin (`allowUserIds`) açtığı tur da yürümeli;
 * açık tur yoksa tik tek bir indeksli sorgudur, kaynağa istek gitmez.
 *
 * TS-1b: tik başında kopuş taraması (kalıp yüklemi, "-" aralık dahil) ·
 * örnek akışlı turlar (`1s`) canlı `1s` örnekleri + boşlukta Binance
 * aggTrades ile · mum içi sıra isteyen mum yerine aggTrades (`mum.service.ts`).
 *
 * Ölçüm: iş yapan tik `sk.train.tick.duration` basar; boş tik sessiz.
 */
import logger from '../core/config/logger';
import { redisCanliOrnekler } from '../features/sk-train/canli.fiyat';
import { MumHatti, binanceIslemKaydi, binanceMumKaynagi, type TikSonucu } from '../features/sk-train/mum.service';
import { turServisi } from '../features/sk-train/tur.service';

export const SK_TRAIN_TIK_MS = 1_000;

/** Tek tik. */
export async function tikle(hat: MumHatti, now: Date = new Date()): Promise<TikSonucu> {
  const bas = Date.now();
  const s = await hat.tikle(now);
  if (s.sorgu > 0 || s.kopusVoid > 0) logger.info('sk.train.tick.duration', { durationMs: Date.now() - bas, ...s });
  return s;
}

export const varsayilanHat = (): MumHatti =>
  new MumHatti(turServisi(), binanceMumKaynagi(), { canli: redisCanliOrnekler(), islemKaydi: binanceIslemKaydi() });

export function startSkTrainWorker(hat: MumHatti = varsayilanHat(), periyotMs = SK_TRAIN_TIK_MS): () => void {
  let mesgul = false;
  let ustUsteHata = 0;
  const zamanlayici = setInterval(() => {
    if (mesgul) return;
    mesgul = true;
    tikle(hat)
      .then(() => {
        ustUsteHata = 0;
      })
      .catch((error) => {
        ustUsteHata += 1;
        logger.error('sk.train.tick_failed', { ustUsteHata, error: String((error as Error)?.message ?? error) });
      })
      .finally(() => {
        mesgul = false;
      });
  }, periyotMs);
  logger.info('[SkTrainWorker] started', { periyotMs });
  return () => clearInterval(zamanlayici);
}
