/**
 * [52] — İKİ GOLD SINK: VİTRİN SLOTU + İSİM RENGİ (Reader kararı 2026-08-23)
 *
 * ═══ KARAR ═══════════════════════════════════════════════════════════════
 *   · Vitrin slotu +1  →  1.000 Gold
 *   · İsim rengi       →    500 Gold
 *
 * İkisi de **GOLD** ile alınır; USD SKU **YOKTUR**. Bu, doktrin hatlarıyla
 * aynı sınıf: oyunun en büyük Gold sink'i ve [[feedback-icerik-kazanimla-gelir]]
 * ile uyumlu — *satış istisna, kazanım kural*.
 *
 * ═══ DESEN: `IDENTITY_RENAME` EMSALİ (aynen izlenir) ═════════════════════
 * Gold düşümü `consumeUserItemByCode` ile **aynı transaction'da** yapılır;
 * `applyMutationTx` fasadı negatif Gold'u REDDEDER (`422`), o yüzden para
 * oradan geçmez. Fasada `deltaGold: 0` ile bir **audit satırı** yazılır:
 * bedelin izi + replay koruması.
 *
 * ═══ İKİ EŞİK KARARI (skill/ölçüm hükmü — Reader'ın veto hakkı vardır) ═══
 *
 * ① SLOT TAVANI = 6 (taban 3 + en fazla 3 satın alma).
 *    Sonsuz slot vitrini bir LİSTEYE çevirir; vitrinin anlamı seçmektir.
 *    Ayrıca tavansız bir sink, "ne kadar Gold'un varsa o kadar görünürsün"
 *    demek olurdu — bu, sıralamanın satın alınamaz olduğu yasasının
 *    kozmetik ikizidir. İki katı yeterli genişlik, ve tavanda DURUR
 *    (`IDENTITY_RENAME` merdiveninin "tavanda durur" kararıyla aynı ilke).
 *
 * ② RENK SERBEST HEX DEĞİL, SABİT PALET.
 *    Serbest hex üç şeyi birden kırar: RDL tutarlılığı, okunabilirlik
 *    (koyu zeminde siyah isim), ve kötüye kullanım (arka planla aynı renk
 *    seçip görünmez olmak). Palet anahtarı saklanır, rengi istemci çizer.
 *
 * ⚠ İDEMPOTENCY KAPSAMI ([[feedback-idempotency-kapsami]]): anahtar SATIR
 * başına değil **kullanıcı + BASAMAK** başınadır (`…:${userId}:${hedef}`).
 * Aynı basamak iki kez ödenemez; yeniden deneme güvenlidir.
 */
import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import { consumeUserItemByCode } from './item/user.item.service';
import { applyMutationTx } from '../memoryCore/economy.service';
import logger from '../../core/config/logger';

/** Vitrinin taban slot sayısı — `showcase.service.updateShowcase` ile TEK KAYNAK. */
export const SHOWCASE_BASE_SLOTS = 3;
/** Satın alınabilir en fazla ek slot (bkz. eşik kararı ①). */
export const SHOWCASE_MAX_BONUS = 3;

export const SHOWCASE_SLOT_PRICE_GOLD = 1000;
export const NAME_COLOR_PRICE_GOLD = 500;

/**
 * Seçilebilir isim renkleri — SABİT PALET (eşik kararı ②).
 * Anahtarlar kalıcıdır; istemci bunları kendi RDL token'ına çevirir.
 * Yeni renk eklemek bir TASARIM kararıdır, kullanıcı girdisi değil.
 */
export const NAME_COLOR_PALETTE = [
  'cyan',
  'amber',
  'crimson',
  'jade',
  'violet',
  'steel',
] as const;
export type NameColorKey = (typeof NAME_COLOR_PALETTE)[number];

export const isNameColorKey = (v: unknown): v is NameColorKey =>
  typeof v === 'string' && (NAME_COLOR_PALETTE as readonly string[]).includes(v);

/** Bu kullanıcının bugünkü toplam slot hakkı. */
export const showcaseSlotsFor = (bonus: number): number =>
  SHOWCASE_BASE_SLOTS + Math.max(0, Math.min(bonus, SHOWCASE_MAX_BONUS));

export type CosmeticPurchaseResult = {
  spentGold: number;
  showcaseSlots?: number;
  nameColor?: string | null;
};

/**
 * VİTRİN SLOTU +1 — 1.000 Gold.
 *
 * Tek transaction: bonus artışı + Gold düşümü + audit. Herhangi biri düşerse
 * hiçbiri olmaz — *yarım kalan bir ödeme, ödemenin en kötü hâlidir.*
 */
