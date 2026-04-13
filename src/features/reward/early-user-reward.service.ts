import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { prismaProblems } from '../../utils/problems';
import { HttpError } from '../../core/types/error';
import { Decimal } from '@prisma/client/runtime/library';
import {
  getPreRegistrationCount,
  isPreRegisteredEmail,
} from '../pre-registration/pre-registration.service';
import { sendNotificationEvent } from '../notification/notification.queue';
import { NotificationTopic } from '@prisma/client';
import { addUserItemByCode } from '../user/item/user.item.service';

const EARLY_USER_TOTAL_SLOTS = 10_000;
const EARLY_USER_REWARD_GOLD = new Decimal('3000');
const EARLY_USER_REWARD_ITEMS = ['APS_MASTER', 'OMEGATSU_MASTER', 'FIRE_MASTER'];

export const tryGrantEarlyUserReward = async (userId: string) => {
  try {
    logger.debug('earlyUserReward.check.start', { userId });

    await prisma.$transaction(async tx => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { id: true, email: true },
      });
      if (!user?.email) {
        logger.warn('earlyUserReward.user_has_no_email', { userId });
        return;
      }
      const email = user.email.trim().toLowerCase();
      const existing = await tx.earlyUserReward.findUnique({
        where: { userId: user.id },
      });
      if (existing) {
        logger.info('earlyUserReward.already_granted', {
          userId: user.id,
          segment: existing.segment,
        });
        return;
      }
      const isPreReg = await isPreRegisteredEmail(email);
      const preRegTotal = await getPreRegistrationCount();
      const reservedPreRegSlots = Math.min(preRegTotal, EARLY_USER_TOTAL_SLOTS);
      const generalSlots = EARLY_USER_TOTAL_SLOTS - reservedPreRegSlots;
      const [preRegGrantedCount, generalGrantedCount] = await Promise.all([
        tx.earlyUserReward.count({ where: { segment: 'PREREG' } }),
        tx.earlyUserReward.count({ where: { segment: 'GENERAL' } }),
      ]);
      let segment: 'PREREG' | 'GENERAL' | null = null;
      if (isPreReg) {
        if (preRegGrantedCount < reservedPreRegSlots) {
          segment = 'PREREG';
        } else {
          logger.info('earlyUserReward.prereg_slots_exhausted', {
            userId: user.id,
            preRegTotal,
            reservedPreRegSlots,
            preRegGrantedCount,
          });
        }
      } else {
        if (generalGrantedCount < generalSlots) {
          segment = 'GENERAL';
        } else {
          logger.info('earlyUserReward.general_slots_exhausted', {
            userId: user.id,
            generalSlots,
            generalGrantedCount,
          });
        }
      }
      if (!segment) {
        logger.info('earlyUserReward.not_eligible', {
          userId: user.id,
          isPreReg,
          preRegTotal,
          reservedPreRegSlots,
          preRegGrantedCount,
          generalSlots,
          generalGrantedCount,
        });
        return;
      }
      await addUserItemByCode(tx, user.id, 'GOLD', EARLY_USER_REWARD_GOLD.toNumber());
      for (const itemCode of EARLY_USER_REWARD_ITEMS) {
        await addUserItemByCode(tx, user.id, itemCode, 1);
      }
      await tx.earlyUserReward.create({
        data: {
          userId: user.id,
          segment,
        },
      });
      logger.info('earlyUserReward.granted', {
        userId: user.id,
        segment,
        amount: EARLY_USER_REWARD_GOLD.toString(),
      });
      const playerNumber = preRegGrantedCount + generalGrantedCount + 1;
      await sendNotificationEvent({
        userId: user.id,
        topic: NotificationTopic.SYSTEM,
        templateKey: 'early_user_reward',
        data: {
          amountGold: EARLY_USER_REWARD_GOLD.toString(),
          playerNumber: playerNumber.toString(),
        },
      });
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'EarlyUserReward');
  }
};
