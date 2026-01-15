"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.entityNotFound = entityNotFound;
exports.entityAlreadyExists = entityAlreadyExists;
exports.foreignKeyConstraintFailed = foreignKeyConstraintFailed;
exports.validationError = validationError;
exports.internalError = internalError;
exports.prismaProblems = prismaProblems;
const library_js_1 = require("@prisma/client/runtime/library.js");
const error_1 = require("../core/types/error");
const logger_1 = __importDefault(require("../core/config/logger"));
/** 404 not found hatası üretir. */
function entityNotFound(entity = 'Entity', details) {
    return new error_1.HttpError(404, `${entity} not found`, details, error_1.ErrorCode.ENTITY_NOT_FOUND);
}
/** 409 conflict (already exists) hatası üretir. */
function entityAlreadyExists(entity = 'Entity', details) {
    return new error_1.HttpError(409, `${entity} already exists`, details, error_1.ErrorCode.ENTITY_ALREADY_EXISTS);
}
/** 400 foreign key constraint ihlali hatası üretir. */
function foreignKeyConstraintFailed(entity = 'Entity', details) {
    return new error_1.HttpError(400, `Foreign key constraint failed for ${entity}`, details, error_1.ErrorCode.FOREIGN_KEY_CONSTRAINT_FAILED);
}
/** 400 validation hatası üretir. */
function validationError(message = 'Validation error', details) {
    return new error_1.HttpError(400, message, details, error_1.ErrorCode.VALIDATION_ERROR);
}
/** 500 internal error üretir. */
function internalError(details) {
    return new error_1.HttpError(500, 'Internal server error', details, error_1.ErrorCode.INTERNAL_ERROR);
}
/**
 * Prisma hatalarını anlamlı HttpError türlerine dönüştürür.
 *
 * @param error Yakalanan hata
 * @param entity İşlem yapılan varlığın adı
 * @returns HttpError
 */
function prismaProblems(error, entity = 'Entity') {
    if (error instanceof library_js_1.PrismaClientKnownRequestError) {
        // Log full Prisma error for debugging
        logger_1.default.error('prisma.error', {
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
//# sourceMappingURL=problems.js.map