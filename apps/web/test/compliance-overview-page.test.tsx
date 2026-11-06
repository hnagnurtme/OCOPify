import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { applicationCode, formatTimeAgo } from '@/features/compliance-review/format';
import { ComplianceOverviewPage } from '@/features/compliance-review/pages/compliance-overview-page';
import { resetHttpClientForTests, setTokenProvider } from '@/lib/http/client';

/*
 * "Tổng quan" of the compliance desk (DR-0044 §2). One endpoint feeds the four
 * tiles, the activity feed and the overdue block; the page must read each from
 * the envelope's `data`, and say plainly when there is nothing overdue.
 */

const SUMMARY = {
  pendingApplications: { total: 12, submittedToday: 3 },
  activeVendors: { total: 348, newThisMonth: 12 },
  ocopCertifications: { active: 512, expiringWithin30Days: 18 },
  recentActivity: [
    {
      id: 1,
      applicationId: '11111111-1111-1111-1111-111111111111',
      legalName: 'HTX Nông Sản Chư Sê',
      eventType: 'APPLICATION_ACCEPTED',
      actorName: 'Nguyễn Văn Admin',
      createdAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
    },
  ],
  urgentApplications: [
    {
      id: '22222222-2222-2222-2222-222222222222',
      legalName: 'Công ty TNHH OCOP Việt',
      reviewDueAt: new Date(Date.now() - 28 * 60 * 60 * 1000).toISOString(),
      overdueHours: 28,
    },
  ],
};

function stubSummary(body: unknown, status = 200) {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      if (!url.includes('/api/v1/compliance/summary')) {
        throw new Error(`Unmocked fetch call to ${url}`);
      }
      return Promise.resolve(
        new Response(JSON.stringify(body), {
          status,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    }),
  );
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <ComplianceOverviewPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ComplianceOverviewPage', () => {
  beforeEach(() => {
    resetHttpClientForTests();
    setTokenProvider(() => 'token');
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('shows the four counts, the newest activity and the overdue hồ sơ', async () => {
    stubSummary({ data: SUMMARY });
    renderPage();

    expect(await screen.findByText('348')).toBeInTheDocument();
    expect(screen.getByText('Hồ sơ chờ duyệt')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('+3 hồ sơ mới hôm nay')).toBeInTheDocument();
    expect(screen.getByText('18')).toBeInTheDocument();
    expect(screen.getByText('512')).toBeInTheDocument();

    const activity = screen.getByRole('link', { name: 'HTX Nông Sản Chư Sê' });
    expect(activity).toHaveAttribute(
      'href',
      '/compliance/applications/11111111-1111-1111-1111-111111111111',
    );
    expect(screen.getByText(/bởi Nguyễn Văn Admin/)).toBeInTheDocument();

    expect(screen.getByText('Công ty TNHH OCOP Việt')).toBeInTheDocument();
    expect(screen.getByText('Đã tồn đọng 28 giờ')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Xử lý ngay' })).toHaveAttribute(
      'href',
      '/compliance/applications/22222222-2222-2222-2222-222222222222',
    );
  });

  it('says so when nothing is overdue or has happened yet', async () => {
    stubSummary({ data: { ...SUMMARY, recentActivity: [], urgentApplications: [] } });
    renderPage();

    expect(await screen.findByText('Không có hồ sơ nào quá hạn xử lý')).toBeInTheDocument();
    expect(screen.getByText('Chưa có hoạt động nào')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Xử lý ngay' })).not.toBeInTheDocument();
  });

  it('shows one error state with a retry when the summary fails', async () => {
    stubSummary({ title: 'boom', status: 500 }, 500);
    renderPage();

    const error = await screen.findByText('Không tải được số liệu tổng quan');
    expect(error).toBeInTheDocument();
    expect(within(document.body).getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
  });
});

describe('compliance format helpers', () => {
  it('words a past instant relative to now', () => {
    const now = new Date('2026-11-06T10:00:00Z');
    expect(formatTimeAgo('2026-11-06T09:50:00Z', 'vi', now)).toBe('10 phút trước');
    expect(formatTimeAgo('2026-11-06T07:00:00Z', 'vi', now)).toBe('3 giờ trước');
  });

  it('derives a short hồ sơ code from the id', () => {
    expect(applicationCode('1a2b3c4d-0000-0000-0000-000000000000')).toBe('HS-1A2B3C4D');
  });
});
