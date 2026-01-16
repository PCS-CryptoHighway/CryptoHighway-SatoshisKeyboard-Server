import { AsyncLocalStorage } from 'async_hooks';

/**
 * Bot execution context for secure service calls
 * Mimics the auth middleware context without JWT
 */

interface BotContext {
  userId: string;
  roles: string[];
  isBot: true;
}

// Use Node's AsyncLocalStorage for context propagation
const botContextStorage = new AsyncLocalStorage<BotContext>();

/**
 * Run a function with bot context
 * This allows bot service calls to pass permission checks
 */
export async function runWithBotContext<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  const context: BotContext = {
    userId,
    roles: ['USER'],
    isBot: true,
  };

  return botContextStorage.run(context, fn);
}

/**
 * Get current bot context (if any)
 */
export function getBotContext(): BotContext | undefined {
  return botContextStorage.getStore();
}

/**
 * Check if we're running in bot context
 */
export function isBotContext(): boolean {
  return !!botContextStorage.getStore()?.isBot;
}
