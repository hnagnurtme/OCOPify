import { HttpStatus } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';

import { USER_ROLES } from '@repo/shared-types';

/** OpenAPI security-scheme name shared by protected auth operations and Swagger setup. */
export const ACCESS_TOKEN_SECURITY_SCHEME = 'access-token';

type OpenApiSchema = Record<string, unknown>;

const PUBLIC_USER_SCHEMA = {
  type: 'object',
  required: ['id', 'email', 'fullName', 'role'],
  properties: {
    id: { type: 'string' },
    email: { type: 'string', format: 'email' },
    fullName: { type: 'string' },
    role: { type: 'string', enum: USER_ROLES },
    vendorId: { type: 'string' },
  },
} as const satisfies OpenApiSchema;

const AUTH_BODY_SCHEMA = {
  type: 'object',
  required: ['accessToken', 'user'],
  properties: {
    accessToken: { type: 'string' },
    user: PUBLIC_USER_SCHEMA,
    refreshToken: { type: 'string' },
    csrfToken: { type: 'string' },
  },
} as const satisfies OpenApiSchema;

function dataEnvelope(schema: OpenApiSchema): OpenApiSchema {
  return {
    type: 'object',
    required: ['data'],
    properties: {
      data: schema,
    },
  };
}

export const ApiAuthBodyResponse = (description: string): MethodDecorator =>
  ApiResponse({
    status: HttpStatus.OK,
    description,
    schema: dataEnvelope(AUTH_BODY_SCHEMA),
  });

export const ApiPublicUserResponse = (description: string): MethodDecorator =>
  ApiResponse({
    status: HttpStatus.OK,
    description,
    schema: dataEnvelope(PUBLIC_USER_SCHEMA),
  });
