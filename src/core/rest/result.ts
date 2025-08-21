export interface Result<T> {
  data: T[];
}

export interface PageResult<T> extends Result<T> {
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface ListResult<T> extends Result<T> {
  totalItems: number;
}

export interface CursorResult<T, C> extends Result<T> {
  cursor: C;
  limit: number;
}
