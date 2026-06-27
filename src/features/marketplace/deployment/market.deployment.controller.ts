import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../../core/types/request';
import {
  createMarketDeployment,
  cancelMarketDeployment,
  marketBuy,
  marketSell,
  getMarketQuote,
  getMarketSnapshot,
  listUserOrders,
} from './market.deployment.service';
import { HttpError } from '../../../core/types/error';
import { listItemRequestSchema } from '../../../core/types/schema';
import { MarketDeploymentSide } from '@prisma/client';

export const createMarketOrderHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = req.user?.uid;
    if (!user) throw new HttpError(401, 'unauthorized request');

    const { techNetworkId, side, type, price, quantity, expiresAt } = req.body;
    const result = await createMarketDeployment({
      userId: user,
      techNetworkId,
      side,
      type,
      price,
      quantity,
      expiresAt,
    });
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

export const cancelMarketOrderHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = req.user?.uid;
    if (!user) throw new HttpError(401, 'unauthorized request');

    const { id } = req.params;
    await cancelMarketDeployment({ orderId: id, userId: user });
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

// NOTE (audit #14): maxPrice/minPrice (slippage koruması) şu an UÇTAN UCA ZORLANMIYOR.
// Sebep zinciri: (1) createMarketOrderCommandSchema bu alanları içermiyor → createMarketDeployment
// validate'inde strip ediliyor; (2) marketBuy/Sell maxPrice'ı Decimal'e çevirip yeniden string-
// bekleyen schema'ya veriyor (double-validation çakışması); (3) MARKET eşleşmesi async worker'da
// (matchOrder inline comment'li) → creation-time check drift'li olurdu. Doğru çözüm: MarketDeployment'a
// maxPrice/minPrice kolonu (migration) + async matching worker'da fill-başına enforcement (money-
// matching, e2e test). Bilinçli olarak partial/kör fix yapılmadı.
export const marketBuyHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const user = req.user?.uid;
    if (!user) throw new HttpError(401, 'unauthorized request');

    const { techNetworkId, quantity, maxPrice } = req.body;
    const result = await marketBuy({
      userId: user,
      techNetworkId,
      quantity,
      maxPrice,
    });
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

export const marketSellHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const user = req.user?.uid;
    if (!user) throw new HttpError(401, 'unauthorized request');

    const { techNetworkId, quantity, minPrice } = req.body;
    const result = await marketSell({
      userId: user,
      techNetworkId,
      quantity,
      minPrice,
    });
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

export const getMarketQuoteHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = req.user?.uid;
    if (!user) throw new HttpError(401, 'unauthorized request');

    const { techNetworkId, side, quantity } = req.query;
    const result = await getMarketQuote(
      techNetworkId as string,
      side as MarketDeploymentSide,
      Number(quantity),
    );
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const getMarketSnapshotHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params;
    const result = await getMarketSnapshot(id);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const listUserOrdersHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = req.user?.uid;
    if (!user) throw new HttpError(401, 'unauthorized request');

    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await listUserOrders(query, user);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};
