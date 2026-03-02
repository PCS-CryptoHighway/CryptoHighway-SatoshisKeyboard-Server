"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sufficientBalanceRule = void 0;
const error_1 = require("../../core/types/error");
const rules_service_1 = require("../../core/services/rules.service");
const sufficientBalanceRule = async ({ amount, currentBalance, }) => {
    if (currentBalance === undefined) {
        return [true];
    }
    if (currentBalance.lt(amount)) {
        return [
            false,
            new error_1.HttpError(409, `Insufficient USD balance: have ${currentBalance.toString()}, need ${amount.toString()}`, undefined, 'INSUFFICIENT_USD'),
        ];
    }
    return [true];
};
exports.sufficientBalanceRule = sufficientBalanceRule;
rules_service_1.rulesService.register('wallet.withdraw', [exports.sufficientBalanceRule]);
//# sourceMappingURL=wallet.rule.js.map