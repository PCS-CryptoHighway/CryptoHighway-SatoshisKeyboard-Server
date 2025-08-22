import { Decimal } from '@prisma/client/runtime/library';
import { CreateOfferCommand, OfferEntity } from './offer.types';

export const toEntity = (command: CreateOfferCommand): OfferEntity => {
  return {
    ...command,
    fromAmount: new Decimal(command.fromAmount),
    toAmount: new Decimal(command.toAmount),
    status: 'OPEN',
  };
};
