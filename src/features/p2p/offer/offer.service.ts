import logger from '../../../core/config/logger';
import { validate } from '../../../utils/validate';
import { createP2POfferCommandSchema } from './offer.schema';
import prisma from '../../../core/config/db';
import { reserveFunds, releaseFunds } from '../../memoryCore/memoryCore.service';
import { Prisma, MemoryCoreTransactionType } from '@prisma/client';
import { HttpError } from '../../../core/types/error';
import { TxOnly } from '../../../core/config/db';
import { prismaProblems } from '../../../utils/problems';
import { ListItemRequest } from '../../../core/types/schema';
import { buildOrderBy } from '../../../utils/deployment-by';
import { buildWhere } from '../../../utils/filter-parser';
import { listWithCursorKeyset } from '../../../utils/cursor-helper';
import { hasRole } from '../../../core/services/permission.service';
import { P2POFFER_SORT_CFG, P2POFFER_CURSOR_DEFAULTS } from './offer.config';

export const createP2POffer = async (command: unknown) => {
  try {
    const cmd = validate(createP2POfferCommandSchema, command);
    logger.debug('createP2POffer.start', { data: cmd });
    if (cmd.baseAsset === cmd.quoteAsset) {
      throw new HttpError(400, 'BASE_AND_QUOTE_ASSETS_CANNOT_BE_THE_SAME');
    }
    const result = await prisma.$transaction(async tx => {
      await reserveFunds(
        tx,
        {
          userId: cmd.ownerId,
          amount: new Prisma.Decimal(cmd.totalQty),
        },
        {
          type: MemoryCoreTransactionType.RESERVE,
          referenceType: 'P2P_OFFER_CREATE',
          description: 'P2P offer created — total quantity reserved',
        },
      );
      const offer = await tx.p2POffer.create({
        data: {
          ...cmd,
          remainingQty: cmd.totalQty,
          flow: cmd.quoteAsset === 'PCS' ? 'ONCHAIN_IN' : 'OFFCHAIN',
        },
      });
      return offer;
    });
    logger.info('createP2POffer.success', { offerId: result.id });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Room');
  }
};

export const getP2POffer = async (id: string) => {
  try {
    const offer = await prisma.p2POffer.findUnique({ where: { id } });
    return offer;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Room');
  }
};

export async function tryReserveOfferQty(tx: TxOnly, offerId: string, qty: Prisma.Decimal) {
  const updated = await tx.p2POffer.updateMany({
    where: {
      id: offerId,
      status: 'OPEN',
      remainingQty: { gte: qty }, // kritik guard
    },
    data: {
      remainingQty: { decrement: qty },
      pendingQty: { increment: qty },
    },
  });

  return updated.count === 1;
}

/**
 * 🔴 §9a-2 · GUARD İLE YAZIM TEK CÜMLEDE — KORUMA KAZAYA BIRAKILMAZ (2026-08-29)
 *
 * ═══ ESKİ HÂL ════════════════════════════════════════════════════════════
 * `findUnique` → `if (remainingQty < qty) throw` → `update({ remainingQty })`
 * yani **oku-sonra-yaz**. READ COMMITTED'da iki eşzamanlı dolum aynı
 * `remainingQty`yi okur, ikisi de aynı yeni değeri yazar ⇒ **bir dolum
 * kaybolur** ve teklif taahhüt ettiğinden FAZLA teslim eder.
 *
 * ═══ NEDEN "BUGÜN CANLI DEĞİL" YETMEZ ═══════════════════════════════════
 * Ölçüldü: bu fonksiyonun **tek çağıranı** ticaret transaction'ı
 * (`trade.service.ts:119`) ve o zincir, satıcının `MemoryCore` satırını
 * `FOR UPDATE` ile kilitliyor (`transferOneToOneFunds` → `lockMemoryCoreByUserId`).
 * Aynı tekliften alan iki alıcı **aynı satıcıyı** kilitlediği için yarış
 * fiilen serileşiyor.
 *
 * ⚠ Ama o kilit **başka bir sebeple** orada — para transferi için. Yani
 * koruma bu fonksiyonun kendi yapısında DEĞİL, komşusunun yan etkisinde.
 * Kilidi taşıyan/kaldıran bir düzenleme yarışı **sessizce** geri açar ve
 * hiçbir test kırılmaz ([[feedback_koruma_zamanlamaya_birakilmaz]]).
 * ⇒ Guard, koruduğu yazımla **aynı SQL cümlesine** indirildi (§9b-3'ün
 *   `burnItem` deseninin birebir kardeşi).
 *
 * ⚠ HATA SÖZLEŞMESİ KORUNDU: teklif yok/kapalı ⇒ `404 OFFER_NOT_FOUND`,
 * miktar yetmiyor ⇒ `400 INSUFFICIENT_REMAINING_QTY`. Ayrımı, yalnız
 * `count === 0` olduğunda yapılan TEK ek okuma veriyor — mutlu yolda
 * fazladan sorgu YOK.
 */
