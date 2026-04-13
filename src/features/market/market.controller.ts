import { Request, Response, NextFunction } from 'express';
import { getPrices, getChart, getTickers, getCoinInfo } from './market.service';

/** GET /market/prices — tüm coinlerin anlık fiyatları */
export const getPricesHandler = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const prices = await getPrices();
    res.json({ data: prices });
  } catch (error) {
    next(error);
  }
};

/** GET /market/chart?symbol=BTC&interval=1D — fiyat grafiği */
export const getChartHandler = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const symbol = (req.query.symbol as string) || 'BTC';
    const interval = (req.query.interval as string) || '1D';
    const chart = await getChart(symbol, interval);
    res.json({ data: chart });
  } catch (error) {
    next(error);
  }
};

/** GET /market/tickers — 24h stats tüm coinler */
export const getTickersHandler = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const tickers = await getTickers();
    res.json({ data: tickers });
  } catch (error) {
    next(error);
  }
};

/** GET /market/coins/:symbol — coin açıklaması */
export const getCoinInfoHandler = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const info = await getCoinInfo(req.params.symbol);
    if (!info) {
      res.status(404).json({ error: 'Coin not found' });
      return;
    }
    res.json({ data: info });
  } catch (error) {
    next(error);
  }
};
