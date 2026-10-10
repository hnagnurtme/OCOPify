import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { ProductCardSchema } from '@/modules/products/index.js';

export const RecommendationModeSchema = z.enum(['PERSONALIZED', 'COLD_START', 'ANONYMOUS']);
export type RecommendationMode = z.infer<typeof RecommendationModeSchema>;

export const RecommendationMetaSchema = z.object({
  page: z.number().int().min(1),
  limit: z.number().int().min(1),
  total: z.number().int().min(0),
  totalPages: z.number().int().min(0),
  mode: RecommendationModeSchema,
  recommendationId: z.string().uuid().nullable(),
  algorithmVersion: z.string(),
});

export type RecommendationMeta = z.infer<typeof RecommendationMetaSchema>;

export const ProductRecommendationsResponseSchema = z.object({
  data: z.array(ProductCardSchema),
  meta: RecommendationMetaSchema,
});

export class ProductRecommendationsResponseDto extends createZodDto(
  ProductRecommendationsResponseSchema,
) {}

export const RecordInteractionsResultSchema = z.object({
  recordedCount: z.number().int().min(0),
});

export const RecordInteractionsResponseSchema = z.object({
  data: RecordInteractionsResultSchema,
});

export class RecordInteractionsResponseDto extends createZodDto(RecordInteractionsResponseSchema) {}
