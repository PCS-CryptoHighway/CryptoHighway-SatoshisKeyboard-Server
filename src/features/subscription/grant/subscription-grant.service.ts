/**
 * Subscription Grant Service — plan §10 implementation.
 *
 * `grantTierRewards` tek giriş noktasıdır; üç çağrı yerinde kullanılır:
 *   1. purchaseSubscription (FIRST_PURCHASE)                 — paid IAP başarılı olduktan sonra
 *   2. tryGrantEarlyUserReward (EARLY_ADOPTER)               — ilk 10k gift path
 *   3. processAppleWebhook DID_RENEW (MONTHLY_RENEWAL)       — real IAP yenilemesi
 *   4. lfa-subscription-monthly-grant worker (MONTHLY_RENEWAL) — lifetime grant cron'u
 *
 * İdempotency: SubscriptionGrantLog(subscriptionId, reason, monthIndex) unique.
 * Aynı monthIndex iki kez atanamaz → webhook replay veya cron çakışmasında
 * ikinci çağrı `existing` hit → erken return. Grant asla double olmaz.
 *
 * 🔴 #533 — o üçlü bir SAYAÇTIR, ödemenin kimliği değil: yükseltme ve süresi
 * geçmiş dönüş paketi "son sıra + 1" ile yazıldığı için aynı mağaza işlemi her
 * sunulduğunda yeni bir üçlü doğuyordu. Mağaza işlemi karşılığı verilen paket
 * artık İŞLEMİN KENDİSİNE de kilitlenir (`GrantContext.islem` ·
 * `grant/islem-defteri.ts`): bir mağaza işlem kimliği en çok bir paket üretir.
 *
 * Transform prensibi: Early adopter welcome content (3.000 GOLD + 3 master)
 * bu servisin DIŞINDA, tryGrantEarlyUserReward içinde korunur. Buradan
 * gelen FIRST_PURCHASE / EARLY_ADOPTER grant'ı tier tablosu içeriğidir.
 */

import { Prisma, SubscriptionGrantReason } from '@prisma/client';
import { invalidateEquippedEffectsCache } from "../../lfa/lfa.service";
import logger from '../../../core/config/logger';
import { addUserItemByCode } from '../../user/item/user.item.service';
import { TIER_GRANTS, TierGrantContent } from './tier-grant.config';
import {
  islemKaydi,
  islemKilidi,
  islemePaketBagla,
  islemiGorulduYaz,
  paketiBagli,
  type MagazaIslemi,
} from './islem-defteri';

export type TierLevel = 1 | 2 | 3 | 4;

export interface GrantContext {
  reason: SubscriptionGrantReason;
  /** UserSubscription.id — idempotency anchor. Starter pack için optional. */
  subscriptionId: string;
  /** 0 = first-grant, 1+ = N'inci ay monthly tick. MONTHLY_RENEWAL için zorunlu. */
  monthIndex: number;
  /**
   * ÖDENEN GERÇEK TUTAR (milliunit) — biliniyorsa defter satırına yazılır.
   * Verilmezse NULL kalır ve okuyucular onu "tutarı bilinmeyen" diye SAYAR;
   * katalog fiyatıyla DOLDURULMAZ (tahmin, ölçüm gibi sunulmaz).
   */
  priceMilliunits?: number;
  priceCurrency?: string;
  /**
   * 🔴 BU PAKETİN KARŞILIĞI OLAN MAĞAZA İŞLEMİ (#533).
   *
   * Verilirse «bir mağaza işlem kimliği en çok BİR paket üretir» kuralı burada
   * uygulanır: paketi bağlı işlem ikinci kez paket alamaz, verilen paket aynı
   * transaction içinde işleme bağlanır (`grant/islem-defteri.ts`).
   *
   * Verilmezse kapı koşmaz. Mağaza işlemi olmayan paketler böyledir: cron
   * telafisi (ödemeyi görmez, takvimi sayar) ve kurucu hediyesi.
   */
  islem?: MagazaIslemi;
}

