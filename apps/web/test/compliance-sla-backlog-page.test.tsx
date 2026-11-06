import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SlaBacklogPage } from '@/features/compliance-review';
import {
  isEscalationToday,
  slaWorkState,
  splitOverdue,
} from '@/features/compliance-review/sla-backlog';
import { resetHttpClientForTests, setTokenProvider } from '@/lib/http/client';
import { ToastProvider } from '@/shared/ui';

/*
 * `/compliance/applications/sla` (Figma `504:50363`, plan/10 4a, DR-0044 §6):
 * the backlog reads its filters from the URL, labels each row's state from
 * the hold and the assignment, and escalates the selected rows in one call.
 */

const REVIEWER = { id: '11111111-1111-1111-1111-111111111111', fullName: 'Nguyễn Minh Anh' };

const ROW = {
  id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  legalName: 'HTX Nông sản Cầu Đất',
  status: 'SUBMITTED',
  submittedAt: '2026-09-30T01:12:00.000Z',
  reviewDueAt: '2026-10-01T01:12:00.000Z',
  overdueMinutes: 31 * 60 + 42,
  severity: 'CRITICAL',
  reviewHoldStatus: null,
  assignedReviewer: REVIEWER,
  escalatedAt: null,
  escalatedToName: null,
};

const ESCALATED_ROW = {
  ...ROW,
  id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
  legalName: 'HTX Mật ong Tây Bắc',
  overdueMinutes: 54 * 60 + 49,
  severity: 'HIGH',
  reviewHoldStatus: 'ON_HOLD',
  escalatedAt: '2026-10-01T10:00:00.000Z',
  escalatedToName: 'Quản trị tổng',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('SlaBacklogPage', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    resetHttpClientForTests();
    setTokenProvider(() => 'token');
    fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url.includes('/api/v1/compliance/sla-backlog/stats')) {
        return Promise.resolve(
          json({
            data: {
              backlog: 18,
              awaitingEscalation: 4,
              escalated: 7,
              dueSoon: 6,
              nextEscalationAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
            },
          }),
        );
      }
      if (url.includes('/api/v1/compliance/sla-backlog')) {
        return Promise.resolve(
          json({
            data: [ROW, ESCALATED_ROW],
            meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
          }),
        );
      }
      if (url.includes('/api/v1/compliance/reviewers')) {
        return Promise.resolve(json({ data: [{ ...REVIEWER, isHead: false }] }));
      }
      if (url.includes('/api/v1/compliance/applications/escalation') && init?.method === 'POST') {
        return Promise.resolve(json({ data: { escalatedIds: [ROW.id], skippedIds: [] } }));
      }
      throw new Error(`Unmocked fetch call to ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  function renderPage(entry = '/compliance/applications/sla') {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <MemoryRouter initialEntries={[entry]}>
            <SlaBacklogPage />
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>,
    );
  }

  it('shows the four counts, the 17:00 warning and each row in Figma words', async () => {
    renderPage();

    expect(await screen.findByText('HTX Nông sản Cầu Đất')).toBeInTheDocument();
    expect(screen.getByText('Tổng backlog')).toBeInTheDocument();
    expect(await screen.findByText('18')).toBeInTheDocument();
    expect(screen.getByText('4 hồ sơ quá hạn trên 48 giờ chưa leo thang')).toBeInTheDocument();

    const table = within(screen.getByRole('table'));
    expect(table.getByText('31 giờ 42 phút')).toBeInTheDocument();
    expect(table.getByText('Nghiêm trọng')).toBeInTheDocument();
    expect(table.getByText('Đang thẩm định')).toBeInTheDocument();
    expect(table.getByText('Tạm giữ')).toBeInTheDocument();
    expect(table.getByText('Đã gửi TP')).toBeInTheDocument();
    expect(table.getByText('Chưa gửi')).toBeInTheDocument();
  });

  it('sends the URL filters to the server', async () => {
    renderPage(
      '/compliance/applications/sla?severity=HIGH&overdue=FROM_24H_TO_72H&reviewer=UNASSIGNED',
    );
    await screen.findByText('HTX Nông sản Cầu Đất');

    const listUrl = fetchMock.mock.calls
      .map((call) => String(call[0]))
      .find((url) => url.includes('/sla-backlog?'));
    expect(listUrl).toContain('severity=HIGH');
    expect(listUrl).toContain('overdue=FROM_24H_TO_72H');
    expect(listUrl).toContain('reviewerId=UNASSIGNED');
  });

  it('escalates only the selected rows that are not escalated yet', async () => {
    renderPage();
    await screen.findByText('HTX Nông sản Cầu Đất');

    const escalate = screen.getByRole('button', { name: 'Leo thang đã chọn' });
    expect(escalate).toBeDisabled();
    // The escalated row has no checkbox: it cannot be escalated twice.
    expect(screen.queryByLabelText('Chọn hồ sơ HTX Mật ong Tây Bắc')).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Chọn hồ sơ HTX Nông sản Cầu Đất'));
    fireEvent.click(screen.getByRole('button', { name: 'Leo thang đã chọn (1)' }));

    await waitFor(() => {
      const call = fetchMock.mock.calls.find((entry) =>
        String(entry[0]).includes('/applications/escalation'),
      );
      expect(call).toBeDefined();
      const body = (call?.[1] as RequestInit | undefined)?.body;
      expect(typeof body === 'string' ? JSON.parse(body) : null).toEqual({
        applicationIds: [ROW.id],
      });
    });
    expect(await screen.findByText('Đã leo thang 1 hồ sơ lên Trưởng phòng')).toBeInTheDocument();
  });
});

describe('SLA backlog helpers', () => {
  it('labels the work state: a hold wins, then the assignment', () => {
    expect(slaWorkState({ reviewHoldStatus: null, assignedReviewer: null })).toBe('NEW');
    expect(slaWorkState({ reviewHoldStatus: null, assignedReviewer: REVIEWER })).toBe('IN_REVIEW');
    expect(
      slaWorkState({ reviewHoldStatus: 'AWAITING_CROSSCHECK', assignedReviewer: REVIEWER }),
    ).toBe('AWAITING_CROSSCHECK');
  });

  it('splits overdue minutes into hours and padded minutes', () => {
    expect(splitOverdue(24 * 60 + 34)).toEqual({ hours: 24, minutes: '34' });
    expect(splitOverdue(26 * 60 + 9)).toEqual({ hours: 26, minutes: '09' });
  });

  it('knows whether the next 17:00 is today in Vietnam', () => {
    const now = new Date('2026-11-06T03:00:00Z'); // 10:00 in Hà Nội
    expect(isEscalationToday('2026-11-06T10:00:00Z', now)).toBe(true);
    expect(isEscalationToday('2026-11-07T10:00:00Z', now)).toBe(false);
  });
});
