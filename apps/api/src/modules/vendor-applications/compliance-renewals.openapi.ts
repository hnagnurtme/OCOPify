import { HttpStatus } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';

import { RENEWAL_KINDS } from './compliance-renewals.repository.js';
import { RENEWAL_STATUSES } from './dto/compliance-renewals.dto.js';

/**
 * Response schemas of the renewal review (plan/10 4b, DR-0044 §7). Declared so
 * the generated contract types the calls (rule 06 §C).
 */
type OpenApiSchema = Record<string, unknown>;

const UUID: OpenApiSchema = { type: 'string', format: 'uuid' };
const DATE_TIME: OpenApiSchema = { type: 'string', format: 'date-time' };
const COUNT: OpenApiSchema = { type: 'integer', minimum: 0 };
const STARS: OpenApiSchema = { type: 'integer', minimum: 3, maximum: 5 };
const NAMED: OpenApiSchema = {
  type: 'object',
  required: ['id', 'name'],
  properties: { id: UUID, name: { type: 'string' } },
};

const LIST_ITEM_SCHEMA: OpenApiSchema = {
  type: 'object',
  required: [
    'id',
    'kind',
    'status',
    'certificateNumber',
    'starRating',
    'submittedAt',
    'reviewNote',
    'product',
    'vendor',
    'previous',
    'daysUntilPreviousExpiry',
  ],
  properties: {
    id: UUID,
    kind: { type: 'string', enum: RENEWAL_KINDS },
    status: { type: 'string', enum: RENEWAL_STATUSES },
    certificateNumber: { type: 'string' },
    starRating: STARS,
    submittedAt: DATE_TIME,
    reviewNote: { type: 'string', nullable: true },
    product: NAMED,
    vendor: NAMED,
    previous: {
      type: 'object',
      nullable: true,
      required: ['id', 'certificateNumber', 'expiresAt'],
      properties: { id: UUID, certificateNumber: { type: 'string' }, expiresAt: DATE_TIME },
    },
    daysUntilPreviousExpiry: { type: 'integer', nullable: true },
  },
};

const CERTIFICATION_SCHEMA: OpenApiSchema = {
  type: 'object',
  required: [
    'id',
    'status',
    'isCurrent',
    'certificateNumber',
    'starRating',
    'issuingAuthority',
    'issuedAt',
    'expiresAt',
    'submittedAt',
    'verifiedAt',
    'reviewNote',
    'document',
  ],
  properties: {
    id: UUID,
    status: { type: 'string', enum: ['PENDING', 'NEED_INFO', 'VERIFIED', 'REVOKED'] },
    isCurrent: { type: 'boolean' },
    certificateNumber: { type: 'string' },
    starRating: STARS,
    issuingAuthority: { type: 'string' },
    issuedAt: DATE_TIME,
    expiresAt: DATE_TIME,
    submittedAt: DATE_TIME,
    verifiedAt: { ...DATE_TIME, nullable: true },
    reviewNote: { type: 'string', nullable: true },
    document: {
      type: 'object',
      nullable: true,
      required: ['fileName', 'url'],
      properties: { fileName: { type: 'string' }, url: { type: 'string', nullable: true } },
    },
  },
};

const DETAIL_SCHEMA: OpenApiSchema = {
  type: 'object',
  required: [
    'kind',
    'renewal',
    'previous',
    'product',
    'vendor',
    'affectedProducts',
    'daysUntilPreviousExpiry',
  ],
  properties: {
    kind: { type: 'string', enum: RENEWAL_KINDS },
    renewal: CERTIFICATION_SCHEMA,
    previous: { ...CERTIFICATION_SCHEMA, nullable: true },
    product: NAMED,
    vendor: NAMED,
    affectedProducts: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'name', 'slug', 'status'],
        properties: {
          id: UUID,
          name: { type: 'string' },
          slug: { type: 'string' },
          status: { type: 'string', enum: ['DRAFT', 'PENDING_REVIEW', 'PUBLISHED', 'ARCHIVED'] },
        },
      },
    },
    daysUntilPreviousExpiry: { type: 'integer', nullable: true },
  },
};

const PAGE_META_SCHEMA: OpenApiSchema = {
  type: 'object',
  required: ['page', 'limit', 'total', 'totalPages'],
  properties: { page: COUNT, limit: COUNT, total: COUNT, totalPages: COUNT },
};

export const ApiRenewalListResponse = (): MethodDecorator =>
  ApiResponse({
    status: HttpStatus.OK,
    description: 'Hồ sơ gia hạn và khai mới chứng nhận OCOP đang chờ, sắp hết hạn trước',
    schema: {
      type: 'object',
      required: ['data', 'meta'],
      properties: { data: { type: 'array', items: LIST_ITEM_SCHEMA }, meta: PAGE_META_SCHEMA },
    },
  });

export const ApiRenewalDetailResponse = (description: string): MethodDecorator =>
  ApiResponse({
    status: HttpStatus.OK,
    description,
    schema: { type: 'object', required: ['data'], properties: { data: DETAIL_SCHEMA } },
  });
