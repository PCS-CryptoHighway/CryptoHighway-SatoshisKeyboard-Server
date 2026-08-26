/**
 * TAKAS SÜPÜRME — süresi dolmuş `PENDING` teklifleri kapatır (M3, 2026-08-27).
 *
 * ═══ BU CRON BİR GÜVENLİK KAPISI DEĞİL, BİR TEMİZLİKÇİDİR ════════════════
 * Süre denetimi ZATEN OKUMADA yapılıyor (`barter.service § aktifTeklif`):
 * süresi geçmiş bir teklif okunduğu anda `EXPIRED` yazılır ve yürütülemez.
 * Yani bu cron gecikse ya da hiç koşmasa bile **hiçbir takas kaçak yürümez**.
 *
 * ⚠ Ayrım bilerek yazıldı: doğruluğu bir cron'a bağlamak, cron gecikince
 * sessiz bir pencere açar — bu deponun kayıtlı sınıfı. Cron burada yalnız
 * "kimsenin bir daha dokunmadığı" satırların tabloda birikmesini engeller
 * ve oyuncunun teklif listesini dürüst tutar.
 *
 * ⚠ HATA YUTULUR: bir temizlikçi asla scheduler'ı düşüremez (tme-roll emsali).
 */
import prisma from '../core/config/db';
import logger from '../core/config/logger';

export type BarterSupurmeSonucu = { expired: number; skipped?: boolean };

export async function processExpiredBarters(
  now: Date = new Date(),
): Promise<BarterSupurmeSonucu> {
  try {
    // DAR WHERE: `[status, expiresAt]` indeksli — tablo taraması yok.
    const sonuc = await prisma.barter.updateMany({
      where: { status: 'PENDING', expiresAt: { lte: now } },
      data: { status: 'EXPIRED' },
    });
    // Sessiz varsayılan: iş yoksa log yok (prod log gürültüsü yasak).
    if (sonuc.count > 0) {
      logger.info('barter.expiry.batch', { expired: sonuc.count });
    }
    return { expired: sonuc.count };
  } catch (err) {
    logger.error('barter.expiry.batch_failed', { err: String(err) });
    return { expired: 0, skipped: true };
  }
}
