/**
 * X219 · API düzenli kapanışı — gerçek `http.Server` + `WebSocketServer` (yerel port 0) üstünde
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  A1 — uçuştaki HTTP isteği yarıda kesilmez: 300 ms süren istek kapanış başladıktan sonra 200 ile biter; kapanış
 *       onu bekler, sonra exit(0).
 *  A2 — kapanıştan sonra yeni bağlantı reddedilir.
 *  A3 — WS istemcisi 1001 «server shutdown» alır; el sıkışmayı bitirmeyen istemci `kesmeMs` sonra kesilir, HTTP
 *       kapanışı açık sokete takılmaz.
 *  A4 — boştaki keep-alive bağlantı kapanışı bekletmez.
 *  A5 — `server.ts` ortak kapanışı kurar: HTTP + WS + cron + binance + liquidationWatcher işçileri; Redis + Prisma
 *       kaynakları.
 */
import { readFileSync } from 'fs';
import http from 'http';
import type { AddressInfo } from 'net';
import path from 'path';
import WebSocket, { WebSocketServer } from 'ws';

import { apiKapanisIscileri } from '../../src/core/process/api-kapanisi';
import { surecKapanisiKur } from '../../src/core/process/surec-kapanisi';

const bekle = (ms: number) => new Promise<void>((c) => setTimeout(c, ms));

async function kur(gecikmeMs = 300) {
  const server = http.createServer((req, res) => {
    if (req.url === '/yavas') setTimeout(() => res.end('tamam'), gecikmeMs);
    else res.end('hizli');
  });
  const wss = new WebSocketServer({ server });
  await new Promise<void>((c) => server.listen(0, '127.0.0.1', () => c()));
  const port = (server.address() as AddressInfo).port;
  const cikis: number[] = [];
  const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  const k = surecKapanisiKur({
    isciler: apiKapanisIscileri(server, wss, 200),
    kaynaklar: [],
    logger,
    sureMs: 3_000,
    cik: (kod) => cikis.push(kod),
    sinyaller: [],
  });
  return { server, wss, port, k, cikis, logger };
}

const istek = (port: number, yol: string, agent?: http.Agent | false) =>
  new Promise<{ durum: number; govde: string }>((c, r) => {
    http
      .get({ host: '127.0.0.1', port, path: yol, agent }, (res) => {
        let g = '';
        res.on('data', (d) => (g += d));
        res.on('end', () => c({ durum: res.statusCode ?? 0, govde: g }));
      })
      .on('error', r);
  });

describe('X219 · API ortak kapanışı (gerçek sunucu)', () => {
  it('A1 + A2 uçuştaki istek biter; kapanış onu bekler; sonra yeni bağlantı reddedilir', async () => {
    const { port, k, cikis } = await kur(300);
    const yavas = istek(port, '/yavas', new http.Agent({ keepAlive: true })); // keep-alive: yanıt sonrası boşta kalan bağlantı da kapanmalı
    await bekle(50);
    const bas = Date.now();
    const kapanis = k.kapat('SIGTERM');
    const y = await yavas;
    expect(y).toEqual({ durum: 200, govde: 'tamam' });
    expect(await kapanis).toBe(0);
    expect(cikis).toEqual([0]);
    expect(Date.now() - bas).toBeGreaterThanOrEqual(200); // isteği bekledi
    await expect(istek(port, '/', false)).rejects.toMatchObject({ code: 'ECONNREFUSED' }); // yeni soket (havuz yok)
  });

  it('A3 WS istemcisi 1001 alır; el sıkışmayan istemci kesilir, kapanış takılmaz', async () => {
    const { port, k } = await kur();
    const iyi = new WebSocket(`ws://127.0.0.1:${port}`);
    await new Promise((c) => iyi.once('open', c));
    const kapanma = new Promise<{ kod: number; neden: string }>((c) => iyi.once('close', (kod, neden) => c({ kod, neden: neden.toString() })));
    // Kötü istemci: kapanış çerçevesine yanıt vermez (soketi duraklatır).
    const kotu = new WebSocket(`ws://127.0.0.1:${port}`);
    await new Promise((c) => kotu.once('open', c));
    (kotu as unknown as { _socket: { pause(): void } })._socket.pause();
    const bas = Date.now();
    expect(await k.kapat('SIGTERM')).toBe(0);
    expect(await kapanma).toEqual({ kod: 1001, neden: 'server shutdown' });
    expect(Date.now() - bas).toBeLessThan(2_000); // kesme 200 ms + pay; son tarih (3 sn) dolmadı
    kotu.terminate();
  });

  it('A4 boştaki keep-alive bağlantı kapanışı bekletmez', async () => {
    const { port, k } = await kur();
    const agent = new http.Agent({ keepAlive: true });
    expect((await istek(port, '/', agent)).durum).toBe(200);
    const bas = Date.now();
    expect(await k.kapat('SIGTERM')).toBe(0);
    expect(Date.now() - bas).toBeLessThan(500);
    agent.destroy();
  });

  it('A5 server.ts ortak kapanışı kurar (işçiler + kaynaklar)', () => {
    const kaynak = readFileSync(path.join(__dirname, '../../src/server.ts'), 'utf8');
    expect(kaynak).toMatch(/surecKapanisiKur\(\{/);
    expect(kaynak).toMatch(/\.\.\.apiKapanisIscileri\(server, wss\)/);
    for (const ad of ['redisHazirKurulum', 'cron', 'binance', 'liquidationWatcher', 'redis.subscriber', 'redis.publisher', 'prisma']) expect(kaynak).toContain(`ad: '${ad}'`);
  });
});
