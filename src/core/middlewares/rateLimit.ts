import { Request, Response, NextFunction } from 'express';

interface RateLimitOptions {
  windowMs: number; // ör: 60_000 (1 dk)
  max: number; // ör: 100
}

type RateLimitStore = Map<string, { count: number; lastRequest: number }>;

export default function rateLimit(options: RateLimitOptions) {
  const store: RateLimitStore = new Map();

  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || 'unknown';
    const now = Date.now();

    const record = store.get(ip) || { count: 0, lastRequest: now };

    // Yeni pencere başladıysa sayaç sıfırla
    if (now - record.lastRequest > options.windowMs) {
      record.count = 0;
      record.lastRequest = now;
    }

    record.count += 1;
    store.set(ip, record);

    if (record.count > options.max) {
      res.status(429).json({
        status: 'error',
        message: `Too many requests, please try again later.`,
      });
    } else {
      next();
    }
  };
}
