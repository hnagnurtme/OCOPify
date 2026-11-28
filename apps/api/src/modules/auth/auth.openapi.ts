import { HttpStatus } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';

import {
  PLATFORM_DESKS,
  USER_ROLES,
  VENDOR_MEMBERSHIP_ROLES,
  VENDOR_MEMBERSHIP_STATUSES,
} from '@repo/shared-types';

/** OpenAPI security-scheme name shared by protected auth operations and Swagger setup. */
export const ACCESS_TOKEN_SECURITY_SCHEME = 'access-token';

type OpenApiSchema = Record<string, unknown>;

const PUBLIC_USER_SCHEMA = {
  type: 'object',
  required: ['id', 'email', 'fullName', 'role', 'hasPassword'],
  properties: {
    id: { type: 'string' },
    email: { type: 'string', format: 'email' },
    fullName: { type: 'string' },
    role: { type: 'string', enum: USER_ROLES },
    vendorId: { type: 'string' },
    avatarUrl: { type: 'string', nullable: true },
    hasPassword: { type: 'boolean' },
  },
} as const satisfies OpenApiSchema;

const VENDOR_MEMBERSHIP_SCHEMA = {
  type: 'object',
  required: ['vendorId', 'role', 'status'],
  properties: {
    vendorId: { type: 'string', format: 'uuid' },
    role: { type: 'string', enum: VENDOR_MEMBERSHIP_ROLES },
    status: { type: 'string', enum: VENDOR_MEMBERSHIP_STATUSES },
  },
} as const satisfies OpenApiSchema;

/*
 * `activeVendorId` and `activeVendorRole` are nullable rather than optional: a
 * customer with no gian hàng is a normal, expected state, and an absent field
 * would leave the client guessing whether the server simply did not answer.
 */
const SESSION_CONTEXT_SCHEMA = {
  type: 'object',
  required: ['activeVendorId', 'activeVendorRole', 'memberships', 'platformDesk'],
  properties: {
    activeVendorId: { type: 'string', format: 'uuid', nullable: true },
    activeVendorRole: { type: 'string', enum: VENDOR_MEMBERSHIP_ROLES, nullable: true },
    memberships: { type: 'array', items: VENDOR_MEMBERSHIP_SCHEMA },
    /** DR-0043: the platform desk; null for the full platform admin and for everyone else. */
    platformDesk: { type: 'string', enum: PLATFORM_DESKS, nullable: true },
  },
} as const satisfies OpenApiSchema;

const ME_SCHEMA = {
  type: 'object',
  required: [...PUBLIC_USER_SCHEMA.required, 'context'],
  properties: { ...PUBLIC_USER_SCHEMA.properties, context: SESSION_CONTEXT_SCHEMA },
} as const satisfies OpenApiSchema;

const AUTH_BODY_SCHEMA = {
  type: 'object',
  required: ['accessToken', 'user', 'context'],
  properties: {
    accessToken: { type: 'string' },
    user: PUBLIC_USER_SCHEMA,
    context: SESSION_CONTEXT_SCHEMA,
    refreshToken: { type: 'string' },
    csrfToken: { type: 'string' },
  },
} as const satisfies OpenApiSchema;

const OAUTH_EXCHANGE_BODY_SCHEMA = {
  type: 'object',
  required: [...AUTH_BODY_SCHEMA.required, 'redirectTo'],
  properties: {
    ...AUTH_BODY_SCHEMA.properties,
    redirectTo: { type: 'string', nullable: true },
  },
} as const satisfies OpenApiSchema;

const REQUEST_SET_PASSWORD_OTP_SCHEMA = {
  type: 'object',
  required: ['email', 'message', 'expiresInSeconds', 'cooldownSeconds'],
  properties: {
    email: { type: 'string', format: 'email' },
    message: { type: 'string' },
    expiresInSeconds: { type: 'integer', example: 300 },
    cooldownSeconds: { type: 'integer', example: 60 },
  },
} as const satisfies OpenApiSchema;

const REGISTER_RESPONSE_SCHEMA = {
  type: 'object',
  required: ['email', 'message', 'expiresInSeconds'],
  properties: {
    email: { type: 'string', format: 'email' },
    message: { type: 'string' },
    expiresInSeconds: { type: 'integer' },
  },
} as const satisfies OpenApiSchema;

const VERIFY_EMAIL_RESPONSE_SCHEMA = {
  type: 'object',
  required: ['user', 'message'],
  properties: {
    user: PUBLIC_USER_SCHEMA,
    message: {
      type: 'string',
    },
  },
} as const satisfies OpenApiSchema;

const RESEND_OTP_RESPONSE_SCHEMA = {
  type: 'object',
  required: ['email', 'message', 'cooldownSeconds'],
  properties: {
    email: { type: 'string', format: 'email' },
    message: { type: 'string' },
    cooldownSeconds: { type: 'integer' },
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
    schema: dataEnvelope(ME_SCHEMA),
  });

export const ApiRegisterResponse = (description: string): MethodDecorator =>
  ApiResponse({
    status: HttpStatus.CREATED,
    description,
    schema: dataEnvelope(REGISTER_RESPONSE_SCHEMA),
  });

export const ApiVerifyEmailResponse = (description: string): MethodDecorator =>
  ApiResponse({
    status: HttpStatus.OK,
    description,
    schema: dataEnvelope(VERIFY_EMAIL_RESPONSE_SCHEMA),
  });

export const ApiResendOtpResponse = (description: string): MethodDecorator =>
  ApiResponse({
    status: HttpStatus.OK,
    description,
    schema: dataEnvelope(RESEND_OTP_RESPONSE_SCHEMA),
  });

const FORGOT_PASSWORD_SCHEMA = {
  type: 'object',
  required: ['message', 'expiresInSeconds'],
  properties: {
    message: {
      type: 'string',
      example: 'If this email address exists in our system, a password reset code has been sent.',
    },
    expiresInSeconds: { type: 'integer', example: 300 },
  },
} as const satisfies OpenApiSchema;

const MESSAGE_ONLY_SCHEMA = {
  type: 'object',
  required: ['message'],
  properties: {
    message: { type: 'string', example: 'Operation completed successfully.' },
  },
} as const satisfies OpenApiSchema;

export const ApiForgotPasswordResponse = (description: string): MethodDecorator =>
  ApiResponse({
    status: HttpStatus.OK,
    description,
    schema: dataEnvelope(FORGOT_PASSWORD_SCHEMA),
  });

export const ApiMessageResponse = (description: string): MethodDecorator =>
  ApiResponse({
    status: HttpStatus.OK,
    description,
    schema: dataEnvelope(MESSAGE_ONLY_SCHEMA),
  });

export const ApiOAuthExchangeResponse = (description: string): MethodDecorator =>
  ApiResponse({
    status: HttpStatus.OK,
    description,
    schema: dataEnvelope(OAUTH_EXCHANGE_BODY_SCHEMA),
  });

export const ApiRequestSetPasswordOtpResponse = (description: string): MethodDecorator =>
  ApiResponse({
    status: HttpStatus.OK,
    description,
    schema: dataEnvelope(REQUEST_SET_PASSWORD_OTP_SCHEMA),
  });
