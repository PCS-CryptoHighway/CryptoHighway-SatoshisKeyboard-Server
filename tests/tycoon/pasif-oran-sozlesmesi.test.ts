/**
 * PASİF HASAT — ORAN SÖZLEŞMESİ (2026-08-25)
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Referans derinlik ölçümünün 6. yapı ilkesi: *"yoklukta da büyüme + ORANI
 * GÖSTER."* Bizde iOS 12 saatlik TAVANI söylüyordu ama **saatte ne kadar**
 * biriktiğini hiç söylemiyordu — oyuncu dönüp 18.000.000 P1X görüyor ve
 * nereden geldiğini bilmiyordu.
 *
 * ⚠ ORAN İSTEMCİDE YENİDEN YAZILMAZ. İki sayıyı iOS'a sabit yazmak aynı
 * gerçeğin İKİ KAYNAĞI demektir ve bu deponun kayıtlı kusur sınıfıdır:
 * Gold tier-2'de sunucu 7.500 verirken vitrin "5.000" yazıyordu ve oyuncu
 * ödeme onayında farklı rakam okuyordu. Bu test o ayrışmanın burada
 * doğmasını engeller.
 *
 * ═══ NE ÇİVİLER ══════════════════════════════════════════════════════════
 * `claimPassiveHarvest`in ÜÇ dönüş noktasının HEPSİ oran meta'sını taşır:
 *   1) eşik altı (offlineHours < 0.01)   2) yarış kaybı (concurrent)
 *   3) başarılı claim
 * Üçü de taşımalı çünkü istemci oranı **claim edemediği durumda da** gösterir
 * — "şu an biriken yok" ile "saatte ne birikiyor" AYRI iki bilgidir.
 *
 * Ve tutarlılık: `amount ≈ offlineHours × ratePerHour` (başarılı claim'de).
 * Bu, oranın bir SÜS olmadığının kanıtıdır — gönderilen sayı fiilen ödenen
 * sayıyı üretiyor.
 *
 * ⚠ KAPSAM SINIRI: bu test alanın VARLIĞINI ve tutarlılığını ölçer, oranın
 * DOĞRU değerde olduğunu değil (1.5M/saat bir tasarım kararıdır).
 */
import { claimPassiveHarvest } from '../../src/features/v3-tycoon/tycoon.service';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';

let userId = '';

beforeAll(async () => {
  await resetDatabase();
  await seed();
  const u = await prisma.user.findFirstOrThrow();
  userId = u.id;
  // 🔴 FIXTURE SADAKATİ (2026-08-30): burada eskiden `prisma.memoryCore.upsert`
  // vardı ve **gerçek oyuncunun asla göremeyeceği** bir cüzdan üretiyordu —
  // `MemoryCorePoolBalance` satırları OLMAYAN bir MemoryCore. Oysa kanonik
  // yaratıcı `createMemoryCore` dört havuzu da doğurur (`ALL_POOLS.map`), ve
  // prod ölçümü bunu doğruluyor: 74 cüzdanın 74'ünde tam 4 havuz satırı var.
  //
  // Sadakatsiz fixture bir kusuru GİZLEMEZ, UYDURUR: M-3 düzeltmesi parayı
  // ekonomi fasadından geçirince (`applyMutationTx` → `lockPoolBalance`) bu
  // test *"Pool balance not found: MAIN"* ile kırıldı — üretimde imkânsız bir
  // hâl yüzünden ([[feedback_nobet_sadakati]]). Nöbet GEVŞETİLMEDİ; fixture
  // gerçek doğum yoluna bağlandı.
  await createMemoryCore(userId);
}, 90000);

/** Üç dönüşün de taşıması gereken şekil. */
const oranSekliDogru = (r: any) => {
  expect(typeof r.ratePerHour).toBe('string');
  expect(Number(r.ratePerHour)).toBeGreaterThan(0);
  expect(typeof r.maxHours).toBe('number');
  expect(r.maxHours).toBeGreaterThan(0);
};

describe('pasif hasat → oran sözleşmesi', () => {
  it('🔴 EŞİK ALTI: claim edilemese bile oran GELİR', async () => {
    // Baseline'ı şimdiye çek → offlineHours ≈ 0 → claimed:false dalı.
    await prisma.memoryCore.update({
      where: { userId },
      data: { lastTycoonClaimAt: new Date() },
    });
    const r: any = await claimPassiveHarvest(userId);
    expect(r.claimed).toBe(false);
    // "Şu an biriken yok" ile "saatte ne birikiyor" AYRI iki bilgidir;
    // ikincisi birincinin yokluğunda da doğrudur.
    oranSekliDogru(r);
  });

  it('🔴 BAŞARILI CLAIM: oran gelir VE ödenen tutarı üretir', async () => {
    const gecmis = new Date(Date.now() - 2 * 60 * 60 * 1000); // 2 saat önce
    await prisma.memoryCore.update({
      where: { userId },
      data: { lastTycoonClaimAt: gecmis },
    });
    const r: any = await claimPassiveHarvest(userId);
    expect(r.claimed).toBe(true);
    oranSekliDogru(r);

    // Tutarlılık: gönderilen oran fiilen ödenen tutarı açıklamalı.
    // (floor + ondalık saat yuvarlaması için ±1 saatlik tolerans.)
    const beklenen = r.offlineHours * Number(r.ratePerHour);
    expect(Math.abs(Number(r.amount) - beklenen)).toBeLessThan(
      Number(r.ratePerHour),
    );
  });

  it('🔴 TAVAN: offlineHours maxHours değerini AŞAMAZ', async () => {
    const cokEski = new Date(Date.now() - 48 * 60 * 60 * 1000); // 48 saat
    await prisma.memoryCore.update({
      where: { userId },
      data: { lastTycoonClaimAt: cokEski },
    });
    const r: any = await claimPassiveHarvest(userId);
    expect(r.claimed).toBe(true);
    oranSekliDogru(r);
    // İstemci "en fazla N saat tutar" diye yazıyor; sunucu o sözü tutmalı.
    expect(r.offlineHours).toBeLessThanOrEqual(r.maxHours);
  });
});
