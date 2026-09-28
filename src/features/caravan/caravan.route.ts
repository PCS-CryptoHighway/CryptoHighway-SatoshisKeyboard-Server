import { Router } from 'express';
import itemRouter from './item/caravan.item.route';
import topUpRouter from './topup/caravan.topup.route';
import { adRewardStatusHandler } from './ad-reward/caravan.ad-reward.controller';
import officialRouter from './official/caravan-official.route';

const router = Router();

/**
 * Caravan Routes (authenticated)
 * GET/POST/PUT/DELETE /items  -> Item işlemleri
 * GET/POST/PUT/DELETE /topups -> TopUp işlemleri
 *
 * NOT: /ad-reward/callback public route'dadır (caravan.public.route.ts)
 * çünkü Google AdMob SSV callback auth header içermez.
 */
router.use('/items', itemRouter);
router.use('/topups', topUpRouter);
// CARAVAN · OFFICIAL — sistemin resmi mağazası (h.50): sabit Gold fiyatı,
// eşleşme motoruna girmez. `caravan_trader` + saatlik stok işi söküldü.
router.use('/official', officialRouter);

/**
 * GET /caravan/ad-reward/status — reklam rayının kart sözleşmesi (BLOKER-3).
 * Callback'in AKSİNE bu uç AUTHENTICATED: oyuncunun kendi cap'i, kalan hakkı
 * ve abone-bastırma durumu kişiye özeldir.
 */
router.get('/ad-reward/status', adRewardStatusHandler);

export default router;
