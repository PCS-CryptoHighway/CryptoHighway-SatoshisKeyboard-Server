import { GoogleStoreAdapter } from './google.adapter';
import { AppleStoreAdapter } from './apple.adapter';
import { MockStoreAdapter } from './mock.adapter';
import { StoreProviderService } from './store-provider.service';
import { IStoreAdapter } from './store-provider.interfaces'; // <-- Arayüzü import et
import logger from '../../core/config/logger';

const isProduction = process.env.NODE_ENV === 'production';

let googleAdapter: IStoreAdapter;
let appleAdapter: IStoreAdapter;

if (isProduction) {
  logger.info('StoreProvider: Production modunda başlatıldı.');
  googleAdapter = new GoogleStoreAdapter();
  appleAdapter = new AppleStoreAdapter();
} else {
  logger.warn('StoreProvider: MOCK modunda başlatıldı. Tüm ödemeler sahtedir.');
  const mockAdapter = new MockStoreAdapter();
  googleAdapter = mockAdapter;
  appleAdapter = mockAdapter;
}

const storeProviderService = new StoreProviderService(googleAdapter, appleAdapter);

export default storeProviderService;

/**
 * KALKAN §6-6 — consumption cevabı Apple'a ÖZGÜ (arayüz-jenerik değil):
 * prod'da gerçek adapter'ın metodu, mock modunda no-op (dev'de Apple'a
 * istek atılmaz; sahte başarı da İDDİA edilmez → false).
 */
export const sendAppleConsumptionInfo = async (
  transactionId: string,
  body: Record<string, unknown>,
): Promise<boolean> => {
  if (appleAdapter instanceof AppleStoreAdapter) {
    return appleAdapter.sendConsumptionInfo(transactionId, body);
  }
  logger.info('apple.consumption.skipped_mock_adapter', { transactionId });
  return false;
};

export * from './store-provider.interfaces';
