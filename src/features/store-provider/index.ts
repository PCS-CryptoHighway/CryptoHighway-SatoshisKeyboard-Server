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

export * from './store-provider.interfaces';
