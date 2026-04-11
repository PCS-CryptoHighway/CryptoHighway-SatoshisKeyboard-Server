jest.mock('axios', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
  },
}));

jest.mock('../../src/core/config/db', () => ({
  __esModule: true,
  default: {},
}));

jest.mock('../../src/features/memoryCore/memoryCore.service', () => ({
  depositFunds: jest.fn(),
}));

jest.mock('../../src/core/config/logger', () => ({
  __esModule: true,
  default: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

import axios from 'axios';
import { createSign, generateKeyPairSync } from 'crypto';
import {
  extractSignedMessage,
  verifySsvSignature,
} from '../../src/features/caravan/ad-reward/caravan.ad-reward.service';

describe('caravan ad reward SSV verification', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('extracts the signed portion of the callback URL before signature params', () => {
    const rawQuery =
      'ad_network=1&ad_unit=2&custom_data=user-1&reward_amount=5&timestamp=1700000000000' +
      '&transaction_id=tx-1&signature=test-signature&key_id=123';

    expect(extractSignedMessage(rawQuery)).toBe(
      'ad_network=1&ad_unit=2&custom_data=user-1&reward_amount=5&timestamp=1700000000000' +
        '&transaction_id=tx-1',
    );
  });

  it('verifies DER-encoded AdMob signatures with the fetched public key', async () => {
    const { privateKey, publicKey } = generateKeyPairSync('ec', {
      namedCurve: 'prime256v1',
    });

    const pem = publicKey.export({
      type: 'spki',
      format: 'pem',
    }) as string;

    (axios.get as jest.Mock).mockResolvedValue({
      data: {
        keys: [{ keyId: 123, pem }],
      },
    });

    const message =
      'ad_network=5450213213286189855&ad_unit=2747237135&custom_data=user-1&reward_amount=5' +
      '&reward_item=coins&timestamp=1700000000000&transaction_id=18fa792de1bca816048293fc71035638';

    const signer = createSign('SHA256');
    signer.update(message);
    signer.end();

    const signature = signer
      .sign(privateKey)
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');

    const rawQuery = `${message}&signature=${signature}&key_id=123`;

    await expect(verifySsvSignature(rawQuery, '123', signature)).resolves.toBeUndefined();
    expect(axios.get).toHaveBeenCalledTimes(1);
  });
});
