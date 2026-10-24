/**
 * HEDİYE — arkadaşa eşya, emanet, 7 gün iade (M3-E, 2026-09-28, dal `sk-m3-buyume`)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Sözleşme: M3-MIMARI-NOTU §4.1 `sk-buyume` · DURUM.md "M3-E" tablosu; alan
 * alan `tests/sk/sk-buyume.test.ts` H1–H5. Kural `hediye.rules.ts`.
 *
 * CH'nin `gift.service.ts`i hediyeyi ANINDA aktarır; burada hediye bir
 * EMANETTİR: gönderende düşer, alıcı kodla alınca ona geçer, 7 gün alınmazsa
 * gönderene döner (`SK_GIFT_RETURN`). CH doktrini aynen yaşar:
 *  · YALNIZ ARKADAŞA, engelsiz ilişkide (`arkadasMi` · `isBlockedEitherWay`
 *    CH'nin kendi fonksiyonları, kopya değil). Engel durumu sızmasın diye
 *    ikisi de aynı cevabı alır: 409 NOT_FRIEND.
 *  · YALNIZ EŞYA — para (gold) hediye edilemez; H2O tavanı kaynaklanana dek
 *    kapalı (`hediye.rules.ts`).
 *  · NAKİTLE ALINMIŞ KOPYA DEVREDİLEMEZ (GEREK-1353): kapı CH'de
 *    `transferUserItem`in içindedir; emanet o fonksiyonu kullanamadığı için
 *    (düşüm ve ekleme ayrı anlarda) AYNI kural AYNI hata koduyla düşüm
 *    cümlesinin KOŞULUNA yazıldı (`origin: { not: 'PURCHASE' }`) — H4 onu
 *    CH'nin kodu ile birlikte çiviler.
 *  · Alan kopya alıcı için KAZANILMIŞ SAYILMAZ (`acquisition: 'UNKNOWN'`,
 *    CH transfer yorumu: hediye rayı rozet üretemez).
 *
 * Her geçiş koşullu güncellemeyle TEK kazanan bırakır (alma ile iade yarışı);
 * eşya hareketi ekonomi geçidinden bir kez (`sk-gift-{send,claim,return}:<id>`).
 */
import { randomUUID } from 'crypto';

import { NotificationTopic, Prisma, SkHediyeDurumu } from '@prisma/client';

import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { isBlockedEitherWay } from '../chat/chat.service';
import { arkadasMi } from '../gift/gift.service';
import { applyMutationTx } from '../memoryCore/economy.service';
import { sendNotificationEvent } from '../notification/notification.queue';
import { skAktarimKapisi } from '../user/item/user.item.service';
import { seferAcikKapisi } from '../sefer/sefer.service';
import { pazarRezervKapisi } from '../user/item/rezerv.kapisi';
import {
  HEDIYE_IADE_MS,
  hediyeKodu,
  hediyeKoduGecerli,
  hediyeKurali,
  hediyeSonu,
  suresiDolduMu,
} from './hediye.rules';

export const GONDERIM_ANAHTARI = (id: string) => `sk-gift-send:${id}`;
export const ALMA_ANAHTARI = (id: string) => `sk-gift-claim:${id}`;
export const IADE_ANAHTARI = (id: string) => `sk-gift-return:${id}`;

type HediyeSatiri = Prisma.SkGiftGetPayload<object>;

export interface HediyeKalemi {
  id: string;
  code: string;
  from: { id: string; username: string | null };
  to: { id: string; username: string | null };
  itemCode: string;
  level: number;
  qty: number;
  status: SkHediyeDurumu;
  createdAt: string;
  expiresAt: string;
  claimedAt: string | null;
  returnedAt: string | null;
}

export interface HediyeListesi {
  sent: HediyeKalemi[];
  received: HediyeKalemi[];
  rules: { returnAfterMs: number; currencyGiftable: false; h2oGiftable: false };
}

export interface HediyeGonderimi {
  id: string;
  code: string;
  toUserId: string;
  itemCode: string;
  level: number;
  qty: number;
  status: 'WAITING';
  expiresAt: string;
}

