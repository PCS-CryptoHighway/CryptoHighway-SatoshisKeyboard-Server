/**
 * ÖDEYEN%'İN PAYDASI — DÖRT YÜZEY, TEK SAYAÇ DEĞİL (PK-surec-10, 2026-09-07)
 *
 * ═══ KAPATILAN SESSİZ KAYIP ══════════════════════════════════════════════
 * `payerRate = purchase_success / store_view` idi. Ama `store_view` TEK
 * yüzeydir (Mağaza sekmesi) ve oyunun DÖRT gelir yüzeyi var; iOS
 * `paywall_view{surface}` olayını `store · highway_pass · live_event ·
 * caravan_wall` için yazıyor. Sonuç sessiz ve TEK YÖNLÜYDÜ:
 *
 *   Highway Pass duvarını görüp satın alan oyuncu PAYDA'da YOK, PAY'da VAR
 *   ⇒ Ödeyen% GERÇEĞİNDEN YÜKSEK okunuyordu.
 *
 * Anayasanın gelir denklemi `Kurulum × Aktivasyon% × Ödeyen% × ARPPU × Tekrar`.
 * Bu terim yanlışsa ondan çıkan KARAR da yanlıştır: *"dönüşüm iyi, trafiğe
 * yüklen"* ile *"dönüşüm kırık"* apayrı eylemlerdir.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 Payda DÖRT yüzeyi de kapsar (`paywall_view` ∪ `store_view`).
 * 2. 🔴 TOPLAMA DEĞİL BİRLEŞİM: iki yüzeyi de gören kişi BİR sayılır —
 *       `size(a)+size(b)` paydayı şişirip oranı bu kez AŞAĞI saptırırdı.
 * 3. 🔴 `store_view` listede KALIR: `paywall_view` 2026-08-22'de doğdu; onu
 *       çıkarmak eski günlerin paydasını sıfırlar, zaman serisinde sahte bir
 *       sıçrama üretirdi.
 * 4. 🔴 PAYDA DIŞI ÖDEYEN paydaya EKLENİR (oran %100'ü aşamaz) ama SAYISI
 *       ADIYLA söylenir — sessizce eklemek ölçüm boşluğunu gizlerdi
 *       ([[feedback_nonfatal_sayilmali]]: her dal AYRI sayılır).
 * 5. 🔴 Olay DEĞİL KİŞİ: aynı kimliğin 20 görüntülemesi 1 kişidir.
 */
import { computeFunnel } from '../../src/features/analytics/funnel.service';
import { PAYWALL_EVENTS } from '../../src/features/analytics/funnel.service';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';

const gun = (n: number) => new Date(Date.now() - n * 24 * 3600 * 1000);

async function olay(installId: string, name: string, at = gun(1)) {
  await prisma.analyticsEvent.create({
    data: { name, installId, platform: 'ios', createdAt: at },
  });
}

/** `app_launch` tabanı — huninin paydası ve eşik ölçütü buradan. */
async function kurulum(installId: string, at = gun(2)) {
  await prisma.uiErrorLog.create({
    data: {
      message: 'funnel',
      meta: { event: 'app_launch', install_id: installId, platform: 'ios', sim: '0' },
      createdAt: at,
    },
  });
}

describe('Ödeyen% paydası — dört gelir yüzeyi', () => {
  beforeEach(async () => {
    await resetDatabase();
  }, 120_000);

  it('§0 · VAKUM: sözleşme sabiti gerçekten iki yüzeyi taşıyor', () => {
    expect([...PAYWALL_EVENTS]).toEqual(['paywall_view', 'store_view']);
  });

  it('§1 · MAĞAZA DIŞI duvarı gören oyuncu PAYDAYA girer', async () => {
    await kurulum('A');
    await kurulum('B');
    // A yalnız Highway Pass duvarını gördü — `store_view` HİÇ yazmadı.
    await olay('A', 'paywall_view');
    // B mağazayı gördü.
    await olay('B', 'store_view');

    const r = await computeFunnel();
    // ESKİ DAVRANIŞ paydayı 1 sayardı (yalnız B). Doğrusu 2.
    expect(r.numbers.payerRate.denominator).toBe(2);
    expect(r.numbers.payerRate.numerator).toBe(0);
  });

  it('§2 · BİRLEŞİM: iki yüzeyi de gören kişi BİR sayılır (toplama değil)', async () => {
    await kurulum('A');
    await olay('A', 'paywall_view');
    await olay('A', 'store_view');
    await olay('A', 'paywall_view'); // aynı kişi, ikinci kez

    const r = await computeFunnel();
    expect(r.numbers.payerRate.denominator).toBe(1); // 3 OLAY, 1 KİŞİ
  });

  it('§3 · oran GERÇEĞİNDEN YÜKSEK okunmaz — asıl kusur bu', async () => {
    // Dört kişi duvar gördü, biri satın aldı → %25.
    // Eski payda (yalnız store_view) 1 olurdu ⇒ %100 okunurdu.
    await kurulum('A');
    await kurulum('B');
    await kurulum('C');
    await kurulum('D');
    await olay('A', 'store_view');
    await olay('B', 'paywall_view');
    await olay('C', 'paywall_view');
    await olay('D', 'paywall_view');
    await olay('B', 'purchase_success');

    const r = await computeFunnel();
    expect(r.numbers.payerRate.numerator).toBe(1);
    expect(r.numbers.payerRate.denominator).toBe(4);
    expect(r.numbers.payerRate.value).toBe(25);
  });

  it("§4 · PAYDA DIŞI ÖDEYEN: oran %100'ü aşmaz VE sayısı ADIYLA söylenir", async () => {
    await kurulum('A');
    await kurulum('B');
    await olay('A', 'store_view');
    // B hiçbir duvar olayı yazmadan satın aldı (geri yükleme / kayıp olay).
    await olay('B', 'purchase_success');

    const r = await computeFunnel();
    expect(r.numbers.payerRate.numerator).toBe(1);
    expect(r.numbers.payerRate.denominator).toBe(2); // B paydaya EKLENDİ
    expect(r.numbers.payerRate.value).toBeLessThanOrEqual(100);
    expect(String(r.numbers.payerRate.note)).toContain('1 ödeyen');
    expect(String(r.numbers.payerRate.note)).toContain('EKSİK');
  });

  it('§5 · boşluk YOKKEN not da YOK — uyarı gürültü yapmaz', async () => {
    await kurulum('A');
    await olay('A', 'store_view');
    await olay('A', 'purchase_success');

    const r = await computeFunnel();
    expect(r.numbers.payerRate.denominator).toBe(1);
    expect(String(r.numbers.payerRate.note ?? '')).not.toContain('EKSİK');
  });
});
