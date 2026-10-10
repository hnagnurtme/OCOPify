import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module.js';
import { BrowsingSessionsPurgeService } from './modules/browsing-sessions/browsing-sessions-purge.service.js';

async function run(): Promise<void> {
  const batchSizeArg = process.argv[2];
  const batchSize = batchSizeArg ? Number.parseInt(batchSizeArg, 10) : 1000;

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });

  try {
    const purgeService = app.get(BrowsingSessionsPurgeService);
    const result = await purgeService.purge(batchSize);

    console.log(
      `Purge completed: ${result.deletedInteractions.toString()} interactions, ${result.deletedSessions.toString()} sessions removed.`,
    );
  } finally {
    await app.close();
  }
}

run().catch((error: unknown) => {
  console.error('Purge failed:', error);
  process.exit(1);
});
