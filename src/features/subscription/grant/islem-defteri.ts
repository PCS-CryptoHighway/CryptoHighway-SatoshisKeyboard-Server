/**
 * ABONELİK İŞLEM DEFTERİ — «bir mağaza işlem kimliği en çok BİR paket üretir».
 * (sk-orkestra #533, 2026-11-27 · emsal DERSLER KARAR 183 a · KARAR 129)
 *
 * ═══ KUSUR (izole DB'de ölçüldü: `tests/subscription/islem-tek-paket.test.ts`) ═══
 * Paketin kilidi `SubscriptionGrantLog` (`subscriptionId · reason · monthIndex`)
 * bir SAYAÇTIR, ödemenin kimliği değil. Yükseltme paketi ve süresi geçmiş dönüş
 * paketi "son sıra + 1" ile yazılır; satın alma ucunun tekrar kapısı da yalnız
 * SON işlem kimliğini tanır. Sonuç: aynı mağaza işlemi her sunulduğunda yeni bir
 * anahtar — yeni bir paket:
 *   · kendi iki eski işlemini dönüşümlü sunan hesap her turda yeni paket aldı;
 *   · aynı yeni işlemi aynı anda dört kez sunan hesap dört paket aldı;
 *   · bildirimin teslim ettiği yenileme, öteki uçtan yeniden paket üretti.
 *
 * ═══ KURAL — tek cümle ═════════════════════════════════════════════════════
 * Paket hesaba, satıra ya da sayaca değil MAĞAZA İŞLEMİNE bir kezdir. Kodun
 * kendi sözleşmesinin («paket sayısı = ödeme sayısı», `month-index.ts`) işlem
 * kimliğine bağlanmış hâli.
 *
 *  1. PAKET BAĞLANIR: mağaza işlemi karşılığı verilen her paket, verildiği
 *     transaction içinde o işleme bağlanır (`islemePaketBagla`). Paketi bağlı
 *     işlem `grantTierRewards`tan İKİNCİ kez geçemez — hangi yoldan gelirse
 *     gelsin (satın alma ucu · geri yükleme ucu · Apple yenileme bildirimi).
 *  2. GÖRÜLEN İŞLEM YAZILIR: bir uç bir işlemi değerlendirip paket vermediyse
 *     (ör. etkin abonelikte istemcinin sunduğu yenileme; onun paketini
 *     bildirim / cron verir) işlem "görüldü" diye yazılır (`islemiGorulduYaz`).
 *     Satın alma ucu görülmüş işleme sonradan paket ÜRETMEZ; bildirim yolu
 *     ise görülmüş ama paketi bağlanmamış işlemin aylık paketini verebilir.
 *  3. AYNI İŞLEM SIRAYA GİRER: `islemKilidi` aynı işlemin eşzamanlı
 *     sunumlarını serileştirir; ikincisi birincinin yazdığını GÖRÜR.
 *
 * ═══ KİŞİSİZ ═══════════════════════════════════════════════════════════════
 * Defter hesap kimliği TAŞIMAZ ve hiçbir tabloya bağlı değildir
 * (`SubscriptionArchive` ile aynı duruş). Hesap silinse de, abonelik başka
 * hesaba devredilse de bir işlemin paketi bir kezdir.
 *
 * ═══ SINIR (yazılı) ════════════════════════════════════════════════════════
 * Cron'un verdiği aylık paket bir mağaza işlemi TAŞIMAZ (cron ödemeyi görmez,
 * takvimi sayar). O ayın yenileme işlemi sunucuya hiçbir yoldan görünmediyse
 * deftere de düşmez. Cron'un ödemeyi görmeden paket vermesi ayrı iştir
 * (sk-orkestra #534 C).
 */
import {
  type PaymentProvider,
  type Prisma,
  type SubscriptionGrantReason,
  type SubscriptionTransactionLedger,
} from '@prisma/client';
import logger from '../../../core/config/logger';

/** İşlemin deftere İLK girdiği yol (`SubscriptionTransactionLedger.source`). */
export type IslemKaynagi = 'purchase' | 'restore' | 'webhook' | 'rotation';

/** Bir paketin karşılığı olabilecek mağaza işlemi. */
export interface MagazaIslemi {
  platform: PaymentProvider;
  /** Mağazanın işlem kimliği (`IValidationResult.transactionId`). */
  transactionId: string;
  /** Aboneliğin mağaza kimliği (`UserSubscription.originalTransactionId`). */
  originalTransactionId: string;
  kaynak: IslemKaynagi;
}

