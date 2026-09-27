import request from 'supertest';
import prisma from '../../src/core/config/db';
import app from '../../src/app';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * 🔴 YÖNETİM UCU — DÖRDÜNCÜ COIN GERÇEKTEN REDDEDİLİYOR (0.14, DAVRANIŞSAL).
 *
 * Kardeş süit (`coin-kapsami.test.ts`) kapıyı KAYNAK metninde ölçer. Metin
 * kuralı zayıftır: `coinKapsamda(coin)` yazısını görüp yeşil kalabilir ama
 * uç gerçekten reddetmiyor olabilir (kablolama kopuksa, sıra yanlışsa,
 * başka bir dal önce dönüyorsa). ㊺'nin dersi: **varlık ≠ kullanım.**
 *
 * Bu süit ucu ÇAĞIRIR:
 *   · kapsam dışı coin → 400, satır YAZILMAZ
 *   · kapsam dışı side → 400, satır YAZILMAZ
 *   · kapsam içi       → 201, satır kanonik BÜYÜK HARF olarak yazılır
 *
 * ⚠ Yetki: uç Firebase jetonu değil `X-Admin-Secret` ister; test kendi
 * sırrını kurar (değer bir TEST sabitidir, gerçek sır DEĞİLDİR ve hiçbir
 * yere basılmaz).
 */

const TEST_SIRRI = 'test-admin-secret-0-14';
let oncekiSir: string | undefined;

beforeAll(async () => {
  await resetDatabase();
  oncekiSir = process.env.ADMIN_API_SECRET;
  process.env.ADMIN_API_SECRET = TEST_SIRRI;
});

afterAll(async () => {
  if (oncekiSir === undefined) delete process.env.ADMIN_API_SECRET;
  else process.env.ADMIN_API_SECRET = oncekiSir;
  await prisma.$disconnect();
});

const gonder = (govde: Record<string, unknown>) =>
  request(app).post('/admin/daily-market-offer').set('X-Admin-Secret', TEST_SIRRI).send(govde);

const GECERLI = { coin: 'BTC', side: 'ATTACK', sizeP1x: 10, leverage: 2 };

describe('0.14 — yönetim ucu kapsam dışını REDDEDER (davranışsal)', () => {
  it('🔴 VAKUM: geçerli teklif GERÇEKTEN kabul ediliyor (uç kablolu)', async () => {
    // Uç hep 400/401 dönüyor olsaydı aşağıdaki "reddedildi" iddiaları
    // hiçbir şey kanıtlamazdı ([[feedback_vakum_basari]]).
    const r = await gonder(GECERLI);
    expect(r.status).toBe(201);
    expect(await prisma.dailyMarketOffer.count()).toBe(1);
  });

  it('🔴 DÖRDÜNCÜ COIN reddedilir ve HİÇBİR satır yazılmaz', async () => {
    const once = await prisma.dailyMarketOffer.count();
    const r = await gonder({ ...GECERLI, coin: 'DOGE' });
    expect(r.status).toBe(400);
    expect(`${r.body?.message ?? r.text}`).toMatch(/BTC/);
    expect(await prisma.dailyMarketOffer.count()).toBe(once);
  });

  it('🔴 JUP ilan edildi ama Classic fiyatlamaz → günlük teklif reddedilir', async () => {
    const once = await prisma.dailyMarketOffer.count();
    const r = await gonder({ ...GECERLI, coin: 'JUP' });
    expect(r.status).toBe(400);
    expect(await prisma.dailyMarketOffer.count()).toBe(once);
  });

  it('🔴 İKİZ: kapsam dışı `side` de reddedilir', async () => {
    const once = await prisma.dailyMarketOffer.count();
    const r = await gonder({ ...GECERLI, side: 'SELL' });
    expect(r.status).toBe(400);
    expect(await prisma.dailyMarketOffer.count()).toBe(once);
  });

  it('kanonik biçim: küçük harf girdi BÜYÜK HARF olarak saklanır', async () => {
    const r = await gonder({ ...GECERLI, coin: ' sol ', side: 'reinforce' });
    expect(r.status).toBe(201);
    const son = await prisma.dailyMarketOffer.findFirst({ orderBy: { createdAt: 'desc' } });
    // Okuma tarafı 'sol' ile 'SOL'u iki ayrı şey sanmasın.
    expect(son?.coin).toBe('SOL');
    expect(son?.side).toBe('REINFORCE');
  });
});
