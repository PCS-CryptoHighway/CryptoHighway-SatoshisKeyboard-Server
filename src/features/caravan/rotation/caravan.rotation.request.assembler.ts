import { getConfigurationByKey } from '../../configuration/configuration.service';
import { CaravanRotationConfiguration } from '../../configuration/configuration.types';
import { addExactDaysUtc, dateOnlyToUtcAtHour } from './caravan.rotation.utils';
import { CreateRotationCommand, UpdateRotationCommand } from './caravan.rotation.types';

type CreateRotationCommandProps = {
  type: 'DAILY' | 'WEEKLY';
  startsAt: string;
};

export async function toCreateCommand(props: CreateRotationCommandProps) {
  const { data } = await getConfigurationByKey('caravan.rotation');
  const rotationConfig = data as CaravanRotationConfiguration;
  const { startHour, durationDays } = rotationConfig[props.type];

  const startsAt = dateOnlyToUtcAtHour(props.startsAt, startHour);

  const endsAt = addExactDaysUtc(startsAt, durationDays);
  const createCommand: CreateRotationCommand = {
    type: props.type,
    startsAt,
    endsAt,
  };
  return createCommand;
}
