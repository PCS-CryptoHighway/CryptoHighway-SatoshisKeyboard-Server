import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library.js';
import { ErrorCode, HttpError } from '../core/types/error';
import logger from '../core/config/logger';

/** 404 not found hatası üretir. */
export function entityNotFound(entity = 'Entity', details?: Record<string, unknown>) {
  return new HttpError(404, `${entity} not found`, details, ErrorCode.ENTITY_NOT_FOUND);
}

/** 409 conflict (already exists) hatası üretir. */
export function entityAlreadyExists(entity = 'Entity', details?: Record<string, unknown>) {
  return new HttpError(409, `${entity} already exists`, details, ErrorCode.ENTITY_ALREADY_EXISTS);
}

/** 400 foreign key constraint ihlali hatası üretir. */
export function foreignKeyConstraintFailed(entity = 'Entity', details?: Record<string, unknown>) {
  return new HttpError(
    400,
    `Foreign key constraint failed for ${entity}`,
    details,
    ErrorCode.FOREIGN_KEY_CONSTRAINT_FAILED,
  );
}

/** 400 validation hatası üretir. */
export function validationError(message = 'Validation error', details?: Record<string, unknown>) {
  return new HttpError(400, message, details, ErrorCode.VALIDATION_ERROR);
}

/** 500 internal error üretir. */
export function internalError(details?: Record<string, unknown>) {
  return new HttpError(500, 'Internal server error', details, ErrorCode.INTERNAL_ERROR);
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
    // Log full Prisma error for debugging
    logger.error('prisma.error', {
      entity,
      code: error.code,
      message: error.message,
      meta: error.meta,
      clientVersion: error.clientVersion,
    });

    switch (error.code) {
      case 'P2002':
        return entityAlreadyExists(entity, { target: error.meta?.target });
      case 'P2003':
        return foreignKeyConstraintFailed(entity, {
          target: error.meta?.target,
          field_name: error.meta?.field_name,
          modelName: error.meta?.modelName,
        });
      case 'P2025':
        return entityNotFound(entity, { cause: error.meta?.cause });
      default:
        return internalError({ code: error.code, meta: error.meta });
    }
  }
  return internalError({ error });
}
