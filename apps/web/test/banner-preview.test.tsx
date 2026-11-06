import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { BannerPreview } from '@/features/admin-storefront/components/banner-preview';
import '@/lib/i18n';

const base = {
  title: 'Mùa vàng',
  description: 'Giảm đến 30%',
  ctaLabel: 'Mua ngay',
  desktopFile: null,
  mobileFile: null,
  currentDesktopUrl: 'https://cdn.example.com/d.webp',
  currentMobileUrl: null,
};

describe('BannerPreview', () => {
  it('asks for a picture before there is anything to draw', () => {
    render(<BannerPreview {...base} currentDesktopUrl={null} />);
    expect(screen.getByText(/Chọn hình ảnh để xem trước/)).toBeInTheDocument();
  });

  it('draws the laptop and the phone layouts with the caption and button', () => {
    render(<BannerPreview {...base} />);
    expect(screen.getAllByText('Mùa vàng')).toHaveLength(2);
    expect(screen.getAllByText('Mua ngay')).toHaveLength(2);
    expect(screen.getByText(/Chưa có ảnh điện thoại/)).toBeInTheDocument();
  });

  it('leaves the button out when the banner has none', () => {
    render(<BannerPreview {...base} ctaLabel={null} />);
    expect(screen.queryByText('Mua ngay')).not.toBeInTheDocument();
  });
});
