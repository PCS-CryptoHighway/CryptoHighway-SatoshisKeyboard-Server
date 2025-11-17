import { SubscriptionStatus, PaymentProvider } from '@prisma/client';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import prisma from '../../core/config/db';
import { assignRole, removeRole } from '../role/role.service';
import storeProviderService from '../store-provider';

// ---------- APPLE TYPES & HELPERS ----------

type AppleNotificationPayload = {
  notificationType: string;
  data: {
    signedTransactionInfo: string;
    signedRenewalInfo?: string;
  };
};

type AppleTransactionInfo = {
  originalTransactionId: string;
  expiresDate?: string | number;
};

type AppleRenewalInfo = {
  autoRenewStatus: number; // 1 = on, 0 = off
};

function parseAppleJwt<T = any>(token: string): T {
  const parts = token.split('.');
  if (parts.length < 2) throw new Error('Invalid JWT');

  const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
  const jsonPayload = Buffer.from(base64, 'base64').toString('utf8');

  return JSON.parse(jsonPayload) as T;
}

// ---------- APPLE WEBHOOK ----------

export const processAppleWebhook = async (body: { signedPayload: string }) => {
  try {
    const decodedPayload = parseAppleJwt<AppleNotificationPayload>(body.signedPayload);

    const transactionInfo = parseAppleJwt<AppleTransactionInfo>(
      decodedPayload.data.signedTransactionInfo,
    );

    const { originalTransactionId, expiresDate } = transactionInfo;

    const newExpiresAt = expiresDate ? new Date(Number(expiresDate)) : new Date();

    switch (decodedPayload.notificationType) {
      case 'DID_RENEW':
      case 'SUBSCRIBED':
        await updateSubscriptionStatus(
          originalTransactionId,
          SubscriptionStatus.ACTIVE,
          newExpiresAt,
          true,
        );
        break;

      case 'DID_CHANGE_RENEWAL_STATUS': {
        const renewalInfo = parseAppleJwt<AppleRenewalInfo>(decodedPayload.data.signedRenewalInfo!);
        const isAutoRenewOn = renewalInfo.autoRenewStatus === 1;
        await updateAutoRenewStatus(originalTransactionId, isAutoRenewOn);
        break;
      }

      case 'EXPIRED':
      case 'DID_FAIL_TO_RENEW':
        await updateSubscriptionStatus(
          originalTransactionId,
          SubscriptionStatus.EXPIRED,
          newExpiresAt,
          false,
        );
        break;

      case 'REVOKE':
        await updateSubscriptionStatus(
          originalTransactionId,
          SubscriptionStatus.CANCELED,
          new Date(),
          false,
        );
        break;
    }

    return { success: true };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'WebhookApple');
  }
};

// ---------- GOOGLE WEBHOOK (GERÇEK PLAY API ENTEGRE) ----------

type GooglePubSubBody = {
  message: {
    data: string; // base64
    messageId?: string;
    publishTime?: string;
  };
  subscription?: string;
};

type GoogleSubscriptionNotification = {
  version: string;
  packageName: string;
  eventTimeMillis: string;
  subscriptionNotification?: {
    version: string;
    notificationType: number;
    purchaseToken: string;
    subscriptionId: string;
  };
};

export const processGoogleWebhook = async (body: GooglePubSubBody) => {
  try {
    const dataBuffer = Buffer.from(body.message.data, 'base64');
    const dataJson = JSON.parse(dataBuffer.toString('utf-8')) as GoogleSubscriptionNotification;

    const { subscriptionNotification } = dataJson;
    if (!subscriptionNotification) return;

    const { notificationType, purchaseToken, subscriptionId } = subscriptionNotification;

    const subDetails = await storeProviderService.getSubscriptionDetails(
      PaymentProvider.GOOGLE,
      purchaseToken,
      subscriptionId,
    );

    if (!subDetails) {
      return;
    }

    const originalTransactionId = subDetails.orderId || purchaseToken;
    const newExpiresAt = new Date(subDetails.expiryTimeMillis);
    const isAutoRenewing = subDetails.autoRenewing;

    switch (notificationType) {
      case 2:
      case 4:
        await updateSubscriptionStatus(
          originalTransactionId,
          SubscriptionStatus.ACTIVE,
          newExpiresAt,
          true,
        );
        await updateAutoRenewStatus(originalTransactionId, isAutoRenewing);
        break;

      case 3:
        await updateAutoRenewStatus(originalTransactionId, false);
        break;

      case 5:
      case 6:
        await updateSubscriptionStatus(
          originalTransactionId,
          SubscriptionStatus.PAST_DUE,
          newExpiresAt,
          false,
        );
        await updateAutoRenewStatus(originalTransactionId, isAutoRenewing);
        break;

      case 12:
      case 13:
        await updateSubscriptionStatus(
          originalTransactionId,
          SubscriptionStatus.EXPIRED,
          newExpiresAt,
          false,
        );
        await updateAutoRenewStatus(originalTransactionId, isAutoRenewing);
        break;

      default:
        break;
    }

    return { success: true };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'WebhookGoogle');
  }
};

async function updateSubscriptionStatus(
  originalTransactionId: string,
  status: SubscriptionStatus,
  expiresAt: Date,
  grantRole: boolean,
) {
  const subscription = await prisma.userSubscription.findUnique({
    where: { originalTransactionId },
    include: {
      subscriptionPlan: {
        include: {
          roleToAssign: true,
        },
      },
    },
  });

  if (!subscription) return;

  if (!subscription.subscriptionPlan.roleToAssign) {
    await prisma.userSubscription.update({
      where: { id: subscription.id },
      data: {
        status,
        expiresAt,
      },
    });
    return;
  }

  await prisma.$transaction(async tx => {
    await tx.userSubscription.update({
      where: { id: subscription.id },
      data: {
        status,
        expiresAt,
        isAutoRenewing: subscription.isAutoRenewing,
      },
    });

    const roleName = subscription.subscriptionPlan.roleToAssign!.name;
    const userId = subscription.userId;

    if (grantRole) {
      await assignRole(
        {
          userId,
          roleName,
          assignedBy: 'SYSTEM',
        },
        tx,
      );
    } else {
      await removeRole(
        {
          userId,
          roleName,
        },
        tx,
      );
    }
  });
}

async function updateAutoRenewStatus(originalTransactionId: string, isAutoRenewing: boolean) {
  await prisma.userSubscription.updateMany({
    where: { originalTransactionId },
    data: { isAutoRenewing },
  });
}
