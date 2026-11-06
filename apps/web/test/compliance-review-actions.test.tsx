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

    // `bankName` is the label saved from `bankCode`: one tick, flagging both.
    const expected = VENDOR_APPLICATION_STEPS.flatMap((step) => step.fields).filter(
      (field) => field !== 'bankName',
    );
    const checkboxes = screen.getAllByRole('checkbox');

    expect(checkboxes).toHaveLength(expected.length);
  });

  it('flags the bank code and the bank name with one tick', () => {
    wrap(<RevisionModal applicationId="app-1" onClose={() => undefined} />);

    fireEvent.click(screen.getByRole('checkbox', { name: 'Ngân hàng' }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Sai ngân hàng' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu' }));

    const [body] = (mockRequestInfo.mock.calls[0] ?? []) as [
      { requestedChanges?: { fields?: string[] } } | undefined,
    ];
    expect(body?.requestedChanges?.fields).toEqual(['bankCode', 'bankName']);
  });

  it('needs at least one tick and a message the backend accepts', () => {
    wrap(<RevisionModal applicationId="app-1" onClose={() => undefined} />);

    const submit = screen.getByRole('button', { name: 'Gửi yêu cầu' });
    expect(submit).toBeDisabled();

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Thiếu ảnh ĐKKD' } });
    // Figma marks the list "(Bắt buộc)": a message alone is not enough.
    expect(submit).toBeDisabled();

    const [firstBox] = screen.getAllByRole('checkbox');
    if (firstBox === undefined) throw new Error('no checkbox rendered');
    fireEvent.click(firstBox);
    expect(submit).toBeEnabled();
  });

  it('sends the ticked fields with the message', () => {
    wrap(<RevisionModal applicationId="app-1" onClose={() => undefined} />);

    const firstField = VENDOR_APPLICATION_STEPS.flatMap((step) => step.fields)[0];
    const [firstBox] = screen.getAllByRole('checkbox');
    if (firstBox === undefined) throw new Error('no checkbox rendered');
    fireEvent.click(firstBox);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Thiếu ảnh ĐKKD' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu' }));

    const [body] = (mockRequestInfo.mock.calls[0] ?? []) as [
      { message: string; requestedChanges?: { fields?: string[] } } | undefined,
    ];
    expect(body?.message).toBe('Thiếu ảnh ĐKKD');
    expect(body?.requestedChanges?.fields).toEqual([firstField]);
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

  it('keeps the final-action warning on screen and waits for a reason', () => {
    wrap(<RejectModal applicationId="app-1" onClose={() => undefined} />);

    expect(screen.getByText(/từ chối vĩnh viễn hồ sơ/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xác nhận Từ chối' })).toBeDisabled();
  });

  it('folds the chosen reason and the detail into the existing reason string', () => {
    wrap(<RejectModal applicationId="app-1" onClose={() => undefined} />);

    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'INFORMATION_MISMATCH' } });
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'Mã số thuế không khớp ĐKKD' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận Từ chối' }));

    expect(mockReject).toHaveBeenCalledTimes(1);
    expect((mockReject.mock.calls[0]?.[0] as { reason: string }).reason).toBe(
      'Thông tin kê khai không khớp giấy tờ: Mã số thuế không khớp ĐKKD',
    );
  });

  it('asks for details when the reason is "Khác"', () => {
    wrap(<RejectModal applicationId="app-1" onClose={() => undefined} />);

    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'OTHER' } });
    const confirm = screen.getByRole('button', { name: 'Xác nhận Từ chối' });
    expect(confirm).toBeDisabled();

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Hồ sơ trùng lặp' } });
    expect(confirm).toBeEnabled();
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
