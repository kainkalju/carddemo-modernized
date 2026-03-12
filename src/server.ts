import pino from 'pino';
import app from './app';
import { migrate } from './db/pool';

const PORT   = parseInt(process.env.PORT || '3000');
const logger = pino({ level: process.env.LOG_LEVEL || 'info' });

async function start() {
  try {
    await migrate();
    logger.info('Database schema applied');
  } catch (err) {
    logger.error({ err }, 'Failed to apply database schema');
    process.exit(1);
  }

  app.listen(PORT, () => {
    logger.info({ port: PORT }, 'CardDemo API listening');
  });
}

start();
