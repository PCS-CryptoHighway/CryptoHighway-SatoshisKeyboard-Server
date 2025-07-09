import './core/config/env';
import app from './app';
import logger from './core/config/logger';
import { initRedis } from './core/config/redis';

const PORT = 3000;

async function bootstrap() {
  try {
    await initRedis();
    logger.info('✅ Redis initialized.');

    app.listen(PORT, '0.0.0.0', () => {
      logger.info(`🚀 Server is running on http://192.168.1.114:${PORT}`);
    });
  } catch (err) {
    logger.error('❌ Startup failed:', err);
    process.exit(1); // Uygulama başlamasın, doğrudan çıksın
  }
}

bootstrap();
