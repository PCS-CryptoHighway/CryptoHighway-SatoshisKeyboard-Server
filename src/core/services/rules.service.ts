import { HttpError } from '../types/error';

export type BusinessRuleResult = [true] | [false, HttpError];
export type BusinessRule<T> = (ctx: T) => Promise<BusinessRuleResult> | BusinessRuleResult;

/**
 * İş kuralları için basit kayıt ve yürütme servisi.
 * Aynı anahtar için kurallar yalnızca bir kez kaydedilebilir.
 */
class RulesService {
  private registry = new Map<string, BusinessRule<any>[]>();

  register<T>(key: string, rules: BusinessRule<T>[]) {
    if (this.registry.has(key)) {
      throw new Error(`Rules for "${key}" already registered.`);
    }
    this.registry.set(key, rules);
  }

  async runRules<T>(key: string, ctx: T) {
    const rules = this.registry.get(key) || [];
    for (const rule of rules) {
      const [ok, error] = await rule(ctx);
      if (!ok) return [false, error];
    }
    return [true];
  }
}

export const rulesService = new RulesService();
