/**
 * ÖDÜL TAHTASI KAPISI — Blok 51 (2026-10-08, KARAR 74)
 *
 * ═══ NİYE VAR ════════════════════════════════════════════════════════════
 * "Hangi tahta sıralama ödülü verir" bilgisi iki yerde ve ikisi de gevşekti:
 * cron `ACTIVE_LEADERBOARDS`'ı geziyor (doğru küme ama yalnız cron okur),
 * elle dağıtım `fetchLeaderboardRankings`in switch'ine düşüyor ve bilinmeyen
 * tahtada `default: return []` ile deftere **`SKIPPED_NO_DATA ·
 * leaderboard_empty`** yazıyordu — tahta boş değil, DESTEKLENMİYOR; defter
 * yalan söylüyordu. Ödül tanımı kapısı (`leaderboardId: z.string()`) her
 * dizeyi kabul ettiği için admin `streak` / `mindleague` / `wallet` için
 * tanım açabiliyor, kimseye ödenmiyor, oyuncu önizlemesi ise o yanlış tanımı
 * "ödül var" diye gösteriyordu (vaat var, teslim yok).
 *
 * ═══ NE YAPAR ════════════════════════════════════════════════════════════
 * Ödül verebilen tahta kümesi TEK kaynaktan türetilir (`ACTIVE_LEADERBOARDS`,
 * kopya liste yok) ve üç kapı onu okur: ödül tanımı · elle dağıtım · oyuncu
 * önizlemesi. Kümede olmayan tahta 400 `BOARD_NOT_REWARDABLE` ile YÜKSEK
 * SESLE reddedilir; her ret tek yapısal log satırı
 * (`leaderboard.reward.board_not_rewardable {leaderboardId, kapi}`, PII yok —
 * `olu-slug.ts` deseni): "saha bunu istiyor mu" ölçülür, uydurulmaz.
 *
 * ═══ STREAK ve MIND LEAGUE ÖDÜLSÜZDÜR — bu bir unutma değil, karardır ═════
 * `leaderboard.config.ts` (TME "kalıcı yasak"; streak ödülü milestone
 * tasarımında), `tme.service.ts` ("para YOK"), `tests/tme/tme.leaderboard
 * .test.ts` çivisi. Streak'in parası `mission.progress.service.ts`
 * (günlük streak P1X + milestone) — sıralama ödülü aynı davranışı ikinci kez
 * öderdi. Dayanak DERSLER KARAR 74.
 */
import logger from '../../../core/config/logger';
import { HttpError } from '../../../core/types/error';
import { ACTIVE_LEADERBOARDS } from '../leaderboard.config';

/** Sıralama ödülü verebilen tahtalar — `ACTIVE_LEADERBOARDS`'tan TÜRETİLİR, kopyalanmaz. */
export const ODUL_TAHTALARI: ReadonlySet<string> = new Set(ACTIVE_LEADERBOARDS);

export const ODULSUZ_TAHTA_OLAYI = 'leaderboard.reward.board_not_rewardable';
export const ODULSUZ_TAHTA_KODU = 'BOARD_NOT_REWARDABLE';

/** Hangi kapıdan reddedildi — ölçüm anahtarı. */
export type OdulKapisi = 'config' | 'distribute' | 'preview';

export function odulTahtasiMi(leaderboardId: string): boolean {
  return ODUL_TAHTALARI.has(leaderboardId);
}

/** Ödülsüz tahta istendi: tek yapısal satır, PII yok. */
export function odulsuzTahtaOlc(leaderboardId: string, kapi: OdulKapisi): void {
  logger.warn(ODULSUZ_TAHTA_OLAYI, { leaderboardId, kapi });
}

/**
 * Kümede değilse ölçer ve 400 fırlatır. Sessiz `[]` / `SKIPPED` yolu YOK:
 * yanlış biçimli girdi hata çıkışına gider (KARAR 74).
 */
export function odulTahtasiDogrula(leaderboardId: string, kapi: OdulKapisi): void {
  if (odulTahtasiMi(leaderboardId)) return;
  odulsuzTahtaOlc(leaderboardId, kapi);
  throw new HttpError(
    400,
    'Leaderboard does not distribute rank rewards',
    { leaderboardId, rewardable: Array.from(ODUL_TAHTALARI) },
    ODULSUZ_TAHTA_KODU,
  );
}
