import { SubscriptionDuration } from '@prisma/client';
import z from 'zod';

export const createSubscriptionPlanRequestSchema = z.object({
  body: z.object({
    name: z.string().min(1, 'Name is required'),
    storeProductId: z.string().min(1, 'Store product is required'),
    duration: z.nativeEnum(SubscriptionDuration),
    roleToAssignId: z.string().min(1, 'Role to assign is required'),
    tierLevel: z.number().min(1, 'Tier level is required'),
  }),
});

export const createSubscriptionPlanCommandSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  storeProductId: z.string().min(1, 'Store product is required'),
  duration: z.nativeEnum(SubscriptionDuration),
  roleToAssignId: z.string().min(1, 'Role to assign is required'),
  tierLevel: z.number().min(1, 'Tier level is required'),
});
