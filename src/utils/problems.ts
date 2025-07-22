import { Prisma } from '@prisma/client';
import { HttpError } from '../core/types/error';

export function entityNotFound(entity = 'Entity', details?: Record<string, unknown>) {
  return new HttpError(404, `${entity} not found`, details);
}

export function entityAlreadyExists(entity = 'Entity', details?: Record<string, unknown>) {
  return new HttpError(409, `${entity} already exists`, details);
}

export function foreignKeyConstraintFailed(entity = 'Entity', details?: Record<string, unknown>) {
  return new HttpError(400, `Foreign key constraint failed for ${entity}`, details);
}

export function validationError(message = 'Validation error', details?: Record<string, unknown>) {
  return new HttpError(400, message, details);
}

export function internalError(details?: Record<string, unknown>) {
  return new HttpError(500, 'Internal server error', details);
}

export function prismaProblems(error: any, entity = 'Entity') {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    switch (error.code) {
      case 'P2002': // Unique constraint failed
        return entityAlreadyExists(entity, { target: error.meta?.target });
      case 'P2003': // Foreign key constraint failed
        return foreignKeyConstraintFailed(entity, { target: error.meta?.target });
      case 'P2025': // Record not found
        return entityNotFound(entity, { cause: error.meta?.cause });
      default:
        return internalError({ code: error.code, meta: error.meta });
    }
  }
  return internalError({ error });
}
