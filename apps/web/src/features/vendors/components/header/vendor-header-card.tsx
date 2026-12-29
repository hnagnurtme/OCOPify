import { Check, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { useChatDockStore } from '@/features/chat';
import type { VendorDetailItem } from '@/features/vendors/types';
import { useToast } from '@/shared/ui/use-toast';

function getVendorInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'OCOP';
  const first = parts[0];
  if (!first) return 'OCOP';
  if (parts.length === 1) return first.slice(0, 2).toUpperCase();
  const last = parts[parts.length - 1];
  if (!last) return first.slice(0, 2).toUpperCase();
  return (first.charAt(0) + last.charAt(0)).toUpperCase();
}

export interface VendorHeaderCardProps {
  vendor: VendorDetailItem;
}

export function VendorHeaderCard({ vendor }: VendorHeaderCardProps) {
  const { t } = useTranslation('vendor');
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [isFollowing, setIsFollowing] = useState(false);

  const displayName = vendor.displayName;
  const ratingAvg =
    vendor.ratingAverage !== null && vendor.ratingAverage !== undefined && vendor.ratingAverage > 0
      ? vendor.ratingAverage.toFixed(1)
      : null;
  const ratingCount = vendor.ratingCount;
  const productCount = vendor.publishedProductCount;
  const followerCountFormatted =
    vendor.followerCount >= 1000
      ? `${(vendor.followerCount / 1000).toFixed(1)}k`
      : String(vendor.followerCount);
  const responseRate = vendor.chatResponseRate;

  const handleToggleFollow = () => {
    setIsFollowing((prev) => {
      const next = !prev;
      showToast({
        type: 'success',
        message: next
          ? t('header.followSuccess', { name: displayName })
          : t('header.unfollowSuccess', { name: displayName }),
      });
      return next;
    });
  };

  const { openChatWithVendor } = useChatDockStore();

  const handleOpenChat = () => {
    openChatWithVendor({
      vendor: {
        id: vendor.id,
        slug: vendor.slug,
        name: displayName,
        logoUrl: logoUrl ?? null,
      },
    });
    void navigate(`/chat?vendor=${vendor.slug}`);
  };

  const logoUrl =
    vendor.logo && typeof vendor.logo === 'object' && 'url' in vendor.logo
      ? (vendor.logo as { url: string }).url
      : undefined;

  return (
    <div className="rounded-surface border-border mb-6 border bg-white p-5 sm:p-6">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        {/* Left: Store Avatar, Name, Status, Action Buttons */}
        <div className="flex items-center gap-5">
          {/* Avatar / Logo */}
          <div className="shadow-xs rounded-pill text-heading bg-base-700 relative flex size-20 shrink-0 items-center justify-center overflow-hidden font-bold text-white">
            {logoUrl ? (
              <img src={logoUrl} alt={displayName} className="h-full w-full object-cover" />
            ) : (
              <span>{getVendorInitials(displayName)}</span>
            )}
          </div>

          {/* Info & Buttons */}
          <div className="space-y-1.5">
            <h1 className="text-heading sm:text-heading text-foreground font-bold tracking-tight">
              {displayName}
            </h1>
            <div className="text-label text-muted-foreground flex items-center gap-1.5">
              <span className="rounded-pill bg-primary size-2" />
              <span>{t('header.onlineStatus')}</span>
            </div>

            {/* Actions: + Theo Dõi & Chat buttons with crisp Figma styling */}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleToggleFollow}
                className={`rounded-inner text-label flex items-center gap-1 border px-3.5 py-1 font-semibold transition-colors ${
                  isFollowing
                    ? 'border-primary bg-primary-50 text-primary'
                    : 'hover:bg-muted border-black text-black'
                }`}
              >
                {isFollowing ? (
                  <>
                    <Check className="text-primary size-3" />
                    <span>{t('header.following')}</span>
                  </>
                ) : (
                  <>
                    <Plus className="size-3" />
                    <span>{t('header.follow')}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleOpenChat}
                className="rounded-inner text-label hover:bg-muted border border-black px-4 py-1 font-semibold text-black transition-colors"
              >
                <span>{t('header.chat')}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Vertical Divider for Desktop */}
        <div className="bg-sunken mx-2 hidden h-14 w-px lg:block" />

        {/* Right: 4 Stats matching Figma design */}
        <div className="text-label sm:text-body grid grid-cols-2 gap-x-10 gap-y-2.5">
          {/* Stat 1: Sản Phẩm */}
          <div className="flex items-center gap-1.5">
            <span className="text-muted-foreground">{t('header.products')}:</span>
            <span className="text-primary font-bold">{productCount}</span>
          </div>

          {/* Stat 2: Người Theo Dõi */}
          <div className="flex items-center gap-1.5">
            <span className="text-muted-foreground">{t('header.followers')}:</span>
            <span className="text-primary font-bold">{followerCountFormatted}</span>
          </div>

          {/* Stat 3: Đánh Giá */}
          <div className="flex items-center gap-1.5">
            <span className="text-muted-foreground">{t('header.rating')}:</span>
            <span className="text-primary font-bold">
              {ratingAvg === null
                ? t('header.noReviews')
                : `${ratingAvg} (${String(ratingCount)} ${t('header.reviewsCount')})`}
            </span>
          </div>

          {/* Stat 4: Tỉ Lệ Phản Hồi Chat */}
          <div className="flex items-center gap-1.5">
            <span className="text-muted-foreground">{t('header.chatRate')}:</span>
            <span className="text-primary font-bold">{responseRate}%</span>
          </div>
        </div>
      </div>
    </div>
  );
}
