import { setSecureContext, getSecureContext, SecurityContext } from '../../core/config/context';

/**
 * Bot execution context for secure service calls
 * Uses the main SecurityContext system so permission checks pass
 */

/**
 * Run a function with bot context
 * This allows bot service calls to pass permission checks
 */
export async function runWithBotContext<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  const context: SecurityContext = {
    userId,
    roles: ['USER'], // Bots have USER role
    permissions: [
      'marketplace/CREATE_ORDER',
      'marketplace/OWN_CANCEL_ORDER',
      'marketplace/OWN_READ_ORDERS',
    ],
  };

  return setSecureContext(context, fn);
}

/**
 * Check if we're running in bot context
 */
export function isBotContext(): boolean {
  const ctx = getSecureContext();
  // Bot context has USER role but no real auth behind it
  return !!ctx && ctx.roles.includes('USER');
}
