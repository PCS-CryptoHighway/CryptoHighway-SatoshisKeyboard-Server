// response-model.ts
import logger from '../config/logger';
import { ListItemRequest, RequestModel } from '../types/schema';

export type IncludeFetcher<T, IMap> = {
  [K in keyof IMap]: (data: T) => Promise<IMap[K]>;
};

// ✅ Ortak yardımcı tip
type WithIncludes<T, IMap> = T & Partial<{ [K in keyof IMap]: IMap[K] }>;

export interface SingleResponseModel<T, IMap> {
  data: WithIncludes<T, IMap>;
  includes?: (keyof IMap)[];
}

export interface ResponseCollectionModel<T, IMap> {
  items: Array<WithIncludes<T, IMap>>;
  includes?: (keyof IMap)[];
}

export interface ListResponseModel<T, IMap> extends ResponseCollectionModel<T, IMap> {
  count: number;
}

export interface PageResponseModel<T, IMap> extends ResponseCollectionModel<T, IMap> {
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

/** ---------------------------------------------------------------
 *  Builder
 *  ---------------------------------------------------------------*/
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

    // predicate kullanmıyoruz; closure-safe ve basit cast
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
      // ✅ erken dönüşte explicit cast
      return base as WithIncludes<T, IMap>;
    }

    // ✅ literal -> kesişim tipe explicit cast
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

  async toModel(data: T, request?: RequestModel): Promise<SingleResponseModel<T, IMap>> {
    const includeKeys = this.resolveIncludeKeys(request);
    const merged = await this.mergeIncludesIntoData(data, includeKeys);

    return {
      data: merged,
      includes: includeKeys.length ? includeKeys : undefined,
    };
  }

  async toCollectionModel(
    items: T[],
    request: ListItemRequest,
  ): Promise<ResponseCollectionModel<T, IMap>> {
    const includeKeys = this.resolveIncludeKeys(request);

    const mergedItems = await Promise.all(
      items.map(item => this.mergeIncludesIntoData(item, includeKeys)),
    );

    return {
      items: mergedItems,
      includes: includeKeys.length ? includeKeys : undefined,
    };
  }

  async toListModel(
    items: T[],
    request: ListItemRequest,
    count: number,
  ): Promise<ListResponseModel<T, IMap>> {
    const collection = await this.toCollectionModel(items, request);
    return {
      ...collection,
      count,
    };
  }

  async toPageModel(
    items: T[],
    request: ListItemRequest,
    page: number,
    size: number,
    totalItems: number,
  ): Promise<PageResponseModel<T, IMap>> {
    const collection = await this.toCollectionModel(items, request);
    const totalPages = Math.max(1, Math.ceil(totalItems / Math.max(size, 1)));

    return {
      ...collection,
      page,
      size,
      totalItems,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    };
  }
}
