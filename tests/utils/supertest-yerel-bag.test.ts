/**
 * NÖBET — supertest yerel bağı (2026-10-01 · `sk-onboarding` O6 "socket hang up")
 *
 * Kusur ve onarım: `tests/setup/supertest-yerel-bag.ts` başlığı.
 *
 *  Y1 — Eşleme yerinde: `import request from 'supertest'` yamalı paketi verir
 *       ve sunucu `127.0.0.1`e ÖZGÜL bağlanır (eski yol `[::]` → `::ffff:` görürdü).
 *  Y2 — Kök sebep çivisi: 127.0.0.1:Q'yu tutan bir dinleyici varken eski yol
 *       (`[::]:Q`) ya bağlanamaz (Linux) ya da istek O DİNLEYİCİYE gider
 *       (macOS, ölçüldü); özgül bağ aynı portu ALAMAZ (EADDRINUSE).
 *  Y3 — Mayın tarlası: sıradaki ephemeral portlara 127.0.0.1 dinleyicileri
 *       dikilir; supertest istekleri yine de uygulamaya ulaşır, mayınlara 0
 *       bağlantı gider. Yama sökülünce ilk istek mayına düşer ("socket hang up").
 *  Y4 — Ertelenen `.end()` supertest sözleşmesini bozmaz: `.expect()` zinciri
 *       ve paralel istekler.
 */
import express from 'express';
import http from 'http';
import net, { AddressInfo } from 'net';
import request from 'supertest';

const YEREL = '127.0.0.1';

const app = express();
app.use(express.json());
let gelen = 0;
let sonYerelAdres: string | undefined;
app.post('/yanki', (req, res) => {
  gelen++;
  sonYerelAdres = req.socket.localAddress;
  res.status(400).json({ beat: req.body?.beat ?? null });
});

const dinle = (s: net.Server, port: number, host?: string) =>
  new Promise<number>((coz, reddet) => {
    s.once('error', reddet);
    const bitti = () => coz((s.address() as AddressInfo).port);
    if (host) s.listen(port, host, bitti);
    else s.listen(port, bitti);
  });
const kapat = (s: net.Server) => new Promise<void>(coz => s.close(() => coz()));

/** Bağlantıyı alıp YANITSIZ kapatan dinleyici — yabancı sürecin yerine geçer. */
const mayinSoketleri = new WeakMap<net.Server, Set<net.Socket>>();
function mayin(sayac: { n: number }) {
  const soketler = new Set<net.Socket>();
  const m = net.createServer(k => {
    sayac.n++;
    soketler.add(k);
    k.on('close', () => soketler.delete(k));
    k.end();
  });
  mayinSoketleri.set(m, soketler);
  return m;
}
/** Yarı açık kalan mayın bağlantıları `close`u bekletmesin. */
async function mayinKapat(m: net.Server) {
  for (const k of mayinSoketleri.get(m) ?? []) k.destroy();
  await kapat(m);
}

describe('supertest yerel bağı', () => {
  it('Y1 · yamalı paket, sunucu 127.0.0.1e özgül bağlı', async () => {
    const { Test } = request as unknown as { Test: { prototype: Record<symbol, unknown> } };
    expect(Test.prototype[Symbol.for('chw.supertest.yerelBag')]).toBe(true);
    const r = await request(app).post('/yanki').send({ beat: 'strike' });
    expect(r.status).toBe(400);
    expect(sonYerelAdres).toBe(YEREL);
  });

  it('Y2 · kök sebep: [::] dolu 127.0.0.1 portunu alabilir, özgül bağ alamaz', async () => {
    const sayac = { n: 0 };
    const m = mayin(sayac);
    const q = await dinle(m, 0, YEREL);
    try {
      // Eski supertest yolu: host yok → [::]. Ya reddedilir ya istek mayına gider.
      const eski = http.createServer(app);
      let eskiSonuc: string;
      try {
        await dinle(eski, q);
        eskiSonuc = await new Promise<string>(coz => {
          const istek = http.request({ host: YEREL, port: q, method: 'POST', path: '/yanki', agent: false });
          istek.on('response', yanit => coz(`yanıt ${yanit.statusCode}`));
          istek.on('error', (e: NodeJS.ErrnoException) => coz(`kopuş ${e.code}`));
          istek.end();
        });
        await kapat(eski);
      } catch (e) {
        eskiSonuc = `bağ ${(e as NodeJS.ErrnoException).code}`;
      }
      expect(['bağ EADDRINUSE', 'kopuş ECONNRESET']).toContain(eskiSonuc);
      if (eskiSonuc === 'kopuş ECONNRESET') expect(sayac.n).toBe(1); // istek yabancıya gitti

      // Onarımın yolu: özgül bağ aynı portu alamaz → çekirdek onu hiç vermez.
      let ozgul = 'bağlandı';
      try {
        await dinle(http.createServer(app), q, YEREL);
      } catch (e) {
        ozgul = (e as NodeJS.ErrnoException).code ?? 'hata';
      }
      expect(ozgul).toBe('EADDRINUSE');
    } finally {
      await mayinKapat(m);
    }
  });

  it('Y3 · mayın tarlası: sıradaki portlar dolu, istekler yine uygulamaya ulaşır', async () => {
    const sayac = { n: 0 };
    const mayinlar: net.Server[] = [];
    // Ephemeral sayaç sıralı: yokla, ardından gelen portlara mayın dik.
    const yoklama = net.createServer();
    const n = await dinle(yoklama, 0, YEREL);
    await kapat(yoklama);
    for (let p = n + 1; p <= Math.min(n + 8, 65535); p++) {
      const m = mayin(sayac);
      try {
        await dinle(m, p, YEREL);
        mayinlar.push(m);
      } catch {
        /* port başkasında: zaten dolu, mayın gerekmez */
      }
    }
    try {
      expect(mayinlar.length).toBeGreaterThan(0);
      const once = gelen;
      for (let i = 0; i < 5; i++) {
        const r = await request(app).post('/yanki').send({ beat: `b${i}` });
        expect(r.status).toBe(400);
        expect(r.body).toEqual({ beat: `b${i}` });
      }
      expect(gelen - once).toBe(5);
      expect(sayac.n).toBe(0);
    } finally {
      await Promise.all(mayinlar.map(mayinKapat));
    }
  });

  it('Y4 · ertelenen end: expect zinciri ve paralel istekler', async () => {
    await request(app).post('/yanki').send({ beat: 'x' }).expect(400).expect('content-type', /json/);
    const sonuclar = await Promise.all(
      Array.from({ length: 10 }, (_, i) => request(app).post('/yanki').send({ beat: `p${i}` })),
    );
    expect(sonuclar.map(r => r.body.beat)).toEqual(Array.from({ length: 10 }, (_, i) => `p${i}`));
    const cb = await new Promise<number>((coz, reddet) =>
      request(app)
        .post('/yanki')
        .send({ beat: 'cb' })
        .end((err, res) => (err ? reddet(err) : coz(res.status))),
    );
    expect(cb).toBe(400);
  });
});
