import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../../core/types/request';
import { listMarketTrades, listUserTrades, getOHLCData } from './market.trade.service';
import { HttpError } from '../../../core/types/error';
import { listItemRequestSchema } from '../../../core/types/schema';

export const listMarketTradesHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const tradePairId = req.query.tradePairId as string | undefined;
    const result = await listMarketTrades(query, tradePairId);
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
    const { pairId } = req.params;
    const interval = (req.query.interval as string) ?? '1h';
    const limit = Number(req.query.limit ?? 100);

    const result = await getOHLCData(
      pairId,
      interval as '1m' | '5m' | '15m' | '1h' | '4h' | '1d',
      limit,
    );
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};
