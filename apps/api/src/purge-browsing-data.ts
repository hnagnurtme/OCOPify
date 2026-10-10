import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';

import { AppModule } from './app.module.js';
import { BrowsingSessionsPurgeService } from './modules/browsing-sessions/browsing-sessions-purge.service.js';

async function run(): Promise<void> {
  const batchSizeArg = process.argv[2];
  const batchSize = batchSizeArg ? Number.parseInt(batchSizeArg, 10) : 1000;

  const app = await NestFactory.createApplicationContext(AppModule, {
    bufferLogs: true,
  });

  const logger = app.get(Logger);

  try {
    const purgeService = app.get(BrowsingSessionsPurgeService);
    const result = await purgeService.purge(batchSize);

    logger.log(
      `Purge completed: ${result.deletedInteractions.toString()} interactions, ${result.deletedSessions.toString()} sessions removed.`,
    );
  } finally {
    await app.close();
  }
}

run().catch((error: unknown) => {
  process.stderr.write(
    `Purge failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
  );
  process.exit(1);
});
