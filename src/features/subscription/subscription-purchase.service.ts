import prisma from '../../core/config/db';
import { isProductBlocked } from '../purchase/storefront-guard';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import logger from '../../core/config/logger';
import storeProviderService from '../store-provider';
import { PaymentProvider, SubscriptionGrantReason, SubscriptionStatus } from '@prisma/client';
import { getSecureContext } from '../../core/config/context';
import { ensurePermission } from '../../core/services/permission.service';
import { grantTierRewards, GrantSummary, TierLevel } from './grant/subscription-grant.service';
import { addMonthsUTC } from './grant/month-index';
import { jetonBuHesabinMi } from '../store-provider/hesap-jetonu';
import { removeSubscriptionRoleSafely } from './subscription-role.guard';
import { verifyAndDecodeTransaction } from '../store-provider/apple.jws-verifier';
import { anchorForIndex } from './grant/month-index';
import {
  bekleyenTeslimiDefterle,
  bekleyenTeslimiKapat,
  geciciDogrulamaHatasi,
} from '../purchase/bekleyen-teslim';
import { abonelikBaglandiginiBildir, arsivdenDirilt } from './abonelik-arsivi';
import { abonelikAktifMi } from './subscription.predicate';
import {
  islemKaydi,
  islemKilidi,
  islemiGorulduYaz,
  type MagazaIslemi,
} from './grant/islem-defteri';

/**
 * Kullanıcı abonelik satın alır (İlk satın alma)
 * Bu endpoint frontend'den çağrılır, satın alma doğrulanır ve UserSubscription oluşturulur
 * Sonrasında webhook'lar aboneliği yönetir (yenileme, iptal, vs.)
 */
/** #535 — tanınmayan işlemde «geçmiş dönem» payı: fatura yeniden denemesi alım anını kaydırabilir. */
const GECMIS_ALIM_PAYI_MS = 3 * 86_400_000;

