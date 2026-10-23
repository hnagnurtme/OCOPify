import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { VietQrPaymentModal } from '@/features/checkout';
import type { ActivePaymentInfo, OrderDetailResponse } from '@/features/checkout/types';
import { ToastProvider } from '@/shared/ui';

const mockVerifyMutate = vi.fn();
const mockDevConfirmMutate = vi.fn();
let mockWriteText = vi.fn();
let mockOrderDetailData: Partial<OrderDetailResponse> | null = null;

vi.mock('@/features/checkout/api', () => ({
  useOrderDetail: () => ({
    data: mockOrderDetailData,
    isLoading: false,
    isError: false,
  }),
  useVerifyPayment: () => ({
    mutate: mockVerifyMutate,
    isPending: false,
  }),
  useDevConfirmPayment: () => ({
    mutate: mockDevConfirmMutate,
    isPending: false,
  }),
}));

const mockActivePayment: ActivePaymentInfo = {
  id: 'pay-1',
  numericPaymentCode: 82746,
  method: 'VIETQR',
  provider: 'PAYOS',
  amountMinor: 1574000,
  currency: 'VND',
  status: 'PENDING',
  providerTxnId: 'txn-1',
  expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
  paidAt: null,
  nextAction: {
    type: 'QR_CODE',
    qrPayload:
      '00020101021238540010A00000072701240006970422011212345678905303704540715740005802VN62140810OCOP 827466304C9B1',
    qrImageUrl:
      'https://img.vietqr.io/image/970422-1234567890-compact.png?amount=1574000&addInfo=OCOP%2082746',
    bankName: 'MBBank (Ngân hàng Quân Đội)',
    accountNumber: '1234567890',
    accountHolderName: 'CONG TY CP OCOPIFY VIET NAM',
    transferContent: 'OCOP 82746',
    amountMinor: 1574000,
    expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    checkoutUrl: 'https://pay.payos.vn/web/test-link',
  },
  statementCounterparty: null,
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

describe('VietQrPaymentModal (Figma 453:30578)', () => {
  beforeEach(() => {
    mockVerifyMutate.mockReset();
    mockDevConfirmMutate.mockReset();
    mockWriteText = vi.fn().mockImplementation(() => Promise.resolve());
    mockOrderDetailData = {
      orderCode: 'OCOP-82746',
      status: 'PENDING_PAYMENT',
    };

    // Mock clipboard writeText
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
      <VietQrPaymentModal
        isOpen={false}
        onClose={vi.fn()}
        orderCode="OCOP-82746"
        activePayment={mockActivePayment}
      />,
    );

    expect(screen.queryByTestId('vietqr-modal-overlay')).not.toBeInTheDocument();
  });

  it('renders QR code, amount, and bank transfer credentials when isOpen is true', () => {
    renderModal(
      <VietQrPaymentModal
        isOpen={true}
        onClose={vi.fn()}
        orderCode="OCOP-82746"
        activePayment={mockActivePayment}
      />,
    );

    expect(screen.getByTestId('vietqr-modal-overlay')).toBeInTheDocument();
    expect(screen.getByText('Thanh toán đơn hàng qua VietQR')).toBeInTheDocument();
    expect(screen.getByTestId('vietqr-amount')).toHaveTextContent('1.574.000');
    expect(screen.getByTestId('vietqr-bank-name')).toHaveTextContent('MBBank (Ngân hàng Quân Đội)');
    expect(screen.getByTestId('vietqr-holder-name')).toHaveTextContent(
      'CONG TY CP OCOPIFY VIET NAM',
    );
    expect(screen.getByTestId('vietqr-account-number')).toHaveTextContent('1234567890');
    expect(screen.getByTestId('vietqr-transfer-content')).toHaveTextContent('OCOP 82746');
    expect(screen.getByTestId('vietqr-image')).toHaveAttribute(
      'src',
      mockActivePayment.nextAction?.type === 'QR_CODE'
        ? mockActivePayment.nextAction.qrImageUrl
        : '',
    );
  });

  it('copies bank account number and transfer content to clipboard', () => {
    renderModal(
      <VietQrPaymentModal
        isOpen={true}
        onClose={vi.fn()}
        orderCode="OCOP-82746"
        activePayment={mockActivePayment}
      />,
    );

    const copyAccountBtn = screen.getByTestId('copy-account-btn');
    fireEvent.click(copyAccountBtn);
    expect(mockWriteText).toHaveBeenCalledWith('1234567890');

    const copyContentBtn = screen.getByTestId('copy-content-btn');
    fireEvent.click(copyContentBtn);
    expect(mockWriteText).toHaveBeenCalledWith('OCOP 82746');
  });

  it('calls useVerifyPayment mutation when clicking active inquiry button', () => {
    renderModal(
      <VietQrPaymentModal
        isOpen={true}
        onClose={vi.fn()}
        orderCode="OCOP-82746"
        activePayment={mockActivePayment}
      />,
    );

    const verifyBtn = screen.getByTestId('verify-now-btn');
    fireEvent.click(verifyBtn);

    expect(mockVerifyMutate).toHaveBeenCalledTimes(1);
    expect(mockVerifyMutate).toHaveBeenCalledWith('OCOP-82746', expect.any(Object));
  });

  it('does not render dev mock button or listening banner to keep UI clean and simple', () => {
    renderModal(
      <VietQrPaymentModal
        isOpen={true}
        onClose={vi.fn()}
        orderCode="OCOP-82746"
        activePayment={mockActivePayment}
      />,
    );

    expect(screen.queryByTestId('dev-mock-btn')).not.toBeInTheDocument();
    expect(screen.queryByText(/lắng nghe/i)).not.toBeInTheDocument();
  });

  it('renders paid success screen when order status becomes PAID', () => {
    mockOrderDetailData = {
      orderCode: 'OCOP-82746',
      status: 'PAID',
    };

    renderModal(
      <VietQrPaymentModal
        isOpen={true}
        onClose={vi.fn()}
        orderCode="OCOP-82746"
        activePayment={mockActivePayment}
      />,
    );

    expect(screen.getByTestId('vietqr-paid-state')).toBeInTheDocument();
    expect(screen.getByText('Thanh toán thành công!')).toBeInTheDocument();
    expect(screen.queryByTestId('verify-now-btn')).not.toBeInTheDocument();
  });

  it('triggers onClose when close icon is clicked', () => {
    const onCloseMock = vi.fn();
    renderModal(
      <VietQrPaymentModal
        isOpen={true}
        onClose={onCloseMock}
        orderCode="OCOP-82746"
        activePayment={mockActivePayment}
      />,
    );

    const closeBtn = screen.getByRole('button', { name: /Đóng modal/i });
    fireEvent.click(closeBtn);

    expect(onCloseMock).toHaveBeenCalledTimes(1);
  });
});
