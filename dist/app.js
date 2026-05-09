"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// src/app.ts
require("./core/config/json");
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const logger_1 = __importDefault(require("./core/middlewares/logger"));
const error_1 = __importDefault(require("./core/middlewares/error"));
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const auth_1 = require("./core/middlewares/auth");
const user_route_1 = __importDefault(require("./features/user/user.route"));
const health_routes_1 = __importDefault(require("./features/health/health.routes"));
const auth_route_1 = __importDefault(require("./features/auth/auth.route"));
const category_route_1 = __importDefault(require("./features/category/category.route"));
const game_route_1 = __importDefault(require("./features/game/game.route"));
const item_route_1 = __importDefault(require("./features/item/item.route"));
const configuration_route_1 = __importDefault(require("./features/configuration/configuration.route"));
const caravan_route_1 = __importDefault(require("./features/caravan/caravan.route"));
const caravan_public_route_1 = __importDefault(require("./features/caravan/caravan.public.route"));
const store_item_route_1 = __importDefault(require("./features/store/item/store.item.route"));
const offer_route_1 = __importDefault(require("./features/p2p/offer/offer.route"));
const trade_route_1 = __importDefault(require("./features/p2p/trade/trade.route"));
const swagger_1 = require("./core/config/swagger");
const pre_registration_route_1 = __importDefault(require("./features/pre-registration/pre-registration.route"));
const eventBus_1 = require("./core/config/eventBus");
const memoryCore_route_1 = __importDefault(require("./features/memoryCore/memoryCore.route"));
const photon_route_1 = __importDefault(require("./features/photon/photon.route"));
const market_route_1 = __importDefault(require("./features/market/market.route"));
const friend_route_1 = __importDefault(require("./features/friend/friend.route"));
const activeMission_route_1 = __importDefault(require("./features/leverage/activeMission/activeMission.route"));
const deployment_route_1 = __importDefault(require("./features/leverage/deployment/deployment.route"));
const favorite_route_1 = __importDefault(require("./features/leverage/favorite/favorite.route"));
const leaderboard_route_1 = __importDefault(require("./features/leaderboard/leaderboard.route"));
const mission_route_1 = __importDefault(require("./features/mission/mission.route"));
const store_product_route_1 = __importDefault(require("./features/store-product/store-product.route"));
const purchase_route_1 = __importDefault(require("./features/purchase/purchase.route"));
const notification_route_1 = __importDefault(require("./features/notification/notification.route"));
const reward_route_1 = __importDefault(require("./features/reward/reward.route"));
const subscription_route_1 = __importDefault(require("./features/subscription/subscription.route"));
const ui_log_route_1 = __importDefault(require("./features/ui-log/ui-log.route"));
const ui_log_private_route_1 = __importDefault(require("./features/ui-log/ui-log.private.route"));
const avatar_route_1 = __importDefault(require("./features/avatar/avatar.route"));
const lfa_route_1 = __importDefault(require("./features/lfa/lfa.route"));
const statistics_route_1 = __importDefault(require("./features/statistics/statistics.route"));
const statistics_public_route_1 = __importDefault(require("./features/statistics/statistics.public.route"));
const app_route_1 = require("./features/app/app.route");
const disclaimer_route_1 = __importDefault(require("./features/app/disclaimer.route"));
const refund_1 = require("./features/refund");
const marketplace_route_1 = __importDefault(require("./features/marketplace/marketplace.route"));
const refinement_route_1 = __importDefault(require("./features/refinement/refinement.route"));
const showcase_route_1 = __importDefault(require("./features/showcase/showcase.route"));
const p1xelScore_route_1 = __importDefault(require("./features/p1xelScore/p1xelScore.route"));
const bigint_interceptor_1 = require("./core/middlewares/bigint-interceptor");
const apple_route_1 = __importDefault(require("./features/v3-apple/apple.route"));
const tycoon_route_1 = __importDefault(require("./features/v3-tycoon/tycoon.route"));
const badge_route_1 = __importDefault(require("./features/v3-badge/badge.route"));
const exchange_route_1 = __importDefault(require("./features/v3-exchange/exchange.route"));
const prompt_route_1 = __importDefault(require("./features/v3-prompt/prompt.route"));
const daily_challenge_route_1 = __importDefault(require("./features/daily-challenge/daily-challenge.route"));
const daily_challenge_admin_route_1 = __importDefault(require("./features/daily-challenge/daily-challenge.admin.route"));
const app = (0, express_1.default)();
app.set('trust proxy', 1);
// LFA-only launch: trading endpoint'leri (deployment/activeMission/P&L/marketplace/exchange) mount edilmez.
// Post-launch re-enable için env LFA_ONLY_LAUNCH=false (veya unset).
const LFA_ONLY_LAUNCH = process.env.LFA_ONLY_LAUNCH === 'true';
if (LFA_ONLY_LAUNCH) {
    // eslint-disable-next-line no-console
    console.info('[boot] LFA_ONLY_LAUNCH=true — trading endpoints disabled');
}
(0, eventBus_1.initEventConsumers)();
app.use(logger_1.default);
app.use(express_1.default.json());
app.use(bigint_interceptor_1.bigIntInterceptor);
app.use((0, cors_1.default)({
    origin: (origin, callback) => {
        if (!origin)
            return callback(null, true);
        const allowedOrigins = [
            'https://cryptohighway.app',
            'https://api.cryptohighway.app',
            'http://localhost:3000',
        ];
        if (allowedOrigins.includes(origin)) {
            return callback(null, true);
        }
        return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
}));
(0, swagger_1.setupSwagger)(app);
app.use((0, express_rate_limit_1.default)({ windowMs: 1 * 60 * 1000, max: process.env.NODE_ENV === 'test' ? 10000 : 300 }));
app.use('/health', health_routes_1.default);
app.use('/market', market_route_1.default);
app.use('/auth', auth_route_1.default);
app.use('/pre-registrations', pre_registration_route_1.default);
app.use('/avatars', avatar_route_1.default);
app.use('/logs', ui_log_route_1.default);
app.use('/app-info', app_route_1.appInfoPublicRouter);
app.use('/app-disclaimer', disclaimer_route_1.default);
// Refund webhook - public (Google Pub/Sub)
app.use('/refund', refund_1.refundRouter);
// Public stats endpoint - no auth required (early bird counter)
app.use('/stats', statistics_public_route_1.default);
// Public routes (no auth) — AdMob SSV callback
app.use('/caravan', caravan_public_route_1.default);
// 2026-05-05 — Daily challenge admin (web only, header secret auth).
// authenticator'dan ÖNCE mount edilir: Firebase user-auth İSTEMEZ; sadece
// X-Admin-Secret header. iOS app bu route'lara erişmez.
app.use('/admin', daily_challenge_admin_route_1.default);
app.use(auth_1.authenticator);
app.use('/logs', ui_log_private_route_1.default);
app.use('/users', user_route_1.default);
app.use('/memory-cores', memoryCore_route_1.default);
app.use('/categories', category_route_1.default);
app.use('/games', game_route_1.default);
app.use('/items', item_route_1.default);
app.use('/configurations', configuration_route_1.default);
app.use('/caravan', caravan_route_1.default);
// P2P currency exchange (PCS/USD/USDT + ONCHAIN_IN) — LFA-only launch'ta gate.
// Kod latent kalır; post-launch Gold Auction House'a dönüştürülür (plan §16.1).
if (!LFA_ONLY_LAUNCH) {
    app.use('/offers', offer_route_1.default);
    app.use('/trades', trade_route_1.default);
}
app.use('/store', store_item_route_1.default);
app.use('/photon', photon_route_1.default);
app.use('/friends', friend_route_1.default);
// Marketplace — pair-based item trading (BUY/SELL, Apple-compliant terminology
// per Plan §7.2 separation; ATTACK/REINFORCE leak is in `features/leverage`,
// NOT here). Mounted ALWAYS-ON because Item Terminal tab depends on
// /marketplace/pairs to let users list/buy/sell their virtual items —
// gating it makes the entire Terminal item flow dead. User explicit ask:
// "terminalde item satisa koymak istiyorum".
app.use('/marketplace', marketplace_route_1.default);
// Plan §60 PASS 15 (2026-04-27) — Pro tab AKTİF (iOS showProTab=true PASS 5).
// Trading route'ları her zaman mount: iOS Pro tab user pozisyon açtığında
// `/processing-queue` POST atar; eski `LFA_ONLY_LAUNCH` gate 404 üretiyordu
// ("🔴 createOrder FAILED: server status 404 Cannot POST /processing-queue").
// Plan §57 PASS 1 sanitize + z.preprocess Apple-safe terminology zaten landed,
// Plan §60.4 SideFormatter UI display tarafında unified — backend her form'u
// (ATTACK/REINFORCE legacy + LONG/SHORT yeni) accept eder.
app.use('/processing-queue', deployment_route_1.default);
app.use('/active-intel', activeMission_route_1.default);
app.use('/favorites', favorite_route_1.default);
app.use('/leaderboards', leaderboard_route_1.default);
app.use('/intel', mission_route_1.default);
app.use('/store-products', store_product_route_1.default);
app.use('/purchases', purchase_route_1.default);
app.use('/notifications', notification_route_1.default);
app.use('/subscriptions', subscription_route_1.default);
app.use('/rewards', reward_route_1.default);
app.use('/lfa', lfa_route_1.default);
app.use('/statistics', statistics_route_1.default);
app.use('/app-info', app_route_1.appInfoProtectedRouter);
app.use('/refinement', refinement_route_1.default);
app.use('/showcase', showcase_route_1.default);
// Plan §60 PASS 15 — Pro tab AKTİF. PnL stats endpoint always-on.
app.use('/pcs', p1xelScore_route_1.default);
app.use('/pnl', p1xelScore_route_1.default); // iOS compatibility alias
// V3 modules
app.use('/v3/apple', apple_route_1.default);
app.use('/v3/tycoon', tycoon_route_1.default);
app.use('/v3/badges', badge_route_1.default);
if (!LFA_ONLY_LAUNCH) {
    app.use('/v3/exchange', exchange_route_1.default);
}
app.use('/v3/prompts', prompt_route_1.default);
// Daily LFA Challenge — Plan §16.3. Always-on (LFA-only launch'ta da
// aktif çünkü read-only modifier endpoint'i, gameplay-additive).
app.use('/daily-challenge', daily_challenge_route_1.default);
app.use(error_1.default);
exports.default = app;
//# sourceMappingURL=app.js.map