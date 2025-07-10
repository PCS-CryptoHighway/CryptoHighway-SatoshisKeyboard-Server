// src/app.ts
import express from 'express';
import loggerMiddleware from './core/middlewares/logger';
import errorMiddleware from './core/middlewares/error';
import rateLimit from 'express-rate-limit';
import { authenticator } from './core/middlewares/auth';
import userRouter from './features/user-me/user-me.routes';
import healthRouter from './features/health/health.routes';
import authRouter from './features/auth/auth.routes';
import { setupSwagger } from './core/config/swagger';

const app = express();

app.use(loggerMiddleware);
app.use(express.json());

setupSwagger(app);

app.use(rateLimit({ windowMs: 1 * 60 * 1000, max: 100 }));

app.use('/health', healthRouter);
app.use('/auth', authRouter);

app.use(authenticator);
app.use('/users/me', userRouter);

app.use(errorMiddleware);

export default app;