/**
 * FİİLEN VERİLENİN ÖZETİ — istemcinin teslim töreni bunu gösterir.
 *
 * NEDEN VAR (2026-08-12): iOS `PackRevealPayload.forSubscription` grant'ı
 * İSTEMCİ TARAFINDA temsilî kuruyordu — her item `.standard` tier, adet 1.
 * Sunucu ise Tier 3'te TÜM teçhizatı **seviye 10**, Tier 4'te ayrıca 4 master
 * ve 20 boost parşömeni veriyor (`tier-grant.config.ts`). Yani ödeyen oyuncuya
 * aldığından AZI gösteriliyordu; istemci gerçeği bilemezdi çünkü satın alma
 * yanıtı yalnız `UserSubscription` satırını döndürüyordu.
 *
 * Eksik-iddia da bir yanlış beyandır — fazla-iddia kadar. Tek doğru kaynak
 * grant'ı uygulayan koddur; özet o koddan doğar, ayrı bir tablodan değil.
 */
export interface GrantSummary {
  p1x: string;
  gold: number;
  /** GOLD hariç her satır (parşömen + teçhizat + master), verilen SEVİYESİYLE. */
  items: Array<{ itemCode: string; quantity: number; level: number }>;
}

/**
 * ÇALIŞMA-ZAMANI KAPISI — P1X satın alma yoluyla ASLA verilmez.
 *
 * Neden AYRI ve ADLI bir fonksiyon: kapı `applyGrantContent`in içinde gömülü
 * bir `if`ti ve o fonksiyon modül-özel + async + DB'ye bağlı olduğu için
 * KAPI TEST EDİLEMİYORDU. Mutasyonla ölçüldü: reddi tamamen kaldırdım ve
 * süit 33/33 YEŞİL kaldı — yani "üç katmanlı koruma" iddiasının ikinci
 * katmanı bir iddiadan ibaretti. Adlandırılıp dışa açıldı; artık çiviliyor.
 *
 * @returns reddedildi mi (true = P1X verilmedi ve hata loglandı)
 */
export function refuseP1xGrant(userId: string, p1x: string): boolean {
  if (p1x === '0') return false;
  logger.error('subscription.grant.p1xRefused', {
    userId,
    attempted: p1x,
    why: 'P1X satın alma yoluyla ASLA verilmez (compliance + 5 oyuncu yüzeyi)',
  });
  return true;
}

/** İçerikten özet — `applyGrantContent`in AYNI alanlarından okur (drift imkânsız). */
function summarize(content: TierGrantContent): GrantSummary {
  const items: GrantSummary['items'] = [];
  if (content.boostScrolls > 0) {
    items.push({ itemCode: 'REFINEMENT_BOOST_SCROLL', quantity: content.boostScrolls, level: 0 });
  }
  if (content.copyScrolls > 0) {
    items.push({ itemCode: 'REFINEMENT_COPY_SCROLL', quantity: content.copyScrolls, level: 0 });
  }
  for (const line of [...content.equipment, ...content.masters]) {
    items.push({ itemCode: line.itemCode, quantity: line.quantity, level: line.level });
  }
  return { p1x: content.p1x, gold: content.gold, items };
}

/**
 * Bir kullanıcıya tier seviyesine göre grant uygular. Idempotent.
 * Zaten log'lanmış (subscriptionId, reason, monthIndex) kombinasyonu için noop.
 *
 * Dönüş: fiilen uygulanan içeriğin özeti — idempotent atlamada `null`
 * (hiçbir şey verilmedi, dolayısıyla gösterilecek teslim de yok).
 */
