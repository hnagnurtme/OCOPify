import { HttpStatus } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';

import {
  APPLICATION_STATUSES,
  DOCUMENT_TYPES,
  ENTITY_TYPES,
  OCOP_MAX_STARS,
  OCOP_MIN_STARS,
} from '@repo/shared-types';

/**
 * Response schemas for the onboarding endpoints.
 *
 * Without these, `@ApiOperation` alone produces an operation with
 * `content: never` in the generated contract, and the SPA has nothing to type
 * its calls from — which is how a hand-written response interface ends up in
 * the web app and silently drifts (rule 06 §C, plan §12 DoD 5).
 */

type OpenApiSchema = Record<string, unknown>;

function dataEnvelope(schema: OpenApiSchema): OpenApiSchema {
  return {
    type: 'object',
    required: ['data'],
    properties: { data: schema },
  };
}

const DOCUMENT_SCHEMA = {
  type: 'object',
  required: ['id', 'applicationId', 'documentType', 'fileName', 'createdAt'],
  properties: {
    id: { type: 'string', format: 'uuid' },
    applicationId: { type: 'string', format: 'uuid' },
    documentType: { type: 'string', enum: DOCUMENT_TYPES },
    storageKey: { type: 'string' },
    fileName: { type: 'string' },
    mimeType: { type: 'string' },
    fileSizeBytes: { type: 'integer' },
    createdAt: { type: 'string', format: 'date-time' },
    /** A short-lived signed GET, present only where the caller may read the file. */
    signedUrl: { type: 'string', nullable: true },
  },
} as const satisfies OpenApiSchema;

const PRODUCT_SCHEMA = {
  type: 'object',
  required: ['id', 'applicationId', 'productName', 'starRating', 'issuedDate', 'expiresAt'],
  properties: {
    id: { type: 'string', format: 'uuid' },
    applicationId: { type: 'string', format: 'uuid' },
    productName: { type: 'string' },
    starRating: { type: 'integer', minimum: OCOP_MIN_STARS, maximum: OCOP_MAX_STARS },
    certificateNumber: { type: 'string', nullable: true },
    issuingAuthority: { type: 'string', nullable: true },
    issuedDate: { type: 'string', format: 'date-time' },
    expiresAt: { type: 'string', format: 'date-time' },
    documentFileId: { type: 'string', format: 'uuid', nullable: true },
  },
} as const satisfies OpenApiSchema;

