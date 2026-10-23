import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OrderLedgerStatementModal } from '@/features/checkout';
import type { OrderStatementDisputeResponse } from '@/features/checkout/types';
import { ToastProvider } from '@/shared/ui';

let mockStatementData: OrderStatementDisputeResponse | null = null;
let mockIsLoading = false;
let mockIsError = false;
let mockWriteText = vi.fn();

vi.mock('@/features/checkout/api', () => ({
  useOrderStatement: () => ({
    data: mockStatementData,
    isLoading: mockIsLoading,
    isError: mockIsError,
  }),
}));

const mockLedgerStatement: OrderStatementDisputeResponse = {
  orderCode: 'OCOP-82746',
  orderStatus: 'PAID',
  grandTotalMinor: 1574000,
  ledgerIntegrityVerified: true,
  totalLedgerEntries: 2,
  ledgerEntries: [
    {
      id: 'entry-1',
      sequenceNo: 1,
      transactionRef: 'TXN-82746-1',
      entryType: 'PAYMENT_IN_ESCROW',
      direction: 'CREDIT',
      accountBucket: 'PLATFORM_ESCROW',
      amountMinor: 1574000,
      balanceBeforeMinor: 0,
      balanceAfterMinor: 1574000,
      provider: 'PAYOS',
      providerTxnId: 'payos-txn-1',
      bankReferenceCode: 'FT26101899',
      counterpartySnapshot: null,
      description: 'Nhận tiền thanh toán VietQR vào quỹ ký quỹ Escrow',
      prevEntryHash: '0000000000000000000000000000000000000000000000000000000000000000',
      entryHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'entry-2',
      sequenceNo: 2,
      transactionRef: 'TXN-82746-2',
      entryType: 'ESCROW_RELEASE_TO_VENDOR',
      direction: 'DEBIT',
      accountBucket: 'PLATFORM_ESCROW',
      amountMinor: 520000,
      balanceBeforeMinor: 1574000,
      balanceAfterMinor: 1054000,
      provider: null,
      providerTxnId: null,
      bankReferenceCode: null,
      counterpartySnapshot: null,
      description: 'Giải ngân tiền kiện 1 cho HTX Trà Bồng',
      prevEntryHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      entryHash: 'ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb',
      createdAt: new Date().toISOString(),
    },
  ],
  stateTimeline: [],
};

function renderModal(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>{ui}</ToastProvider>
    </QueryClientProvider>,
  );
}

describe('OrderLedgerStatementModal', () => {
  beforeEach(() => {
    mockStatementData = mockLedgerStatement;
    mockIsLoading = false;
    mockIsError = false;
    mockWriteText = vi.fn().mockImplementation(() => Promise.resolve());

    Object.assign(navigator, {
      clipboard: {
        writeText: mockWriteText,
      },
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('does not render modal when isOpen is false', () => {
    renderModal(
      <OrderLedgerStatementModal isOpen={false} onClose={vi.fn()} orderCode="OCOP-82746" />,
    );

    expect(screen.queryByTestId('ledger-statement-modal-overlay')).not.toBeInTheDocument();
  });

  it('renders modal with cryptographic tamper-proof badge when verified', () => {
    renderModal(
      <OrderLedgerStatementModal isOpen={true} onClose={vi.fn()} orderCode="OCOP-82746" />,
    );

    expect(screen.getByTestId('ledger-statement-modal-overlay')).toBeInTheDocument();
    expect(screen.getByText('Sao kê Sổ cái Bất biến & Bằng chứng Đối soát')).toBeInTheDocument();
    expect(screen.getByTestId('ledger-integrity-banner')).toBeInTheDocument();
    expect(screen.getByTestId('ledger-verified-badge')).toHaveTextContent('VERIFIED');
  });

  it('renders double-entry ledger rows and copies entry hash to clipboard', () => {
    renderModal(
      <OrderLedgerStatementModal isOpen={true} onClose={vi.fn()} orderCode="OCOP-82746" />,
    );

    expect(screen.getByTestId('ledger-entry-row-1')).toBeInTheDocument();
    expect(screen.getByTestId('ledger-entry-row-2')).toBeInTheDocument();

    expect(screen.getByText('PAYMENT_IN_ESCROW')).toBeInTheDocument();
    expect(screen.getByText('ESCROW_RELEASE_TO_VENDOR')).toBeInTheDocument();

    const copyBtn = screen.getByTitle(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
    fireEvent.click(copyBtn);

    expect(mockWriteText).toHaveBeenCalledWith(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
  });

  it('renders error state when statement fetch fails', () => {
    mockStatementData = null;
    mockIsError = true;

    renderModal(
      <OrderLedgerStatementModal isOpen={true} onClose={vi.fn()} orderCode="OCOP-82746" />,
    );

    expect(screen.getByTestId('ledger-error-state')).toBeInTheDocument();
    expect(screen.getByText('Không thể tải sao kê sổ cái lúc này.')).toBeInTheDocument();
  });
});
