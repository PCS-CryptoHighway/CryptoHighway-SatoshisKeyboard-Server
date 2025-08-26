/**
 * Çekirdek sonuç modeli. Koleksiyon döndüren işlemler için temel sözleşme.
 */
export interface Result<T> {
  data: T[];
}

/** Sayfalı sonuç sözleşmesi. */
export interface PageResult<T> extends Result<T> {
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

/** Basit liste sonuç sözleşmesi. */
export interface ListResult<T> extends Result<T> {
  totalItems: number;
}

/** Cursor tabanlı sonuç sözleşmesi. */
export interface CursorResult<T, C> extends Result<T> {
  cursor: C;
  limit: number;
}
