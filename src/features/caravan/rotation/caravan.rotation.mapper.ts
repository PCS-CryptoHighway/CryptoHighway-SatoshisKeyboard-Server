import { Prisma } from '@prisma/client';
import {
  CaravanRotationItemModel,
  CreateRotationCommand,
  RotationEntity,
  UpdateRotationCommand,
} from './caravan.rotation.types';

/** CreateRotationCommand -> RotationEntity dönüşümü. */
export const toEntity = (command: CreateRotationCommand): RotationEntity => {
  return {
    startsAt: new Date(command.startsAt),
    endsAt: new Date(command.endsAt),
    type: command.type,
  };
};

/** UpdateRotationCommand + mevcut entity -> güncellenmiş RotationEntity. */
export const toUpdate = (
  command: UpdateRotationCommand,
  entity: RotationEntity,
): RotationEntity => {
  return {
    id: command.id,
    type: command.type ?? entity.type,
    startsAt: command.startsAt ? new Date(command.startsAt) : entity.startsAt,
    endsAt: command.endsAt ? new Date(command.endsAt) : entity.endsAt,
  };
};

const rotationItemWithJoins = Prisma.validator<Prisma.CaravanRotationItemDefaultArgs>()({
  include: { Item: { include: { category: true } }, StoreProduct: true },
});
export type RotationItemWithJoins = Prisma.CaravanRotationItemGetPayload<
  typeof rotationItemWithJoins
>;

/** Join'li satırı dışa açık API modeline dönüştürür. */
export const toCaravanRotationItemModel = (r: RotationItemWithJoins): CaravanRotationItemModel => ({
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

// Liste mapper
export const toCaravanRotationItemModelList = (
  rows: RotationItemWithJoins[],
): CaravanRotationItemModel[] => rows.map(toCaravanRotationItemModel);
