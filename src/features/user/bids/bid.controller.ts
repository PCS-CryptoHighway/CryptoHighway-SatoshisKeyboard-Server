import { NextFunction } from 'express';
import { AuthRequest } from '../../../core/types/request';
import { Response } from 'express';
import { ResponseModelBuilder } from '../../../core/rest/responseModel';
import { StoreItemBidView } from './bid.types';
import { listItemRequestSchema } from '../../../core/types/schema';
import { listBid } from './bid.service';

const builder = new ResponseModelBuilder<StoreItemBidView>();
export const listBidHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const { id: userId } = req.params;
    const result = await listBid(userId, query);
    const model = await builder.toCollectionModel(result, query);
    res.status(200).json(model);
  } catch (error) {
    next(error);
  }
};