/**
 * AYNI İŞLEMİN EŞZAMANLI SUNUMLARINI SIRAYA SOKAR.
 *
 * Desen bu deponun kendi deseni (`grantTierRewards` · `daily-return.service`):
 * `pg_advisory_xact_lock`, transaction bitince KENDİLİĞİNDEN düşer. Aynı
 * transaction içinde yeniden alınabilir (satın alma ucu başta alır,
 * `grantTierRewards` yeniden ister).
 *
 * ⚠ SIRA: bir transaction bu kilidi abonelik satırına DOKUNMADAN önce almalı.
 * Satır kilidinden sonra alınırsa, kilidi başta alan öteki uçla çapraz bekler
 * (kilitlenme). Satın alma ve geri yükleme uçları bu yüzden başta alır.
 */
export async function islemKilidi(
  tx: Prisma.TransactionClient,
  platform: PaymentProvider,
  transactionId: string,
): Promise<void> {
  const anahtar = `abonelik-islem:${platform}:${transactionId}`;
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${anahtar}))::text`;
}

/** İşlemin defter satırı; hiç görülmediyse `null`. */
export function islemKaydi(
  tx: Prisma.TransactionClient,
  platform: PaymentProvider,
  transactionId: string,
): Promise<SubscriptionTransactionLedger | null> {
  return tx.subscriptionTransactionLedger.findUnique({
    where: { platform_transactionId: { platform, transactionId } },
  });
}

/** Bu işleme bir paket bağlanmış mı. */
export function paketiBagli(kayit: SubscriptionTransactionLedger | null): boolean {
  return kayit !== null && kayit.grantReason !== null;
}

/**
 * İşlemi "görüldü" diye yazar. Satır zaten varsa DOKUNMAZ (`ON CONFLICT DO
 * NOTHING`): bağlı paket, ilk görülme anı ve ilk yol aynen kalır.
 */
export async function islemiGorulduYaz(
  tx: Prisma.TransactionClient,
  islem: MagazaIslemi,
): Promise<void> {
  await tx.subscriptionTransactionLedger.createMany({
    data: [
      {
        platform: islem.platform,
        transactionId: islem.transactionId,
        originalTransactionId: islem.originalTransactionId,
        source: islem.kaynak,
      },
    ],
    skipDuplicates: true,
  });
}

/**
 * Az önce VERİLEN paketi işleme bağlar — paketle AYNI transaction içinde:
 * paket yazıldıysa bağ da yazılmıştır, bağ yazılamazsa paket de geri sarılır.
 *
 * `islemKilidi` altında çağrılır. İşlem daha önce "görüldü" diye yazıldıysa
 * paket o satıra bağlanır; yalnız paketi BOŞ satır güncellenir.
 */
export async function islemePaketBagla(
  tx: Prisma.TransactionClient,
  islem: MagazaIslemi,
  paket: { reason: SubscriptionGrantReason; monthIndex: number; tierLevel: number },
): Promise<void> {
  const paketAlanlari = {
    grantReason: paket.reason,
    grantMonthIndex: paket.monthIndex,
    grantTierLevel: paket.tierLevel,
    grantedAt: new Date(),
  };
  const baglanan = await tx.subscriptionTransactionLedger.updateMany({
    where: { platform: islem.platform, transactionId: islem.transactionId, grantReason: null },
    data: paketAlanlari,
  });
  if (baglanan.count > 0) return;

  const dogan = await tx.subscriptionTransactionLedger.createMany({
    data: [
      {
        platform: islem.platform,
        transactionId: islem.transactionId,
        originalTransactionId: islem.originalTransactionId,
        source: islem.kaynak,
        ...paketAlanlari,
      },
    ],
    skipDuplicates: true,
  });
  if (dogan.count === 0) {
    // Kilit altında beklenmez: satır var VE paketi dolu, yine de paket verildi.
    // Üstüne yazılmaz (ilk bağ kayıttır); sessiz de kalmaz.
    logger.error('subscription.ledger.secondGrantForTransaction', {
      platform: islem.platform,
      transactionId: islem.transactionId,
      originalTransactionId: islem.originalTransactionId,
      reason: paket.reason,
      monthIndex: paket.monthIndex,
    });
  }
}
