import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';

import { EscrowProtectionCard } from '@/features/checkout';

describe('EscrowProtectionCard (Figma 196:12169)', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders customer protection card with formatted VND amount and guarantees', () => {
    render(
      <MemoryRouter>
        <EscrowProtectionCard amountMinor={1574000} />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('escrow-protection-card')).toBeInTheDocument();
    expect(screen.getByText('Đảm bảo quyền lợi khách hàng')).toBeInTheDocument();
    expect(screen.getByText(/1.574.000/)).toBeInTheDocument();
    expect(screen.getByText('Đổi trả 100% nếu sản phẩm bị lỗi/hư hỏng')).toBeInTheDocument();
    expect(screen.getByText('Sản phẩm OCOP nguồn gốc rõ ràng')).toBeInTheDocument();
    expect(screen.getByText('Tìm hiểu chính sách bảo vệ thanh toán 72 giờ →')).toBeInTheDocument();
  });
});
