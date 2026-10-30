import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';

import { HelpAndPoliciesPage } from '@/features/home/pages/help-policies-page';
import { ToastProvider } from '@/shared/ui';

function renderHelpPage(initialRoute: string): ReactNode {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <MemoryRouter initialEntries={[initialRoute]}>
          <Routes>
            <Route path="/help" element={<HelpAndPoliciesPage />} />
            <Route path="/policies/:policySlug" element={<HelpAndPoliciesPage />} />
            <Route path="/ocop-standards" element={<HelpAndPoliciesPage />} />
            <Route path="/about" element={<HelpAndPoliciesPage />} />
            <Route path="/terms" element={<HelpAndPoliciesPage />} />
            <Route path="/privacy" element={<HelpAndPoliciesPage />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}

describe('HelpAndPoliciesPage - Comprehensive Navigation & Content (TDD)', () => {
  afterEach(() => {
    cleanup();
  });

  it('khi truy cập /policies/quality: hiển thị cơ chế Bảo vệ 72 giờ và 4 bước quy trình', () => {
    render(renderHelpPage('/policies/quality'));

    expect(
      screen.getByRole('heading', {
        name: /Bảo vệ Thanh toán 72 Giờ & Cam kết Chất lượng Nông sản/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Quy trình 4 Bước Bảo vệ Thanh toán 72 Giờ/i)).toBeInTheDocument();
    expect(screen.getByText(/72 giờ kiểm tra sản phẩm/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Date Mới > 50%/i })).toBeInTheDocument();
  });

  it('khi truy cập /policies/returns: hiển thị 2 luồng hoàn tiền (Voucher 100% vs Ngân hàng)', () => {
    render(renderHelpPage('/policies/returns'));

    expect(
      screen.getByRole('heading', {
        name: /Chính Sách Đổi Trả, Hoàn Tiền & Vận Chuyển Đặc Sản/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Hoàn tiền 100% bằng Voucher \(Không cần trả hàng\)/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Trả Hàng & Hoàn Tiền Vào Tài Khoản Ngân Hàng/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Chính Sách Vận Chuyển Đặc Sản & Phân Vùng Giao Hàng/i),
    ).toBeInTheDocument();
  });

  it('khi truy cập /ocop-standards: hiển thị cẩm nang phân hạng sao OCOP 3–4–5 sao', () => {
    render(renderHelpPage('/ocop-standards'));

    expect(
      screen.getByRole('heading', {
        name: /Cẩm Nang Phân Hạng Sao OCOP & Giới Thiệu OCOPify/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/OCOP 3 Sao - Đặc sản địa phương/i)).toBeInTheDocument();
    expect(screen.getByText(/OCOP 4 Sao - Tiêu chuẩn quốc gia/i)).toBeInTheDocument();
    expect(screen.getByText(/OCOP 5 Sao - Tinh hoa Quốc gia/i)).toBeInTheDocument();
    expect(screen.getByText(/Sứ Mệnh Của OCOPify/i)).toBeInTheDocument();
  });

  it('khi truy cập /help: hiển thị FAQ và cho phép tìm kiếm lọc câu hỏi theo từ khóa', () => {
    render(renderHelpPage('/help'));

    expect(
      screen.getByRole('heading', { name: /Câu Hỏi Thường Gặp \(FAQ\)/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Thời gian bảo vệ 72 giờ hoạt động như thế nào\?/i),
    ).toBeInTheDocument();

    // Tìm kiếm từ khóa "voucher"
    const searchInput = screen.getByPlaceholderText(/Tìm câu hỏi, từ khóa/i);
    fireEvent.change(searchInput, { target: { value: 'voucher' } });

    // Câu hỏi liên quan voucher vẫn còn
    expect(
      screen.getByText(/Voucher hoàn tiền 100% \(mã RFD-...\) sử dụng ra sao\?/i),
    ).toBeInTheDocument();
  });

  it('khi truy cập /terms: hiển thị Điều khoản sử dụng OCOPify', () => {
    render(renderHelpPage('/terms'));

    expect(
      screen.getByRole('heading', { name: /Điều Khoản Sử Dụng OCOPify/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Tài khoản & Bảo mật/i)).toBeInTheDocument();
    expect(screen.getByText(/Đặt hàng & Giá niêm yết/i)).toBeInTheDocument();
  });

  it('khi truy cập /privacy: hiển thị Chính sách bảo mật thông tin', () => {
    render(renderHelpPage('/privacy'));

    expect(
      screen.getByRole('heading', { name: /Chính Sách Bảo Mật Thông Tin/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Bảo mật thông tin thanh toán/i)).toBeInTheDocument();
    expect(screen.getByText(/Cam kết không chia sẻ dữ liệu/i)).toBeInTheDocument();
  });

  it('khi chuyển đổi tab sidebar: điều hướng mượt mà và cập nhật nội dung tương ứng', () => {
    render(renderHelpPage('/policies/quality'));

    expect(
      screen.getByRole('heading', {
        name: /Bảo vệ Thanh toán 72 Giờ & Cam kết Chất lượng Nông sản/i,
      }),
    ).toBeInTheDocument();

    // Click vào tab "Chính sách bảo mật" trong sidebar
    const privacyTabBtn = screen.getByRole('button', { name: /Chính sách bảo mật/i });
    fireEvent.click(privacyTabBtn);

    // Nội dung đổi sang Chính Sách Bảo Mật Thông Tin
    expect(
      screen.getByRole('heading', { name: /Chính Sách Bảo Mật Thông Tin/i }),
    ).toBeInTheDocument();
  });

  it('ngôn ngữ hiển thị tuân thủ quy chuẩn: không dùng từ tiếng Anh Escrow trên trang giao diện', () => {
    const { container } = render(renderHelpPage('/policies/quality'));

    // Kiểm tra không xuất hiện từ "Escrow" trong toàn bộ text hiển thị
    const textContent = container.textContent;
    expect(textContent).not.toMatch(/\bEscrow\b/i);
  });
});
