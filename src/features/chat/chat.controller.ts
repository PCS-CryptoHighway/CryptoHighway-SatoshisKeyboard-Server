/**
 * SOHBET MODERASYON UÇLARI — M2c (2026-08-27)
 *
 * ═══ NEDEN HTTP, MESAJ ZATEN WS'TEN GİDİYORKEN ═══════════════════════════
 * App Store 1.2 (UGC) üç şeyi BİRDEN ister: filtre + rapor + engelleme.
 * Mesaj göndermek WS'te doğru — anlık ve sık. Ama **rapor ve engelleme**
 * WS'e bağlı kalamaz: ikisi de tam olarak bağlantının bozuk/kötü olduğu anda
 * kullanılır. Soket düşükken engelleyemeyen bir oyuncu, korumasız oyuncudur —
 * ve inceleme "engelleme var" diye baktığında bunu göremez.
 *
 * ⚠ Kimlik TOKEN'DAN gelir. Gövdeden okunan bir `blockerId` bir İDDİADIR ve
 * başkası adına engelleme/rapor üretirdi ([[feedback_cast_iddiadir]]).
 */
import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import { HttpError } from '../../core/types/error';
import {
  blockUser,
  unblockUser,
  reportMessage,
  listMessages,
  dmKey,
  listDmThreads,
  markChannelRead,
} from './chat.service';

/** Gövdeden GÜVENLİ dize okuma — cast değil, şekil denetimi. */
function dize(kaynak: unknown, alan: string): string {
  const o = kaynak as Record<string, unknown> | null | undefined;
  const v = o?.[alan];
  return typeof v === 'string' ? v : '';
}

export const blockUserHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const blockedId = dize(req.body, 'userId');
    if (!blockedId) throw new HttpError(400, 'userId is required', undefined, 'BLOCK_NO_TARGET');
    await blockUser(userId, blockedId);
    res.status(200).json({ data: { blocked: true } });
  } catch (error) {
    next(error);
  }
};

export const unblockUserHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const { id } = req.params;
    if (!id) throw new HttpError(400, 'userId is required', undefined, 'BLOCK_NO_TARGET');
    await unblockUser(userId, id);
    res.status(200).json({ data: { blocked: false } });
  } catch (error) {
    next(error);
  }
};

export const reportMessageHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const reporterId = req.user?.uid;
    if (!reporterId) throw new HttpError(401, 'Unauthorized');
    const messageId = dize(req.body, 'messageId');
    const reason = dize(req.body, 'reason');
    if (!messageId) {
      throw new HttpError(400, 'messageId is required', undefined, 'REPORT_NO_MESSAGE');
    }
    // ⚠ Sebep ZORUNLU: sebepsiz rapor moderasyona hiçbir şey söylemez ve
    // yığında ayırt edilemez bir gürültü satırı olur.
    if (!reason.trim()) {
      throw new HttpError(400, 'reason is required', undefined, 'REPORT_NO_REASON');
    }
    await reportMessage({ reporterId, messageId, reason });
    res.status(201).json({ data: { reported: true } });
  } catch (error) {
    next(error);
  }
};

/**
 * Kanal geçmişi — engellenenler serviste zaten filtreli.
 *
 * ⚠ DM anahtarı SUNUCUDA kurulur. İstemcinin gönderdiği hazır bir `channel`
 * dizesi kabul edilseydi, `dm:<baskasi>|<bir baskasi>` yazan herkes yabancı
 * bir özel sohbeti okurdu — kanal adı bir YETKİ değildir.
 */
export const chatHistoryHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');

    const tur = typeof req.query.channel === 'string' ? req.query.channel : 'world';
    const roomId = typeof req.query.roomId === 'string' ? req.query.roomId : '';
    const peerId = typeof req.query.peerId === 'string' ? req.query.peerId : '';
    const limitHam = Number(req.query.limit);
    const limit = Number.isFinite(limitHam) ? limitHam : 50;

    let anahtar: string;
    if (tur === 'party') {
      if (!roomId) throw new HttpError(400, 'roomId required', undefined, 'CHAT_NO_ROOM');
      anahtar = `party:${roomId}`;
    } else if (tur === 'dm') {
      if (!peerId) throw new HttpError(400, 'peerId required', undefined, 'CHAT_NO_PEER');
      anahtar = dmKey(userId, peerId);
    } else if (tur === 'world') {
      anahtar = 'world';
    } else {
      // Bilinmeyen kanal SESSİZCE dünyaya düşmez — oyuncunun özel sandığı
      // istek dünya geçmişini döndürürdü.
      throw new HttpError(400, 'Unknown channel', undefined, 'CHAT_BAD_CHANNEL');
    }

    const messages = await listMessages({ viewerId: userId, channel: anahtar, limit });
    res.status(200).json({ data: { channel: anahtar, messages } });
  } catch (error) {
    next(error);
  }
};

/**
 * `GET /chat/threads` — DM gelen kutusu.
 * ⚠ Kimlik TOKENDAN; gövdeden okunsaydı herkes başkasının kutusunu görürdü.
 */
export async function listDmThreadsHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    res.status(200).json({ data: await listDmThreads(userId) });
  } catch (error) {
    next(error);
  }
}

/**
 * `POST /chat/read` — bir sohbeti okundu imle.
 * ⚠ İstemci HAM kanal göndermez: `peerId` verir, anahtarı SUNUCU kurar
 * (sıralama kuralı tek yerde — `dmKey`).
 */
export async function markReadHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    const peerId = typeof req.body?.peerId === 'string' ? req.body.peerId : '';
    if (!peerId) throw new HttpError(400, 'peerId required', undefined, 'CHAT_NO_PEER');
    const lastReadAt = await markChannelRead(userId, dmKey(userId, peerId));
    res.status(200).json({ data: { lastReadAt } });
  } catch (error) {
    next(error);
  }
}
