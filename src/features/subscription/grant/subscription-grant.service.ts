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
 * Transform prensibi: Early adopter welcome content (3.000 GOLD + 3 master)
 * bu servisin DIŞINDA, tryGrantEarlyUserReward içinde korunur. Buradan
 * gelen FIRST_PURCHASE / EARLY_ADOPTER grant'ı tier tablosu içeriğidir.
 */

import { Prisma, SubscriptionGrantReason } from '@prisma/client';
import logger from '../../../core/config/logger';
import { addUserItemByCode } from '../../user/item/user.item.service';
import { TIER_GRANTS, TierGrantContent } from './tier-grant.config';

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

  logger.info('subscription.grant.applied', {
    userId,
    subscriptionId: ctx.subscriptionId,
    reason: ctx.reason,
    monthIndex: ctx.monthIndex,
    tierLevel,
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

  // 3b. GOLD — UserItem{itemCode: GOLD, level: 0}.
  if (content.gold > 0) {
    await addUserItemByCode(tx, userId, 'GOLD', content.gold, 0);
  }

  // 3c. Scrolls.
  if (content.boostScrolls > 0) {
    await addUserItemByCode(tx, userId, 'REFINEMENT_BOOST_SCROLL', content.boostScrolls, 0);
  }
  if (content.copyScrolls > 0) {
    await addUserItemByCode(tx, userId, 'REFINEMENT_COPY_SCROLL', content.copyScrolls, 0);
  }

  // 3d. Equipment.
  for (const line of content.equipment) {
    await addUserItemByCode(tx, userId, line.itemCode, line.quantity, line.level);
  }

  // 3e. Master items.
  for (const line of content.masters) {
    await addUserItemByCode(tx, userId, line.itemCode, line.quantity, line.level);
  }
}
