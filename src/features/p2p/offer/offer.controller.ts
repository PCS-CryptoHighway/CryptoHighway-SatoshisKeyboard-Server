import { NextFunction, Request, Response } from 'express';
import { cancelP2POffer, createP2POffer, listP2POffers } from './offer.service';
import { AuthRequest } from '../../../core/types/request';
import { ListItemRequest, listItemRequestSchema } from '../../../core/types/schema';
import { ErrorCode, HttpError } from '../../../core/types/error';

//TODO: Testler Yazılacak

export const createP2POfferHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await createP2POffer({
      ...req.body,
      ownerId: req.user?.uid,
    });
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const cancelP2POfferHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    await cancelP2POffer(req.params.id, userId);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const listP2POffersHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await listP2POffers(query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};
