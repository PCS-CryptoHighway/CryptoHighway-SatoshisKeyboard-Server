"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toCaravanRotationItemModelList = exports.toCaravanRotationItemModel = exports.toUpdate = exports.toEntity = void 0;
const client_1 = require("@prisma/client");
/** CreateRotationCommand -> RotationEntity dönüşümü. */
const toEntity = (command) => {
    return {
        startsAt: new Date(command.startsAt),
        endsAt: new Date(command.endsAt),
        type: command.type,
    };
};
exports.toEntity = toEntity;
/** UpdateRotationCommand + mevcut entity -> güncellenmiş RotationEntity. */
const toUpdate = (command, entity) => {
    return {
        id: command.id,
        type: command.type ?? entity.type,
        startsAt: command.startsAt ? new Date(command.startsAt) : entity.startsAt,
        endsAt: command.endsAt ? new Date(command.endsAt) : entity.endsAt,
    };
};
exports.toUpdate = toUpdate;
const rotationItemWithJoins = client_1.Prisma.validator()({
    include: { Item: { include: { category: true } }, StoreProduct: true },
});
/** Join'li satırı dışa açık API modeline dönüştürür. */
const toCaravanRotationItemModel = (r) => ({
    id: r.id,
    itemId: r.itemId,
    name: r.Item?.name ?? '',
    imageUrl: r.Item?.imageUrl ?? '',
    itemCode: r.Item?.itemCode ?? '',
    description: r.Item?.description ?? '',
    categoryId: r.Item?.categoryId ?? '',
    category: r.Item?.category?.name ?? '',
    stock: r.stock != null ? String(r.stock) : '',
    fiatAmount: r.StoreProduct?.fiatAmount != null ? String(r.StoreProduct.fiatAmount) : '',
    fiatCurrency: r.StoreProduct?.fiatCurrency ?? '',
    googleProductId: r.StoreProduct?.googleProductId ?? '',
    appleProductId: r.StoreProduct?.appleProductId ?? '',
});
exports.toCaravanRotationItemModel = toCaravanRotationItemModel;
// Liste mapper
const toCaravanRotationItemModelList = (rows) => rows.map(exports.toCaravanRotationItemModel);
exports.toCaravanRotationItemModelList = toCaravanRotationItemModelList;
//# sourceMappingURL=caravan.rotation.mapper.js.map