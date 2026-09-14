import 'reflect-metadata';

import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import { AppModule } from './app.module.js';

async function exportOpenApi(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: false });
  const options = new DocumentBuilder().setTitle('Boilerplate API').setVersion('1.0.0').build();
  const document = SwaggerModule.createDocument(app, options);
  const outputPath = resolve(process.cwd(), '../../packages/api-contract/openapi.json');

  await writeFile(outputPath, `${JSON.stringify(document, undefined, 2)}\n`);
  await app.close();
}

void exportOpenApi();
