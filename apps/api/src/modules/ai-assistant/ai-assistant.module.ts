import { Module } from '@nestjs/common';

import { AiWorkerModule } from '@/integrations/ai-worker/index.js';
import { StorageModule } from '@/integrations/storage/index.js';

import { AiAssistantController } from './ai-assistant.controller.js';
import { AiAssistantRepository } from './ai-assistant.repository.js';
import { AiAssistantService } from './ai-assistant.service.js';

@Module({
  imports: [AiWorkerModule, StorageModule],
  controllers: [AiAssistantController],
  providers: [AiAssistantRepository, AiAssistantService],
  exports: [AiAssistantService],
})
export class AiAssistantModule {}
