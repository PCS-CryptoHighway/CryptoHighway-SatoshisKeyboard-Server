import { getConfigurationByKey } from '../../configuration/configuration.service';
import { CaravanRotationConfiguration } from '../../configuration/configuration.types';
import { addExactDaysUtc, setUtcHour } from './caravan.rotation.utils';
import { CreateRotationCommand } from './caravan.rotation.types';

type CreateRotationCommandProps = {
  type: 'DAILY' | 'WEEKLY';
  startsAt: string;
};

export async function toCreateCommand(props: CreateRotationCommandProps) {
  const { data } = await getConfigurationByKey('caravan.rotation');
  const rotationConfig = data as CaravanRotationConfiguration;
  const { startHour, durationDays } = rotationConfig[props.type];

  const startsAtDate: Date = setUtcHour(props.startsAt, startHour);
  const endsAtDate: Date = addExactDaysUtc(startsAtDate, durationDays);

  const createCommand: CreateRotationCommand = {
    type: props.type,
    startsAt: startsAtDate.toISOString(),
    endsAt: endsAtDate.toISOString(),
  };

  return createCommand;
}
