import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { CatalogProductCard } from '@/features/catalog/components/catalog-product-card';
import type { ProductCardDto } from '@/features/catalog/types';

const product: ProductCardDto = {
  id: '1',
  slug: 'tra',
  name: 'Trà',
  summary: '',
  thumbnail: null,
  origin: { provinceCode: '1', provinceName: 'Lào Cai', regionCode: 'N', regionName: 'Bắc' },
  vendor: { id: '2', slug: 'htx', displayName: 'HTX' },
  ocopStarRating: 4,
  defaultVariantId: '3',
  defaultVariantName: 'Hộp',
  priceMinor: 50_000,
  originalPriceMinor: null,
  currencyCode: 'VND',
  soldCount: 0,
  ratingAverage: null,
  ratingCount: 0,
};

function renderCard(overrides: Partial<ProductCardDto> = {}) {
  render(
    <MemoryRouter>
      <CatalogProductCard product={{ ...product, ...overrides }} />
    </MemoryRouter>,
  );
}

describe('CatalogProductCard', () => {
  it('invents no rating or sales for a new product', () => {
    renderCard();
    expect(screen.getByText('Chưa có đánh giá')).toBeInTheDocument();
    expect(screen.queryByText(/đã bán/i)).not.toBeInTheDocument();
    expect(screen.queryByText('5.0')).not.toBeInTheDocument();
  });

  it('shows the figures the API returned', () => {
    renderCard({ soldCount: 37, ratingAverage: 4.6, ratingCount: 12 });
    expect(screen.getByText('4.6')).toBeInTheDocument();
    expect(screen.getByText('(12 đánh giá)')).toBeInTheDocument();
    expect(screen.getByText('37 đã bán')).toBeInTheDocument();
  });
});
