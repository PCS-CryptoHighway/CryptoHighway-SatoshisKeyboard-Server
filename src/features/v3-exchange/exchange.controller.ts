import { Response, NextFunction } from 'express';
import { AuthRequest } from '../../core/types/request';
import { listObject, buyObject, cancelObject } from './exchange.service';

export const listObjectHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { userItemId, priceP1x } = req.body;
    const result = await listObject(req.user!.uid, userItemId, priceP1x);
    res.json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const buyObjectHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await buyObject(req.user!.uid, req.params.orderId);
    res.json({ data: result });
  } catch (error) {
    next(error);
  }
};

/**
 * 🔴 K-1 · BORÇ 3'ün ucu. Eskiden iptal YOLU YOKTU: `status` yorumu
 * `CANCELLED` diyordu ama ne fonksiyon ne rota vardı ⇒ kimse satın almazsa
 * oyuncu item'ını **geri alamıyordu**. (Emanet artık kurulmadığı için item
 * zaten sahibinde; bu uç yalnız ilanı kapatır.)
 */
export const cancelObjectHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await cancelObject(req.user!.uid, req.params.orderId);
    res.json({ data: result });
  } catch (error) {
    next(error);
  }
};
