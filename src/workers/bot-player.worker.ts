/**
 * BOT OYUNCU WORKER'I — döngüyü ayakta tutan ince kabuk.
 *
 * Cron değil, kendi kendini zamanlayan bir döngü: her tur farklı uzunlukta
 * bekler. Sabit bir cron ("her 5 dakikada bir") botların varlığını dışarıdan
 * OKUNABİLİR bir desene çevirir — leaderboard'da her tur aynı dakikada
 * hareketlenen altı isim. Rastgele bekleme bunu kırar.
 *
 * `BOTS_ENABLED` kapalıyken tur boş döner ve döngü uzun uykuya geçer; yani
 * bayrak kapalıyken maliyet neredeyse sıfırdır.
 */

import logger from '../core/config/logger';
import { botsEnabled, runBotTick } from '../features/bots/bot.runner';
import { ucustakiIs } from '../core/process/surec-kapanisi';

/** Bayrak açıkken turlar arası bekleme aralığı. */
const MIN_IDLE_MS = 45_000;
const MAX_IDLE_MS = 210_000;
/** Bayrak kapalıyken: seyrek yokla, boşuna dönme. */
const DISABLED_IDLE_MS = 300_000;

let running = false;

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export function startBotPlayerWorker(): () => void {
  if (running) return () => undefined;
  running = true;

  void (async () => {
    logger.info('[BotPlayer] döngü ayakta (BOTS_ENABLED kapalıysa boş döner)');
    // Süreç ömrü boyunca çalışır; her tur kendi hatasını yutar ki döngü ölmesin.
    while (running) {
      try {
        if (!(await botsEnabled())) {
          await sleep(DISABLED_IDLE_MS);
          continue;
        }
        await ucustakiIs(runBotTick());
      } catch (error) {
        logger.error('[BotPlayer] tur hatası', {
          error: String((error as Error)?.message ?? error),
        });
      }
      await sleep(MIN_IDLE_MS + Math.random() * (MAX_IDLE_MS - MIN_IDLE_MS));
    }
  })();
  // X207: kapanışta yeni tur başlamaz; koşan tur `ucustakiIs` ile beklenir.
  return () => {
    running = false;
  };
}
