/**
 * #199 (K02) · WS canlılık nabzı — gerçek `http.Server` + `WebSocketServer`
 * (yerel port 0; emsal `tests/workers/x219-api-kapanisi.test.ts`). Firebase/DB yok.
 *
 * N1 pong vermeyen istemci ≤ 2 turda terminate · N2 normal istemci açık kalır ·
 * N3 `wss.close()` / durdurucu interval'i temizler (tur durur).
 */
import fs from 'fs';
import http from 'http';
import path from 'path';
import type { AddressInfo } from 'net';
import WebSocket, { WebSocketServer } from 'ws';
import { WS_NABIZ_MS, wsNabziKur } from '../../src/sockets/wsNabiz';

const ARALIK = 100;
const bekle = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function kur() {
  const server = http.createServer();
  const wss = new WebSocketServer({ server });
  await new Promise<void>((c) => server.listen(0, '127.0.0.1', () => c()));
  const url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { server, wss, url };
}

async function kapat(server: http.Server, wss: WebSocketServer) {
  for (const ws of wss.clients) ws.terminate();
  await new Promise<void>((c) => wss.close(() => c()));
  await new Promise<void>((c) => server.close(() => c()));
}

const acik = (ws: WebSocket) => new Promise<void>((c, r) => { ws.once('open', () => c()); ws.once('error', r); });

describe('#199 WS nabzı', () => {
  it('varsayılan aralık 30 sn', () => {
    expect(WS_NABIZ_MS).toBe(30_000);
  });

  it('N1: pong vermeyen istemci en geç 2 turda terminate edilir', async () => {
    const { server, wss, url } = await kur();
    const durdur = wsNabziKur(wss, ARALIK);
    try {
      const ws = new WebSocket(url, { autoPong: false });
      const kapandi = new Promise<number>((c) => ws.once('close', () => c(Date.now())));
      await acik(ws);
      const bas = Date.now();
      expect(wss.clients.size).toBe(1);
      const an = await Promise.race([kapandi, bekle(ARALIK * 2 + 150).then(() => -1)]);
      expect(an).toBeGreaterThan(0);
      expect(an - bas).toBeLessThanOrEqual(ARALIK * 2 + 150);
      await bekle(20);
      expect(wss.clients.size).toBe(0);
    } finally {
      durdur();
      await kapat(server, wss);
    }
  });

  it('N2: normal istemci (autoPong açık) 5 tur boyunca açık kalır', async () => {
    const { server, wss, url } = await kur();
    const durdur = wsNabziKur(wss, ARALIK);
    try {
      const ws = new WebSocket(url);
      let kapandi = false;
      ws.once('close', () => { kapandi = true; });
      await acik(ws);
      await bekle(ARALIK * 5 + 50);
      expect(kapandi).toBe(false);
      expect(wss.clients.size).toBe(1);
      ws.close();
    } finally {
      durdur();
      await kapat(server, wss);
    }
  });

  it('N3: wss.close() → close olayında interval temizlenir', async () => {
    const { server, wss, url } = await kur();
    const temizle = jest.spyOn(global, 'clearInterval');
    try {
      wsNabziKur(wss, ARALIK);
      const ws = new WebSocket(url);
      await acik(ws);
      let ping = 0;
      ws.on('ping', () => { ping += 1; });
      await bekle(ARALIK * 2 + 50);
      expect(ping).toBeGreaterThanOrEqual(1); // VAKUM: nabız gerçekten atıyordu
      // ws 8: harici sunucuda `close` olayı bütün istemciler kapanınca gelir.
      const kapandi = new Promise<void>((c) => wss.once('close', () => c()));
      const onceTemizle = temizle.mock.calls.length;
      wss.close();
      for (const s of wss.clients) s.terminate();
      await kapandi;
      expect(temizle.mock.calls.length).toBeGreaterThan(onceTemizle);
      const once = ping;
      await bekle(ARALIK * 3);
      expect(ping).toBe(once);
    } finally {
      temizle.mockRestore();
      await new Promise<void>((c) => server.close(() => c()));
    }
  });

  it('N3b: dönen durdurucu da turu durdurur', async () => {
    const { server, wss, url } = await kur();
    const durdur = wsNabziKur(wss, ARALIK);
    const ws = new WebSocket(url);
    await acik(ws);
    let ping = 0;
    ws.on('ping', () => { ping += 1; });
    await bekle(ARALIK * 2 + 50);
    expect(ping).toBeGreaterThanOrEqual(1);
    durdur();
    const once = ping;
    await bekle(ARALIK * 3);
    expect(ping).toBe(once);
    ws.close();
    await kapat(server, wss);
  });

  it('istemci mesajı da canlılık sayılır (autoPong kapalı ama mesaj atan istemci düşmez)', async () => {
    const { server, wss, url } = await kur();
    const durdur = wsNabziKur(wss, ARALIK);
    try {
      const ws = new WebSocket(url, { autoPong: false });
      let kapandi = false;
      ws.once('close', () => { kapandi = true; });
      await acik(ws);
      const t = setInterval(() => ws.send('{"type":"ping"}'), ARALIK / 2);
      await bekle(ARALIK * 4);
      clearInterval(t);
      expect(kapandi).toBe(false);
      ws.close();
    } finally {
      durdur();
      await kapat(server, wss);
    }
  });
});

// Denetçi RET 050fcdf2 şart 2 (M8): nabzı canlı sunucuya bağlayan tek satır testsizdi; sökülse
// bütün testler yeşil kalırdı. Kaynak nöbeti (emsal x325): yorumlar atılır, satır
// `initWebSocketServer` gövdesinde ve bağlantı işleyicisinden ÖNCE olmalı.
describe('#199 nabız canlı WS sunucusuna bağlı (M8)', () => {
  it('initWebSocketServer `wsNabziKur(wss)` çağırır, `wss.on(\'connection\'` satırından önce', () => {
    const k = fs
      .readFileSync(path.join(__dirname, '../../src/sockets/wssOnline.ts'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    expect(k).toMatch(/import \{ wsNabziKur \} from '\.\/wsNabiz';/);
    const bas = k.indexOf('export function initWebSocketServer(wss: WebSocketServer) {');
    expect(bas).toBeGreaterThan(-1);
    const govde = k.slice(bas, k.indexOf('\n}\n', bas));
    const nabiz = govde.indexOf('wsNabziKur(wss);');
    const baglanti = govde.indexOf("wss.on('connection'");
    expect(nabiz).toBeGreaterThan(-1);
    expect(baglanti).toBeGreaterThan(-1);
    expect(nabiz).toBeLessThan(baglanti);
    expect(govde.split('wsNabziKur(').length - 1).toBe(1); // tek kurulum, çift aralık yok
  });
});
