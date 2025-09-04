import { NextFunction, response, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import { ChangeOfferStatusCommand, CreateOfferCommand, OfferEntity } from './offer.types';
import { ResponseModelBuilder } from '../../core/rest/responseModel';
import { ErrorCode, HttpError } from '../../core/types/error';
import { acceptOffer, createOffer, deleteOffer, getOffer, listOffer } from './offer.service';
import { listItemRequestSchema, requestSchema } from '../../core/types/schema';
import logger from '../../core/config/logger';

const builder = new ResponseModelBuilder<OfferEntity>();

/** Teklif oluşturur. */
export async function createOfferHandler(req: AuthRequest, res: Response, next: NextFunction) {
  logger.debug('offer.create.request', { body: req.body, userId: req.user?.uid });
  const { fromAmount, fromCurrency, toAmount, toCurrency } = req.body;
  const makerId = req.user?.uid;
  if (!makerId)
    throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIALS);
  const command: CreateOfferCommand = {
    makerId,
    fromAmount,
    fromCurrency,
    toAmount,
    toCurrency,
  };
  try {
    const result = await createOffer(command);
    logger.info('offer.create.success', { offerId: result.id, makerId });
    res.status(201).json(result);
  } catch (error) {
    logger.error('offer.create.error', { error, makerId });
    next(error);
  }
}

/** Teklifi CANCELLED durumuna çeker. */
export async function deleteOfferHandler(req: AuthRequest, res: Response, next: NextFunction) {
  logger.debug('offer.delete.request', { params: req.params, userId: req.user?.uid });
  const { id } = req.params;
  const command: ChangeOfferStatusCommand = {
    id,
    status: 'CANCELLED',
  };
  try {
    await deleteOffer(command);
    logger.info('offer.delete.success', { offerId: id });
    res.status(204).send();
  } catch (error) {
    logger.error('offer.delete.error', { error, offerId: id });
    next(error);
  }
}

/** Tekil teklif getirir. Includes destekler. */
export async function getOfferHandler(req: AuthRequest, res: Response, next: NextFunction) {
  logger.debug('offer.get.request', { params: req.params, query: req.query });
  const { id } = req.params;
  const query = requestSchema.parse({ query: req.query });
  try {
    const result = await getOffer(id);
    const responseModel = await builder.toModel(result, query);
    logger.info('offer.get.success', { offerId: id });
    res.status(200).json(responseModel);
  } catch (error) {
    logger.error('offer.get.error', { error, offerId: id });
    next(error);
  }
}

/** Teklif listesini döner (paged/list). */
export const listOfferHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  logger.debug('offer.list.request', { query: req.query });
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const pageResult = await listOffer(query);
    const response = await builder.toCollectionModel(pageResult, query);
    logger.info('offer.list.success', { totalItems: (pageResult as any).totalItems });
    res.status(200).json(response);
  } catch (error) {
    logger.error('offer.list.error', { error });
    next(error);
  }
};

/** Teklifi kabul eder ve trade oluşturur. */
export async function acceptOfferHandler(req: AuthRequest, res: Response, next: NextFunction) {
  logger.debug('offer.accept.request', { params: req.params, userId: req.user?.uid });
  try {
    const { id } = req.params;
    const userId = req.user?.uid;
    if (!userId)
      throw new HttpError(401, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIALS);
    const result = await acceptOffer(id, userId);
    logger.info('offer.accept.success', { offerId: id, tradeId: result.id });
    res.status(201).json(result);
  } catch (error) {
    logger.error('offer.accept.error', { error, offerId: req.params?.id });
    next(error);
  }
}