export const fillP2POffer = async (tx: TxOnly, id: string, qty: string) => {
  try {
    logger.debug('fillP2POffer.start', { offerId: id, qty });
    const miktar = new Prisma.Decimal(qty);

    // Guard WHERE'in içinde: koşul sağlanmıyorsa satır hiç güncellenmez.
    const sonuc = await tx.p2POffer.updateMany({
      where: { id, status: 'OPEN', remainingQty: { gte: miktar } },
      data: { remainingQty: { decrement: miktar } },
    });

    if (sonuc.count === 0) {
      const offer = await tx.p2POffer.findUnique({ where: { id } });
      if (!offer || offer.status !== 'OPEN') {
        throw new HttpError(404, 'OFFER_NOT_FOUND');
      }
      throw new HttpError(400, 'INSUFFICIENT_REMAINING_QTY');
    }

    // Tükenme geçişi de koşullu: "0'a indiyse FILLED". Ayrı bir okumaya
    // dayansaydı, aradaki pencerede başka bir dolum sonucu değiştirebilirdi.
    await tx.p2POffer.updateMany({
      where: { id, remainingQty: new Prisma.Decimal(0) },
      data: { status: 'FILLED' },
    });

    logger.info('fillP2POffer.success', { offerId: id });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Room');
  }
};

export const cancelP2POffer = async (id: string, userId: string) => {
  try {
    logger.debug('cancelP2POffer.start', { offerId: id });
    return await prisma.$transaction(async tx => {
      /**
       * 🔴 §9a-3 · SAHİPLENME TRANSACTION'IN İLK YAZISIDIR (2026-08-29).
       *
       * ESKİ HÂL: `findUnique` (status OPEN mı) → `releaseFunds` → `update`.
       * İki eşzamanlı iptal İKİSİ DE `OPEN` okur ve İKİSİ DE iade eder ⇒
       * **rezerv bir kez düşmüş, iki kez geri verilmiş** olur.
       *
       * ⚠ VE BURADA `MemoryCore` KİLİDİ KORUMUYOR — `fillP2POffer`ın aksine.
       * Kilit `releaseFunds`ın İÇİNDE alınıyor, yani teklif okumasından SONRA:
       * ikinci istek kilitte bekler, açılınca **bayat `offer` anlık görüntüsüyle**
       * devam eder ve yeniden iade eder. Kilit yarışı serileştirir ama
       * KARARI DEĞİŞTİRMEZ ([[feedback_koruma_zamanlamaya_birakilmaz]]).
       *
       * ⚠ Zarar "iki kez iade" ile bitmiyor: ikinci iade ancak sahibin BAŞKA
       * tekliflerinden rezerv varsa geçer — yani parayı **başka bir teklifin
       * teminatından** çeker. O teklif sonra ne doldurulabilir ne iptal
       * edilebilir (`INVALID_RELEASE`) ⇒ çıkmaz.
       *
       * ⇒ Durum geçişi **koşullu ve İLK** yazı (kanonik desen: `daily-return`
       *   claim'i · §9b-1 dağıtım sahiplenmesi). Kazanan tek olur; miktarlar
       *   ondan SONRA okunur, çünkü artık kimse `OPEN` göremez.
       */
      const sahiplenme = await tx.p2POffer.updateMany({
        where: { id, status: 'OPEN', ownerId: userId },
        data: { status: 'CANCELLED' },
      });

      if (sahiplenme.count === 0) {
        // Ayrım yalnız kaybedende yapılır — mutlu yolda fazladan sorgu yok.
        const mevcut = await tx.p2POffer.findUnique({ where: { id } });
        if (!mevcut || mevcut.status !== 'OPEN') {
          throw new HttpError(404, 'OFFER_NOT_FOUND');
        }
        throw new HttpError(403, 'FORBIDDEN');
      }

      // Sahiplenme kazanıldı: bu satırı artık başka kimse iptal edemez ve
      // `fillP2POffer` de dolduramaz (o `status: 'OPEN'` şartı arıyor).
      const offer = await tx.p2POffer.findUniqueOrThrow({ where: { id } });

      // Tüketilmemiş rezervi sahibe İADE et. createP2POffer totalQty'yi reserve eder;
      // her offchain trade owner'ın RESERVED'ından qty düşürür (transferOneToOneFunds
      // source=RESERVED). Cancel'da kalan (remainingQty + pendingQty) reserved hâlâ
      // kilitli kalıyordu → release edilmezse kalıcı fon kaçağı (audit CRITICAL).
      // Önceden yalnızca status=CANCELLED yapılıyordu, hiç release yoktu.
      const toRelease = offer.remainingQty.add(offer.pendingQty);
      if (toRelease.gt(0)) {
        await releaseFunds(
          tx,
          { userId: offer.ownerId, amount: toRelease },
          {
            type: MemoryCoreTransactionType.RELEASE,
            referenceType: 'P2P_OFFER_CANCEL',
            referenceId: offer.id,
            description: 'Offer cancelled — unconsumed reservation returned to owner',
          },
        );
      }

      return tx.p2POffer.update({
        where: { id },
        data: {
          remainingQty: new Prisma.Decimal(0),
          pendingQty: new Prisma.Decimal(0),
        },
      });
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Room');
  }
};

export const listP2POffers = async (req: ListItemRequest) => {
  try {
    const { query, cursor, limit, sort } = req.query;
    logger.debug('getP2POffers.start', { query, cursor, limit, sort });
    const baseWhere = buildWhere({ query });
    const isAdmin = hasRole('ADMIN');
    const where = {
      ...baseWhere,
      ...(isAdmin ? {} : { status: 'OPEN' }),
    };
    const orderByRaw = buildOrderBy(sort, P2POFFER_SORT_CFG, P2POFFER_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const offers = await listWithCursorKeyset({
      prismaFindMany: prisma.p2POffer.findMany,
      sortCfg: P2POFFER_SORT_CFG,
      cursorDefaults: P2POFFER_CURSOR_DEFAULTS,
      where,
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
    });
    logger.info('getP2POffers.success', { count: offers.data.length });
    return offers;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Room');
  }
};
