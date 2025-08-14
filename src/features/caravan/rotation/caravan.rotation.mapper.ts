import {
  CreateRotationCommand,
  RotationEntity,
  UpdateRotationCommand,
} from './caravan.rotation.types';

export const toEntity = (command: CreateRotationCommand): RotationEntity => {
  return {
    startsAt: new Date(command.startsAt),
    endsAt: new Date(command.endsAt),
    type: command.type,
  };
};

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
