import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../../core/types/request';
import { listMarketTrades, listUserTrades, getOHLCData } from './market.trade.service';
import { HttpError } from '../../../core/types/error';
import { listItemRequestSchema } from '../../../core/types/schema';
import { firstQuery, limitOku } from '../../../core/http/query';

export const listMarketTradesHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    // 20.12 (2026-09-06) — `as string` bir DENETİM değil bir İDDİADIR.
    // `?techNetworkId=a&techNetworkId=b` Express'te DİZİ gelir; dizi buradan
    // `where: { techNetworkId }`e geçiyordu ve Prisma skaler eşitlik filtresine
    // dizi kabul etmiyor ⇒ PrismaClientValidationError ⇒ `errorMiddleware`
    // HttpError olmayan her hatayı 500'e yükseltir. `/market/chart` ile AYNI
    // sınıf; farkı yalnız bunun `authenticator` ARKASINDA olması.
    const techNetworkId = firstQuery(req.query.techNetworkId);
    const result = await listMarketTrades(query, techNetworkId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const listUserTradesHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = req.user?.uid;
    if (!user) throw new HttpError(401, 'unauthorized request');

    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await listUserTrades(query, user);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export const getOHLCDataHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    // 20.12 — aynı sınıf. ⚠ Bu satır bugün ÇÖKMÜYORDU: dizi `intervalMs[...]`
    // aramasında ıskalıyor ve servis kendi `?? intervalMs['1h']` yedeğine
    // düşüyor. Yani burada kapatılan bir 500 değil, SINIFIN KENDİSİ.
    // `??` yerine `||`: `?interval=` boş dizeyi de varsayılana çevirir
    // (`firstQuery` boş dizeyi YUTMAZ — sözleşmesi `core/http/query.ts`te).
    const interval = firstQuery(req.query.interval) || '1h';
    const limit = limitOku(req.query.limit, 100, 500); // #177: sayı + tavan

    const result = await getOHLCData(
      id,
      interval as '1m' | '5m' | '15m' | '1h' | '4h' | '1d',
      limit,
    );
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};
