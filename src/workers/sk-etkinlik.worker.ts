/**
 * SK EVENTS WORKER'I (M3-S4-B) — olay piyasalarının kilidi ve çözümü.
 *
 * 10 sn'de bir `piyasalariIsle`: vadesi gelmiş piyasaları kilitler ve çözer
 * (`M3-MIMARI-NOTU.md` §4.2). Her okuma aynı fonksiyonu tembel yedek olarak
 * çağırır; ikisi yarışırsa satır kilidi (`FOR UPDATE`) + durum geçişi
 * denetimi birini boş döndürür, ödeme anahtarı idempotenttir.
 *
 * Çözüm fiyatı `resolvesAt` ANININ tikidir ve 1 sn tikler 10 dk saklanır:
 * worker 10 dk'dan uzun durursa fiyat ölçülemez → VOID + iade (uydurma yok).
 *
 * Bayrak kapalıyken piyasa kurulmaz (API cron'u), dolayısıyla işlenecek
 * satır yoktur; döngü iki boş sorguyla döner.
 */
import logger from '../core/config/logger';
import { etkinlikFiyatKaynagi } from '../features/sk-etkinlik/etkinlik.fiyat';
import { piyasalariIsle } from '../features/sk-etkinlik/etkinlik.service';
import { ucustakiIs } from '../core/process/surec-kapanisi';

export const SK_ETKINLIK_ARALIK_MS = 10_000;

let calisiyor = false;
let zamanlayici: NodeJS.Timeout | null = null;

export function startSkEtkinlikWorker(): () => void {
  if (zamanlayici) return () => undefined;
  const kaynak = etkinlikFiyatKaynagi();
  zamanlayici = setInterval(() => {
    if (calisiyor) return; // önceki tur sürüyorsa üst üste binmez
    calisiyor = true;
    ucustakiIs(piyasalariIsle(kaynak, new Date()))
      .then((r) => {
        if (r.kilitlenen + r.cozulen + r.iptal > 0) logger.info('[SkEtkinlik] işlendi', r);
      })
      .catch((error) => logger.error('[SkEtkinlik] tur hatası', { error: String((error as Error)?.message ?? error) }))
      .finally(() => {
        calisiyor = false;
      });
  }, SK_ETKINLIK_ARALIK_MS);
  logger.info('[SkEtkinlik] döngü ayakta (10 sn; kilit + çözüm)');
  return () => {
    if (zamanlayici) clearInterval(zamanlayici);
    zamanlayici = null;
  };
}
