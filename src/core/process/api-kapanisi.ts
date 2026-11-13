/**
 * API süreci kapanış işçileri — HTTP + WebSocket (X219, 2026-11-13)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * `server.ts` bunları X207'nin ortak kapanışına (`surec-kapanisi.ts`) verir:
 *  · `http`: yeni bağlantı alınmaz (`server.close`), boştaki keep-alive soketler kapanır; UÇUŞTAKİ istek yanıtını
 *    verip biter, bağlantısı boşa düşünce kapatılır (`BOSTA_KAPAT_MS`) — ya da ortak son tarih dolar.
 *  · `ws`: her istemciye 1001 «going away»; el sıkışmayı bitirmeyen `WS_KESME_MS` sonra kesilir ki HTTP kapanışı
 *    açık bir sokete takılmasın.
 */
import type http from 'http';
import type { WebSocketServer } from 'ws';

import type { Durdurucu } from './surec-kapanisi';

export const WS_KESME_MS = 2_000;
/** Kapanış sürerken boşa düşen keep-alive bağlantıların kapatılma aralığı. */
export const BOSTA_KAPAT_MS = 50;

export function apiKapanisIscileri(server: http.Server, wss: WebSocketServer, kesmeMs = WS_KESME_MS): Durdurucu[] {
  return [
    {
      ad: 'http',
      dur: () =>
        new Promise<void>((bitti) => {
          // Uçuştaki istek yanıtını verince bağlantısı keep-alive ile BOŞTA kalır ve `close`u son tarihe dek bekletir
          // (X219 A1 bunu yakaladı) → kapanış sürdükçe boşa düşenler de kapatılır.
          const bosalt = setInterval(() => server.closeIdleConnections(), BOSTA_KAPAT_MS);
          bosalt.unref();
          server.close(() => {
            clearInterval(bosalt);
            bitti();
          }); // Node ≥ 19: `close` o an boştaki bağlantıları kendisi kapatır (ayrı çağrı eşdeğer mutanttı, X219 h03)
        }),
    },
    {
      ad: 'ws',
      dur: () =>
        new Promise<void>((bitti) => {
          for (const c of wss.clients) c.close(1001, 'server shutdown');
          const kes = setTimeout(() => wss.clients.forEach((c) => c.terminate()), kesmeMs);
          kes.unref();
          wss.close(() => {
            clearTimeout(kes);
            bitti();
          });
        }),
    },
  ];
}
