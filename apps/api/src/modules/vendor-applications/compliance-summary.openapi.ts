import { HttpStatus } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';

/**
 * Response schema of `GET compliance/summary` (DR-0044 §2). Declared so the
 * generated contract types the call; without it the SPA would hand-write the
 * shape and drift (rule 06 §C).
 */
type OpenApiSchema = Record<string, unknown>;

const COUNT: OpenApiSchema = { type: 'integer', minimum: 0 };

const COMPLIANCE_SUMMARY_SCHEMA: OpenApiSchema = {
  type: 'object',
  required: [
    'pendingApplications',
    'activeVendors',
    'ocopCertifications',
    'recentActivity',
    'urgentApplications',
  ],
  properties: {
    pendingApplications: {
      type: 'object',
      required: ['total', 'submittedToday'],
      properties: { total: COUNT, submittedToday: COUNT },
    },
    activeVendors: {
      type: 'object',
      required: ['total', 'newThisMonth'],
      properties: { total: COUNT, newThisMonth: COUNT },
    },
    ocopCertifications: {
      type: 'object',
      required: ['active', 'expiringWithin30Days'],
      properties: { active: COUNT, expiringWithin30Days: COUNT },
    },
    recentActivity: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'applicationId', 'legalName', 'eventType', 'actorName', 'createdAt'],
        properties: {
          id: { type: 'integer' },
          applicationId: { type: 'string', format: 'uuid' },
          legalName: { type: 'string' },
          eventType: { type: 'string' },
          actorName: { type: 'string', nullable: true },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
    },
    urgentApplications: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'legalName', 'reviewDueAt', 'overdueHours'],
        properties: {
          id: { type: 'string', format: 'uuid' },
          legalName: { type: 'string' },
          reviewDueAt: { type: 'string', format: 'date-time' },
          overdueHours: COUNT,
        },
      },
    },
  },
};

const envelope: OpenApiSchema = {
  type: 'object',
  required: ['data'],
  properties: { data: COMPLIANCE_SUMMARY_SCHEMA },
};

export const ApiComplianceSummaryResponse = (): MethodDecorator =>
  ApiResponse({
    status: HttpStatus.OK,
    description: 'Bốn con số, hoạt động gần đây và hồ sơ quá hạn của bàn Kiểm duyệt',
    schema: envelope,
  });