export interface HediyeAlimi {
  id: string;
  status: 'CLAIMED';
  itemCode: string;
  level: number;
  qty: number;
  claimedAt: string;
}

const RED_DURUMU = { GIFT_BAD_QUANTITY: 400, GIFT_CURRENCY: 400, GIFT_H2O_CLOSED: 409 } as const;
const RED_METNI = {
  GIFT_BAD_QUANTITY: 'Quantity must be a positive whole number',
  GIFT_CURRENCY: 'Currency cannot be gifted — only items',
  GIFT_H2O_CLOSED: 'H2O gifts are not open yet',
} as const;

async function hesapVarMi(uid: string): Promise<void> {
  const u = await prisma.user.findUnique({ where: { id: uid }, select: { id: true } });
  if (!u) throw new HttpError(409, 'Create the account first', undefined, 'ACCOUNT_REQUIRED');
}

async function arkadasVeEngelsiz(a: string, b: string): Promise<boolean> {
  return (await arkadasMi(a, b)) && !(await isBlockedEitherWay(a, b));
}

/**
 * Bildirim ateşle-unut; düşerse loglanır, hediyeyi geri almaz. `templateKey`
 * LİTERAL yazılır: `tests/seed/notification-template-contract.test.ts` kaynaktaki
 * her templateKey literalini şablon kataloğunda arar.
 */
function bildirimHatasi(giftId: string) {
  return (error: unknown) => logger.error('sk.gift.notify_failed', { giftId, error: String(error) });
}

export async function hediyeGonder(
  uid: string,
  girdi: { toUserId: string; itemCode: string; qty: number; level?: number },
  now: Date = new Date(),
): Promise<HediyeGonderimi> {
  const { toUserId, itemCode, qty } = girdi;
  const level = girdi.level ?? 0;
  const red = hediyeKurali(itemCode, qty);
  if (red) throw new HttpError(RED_DURUMU[red], RED_METNI[red], undefined, red);
  skAktarimKapisi(itemCode); // S2-k: klavye/Master başka oyuncuya geçmez (`sk-klavye/aktarim.rules`)
  await hesapVarMi(uid);
  if (uid === toUserId) throw new HttpError(400, 'Cannot gift to yourself', undefined, 'GIFT_SELF');
  if (!(await arkadasVeEngelsiz(uid, toUserId))) {
    throw new HttpError(409, 'Gifts go only to friends', undefined, 'NOT_FRIEND');
  }

  const hediye = await prisma.$transaction(async (tx) => {
    const item = await tx.item.findUnique({ where: { itemCode }, select: { id: true } });
    if (!item) throw new HttpError(404, 'Item not found', undefined, 'GIFT_ITEM_NOT_FOUND');
    const satir = await tx.userItem.findUnique({
      where: { user_item_unique_user_item: { userId: uid, itemId: item.id, level } },
      select: { id: true, quantity: true, origin: true },
    });
    if (!satir || satir.quantity < qty) throw new HttpError(409, 'Not enough of this item', undefined, 'NO_ITEM');
    await seferAcikKapisi(tx, satir.id); // KARAR 126 b: yoldaki parça hediye edilmez
    await pazarRezervKapisi(tx, satir.id, qty); // KARAR 130 b: ilandaki kopya hediye edilmez
    // GEREK-1353: nakitle gelen kopya başkasına geçemez (CH `transferUserItem`
    // ile aynı kural, aynı kod). Koşul düşüm cümlesinde de durur (yarış).
    if (satir.origin === 'PURCHASE') {
      throw new HttpError(400, 'Purchased items cannot be transferred', undefined, 'PURCHASED_ITEM_NOT_TRANSFERABLE');
    }
    const dus = await tx.userItem.updateMany({
      where: { id: satir.id, quantity: { gte: qty }, origin: { not: 'PURCHASE' } },
      data: { quantity: { decrement: qty } },
    });
    if (dus.count === 0) throw new HttpError(409, 'Not enough of this item', undefined, 'NO_ITEM');

    const yeni = await tx.skGift.create({
      data: {
        code: hediyeKodu(`${uid}:${toUserId}:${now.getTime()}:${randomUUID()}`),
        fromId: uid,
        toId: toUserId,
        itemCode,
        level,
        qty,
        expiresAt: new Date(hediyeSonu(now.getTime())),
      },
    });
    // Düşümün İZİ (IDENTITY_RENAME deseni: eşya geçitten değil, yukarıdaki
    // koşullu cümleden düşer; bu satır iz + tekrar koruması).
    await applyMutationTx(tx, {
      userId: uid,
      kind: 'SK_GIFT_SEND',
      source: 'GAMEPLAY',
      deltaGold: 0,
      idempotencyKey: GONDERIM_ANAHTARI(yeni.id),
      refId: yeni.id,
      description: `SK gift sent: ${qty} × ${itemCode} (level ${level}) held until claimed or returned`,
    });
    return yeni;
  });

  logger.info('sk.gift.sent', { giftId: hediye.id, fromId: uid, toId: toUserId, itemCode, qty });
  sendNotificationEvent({
    userId: toUserId,
    topic: NotificationTopic.SOCIAL,
    templateKey: 'sk_gift_received',
    data: {},
  }).catch(bildirimHatasi(hediye.id));
  return {
    id: hediye.id,
    code: hediye.code,
    toUserId,
    itemCode,
    level,
    qty,
    status: 'WAITING',
    expiresAt: hediye.expiresAt.toISOString(),
  };
}

