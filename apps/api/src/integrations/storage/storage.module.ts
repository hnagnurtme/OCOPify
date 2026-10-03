import { Global, Module } from '@nestjs/common';

import { R2StorageService } from './r2-storage.service.js';
import { STORAGE_PROVIDER } from './storage.interface.js';

@Global()
@Module({
  providers: [
    {
      provide: STORAGE_PROVIDER,
      useClass: R2StorageService,
    },
    R2StorageService,
  ],
  exports: [STORAGE_PROVIDER, R2StorageService],
})
export class StorageModule {}