export async function grantTierRewards(
  userId: string,
  tierLevel: TierLevel,
  ctx: GrantContext,
  tx: Prisma.TransactionClient,
): Promise<GrantSummary | null> {
  // ═══ 🔴 #533 · BİR MAĞAZA İŞLEM KİMLİĞİ EN ÇOK BİR PAKET ÜRETİR ═══════════
  //
  // Aşağıdaki sıra kilidi `(abonelik, sebep, sıra)` üçlüsünü korur; ama
  // yükseltme ve süresi geçmiş dönüş paketinin sırası "son sıra + 1"dir, yani
  // AYNI ödeme her sunulduğunda YENİ bir üçlü doğar ve bu kilit onu yeni bir
  // paket sanar. Ödemenin kendi kimliği ayrıca kilitlenir ve sorulur:
  // paketi bağlı işlem buradan ikinci kez geçemez.
  //
  // ⚠ SIRA: işlem kilidi sıra kilidinden ÖNCE. Bütün çağıranlar aynı sırayla
  // alır (işlem → sıra); ters sıra iki akışı çapraz bekletirdi.
  if (ctx.islem) {
    await islemKilidi(tx, ctx.islem.platform, ctx.islem.transactionId);
    const kayit = await islemKaydi(tx, ctx.islem.platform, ctx.islem.transactionId);
    if (paketiBagli(kayit)) {
      logger.info('subscription.grant.transactionAlreadyGranted', {
        userId,
        subscriptionId: ctx.subscriptionId,
        reason: ctx.reason,
        monthIndex: ctx.monthIndex,
        platform: ctx.islem.platform,
        transactionId: ctx.islem.transactionId,
        grantedReason: kayit?.grantReason,
        grantedMonthIndex: kayit?.grantMonthIndex,
        grantedAt: kayit?.grantedAt?.toISOString(),
      });
      return null;
    }
    // İşlem deftere HEMEN girer (paketsiz, "görüldü"); paket aşağıda verilirse
    // bu satıra bağlanır. İki sebep:
    //  · Sıra aşağıda "zaten verilmiş" çıkarsa (ör. yenileme bildiriminden
    //    önce koşan cron) işlem yine de değerlendirilmiş sayılır; satın alma
    //    ucu ona sonradan başka bir sırayla paket üretmez.
    //  · Defter satırı oyuncunun eşya satırlarından ÖNCE yazılır. Satın alma
    //    ucu da satırın eski son işlemini eşyalardan önce yazar; iki akış aynı
    //    işlem kaydında karşılaşırsa bekleyen taraf eşya kilidi tutmaz
    //    (çapraz bekleme olmaz).
    await islemiGorulduYaz(tx, ctx.islem);
  }

  // ═══ 🔴 YARIŞ KİLİDİ — "önce OKU sonra YAZ" satın almayı düşürüyordu ═══
  //
  // Aşağıdaki idempotency kontrolü read-then-write'tır: eşzamanlı iki akış
  // (03:00 cron + Apple DID_RENEW webhook, ya da lapse dönüşü + cron) ikisi
  // de `existing`i BOŞ görür, ikisi de içeriği uygular, yazan ikinci taraf
  // unique ihlali (P2002) alır.
  //
  // Cron'da bu yutulur, webhook'ta Apple retry'a düşer — ikisi de kabul
  // edilebilir. AMA `purchaseSubscription` grant'ı SATIN ALMA
  // TRANSACTION'ININ İÇİNDE çağırıyor (üç ayrı dal). Orada bir P2002
  // abonelik satırının yazılmasını da GERİ ALIR: **para alınmış, abonelik
  // yok.** Bu deponun en pahalı sınıfı.
  //
  // ⚠ NEDEN "create + P2002 yakala" DEĞİL (görünürdeki kolay çözüm):
  // Postgres'te bir transaction içinde constraint ihlali transaction'ı
  // ABORT eder; hatayı yakalasak da sonraki sorgular "current transaction
  // is aborted" ile düşer. Yani o desen burada satın almayı yine öldürürdü.
  // (`daily-return`'ün "yarışta kaybeden P2002 ile düşer" deseni ORADA
  // doğrudur — kaybeden hiçbir şey yapmamış olur; burada kaybeden ÖDEMEDİR.)
  //
  // Desen icat edilmedi — bu deponun kendi ikinci deseni:
  //   daily-return.service.ts → pg_advisory_xact_lock(hashtext(userId))
  //   fightarena.service.ts   → pg_advisory_xact_lock(hashtext('fightarena:'+userId))
  // Kilit transaction sonunda KENDİLİĞİNDEN düşer (xact), elle unlock yok.
  // Serileşen ikinci akış `existing`i GÖRÜR ve temizce `null` döner.
  const kilitAnahtari = `grant:${ctx.subscriptionId}:${ctx.reason}:${ctx.monthIndex}`;
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${kilitAnahtari}))::text`;

  // 1. Idempotency check.
  const existing = await tx.subscriptionGrantLog.findUnique({
    where: {
      grant_idempotency: {
        subscriptionId: ctx.subscriptionId,
        reason: ctx.reason,
        monthIndex: ctx.monthIndex,
      },
    },
  });
  if (existing) {
    logger.info('subscription.grant.alreadyApplied', {
      userId,
      subscriptionId: ctx.subscriptionId,
      reason: ctx.reason,
      monthIndex: ctx.monthIndex,
    });
    // #533 — bu sıranın paketi başka bir yoldan teslim edilmişti; işlem
    // yukarıda deftere "görüldü" diye girdi, paket bağlanmaz.
    return null;
  }

  // 2. İçeriği seç — monthly tick ise monthly, değilse first-grant.
  const bundle = TIER_GRANTS[tierLevel];
  const content: TierGrantContent =
    ctx.reason === SubscriptionGrantReason.MONTHLY_RENEWAL ? bundle.monthly : bundle.firstGrant;

  // 3. Uygula.
  await applyGrantContent(userId, content, tx);

  // 4. Log kaydı — idempotency anchor.
  await tx.subscriptionGrantLog.create({
    data: {
      userId,
      subscriptionId: ctx.subscriptionId,
      reason: ctx.reason,
      monthIndex: ctx.monthIndex,
      tierLevel,
      // İkisi BİRLİKTE yazılır; para birimi olmadan tutar toplanamaz.
      priceMilliunits:
        ctx.priceMilliunits != null && ctx.priceCurrency ? ctx.priceMilliunits : null,
      priceCurrency:
        ctx.priceMilliunits != null && ctx.priceCurrency ? ctx.priceCurrency : null,
    },
  });

  // 5. #533 — paket, karşılığı olan mağaza işlemine BAĞLANIR (aynı transaction:
  //    paket yazıldıysa bağ da yazılmıştır).
  if (ctx.islem) {
    await islemePaketBagla(tx, ctx.islem, {
      reason: ctx.reason,
      monthIndex: ctx.monthIndex,
      tierLevel,
    });
  }

  logger.info('subscription.grant.applied', {
    userId,
    subscriptionId: ctx.subscriptionId,
    reason: ctx.reason,
    monthIndex: ctx.monthIndex,
    tierLevel,
    transactionId: ctx.islem?.transactionId,
  });

  return summarize(content);
}

// KALKAN §6-9 (2026-08-09) — grantStarterPack SÖKÜLDÜ: çağıranı yoktu ve
// STARTER_PACK_GRANT (gold:100) ile canlı starter paketinin PackDefinition
// içeriği İKİ FARKLI GERÇEKTİ (iç tutarlılık ihlalinin kod düzeyi — H6'nın
// uyuyan sınıfı). Tek gerçek: PackDefinition; paket teslimi purchase PACK
// yolundan akar.

/**
 * TierGrantContent'i kullanıcıya uygular. Her alan 0/boş ise no-op.
 */
async function applyGrantContent(
  userId: string,
  content: TierGrantContent,
  tx: Prisma.TransactionClient,
): Promise<void> {
  // ── 3a. P1X — ASLA VERİLMEZ (2026-08-17, ÇALIŞMA-ZAMANI KAPISI)
  //
  // Burada eskiden P1X VEREN bir dal vardı ve `TierGrantContent.p1x` bir
  // `string`di; koruma yalnızca config'teki sekiz satırın `'0'` yazılı
  // olmasıydı. Yani oyunun en çok tekrarladığı kamu iddiasını (*"P1X is
  // never sold"*, beş oyuncu yüzeyi + Apple inceleme taahhüdü) bir YORUM
  // koruyordu. Tip artık `'0'` literali (derleme kapısı) — ama tip daralması
  // her yolu kapatmaz: veri bir gün başka bir kaynaktan (DB/JSON/`as any`)
  // gelirse derleyici susar. Bu yüzden REDDİ ÇALIŞMA ZAMANINDA DA yazıyoruz.
  //
  // NEDEN "throw" DEĞİL: bu kod aylık grant cron'undan (`03:00`) transaction
  // içinde koşuyor. Atmak, ÖDEMİŞ bir oyuncunun Gold + item grant'ını da
  // düşürürdü — yani bir config hatasının bedelini oyuncu öderdi. Doğru
  // davranış: P1X'i REDDET, kalanı TESLİM ET, ve sessiz kalMA.
  refuseP1xGrant(userId, content.p1x as string);

  // 🔴 NAKİT RAYI ↔ GOLD RAYI (GEREK-1353) — ABONELİK GRANT'I NAKİT RAYIDIR.
  //
  // KUSUR NEYDİ (2026-09-07, PK-doktrin-09 turunda ölçüldü): bu beş çağrının
  // HİÇBİRİ `origin` geçmiyordu ⇒ hepsi varsayılan `'EARNED'` ile doğuyordu.
  // Oysa abonelik GERÇEK PARAYLA alınır. Satış kapısının kendi yorumu kuralı
  // yazıyor (`store.item.service.ts`):
  //
  //   "Gold'a çevrilebilseydi, oyun içi para gerçek paraya BAĞLANIRDI: kimse
  //    Gold satın almak zorunda kalmaz, herkes paketten alıp pazarda bozdurur."
  //   "⚠ AYRIM SINIFTA DEĞİL, O KOPYANIN GELİŞİNDE."
  //
  // Yani ray açıktı: Ultimate al → Tier-4 teçhizat + master + parşömen gelir →
  // pazarda Gold'a bozdur. NAKİT → GOLD. Kapı (`origin === 'PURCHASE'`) vardı
  // ve bu yol onu HİÇ tetiklemiyordu — kapının varlığı kapsamı değildir.
  //
  // ⚠ BEDELİ YAZILI ve ZATEN KABUL EDİLMİŞ: `addUserItemByCode`in kendi yorumu
  // "karışımda EN KISITLAYICI köken kazanır" diyor ve "dürüst kazanılmış kopya
  // da ilan edilemez hale gelir" bedelini açıkça üstleniyor. Abone bu bedeli
  // ödüyor; alternatif nakit→Gold rayını AÇIK bırakmaktı.
  //
  // ⚠ GOLD BİLEREK DIŞARIDA: `store.item.service.ts:37` GOLD'un listelenmesini
  // ZATEN mutlak yasaklıyor ("GOLD cannot be listed on the market"), yani ray
  // oradan geçmiyor. Kullanıcının TEK GOLD satırını kalıcı olarak `PURCHASE`
  // damgalamak, hiçbir rayı kapatmadan ileride okunacak bir alanı kirletirdi.
  // Kapsamı gereğinden geniş tutmak da bir kusurdur.

  // 3b. GOLD — UserItem{itemCode: GOLD, level: 0}. (origin: yukarıdaki not)
  if (content.gold > 0) {
    // Para birimi — rozet fikri anlamsız, `UNKNOWN` AÇIKÇA seçilir.
    await addUserItemByCode(tx, userId, 'GOLD', content.gold, 0, 'EARNED', 'UNKNOWN');
  }

  // 3c. Scrolls — SATILABİLİR ⇒ nakit rayı damgası.
  if (content.boostScrolls > 0) {
    await addUserItemByCode(
      tx, userId, 'REFINEMENT_BOOST_SCROLL', content.boostScrolls, 0, 'PURCHASE',
      'GRANT_SUB', 'Abonelik',
    );
  }
  if (content.copyScrolls > 0) {
    await addUserItemByCode(
      tx, userId, 'REFINEMENT_COPY_SCROLL', content.copyScrolls, 0, 'PURCHASE',
      'GRANT_SUB', 'Abonelik',
    );
  }

  // 3d. Equipment — SATILABİLİR ⇒ nakit rayı damgası.
  // KAZANIM İZİ: abonelik VERİR, oyuncu KAZANMAZ ⇒ `GRANT_SUB`. Rozet basmaz.
  // Aynı parçayı sonradan rütbeyle kazanırsa iz YÜKSELİR (kafes tek yönlü).
  for (const line of content.equipment) {
    await addUserItemByCode(
      tx, userId, line.itemCode, line.quantity, line.level, 'PURCHASE',
      'GRANT_SUB', 'Abonelik',
    );
  }

  // 3e. Master items — SATILABİLİR ⇒ nakit rayı damgası.
  for (const line of content.masters) {
    await addUserItemByCode(
      tx, userId, line.itemCode, line.quantity, line.level, 'PURCHASE',
      'GRANT_SUB', 'Abonelik',
    );
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// K-3 · CLAWBACK — iade edilen abonelik grant'ı GERİ ALINIR (2026-08-29)
//
// ═══ KAPATILAN KUSUR (rapor 08 §K-3 — "EN AĞIR ekonomi bulgusu") ══════════
// Ultimate ($44.99) alan oyuncu ~225.000 Gold + master + parşömen alıyor,
// Apple'dan iade ediyor, HEPSİNİ KORUYORDU. Kod tabanında
// `SubscriptionGrantLog`'u tersine çeviren TEK SATIR yoktu. Kataloğun en
// pahalı ürününde, SINIRSIZ TEKRARLANABİLİR bir gelir kaybı.
//
// ═══ NEDEN AYRI BİR "NE VERİLDİ" TABLOSU YOK — VE OLMAMALI ═══════════════
// `SubscriptionGrantLog` içeriği değil `tierLevel` + `reason` + `monthIndex`
// tutar; verilen şey `TIER_GRANTS`ten DETERMİNİSTİK türer. Clawback aynı
// haritadan okur — yani grant ve geri-alma TEK KAYNAKTAN beslenir ve
// ayrışamazlar. İçeriği ikinci bir tabloya kopyalasaydık, o kopya bir gün
// config'ten sapardı ve hangisinin doğru olduğunu kimse bilemezdi.
//
// ⚠ SINIR (yazılı): `TIER_GRANTS` GEÇMİŞE DÖNÜK değiştirilirse, eski bir
// grant'ın clawback'i BUGÜNKÜ içeriği geri alır. Bu bilinçli bir takas:
// tek-kaynak drift'i imkânsız kılar, tarihsel doğruluğu ise config'in
// donukluğuna emanet eder (`tier-grant.config.ts` zaten K1/K9 kararıyla
// DONUK ve değişimi Reader'ın onayına bağlı).
// ═══════════════════════════════════════════════════════════════════════════

/** Bir clawback turunun ölçülebilir sonucu — çağıran bunu loglar/test eder. */
export interface ClawbackSummary {
  /** Geri alınan grant log satırı sayısı (idempotent atlananlar HARİÇ). */
  revokedGrants: number;
  /** Toplam geri alınan GOLD. */
  gold: number;
  /** Geri alınan item satırları (kod + adet + seviye). */
  items: Array<{ itemCode: string; quantity: number; level: number }>;
  /** Zaten geri alınmış olduğu için atlanan satır sayısı. */
  alreadyRevoked: number;
}

/**
 * Bir kullanıcıdan bir item'ı ATOMİK olarak düşürür — bakiye yetmezse NEGATİFE
 * düşer ve borç bırakır.
 *
 * 🔴 NEDEN `consumeUserItemByCode` DEĞİL: o fonksiyon yetersizlikte FIRLATIR.
 * Clawback'te fırlatmak yanlış olurdu — oyuncu Gold'u çoktan harcamış olabilir
 * ve o hâlde iade tamamen iptal olurdu (para geri verilmiş, ürün cepte).
 *
 * 🔴 NEDEN `updateMany` + `decrement`: rapor §K-5 mevcut iade yolundaki
 * `newQty = okunan - n` desenini "atomik olmayan read-modify-write" diye
 * işaretliyor — okuma ile yazma arasına giren bir grant tamamen silinir.
 * Burada o hata TEKRARLANMAZ: düşüm veritabanında tek ifadede olur.
 *
 * Negatif bakiye bu depoda KABUL EDİLMİŞ bir politikadır: mevcut iade yolu da
 * Gold'u negatife çeker ve iade-borcu makinesi (`scanExpiredGracePeriodsAndSuspend`)
 * onun üstüne kuruludur. Clawback aynı sözleşmeyi izler, yeni bir tane icat etmez.
 */
async function clawbackItem(
  tx: Prisma.TransactionClient,
  userId: string,
  itemCode: string,
  quantity: number,
  level: number,
): Promise<void> {
  if (quantity <= 0) return;
  const item = await tx.item.findUnique({ where: { itemCode }, select: { id: true } });
  if (!item) {
    // Katalogdan düşmüş bir item geri alınamaz — ama SESSİZ kalmaz.
    logger.error('subscription.clawback.itemMissing', { userId, itemCode, quantity });
    return;
  }
  const etkilenen = await tx.userItem.updateMany({
    where: { userId, itemId: item.id, level },
    data: { quantity: { decrement: quantity } },
  });
  // KARAR 67: geri alınan kopya bir rozet pasifinin son kopyası olabilir →
  // LFA etki önbelleği düşer, pasif bir sonraki tap'te uyur.
  invalidateEquippedEffectsCache(userId);
  if (etkilenen.count === 0) {
    // Satır hiç yok: oyuncu bu item'ı hiç tutmamış (ya da silinmiş). Borç
    // yine de yazılır — aksi hâlde iade edilen ürün bedelsiz kalırdı.
    await tx.userItem.create({
      // Geri alınan bir ABONELİK grant'ının borç satırı — köken ve iz
      // grant'ın kendisiyle aynı yazılır.
      data: {
        userId, itemId: item.id, level, quantity: -quantity,
        origin: 'PURCHASE', acquisition: 'GRANT_SUB',
      },
    });
  }
}

/**
 * Bir aboneliğin TÜM yürürlükteki grant'larını geri alır. İdempotent.
 *
 * İdempotency ÜÇ katman:
 *   1. `revokedAt IS NULL` filtresi — zaten geri alınmış satır seçilmez
 *   2. `updateMany({ where: { revokedAt: null } })` — koşullu damga; iki
 *      eşzamanlı tur aynı satırı iki kez düşüremez (rowcount 0 → atla)
 *   3. `pg_advisory_xact_lock` — grant yolunun KENDİ deseni; clawback ile
 *      grant'ın çakışması serileşir (aynı anahtar uzayı)
 *
 * ⚠ Apple REFUND bildirimini RETRY EDER (2xx olmayan yanıtta). İdempotency
 * olmadan ikinci bildirim oyuncuyu İKİ KEZ borçlandırırdı.
 */
export async function clawbackTierRewards(
  userId: string,
  subscriptionId: string,
  tx: Prisma.TransactionClient,
): Promise<ClawbackSummary> {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`clawback:${subscriptionId}`}))::text`;

  const loglar = await tx.subscriptionGrantLog.findMany({
    where: { subscriptionId, revokedAt: null },
    select: { id: true, reason: true, tierLevel: true, monthIndex: true },
    orderBy: { grantedAt: 'asc' },
  });

  const ozet: ClawbackSummary = { revokedGrants: 0, gold: 0, items: [], alreadyRevoked: 0 };
  const simdi = new Date();

  for (const log of loglar) {
    // Koşullu damga ÖNCE: kazanan tur içeriği düşürür, kaybeden hiç dokunmaz.
    const damga = await tx.subscriptionGrantLog.updateMany({
      where: { id: log.id, revokedAt: null },
      data: { revokedAt: simdi },
    });
    if (damga.count === 0) {
      ozet.alreadyRevoked += 1;
      continue;
    }

    const tier = log.tierLevel as TierLevel;
    const bundle = TIER_GRANTS[tier];
    if (!bundle) {
      logger.error('subscription.clawback.unknownTier', { userId, subscriptionId, tier });
      continue;
    }
    // Grant'ın SEÇTİĞİ içeriğin AYNISI — `grantTierRewards` ile birebir kural.
    const content: TierGrantContent =
      log.reason === SubscriptionGrantReason.MONTHLY_RENEWAL ? bundle.monthly : bundle.firstGrant;
    const verilen = summarize(content);

    if (verilen.gold > 0) {
      await clawbackItem(tx, userId, 'GOLD', verilen.gold, 0);
      ozet.gold += verilen.gold;
    }
    for (const line of verilen.items) {
      await clawbackItem(tx, userId, line.itemCode, line.quantity, line.level);
      ozet.items.push(line);
    }
    ozet.revokedGrants += 1;
  }

  logger.info('subscription.clawback.applied', {
    userId,
    subscriptionId,
    revokedGrants: ozet.revokedGrants,
    alreadyRevoked: ozet.alreadyRevoked,
    gold: ozet.gold,
    itemSatiri: ozet.items.length,
  });
  return ozet;
}
