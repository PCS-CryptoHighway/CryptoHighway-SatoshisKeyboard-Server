/**
 * SK efsane cron'ları (M3 · S3-B, 2026-09-28) — `scheduler.ts` bağlar.
 *
 *  · `sk.vote.settle`     Pazartesi 00:00 UTC — oyları say, kilitleri iade et
 *  · `sk.council.snapshot` her gün 00:05 UTC — günün konseyini yaz
 *  · `sk.season.roll`     her gün 00:15 UTC — vadesi gelen sezonu kapat
 *
 * Modül kapalıyken (şemsiye ya da `SK_LEGEND_ENABLED`) iş HİÇBİR ŞEY yazmaz:
 * kapalı bir modülün sezonu başlamaz. Dönüş değeri okunur ve loglanır;
 * "tamamlandı" yalnız iş gerçekten koştuysa yazılır.
 */
import logger from '../core/config/logger';
import { bayrakAcikMi, SK_KAPI_BAYRAGI } from '../features/sk/sk.service';
import { konseyFotografi, oylariKapat, sezonDevri, SK_EFSANE_BAYRAGI } from '../features/sk-efsane/efsane.service';

export async function efsaneAcikMi(): Promise<boolean> {
  return (await bayrakAcikMi(SK_KAPI_BAYRAGI)) && (await bayrakAcikMi(SK_EFSANE_BAYRAGI));
}

async function kapiyla<T>(ad: string, is: () => Promise<T>): Promise<T | null> {
  try {
    if (!(await efsaneAcikMi())) return null;
    const r = await is();
    logger.info(`cron:${ad}.completed`, { sonuc: r as unknown as Record<string, unknown> });
    return r;
  } catch (err) {
    // Düşen iş "tamamlandı" demez; bir sonraki tik (ya da okuma ucu) aynı işi yeniden dener.
    logger.error(`cron:${ad}.failed`, { error: err instanceof Error ? err.message : String(err) });
    return null;
  }
}

export const processSkVoteSettle = () => kapiyla('sk.vote.settle', () => oylariKapat(new Date()));
export const processSkCouncilSnapshot = () => kapiyla('sk.council.snapshot', () => konseyFotografi(new Date()));
export const processSkSeasonRoll = () => kapiyla('sk.season.roll', () => sezonDevri(new Date()));
