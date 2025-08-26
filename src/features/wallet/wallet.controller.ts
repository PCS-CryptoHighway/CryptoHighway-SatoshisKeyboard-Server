import { NextFunction, Response } from 'express';
import { CreateWalletCommand, UpdateWalletCommand } from './wallet.types';
import { createWallet, deleteWallet, getWallet, listWallet, updateWallet } from './wallet.service';
import { listItemRequestSchema, requestSchema } from '../../core/types/schema';
import { ResponseModelBuilder } from '../../core/rest/responseModel';
import { Wallet } from '@prisma/client';
import { AuthRequest } from '../../core/types/request';
import { walletIncludeFetchers, WalletIncludeMap } from './wallet.fetchers';

const builder = new ResponseModelBuilder<Wallet, WalletIncludeMap>(walletIncludeFetchers);

// TODO: Cüzdanı başka hesaba taşıma özelliği eklenecek

/** Cüzdan oluşturur. */
export const createWalletHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const body = req.body;
  const command: CreateWalletCommand = {
    ...body,
    usdBalance: 0,
    pcsBalance: 0,
    userId: req.user?.uid,
  };

  try {
    const result = await createWallet(command);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

/** Cüzdan günceller. */
export const updateWalletHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const { id } = req.params;
  const body = req.body;
  const command: UpdateWalletCommand = { ...body, id };

  try {
    const result = await updateWallet(command);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

/** Cüzdan siler. */
export const deleteWalletHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const { id } = req.params;

  try {
    await deleteWallet(id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

/** Tekil cüzdan getirir. Includes destekler. */
export const getWalletHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const { id } = req.params;

  const query = requestSchema.parse({ query: req.query });

  try {
    const result = await getWallet(id);
    const model = await builder.toModel(result, query);
    res.status(200).json(model);
  } catch (error) {
    next(error);
  }
};

/** Cüzdan listesini sayfalı veya basit liste olarak döner. */
export const listWalletHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const query = listItemRequestSchema.parse({ query: req.query });
  try {
    const pageResult = await listWallet(query);
    const model = await builder.toCollectionModel(pageResult, query);
    res.status(200).json(model);
  } catch (error) {
    next(error);
  }
};
