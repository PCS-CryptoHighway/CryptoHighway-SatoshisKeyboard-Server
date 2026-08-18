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
    const { email, source } = preRegistrationRequestSchema.parse(req).body;
    // Dil zinciri: landing formu sayfanın dilini Accept-Language ile taşır
    // (resolveLocale → req.locale) → doğrulama maili aynı dilde gider.
    // Kanal zinciri (2026-08-18): landing `?ref=` / referrer host'unu gövdede
    // taşır → kayda yazılır → doğrulamada `PreRegistration`a geçer.
    await preRegistrationRequest(email, req.locale ?? 'en', source);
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
    const { email, token, lang } = preRegistrationVerifySchema.parse(req).query;
    const mailLang = lang ?? 'en';
    await preRegistrationVerify(email, token, mailLang);

    if (wantsJson) {
      res.status(200).send({ ok: true, message: 'Pre registration verified' });
      return;
    }
    // Landing dönüşü aynı dilde: WEB_HOME_URL '?verified=1' içerir → &lang eklenir.
    res.redirect(302, `${process.env.WEB_HOME_URL!}&lang=${mailLang}`);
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
