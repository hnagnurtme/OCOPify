import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ProductDetailItem, ProductReviewsResponse } from '@/features/products';
import { TabProductReviews } from '@/features/products/components/tabs/tab-product-reviews';
import { ProductReviewModal } from '@/features/profile/components/product-review-modal';
import { ToastProvider } from '@/shared/ui';

// Mock review mutation
const mockCreateReviewMutate = vi.fn();
const mockIsPending = false;
vi.mock('@/features/profile/api/use-create-product-review', () => ({
  useCreateProductReview: () => ({
    mutate: mockCreateReviewMutate,
    isPending: mockIsPending,
  }),
  useUploadReviewMedia: () => ({
    mutateAsync: vi.fn().mockImplementation((arg: { file: File } | File) => {
      const fileName = 'file' in arg ? arg.file.name : arg.name;
      return Promise.resolve(`https://pub-r2.ocopify.vn/reviews/${fileName}`);
    }),
  }),
}));

// Mock toast
const mockShowToast = vi.fn();
vi.mock('@/shared/ui', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    useToast: () => ({
      showToast: mockShowToast,
    }),
  };
});

// Mock product reviews query hook for TabProductReviews
const mockReviewsResponse: ProductReviewsResponse = {
  data: [
    {
      id: 'rev-1',
      reviewerName: 'Nguyễn Văn A',
      reviewerAvatarUrl: null,
      rating: 5,
      content: 'Chè Shan Tuyết rất thơm ngon, chuẩn chất lượng OCOP 5 sao.',
      media: [
        { type: 'IMAGE', url: 'https://images.unsplash.com/photo-1' },
        { type: 'IMAGE', url: 'https://images.unsplash.com/photo-2' },
      ],
      variantName: 'Hộp 200g',
      isVerifiedPurchase: true,
      helpfulCount: 5,
      vendorReply: null,
      createdAt: '2026-10-25T10:00:00Z',
    },
    {
      id: 'rev-2',
      reviewerName: 'Trần Thị B',
      reviewerAvatarUrl: null,
      rating: 4,
      content: 'Giao hàng nhanh, đóng gói cẩn thận.',
      media: [],
      variantName: null,
      isVerifiedPurchase: true,
      helpfulCount: 2,
      vendorReply: null,
      createdAt: '2026-10-24T08:00:00Z',
    },
  ],
  summary: {
    averageRating: 4.8,
    totalReviews: 2,
    breakdown: { 5: 1, 4: 1, 3: 0, 2: 0, 1: 0 },
    mediaCount: 1,
  },
  meta: { page: 1, limit: 10, total: 2, totalPages: 1 },
};

const mockUseProductReviews = vi
  .fn<(slug: string, params?: unknown) => { data: ProductReviewsResponse; isLoading: boolean }>()
  .mockReturnValue({
    data: mockReviewsResponse,
    isLoading: false,
  });

vi.mock('@/features/products/api/use-product-reviews', () => ({
  useProductReviews: (slug: string, params?: unknown) => mockUseProductReviews(slug, params),
}));

