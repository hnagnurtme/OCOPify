import { describe, expect, it, vi } from 'vitest';

import type { Tx } from '@/core/database/drizzle.module.js';
import type { TransactionManager } from '@/core/database/transaction.manager.js';
import type { ComplianceSummaryRepository } from '@/modules/vendor-applications/compliance-summary.repository.js';
import {
  ComplianceSummaryService,
  overdueHoursAt,
} from '@/modules/vendor-applications/compliance-summary.service.js';

const TX: Tx = Object.create(null) as Tx;

function makeService(repo: Partial<ComplianceSummaryRepository>) {
  const runAsAdmin = vi.fn(async (_reason: string, fn: (tx: Tx) => Promise<unknown>) => fn(TX));
  const txManager = { runAsAdmin } as unknown as TransactionManager;
  return {
    service: new ComplianceSummaryService(txManager, repo as ComplianceSummaryRepository),
    runAsAdmin,
  };
}

describe('overdueHoursAt', () => {
  const due = new Date('2026-11-05T00:00:00Z');

  it('counts whole hours past the deadline, rounding down', () => {
    expect(overdueHoursAt(due, new Date('2026-11-06T04:59:00Z'))).toBe(28);
  });

  it('never goes negative before the deadline', () => {
    expect(overdueHoursAt(due, new Date('2026-11-04T23:00:00Z'))).toBe(0);
  });
});

describe('ComplianceSummaryService.getSummary', () => {
  it('reads every block in one admin transaction and shapes the response', async () => {
    const createdAt = new Date('2026-11-06T02:00:00Z');
    const reviewDueAt = new Date('2026-11-05T00:00:00Z');
    const { service, runAsAdmin } = makeService({
      countAll: vi.fn(() =>
        Promise.resolve({
          pendingTotal: 12,
          submittedToday: 3,
          activeVendors: 348,
          newVendorsThisMonth: 12,
          ocopActive: 512,
          ocopExpiringSoon: 18,
        }),
      ),
      findRecentActivity: vi.fn(() =>
        Promise.resolve([
          {
            id: 7,
            applicationId: 'a1',
            legalName: 'HTX Nông Sản Chư Sê',
            eventType: 'APPLICATION_ACCEPTED',
            actorName: 'Nguyễn Văn Admin',
            createdAt,
          },
        ]),
      ),
      findOverdueApplications: vi.fn(() =>
        Promise.resolve([{ id: 'a2', legalName: 'Công ty TNHH OCOP Việt', reviewDueAt }]),
      ),
    });

    const summary = await service.getSummary(new Date('2026-11-06T04:00:00Z'));

    expect(runAsAdmin).toHaveBeenCalledTimes(1);
    expect(runAsAdmin.mock.calls[0]?.[0]).toBe('compliance:summary');
    expect(summary).toEqual({
      pendingApplications: { total: 12, submittedToday: 3 },
      activeVendors: { total: 348, newThisMonth: 12 },
      ocopCertifications: { active: 512, expiringWithin30Days: 18 },
      recentActivity: [
        {
          id: 7,
          applicationId: 'a1',
          legalName: 'HTX Nông Sản Chư Sê',
          eventType: 'APPLICATION_ACCEPTED',
          actorName: 'Nguyễn Văn Admin',
          createdAt: createdAt.toISOString(),
        },
      ],
      urgentApplications: [
        {
          id: 'a2',
          legalName: 'Công ty TNHH OCOP Việt',
          reviewDueAt: reviewDueAt.toISOString(),
          overdueHours: 28,
        },
      ],
    });
  });
});
