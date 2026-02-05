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

export const getSubscriptionPlans = async () => {
  try {
    const subscriptionPlans = await prisma.subscriptionPlan.findMany({
      include: {
        storeProduct: {
          select: {
            id: true,
            googleProductId: true,
            appleProductId: true,
            internalId: true,
          },
        },
      },
    });

    // Frontend'in beklediği düz yapıya (flatten) çeviriyoruz
    return subscriptionPlans.map(plan => ({
      id: plan.id,
      name: plan.name,
      duration: plan.duration,
      tierLevel: plan.tierLevel,
      roleToAssignId: plan.roleToAssignId,
      storeProductId: plan.storeProductId, // Backend referansı için kalsın
      googleProductId: plan.storeProduct?.googleProductId ?? null,
      appleProductId: plan.storeProduct?.appleProductId ?? null,
    }));
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'SubscriptionPlan');
  }
};
