import { Module } from '@nestjs/common';

import { CoreModule } from './core/core.module.js';
import { AuthModule } from './modules/auth/index.js';
import { HealthModule } from './modules/health/index.js';

/**
 * Composition root. Feature slices live under `src/modules` and are listed
 * here; `CoreModule` stays first so its global providers exist before any
 * module that injects them.
 */
@Module({ imports: [CoreModule, HealthModule, AuthModule] })
export class AppModule {}
