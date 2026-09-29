import cron from 'node-cron';
import prisma from '../core/config/db';
import logger from '../core/config/logger';

/**
 * Update Item Supply Stats
 * Aggregates UserItem quantities to determine circulating supply.
 *
 * ═══ @mühürlü-iş — BİLEREK BAĞLANMADI (2026-08-21) ═══════════════════════
 *
 * 🔴 ÖLÇÜLDÜ: bu dosya aşağıda KENDİ `cron.schedule('0 0 * * *')`ünü kuruyor,
 * ama dosyayı HİÇBİR yer import etmiyor → modül hiç yüklenmiyor → o kayıt
 * HİÇ KOŞMUYOR. Üstteki "Runs nightly" cümlesi yıllardır YANLIŞTI.
 *
 * ⚠ İLK YAZIMDA BU MÜHÜRE YANLIŞ BİR GEREKÇE EKLEDİM ve aynı turda ölçülüp
 * düzeltildi — kayda geçer, çünkü sınıfı tanıdık ([[feedback-ham-sayi-yaniltir]]):
 * *"scheduler'da 17 cron sayılıyor ama log [15] diyor, fark bu ölü modül"*
 * demiştim. ÖLÇÜM: `scheduler.ts`te **16** kayıt var (17 değil), ve sayaç
 * **zaten dinamik** (`cron.getTasks().size`) — [15] eski bir SABİT dizeydi ve
 * çoktan düzeltilmiş. Üstelik bu dosya scheduler'da olmadığı için o sayıya
 * hiç girmiyordu; kurduğum bağ **aritmetik olarak imkânsızdı.**
 * Mührün gerekçesi (aşağısı) ayakta — ama gerekçe DEĞİL, süs olan bir sayı
 * hikâyesi mühre yapıştırılmıştı. Sayı, doğrulanmadan gerekçe olamaz.
 *
 * ═══ NEDEN BAĞLANMADI — ölçüm, tercih değil ═════════════════════════════
 *   · `circulatingSupply` SUNUCUDA hiçbir yerde okunmuyor  (grep: 0 isabet)
 *   · iOS'ta da okunmuyor                                   (grep: 0 isabet)
 *   · prod'da 41 item'ın 41'inde değer 0 — iş hiç koşmamış, kimse fark etmemiş
 * Yani hiç kimsenin okumadığı bir sayıyı hesaplamak için prod'a TEST EDİLMEMİŞ
 * bir cron eklemek RİSK ekler, kazanç eklemez. Ulaşılamayan koda müdahale
 * etmeme dersi bu oturumda kayıtlı (GEREK-0065).
 *
 * SİLİNMEDİ de ([[feedback-transform-dont-delete]]): tedarik hesabı bir gün
 * bir yüzeye bağlanırsa (kıtlık anlatımı, koleksiyon nadirliği) mantık burada
 * hazır durur. **Bağlandığı gün İLK İŞ:** mührü kaldır, `scheduler.ts`e
 * bağla, ve `circulatingSupply`i OKUYAN yüzeyi aynı turda yaz — okunmayan
 * sayı yeniden ölü koda döner.
 *
 * ⚠ Bu mühür `tests/jobs/jobs-are-scheduled.test.ts` tarafından tanınır:
 * bir iş ya SCHEDULER'DA olur ya MÜHÜRLÜ; üçüncü hâl (ne bağlı ne mühürlü)
 * artık imkânsız.
 */
export async function updateItemSupply(manualTrigger = false): Promise<{ updated: number }> {
  const jobId = `supply-update-${Date.now()}`;
  logger.info(`[SupplyJob] Starting supply update...`, { jobId, manualTrigger });

  try {
    // 1. Get all active items — KARAR 25 (G5/T9): coin eşyaları ATLANIR. Oyun
    //    içi sanal coinin "arzı" gerçek dünya sayısı değildir; `circulatingSupply`
    //    0 ve `lastSupplyUpdateAt` NULL kalır, ekran arz göstermez. (Coin
    //    satırında `quantity` zaten 0; toplamak sessizce 0 yazardı — o da yalan.)
    const items = await prisma.item.findMany({
      where: { status: 'ACTIVE', coinSymbol: null },
      select: { id: true, name: true, itemCode: true },
    });

    let updatedCount = 0;

    for (const item of items) {
      // 2. Aggregate circulating supply (Sum of all UserItems)
      // Note: This excludes StoreItems if they are moved out of UserItems (implementation dependent).
      // If StoreItems are just UserItems with a flag, this captures them.
      // If StoreItems are separate, we might need to sum them too.
      // Assuming robust system: UserItem is source of truth.

      const aggregation = await prisma.userItem.aggregate({
        where: { itemId: item.id },
        _sum: { quantity: true },
      });

      const circulatingSupply = BigInt(aggregation._sum.quantity ?? 0);

      // 3. Update Item record
      await prisma.item.update({
        where: { id: item.id },
        data: {
          // @ts-ignore
          circulatingSupply,
          lastSupplyUpdateAt: new Date(),
        },
      });

      updatedCount++;
    }

    logger.info(`[SupplyJob] Completed. Updated ${updatedCount} items.`, { jobId });
    return { updated: updatedCount };
  } catch (error: any) {
    logger.error(`[SupplyJob] Failed: ${error.message}`, { jobId, error });
    throw error;
  }
}

// Register Cron Job (Runs at 00:00 every day)
// Only valid if this file is imported in the main server entry
const shouldRegisterItemSupplyJob = process.env.NODE_ENV !== 'test';

export const itemSupplyJob = shouldRegisterItemSupplyJob
  ? cron.schedule(
      '0 0 * * *',
      () => {
        updateItemSupply().catch(err => logger.error('[SupplyJob] Cron failed', err));
      },
      {
        // @ts-ignore
        scheduled: false, // Don't auto-start, let the server start it if needed
      },
    )
  : null;
