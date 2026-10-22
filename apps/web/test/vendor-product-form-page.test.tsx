import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { VendorProductFormPage } from '@/features/vendor-catalog/pages/vendor-product-form-page';
import { VendorProductsPage } from '@/features/vendor-catalog/pages/vendor-products-page';
import { resetHttpClientForTests } from '@/lib/http/client';

import {
  emptyCertifications,
  json,
  listEnvelope,
  makeProduct,
  renderWithProviders,
  signInAsVendorOwner,
} from './vendor-catalog-fixtures';

/*
 * "Đăng sản phẩm mới" is a route now, not a panel (Figma `737:29934`,
 * DR-0030). Two things are worth a test: the list sends a click there instead
 * of opening an overlay, and the pre-publish checklist on the page counts the
 * values being typed rather than the ones last saved.
 */

function stubReferenceData(): void {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      if (url.includes('/certifications')) {
        return Promise.resolve(json(emptyCertifications()));
      }
      if (url.includes('/categories')) {
        return Promise.resolve(json({ data: [{ id: 'cat-1', name: 'Trà', slug: 'tra' }] }));
      }
      if (url.includes('/provinces')) {
        return Promise.resolve(json({ data: [{ id: 'p-1', name: 'Yên Bái', code: '15' }] }));
      }
      return Promise.resolve(json(listEnvelope([makeProduct()])));
    }),
  );
}

describe('VendorProductFormPage', () => {
  beforeEach(() => {
    resetHttpClientForTests();
    signInAsVendorOwner();
    stubReferenceData();
  });

  afterEach(() => {
    cleanup();
  });

  it('sends the create button of the list to its own route', async () => {
    renderWithProviders(<VendorProductsPage />, '/vendor/products');

    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: 'Đăng sản phẩm mới' })[0]).toBeInTheDocument();
    });

    const [createButton] = screen.getAllByRole('button', { name: 'Đăng sản phẩm mới' });
    if (createButton === undefined) throw new Error('no create button');
    fireEvent.click(createButton);

    await waitFor(() => {
      expect(screen.getByTestId('pathname')).toHaveTextContent('/vendor/products/new');
    });
  });

  it('counts the checklist from what is typed, not from what is saved', async () => {
    renderWithProviders(<VendorProductFormPage />, '/vendor/products/new');

    await waitFor(() => {
      expect(screen.getByText('Kiểm tra trước khi đăng')).toBeInTheDocument();
    });

    // A blank form: only the price starts above zero's check unticked.
    expect(screen.getByText('0/5 mục đã xong')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Tên sản phẩm'), {
      target: { value: 'Trà shan tuyết' },
    });

    await waitFor(() => {
      expect(screen.getByText('1/5 mục đã xong')).toBeInTheDocument();
    });
  });

  it('offers the draft save but not the review submit while creating', async () => {
    renderWithProviders(<VendorProductFormPage />, '/vendor/products/new');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Lưu bản nháp' })).toBeInTheDocument();
    });
    // Submitting needs an id; a product being created does not have one yet.
    expect(screen.queryByRole('button', { name: 'Gửi duyệt' })).not.toBeInTheDocument();
  });
});
