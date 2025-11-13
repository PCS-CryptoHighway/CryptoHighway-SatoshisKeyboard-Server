import { SubscriptionStatus } from '@prisma/client';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import prisma from '../../core/config/db';
import { assignRole, removeRole } from '../role/role.service';

interface ApplePayload {
  notificationType: 'DID_RENEW' | 'EXPIRED' | 'DID_FAIL_TO_RENEW' | 'SUBSCRIBED';
  subtype?: string;
  data: {
    signedTransactionInfo: string;
    signedRenewalInfo: string;
  };
}

function parseAppleJwt(token: string) {
  const base64Url = token.split('.')[1];
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const jsonPayload = decodeURIComponent(
    atob(base64)
      .split('')
      .map(function (c) {
        return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
      })
      .join(''),
  );
  return JSON.parse(jsonPayload);
}

export const processAppleWebhook = async (body: { signedPayload: string }) => {
  try {
    const decodedPayload = parseAppleJwt(body.signedPayload);

    const transactionInfo = parseAppleJwt(decodedPayload.data.signedTransactionInfo);

    const { originalTransactionId, expiresDate } = transactionInfo;
    const newExpiresAt = new Date(expiresDate);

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

      case 'DID_CHANGE_RENEWAL_STATUS':
        const renewalInfo = parseAppleJwt(decodedPayload.data.signedRenewalInfo);
        const isAutoRenewOn = renewalInfo.autoRenewStatus === 1;
        await updateAutoRenewStatus(originalTransactionId, isAutoRenewOn);
        break;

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

export const processGoogleWebhook = async (body: any) => {
  try {
    const dataBuffer = Buffer.from(body.message.data, 'base64');
    const dataJson = JSON.parse(dataBuffer.toString('utf-8'));
    const { subscriptionNotification } = dataJson;
    if (!subscriptionNotification) return;

    const { notificationType } = subscriptionNotification;

    const purchaseDetails = {
      orderId: 'GPA.1234...',
      expiryTimeMillis: Date.now() + 86400000,
    };
    const originalTransactionId = purchaseDetails.orderId;
    const newExpiresAt = new Date(Number(purchaseDetails.expiryTimeMillis));

    switch (notificationType) {
      case 2:
      case 4:
        await updateSubscriptionStatus(
          originalTransactionId,
          SubscriptionStatus.ACTIVE,
          newExpiresAt,
          true,
        );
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
        break;

      case 12:
      case 13:
        await updateSubscriptionStatus(
          originalTransactionId,
          SubscriptionStatus.EXPIRED,
          newExpiresAt,
          false,
        );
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

  await prisma.$transaction(async tx => {
    await tx.userSubscription.update({
      where: { id: subscription.id },
      data: {
        status,
        expiresAt,
        isAutoRenewing: status === SubscriptionStatus.ACTIVE,
      },
    });

    const roleName = subscription.subscriptionPlan.roleToAssign.name;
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
  await prisma.userSubscription.update({
    where: { originalTransactionId },
    data: { isAutoRenewing },
  });
}
