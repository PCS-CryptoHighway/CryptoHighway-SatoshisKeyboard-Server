import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { getRenderedTemplateMap } from '../../src/features/notification/template/template.service';

/**
 * ÇEVİRİ VAR, TESLİM IŞKALIYOR — PUSH DİLİ.
 *
 * Şablon varyantları `tr-TR` / `en-US` olarak tohumlanmış ve eşleşme BİREBİR
 * yapılıyordu; üstelik sorgu `where: { locale: { in: locales } }` ile YALNIZ
 * cihazın gönderdiği kodu çekiyordu. Sonuç: `tr-CY` (Kıbrıs) ya da `tr`
 * gönderen bir cihaz için `tr-TR` varyantı hiç YÜKLENMİYOR ve oyuncu
 * İngilizce varsayılanı alıyordu — Türkçesi yazılmış olduğu hâlde.
 *
 * Bu, aynı gün iOS'ta kapatılan `NSLocalizedString` tuzağının push
 * hattındaki ikizidir: metin doğru, adres yanlış.
 *
 * Çivilenen invaryant: **DİL kodu tutuyorsa bölge farkı teslimatı bozmaz.**
 */

let templateId: string;

beforeAll(async () => {
  await resetDatabase();
  const t = await prisma.notificationTemplate.create({
    data: {
      key: 'test.locale.resolve',
      title: 'Default title',
      body: 'Default body',
      variants: {
        create: [
          { locale: 'tr-TR', title: 'Türkçe başlık', body: 'Türkçe gövde' },
          { locale: 'en-US', title: 'English title', body: 'English body' },
        ],
      },
    },
  });
  templateId = t.id;
}, 90000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('push şablonu dil çözümlemesi', () => {
  it('BİREBİR eşleşme — tr-TR', async () => {
    const m = await getRenderedTemplateMap(templateId, ['tr-TR']);
    expect(m.get('tr-TR')?.title).toBe('Türkçe başlık');
  }, 30000);

  it('AYNI DİL FARKLI BÖLGE — tr-CY Türkçe varyantı alır', async () => {
    // Eski hâlde: varyant hiç yüklenmez → İngilizce varsayılan.
    const m = await getRenderedTemplateMap(templateId, ['tr-CY']);
    expect(m.get('tr-CY')?.title).toBe('Türkçe başlık');
  }, 30000);

  it('BÖLGESİZ KOD — "tr" Türkçe varyantı alır', async () => {
    const m = await getRenderedTemplateMap(templateId, ['tr']);
    expect(m.get('tr')?.title).toBe('Türkçe başlık');
  }, 30000);

  it('ALT ÇİZGİLİ KOD — "tr_TR" (Foundation biçimi) yine Türkçe', async () => {
    const m = await getRenderedTemplateMap(templateId, ['tr_TR']);
    expect(m.get('tr_TR')?.title).toBe('Türkçe başlık');
  }, 30000);

  it('BİLİNMEYEN DİL — de-DE İngilizce varyanta düşer, şablon varsayılanına DEĞİL', async () => {
    // Şablon varsayılanı "Default title"; oyuncuya gösterilecek olan
    // İngilizce VARYANT olmalı (varsayılan bir yedek, bir dil değil).
    const m = await getRenderedTemplateMap(templateId, ['de-DE']);
    expect(m.get('de-DE')?.title).toBe('English title');
  }, 30000);

  it('İngilizce bölge farkı — en-GB İngilizce varyantı alır', async () => {
    const m = await getRenderedTemplateMap(templateId, ['en-GB']);
    expect(m.get('en-GB')?.title).toBe('English title');
  }, 30000);

  it('ÇOK CİHAZLI çağrı — her locale kendi karşılığını alır', async () => {
    const m = await getRenderedTemplateMap(templateId, ['tr-TR', 'en-US', 'tr-CY', 'fr-FR']);
    expect(m.get('tr-TR')?.title).toBe('Türkçe başlık');
    expect(m.get('en-US')?.title).toBe('English title');
    expect(m.get('tr-CY')?.title).toBe('Türkçe başlık');
    expect(m.get('fr-FR')?.title).toBe('English title');
  }, 30000);
});
