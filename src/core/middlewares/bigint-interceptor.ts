import { Request, Response, NextFunction } from 'express';

/**
 * Converts all Prisma Decimal and JS BigInt values to strings
 * in JSON responses. Prevents iOS app crashes from BigInt
 * serialization (App Store Guideline 2.1).
 */
function serializeSafe(obj: any): any {
  if (obj === null || obj === undefined) return obj;

  if (typeof obj === 'bigint') return obj.toString();

  if (typeof obj === 'object' && typeof obj.toFixed === 'function' && typeof obj.toNumber === 'function') {
    return obj.toString();
  }

  if (obj instanceof Date) return obj.toISOString();

  if (Array.isArray(obj)) return obj.map(serializeSafe);

  if (typeof obj === 'object') {
    const result: Record<string, any> = {};
    for (const [key, value] of Object.entries(obj)) {
      result[key] = serializeSafe(value);
    }
    return result;
  }

  return obj;
}

export const bigIntInterceptor = (_req: Request, res: Response, next: NextFunction) => {
  const originalJson = res.json.bind(res);

  res.json = (body: any) => {
    return originalJson(serializeSafe(body));
  };

  next();
};
