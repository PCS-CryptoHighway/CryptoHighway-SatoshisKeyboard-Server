import prisma from '../../../core/config/db';
import { HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import { validate } from '../../../utils/validate';
import { createSubscriptionPlanCommandSchema } from './subscription.plan.schema';

export const createSubscriptionPlan = async (data: unknown) => {
  try {
    const parsed = validate(createSubscriptionPlanCommandSchema, data);
    const subscriptionPlan = await prisma.subscriptionPlan.create({
      data: {
        ...parsed,
      },
    });
    return subscriptionPlan;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'SubscriptionPlan');
  }
};
