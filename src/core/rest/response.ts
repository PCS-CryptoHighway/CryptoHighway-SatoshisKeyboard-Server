import { ListItemRequest, RequestModel } from '../types/schema';

export interface ResponseModel<T, IMap> {
  data: T;
  includes?: { [K in keyof IMap]?: IMap[K] };
}

export interface ResponseCollectionModel<T, I> {
  items: Array<ResponseModel<T, I>>;
}

export interface ListResponseModel<T, I> extends ResponseCollectionModel<T, I> {
  count: number;
}

export interface PageResponseModel<T, I> extends ResponseCollectionModel<T, I> {
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

type IncludeFetcher<T, IMap> = {
  [K in keyof IMap]: (data: T) => Promise<IMap[K]>;
};

export class ResponseModelBuilder<T, IMap extends Record<string, any> = {}> {
  constructor(private includeFetchers?: IncludeFetcher<T, IMap>) {}

  async toModel(data: T, request?: RequestModel): Promise<ResponseModel<T, IMap>> {
    const response: ResponseModel<T, IMap> = { data };
    const includes = request?.query.includes;

    if (includes?.length && this.includeFetchers) {
      response.includes = {} as any;
      await Promise.all(
        includes.map(async includeKey => {
          const fetcher = this.includeFetchers?.[includeKey as keyof IMap];
          if (fetcher) {
            response.includes![includeKey as keyof IMap] = await fetcher(data);
          }
        }),
      );
    }

    return response;
  }

  async toCollectionModel(
    items: T[],
    request: ListItemRequest,
  ): Promise<ResponseCollectionModel<T, IMap>> {
    return {
      items: await Promise.all(items.map(item => this.toModel(item, request))),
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
    const totalPages = Math.ceil(totalItems / size);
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
