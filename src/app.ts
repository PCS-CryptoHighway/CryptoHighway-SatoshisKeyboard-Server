// src/app.ts
import express from 'express';
import loggerMiddleware from './core/middlewares/logger';
import errorMiddleware from './core/middlewares/error';
import rateLimit from 'express-rate-limit';
import { authenticator } from './core/middlewares/auth';

import health from './features/health/health.routes';

const app = express();

app.use(loggerMiddleware);
app.use(express.json());
app.use(rateLimit({ windowMs: 1 * 60 * 1000, max: 100 }));

app.use('/health', health);

app.use(authenticator);

app.use(errorMiddleware);

export default app;