function renderWithProviders(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

const mockProductItem: ProductDetailItem = {
  id: 'prod-123',
  slug: 'tra-shan-tuyet-yen-bai',
  name: 'Trà Shan Tuyết Cổ Thụ Suối Giàng',
  summary: 'Trà cổ thụ trăm tuổi',
  description: 'Trà OCOP 5 sao',
  ocopStarRating: 5,
  priceMinor: 250000,
  currencyCode: 'VND',
  soldCount: 100,
  ratingAverage: 4.8,
  ratingCount: 2,
  defaultVariantId: 'var-1',
  defaultVariantName: 'Hộp 200g',
  thumbnail: null,
  images: [],
  origin: {
    provinceCode: 'YB',
    provinceName: 'Yên Bái',
    regionCode: 'TDMNPB',
    regionName: 'Tây Bắc',
  },
  vendor: {
    id: 'ven-1',
    slug: 'htx-suoi-giang',
    displayName: 'HTX Suối Giàng',
  },
  category: {
    id: 'cat-1',
    slug: 'tra-che',
    name: 'Trà & Chè',
    parentId: null,
  },
  variants: [],
  certification: {
    starRating: 5,
    certificateNumber: 'OCOP-YB-2026-001',
    issuingAuthority: 'UBND Tỉnh Yên Bái',
    issuedAt: '2026-01-01',
    expiresAt: '2029-01-01',
    documentUrl: null,
  },
};

describe('Product Photo Reviews & Verified Purchase (TDD)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  describe('ProductReviewModal with Photo Uploads', () => {
    it('F1: hiển thị khu vực tải ảnh thực tế (0/3 ảnh) và cho phép chọn ảnh preview', async () => {
      renderWithProviders(
        <ProductReviewModal
          isOpen={true}
          onClose={vi.fn()}
          productId="prod-123"
          productName="Trà Shan Tuyết"
          orderCode="OCOP-20261029-001"
        />,
      );

      // Verify header & photo upload container
      expect(screen.getByText(/Hình ảnh thực tế/i)).toBeInTheDocument();
      expect(screen.getByText(/0\/3 ảnh/i)).toBeInTheDocument();

      const fileInput = screen.getByTestId('review-media-file-input');
      expect(fileInput).toBeInTheDocument();

      const validFile1 = new File(['image-bytes-1'], 'photo1.jpg', { type: 'image/jpeg' });
      const validFile2 = new File(['image-bytes-2'], 'photo2.png', { type: 'image/png' });

      fireEvent.change(fileInput, { target: { files: [validFile1, validFile2] } });

      await waitFor(() => {
        expect(screen.getByText(/2\/3 ảnh/i)).toBeInTheDocument();
      });

      // Preview thumbnails should be rendered
      const removeButtons = screen.getAllByRole('button', { name: /Xóa ảnh/i });
      expect(removeButtons).toHaveLength(2);
    });

    it('F2: cho phép xóa ảnh đã chọn trước đó và cập nhật lại bộ đếm số lượng', async () => {
      renderWithProviders(
        <ProductReviewModal
          isOpen={true}
          onClose={vi.fn()}
          productId="prod-123"
          productName="Trà Shan Tuyết"
          orderCode="OCOP-20261029-001"
        />,
      );

      const fileInput = screen.getByTestId('review-media-file-input');
      const validFile = new File(['test-bytes'], 'photo.jpg', { type: 'image/jpeg' });
      fireEvent.change(fileInput, { target: { files: [validFile] } });

      await waitFor(() => {
        expect(screen.getByText(/1\/3 ảnh/i)).toBeInTheDocument();
      });

      const removeBtn = screen.getByRole('button', { name: /Xóa ảnh/i });
      fireEvent.click(removeBtn);

      await waitFor(() => {
        expect(screen.getByText(/0\/3 ảnh/i)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Xóa ảnh/i })).not.toBeInTheDocument();
      });
    });

    it('F3: hiển thị Toast lỗi khi chọn quá 3 ảnh hoặc file lớn hơn 5MB', () => {
      renderWithProviders(
        <ProductReviewModal
          isOpen={true}
          onClose={vi.fn()}
          productId="prod-123"
          productName="Trà Shan Tuyết"
          orderCode="OCOP-20261029-001"
        />,
      );

      const fileInput = screen.getByTestId('review-media-file-input');

      // Test oversized file (> 5MB)
      const oversizedFile = new File(['x'.repeat(100)], 'large.jpg', { type: 'image/jpeg' });
      Object.defineProperty(oversizedFile, 'size', { value: 6 * 1024 * 1024 });

      fireEvent.change(fileInput, { target: { files: [oversizedFile] } });

      expect(mockShowToast).toHaveBeenCalledWith({
        type: 'error',
        message: 'Dung lượng mỗi ảnh không được vượt quá 5MB.',
      });

      // Test exceeding 3 photos
      const files = [
        new File(['1'], '1.jpg', { type: 'image/jpeg' }),
        new File(['2'], '2.jpg', { type: 'image/jpeg' }),
        new File(['3'], '3.jpg', { type: 'image/jpeg' }),
        new File(['4'], '4.jpg', { type: 'image/jpeg' }),
      ];
      fireEvent.change(fileInput, { target: { files } });

      expect(mockShowToast).toHaveBeenCalledWith({
        type: 'error',
        message: 'Chỉ được tải lên tối đa 3 ảnh thực tế.',
      });
    });

    it('F4: gửi danh sách media trong payload mutation khi bấm Hoàn tất Đánh giá', async () => {
      renderWithProviders(
        <ProductReviewModal
          isOpen={true}
          onClose={vi.fn()}
          productId="prod-123"
          productName="Trà Shan Tuyết"
          orderCode="OCOP-20261029-001"
          initialRating={5}
          initialContent="Trà rất đậm vị, thơm ngon tuyệt hảo!"
        />,
      );

      const fileInput = screen.getByTestId('review-media-file-input');
      const validFile = new File(['pic-bytes'], 'tea.jpg', { type: 'image/jpeg' });
      fireEvent.change(fileInput, { target: { files: [validFile] } });

      await waitFor(() => {
        expect(screen.getByText(/1\/3 ảnh/i)).toBeInTheDocument();
      });

      const submitBtn = screen.getByTestId('submit-product-review-btn');
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(mockCreateReviewMutate).toHaveBeenCalled();
      });

      const firstCallArgs = mockCreateReviewMutate.mock.calls[0] as [
        {
          productId: string;
          orderCode: string;
          rating: number;
          content: string;
          media: { type: string; url: string; thumbnailUrl: string }[];
        },
      ];
      const payload = firstCallArgs[0];
      expect(payload.productId).toBe('prod-123');
      expect(payload.orderCode).toBe('OCOP-20261029-001');
      expect(payload.rating).toBe(5);
      expect(payload.content).toBe('Trà rất đậm vị, thơm ngon tuyệt hảo!');
      expect(payload.media).toHaveLength(1);
      expect(payload.media[0]?.type).toBe('IMAGE');
      expect(payload.media[0]?.url).toContain('tea.jpg');
    });

    it('F5: pre-populate ảnh cũ khi mở ở chế độ chỉnh sửa đánh giá (isEditMode)', () => {
      const initialMedia = [
        { type: 'IMAGE' as const, url: 'https://images.unsplash.com/old-photo-1' },
      ];

      renderWithProviders(
        <ProductReviewModal
          isOpen={true}
          onClose={vi.fn()}
          productId="prod-123"
          productName="Trà Shan Tuyết"
          orderCode="OCOP-20261029-001"
          initialRating={5}
          initialContent="Đánh giá cũ"
          initialMedia={initialMedia}
          isEditMode={true}
        />,
      );

      expect(screen.getByText(/Chỉnh sửa đánh giá/i)).toBeInTheDocument();
      expect(screen.getByText(/1\/3 ảnh/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Xóa ảnh/i })).toBeInTheDocument();
    });
  });

  describe('TabProductReviews with Verified Badge & Photo Lightbox', () => {
    it('F6: hiển thị huy hiệu "Đã mua hàng", nút lọc "Có hình ảnh" và trigger lọc', () => {
      renderWithProviders(<TabProductReviews product={mockProductItem} />);

      // Filter buttons should all be visible
      expect(screen.getByTestId('review-filter-all')).toBeInTheDocument();
      expect(screen.getByTestId('review-filter-star-5')).toBeInTheDocument();
      const mediaFilterBtn = screen.getByTestId('review-filter-has-media');
      expect(mediaFilterBtn).toBeInTheDocument();
      expect(mediaFilterBtn).toHaveTextContent(/Có hình ảnh/i);

      // Verified purchase badge
      const verifiedBadges = screen.getAllByTestId('verified-purchase-badge');
      expect(verifiedBadges.length).toBeGreaterThanOrEqual(1);
      expect(verifiedBadges[0]).toHaveTextContent(/^Đã mua hàng$/);

      // Click "Có hình ảnh" filter
      fireEvent.click(mediaFilterBtn);

      expect(mockUseProductReviews).toHaveBeenCalledWith(
        'tra-shan-tuyet-yen-bai',
        expect.objectContaining({
          hasMedia: true,
          rating: undefined,
        }),
      );
    });

    it('hiển thị ảnh người đánh giá, quay về chữ cái đầu khi không có ảnh hoặc ảnh hỏng', () => {
      const [first, second] = mockReviewsResponse.data;
      if (!first || !second) throw new Error('missing fixture');
      const original = first.reviewerAvatarUrl;
      first.reviewerAvatarUrl = 'https://images.test/a.png';
      try {
        renderWithProviders(<TabProductReviews product={mockProductItem} />);

        const photo = screen.getByRole('img', { name: first.reviewerName });
        expect(photo).toHaveAttribute('src', 'https://images.test/a.png');
        expect(screen.getByText('T')).toBeInTheDocument();
        expect(screen.queryByText('N')).not.toBeInTheDocument();

        fireEvent.error(photo);
        expect(screen.getByText('N')).toBeInTheDocument();
      } finally {
        first.reviewerAvatarUrl = original ?? null;
      }
    });

    it('F7: mở ImageLightboxModal khi người dùng click vào ảnh thumbnail trong review', () => {
      renderWithProviders(<TabProductReviews product={mockProductItem} />);

      const thumbs = screen.getAllByTestId(/^review-media-thumb-/);
      expect(thumbs.length).toBeGreaterThanOrEqual(1);

      // Click thumbnail
      fireEvent.click(thumbs[0]!);

      // Lightbox dialog should open
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByTitle(/Phóng to/i)).toBeInTheDocument();
    });
  });
});
