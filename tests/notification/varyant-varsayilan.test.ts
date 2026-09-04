import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { getRenderedTemplateMap } from '../../src/features/notification/template/template.service';

/**
 * F25.15 — VARYANT BOŞSA ŞABLON VARSAYILANINA DÜŞÜLÜR (2026-09-04).
 *
 * Ölçüldü (prod, salt-okur): `leaderboard_reward` şablonunun satırına
 * `deepLink=/inventory` yazıldı; ilk gerçek bildirim `deepLink: null` ile
 * çıktı. Teslim VARYANTIN alanını okuyordu ve varyant satırında deepLink
 * boştu — şablon-seviyesi değer hiçbir cihaza ulaşmıyordu. Götürmeyen
 * bildirim bir çıkmazdır.
 *
 * NE ÇİVİLER:
 *  ① Varyant alanı BOŞSA şablonunki gelir (deepLink · imageUrl · sound · data).
 *  ② Varyant alanı DOLUYSA varyantınki KAZANIR (şablon ezmez).
 *  ③ Başlık/gövde daima varyantındır (zorunlu sütun; merdiven yok).
 */

let bosVaryantli: string;
let doluVaryantli: string;

beforeAll(async () => {
  await resetDatabase();
  const a = await prisma.notificationTemplate.create({
    data: {
      key: 'test.variant.default.bos',
      title: 'Default title',
      body: 'Default body',
      deepLink: '/inventory',
      imageUrl: 'https://example.test/sablon.png',
      sound: 'sablon.caf',
      data: { kaynak: 'sablon' },
      variants: {
        create: [
          { locale: 'tr-TR', title: 'Türkçe başlık', body: 'Türkçe gövde' },
          { locale: 'en-US', title: 'English title', body: 'English body' },
        ],
      },
    },
  });
  bosVaryantli = a.id;

  const b = await prisma.notificationTemplate.create({
    data: {
      key: 'test.variant.default.dolu',
      title: 'Default title',
      body: 'Default body',
      deepLink: '/inventory',
      sound: 'sablon.caf',
      variants: {
        create: [
          { locale: 'tr-TR', title: 'Türkçe başlık', body: 'Türkçe gövde', deepLink: '/tr-ozel', sound: 'varyant.caf' },
        ],
      },
    },
  });
  doluVaryantli = b.id;
}, 90000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('F25.15 · varyant → şablon varsayılanı', () => {
  it('🔴 VAKUM: iki şablon gerçekten yaratıldı', () => {
    expect(bosVaryantli).toBeTruthy();
    expect(doluVaryantli).toBeTruthy();
  });

  it('🔴 varyant deepLink boş → şablonun /inventory değeri TESLİME ULAŞIR', async () => {
    const m = await getRenderedTemplateMap(bosVaryantli, ['tr-TR', 'en-US']);
    expect(m.get('tr-TR')?.deepLink).toBe('/inventory');
    expect(m.get('en-US')?.deepLink).toBe('/inventory');
  }, 30000);

  it('🔴 imageUrl · sound · data da aynı merdivenden iner', async () => {
    const m = await getRenderedTemplateMap(bosVaryantli, ['tr-TR']);
    const c = m.get('tr-TR')!;
    expect(c.imageUrl).toBe('https://example.test/sablon.png');
    expect(c.sound).toBe('sablon.caf');
    expect(c.dataJson).toEqual({ kaynak: 'sablon' });
  }, 30000);

  it('🔒 başlık/gövde daima VARYANTIN — şablon varsayılanı ezmez', async () => {
    const m = await getRenderedTemplateMap(bosVaryantli, ['tr-TR']);
    expect(m.get('tr-TR')?.title).toBe('Türkçe başlık');
    expect(m.get('tr-TR')?.body).toBe('Türkçe gövde');
  }, 30000);

  it('🔒 varyant DOLUYSA varyant kazanır (şablon ezmez)', async () => {
    const m = await getRenderedTemplateMap(doluVaryantli, ['tr-TR']);
    expect(m.get('tr-TR')?.deepLink).toBe('/tr-ozel');
    expect(m.get('tr-TR')?.sound).toBe('varyant.caf');
  }, 30000);
});
