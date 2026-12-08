import { env } from './config/env';
import { connectDatabase } from './config/db';
import { createApp } from './app';

async function bootstrap() {
  await connectDatabase();

  const app = createApp();
  app.listen(env.BACKEND_PORT, () => {
    console.log(`🚀 PO-Pulse Backend running on http://localhost:${env.BACKEND_PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('❌ Failed to start PO-Pulse backend:', err);
  process.exit(1);
});

