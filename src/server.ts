import './core/config/env';
import app from './app';
import logger from './core/config/logger';

const PORT = 3000;

app.listen(PORT, '0.0.0.0', () => {
  logger.info(`🚀 Server is running on http://192.168.1.114:${PORT}`);
});