export const purchaseSubscription = async (data: {
  storeProductId: string;
  receipt: string;
  provider: PaymentProvider;
  signedTransaction?: string;
}) => {
  try {
    ensurePermission('subscription/PURCHASE', { allowRoles: ['USER'] });
    const ctx = getSecureContext();
    if (!ctx) {
      throw new HttpError(401, 'Unauthorized');
    }

    const userId = ctx.userId;
    // MİSAFİR B1: kapı YOK — notifyBackend bu uca parası ALINMIŞ aboneliği
    // teslim etmeye gelir; kapı istemcide, StoreKit öncesinde (S7).
    const { storeProductId, receipt, provider } = data;

    logger.debug('subscription.purchase.start', { userId, storeProductId, provider });

    // StoreProduct'ı kontrol et (ID veya Apple/Google product ID ile arama)
    let storeProduct = await prisma.storeProduct.findUnique({
      where: { id: storeProductId },
      include: {
        subscriptionPlans: true,
      },
    });

    // UUID ile bulunamadıysa Apple/Google product ID ile dene
    if (!storeProduct) {
      storeProduct = await prisma.storeProduct.findFirst({
        where: {
          OR: [
            { appleProductId: storeProductId },
            { googleProductId: storeProductId },
          ],
        },
        include: {
          subscriptionPlans: true,
        },
      });
    }

    if (!storeProduct) {
      throw new HttpError(404, 'Store product not found');
    }

    if (storeProduct.subscriptionPlans.length === 0) {
      throw new HttpError(400, 'Store product has no subscription plan');
    }

    const subscriptionPlan = storeProduct.subscriptionPlans[0];
    const providerProductId =
      provider === PaymentProvider.APPLE
        ? storeProduct.appleProductId
        : storeProduct.googleProductId;

    // D1 — ödeme öncesi teslim edilebilirlik kapısı (410; 409 DEĞİL —
    // istemci 409'u finish ediyor, 410'da işlem kuyrukta yaşar).
    if (providerProductId && isProductBlocked(providerProductId)) {
      throw new HttpError(
        410,
        'Product is not deliverable right now',
        undefined,
        'PRODUCT_NOT_DELIVERABLE',
      );
    }
    // Satın alma doğrulama
    const validationResult = await storeProviderService.validate({
      provider,
      token: receipt,
      productId: providerProductId,
    });

    if (!validationResult.success || !validationResult.isValid) {
      // 🔴 GEÇİCİ ≠ GEÇERSİZ (DERSLER KARAR 19b) — `purchase.service`in ikizi.
      // Sağlayıcı sonuçsuz kaldıysa 400 değil 503 + bekleyen teslim kaydı.
      if (validationResult.transient) {
        const kayit = await bekleyenTeslimiDefterle({
          userId,
          provider,
          transactionId: validationResult.transactionId,
          productRef: providerProductId,
          komut: { kind: 'SUBSCRIPTION', body: { storeProductId, receipt, provider } },
          hata: validationResult.error ?? null,
        });
        logger.warn('subscription.purchase.validation.transient', {
          userId,
          provider,
          transactionId: validationResult.transactionId,
          attempts: kayit.denemeler,
          newLedgerRow: kayit.yeni,
        });
        throw geciciDogrulamaHatasi(
          'SUBSCRIPTION_PURCHASE_VALIDATION_UNAVAILABLE',
          provider,
          validationResult.transactionId,
          kayit.denemeler,
        );
      }
      throw new HttpError(
        400,
        'Subscription purchase validation failed',
        {
          provider,
          validationError: validationResult.error,
          transactionId: validationResult.transactionId,
        },
        'SUBSCRIPTION_PURCHASE_VALIDATION_ERROR',
      );
    }

    // Integrity: imzalı transaction'ın gerçek productId'si, iddia edilen tier ile
    // eşleşmeli — yoksa ucuz bir makbuzla pahalı abonelik tier'ı talep edilebilir.
    if (validationResult.productId && validationResult.productId !== providerProductId) {
      logger.error('subscription.integrity.productMismatch', {
        expected: providerProductId,
        received: validationResult.productId,
        transactionId: validationResult.transactionId,
      });
      throw new HttpError(
        400,
        'Subscription purchase validation failed',
        { provider, transactionId: validationResult.transactionId },
        'SUBSCRIPTION_PURCHASE_VALIDATION_ERROR',
      );
    }

    // TESLİM TÖRENİNİN GERÇEĞİ (2026-08-12) — istemci ödediğinin karşılığını
    // ancak sunucu söylerse doğru gösterebilir. Bu tur içinde FİİLEN uygulanan
    // grant'ın özeti burada toplanır; hiçbir grant uygulanmadıysa (replay /
    // idempotent atlama) `null` kalır ve istemci tören GÖSTERMEZ.
    let grantSummary: GrantSummary | null = null;

    const originalTransactionId =
      validationResult.originalTransactionId || validationResult.transactionId;

    // ═══ 🔴 21.302 · CİHAZ BELGESİ — Apple kimliği aboneliğin sahibidir ═══
    //
    // 21.301 yalnız YENİ ödemeyi (appAccountToken) devredebiliyordu. Apple
    // kimliğinde abonelik ZATEN etkinse Apple yeni ödeme almaz, jetonlu
    // işlem de doğmaz ⇒ oyuncu kalıcı çıkmazdaydı ve çözüm olarak ona
    // "Ayarlar'dan iptal et" denmişti. Reader (2026-09-19): "herkese böyle
    // mi söylicez iptal et yeniden al … sorun kodlarda olduğu bariz".
    //
    // Kural (sektörün varsayılanı): abonelik Apple kimliğinin malıdır. O
    // kimliği taşıyan cihaz, oyuncunun BİLİNÇLİ eylemiyle (satın al · geri
    // yükle) Apple'ın İMZALI işlem belgesini sunarsa abonelik o anki oyun
    // hesabına geçer. İşlem NUMARASI tek başına yetmez (ele geçirilebilir);
    // belgenin imzası Apple kök sertifikasıyla doğrulanır ve aynı aboneliğe
    // (originalTransactionId) ait olmalıdır. Arka plan yenilemeleri belge
    // göndermez — hesaplar arasında kendiliğinden gidip gelme olmaz.
    let cihazBelgesiDogrulandi = false;
    if (data.signedTransaction && provider === PaymentProvider.APPLE) {
      try {
        const belge = await verifyAndDecodeTransaction(data.signedTransaction);
        cihazBelgesiDogrulandi = belge.originalTransactionId === originalTransactionId;
        if (!cihazBelgesiDogrulandi) {
          logger.warn('subscription.purchase.cihazBelgesi.baskaAbonelik', {
            beklenen: originalTransactionId,
            gelen: belge.originalTransactionId,
          });
        }
      } catch (e) {
        logger.warn('subscription.purchase.cihazBelgesi.dogrulanamadi', {
          originalTransactionId,
          hata: String(e).slice(0, 120),
        });
      }
    }

    // ═══ ABONELİK BİTİŞİ: TAHMİN DEĞİL, İMZALI GERÇEK (2026-08-22) ═══
    //
    // 🔴 Buradaki iki satır `expiresAt.setMonth(getMonth() + 1)` idi ve JS'te
    // `setMonth` AY SONU KIRPMASI YAPMAZ: 31 Ocak + 1 ay → "31 Şubat" → 3 Mart.
    // Ölçüldü (2026-01-01→2029-12-31, 1.461 gün): **27 günde** sapıyor, toplam
    // **37 fazla gün**, en büyüğü **+3 gün**. Sapmanın yönü HER ZAMAN oyuncunun
    // lehine — hak süresi sessizce UZUYOR, yani ödenmemiş gün teslim ediliyor.
    //
    // ⚠ VE BU SINIF BU DEPODA ZATEN TEŞHİS EDİLMİŞTİ: `grant/month-index.ts`
    // aynı tuzağı yazıyla belgeliyor ("26.304 vakada 313 bozuk") ve ay sonu
    // kırpmasıyla çözmüştü — ama çözüm o fonksiyonun İÇİNE gömülüydü, bu yüzden
    // aynı tuzak burada İKİNCİ KEZ kuruldu. Çözüm artık paylaşılan bir sembol.
    //
    // SIRALAMA: (1) Apple'ın İMZALI `expiresDate`i varsa O kullanılır — tahmin
    // etmek yerine ölçmek. (2) Yoksa kırpmalı ay aritmetiği. Sağlayıcı bitiş
    // göndermeyen bir üründe (ya da Google yolunda) davranış eskisi gibi kalır,
    // yalnız gün taşması olmaz.
    // #535 — Apple'ın imzalı alım anı; satırın son işleminin alım anı olarak saklanır.
    const alimAni = validationResult.purchaseDateMs ? new Date(validationResult.purchaseDateMs) : null;
    let expiresAt: Date | null = null;
    if (subscriptionPlan.duration === 'MONTHLY') {
      expiresAt = validationResult.expiresAtMs
        ? new Date(validationResult.expiresAtMs)
        : addMonthsUTC(new Date(), 1);
    }

    // #382 — abonelik bu istekte silinmiş bir hesabın arşivinden geri kurulduysa
    // `true`: oyuncuya transaction yazıldıktan SONRA haber verilir.
    let arsivdenBaglandi = false;

    // ═══ 🔴 #533 · BİR MAĞAZA İŞLEM KİMLİĞİ EN ÇOK BİR PAKET ÜRETİR ═══════
    //
    // Bu isteğin sunduğu mağaza işlemi. Aşağıdaki üç paket çağrısı da (ilk
    // paket · yükseltme · süresi geçmiş dönüş) paketi BU işleme bağlar; paketi
    // bağlı işlem `grantTierRewards`tan ikinci kez geçemez
    // (`grant/islem-defteri.ts`).
    const islem: MagazaIslemi = {
      platform: provider,
      transactionId: validationResult.transactionId,
      originalTransactionId,
      kaynak: 'purchase',
    };

    // UserSubscription oluştur
    const subscription = await prisma.$transaction(async tx => {
      // 🔴 #533 — AYNI İŞLEMİN EŞZAMANLI SUNUMLARI SIRAYA GİRER, ve bu
      // transaction'ın İLK işidir (satır okunmadan ÖNCE).
      //
      // Ölçüldü (izole DB): aynı yeni yükseltme işlemi aynı anda dört kez
      // sunuldu, DÖRT yükseltme paketi yazıldı. Dördü de satırı "son işlem
      // başka" hâliyle OKUDU, satır kilidinde sıraya girdi ve her biri
      // sayacın o anki değerine bir ekleyip kendi paketini aldı. Kilit
      // okumadan önce alınınca ikinci sunum birincinin yazdığı satırı görür
      // ve aşağıdaki tekrar dalından döner: paket yok, sayaç ve çapa da oynamaz.
      await islemKilidi(tx, islem.platform, islem.transactionId);

      // Mevcut abonelik var mı kontrol et
      let existing = await tx.userSubscription.findUnique({
        where: { originalTransactionId },
      });
      // 21.301 — satır bu turda ÖDEYEN hesaba devredildiyse `true`. Aşağıdaki
      // plan-değişimi dalı eski planın rolünü "bu kullanıcının" sanıp
      // sökmesin diye: o rol DEVRALANA bu abonelikten hiç verilmemişti.
      let devredildi = false;
      // #535 — devirde devralana verilecek rol (aşağıda, defter okunduktan sonra).
      let devirRolu: { satirPlanRol: string | null; sunulanPlanRol: string | null } | null = null;

      // ═══ 🔴 #382 · SİLİNEN HESABIN ABONELİĞİ ARŞİVDEN GERİ KURULUR ═══
      // (DERSLER KARAR 183, 2026-11-27)
      //
      // Hesap silinince bu satır ve grant çapaları cascade ile gider; aşağıdaki
      // "yeni abonelik" dalı aynı mağaza kimliğini HİÇ GÖRÜLMEMİŞ sanıp ilk
      // satın alma paketini YENİDEN veriyordu (izole DB'de ölçüldü: sil →
      // yeni hesap → aynı işlem = paket ikinci kez).
      //
      // Kural: silme aboneliğin hafızasını silmez. Arşivde bu kimlik varsa
      // satır arşivdeki hâliyle bu hesaba geri kurulur ve AŞAĞIDAKİ MEVCUT
      // dallar aynen işler — tekrar (paket yok) · yükseltme · süresi geçmiş
      // dönüş (yeni ödemenin paketi). İlk paketi veren tek dal "yeni abonelik"
      // dalıdır; geri kurulan satır oraya hiç düşmez.
      //
      // Ödenmiş hak yanmaz (aynı mağaza hesabı aboneliğini yeni hesabında
      // bulur); sessiz de bağlanmaz: arşiv satırı damgalanır, oyuncuya
      // bildirim gider (transaction'dan sonra, aşağıda).
      if (!existing) {
        const geriKurulan = await arsivdenDirilt(tx, {
          userId,
          platform: provider,
          originalTransactionId,
          sunulanIslem: validationResult.transactionId,
          sunulanPlan: subscriptionPlan,
          sunulanUrunId: storeProduct.id,
        });
        if (geriKurulan) {
          existing = geriKurulan;
          // Arşivdeki planın rolü BU hesaba bu abonelikten hiç verilmedi —
          // devirle aynı gerekçe: plan değişimi dalı onu sökmeye kalkmasın.
          devredildi = true;
          arsivdenBaglandi = true;
        }
      }

      if (existing) {
        // Denetim fix (CRITICAL, 2026-07-25) — eski davranış HER durumda 409
        // atıyordu; oysa 4 abonelik AYNI StoreKit grubunda: her tier-UPGRADE
        // Apple'da anında ücretlendirilir, YENİ transactionId + AYNI
        // originalTransactionId ile gelir → 409 = kullanıcı ÖDEDİ ama grant YOK
        // (iOS 409'u finish'liyordu → kalıcı paid-not-delivered). Üç yol:

        // 1) SAHİPLİK — orijinal abonelik başka oyun hesabında (aynı Apple ID,
        //    farklı hesap). Distinct kod: iOS bu 409'u FINISH ETMEMELİ.
        //
        // ═══ 🔴 21.301 · ÖDEYEN HESAP İMZAYLA KANITLANIRSA SATIR ONA DEVREDİLİR ═══
        //
        // Apple aboneliği oyun hesabına değil APPLE KİMLİĞİNE bağlar. Aynı
        // telefonda başka bir oyun hesabıyla yeniden abone olunduğunda Apple
        // AYNI originalTransactionId'yi sürdürür ve PARAYI ALIR. Bu kapı her
        // durumda 409 veriyordu ⇒ TestFlight 395'te (2026-09-18) Reader
        // Premium ve Ultimate için ödedi, sunucu reddetti, istemci "kuyruğa
        // alındı" dedi ve Apple'ın bildirimi aboneliği ESKİ hesapta uzattı:
        // para bir hesaptan, hak ötekinde.
        //
        // Kural: işlem yükündeki `appAccountToken` (Apple İMZALI) bu hesabın
        // jetonuysa ödeme BU OTURUMDAN başlatılmıştır ⇒ satır bu hesaba geçer.
        // Jeton yoksa ya da başkasınınsa 409 KALIR: `transactionId`yi ele
        // geçiren biri başkasının aboneliğini kendine çekemesin diye var olan
        // kilit budur ve imzasız bir iddiayla açılmaz.
        if (existing.userId !== userId) {
          const odemeJetonu = jetonBuHesabinMi(validationResult.appAccountToken, userId);
          if (!odemeJetonu && !cihazBelgesiDogrulandi) {
            logger.warn('subscription.purchase.ownedByOther', {
              originalTransactionId,
              ownerId: existing.userId,
              claimantId: userId,
              // Kanıt yok mu, yoksa kanıt BAŞKA hesabı mı gösteriyor — ayrı sayılır.
              jetonVar: Boolean(validationResult.appAccountToken),
              belgeVar: Boolean(data.signedTransaction),
            });
            throw new HttpError(
              409,
              'Subscription belongs to another account',
              { originalTransactionId },
              'SUBSCRIPTION_OWNED_BY_OTHER_ACCOUNT',
            );
          }

          const eskiSahip = existing.userId;
          const eskiPlanRol = (
            await tx.subscriptionPlan.findUnique({
              where: { id: existing.subscriptionPlanId },
              select: { roleToAssignId: true },
            })
          )?.roleToAssignId;
          existing = await tx.userSubscription.update({
            where: { id: existing.id },
            data: { userId },
          });
          devredildi = true;
          // ═══ 🔴 #534 B · GRANT DEFTERİ SATIRLA BİRLİKTE DEVREDİLİR ═══
          // Defter satırları (`SubscriptionGrantLog`) `userId`ye cascade
          // bağlıdır. Eski sahibin kimliğinde kalınca onun silinmesiyle
          // gidiyordu; cron o ayın sırasını defterde bulamayıp paketi yeni
          // sahibe YENİDEN veriyordu (izole DB'de ölçüldü: A → B → C → D
          // zincirinde her halkada +1 aylık paket). Defter aboneliğindir:
          // satır kime geçtiyse defteri de ona geçer. Clawback zaten
          // `subscriptionId` ile okur; iade davranışı değişmez.
          await tx.subscriptionGrantLog.updateMany({
            where: { subscriptionId: existing.id },
            data: { userId },
          });
          // Eski sahibin bu abonelikten aldığı rol GÜVENLİ sökücüyle: taban
          // rol ve başka canlı aboneliğin verdiği rol korunur.
          if (eskiPlanRol) {
            await removeSubscriptionRoleSafely(tx, eskiSahip, eskiPlanRol, {
              excludeSubscriptionId: existing.id,
              reason: 'subscription.ownershipTransferred',
            });
          }
          // Devralan, planı değişmese de rolü BU abonelikten almalı.
          // #535 — rol, işlemin geçmiş olup olmadığı (defter, tekrar kapısından
          // sonra okunur) belli olunca verilir: geçmiş işlemle devirde satırın
          // planı değişmez, rol de satırın bugünkü planınınkidir.
          devirRolu = { satirPlanRol: eskiPlanRol ?? null, sunulanPlanRol: subscriptionPlan.roleToAssignId };
          // Sessiz kalmaz: bir hakkın hesap değiştirmesi ölçülebilir olmalı.
          logger.warn('subscription.purchase.ownershipTransferred', {
            subscriptionId: existing.id,
            fromUserId: eskiSahip,
            toUserId: userId,
            transactionId: validationResult.transactionId,
            // Hangi kanıtla: yeni ödeme jetonu mu, cihazın Apple belgesi mi.
            kanit: odemeJetonu ? 'odemeJetonu' : 'cihazBelgesi',
          });
        }

        // 2) REPLAY — aynı transaction tekrar bildirildi (retry/restore yarışı).
        //    İdempotent 200: mevcut abonelik döner, grant çifti yok (unique log).
        if (existing.latestTransactionId === validationResult.transactionId) {
          if (devirRolu?.sunulanPlanRol) {
            // yoksa doğar, yarışsız (ON CONFLICT DO NOTHING): boş update'li upsert SELECT + INSERT koşar, eşzamanlı ilk yazımda P2002 atardı.
            await tx.userRole.createMany({ data: { userId, roleId: devirRolu.sunulanPlanRol }, skipDuplicates: true });
          }
          logger.info('subscription.purchase.replay', {
            subscriptionId: existing.id,
            transactionId: validationResult.transactionId,
          });
          return await tx.userSubscription.findUniqueOrThrow({
            where: { id: existing.id },
            include: { subscriptionPlan: true },
          });
        }

        // ═══ 🔴 #533 · TEKRAR KAPISI YALNIZ SON İŞLEMİ TANIYORDU ═══════════
        //
        // Yukarıdaki kapı satırın SON işlem kimliğine bakar. Araya başka bir
        // işlem girdiği anda eski işlem "yeni" görünür ve aşağıdaki dallar ona
        // sayaçtan yeni bir sıra, yani YENİ BİR PAKET verirdi. İzole DB'de
        // ölçüldü: alt plan işlemi ↔ üst plan işlemi dönüşümlü sunulunca her
        // turda yeni yükseltme paketi; T1 ↔ T2 dönüşümlü sunulunca her turda
        // yeni aylık paket; abonelik bittikten sonra da aynı.
        //
        // Defter işlemi tanıyorsa (paketi bağlanmış ya da daha önce
        // değerlendirilip paketsiz geçmiş) bu sunum PAKET ÜRETMEZ. Satırın
        // durumu da (plan · bitiş · rol) geçmiş işlemle geri yazılmaz — #535,
        // hemen aşağıda.
        const oncekiKayit = await islemKaydi(tx, islem.platform, islem.transactionId);
        const islemGorulmus = oncekiKayit !== null;
        const paketsizGecis = (dal: 'UPGRADE' | 'MONTHLY_RENEWAL') =>
          logger.info('subscription.purchase.replayedTransaction.noGrant', {
            userId,
            subscriptionId: existing?.id,
            transactionId: islem.transactionId,
            branch: dal,
            firstSeenAt: oncekiKayit?.seenAt.toISOString(),
            firstSeenVia: oncekiKayit?.source,
            grantedReason: oncekiKayit?.grantReason ?? null,
          });

        // ═══ 🔴 #535 · ESKİ İŞLEM SATIR DURUMUNU GERİ ÇEKMEZ ═══════════════
        //
        // #533 eski işlemin PAKETİNİ kapattı; satırın DURUMU (plan · rol · son
        // işlem · bitiş · durum) yine o eski işleme göre yazılıyordu. İzole
        // DB'de ölçüldü: alt plana düşmüş abone eski ÜST plan işlemini sundu →
        // satır üst plana ve üst role döndü → sonraki alt yenilemenin bildirimi
        // kademeyi satırdan okuyup ÜST kademenin aylık paketini verdi (+4000
        // yerine 1500). Bitmiş abonelikte aynı sunum satırı ACTIVE yapıp rolü
        // geri veriyordu.
        //
        // Kural: defterin TANIDIĞI işlem, satırın bugünkü hâlinden eskiyse
        // satırı yazmaz. "Eski" imzalı bitişten okunur: işlemin bitişi satırın
        // bitişinden ÖNCEYSE o dönem geçmiştir. Kanıt yoksa (imzalı bitiş ya da
        // satır bitişi yok) defterin tanıdığı işlem de satırı yazmaz — tanınan
        // bir işlemin satırı ileri taşıdığı tek hâl, bildirimin önce teslim
        // ettiği yenilemedir ve onun bitişi satıra zaten yazılmıştır (eşit).
        // O yol açık kalır: düşürmenin planı satıra istemcinin sunumuyla iner.
        const imzaliBitis = validationResult.expiresAtMs ? new Date(validationResult.expiresAtMs) : null;
        //
        // Tur 2 (denetim RET, #535): defterin TANIMADIĞI işlem de eski olabilir
        // — defter göçü geriye doldurma yapmaz; inişten önce alt plana düşmüş
        // abone StoreKit geçmişindeki imzalı eski üst plan işlemini sunabilir.
        // Orada bitiş karşılaştırması meşru yolu kapatırdı (uzun dönemli
        // satırdan yükseltmenin yeni dönemi satırın bitişinden önce biter).
        // Kanıt imzalı ALIM ANIDIR: sunulan işlemin alım anı satırın son
        // işleminin alım anından (`latestPurchaseAt`) ESKİYSE işlem geçmiş bir
        // dönemin ödemesidir. Sütundan önce doğmuş satırda (NULL) son alım,
        // aylık planın ödenmiş bitişinden bir ay geri sayılır (pay: 3 gün —
        // fatura yeniden denemesi alım anını kaydırabilir). Alım anı
        // bilinmiyorsa kural uygulanmaz (eski davranış).
        const sonIslemMi = existing.latestTransactionId === validationResult.transactionId;
        let gecmisIslem =
          islemGorulmus &&
          !sonIslemMi &&
          !(imzaliBitis && existing.expiresAt && imzaliBitis.getTime() >= existing.expiresAt.getTime());
        if (!islemGorulmus && !sonIslemMi && alimAni) {
          if (existing.latestPurchaseAt) {
            // Son işlemin alım anı biliniyor (#535 sonrası yazılmış satır).
            gecmisIslem = alimAni.getTime() < existing.latestPurchaseAt.getTime();
          } else if (existing.expiresAt) {
            // Bilinmiyor (sütundan önce doğmuş satır): aylık planda son ödeme,
            // ödenmiş bitişten bir ay geridedir.
            const satirPlani = await tx.subscriptionPlan.findUnique({
              where: { id: existing.subscriptionPlanId },
              select: { duration: true },
            });
            if (satirPlani?.duration === 'MONTHLY') {
              const tahminiSonAlim = addMonthsUTC(existing.expiresAt, -1).getTime();
              gecmisIslem = alimAni.getTime() < tahminiSonAlim - GECMIS_ALIM_PAYI_MS;
            }
          }
        }

        // Devirde bekletilen rol: geçmiş işlemde satırın bugünkü planınınki,
        // değilse sunulan planınki (eski davranış).
        if (devirRolu) {
          const rolId = gecmisIslem ? devirRolu.satirPlanRol : devirRolu.sunulanPlanRol;
          if (rolId) {
            await tx.userRole.createMany({ data: { userId, roleId: rolId }, skipDuplicates: true });
          }
        }

        // #535 — geçmiş işlem: paket yok (#533) ve satır geri yazılmaz.
        if (gecmisIslem) {
          logger.info('subscription.purchase.pastTransaction.noStateChange', {
            userId,
            subscriptionId: existing.id,
            transactionId: validationResult.transactionId,
            latestTransactionId: existing.latestTransactionId,
            presentedExpiresAt: imzaliBitis?.toISOString() ?? null,
            presentedPurchaseDateMs: validationResult.purchaseDateMs ?? null,
            ledgerKnown: islemGorulmus,
            rowExpiresAt: existing.expiresAt?.toISOString() ?? null,
            presentedPlanId: subscriptionPlan.id,
            rowPlanId: existing.subscriptionPlanId,
          });
          return await tx.userSubscription.findUniqueOrThrow({
            where: { id: existing.id },
            include: { subscriptionPlan: true },
          });
        }

        // 3) UPGRADE / CROSSGRADE / erken-yenileme — aynı kullanıcı, YENİ
        //    transaction: satır güncellenir (plan/tx/expiry/ACTIVE), plan
        //    değiştiyse rol değişimi + yeni tier'ın first-grant'i UPGRADE
        //    reason'ıyla (idempotency: (subscriptionId, UPGRADE, monthIndex=
        //    yeniTierLevel) — pro→ultimate ikinci upgrade de kendi grant'ini alır).
        const planChanged = existing.subscriptionPlanId !== subscriptionPlan.id;

        // LAPSE TESPİTİ — update'ten ÖNCE okunmalı (update satırı ACTIVE yapıyor).
        // Abonelik bitmiş/iptal olmuş ve oyuncu AYNI planla geri dönüyorsa:
        // planChanged=false olduğu için aşağıdaki upgrade dalı grant vermiyor,
        // webhook SUBSCRIBED grant vermiyor (yalnız DID_RENEW veriyor) ve cron
        // eski monthIndex'i yeniden üretip "zaten verildi" diye atlıyordu.
        // Sonuç: ÖDEDİ, HİÇBİR ŞEY ALMADI. Aşağıda kapatılıyor.
        //
        // 🔴 21.301 · SATIR DURUMU TEK BAŞINA YALAN SÖYLEYEBİLİR: Apple'ın
        // SUBSCRIBED bildirimi bu istekten ÖNCE gelirse satırı ACTIVE + ileri
        // bitiş yapar (canlıda ölçüldü: bitiş 17:14Z, istek 11:22Z) ⇒ lapse
        // görünmez ⇒ dönüş ödemesi ödülsüz kalır. İmzalı `transactionReason
        // === 'PURCHASE'` + AYNI plan = oyuncu şimdi ÖDEDİ (etkin bir
        // aboneliği Apple aynı planla ikinci kez satmaz). Bu yüzden yalnız
        // AYNI plan için genişletildi: düşürmede Apple ödemeyi dönem sonuna
        // erteler ve orada bu alan "yeni ödeme" demek değildir.
        const yeniOdemeAyniPlan =
          !planChanged && validationResult.transactionReason === 'PURCHASE';
        const lapsed =
          existing.status !== SubscriptionStatus.ACTIVE ||
          (existing.expiresAt != null && existing.expiresAt <= new Date()) ||
          yeniOdemeAyniPlan;
        const oldPlan = planChanged
          ? await tx.subscriptionPlan.findUnique({
              where: { id: existing.subscriptionPlanId },
            })
          : null;

        const updated = await tx.userSubscription.update({
          where: { id: existing.id },
          data: {
            subscriptionPlanId: subscriptionPlan.id,
            // FK, StoreProduct.id (UUID) bekler. Buraya ham istek
            // parametresi yazılıyordu; istemci Apple ürün DİZESİNİ
            // gönderdiği için (com.cryptohighway.sub.ultimate) yabancı
            // anahtar ihlali (P2003) oluyordu — Apple doğrulaması
            // geçtikten SONRA, yani para alınmış hâlde. Yukarıdaki arama
            // zaten satırı iki yoldan da çözüyor; yazılacak olan onun
            // KİMLİĞİ.
            storeProductId: storeProduct.id,
            latestTransactionId: validationResult.transactionId,
            // #535 — son işlemin imzalı alım anı (bilinmiyorsa NULL).
            latestPurchaseAt: alimAni,
            platform: provider,
            status: SubscriptionStatus.ACTIVE,
            expiresAt,
            isAutoRenewing: true,
            // 0.18 — CANLILIK. Adaptör bu değeri zaten hesaplıyordu
            // (`apple.adapter` `environment === SANDBOX`) ve tek seferlik yol
            // `Purchase.isTest`e yazıyordu; abonelik yolu aynı
            // `validationResult`ı elinde tutup DÜŞÜRÜYORDU ⇒ sandbox bir
            // abonelik ACTIVE olduğu anda MRR'de gerçek gelir gibi görünürdü.
            isTest: validationResult.isTest ?? null,
          },
          include: { subscriptionPlan: true },
        });

        // #533 — satırın ESKİ son işlemi deftere geçer. Defterden önce doğmuş
        // (ya da son işlemini başka bir yazıcıdan almış) satırda o işlemin
        // kaydı yoktur; yazılmasa, araya bu işlem girdikten sonra yeniden
        // sunulduğunda "hiç görülmemiş" sayılıp paket üretirdi. O işlem bu
        // satırda zaten işlenmişti: "görüldü" diye yazılır, paketi bağlıysa
        // kaydına dokunulmaz.
        if (existing.latestTransactionId) {
          await islemiGorulduYaz(tx, {
            platform: existing.platform,
            transactionId: existing.latestTransactionId,
            originalTransactionId,
            kaynak: 'rotation',
          });
        }

        if (planChanged) {
          // Eski tier rolünü kaldır (farklıysa), yenisini ata.
          const newRoleId = subscriptionPlan.roleToAssignId;
          const oldRoleId = oldPlan?.roleToAssignId;
          // Devredilen satırda eski planın rolü DEVRALANA bu abonelikten hiç
          // verilmedi — sökmek başka bir kaynağın (ör. hediye) verdiğini alırdı.
          if (oldRoleId && oldRoleId !== newRoleId && !devredildi) {
            await tx.userRole.deleteMany({
              where: { userId, roleId: oldRoleId },
            });
          }
          if (newRoleId) {
            // yoksa doğar, yarışsız (ON CONFLICT DO NOTHING): boş update'li upsert SELECT + INSERT koşar, eşzamanlı ilk yazımda P2002 atardı.
            await tx.userRole.createMany({ data: { userId, roleId: newRoleId }, skipDuplicates: true });
          }

          // ═══ 🔴 İKİ KUSUR, TEK İLKEYLE KAPANDI (2026-08-21) ═══════════
          //
          // Sözleşme (dün ölçülüp çivilendi — `month-index.test.ts`):
          //     **paket sayısı = ödeme sayısı.**
          //
          // (A) ÖDEYEN OYUNCU HİÇBİR ŞEY ALMIYORDU. İdempotency anahtarı
          //     `monthIndex: newTierLevel` idi, yani `(sub, UPGRADE, 3)` bir
          //     abonelikte ÖMÜRDE BİR KEZ yazılabiliyordu. Pro'ya yükselt →
          //     Basic'e düş (dönem sonunda etkinleşir) → tekrar Pro'ya yükselt:
          //     Apple bunu ANINDA ücretlendirir, ama satır zaten var →
          //     `grantTierRewards` `existing` hit → `return null` → **para
          //     alındı, teslim yok, tören de yok** (`grantSummary` null olduğu
          //     için istemci hiçbir şey göstermiyor). Sessiz kayıp.
          //
          // (B) DÜŞÜRME DE "UPGRADE" SAYILIYORDU. Tek koşul yön bilmiyordu
          //     (`planChanged` yalnız "plan farklı mı" der). Ultimate → Basic
          //     geçişinde Basic'in `firstGrant` paketi TAM veriliyordu — oysa
          //     Apple düşürmeyi DÖNEM SONUNA erteler, yani o anda YENİ BİR
          //     ÖDEME YOKTUR. Ödemesiz paket, sözleşmenin diğer yönden ihlali.
          //
          // ÇÖZÜM AYNI İLKE:
          //   · yalnız GERÇEK yükseltmede (tier ARTIYOR) grant ver — düşürme
          //     ve yatay geçiş (aynı tier, farklı plan) paket üretmez;
          //   · index TIER değil MONOTON SIRA olsun → her yükseltme ÖDEMESİ
          //     kendi satırını alır. Desen icat edilmedi: hemen aşağıdaki
          //     lapse dalı bunu zaten yapıyor (`lastMonthly.monthIndex + 1`).
          //
          // ⚠ YETKİ SINIRI: bu bir EKONOMİ kararı değil. Kademe içeriği ve
          // fiyatı DONUK (§4.10.A K1/K9 — Reader'ın). Değişen tek şey,
          // ALINAN BİR ÖDEMENİN karşılığının verilip verilmediği.
          const newTierLevel = subscriptionPlan.tierLevel as TierLevel;
          const oldTierLevel = oldPlan?.tierLevel ?? 0;
          const gercekYukseltme = newTierLevel > oldTierLevel;

          if (newTierLevel >= 1 && newTierLevel <= 4 && gercekYukseltme && islemGorulmus) {
            // #533 — bu işlem daha önce değerlendirildi: yükseltme paketi
            // ödeme başına BİR kezdir, sunum başına değil.
            paketsizGecis('UPGRADE');
          } else if (newTierLevel >= 1 && newTierLevel <= 4 && gercekYukseltme) {
            // Bu aboneliğin en yüksek UPGRADE index'inin bir fazlası.
            const sonUpgrade = await tx.subscriptionGrantLog.findFirst({
              where: {
                subscriptionId: updated.id,
                reason: SubscriptionGrantReason.UPGRADE,
              },
              orderBy: { monthIndex: 'desc' },
              select: { monthIndex: true },
            });
            grantSummary = await grantTierRewards(
              userId,
              newTierLevel,
              {
                reason: SubscriptionGrantReason.UPGRADE,
                subscriptionId: updated.id,
                monthIndex: (sonUpgrade?.monthIndex ?? 0) + 1,
                // Yükseltmede Apple ORANTILI ücret alır — tek gerçek kaynak bu.
                priceMilliunits: validationResult.priceMilliunits,
                priceCurrency: validationResult.priceCurrency,
                islem,
              },
              tx,
            );
          } else if (planChanged) {
            // Sessiz kalmaz: neden paket verilmediği LOGLANIR. "Grant yok"
            // ile "grant atlandı" ayırt edilebilir olmalı.
            logger.info('subscription.planChanged.noGrant', {
              userId,
              subscriptionId: updated.id,
              oldTierLevel,
              newTierLevel,
              why: gercekYukseltme
                ? 'tier aralık dışı'
                : 'yükseltme DEĞİL (düşürme/yatay) — ödeme yok, paket yok',
            });
          }
        }

        // LAPSE SONRASI AYNI PLANLA DÖNÜŞ — ödediğinin karşılığı burada verilir.
        // Plan değiştiyse yukarıdaki UPGRADE dalı zaten grant etti; iki kez
        // vermemek için `!planChanged` şart.
        if (lapsed && !planChanged) {
          const tierLevel = subscriptionPlan.tierLevel as TierLevel;
          if (tierLevel >= 1 && tierLevel <= 4 && islemGorulmus) {
            // #533 — bu işlem daha önce değerlendirildi: dönüş paketi YOK ve
            // sayaç çapası da OYNAMAZ. Çapa kaydırılsaydı sayaç bugün için
            // verilmemiş bir sıra üretir, cron o sırayı paket diye verirdi.
            paketsizGecis('MONTHLY_RENEWAL');
          } else if (tierLevel >= 1 && tierLevel <= 4) {
            // Eski hayatın en yüksek aylık index'inin bir fazlası — çakışma yok.
            const lastMonthly = await tx.subscriptionGrantLog.findFirst({
              where: {
                subscriptionId: existing.id,
                reason: SubscriptionGrantReason.MONTHLY_RENEWAL,
              },
              orderBy: { monthIndex: 'desc' },
              select: { monthIndex: true },
            });
            const monthIndex = (lastMonthly?.monthIndex ?? 0) + 1;

            grantSummary = await grantTierRewards(
              userId,
              tierLevel,
              {
                reason: SubscriptionGrantReason.MONTHLY_RENEWAL,
                subscriptionId: existing.id,
                monthIndex,
                priceMilliunits: validationResult.priceMilliunits,
                priceCurrency: validationResult.priceCurrency,
                islem,
              },
              tx,
            );

            // Çapayı geri kaydır: bu an `monthIndex` üretir (az önce verildi →
            // cron atlar), bir sonraki ay `monthIndex + 1` üretir → sayaç
            // monoton devam eder ve eski hayatın log'larıyla çakışmaz.
            await tx.userSubscription.update({
              where: { id: existing.id },
              data: { grantAnchorAt: anchorForIndex(new Date(), monthIndex) },
            });

            logger.info('subscription.purchase.resubscribeGranted', {
              subscriptionId: existing.id,
              userId,
              tierLevel,
              monthIndex,
            });
          }
        }

        // #533 — işlem bu uçta DEĞERLENDİRİLDİ. Paket bağlandıysa kaydı
        // `grantTierRewards` yazdı (bu çağrı ona dokunmaz); bağlanmadıysa
        // (yenileme · düşürme · yatay geçiş) "görüldü" diye yazılır ki
        // sonradan yeniden sunulduğunda paket üretmesin.
        await islemiGorulduYaz(tx, islem);

        logger.info('subscription.purchase.upgraded', {
          subscriptionId: updated.id,
          userId,
          fromPlanId: existing.subscriptionPlanId,
          toPlanId: subscriptionPlan.id,
          planChanged,
          lapsed,
          transactionId: validationResult.transactionId,
        });
        return updated;
      }

      // 🔴 GEREK-1194 — KULLANICI BAŞINA EN FAZLA **BİR ÖDEMELİ** AKTİF SATIR
      // (2026-08-25). Yukarıdaki `existing` araması YALNIZ
      // `originalTransactionId` ile bakıyor; farklı bir original transaction
      // ile gelen ikinci bir ödeme burayı bulamaz ve İKİNCİ BİR ÖDEMELİ AKTİF
      // SATIR yaratırdı. T0-3'te prod'da gözlenen hâl tam buydu (tier1 + tier4
      // aynı anda ACTIVE) ve planın kaydı da bunu "çift tahsilse iade riski"
      // diye işaretlemişti.
      //
      // ⚠ VE KURAL LİTERAL HÂLİYLE UYGULANAMAZ — bu ölçümle çıktı: anayasa
      // "aynı anda iki abonelik aktif olamaz" diyor, ama BİRDEN ÇOK AKTİF
      // SATIR BİLİNÇLİ bir tasarımdır: kurucu ödülü ömürlük bir Basic satırı
      // yazıyor (`originalTransactionId: null`) ve satın alma onu hiç bulmuyor.
      // `cift-satir-tek-grant.test.ts` o gerçeği zaten çiviliyor (iki satır,
      // TEK grant). Kuralı harfiyen uygulamak kurucu hediyesini öldürürdü.
      // ⇒ Korunması gereken değişmez SATIR SAYISI değil: **iki kez
      //   ödetmemek**. Hediye satırına DOKUNULMAZ; yalnız başka bir ÖDEMELİ
      //   aktif satır varsa o kapatılır — Apple oyuncuyu yeni aboneliğe
      //   taşımıştır, eskisi artık canlı değildir.
      const oncekiOdemeli = await tx.userSubscription.updateMany({
        where: {
          userId,
          status: SubscriptionStatus.ACTIVE,
          originalTransactionId: { not: null },
          NOT: { originalTransactionId },
        },
        data: { status: SubscriptionStatus.EXPIRED, cancelledAt: new Date() },
      });
      if (oncekiOdemeli.count > 0) {
        // Sessiz kalmaz: bu bir para olayıdır ve tekrarı ölçülebilmelidir.
        logger.warn('subscription.purchase.oncekiOdemeliKapatildi', {
          userId,
          kapatilan: oncekiOdemeli.count,
          yeniOriginalTransactionId: originalTransactionId,
        });
      }

      // Yeni abonelik oluştur
      const newSubscription = await tx.userSubscription.create({
        data: {
          userId,
          subscriptionPlanId: subscriptionPlan.id,
          // Aynı hata (bkz. yukarıdaki not): FK UUID ister,
          // istemci Apple ürün dizesi gönderir.
          storeProductId: storeProduct.id,
          originalTransactionId,
          latestTransactionId: validationResult.transactionId,
            // #535 — son işlemin imzalı alım anı (bilinmiyorsa NULL).
            latestPurchaseAt: alimAni,
          platform: provider,
          status: SubscriptionStatus.ACTIVE,
          startsAt: new Date(),
          expiresAt,
          isAutoRenewing: true,
          // 0.18 — CANLILIK (bkz. yukarıdaki not). Yeni doğan her abonelik
          // canlılığını YANINDA taşır; `null` yalnız kolondan önceki satırlar.
          isTest: validationResult.isTest ?? null,
        },
        include: {
          subscriptionPlan: true,
        },
      });

      // Kullanıcıya abonelik rolünü ata
      const roleToAssignId = subscriptionPlan.roleToAssignId;
      if (roleToAssignId) {
        // yoksa doğar, yarışsız (ON CONFLICT DO NOTHING): boş update'li upsert SELECT + INSERT koşar, eşzamanlı ilk yazımda P2002 atardı.
        await tx.userRole.createMany({ data: { userId, roleId: roleToAssignId }, skipDuplicates: true });

        logger.info('subscription.role.assigned', {
          userId,
          roleId: roleToAssignId,
          subscriptionId: newSubscription.id,
        });
      }

      logger.info('subscription.purchase.success', {
        subscriptionId: newSubscription.id,
        userId,
        originalTransactionId,
      });

      // Tier grant — first-purchase content (plan §10.5).
      // İçerik `TIER_GRANTS[tierLevel].firstGrant` config'inden gelir.
      // Idempotency: (subscriptionId, FIRST_PURCHASE, monthIndex=0) unique.
      const tierLevel = subscriptionPlan.tierLevel as TierLevel;
      if (tierLevel >= 1 && tierLevel <= 4) {
        grantSummary = await grantTierRewards(
          userId,
          tierLevel,
          {
            reason: SubscriptionGrantReason.FIRST_PURCHASE,
            subscriptionId: newSubscription.id,
            monthIndex: 0,
            priceMilliunits: validationResult.priceMilliunits,
            priceCurrency: validationResult.priceCurrency,
            islem,
          },
          tx,
        );
      } else {
        logger.warn('subscription.purchase.unknownTierLevel', {
          subscriptionId: newSubscription.id,
          tierLevel,
        });
      }

      return newSubscription;
    });

    // Grant özeti abonelik satırının YANINDA döner (ayrı uç değil — teslim
    // töreni satın alma yanıtının aynı karesinde tetiklenmeli). Bilinmeyen
    // anahtar iOS Decodable'ı kırmaz; eski istemciler etkilenmez.
    // Teslim yazıldı ⇒ açık bekleyen teslim kaydı kapanır (KARAR 19b).
    await bekleyenTeslimiKapat(provider, validationResult.transactionId, `delivered:${subscription.id}`);

    // #382 · KARAR 183 (b) — bağlanma sessiz olmaz (kalıcı kayıt arşiv satırında).
    // Yalnız abonelik bu istekten CANLI çıktıysa: şablon "bu hesapta geçerli" der.
    if (arsivdenBaglandi && abonelikAktifMi(subscription, new Date())) {
      abonelikBaglandiginiBildir(userId, originalTransactionId);
    }

    return { ...subscription, grant: grantSummary };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'SubscriptionPurchase');
  }
};
