import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import { Request } from 'express';
import { createAppInfo, updateAppInfo, getAppInfoByPlatform } from './app.service';
import { Platform } from '@prisma/client';

/** AppInfo oluşturur. */
export const createAppInfoHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { platform, minVersion, currentVersion } = req.body;
    const result = await createAppInfo({ platform, minVersion, currentVersion });
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
};

/** AppInfo günceller. */
export const updateAppInfoHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { platform } = req.params;
    const { minVersion, currentVersion } = req.body;
    const result = await updateAppInfo({
      platform: platform as Platform,
      minVersion,
      currentVersion,
    });
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

/** Platforma göre AppInfo getirir (Public). */
export const getAppInfoByPlatformHandler = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { platform } = req.params;
    const result = await getAppInfoByPlatform(platform as Platform);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};