/** Bekleyen bir hediyeyi gönderene döndürür; döner: bu çağrı mı döndürdü. */
async function iadeEt(h: HediyeSatiri, now: Date): Promise<boolean> {
  const dondu = await prisma.$transaction(async (tx) => {
    const r = await tx.skGift.updateMany({
      where: { id: h.id, status: 'WAITING' },
      data: { status: 'RETURNED', returnedAt: now },
    });
    if (r.count === 0) return false;
    await applyMutationTx(tx, {
      userId: h.fromId,
      kind: 'SK_GIFT_RETURN',
      source: 'GAMEPLAY',
      items: [{ itemCode: h.itemCode, quantity: h.qty, level: h.level }],
      acquisition: 'UNKNOWN',
      idempotencyKey: IADE_ANAHTARI(h.id),
      refId: h.id,
      description: `SK gift returned to sender: ${h.qty} × ${h.itemCode}`,
    });
    return true;
  });
  if (dondu) {
    logger.info('sk.gift.returned', { giftId: h.id, fromId: h.fromId });
    sendNotificationEvent({
      userId: h.fromId,
      topic: NotificationTopic.SOCIAL,
      templateKey: 'sk_gift_returned',
      data: {},
    }).catch(bildirimHatasi(h.id));
  }
  return dondu;
}

/**
 * Süresi dolan hediyeleri döndürür. `userId` verilirse yalnız onun gönderdiği
 * ya da aldığı satırlar; verilmezse (zamanlayıcı) en eski `limit` satır.
 */
export async function hediyeleriIadeEt(now: Date, userId?: string, limit = 200): Promise<{ bakilan: number; donen: number }> {
  const dolan = await prisma.skGift.findMany({
    where: {
      status: 'WAITING',
      expiresAt: { lte: now },
      ...(userId ? { OR: [{ fromId: userId }, { toId: userId }] } : {}),
    },
    orderBy: { expiresAt: 'asc' },
    take: limit,
  });
  let donen = 0;
  for (const h of dolan) {
    try {
      if (await iadeEt(h, now)) donen++;
    } catch (error) {
      logger.error('sk.gift.return_failed', { giftId: h.id, error: String(error) });
      if (userId) throw error;
    }
  }
  return { bakilan: dolan.length, donen };
}

