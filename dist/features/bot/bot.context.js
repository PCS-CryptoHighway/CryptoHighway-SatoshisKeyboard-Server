"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runWithBotContext = runWithBotContext;
exports.isBotContext = isBotContext;
const context_1 = require("../../core/config/context");
/**
 * Bot execution context for secure service calls
 * Uses the main SecurityContext system so permission checks pass
 */
/**
 * Run a function with bot context
 * This allows bot service calls to pass permission checks
 */
async function runWithBotContext(userId, fn) {
    const context = {
        userId,
        roles: ['USER'], // Bots have USER role
        permissions: [
            'marketplace/CREATE_ORDER',
            'marketplace/OWN_CANCEL_ORDER',
            'marketplace/OWN_READ_ORDERS',
        ],
    };
    return (0, context_1.setSecureContext)(context, fn);
}
/**
 * Check if we're running in bot context
 */
function isBotContext() {
    const ctx = (0, context_1.getSecureContext)();
    // Bot context has USER role but no real auth behind it
    return !!ctx && ctx.roles.includes('USER');
}
//# sourceMappingURL=bot.context.js.map