// response-model.ts
import logger from '../config/logger';
import { ListItemRequest, RequestModel } from '../types/schema';
import { ListResult, PageResult, CursorResult, Result } from './result';

export type IncludeFetcher<T, IMap> = {
  [K in keyof IMap]: (data: T) => Promise<IMap[K]>;
};

type WithIncludes<T, IMap> = T & Partial<{ [K in keyof IMap]: IMap[K] }>;

export interface SingleResponseModel<T, IMap> {
  data: WithIncludes<T, IMap>;
  includes?: (keyof IMap)[];
}

export interface ResponseCollectionModel<T, IMap> {
  data: Array<WithIncludes<T, IMap>>;
  includes?: (keyof IMap)[];
}

export interface ListResponseModel<T, IMap> extends ResponseCollectionModel<T, IMap> {
  totalItems: number;
}

export interface PageResponseModel<T, IMap> extends ResponseCollectionModel<T, IMap> {
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface CursorResponseModel<T, IMap, C> extends ResponseCollectionModel<T, IMap> {
  cursor: C;
  limit: number;
}

/** ---------------------------------------------------------------
 *  Builder
 *  ---------------------------------------------------------------*/
/**
 * API yanıtlarını zenginleştirmek (includes) ve tutarlı hale getirmek için builder.
 * Controller katmanında veri ile ilişik ek varlıkları isteğe bağlı olarak birleştirir.
 */
export class ResponseModelBuilder<
  T extends Record<string, any>,
  IMap extends Record<string, any> = {},
> {
  constructor(private includeFetchers?: IncludeFetcher<T, IMap>) {}

  private resolveIncludeKeys(request?: RequestModel | ListItemRequest): (keyof IMap)[] {
    const raw = (request as any)?.query?.includes;
    const requested: string[] = Array.isArray(raw) ? raw.map(String) : [];
    if (requested.length === 0) return [];

    const fetchers = this.includeFetchers;
    if (!fetchers) return [];

    const hasOwn = (obj: object, key: PropertyKey) =>
      Object.prototype.hasOwnProperty.call(obj, key);

    // Sadece fetcher'ı olan anahtarları al
    const valid = requested.filter(k => hasOwn(fetchers, k)) as (keyof IMap)[];
    const invalid = requested.filter(k => !hasOwn(fetchers, k));

    if (invalid.length) {
      logger.warn('Some include keys have no fetchers; skipping.', { invalid });
    }
    return valid;
  }

  private async mergeIncludesIntoData(
    base: T,
    includeKeys: (keyof IMap)[],
  ): Promise<WithIncludes<T, IMap>> {
    if (!includeKeys.length || !this.includeFetchers) {
      return base as WithIncludes<T, IMap>;
    }

    const result = { ...(base as any) } as WithIncludes<T, IMap>;

    await Promise.all(
      includeKeys.map(async key => {
        try {
          const fetcher = this.includeFetchers![key];
          if (!fetcher) return;

          if (Object.prototype.hasOwnProperty.call(result, key as string)) {
            logger.warn('Include key already exists on base data; skipping override.', { key });
            return;
          }

          const value = await fetcher(base);
          (result as any)[key as string] = value;
        } catch (err: any) {
          logger.error('Include fetch failed for key.', { key, error: err?.message });
        }
      }),
    );

    return result;
  }

  /** Tekil varlık için yanıt modeli oluşturur. */
  async toModel(data: T, request?: RequestModel): Promise<SingleResponseModel<T, IMap>> {
    const includeKeys = this.resolveIncludeKeys(request);
    const merged = await this.mergeIncludesIntoData(data, includeKeys);

    return {
      data: merged,
      includes: includeKeys.length ? includeKeys : undefined,
    };
  }

  /** Liste, sayfalı veya cursor tabanlı sonuçları uygun yanıt modeline dönüştürür. */
  async toCollectionModel(
    result: ListResult<T> | PageResult<T> | CursorResult<T, any>,
    request: ListItemRequest,
  ): Promise<
    ListResponseModel<T, IMap> | PageResponseModel<T, IMap> | CursorResponseModel<T, IMap, any>
  > {
    // PageResult sezgisel kontrol
    if (
      typeof (result as any).page === 'number' &&
      typeof (result as any).size === 'number' &&
      typeof (result as any).totalPages === 'number'
    ) {
      return this.toPageModel(result as PageResult<T>, request);
    }
    // CursorResult sezgisel kontrol
    if (
      (result as any) &&
      Object.prototype.hasOwnProperty.call(result as any, 'cursor') &&
      Object.prototype.hasOwnProperty.call(result as any, 'limit')
    ) {
      return this.toCursorModel<any>(result as CursorResult<T, any>, request);
    }
    // Varsayılan: ListResult
    return this.toListModel(result as ListResult<T>, request);
  }

  /** Basit liste sonuçları için yanıt modeli. */
  async toListModel(
    result: ListResult<T>,
    request: ListItemRequest,
  ): Promise<ListResponseModel<T, IMap>> {
    const includeKeys = this.resolveIncludeKeys(request);

    const mergedItems = await Promise.all(
      result.data.map(item => this.mergeIncludesIntoData(item, includeKeys)),
    );

    const listModel: ListResponseModel<T, IMap> = {
      data: mergedItems,
      totalItems: result.totalItems,
      includes: includeKeys.length ? includeKeys : undefined,
    };

    return listModel;
  }

  /** Sayfalı sonuçları için yanıt modeli. */
  async toPageModel(
    result: PageResult<T>,
    request: ListItemRequest,
  ): Promise<PageResponseModel<T, IMap>> {
    const includeKeys = this.resolveIncludeKeys(request);

    const mergedItems = await Promise.all(
      result.data.map(item => this.mergeIncludesIntoData(item, includeKeys)),
    );

    const pageModel: PageResponseModel<T, IMap> = {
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
  async toCursorModel<C>(
    result: CursorResult<T, C>,
    request: ListItemRequest,
  ): Promise<CursorResponseModel<T, IMap, C>> {
    const includeKeys = this.resolveIncludeKeys(request);

    const mergedItems = await Promise.all(
      result.data.map(item => this.mergeIncludesIntoData(item, includeKeys)),
    );

    const cursorModel: CursorResponseModel<T, IMap, C> = {
      data: mergedItems,
      cursor: result.cursor,
      limit: result.limit,
      includes: includeKeys.length ? includeKeys : undefined,
    };

    return cursorModel;
  }
}