export async function hediyeAl(uid: string, kod: string, now: Date = new Date()): Promise<HediyeAlimi> {
  if (!hediyeKoduGecerli(kod)) {
    throw new HttpError(400, 'Gift code must be 16 base58 characters', undefined, 'GIFT_CODE_INVALID');
  }
  await hesapVarMi(uid);
  const h = await prisma.skGift.findUnique({ where: { code: kod } });
  // Başkasının hediyesi "yok" sayılır: kodun varlığı sızmaz.
  if (!h || h.toId !== uid) throw new HttpError(404, 'Gift not found', undefined, 'GIFT_NOT_FOUND');
  if (h.status === 'CLAIMED') throw new HttpError(409, 'Gift already claimed', undefined, 'GIFT_CLAIMED');
  if (h.status === 'RETURNED') throw new HttpError(409, 'Gift went back to the sender', undefined, 'GIFT_RETURNED');
  if (suresiDolduMu(h.expiresAt.getTime(), now.getTime())) {
    await iadeEt(h, now);
    throw new HttpError(409, 'Gift expired and went back to the sender', undefined, 'GIFT_RETURNED');
  }
  // Arkadaşlık bitti ya da engel kondu: hediye alınmaz, gönderene döner.
  if (!(await arkadasVeEngelsiz(h.fromId, uid))) {
    await iadeEt(h, now);
    throw new HttpError(409, 'Gifts go only to friends', undefined, 'NOT_FRIEND');
  }

  const alindi = await prisma.$transaction(async (tx) => {
    const r = await tx.skGift.updateMany({
      where: { id: h.id, status: 'WAITING', expiresAt: { gt: now } },
      data: { status: 'CLAIMED', claimedAt: now },
    });
    if (r.count === 0) return false;
    await applyMutationTx(tx, {
      userId: uid,
      kind: 'SK_GIFT_CLAIM',
      source: 'GAMEPLAY',
      items: [{ itemCode: h.itemCode, quantity: h.qty, level: h.level }],
      // Hediye edilen parça ALICI için kazanılmış değildir (CH transfer kuralı).
      acquisition: 'UNKNOWN',
      idempotencyKey: ALMA_ANAHTARI(h.id),
      refId: h.id,
      description: `SK gift claimed: ${h.qty} × ${h.itemCode}`,
    });
    return true;
  });
  if (!alindi) {
    const son = await prisma.skGift.findUniqueOrThrow({ where: { id: h.id }, select: { status: true } });
    if (son.status === 'CLAIMED') throw new HttpError(409, 'Gift already claimed', undefined, 'GIFT_CLAIMED');
    throw new HttpError(409, 'Gift went back to the sender', undefined, 'GIFT_RETURNED');
  }
  logger.info('sk.gift.claimed', { giftId: h.id, toId: uid });
  return { id: h.id, status: 'CLAIMED', itemCode: h.itemCode, level: h.level, qty: h.qty, claimedAt: now.toISOString() };
}

const iso = (d: Date | null) => d?.toISOString() ?? null;

export async function hediyeler(uid: string, now: Date = new Date()): Promise<HediyeListesi> {
  await hesapVarMi(uid);
  await hediyeleriIadeEt(now, uid);
  const secim = {
    from: { select: { id: true, username: true } },
    to: { select: { id: true, username: true } },
  } as const;
  const [gonderilen, alinan] = await Promise.all([
    prisma.skGift.findMany({ where: { fromId: uid }, orderBy: { createdAt: 'desc' }, take: 50, include: secim }),
    prisma.skGift.findMany({ where: { toId: uid }, orderBy: { createdAt: 'desc' }, take: 50, include: secim }),
  ]);
  const kalem = (h: (typeof gonderilen)[number]): HediyeKalemi => ({
    id: h.id,
    code: h.code,
    from: { id: h.from.id, username: h.from.username ?? null },
    to: { id: h.to.id, username: h.to.username ?? null },
    itemCode: h.itemCode,
    level: h.level,
    qty: h.qty,
    status: h.status,
    createdAt: h.createdAt.toISOString(),
    expiresAt: h.expiresAt.toISOString(),
    claimedAt: iso(h.claimedAt),
    returnedAt: iso(h.returnedAt),
  });
  return {
    sent: gonderilen.map(kalem),
    received: alinan.map(kalem),
    rules: { returnAfterMs: HEDIYE_IADE_MS, currencyGiftable: false, h2oGiftable: false },
  };
}
