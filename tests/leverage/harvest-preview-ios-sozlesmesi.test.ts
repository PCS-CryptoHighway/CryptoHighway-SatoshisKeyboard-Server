/**
 * HARVEST PREVIEW — iOS SÖZLEŞMESİ (2026-08-25)
 *
 * ═══ YÖN KURALI ══════════════════════════════════════════════════════════
 * Reader: *"Ben bu içeriği GÖRSEL OLARAK ÜRETTİM, sonra server üretildi.
 * Swift'i EKSİLTME, GELİŞTİR."* ⇒ iOS gerçeğin kaynağıdır; sunucu ona uyar.
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * iOS `HarvestProfitsPreviewData` şunu istiyor:
 *     harvested: Int · totalProfitUsd: String · fee: { GOLD: Int, PCS: Int }
 * `previewHarvestOpenProfits` `totalProfitUsd` ve `fee.PCS` GÖNDERMİYORDU.
 * İkisi de Swift'te opsiyonel DEĞİL ⇒ `JSONDecoder` TÜM yanıtı reddeder
 * (`keyNotFound`), önizleme hiç dolmaz. **Bir alan eksikliği tek alanı değil
 * BÜTÜN ekranı boşaltır.**
 *
 * ⚠ Bu test ALAN VARLIĞINI ve TİPİNİ çiviler, iş mantığını değil. Swift
 * decoder'ın reddettiği tek şey budur: eksik anahtar ve yanlış tip.
 */
import { previewHarvestOpenProfits } from '../../src/features/leverage/activeMission/activeMission.service';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';

/** iOS `HarvestProfitsPreviewData`nın BİREBİR şekli. */
const IOS_ZORUNLU = ['harvested', 'totalProfitUsd', 'fee'] as const;
const IOS_FEE_ZORUNLU = ['GOLD', 'PCS'] as const;

let userId = '';

beforeAll(async () => {
  await resetDatabase();
  await seed();
  const u = await prisma.user.findFirstOrThrow();
  userId = u.id;
}, 90000);

describe('harvest preview → iOS decode sözleşmesi', () => {
  it('🔴 BOŞ DURUM: dört zorunlu anahtarın dördü de var ve tipleri doğru', async () => {
    const r: any = await previewHarvestOpenProfits(userId);

    for (const k of IOS_ZORUNLU) {
      expect(Object.prototype.hasOwnProperty.call(r, k)).toBe(true);
    }
    for (const k of IOS_FEE_ZORUNLU) {
      expect(Object.prototype.hasOwnProperty.call(r.fee, k)).toBe(true);
    }

    // Swift tipleri: Int · String · Int · Int
    expect(Number.isInteger(r.harvested)).toBe(true);
    expect(typeof r.totalProfitUsd).toBe('string');
    expect(Number.isInteger(r.fee.GOLD)).toBe(true);
    expect(Number.isInteger(r.fee.PCS)).toBe(true);
  }, 30000);

  it('🔴 `totalProfitUsd` STRING olmalı — sayı gönderilirse Swift `String` decode\'u düşer', async () => {
    const r: any = await previewHarvestOpenProfits(userId);
    expect(typeof r.totalProfitUsd).not.toBe('number');
    // Ve boş olamaz: iOS onu doğrudan basıyor (`TrueScale.exactAmount`).
    expect(r.totalProfitUsd.length).toBeGreaterThan(0);
  }, 30000);

  it('geriye dönük alan KORUNUYOR — `totalCraftedP1x` düşmedi (additive değişiklik)', async () => {
    const r: any = await previewHarvestOpenProfits(userId);
    expect(r).toHaveProperty('totalCraftedP1x');
  }, 30000);
});
