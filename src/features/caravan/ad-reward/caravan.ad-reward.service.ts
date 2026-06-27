import { MemoryCoreTransactionType } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { createVerify } from 'crypto';
import axios from 'axios';
import prisma from '../../../core/config/db';
import { depositFunds } from '../../memoryCore/memoryCore.service';
import logger from '../../../core/config/logger';
import { HttpError, ErrorCode } from '../../../core/types/error';

// NOTE: Despite the `_USD` suffix, this is an IN-GAME currency amount (virtual
// P1X / balance units credited via depositFunds), NOT real-world US dollars.
// No real money is ever paid out. The name is kept for backward compatibility.
export const AD_REWARD_USD = new Decimal('1000');

// Cache Google public keys for 1 hour.
let keyCache: { keys: Record<string, string>; fetchedAt: number } | null = null;
const KEY_CACHE_TTL_MS = 60 * 60 * 1000;
const ADMOB_KEYS_URL = 'https://www.gstatic.com/admob/reward/verifier-keys.json';

async function getAdMobPublicKey(keyId: string): Promise<string> {
  const now = Date.now();
  if (!keyCache || now - keyCache.fetchedAt > KEY_CACHE_TTL_MS) {
    const { data } = await axios.get<{ keys: Array<{ keyId: number; pem: string }> }>(
      ADMOB_KEYS_URL,
    );
    const keys: Record<string, string> = {};
    for (const k of data.keys) {
      keys[String(k.keyId)] = k.pem;
    }
    keyCache = { keys, fetchedAt: now };
    logger.debug('caravan.ad-reward.keys-refreshed');
  }

  const pem = keyCache.keys[keyId];
  if (!pem) {
    throw new HttpError(400, 'Unknown key_id', undefined, ErrorCode.VALIDATION_ERROR);
  }

  return pem;
}

export type SsvQuery = {
  ad_network?: string;
  ad_unit?: string;
  custom_data?: string;
  reward_amount?: string;
  reward_item?: string;
  timestamp?: string;
  transaction_id?: string;
  user_id?: string;
  key_id: string;
  signature: string;
};

export function extractSignedMessage(rawQuery: string): string {
  const signatureMarker = '&signature=';
  const signatureIndex = rawQuery.indexOf(signatureMarker);

  if (signatureIndex >= 0) {
    return rawQuery.slice(0, signatureIndex);
  }

  return rawQuery.startsWith('signature=') ? '' : rawQuery;
}

function decodeBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const paddingLength = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(`${normalized}${'='.repeat(paddingLength)}`, 'base64');
}

/**
 * AdMob signs the portion of the query string before the `signature` parameter.
 * `signature` and `key_id` are not part of the signed payload.
 */
export async function verifySsvSignature(
  rawQuery: string,
  keyId: string,
  signature: string,
): Promise<void> {
  const message = extractSignedMessage(rawQuery);
  const pem = await getAdMobPublicKey(keyId);

  const verify = createVerify('SHA256');
  verify.update(message);
  verify.end();

  // AdMob provides a base64url-encoded DER ECDSA signature.
  const sigBuffer = decodeBase64Url(signature);
  const isValid = verify.verify({ key: pem, dsaEncoding: 'der' }, sigBuffer);

  if (!isValid) {
    throw new HttpError(400, 'Invalid SSV signature', undefined, ErrorCode.UNAUTHORIZED_REQUEST);
  }
}

export async function processAdReward(query: SsvQuery): Promise<void> {
  const { transaction_id, custom_data, reward_amount } = query;

  if (!transaction_id) {
    throw new HttpError(400, 'Missing transaction_id', undefined, ErrorCode.VALIDATION_ERROR);
  }

  const userId = custom_data;
  if (!userId) {
    throw new HttpError(
      400,
      'Missing user id in custom_data',
      undefined,
      ErrorCode.VALIDATION_ERROR,
    );
  }

  const existing = await prisma.memoryCoreTransaction.findFirst({
    where: {
      referenceId: transaction_id,
      referenceType: 'AD_REWARD',
    },
  });

  if (existing) {
    logger.warn('caravan.ad-reward.duplicate', { transaction_id, userId });
    return;
  }

  // GÜVENLİK (audit HIGH): reward_amount client/SSV-callback'ten gelir ve cap'siz idi →
  // (özellikle ALLOW_INSECURE_ADMOB_SSV modunda) sınırsız P1X mint açığı. Sunucu-tanımlı
  // AD_REWARD_USD ile tavanla + pozitiflik guard.
  const requestedReward = reward_amount ? new Decimal(reward_amount) : AD_REWARD_USD;
  const amount = requestedReward.gt(AD_REWARD_USD) ? AD_REWARD_USD : requestedReward;
  if (amount.lte(0)) {
    logger.warn('caravan.ad-reward.nonpositive', { transaction_id, userId, reward_amount });
    return;
  }

  await prisma.$transaction(async tx => {
    await depositFunds(
      tx,
      { userId, amount, source: 'BALANCE' },
      {
        type: MemoryCoreTransactionType.REWARD,
        referenceId: transaction_id,
        referenceType: 'AD_REWARD',
        description: `Rewarded ad: ${transaction_id}`,
      },
    );
  });

  logger.info('caravan.ad-reward.success', {
    userId,
    amount: amount.toString(),
    transaction_id,
  });
}
