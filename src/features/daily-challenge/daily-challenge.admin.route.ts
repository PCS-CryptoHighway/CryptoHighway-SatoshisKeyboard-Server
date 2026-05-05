import { Router } from 'express';
import { setDailyMarketOfferHandler } from './daily-challenge.controller';

/**
 * 2026-05-05 — Admin route file (Apple compliance + ban-proofing).
 *
 * Critical: bu router GLOBAL `app.use(authenticator)`'dan ÖNCE mount edilir
 * (src/app.ts, public-routes bölümünde). User Firebase ID token İSTEMİYORUZ
 * çünkü hiçbir uygulama hesabı admin değil. Doğrulama TAMAMEN
 * `X-Admin-Secret` header üzerinden, controller içinde, env var
 * ADMIN_API_SECRET ile yapılır.
 *
 * iOS app bu endpoint'e ASLA istek atmaz; sadece web admin panel.
 */
const router = Router();

router.post('/daily-market-offer', setDailyMarketOfferHandler);

export default router;
