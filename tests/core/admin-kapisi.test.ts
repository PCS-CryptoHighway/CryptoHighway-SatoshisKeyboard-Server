/**
 * YÖNETİM KAPISI · DAVRANIŞ — anahtar tanımsızken her `/admin` yolu (2026-09-24)
 *
 * ═══ NEDEN VAR ══════════════════════════════════════════════════════════
 * `guvenlik-sozlesmesi.test.ts` GEREK-1264'ü KAYNAK METNİNDEN okur. Orkestra
 * denetimi (2026-09-24) iki kör nokta buldu: (1) yol listesi elle yazılıydı,
 * sinyal paneli (1.3 484f267e) girince listede yoktu; (2) "ayar yoksa günlüğe
 * uyarı" kontrolü yalnız İLK yola bakıyordu, KPI panosu bu dalda sessizdi.
 * 1.3'ün a26bd895'i ise anahtar tanımsızken 503 + ayar adı döndürüyordu ve
 * testin 4xx regex'i 5xx'i görmüyordu.
 *
 * Bu süit kapıyı ÇALIŞTIRARAK sorar ve yol listesini ELLE TUTMAZ: `app.ts`in
 * `/admin`e bağladığı her router'ın her rotası buradan geçer. Yeni bir yönetim
 * rotası eklenir de kapısız kalırsa ya da ayar yokken başka bir kod dönerse
 * burada kırmızı yanar.
 *
 * Tek bilinçli istisna: `GET /admin/intel/panel` — panelin FORM sayfası,
 * kapısızdır (anahtar tarayıcıda girilir). Onun sözleşmesi ayrı: iç yönetim
 * başlığının ADINI göstermez, ama anahtarı gerçekten gönderebilir.
 */
import fs from 'fs';
import path from 'path';
import request from 'supertest';
import app from '../../src/app';
import logger from '../../src/core/config/logger';

const KOK = path.resolve(__dirname, '..', '..');
const APP_TS = fs.readFileSync(path.join(KOK, 'src/app.ts'), 'utf-8');

/** Kapısız olduğu BİLİNEN tek yol (gerekçe dosya başında). */
const KAPISIZ = new Set(['GET /admin/intel/panel']);

type Yol = { yontem: 'get' | 'post' | 'patch' | 'put' | 'delete'; yol: string };

/** `app.use('/admin', X)` → X'in import yolu → modül → rota yığını. */
function adminYollari(): Yol[] {
  const adlar = [...APP_TS.matchAll(/app\.use\(\s*['"]\/admin['"]\s*,\s*(\w+)\s*\)/g)].map(m => m[1]);
  const yollar: Yol[] = [];
  for (const ad of adlar) {
    const imp = APP_TS.match(new RegExp(`import\\s+${ad}\\s+from\\s+['"]([^'"]+)['"]`));
    if (!imp) throw new Error(`app.ts: ${ad} için import bulunamadı`);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const router = require(path.join(KOK, 'src', imp[1])).default as {
      stack: Array<{ route?: { path: string; methods: Record<string, boolean> } }>;
    };
    for (const katman of router.stack) {
      if (!katman.route) continue;
      for (const [yontem, var_] of Object.entries(katman.route.methods)) {
        if (var_ && yontem !== '_all') yollar.push({ yontem: yontem as Yol['yontem'], yol: `/admin${katman.route.path}` });
      }
    }
  }
  return yollar;
}

const YOLLAR = adminYollari();
const KAPILI = YOLLAR.filter(y => !KAPISIZ.has(`${y.yontem.toUpperCase()} ${y.yol}`));

describe('/admin — yol envanteri', () => {
  it('VAKUM KORUMASI: app.ts\'ten gerçekten yol okundu (liste boşsa her şey yeşil görünürdü)', () => {
    const imzalar = YOLLAR.map(y => `${y.yontem.toUpperCase()} ${y.yol}`);
    // Bugün bilinen üç router'ın her birinden en az bir yol.
    expect(imzalar).toEqual(expect.arrayContaining([
      'POST /admin/daily-market-offer',
      'GET /admin/kpi',
      'GET /admin/intel/current',
      'POST /admin/intel',
      'PATCH /admin/intel/current',
    ]));
    expect(KAPILI.length).toBe(YOLLAR.length - KAPISIZ.size);
  });
});

describe('GEREK-1264 davranışı — ADMIN_API_SECRET tanımsızken', () => {
  let yedek: string | undefined;
  let uyari: jest.SpyInstance;
  let konsol: jest.SpyInstance;

  beforeAll(() => {
    yedek = process.env.ADMIN_API_SECRET;
    delete process.env.ADMIN_API_SECRET;
  });
  afterAll(() => {
    if (yedek === undefined) delete process.env.ADMIN_API_SECRET;
    else process.env.ADMIN_API_SECRET = yedek;
  });
  beforeEach(() => {
    uyari = jest.spyOn(logger, 'warn');
    konsol = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    uyari.mockRestore();
    konsol.mockRestore();
  });

  it.each(KAPILI.map(y => [`${y.yontem.toUpperCase()} ${y.yol}`, y] as const))(
    '🔴 %s → genel 401 (5xx değil), gövde ayar adını söylemez, sunucu günlüğüne uyarı düşer',
    async (_ad, y) => {
      const res = await request(app)[y.yontem](y.yol)
        .set('X-Admin-Secret', 'herhangi')
        .send({});
      expect(res.status).toBe(401);
      expect(JSON.stringify(res.body) + res.text).not.toMatch(/ADMIN_API_SECRET|\benv\b|environment|unset|configur|secret/i);

      const uyarilar = [...uyari.mock.calls, ...konsol.mock.calls].map(c => String(c[0]));
      expect(uyarilar.some(m => m.includes('ADMIN_API_SECRET'))).toBe(true);
    },
    30000,
  );
});

describe('GET /admin/intel/panel — kapısız form sayfası', () => {
  it('🔴 iç yönetim başlığının ADINI göstermez', async () => {
    const res = await request(app).get('/admin/intel/panel');
    expect(res.status).toBe(200);
    expect(res.text).not.toMatch(/x-admin-secret/i);
    expect(res.text).not.toMatch(/ADMIN_API_SECRET/);
  });

  it('KONTROL: anahtarı yine de GÖNDERİR (başlık silinip test yanlış sebeple yeşil olmasın)', async () => {
    const res = await request(app).get('/admin/intel/panel');
    expect(res.text).toMatch(/'Authorization':\s*'Bearer '\s*\+\s*anahtar\(\)/);
  });
});
