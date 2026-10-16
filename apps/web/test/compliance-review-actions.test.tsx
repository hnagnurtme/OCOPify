import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { VENDOR_APPLICATION_STEPS } from '@repo/shared-types';

import { RejectModal } from '@/features/compliance-review/components/reject-modal';
import { RevisionModal } from '@/features/compliance-review/components/revision-modal';
import { isOverdue, slaState } from '@/features/compliance-review/sla';
import { resetHttpClientForTests } from '@/lib/http/client';
import { ToastProvider } from '@/shared/ui';

/*
 * The two modals that end or redirect a cooperative's application, plus the SLA
 * helper the queue tints rows with. All three are places where being merely
 * nearly right costs somebody their application.
 */

const mockRequestInfo = vi.fn();
const mockReject = vi.fn();

vi.mock('@/features/compliance-review/api/use-review-actions', () => ({
  useRequestInfo: () => ({ mutate: mockRequestInfo, isPending: false }),
  useRejectApplication: () => ({ mutate: mockReject, isPending: false }),
  useAcceptApplication: () => ({ mutate: vi.fn(), isPending: false }),
}));

function wrap(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>{ui}</ToastProvider>
    </QueryClientProvider>,
  );
}

describe('RevisionModal', () => {
  beforeEach(() => {
    resetHttpClientForTests();
    mockRequestInfo.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  /*
   * The tick list comes from the same step map the wizard highlights from. A
   * second, hand-written list here is how an admin ends up flagging a field the
   * applicant never sees marked, which turns a correction into a dead end.
   */
  it('offers exactly the fields the wizard can highlight', () => {
    wrap(<RevisionModal applicationId="app-1" onClose={() => undefined} />);

    const expected = VENDOR_APPLICATION_STEPS.flatMap((step) => step.fields);
    const checkboxes = screen.getAllByRole('checkbox');

    expect(checkboxes).toHaveLength(expected.length);
  });

  it('refuses a message shorter than the backend accepts', () => {
    wrap(<RevisionModal applicationId="app-1" onClose={() => undefined} />);

    const submit = screen.getByRole('button', { name: 'Gửi yêu cầu' });
    expect(submit).toBeDisabled();

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Thiếu ảnh ĐKKD' } });
    expect(submit).toBeEnabled();
  });

  it('sends the ticked fields with the message, and omits them when none are ticked', () => {
    wrap(<RevisionModal applicationId="app-1" onClose={() => undefined} />);

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Thiếu ảnh ĐKKD' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu' }));

    const [body] = (mockRequestInfo.mock.calls[0] ?? []) as [
      { message: string; requestedChanges?: { fields?: string[] } } | undefined,
    ];
    expect(body?.message).toBe('Thiếu ảnh ĐKKD');
    // Nothing ticked: the key is absent rather than an empty array, which would
    // make the wizard claim something was flagged and highlight nothing.
    expect(body?.requestedChanges).toBeUndefined();
  });
});

describe('RejectModal', () => {
  beforeEach(() => {
    resetHttpClientForTests();
    mockReject.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('asks a second time before ending the application', () => {
    wrap(<RejectModal applicationId="app-1" onClose={() => undefined} />);

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'Mã số thuế không khớp ĐKKD' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Từ chối hồ sơ' }));

    // The first click only arms the confirm step; nothing has been sent.
    expect(mockReject).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận từ chối' }));
    expect(mockReject).toHaveBeenCalledTimes(1);
    expect((mockReject.mock.calls[0]?.[0] as { reason: string }).reason).toBe(
      'Mã số thuế không khớp ĐKKD',
    );
  });
});

describe('SLA state', () => {
  it('counts the hours left, and the hours past, from the due date', () => {
    const inSixHours = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString();
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();

    expect(slaState(inSixHours)).toEqual({ kind: 'remaining', hours: 6 });
    expect(slaState(twoHoursAgo)).toEqual({ kind: 'overdue', hours: 2 });
    expect(slaState(null).kind).toBe('none');
  });

  /*
   * A decided application cannot be late: its clock stopped when somebody
   * acted. Tinting those rows red would fill the queue with alarms nobody can
   * clear.
   */
  it('does not call a decided application overdue', () => {
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();

    expect(isOverdue(twoHoursAgo, 'SUBMITTED')).toBe(true);
    expect(isOverdue(twoHoursAgo, 'ACCEPTED')).toBe(false);
    expect(isOverdue(twoHoursAgo, 'REJECTED')).toBe(false);
  });
});
