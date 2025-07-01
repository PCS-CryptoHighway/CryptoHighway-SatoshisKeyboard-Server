// src/app.ts
import express from 'express';
import loggerMiddleware from './core/middlewares/logger';
import errorMiddleware from './core/middlewares/error';
import cors from 'cors';
import rateLimit from './core/middlewares/rateLimit';
import { HttpError } from './core/types/error';

const app = express();

app.use(loggerMiddleware);
app.use(cors());
app.use(express.json());
app.use(rateLimit({ windowMs: 60_000, max: 60 }));

app.get('/', (_req, _res) => {
  throw new HttpError(400, 'This is a test HttpError!');
});

app.use(errorMiddleware);

export default app;
