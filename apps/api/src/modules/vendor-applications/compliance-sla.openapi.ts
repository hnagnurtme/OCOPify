import { HttpStatus } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';

import { SLA_HOLD_STATUSES, SLA_SEVERITIES } from './dto/compliance-sla.dto.js';

/**
 * Response schemas of the SLA backlog endpoints (plan/10 4a, DR-0044 §6).
 * Declared so the generated contract types the calls (rule 06 §C).
 */
type OpenApiSchema = Record<string, unknown>;

const COUNT: OpenApiSchema = { type: 'integer', minimum: 0 };
const UUID: OpenApiSchema = { type: 'string', format: 'uuid' };
const DATE_TIME: OpenApiSchema = { type: 'string', format: 'date-time' };

const BACKLOG_ITEM_SCHEMA: OpenApiSchema = {
  type: 'object',
  required: [
    'id',
    'legalName',
    'status',
    'submittedAt',
    'reviewDueAt',
    'overdueMinutes',
    'severity',
    'reviewHoldStatus',
    'assignedReviewer',
    'escalatedAt',
    'escalatedToName',
  ],
  properties: {
    id: UUID,
    legalName: { type: 'string' },
    status: { type: 'string', enum: ['SUBMITTED', 'RESUBMITTED'] },
    submittedAt: { ...DATE_TIME, nullable: true },
    reviewDueAt: DATE_TIME,
    overdueMinutes: COUNT,
    severity: { type: 'string', enum: SLA_SEVERITIES },
    reviewHoldStatus: { type: 'string', enum: SLA_HOLD_STATUSES, nullable: true },
    assignedReviewer: {
      type: 'object',
      nullable: true,
      required: ['id', 'fullName'],
      properties: { id: UUID, fullName: { type: 'string' } },
    },
    escalatedAt: { ...DATE_TIME, nullable: true },
    escalatedToName: { type: 'string', nullable: true },
  },
};

const PAGE_META_SCHEMA: OpenApiSchema = {
  type: 'object',
  required: ['page', 'limit', 'total', 'totalPages'],
  properties: { page: COUNT, limit: COUNT, total: COUNT, totalPages: COUNT },
};

const STATS_SCHEMA: OpenApiSchema = {
  type: 'object',
  required: ['backlog', 'awaitingEscalation', 'escalated', 'dueSoon', 'nextEscalationAt'],
  properties: {
    backlog: COUNT,
    awaitingEscalation: COUNT,
    escalated: COUNT,
    dueSoon: COUNT,
    nextEscalationAt: DATE_TIME,
  },
};

const REVIEWER_SCHEMA: OpenApiSchema = {
  type: 'object',
  required: ['id', 'fullName', 'isHead'],
  properties: { id: UUID, fullName: { type: 'string' }, isHead: { type: 'boolean' } },
};

const ESCALATION_RESULT_SCHEMA: OpenApiSchema = {
  type: 'object',
  required: ['escalatedIds', 'skippedIds'],
  properties: {
    escalatedIds: { type: 'array', items: UUID },
    skippedIds: { type: 'array', items: UUID },
  },
};

const data = (schema: OpenApiSchema): OpenApiSchema => ({
  type: 'object',
  required: ['data'],
  properties: { data: schema },
});

export const ApiSlaBacklogResponse = (): MethodDecorator =>
  ApiResponse({
    status: HttpStatus.OK,
    description: 'Hồ sơ quá hạn SLA, quá lâu nhất trước, phân trang',
    schema: {
      type: 'object',
      required: ['data', 'meta'],
      properties: { data: { type: 'array', items: BACKLOG_ITEM_SCHEMA }, meta: PAGE_META_SCHEMA },
    },
  });

export const ApiSlaStatsResponse = (): MethodDecorator =>
  ApiResponse({
    status: HttpStatus.OK,
    description: 'Bốn con số của màn SLA và lần leo thang 17:00 kế tiếp',
    schema: data(STATS_SCHEMA),
  });

export const ApiComplianceReviewersResponse = (): MethodDecorator =>
  ApiResponse({
    status: HttpStatus.OK,
    description: 'Nhân sự bàn Kiểm duyệt và Quản trị tổng nhận được hồ sơ',
    schema: data({ type: 'array', items: REVIEWER_SCHEMA }),
  });

export const ApiEscalationResponse = (): MethodDecorator =>
  ApiResponse({
    status: HttpStatus.OK,
    description: 'Hồ sơ đã leo thang và hồ sơ bỏ qua',
    schema: data(ESCALATION_RESULT_SCHEMA),
  });

export const ApiTriageResponse = (): MethodDecorator =>
  ApiResponse({
    status: HttpStatus.OK,
    description: 'Hồ sơ sau khi phân loại',
    schema: data(BACKLOG_ITEM_SCHEMA),
  });
