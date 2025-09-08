import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library.js';
import { HttpError } from '../core/types/error';

/** 404 not found hatası üretir. */
export function entityNotFound(entity = 'Entity', details?: Record<string, unknown>) {
  return new HttpError(404, `${entity} not found`, details);
}

/** 409 conflict (already exists) hatası üretir. */
export function entityAlreadyExists(entity = 'Entity', details?: Record<string, unknown>) {
  return new HttpError(409, `${entity} already exists`, details);
}

/** 400 foreign key constraint ihlali hatası üretir. */
export function foreignKeyConstraintFailed(entity = 'Entity', details?: Record<string, unknown>) {
  return new HttpError(400, `Foreign key constraint failed for ${entity}`, details);
}

/** 400 validation hatası üretir. */
export function validationError(message = 'Validation error', details?: Record<string, unknown>) {
  return new HttpError(400, message, details);
}

/** 500 internal error üretir. */
export function internalError(details?: Record<string, unknown>) {
  return new HttpError(500, 'Internal server error', details);
}

/**
 * Prisma hatalarını anlamlı HttpError türlerine dönüştürür.
 *
 * @param error Yakalanan hata
 * @param entity İşlem yapılan varlığın adı
 * @returns HttpError
 */
export function prismaProblems(error: any, entity = 'Entity') {
  if (error instanceof PrismaClientKnownRequestError) {
    switch (error.code) {
      case 'P2002':
        return entityAlreadyExists(entity, { target: error.meta?.target });
      case 'P2003':
        return foreignKeyConstraintFailed(entity, { target: error.meta?.target });
      case 'P2025':
        return entityNotFound(entity, { cause: error.meta?.cause });
      default:
        return internalError({ code: error.code, meta: error.meta });
    }
  }
  return internalError({ error });
}
