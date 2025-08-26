import { NextFunction, response, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import { ChangeOfferStatusCommand, CreateOfferCommand, OfferEntity } from './offer.types';
import { ResponseModelBuilder } from '../../core/rest/responseModel';
import { HttpError } from '../../core/types/error';
import { acceptOffer, createOffer, deleteOffer, getOffer, listOffer } from './offer.service';
import { listItemRequestSchema, requestSchema } from '../../core/types/schema';

const builder = new ResponseModelBuilder<OfferEntity>();

/** Teklif oluşturur. */
export async function createOfferHandler(req: AuthRequest, res: Response, next: NextFunction) {
  const { fromAmount, fromCurrency, toAmount, toCurrency } = req.body;
  const makerId = req.user?.uid;
  if (!makerId) throw new HttpError(403, 'Unauthorized request');
  const command: CreateOfferCommand = {
    makerId,
    fromAmount,
    fromCurrency,
    toAmount,
    toCurrency,
  };
  try {
    const result = await createOffer(command);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
}

/** Teklifi CANCELLED durumuna çeker. */
export async function deleteOfferHandler(req: AuthRequest, res: Response, next: NextFunction) {
  const { id } = req.params;
  const command: ChangeOfferStatusCommand = {
    id,
    status: 'CANCELLED',
  };
  try {
    await deleteOffer(command);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

/** Tekil teklif getirir. Includes destekler. */
export async function getOfferHandler(req: AuthRequest, res: Response, next: NextFunction) {
  const { id } = req.params;
  const query = requestSchema.parse({ query: req.query });
  try {
    const result = await getOffer(id);
    const responseModel = await builder.toModel(result, query);
    res.status(200).json(responseModel);
  } catch (error) {
    next(error);
  }
}

/** Teklif listesini döner (paged/list). */
export const listOfferHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const pageResult = await listOffer(query);
    const response = await builder.toCollectionModel(pageResult, query);
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

/** Teklifi kabul eder ve trade oluşturur. */
export async function acceptOfferHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized request');
    const result = await acceptOffer(id, userId);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
}
