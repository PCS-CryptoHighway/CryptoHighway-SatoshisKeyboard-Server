import { WalletTransactionType } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { createVerify } from 'crypto';
import axios from 'axios';
import prisma from '../../../core/config/db';
import { depositFunds } from '../../wallet/wallet.service';
import logger from '../../../core/config/logger';
import { HttpError, ErrorCode } from '../../../core/types/error';

export const AD_REWARD_USD = new Decimal('1000');

// Google'ın public key'lerini cache'le (1 saat TTL)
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
  if (!pem) throw new HttpError(400, 'Unknown key_id', undefined, ErrorCode.VALIDATION_ERROR);
  return pem;
}

export type SsvQuery = {
  ad_network?: string;
  ad_unit?: string;
  custom_data?: string; // userId buraya gelecek
  reward_amount?: string;
  reward_item?: string;
  timestamp?: string;
  transaction_id?: string;
  user_id?: string;
  key_id: string;
  signature: string;
};

/**
 * AdMob SSV imzasını doğrula.
 * Google, query string'i şu sıraya göre imzalar:
 * tüm parametreler alfabetik sırayla, key_id ve signature en sonda.
 * İmzalanan mesaj: signature ve key_id HARİÇ tüm query string'i.
 */
export async function verifySsvSignature(
  rawQuery: string,
  keyId: string,
  signature: string,
): Promise<void> {
  // URL-encoded query string'den signature=... ve key_id=... kısımlarını çıkar
  // Google bunları en sona koyar, bu yüzden son iki &param'ı keselim
  const signatureParam = `signature=${signature}`;
  const keyIdParam = `key_id=${keyId}`;

  let message = rawQuery;
  // Önce signature'ı çıkar
  message = message.replace(`&${signatureParam}`, '').replace(signatureParam, '');
  // Sonra key_id'yi çıkar
  message = message.replace(`&${keyIdParam}`, '').replace(keyIdParam, '');
  // Baştaki & varsa temizle
  message = message.replace(/^&/, '');

  const pem = await getAdMobPublicKey(keyId);

  const verify = createVerify('SHA256');
  verify.update(message);

  // Signature base64url encoded gelir
  const sigBuffer = Buffer.from(signature.replace(/-/g, '+').replace(/_/g, '/'), 'base64');

  const isValid = verify.verify({ key: pem, dsaEncoding: 'ieee-p1363' }, sigBuffer);
  if (!isValid) {
    throw new HttpError(400, 'Invalid SSV signature', undefined, ErrorCode.UNAUTHORIZED_REQUEST);
  }
}

export async function processAdReward(query: SsvQuery): Promise<void> {
  const { transaction_id, custom_data, reward_amount } = query;

  if (!transaction_id) {
    throw new HttpError(400, 'Missing transaction_id', undefined, ErrorCode.VALIDATION_ERROR);
  }

  // custom_data'da userId gelecek (frontend'den set edeceğiz)
  const userId = custom_data;
  if (!userId) {
    throw new HttpError(
      400,
      'Missing user id in custom_data',
      undefined,
      ErrorCode.VALIDATION_ERROR,
    );
  }

  // Duplicate önleme: aynı transaction_id daha önce işlendi mi?
  const existing = await prisma.walletTransaction.findFirst({
    where: {
      referenceId: transaction_id,
      referenceType: 'AD_REWARD',
    },
  });

  if (existing) {
    logger.warn('caravan.ad-reward.duplicate', { transaction_id, userId });
    return; // Idempotent — iki kez para vermiyoruz
  }

  const amount = reward_amount ? new Decimal(reward_amount) : AD_REWARD_USD;

  await prisma.$transaction(async tx => {
    await depositFunds(
      tx,
      { userId, amount, source: 'BALANCE' },
      {
        type: WalletTransactionType.REWARD,
        referenceId: transaction_id,
        referenceType: 'AD_REWARD',
        description: `Rewarded ad: ${transaction_id}`,
      },
    );
  });

  logger.info('caravan.ad-reward.success', { userId, amount: amount.toString(), transaction_id });
}
