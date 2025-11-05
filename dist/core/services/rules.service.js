"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.rulesService = void 0;
const logger_1 = __importDefault(require("../config/logger"));
/**
 * İş kuralları için basit kayıt ve yürütme servisi.
 * Aynı anahtar için kurallar yalnızca bir kez kaydedilebilir.
 */
class RulesService {
    registry = new Map();
    register(key, rules) {
        logger_1.default.debug('rules.register', { key, count: rules.length });
        if (this.registry.has(key)) {
            throw new Error(`Rules for "${key}" already registered.`);
        }
        this.registry.set(key, rules);
    }
    async runRules(key, ctx) {
        logger_1.default.debug('rules.run.start', { key });
        const rules = this.registry.get(key) || [];
        for (const rule of rules) {
            const [ok, error] = await rule(ctx);
            if (!ok)
                return [false, error];
        }
        logger_1.default.info('rules.run.success', { key, count: rules.length });
        return [true];
    }
}
exports.rulesService = new RulesService();
//# sourceMappingURL=rules.service.js.map