// src/core/context.ts
import { AsyncLocalStorage } from 'async_hooks';

export interface SecurityContext {
  userId: string;
  roles: string[];
  permissions: string[];
}

const als = new AsyncLocalStorage<SecurityContext>();

export function setSecureContext(ctx: SecurityContext, fn: () => Promise<any>) {
  return als.run(ctx, fn);
}

export function getSecureContext(): SecurityContext | undefined {
  return als.getStore();
}
