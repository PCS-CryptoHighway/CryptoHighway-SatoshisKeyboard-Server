// src/features/pre-registration/pre-registration.controller.ts
import { NextFunction, Request, Response } from 'express';
import {
  getPreRegistrations,
  preRegistrationRequest,
  preRegistrationVerify,
} from './pre-registration.service';
import {
  preRegistrationRequestSchema,
  preRegistrationVerifySchema,
} from './pre-registration.schema';
import { listItemRequestSchema } from '../../core/types/schema';
import logger from '../../core/config/logger';

export async function preRegistrationRequestHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { email } = preRegistrationRequestSchema.parse(req).body;
    await preRegistrationRequest(email);
    res.status(202).send({ ok: true, message: 'Pre registration request sent' });
  } catch (error) {
    next(error);
  }
}

export async function preRegistrationVerifyHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const wantsJson =
    (req.query as any)?.format === 'json' || req.accepts(['html', 'json']) === 'json';

  try {
    const { email, token } = preRegistrationVerifySchema.parse(req).query;
    await preRegistrationVerify(email, token);

    if (wantsJson) {
      res.status(200).send({ ok: true, message: 'Pre registration verified' });
      return;
    }
    res.redirect(302, process.env.WEB_HOME_URL!);
    return;
  } catch (error: any) {
    if (wantsJson) {
      const code = error?.statusCode ?? 400;
      res.status(code).send({ ok: false, message: error?.message ?? 'Verification failed' });
      return;
    }
    res.redirect(302, process.env.WEB_HOME_URL!);
    return;
  }
}

export async function getPreRegistrationsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await getPreRegistrations(query);
    res.status(200).send(result);
  } catch (error) {
    next(error);
  }
}
