"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ResponseModelBuilder = void 0;
// response-model.ts
const logger_1 = __importDefault(require("../config/logger"));
/** ---------------------------------------------------------------
 *  Builder
 *  ---------------------------------------------------------------*/
/**
 * API yanıtlarını zenginleştirmek (includes) ve tutarlı hale getirmek için builder.
 * Controller katmanında veri ile ilişik ek varlıkları isteğe bağlı olarak birleştirir.
 */
class ResponseModelBuilder {
    includeFetchers;
    constructor(includeFetchers) {
        this.includeFetchers = includeFetchers;
    }
    resolveIncludeKeys(request) {
        const raw = request?.query?.includes;
        const requested = Array.isArray(raw) ? raw.map(String) : [];
        if (requested.length === 0)
            return [];
        const fetchers = this.includeFetchers;
        if (!fetchers)
            return [];
        const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
        // Sadece fetcher'ı olan anahtarları al
        const valid = requested.filter(k => hasOwn(fetchers, k));
        const invalid = requested.filter(k => !hasOwn(fetchers, k));
        if (invalid.length) {
            logger_1.default.warn('Some include keys have no fetchers; skipping.', { invalid });
        }
        return valid;
    }
    async mergeIncludesIntoData(base, includeKeys) {
        if (!includeKeys.length || !this.includeFetchers) {
            return base;
        }
        const result = { ...base };
        await Promise.all(includeKeys.map(async (key) => {
            try {
                const fetcher = this.includeFetchers[key];
                if (!fetcher)
                    return;
                if (Object.prototype.hasOwnProperty.call(result, key)) {
                    logger_1.default.warn('Include key already exists on base data; skipping override.', { key });
                    return;
                }
                const value = await fetcher(base);
                result[key] = value;
            }
            catch (err) {
                logger_1.default.error('Include fetch failed for key.', { key, error: err?.message });
            }
        }));
        return result;
    }
    /** Tekil varlık için yanıt modeli oluşturur. */
    async toModel(data, request) {
        const includeKeys = this.resolveIncludeKeys(request);
        const merged = await this.mergeIncludesIntoData(data, includeKeys);
        return {
            data: merged,
            includes: includeKeys.length ? includeKeys : undefined,
        };
    }
    /** Liste, sayfalı veya cursor tabanlı sonuçları uygun yanıt modeline dönüştürür. */
    async toCollectionModel(result, request) {
        // PageResult sezgisel kontrol
        if (typeof result.page === 'number' &&
            typeof result.size === 'number' &&
            typeof result.totalPages === 'number') {
            return this.toPageModel(result, request);
        }
        // CursorResult sezgisel kontrol
        if (result &&
            Object.prototype.hasOwnProperty.call(result, 'cursor') &&
            Object.prototype.hasOwnProperty.call(result, 'limit')) {
            return this.toCursorModel(result, request);
        }
        // Varsayılan: ListResult
        return this.toListModel(result, request);
    }
    /** Basit liste sonuçları için yanıt modeli. */
    async toListModel(result, request) {
        const includeKeys = this.resolveIncludeKeys(request);
        const mergedItems = await Promise.all(result.data.map(item => this.mergeIncludesIntoData(item, includeKeys)));
        const listModel = {
            data: mergedItems,
            totalItems: result.totalItems,
            includes: includeKeys.length ? includeKeys : undefined,
        };
        return listModel;
    }
    /** Sayfalı sonuçları için yanıt modeli. */
    async toPageModel(result, request) {
        const includeKeys = this.resolveIncludeKeys(request);
        const mergedItems = await Promise.all(result.data.map(item => this.mergeIncludesIntoData(item, includeKeys)));
        const pageModel = {
            data: mergedItems,
            page: result.page,
            size: result.size,
            totalItems: result.totalItems,
            totalPages: result.totalPages,
            hasNextPage: result.hasNextPage,
            hasPrevPage: result.hasPrevPage,
            includes: includeKeys.length ? includeKeys : undefined,
        };
        return pageModel;
    }
    /** Cursor tabanlı sonuçları için yanıt modeli. */
    async toCursorModel(result, request) {
        const includeKeys = this.resolveIncludeKeys(request);
        const mergedItems = await Promise.all(result.data.map(item => this.mergeIncludesIntoData(item, includeKeys)));
        const cursorModel = {
            data: mergedItems,
            cursor: result.cursor,
            limit: result.limit,
            includes: includeKeys.length ? includeKeys : undefined,
        };
        return cursorModel;
    }
}
exports.ResponseModelBuilder = ResponseModelBuilder;
//# sourceMappingURL=responseModel.js.map