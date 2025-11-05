"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCategoryItems = exports.listCategory = exports.getCategory = exports.deleteCategory = exports.updateCategory = exports.createCategory = void 0;
const db_1 = __importDefault(require("../../core/config/db"));
const validate_1 = require("../../utils/validate");
const category_schema_1 = require("./category.schema");
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const logger_1 = __importDefault(require("../../core/config/logger"));
const permission_service_1 = require("../../core/services/permission.service");
/** Kategori oluşturma use-case'i. */
const createCategory = async (data) => {
    try {
        (0, permission_service_1.ensurePermission)('category/CREATE', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('category.create.start', { name: data.name });
        (0, validate_1.validate)(category_schema_1.createCategoryCommandSchema, data);
        const result = await db_1.default.category.create({
            data,
        });
        logger_1.default.info('category.create.success', { categoryId: result.id });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Category');
    }
};
exports.createCategory = createCategory;
/** Kategori güncelleme use-case'i. */
const updateCategory = async (data) => {
    try {
        (0, permission_service_1.ensurePermission)('category/UPDATE', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('category.update.start', { id: data.id });
        (0, validate_1.validate)(category_schema_1.updateCategoryCommandSchema, data);
        const result = await db_1.default.category.update({
            where: { id: data.id },
            data,
        });
        logger_1.default.info('category.update.success', { categoryId: result.id });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Category');
    }
};
exports.updateCategory = updateCategory;
/** Kategori silme use-case'i. */
const deleteCategory = async (id) => {
    try {
        (0, permission_service_1.ensurePermission)('category/DELETE', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('category.delete.start', { id });
        const result = await db_1.default.category.delete({
            where: { id },
        });
        logger_1.default.info('category.delete.success', { categoryId: result.id });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Category');
    }
};
exports.deleteCategory = deleteCategory;
/** Tekil kategori sorgusu. */
const getCategory = async (id) => {
    try {
        (0, permission_service_1.ensurePermission)('category/READ', { allowRoles: ['ADMIN', 'USER'] });
        logger_1.default.debug('category.get.start', { id });
        const result = await db_1.default.category.findUnique({
            where: { id },
        });
        if (!result)
            throw new error_1.HttpError(404, `Category with id: ${id} is not found`);
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Category');
    }
};
exports.getCategory = getCategory;
/**
 * Kategori listeleme.
 * - `page` ve `size` sağlanırsa sayfalı sonuç döner, aksi halde basit liste.
 */
const listCategory = async (req) => {
    const { search, query, page, size, sort } = req.query;
    try {
        (0, permission_service_1.ensurePermission)('category/QUERY', { allowRoles: ['ADMIN', 'USER'] });
        logger_1.default.debug('category.list.start', { search, query, page, size, sort });
        const isPaged = page !== undefined && size !== undefined;
        const [items, totalItems] = await Promise.all([
            db_1.default.category.findMany({
                ...(isPaged ? { skip: (page - 1) * size, take: size } : {}),
            }),
            db_1.default.category.count(),
        ]);
        if (isPaged) {
            const safeSize = Math.max(size, 1);
            const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
            const pageResult = {
                data: items,
                page: page,
                size: safeSize,
                totalItems,
                totalPages,
                hasNextPage: page < totalPages,
                hasPrevPage: page > 1,
            };
            return pageResult;
        }
        const listResult = {
            data: items,
            totalItems,
        };
        logger_1.default.info('category.list.success', { count: items.length, totalItems });
        return listResult;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Category');
    }
};
exports.listCategory = listCategory;
/** Kategoriye bağlı item'lar. */
const getCategoryItems = async (id) => {
    try {
        (0, permission_service_1.ensurePermission)('category/GET_ITEMS', { allowRoles: ['ADMIN', 'USER'] });
        logger_1.default.debug('category.items.start', { id });
        const items = await db_1.default.item.findMany({
            where: { categoryId: id },
        });
        logger_1.default.info('category.items.success', { id, count: items.length });
        return items;
    }
    catch (error) {
        throw (0, problems_1.prismaProblems)(error, 'CategoryItems');
    }
};
exports.getCategoryItems = getCategoryItems;
//# sourceMappingURL=category.service.js.map