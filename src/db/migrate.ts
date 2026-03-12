import 'dotenv/config';
import { migrate } from './pool';

(async () => {
  try {
    console.log('Running database migrations...');
    await migrate();
    console.log('Migrations complete.');
    process.exit(0);
  } catch (err) {
    console.error('Migration failed:', err);
    process.exit(1);
  }
})();
