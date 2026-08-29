/**
 * MİSAFİR S4 — İSİM TÖRENİ SUNUCUSU (MISAFIR_GIRIS_TASARIM §2.3/§2.7).
 *
 * KARANLIK DOĞAR: IDENTITY_CLAIM_ENABLED kapalı → GET `{ enabled:false }`
 * (sıfır bilgi sızıntısı — daily-return deseni), POST 403 NOT_AVAILABLE.
 *
 * Kilit kararlar:
 *  - İLK İSİM BEDAVA AMA KAZANILMIŞ: `identityNamedAt === null` iken isim
 *    hakkı ancak iki eşdeğer tanıktan biriyle doğar —
 *      (a) ilk Omegatsu: kalıcı tanık ALL_TIME LfaLeaderboard satırı
 *          (BullMQ ile asenkron yazılır; istemci "yeniden dene" toleransı
 *          taşır — tasarım R8),
 *      (b) ilk MANUEL kapatılan pozisyon (likidasyon/TP/SL SAYILMAZ —
 *          "bir tane yaptın" cümlesi yalan olurdu).
 *    `totalExecutions`/`currentChainCount` KULLANILMAZ: her authlı istek
 *    onları şişiriyor (tasarım §Adım 5).
 *  - Hak SUNUCUDA tutulur (`identityNamedAt`) — cihaz bayrağı değil;
 *    misafir→bağlama→yeni cihaz yolunda kaybolmaz/çift verilmez.
 *  - SONRAKİ İSİMLER GOLD BEDELLİ: trade-fee deseni (`consumeUserItemByCode`,
 *    yetersizse 400 INSUFFICIENT_GOLD) + aynı transaction'da IDENTITY_RENAME
 *    audit satırı. `renameCount` = bedel basamağı, YALNIZ bedelli
 *    değişimlerde artar (backfill'li eski kullanıcı ile törenle isimlenen
 *    misafir aynı merdivende yürür).
 *  - Yarışın asıl savunması ön-kontrol değil DB kısıtıdır: username @unique
 *    → P2002 → 409.
 */
import prisma from '../../core/config/db';
import { HttpError, ErrorCode } from '../../core/types/error';
import { Prisma } from '@prisma/client';
import { evaluateFlagsForUser } from '../configuration/feature-flag.service';
import { usernameSchema } from './user.schema';
import { assertUsernameAllowed } from './username.guard';
import { consumeUserItemByCode } from './item/user.item.service';
import { applyMutationTx } from '../memoryCore/economy.service';
import logger from '../../core/config/logger';

/**
 * Bedel merdiveni (Gold). İlk isim bedava (identityNamedAt null yolu);
 * bedelli değişimler renameCount basamağıyla tırmanır ve tavanda durur.
 *
 * 🔒 MÜHÜR — DEĞER KARARI VERİLDİ (2026-08-17, ölçüm hükmü).
 *
 * Bu blok *"Flag kapalıyken hiçbir oyuncu bu sayıları göremez — açılış öncesi
 * ayarlanabilir tek sabit"* diyordu. 🔴 **PREMİS BAYAT:** F0-B prod ölçümü
 * (2026-08-11) `IDENTITY_CLAIM_ENABLED`ı **AÇIK** buldu. Yani merdiven
 * KARANLIK DEĞİL — oyuncu bu bedelleri görüyor ve ödüyor. "Serbestçe
 * ayarlanabilir" varsayımı bir sonraki denetimi CANLI FİYATA dokundurur.
 *
 * MERDİVEN OLDUĞU GİBİ KALIR. Ölçülmüş gerekçe:
 *  · monoton (100 → 250 → 500 → 1000) ve tavanda DURUR — sonsuz ceza yok;
 *  · ilk isim BEDAVA ve KAZANILMIŞ (Omegatsu/kapanış tanığı) — bedel yalnız
 *    FİKİR DEĞİŞTİRMEYE biner, kimliğe girmeye değil;
 *  · tavan (1.000 Gold) tam olarak BİR $0,99 Gold paketi eder
 *    (`gold_tier_1` → 1.000) → oyuncu için okunabilir bir çapa; uydurma değil,
 *    kataloğun kendi basamağı.
 *
 * DEĞİŞTİRİLECEKSE: canlı fiyat değişimidir, ölçüm+kayıt ister — "açılış
 * öncesi serbest sabit" muamelesi görmez.
 */
export const RENAME_COST_LADDER: readonly number[] = [100, 250, 500, 1000];

