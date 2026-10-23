import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { StockReservationExplainer } from '@/features/checkout';

describe('StockReservationExplainer (Figma 497:25912)', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders 3-step explanation of stock reservation mechanism', () => {
    render(<StockReservationExplainer />);

    expect(screen.getByTestId('stock-reservation-explainer')).toBeInTheDocument();
    expect(screen.getByText('Giữ tồn kho hoạt động như thế nào?')).toBeInTheDocument();
    expect(screen.getByText('Khóa tồn kho độc quyền 15 phút')).toBeInTheDocument();
    expect(screen.getByText('Quét mã QR VietQR hoặc Ví điện tử')).toBeInTheDocument();
    expect(screen.getByText('Tự động hoàn kho nếu quá hạn')).toBeInTheDocument();
  });
});