const APPLICATION_SCHEMA = {
  type: 'object',
  required: [
    'id',
    'status',
    'entityType',
    'legalName',
    'taxId',
    'hotline',
    'hotlineZaloEnabled',
    'legalRepName',
    'addressProvince',
    'addressDistrict',
    'addressWard',
    'addressDetail',
    'documents',
    'products',
    'createdAt',
    'updatedAt',
  ],
  properties: {
    id: { type: 'string', format: 'uuid' },
    status: { type: 'string', enum: APPLICATION_STATUSES },
    entityType: { type: 'string', enum: ENTITY_TYPES },
    legalName: { type: 'string' },
    brandName: { type: 'string', nullable: true },
    taxId: { type: 'string' },
    hotline: { type: 'string' },
    hotlineZaloEnabled: { type: 'boolean' },
    legalRepName: { type: 'string' },
    /**
     * Masked for the applicant, whole for a reviewer. One field, two values by
     * audience — the mapper decides, and the schema cannot say which you get.
     */
    legalRepCccd: { type: 'string', nullable: true },
    addressProvince: { type: 'string' },
    addressDistrict: { type: 'string' },
    addressWard: { type: 'string' },
    addressDetail: { type: 'string' },
    pickupAddressProvince: { type: 'string', nullable: true },
    pickupAddressDistrict: { type: 'string', nullable: true },
    pickupAddressWard: { type: 'string', nullable: true },
    pickupAddressDetail: { type: 'string', nullable: true },
    bankName: { type: 'string', nullable: true },
    bankAccountNumber: { type: 'string', nullable: true },
    bankAccountHolder: { type: 'string', nullable: true },
    submittedAt: { type: 'string', format: 'date-time', nullable: true },
    /** The SLA deadline, so the applicant can be told a date rather than "24 hours". */
    reviewDueAt: { type: 'string', format: 'date-time', nullable: true },
    reviewedAt: { type: 'string', format: 'date-time', nullable: true },
    rejectionReason: { type: 'string', nullable: true },
    needInfoMessage: { type: 'string', nullable: true },
    requestedChanges: {
      type: 'object',
      nullable: true,
      properties: {
        fields: { type: 'array', items: { type: 'string' } },
        documents: { type: 'array', items: { type: 'string' } },
      },
    },
    approvedVendorId: { type: 'string', format: 'uuid', nullable: true },
    documents: { type: 'array', items: DOCUMENT_SCHEMA },
    products: { type: 'array', items: PRODUCT_SCHEMA },
    createdAt: { type: 'string', format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' },
  },
} as const satisfies OpenApiSchema;

const EVENT_SCHEMA = {
  type: 'object',
  required: ['id', 'applicationId', 'eventType', 'createdAt'],
  properties: {
    id: { type: 'string', format: 'uuid' },
    applicationId: { type: 'string', format: 'uuid' },
    actorId: { type: 'string', format: 'uuid', nullable: true },
    eventType: { type: 'string' },
    payload: { type: 'object', additionalProperties: true, nullable: true },
    createdAt: { type: 'string', format: 'date-time' },
  },
} as const satisfies OpenApiSchema;

const APPLICATION_DETAIL_SCHEMA = {
  type: 'object',
  required: [...APPLICATION_SCHEMA.required, 'events'],
  properties: {
    ...APPLICATION_SCHEMA.properties,
    events: { type: 'array', items: EVENT_SCHEMA },
  },
} as const satisfies OpenApiSchema;

const VENDOR_SCHEMA = {
  type: 'object',
  required: ['id', 'name', 'slug', 'operationalStatus', 'isActive'],
  properties: {
    id: { type: 'string', format: 'uuid' },
    name: { type: 'string' },
    displayName: { type: 'string', nullable: true },
    slug: { type: 'string' },
    operationalStatus: { type: 'string' },
    isActive: { type: 'boolean' },
  },
} as const satisfies OpenApiSchema;

/**
 * The shape `TransformInterceptor` actually puts on the wire.
 *
 * A handler returning `{ items, meta }` is recognised as paginated and
 * flattened to `{ data: items, meta }` — `meta` sits beside `data`, not inside
 * it. Declaring it as `dataEnvelope({ items, meta })` made the generated
 * contract promise `data.meta`, and the queue page read `data.meta.page` off an
 * array: "Cannot read properties of undefined (reading 'page')". This matches
 * `ProductCardPageResponseDto` and the rest of the paginated endpoints.
 */
function paginatedEnvelope(itemSchema: OpenApiSchema): OpenApiSchema {
  return {
    type: 'object',
    required: ['data', 'meta'],
    properties: {
      data: { type: 'array', items: itemSchema },
      meta: {
        type: 'object',
        required: ['page', 'limit', 'total', 'totalPages'],
        properties: {
          page: { type: 'integer' },
          limit: { type: 'integer' },
          total: { type: 'integer' },
          totalPages: { type: 'integer' },
        },
      },
    },
  };
}

const PRESIGNED_UPLOAD_SCHEMA = {
  type: 'object',
  required: ['uploadUrl', 'storageKey'],
  properties: {
    /** A short-lived PUT target: the browser sends the bytes straight to the bucket. */
    uploadUrl: { type: 'string' },
    storageKey: { type: 'string' },
    expiresInSeconds: { type: 'integer' },
  },
} as const satisfies OpenApiSchema;

const SUCCESS_SCHEMA = {
  type: 'object',
  required: ['success'],
  properties: { success: { type: 'boolean' } },
} as const satisfies OpenApiSchema;

const ACCEPT_SCHEMA = {
  type: 'object',
  required: ['application', 'vendor'],
  properties: { application: APPLICATION_SCHEMA, vendor: VENDOR_SCHEMA },
} as const satisfies OpenApiSchema;

export const ApiApplicationResponse = (
  description: string,
  status: HttpStatus = HttpStatus.OK,
): MethodDecorator =>
  ApiResponse({ status, description, schema: dataEnvelope(APPLICATION_SCHEMA) });

export const ApiApplicationDetailResponse = (description: string): MethodDecorator =>
  ApiResponse({
    status: HttpStatus.OK,
    description,
    schema: dataEnvelope(APPLICATION_DETAIL_SCHEMA),
  });

export const ApiApplicationListResponse = (description: string): MethodDecorator =>
  ApiResponse({
    status: HttpStatus.OK,
    description,
    schema: paginatedEnvelope(APPLICATION_SCHEMA),
  });

const QUEUE_STATS_SCHEMA = {
  type: 'object',
  required: ['awaitingReview', 'overdue', 'decidedToday'],
  properties: {
    awaitingReview: { type: 'integer' },
    overdue: { type: 'integer' },
    decidedToday: { type: 'integer' },
  },
} as const satisfies OpenApiSchema;

export const ApiApplicationQueueStatsResponse = (description: string): MethodDecorator =>
  ApiResponse({
    status: HttpStatus.OK,
    description,
    schema: dataEnvelope(QUEUE_STATS_SCHEMA),
  });

export const ApiApplicationAcceptResponse = (description: string): MethodDecorator =>
  ApiResponse({ status: HttpStatus.OK, description, schema: dataEnvelope(ACCEPT_SCHEMA) });

export const ApiDocumentResponse = (description: string): MethodDecorator =>
  ApiResponse({
    status: HttpStatus.CREATED,
    description,
    schema: dataEnvelope(DOCUMENT_SCHEMA),
  });

export const ApiPresignedUploadResponse = (description: string): MethodDecorator =>
  ApiResponse({
    status: HttpStatus.CREATED,
    description,
    schema: dataEnvelope(PRESIGNED_UPLOAD_SCHEMA),
  });

export const ApiProductResponse = (
  description: string,
  status: HttpStatus = HttpStatus.CREATED,
): MethodDecorator => ApiResponse({ status, description, schema: dataEnvelope(PRODUCT_SCHEMA) });

export const ApiSuccessResponse = (description: string): MethodDecorator =>
  ApiResponse({ status: HttpStatus.OK, description, schema: dataEnvelope(SUCCESS_SCHEMA) });
