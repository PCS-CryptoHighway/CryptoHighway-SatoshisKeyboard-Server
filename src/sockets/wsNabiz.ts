/**
 * #199 (K02) · WebSocket canlılık nabzı — sunucu tarafı ping/pong.
 *
 * Kusur: `src/sockets` + `server.ts`'te `.ping(` / `pong` / `isAlive` yoktu; tek
 * `terminate` kapanıştaydı (`core/process/api-kapanisi.ts`). Ağ değiştiren
 * mobil oyuncunun yarı açık soketi `wssOnline.ts` `clients` Map'inde ve
 * `ws:online_users` Redis kümesinde kalıyordu → `onlineCount` şişiyor, fanout
 * boşa gidiyor, `lfa-decay.worker` ölü oturumun combo decay'ini donduruyor.
 *
 * Kural: her `aralikMs`'de bir; önceki turdan beri pong (ya da mesaj) gelmeyen
 * soket `terminate()` edilir, ötekine `isAlive=false` + `ping()`. `terminate()`
 * `close` olayını ateşler → `wssOnline.ts`'in mevcut close işleyicisi
 * (`clients.delete`, `kapanistaTemizle`, `broadcastOnlineCount`) aynen koşar.
 * Tarayıcı, URLSession ve OkHttp sunucu ping'ine pong'u kendiliğinden verir →
 * istemci değişikliği gerekmez. iOS'un kendi ping'i de mesaj/pong olarak sayılır.
 */
import type { WebSocket, WebSocketServer } from 'ws';

export const WS_NABIZ_MS = 30_000;

type NabizliSoket = WebSocket & { isAlive?: boolean };

/** Nabzı kurar; dönen fonksiyon durdurur. `wss.close()` da durdurur. */
export function wsNabziKur(wss: WebSocketServer, aralikMs: number = WS_NABIZ_MS): () => void {
  const canli = (ws: NabizliSoket) => {
    ws.isAlive = true;
  };

  wss.on('connection', (ws: NabizliSoket) => {
    ws.isAlive = true;
    ws.on('pong', () => canli(ws));
    ws.on('message', () => canli(ws));
  });

  let zamanlayici: ReturnType<typeof setInterval> | null = setInterval(() => {
    for (const ws of wss.clients as Set<NabizliSoket>) {
      if (ws.isAlive === false) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      try {
        ws.ping();
      } catch {
        // Kapanmakta olan soket: bir sonraki turda `isAlive=false` ile düşer.
      }
    }
  }, aralikMs);
  zamanlayici.unref?.();

  const durdur = () => {
    if (zamanlayici) {
      clearInterval(zamanlayici);
      zamanlayici = null;
    }
  };
  wss.on('close', durdur);
  return durdur;
}
