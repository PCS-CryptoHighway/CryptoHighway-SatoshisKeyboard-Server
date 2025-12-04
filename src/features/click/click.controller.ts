import { AuthRequest } from '../../core/types/request';
import { NextFunction, Response } from 'express';
import { click } from './click.service';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';

export const clickHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  click(req.user!.uid).catch(error => next(error));
  res.status(202).json({ message: 'Clicked' });
};
