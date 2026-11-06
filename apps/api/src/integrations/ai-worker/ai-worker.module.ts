import { Module } from '@nestjs/common';

import { AiWorkerClient } from './ai-worker.client.js';

@Module({
  providers: [AiWorkerClient],
  exports: [AiWorkerClient],
})
export class AiWorkerModule {}
