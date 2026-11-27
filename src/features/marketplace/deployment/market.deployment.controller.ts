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
import { eskiIstemciMi } from '../eski-istemci';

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

// FIX (audit #14): maxPrice/minPrice (slippage koruması) artık UÇTAN UCA ZORLANIYOR:
// createMarketOrderCommandSchema bunları kabul eder → createMarketDeployment MarketDeployment'a
// maxPrice/minPrice kolonlarına persist eder → async matching worker matchOrder priceFilter'da
// uygular (MARKET BUY: price ≤ maxPrice, SELL: price ≥ minPrice). Conservative: sınırı aşan karşı
// emirlerle eşleşmez (over-spend imkansız); dolmayan kısım finalizeMarketOrder ile terminale alınır.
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

    const { techNetworkId, side, quantity, maxPrice, minPrice } = req.query;
    // FIX (P3): BUY tavanı / SELL tabanı tahmine taşınır (yoksa sınırsız tahmin).
    const priceCap = (side as MarketDeploymentSide) === 'SELL' ? minPrice : maxPrice;
    const result = await getMarketQuote(
      techNetworkId as string,
      side as MarketDeploymentSide,
      // #383: adet METİN kalır (coin ağı metin ister; genel ağı servis tamsayıya çözer).
      String(quantity),
      priceCap ? String(priceCap) : null,
      eskiIstemciMi(req),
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
    const result = await getMarketSnapshot(id, eskiIstemciMi(req));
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
