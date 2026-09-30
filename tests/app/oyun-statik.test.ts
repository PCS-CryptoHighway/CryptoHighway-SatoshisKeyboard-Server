/**
 * WEB İKİZİ STATİK SERVİSİ — `/fun` `/ranked` `/game` (M6 · S-web-4, 2026-09-28)
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  O1 — Bayrak KAYDI YOK / KAPALI → 404 (kapalı 2.0 yüzeyi var olmaz);
 *       hiçbir hâlde 401 değil (yol `authenticator`a düşmüyor).
 *  O2 — Bayraklar AÇIK, build dizini YOK → 503 (dağıtılmamış ≠ yok ≠ yetkisiz).
 *  O3 — Bayraklar AÇIK, build VAR → 200: SPA giriş sayfası derin yollarda da;
 *       güvenlik başlıkları (CSP `frame-ancestors 'none'`, Binance YOK,
 *       X-Frame-Options DENY, no-cache); varlıklar 1 yıl immutable,
 *       `index.html` ve `version.json` önbelleksiz; olmayan varlık 404.
 *  O4 — VAKUM: aynı koşuda bayrak çevrilir, cevap 200 ↔ 404 gidip gelir;
 *       dizin kaldırılınca 200 → 503 (deploy takası yeniden başlatmasız).
 *  O5 — YOLA BAĞLI: `/fungus` gibi komşu yollar yakalanmaz (gölgeleme yok).
 *  O6 — Kaynak sözleşmesi: mount `authenticator`dan ÖNCE; deploy kontrolü
 *       401'i kırmızı sayar.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { SK_WEB_BAYRAGI, bayrakTutmasiniSifirla } from '../../src/features/sk-web/sk-web.service';

const ISARET = 'sk-web-test-isareti-7f3a';

async function bayrakKur(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100 },
    create: { key, enabled, rolloutPercent: 100, description: 'test' },
  });
  bayrakTutmasiniSifirla();
}

async function bayraklariSil() {
  await prisma.featureFlag.deleteMany({ where: { key: { in: [SK_KAPI_BAYRAGI, SK_WEB_BAYRAGI] } } });
  bayrakTutmasiniSifirla();
}

let dist: string;
const oncekiDizin = process.env.SK_WEB_DIR;

beforeAll(() => {
  dist = fs.mkdtempSync(path.join(os.tmpdir(), 'sk-web-dist-'));
  fs.mkdirSync(path.join(dist, 'assets'));
  fs.writeFileSync(path.join(dist, 'index.html'), `<!doctype html><title>${ISARET}</title>`);
  fs.writeFileSync(path.join(dist, 'assets', 'app-abc123.js'), 'console.log(1)');
  fs.writeFileSync(path.join(dist, 'version.json'), '{"sha":"abc123"}');
});

afterAll(async () => {
  await bayraklariSil();
  if (oncekiDizin === undefined) delete process.env.SK_WEB_DIR;
  else process.env.SK_WEB_DIR = oncekiDizin;
  fs.rmSync(dist, { recursive: true, force: true });
  await prisma.$disconnect();
});

const YOLLAR = ['/fun', '/fun/terminal', '/ranked', '/ranked/boards/daily', '/game/assets/app-abc123.js'];

describe('web ikizi statik servisi', () => {
  it('O1 · bayrak kaydı YOK → 404, asla 401', async () => {
    process.env.SK_WEB_DIR = dist;
    await bayraklariSil();
    for (const yol of YOLLAR) {
      const res = await request(app).get(yol);
      expect({ yol, status: res.status }).toEqual({ yol, status: 404 });
    }
  });

  it('O1 · şemsiye açık, SK_WEB_ENABLED KAPALI → 404; SK_WEB açık, şemsiye KAPALI → 404', async () => {
    process.env.SK_WEB_DIR = dist;
    await bayrakKur(SK_KAPI_BAYRAGI, true);
    await bayrakKur(SK_WEB_BAYRAGI, false);
    expect((await request(app).get('/fun')).status).toBe(404);
    await bayrakKur(SK_KAPI_BAYRAGI, false);
    await bayrakKur(SK_WEB_BAYRAGI, true);
    expect((await request(app).get('/fun')).status).toBe(404);
  });

  it('O2 · bayraklar açık, build dizini YOK → 503 (her yolda), asla 401', async () => {
    process.env.SK_WEB_DIR = path.join(dist, 'yok-boyle-dizin');
    await bayrakKur(SK_KAPI_BAYRAGI, true);
    await bayrakKur(SK_WEB_BAYRAGI, true);
    for (const yol of YOLLAR) {
      const res = await request(app).get(yol);
      expect({ yol, status: res.status }).toEqual({ yol, status: 503 });
    }
  });

  it('O3 · build VAR → /fun ve derin yollar SPA giriş sayfası + güvenlik başlıkları', async () => {
    process.env.SK_WEB_DIR = dist;
    await bayrakKur(SK_KAPI_BAYRAGI, true);
    await bayrakKur(SK_WEB_BAYRAGI, true);
    for (const yol of ['/fun', '/fun/terminal', '/ranked', '/ranked/boards/daily']) {
      const res = await request(app).get(yol);
      expect({ yol, status: res.status }).toEqual({ yol, status: 200 });
      expect(res.text).toContain(ISARET);
      expect(res.headers['content-type']).toMatch(/text\/html/);
      expect(res.headers['cache-control']).toBe('no-cache');
      expect(res.headers['x-frame-options']).toBe('DENY');
      const csp = res.headers['content-security-policy'] as string;
      expect(csp).toContain("frame-ancestors 'none'");
      expect(csp).toContain('https://api.cryptohighway.app');
      expect(csp).not.toMatch(/binance/i); // fiyat yalnız sunucudan
    }
  });

  it('O3 · varlıklar: hash\'li dosya immutable, version.json önbelleksiz, olmayan 404', async () => {
    process.env.SK_WEB_DIR = dist;
    const js = await request(app).get('/game/assets/app-abc123.js');
    expect(js.status).toBe(200);
    expect(js.headers['cache-control']).toContain('immutable');
    expect(js.headers['cache-control']).toContain('max-age=31536000');

    const surum = await request(app).get('/game/version.json');
    expect(surum.status).toBe(200);
    expect(surum.headers['cache-control']).toBe('no-cache');

    const giris = await request(app).get('/game/index.html');
    expect(giris.status).toBe(200);
    expect(giris.headers['cache-control']).toBe('no-cache');

    const yok = await request(app).get('/game/assets/yok-boyle.js');
    expect(yok.status).toBe(404);
    const kok = await request(app).get('/game');
    expect(kok.status).toBe(404); // dizin listesi yok, index yok
  });

  it('O4 · VAKUM: bayrak çevrilince 200 ↔ 404; dizin kalkınca 200 → 503', async () => {
    process.env.SK_WEB_DIR = dist;
    await bayrakKur(SK_WEB_BAYRAGI, true);
    expect((await request(app).get('/fun')).status).toBe(200);
    await bayrakKur(SK_WEB_BAYRAGI, false);
    expect((await request(app).get('/fun')).status).toBe(404);
    await bayrakKur(SK_WEB_BAYRAGI, true);
    expect((await request(app).get('/fun')).status).toBe(200);

    // Deploy takası: dizin diskte değişir, süreç yeniden başlamaz.
    const tasinan = `${dist}.tasindi`;
    fs.renameSync(dist, tasinan);
    try {
      expect((await request(app).get('/fun')).status).toBe(503);
    } finally {
      fs.renameSync(tasinan, dist);
    }
    expect((await request(app).get('/fun')).status).toBe(200);
  });

  it('O5 · YOLA BAĞLI: komşu yollar yakalanmaz (kimlik katmanına düşer)', async () => {
    process.env.SK_WEB_DIR = dist;
    for (const yol of ['/fungus', '/rankedx', '/games']) {
      const res = await request(app).get(yol);
      expect({ yol, isaret: res.text.includes(ISARET) }).toEqual({ yol, isaret: false });
      expect({ yol, status: res.status }).toEqual({ yol, status: 401 });
    }
  });

  it('O6 · kaynak: mount authenticator\'dan ÖNCE; deploy kontrolü 401\'i kırmızı sayar', () => {
    const kok = path.resolve(__dirname, '../..');
    const appTs = fs.readFileSync(path.join(kok, 'src/app.ts'), 'utf8');
    const mount = appTs.indexOf('app.use(skWebRouter);');
    const kimlik = appTs.indexOf('app.use(authenticator);');
    expect(mount).toBeGreaterThan(0);
    expect(kimlik).toBeGreaterThan(mount);

    const deploy = fs.readFileSync(path.join(kok, 'scripts/deploy.sh'), 'utf8');
    expect(deploy).toMatch(/localhost:3000\/fun/);
    expect(deploy).toMatch(/if \[ "\$WEB_KOD" = "401" \]; then[\s\S]{0,120}SAGLIK_KOTU=1/);
  });
});
