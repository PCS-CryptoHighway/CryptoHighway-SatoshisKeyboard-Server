// src/app.ts
import './core/config/json';
import express from 'express';
import cors from 'cors';
import loggerMiddleware from './core/middlewares/logger';
import errorMiddleware from './core/middlewares/error';
import rateLimit from 'express-rate-limit';
import { authenticator } from './core/middlewares/auth';
import userRouter from './features/user/user.route';
import healthRouter from './features/health/health.routes';
import authRouter from './features/auth/auth.route';
import roleRouter from './features/role/role.route';
import permissionRouter from './features/permission/permission.route';
import categoryRouter from './features/category/category.route';
import gameRouter from './features/game/game.route';
import itemRouter from './features/item/item.route';
import configurationRouter from './features/configuration/configuration.route';
import caravanRouter from './features/caravan/caravan.route';
import caravanPublicRouter from './features/caravan/caravan.public.route';
import storeRouter from './features/store/item/store.item.route';
import offerRouter from './features/p2p/offer/offer.route';
import tradeRouter from './features/p2p/trade/trade.route';
import { setupSwagger } from './core/config/swagger';
import preRegistrationRouter from './features/pre-registration/pre-registration.route';
import { initEventConsumers } from './core/config/eventBus';
import walletRouter from './features/wallet/wallet.route';
import photonRouter from './features/photon/photon.route';
import friendRouter from './features/friend/friend.route';
import positionRouter from './features/leverage/position/position.route';
import orderRouter from './features/leverage/order/order.route';
import favoriteRouter from './features/leverage/favorite/favorite.route';
import leaderboardRouter from './features/leaderboard/leaderboard.route';
import signalRouter from './features/signal/signal.route';
import storeProductRouter from './features/store-product/store-product.route';
import purchaseRouter from './features/purchase/purchase.route';
import notificationRouter from './features/notification/notification.route';
import rewardRouter from './features/reward/reward.route';
import subscriptionRouter from './features/subscription/subscription.route';
import uiLogRouter from './features/ui-log/ui-log.route';
import uiLogPrivateRouter from './features/ui-log/ui-log.private.route';
import avatarRouter from './features/avatar/avatar.route';
import lfaRouter from './features/lfa/lfa.route';
import statisticsRouter from './features/statistics/statistics.route';
import statsPublicRouter from './features/statistics/statistics.public.route';
import { appInfoPublicRouter, appInfoProtectedRouter } from './features/app/app.route';
import { refundRouter } from './features/refund';
import marketplaceRouter from './features/marketplace/marketplace.route';
import botRouter from './features/bot/bot.route';
import refinementRouter from './features/refinement/refinement.route';
import showcaseRouter from './features/showcase/showcase.route';
import pnlRouter from './features/pnl/pnl.route';

const app = express();
app.set('trust proxy', 1);
initEventConsumers();
app.use(loggerMiddleware);
app.use(express.json());
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);

      const allowedOrigins = [
        'https://cryptohighway.app',
        'https://api.cryptohighway.app',
        'http://localhost:3000',
      ];

      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
  }),
);

setupSwagger(app);

app.use(rateLimit({ windowMs: 1 * 60 * 1000, max: process.env.NODE_ENV === 'test' ? 10000 : 300 }));

app.use('/health', healthRouter);
app.use('/auth', authRouter);
app.use('/pre-registrations', preRegistrationRouter);
app.use('/avatars', avatarRouter);
app.use('/logs', uiLogRouter);
app.use('/app-info', appInfoPublicRouter);

// Refund webhook - public (Google Pub/Sub)
app.use('/refund', refundRouter);

// Public stats endpoint - no auth required (early bird counter)
app.use('/stats', statsPublicRouter);

// Public routes (no auth) — AdMob SSV callback
app.use('/caravan', caravanPublicRouter);

app.use(authenticator);
app.use('/logs', uiLogPrivateRouter);
app.use('/users', userRouter);
app.use('/wallets', walletRouter);
app.use('/roles', roleRouter);
app.use('/permissions', permissionRouter);
app.use('/categories', categoryRouter);
app.use('/games', gameRouter);
app.use('/items', itemRouter);
app.use('/configurations', configurationRouter);
app.use('/caravan', caravanRouter);
app.use('/offers', offerRouter);
app.use('/trades', tradeRouter);
app.use('/store', storeRouter);
app.use('/marketplace', marketplaceRouter); // Marketplace V2 - Order Book Trading
app.use('/photon', photonRouter);
app.use('/friends', friendRouter);
app.use('/orders', orderRouter);
app.use('/positions', positionRouter);
app.use('/favorites', favoriteRouter);
app.use('/leaderboards', leaderboardRouter);
app.use('/signals', signalRouter);
app.use('/store-products', storeProductRouter);
app.use('/purchases', purchaseRouter);
app.use('/notifications', notificationRouter);
app.use('/subscriptions', subscriptionRouter);
app.use('/rewards', rewardRouter);
app.use('/lfa', lfaRouter);
app.use('/statistics', statisticsRouter);
app.use('/app-info', appInfoProtectedRouter);
app.use('/admin/bots', botRouter); // Admin bot management
app.use('/refinement', refinementRouter);
app.use('/showcase', showcaseRouter);
app.use('/pnl', pnlRouter);
app.use(errorMiddleware);

export default app;
