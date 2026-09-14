import 'reflect-metadata';

import { NestFactory } from '@nestjs/core';
import { z } from 'zod';

import { AppModule } from './app.module.js';

const DEFAULT_PORT = 3000;

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(DEFAULT_PORT),
});

async function bootstrap(): Promise<void> {
  const environment = environmentSchema.parse(process.env);
  const app = await NestFactory.create(AppModule);
  await app.listen(environment.PORT);
}

void bootstrap();
