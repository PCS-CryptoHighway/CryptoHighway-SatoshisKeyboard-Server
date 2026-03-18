import { CaravanItemStatus } from '@prisma/client';

export const resolveCaravanItemStatus = ({
  startsAt,
  endsAt,
  now = new Date(),
  forcedStatus,
}: {
  startsAt: Date;
  endsAt: Date;
  now?: Date;
  forcedStatus?: CaravanItemStatus;
}): CaravanItemStatus => {
  if (forcedStatus === CaravanItemStatus.CANCELED) {
    return CaravanItemStatus.CANCELED;
  }

  if (endsAt.getTime() <= now.getTime()) {
    return CaravanItemStatus.ENDED;
  }

  if (startsAt.getTime() <= now.getTime() && endsAt.getTime() > now.getTime()) {
    return CaravanItemStatus.ACTIVE;
  }

  return CaravanItemStatus.SCHEDULED;
};
