"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.onlyOwnerCanCancelRule = exports.canCancelOnlyOpenRule = exports.amountBoundsRule = exports.limitOpenOffersPerUser = void 0;
const library_1 = require("@prisma/client/runtime/library");
const db_1 = __importDefault(require("../../core/config/db"));
const rules_service_1 = require("../../core/services/rules.service");
const error_1 = require("../../core/types/error");
const configuration_schema_1 = require("../configuration/configuration.schema");
const validate_1 = require("../../utils/validate");
const configuration_service_1 = require("../configuration/configuration.service");
const client_1 = require("@prisma/client");
const context_1 = require("../../core/config/context");
const loadOfferConfig = async () => {
    const { data } = await (0, configuration_service_1.getConfigurationByKey)('exchange.offer');
    return (0, validate_1.validate)(configuration_schema_1.exchangeOfferConfigSchema, data);
};
const limitOpenOffersPerUser = async ({ makerId }) => {
    const cfg = await loadOfferConfig();
    const openCount = await db_1.default.exchangeOffer.count({
        where: { makerId, status: client_1.OfferStatus.OPEN },
    });
    if (openCount >= cfg.maxOpenPerUser) {
        return [
            false,
            new error_1.HttpError(409, `Maximum number of open offers reached (${cfg.maxOpenPerUser}).`, undefined, error_1.ErrorCode.LIMIT_REACHED),
        ];
    }
    return [true];
};
exports.limitOpenOffersPerUser = limitOpenOffersPerUser;
const withinAmountBounds = (amount, bounds) => {
    if (!bounds)
        return true;
    if (typeof bounds.min === 'number' && amount.lt(new library_1.Decimal(bounds.min)))
        return false;
    if (typeof bounds.max === 'number' && amount.gt(new library_1.Decimal(bounds.max)))
        return false;
    return true;
};
const amountBoundsRule = async ({ fromCurrency, toCurrency, fromAmount, toAmount, }) => {
    if (fromAmount.lte(0) || toAmount.lte(0)) {
        return [
            false,
            new error_1.HttpError(400, 'Amounts must be positive', undefined, error_1.ErrorCode.VALIDATION_ERROR),
        ];
    }
    const cfg = await loadOfferConfig();
    const fromBounds = cfg.bounds?.[fromCurrency];
    const toBounds = cfg.bounds?.[toCurrency];
    if (!withinAmountBounds(fromAmount, fromBounds)) {
        const minTxt = typeof fromBounds?.min === 'number' ? `${fromBounds.min}` : undefined;
        const maxTxt = typeof fromBounds?.max === 'number' ? `${fromBounds.max}` : 'infinite';
        return [
            false,
            new error_1.HttpError(400, `From amount out of bounds for ${fromCurrency} (allowed: min ${minTxt ?? 0}${maxTxt ? `, max ${maxTxt}` : ''}).`, undefined, error_1.ErrorCode.VALIDATION_ERROR),
        ];
    }
    if (!withinAmountBounds(toAmount, toBounds)) {
        const minTxt = typeof toBounds?.min === 'number' ? `${toBounds.min}` : undefined;
        const maxTxt = typeof toBounds?.max === 'number' ? `${toBounds.max}` : 'infinite';
        return [
            false,
            new error_1.HttpError(400, `To amount out of bounds for ${toCurrency} (allowed: min ${minTxt ?? 0}${maxTxt ? `, max ${maxTxt}` : ''}).`, undefined, error_1.ErrorCode.VALIDATION_ERROR),
        ];
    }
    return [true];
};
exports.amountBoundsRule = amountBoundsRule;
const canCancelOnlyOpenRule = async ({ status }) => {
    if (status !== client_1.OfferStatus.OPEN)
        return [false, new error_1.HttpError(400, 'Only OPEN offers can be canceled')];
    return [true];
};
exports.canCancelOnlyOpenRule = canCancelOnlyOpenRule;
const onlyOwnerCanCancelRule = async ({ makerId, }) => {
    const actorId = (0, context_1.getSecureContext)()?.userId;
    if (!actorId || makerId !== actorId)
        return [false, new error_1.HttpError(403, 'Forbidden', undefined, error_1.ErrorCode.INVALID_CREDENTIAL)];
    return [true];
};
exports.onlyOwnerCanCancelRule = onlyOwnerCanCancelRule;
rules_service_1.rulesService.register('offer.create', [exports.limitOpenOffersPerUser, exports.amountBoundsRule]);
rules_service_1.rulesService.register('offer.delete', [exports.onlyOwnerCanCancelRule, exports.canCancelOnlyOpenRule]);
//# sourceMappingURL=offer.rule.js.map