export async function purchaseShowcaseSlot(userId: string): Promise<CosmeticPurchaseResult> {
  return prisma.$transaction(async tx => {
    // Kullanıcı-başına seri kilit: iki eşzamanlı istek aynı basamağı
    // iki kez ödeyemez. (İdempotency anahtarı da aynı basamağa çapalı,
    // ama kilit yarışı ÖNCE serileştirir — `claimDaily` deseni.)
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`cosmetic:${userId}`}))::text`;

    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { showcaseSlotBonus: true },
    });
    if (!user) throw new HttpError(404, 'User not found');

    const mevcut = user.showcaseSlotBonus;
    if (mevcut >= SHOWCASE_MAX_BONUS) {
      throw new HttpError(
        409,
        `Showcase is already at maximum (${showcaseSlotsFor(mevcut)} slots)`,
        undefined,
        'SHOWCASE_SLOT_MAX',
      );
    }
    const hedef = mevcut + 1;

    // Gold ÖNCE düşer (yetersizse burada 400 INSUFFICIENT_GOLD ile durur ve
    // transaction geri sarılır — slot verilmez).
    await consumeUserItemByCode(tx, userId, 'GOLD', SHOWCASE_SLOT_PRICE_GOLD);

    await tx.user.update({
      where: { id: userId },
      data: { showcaseSlotBonus: hedef },
    });

    await applyMutationTx(tx, {
      userId,
      kind: 'SHOWCASE_SLOT_PURCHASE',
      source: 'SYSTEM',
      deltaGold: 0, // para bu fasaddan GEÇMEZ; bu satır bedelin İZİDİR
      idempotencyKey: `showcase-slot:${userId}:${hedef}`,
      description: `Showcase slot ${hedef}/${SHOWCASE_MAX_BONUS} — ${SHOWCASE_SLOT_PRICE_GOLD} Gold`,
    });

    logger.info('cosmetic.showcaseSlot.purchased', {
      userId,
      hedef,
      gold: SHOWCASE_SLOT_PRICE_GOLD,
    });
    return { spentGold: SHOWCASE_SLOT_PRICE_GOLD, showcaseSlots: showcaseSlotsFor(hedef) };
  });
}

/**
 * İSİM RENGİ — 500 Gold.
 *
 * Aynı rengi ikinci kez almak REDDEDİLİR: oyuncu hiçbir şey almadan öderdi.
 * (Bu bir kolaylık değil, para koruması — *"bir şey satın aldın ama hiçbir
 * şey değişmedi"* bu deponun kayıtlı en pahalı satış kusuru sınıfıdır.)
 */
export async function purchaseNameColor(
  userId: string,
  colorKey: string,
): Promise<CosmeticPurchaseResult> {
  if (!isNameColorKey(colorKey)) {
    throw new HttpError(
      400,
      'Unknown colour',
      undefined,
      'NAME_COLOR_INVALID',
    );
  }

  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`cosmetic:${userId}`}))::text`;

    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { nameColor: true },
    });
    if (!user) throw new HttpError(404, 'User not found');

    if (user.nameColor === colorKey) {
      throw new HttpError(
        409,
        'That colour is already active',
        undefined,
        'NAME_COLOR_UNCHANGED',
      );
    }

    await consumeUserItemByCode(tx, userId, 'GOLD', NAME_COLOR_PRICE_GOLD);

    await tx.user.update({
      where: { id: userId },
      data: { nameColor: colorKey },
    });

    // ⚠ İDEMPOTENCY: renk DEĞİŞTİRİLEBİLİR bir şeydir — anahtar yalnız
    // `userId:colorKey` olsaydı, oyuncu A→B→A yaptığında ÜÇÜNCÜ ödeme
    // "replay" sayılır ve Gold düşmüş olmasına rağmen kayıt yazılmazdı.
    // Sayaç, mutasyon defterinden okunur (satır sayısı = kaçıncı değişim).
    const sira = await tx.economyMutation.count({
      where: { userId, kind: 'NAME_COLOR_PURCHASE' },
    });
    await applyMutationTx(tx, {
      userId,
      kind: 'NAME_COLOR_PURCHASE',
      source: 'SYSTEM',
      deltaGold: 0,
      idempotencyKey: `name-color:${userId}:${sira + 1}`,
      description: `Name colour → ${colorKey} — ${NAME_COLOR_PRICE_GOLD} Gold`,
    });

    logger.info('cosmetic.nameColor.purchased', { userId, colorKey, gold: NAME_COLOR_PRICE_GOLD });
    return { spentGold: NAME_COLOR_PRICE_GOLD, nameColor: colorKey };
  });
}
