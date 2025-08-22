// src/app.ts
import express from 'express';
import loggerMiddleware from './core/middlewares/logger';
import errorMiddleware from './core/middlewares/error';
import rateLimit from 'express-rate-limit';
import { authenticator } from './core/middlewares/auth';
import userRouter from './features/user-me/user-me.routes';
import healthRouter from './features/health/health.routes';
import authRouter from './features/auth/auth.routes';
import roleRouter from './features/role/role.routes';
import permissionRouter from './features/permission/permission.routes';
import categoryRouter from './features/category/category.routes';
import gameRouter from './features/game/game.routes';
import itemRouter from './features/item/item.routes';
import walletRouter from './features/wallet/wallet.routes';
import configurationRouter from './features/configuration/configuration.route';
import caravanRouter from './features/caravan/caravan.route';
import offerRouter from './features/offer/offer.route';
import { setupSwagger } from './core/config/swagger';

const app = express();

app.use(loggerMiddleware);
app.use(express.json());

setupSwagger(app);

app.use(rateLimit({ windowMs: 1 * 60 * 1000, max: 100 }));

app.use('/health', healthRouter);
app.use('/auth', authRouter);

app.use(authenticator);
app.use('/users', userRouter);
app.use('/roles', roleRouter);
app.use('/permissions', permissionRouter);
app.use('/categories', categoryRouter);
app.use('/games', gameRouter);
app.use('/items', itemRouter);
app.use('/wallets', walletRouter);
app.use('/configurations', configurationRouter);
app.use('/caravan', caravanRouter);
app.use('/offers', offerRouter);
app.use(errorMiddleware);

export default app;