export function renameCostFor(renameCount: number): number {
  const idx = Math.min(Math.max(0, renameCount), RENAME_COST_LADDER.length - 1);
  return RENAME_COST_LADDER[idx];
}

export type IdentityClaimReason = 'OMEGATSU' | 'POSITION' | null;

async function isClaimEnabled(userId: string): Promise<boolean> {
  const flags = await evaluateFlagsForUser(userId);
  return flags.IDENTITY_CLAIM_ENABLED?.enabled === true;
}

/**
 * İki eşdeğer tanıktan ilkini döndürür; yoksa null. Omegatsu tanığı önce
 * sorgulanır (kalıcı ve ucuz: unique-index'li tek satır).
 */
async function findEligibilityWitness(userId: string): Promise<IdentityClaimReason> {
  const omegatsu = await prisma.lfaLeaderboard.findFirst({
    where: { userId, periodType: 'ALL_TIME' },
    select: { id: true },
  });
  if (omegatsu) return 'OMEGATSU';

  const manualClose = await prisma.activeMission.findFirst({
    where: { userId, status: 'CLOSED', closeReason: 'MANUAL' },
    select: { id: true },
  });
  if (manualClose) return 'POSITION';

  return null;
}

/** GET /users/me/identity-claim — salt-okur; hiçbir şey yaratmaz. */
export async function getIdentityClaim(userId: string) {
  if (!(await isClaimEnabled(userId))) {
    return { enabled: false as const };
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { identityNamedAt: true, renameCount: true },
  });
  if (!user) throw new HttpError(404, 'User not found', undefined, ErrorCode.ENTITY_NOT_FOUND);

  const hasNamed = user.identityNamedAt !== null;
  const reason = hasNamed ? null : await findEligibilityWitness(userId);

  return {
    enabled: true as const,
    eligible: hasNamed ? true : reason !== null,
    reason,
    hasNamed,
    renameCount: user.renameCount,
    renameCost: {
      currency: 'GOLD' as const,
      amount: hasNamed ? renameCostFor(user.renameCount) : 0,
    },
  };
}

/**
 * POST /users/me/identity-claim { username } — ilk isim (tanık zorunlu,
 * bedava) ya da bedelli değişim. Tek transaction: Gold düşümü + audit +
 * kullanıcı yazımı birlikte yaşar ya da birlikte ölür.
 */
export async function claimIdentity(userId: string, rawUsername: unknown) {
  if (!(await isClaimEnabled(userId))) {
    throw new HttpError(403, 'Identity claim is not available', undefined, 'NOT_AVAILABLE');
  }

  // Tören kendi kuralını uydurmaz: kayıt hunisiyle AYNI usernameSchema.
  const parsed = usernameSchema.safeParse(rawUsername);
  if (!parsed.success) {
    throw new HttpError(
      400,
      parsed.error.errors[0]?.message ?? 'Invalid username',
      undefined,
      ErrorCode.VALIDATION_ERROR,
    );
  }
  const username = parsed.data;

  // UGC kapıları: küfür + rezerve bot öneki. Global leaderboard bu ismi
  // herkese gösterir — kapı sunucuda, istemci nezaketinde değil.
  // Kural TEK YERDE (`username.guard`) — kayıt anı da aynı kapıdan geçer.
  assertUsernameAllowed(username);

  // ═══ 🔴 KULLANICI-BAŞINA SERİ KİLİT (2026-08-29, rapor 08 §K-13) ═══════
  //
  // ÜÇ KUSUR BİRDEN, HEPSİ AYNI KÖKTEN: durum KİLİTSİZ okunup ona göre karar
  // veriliyordu.
  //
  //  1. İLK İSİM YARIŞTA ÇOĞALIYORDU. `identityNamedAt === null` okunuyor,
  //     ardından `update` KOŞULSUZ yazıyordu ⇒ eşzamanlı N istek N bedava
  //     isim alırdı; Gold merdiveni (100→250→500→1000) tamamen atlanırdı.
  //  2. MERDİVEN ATLANIYORDU. `cost` transaction DIŞINDA okunan
  //     `renameCount`tan hesaplanıyordu ⇒ iki istek 100+100 öderdi
  //     (doğrusu 100+250). `increment: 1` atomikti ama BEDEL bayat sayıdan
  //     türüyordu — atomik yazım, bayat okumayı kurtarmaz.
  //  3. 🔴 DEFTER İZİ KAYBOLUYORDU. İki istekte `idempotencyKey` aynı
  //     (`identity-rename:<uid>:1`) ⇒ ikincisini `applyMutationTx`
  //     "replayed" sayıp audit satırını ATLIYOR, ama Gold
  //     `consumeUserItemByCode` ile ZATEN düşmüş oluyordu. Para gitti,
  //     defterde izi yok — sessiz kayıp.
  //
  // 🪞 VE BU FONKSİYONUN KENDİ YORUMU *"yarışta çifte-ucuz basamak olmaz"*
  // diyordu; kod bunu SAĞLAMIYORDU. Yorum bir koruma değil bir iddiaydı
  // ([[feedback_hatirlamak_mekanizma_degil]]).
  //
  // ⇒ DESEN İCAT EDİLMEDİ: `cosmetic-purchase.service.ts:89` ve `:156` aynı
  // kilidi aynı gerekçeyle kullanıyor (*"iki eşzamanlı istek aynı basamağı
  // iki kez ödeyemez"*). Kova AYRI (`identity:` ≠ `cosmetic:`) — iki farklı
  // Gold sink'i birbirini serileştirmemeli.
  //
  // ⚠ TEK KAPI, BİLEREK: koşullu `updateMany` ikinci bir kapı olurdu ve
  // ikisi birlikte her tek mutasyonu YEŞİL bırakırdı
  // ([[feedback_mutasyon_yesil_kalirsa]]). Kilit tek başına yeter ve
  // mutasyonla ölçülebilir.
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`identity:${userId}`}))::text`;

    // 🔴 OKUMA KİLİDİN İÇİNDE. Kusurun tamamı "kilitsiz okunan değere göre
    // karar" idi; kilidi alıp bayat değeri kullanmak hiçbir şeyi düzeltmezdi.
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { identityNamedAt: true, renameCount: true, username: true },
    });
    if (!user) throw new HttpError(404, 'User not found', undefined, ErrorCode.ENTITY_NOT_FOUND);

    if (user.identityNamedAt === null) {
      // İlk isim KAZANILMIŞ olmalı: tanık sunucuda doğrulanır, istemci
      // beyanı değil. Tanık yoksa 403 — "önce bir tane yap".
      // ⚠ Salt-okur ve yarıştan bağımsız (bir tanık kaybolmaz), o yüzden
      // `tx` yerine `prisma` ile sorulması davranışı değiştirmez.
      const reason = await findEligibilityWitness(userId);
      if (!reason) {
        throw new HttpError(
          403,
          'Identity claim is not earned yet',
          undefined,
          'NOT_ELIGIBLE',
        );
      }

      try {
        await tx.user.update({
          where: { id: userId },
          data: { username, identityNamedAt: new Date() },
        });
      } catch (error) {
        throwUsernameTakenOn2002(error);
        throw error;
      }

      logger.info('identity.claim.first_name', { userId, reason });
      return { username, hasNamed: true, renameCount: user.renameCount, charged: 0, reason };
    }

    // Bedelli değişim — bedel basamağı kilit içinde okunan TAZE
    // `renameCount`tur; `idempotencyKey` de o taze basamağa çapalıdır, yani
    // iki istek artık FARKLI anahtar üretir ve ikincisi sessizce "replayed"
    // sayılıp defter satırını atlamaz.
    const cost = renameCostFor(user.renameCount);
    try {
      await consumeUserItemByCode(tx, userId, 'GOLD', cost);
      await applyMutationTx(tx, {
        userId,
        kind: 'IDENTITY_RENAME',
        source: 'GAMEPLAY',
        // Gold düşümü yukarıda consumeUserItemByCode ile yapıldı (negatif
        // deltaGold desteklenmez) — bu satır bedelin audit izi.
        idempotencyKey: `identity-rename:${userId}:${user.renameCount + 1}`,
        refId: userId,
        description: `Identity rename #${user.renameCount + 1}: ${user.username} -> ${username} (${cost} GOLD)`,
      });
      await tx.user.update({
        where: { id: userId },
        data: { username, renameCount: { increment: 1 } },
      });
    } catch (error) {
      throwUsernameTakenOn2002(error);
      throw error;
    }

    logger.info('identity.claim.rename', { userId, step: user.renameCount + 1, cost });
    return {
      username,
      hasNamed: true,
      renameCount: user.renameCount + 1,
      charged: cost,
      reason: null as IdentityClaimReason,
    };
  });
}

function throwUsernameTakenOn2002(error: unknown): void {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    throw new HttpError(409, 'Username is already taken', undefined, 'USERNAME_TAKEN');
  }
}
