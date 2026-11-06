import { Plus, Store } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  useFeaturedVendors,
  useSetVendorFeatured,
} from '@/features/admin-storefront/api/use-storefront-vendors';
import type { StorefrontVendor } from '@/features/admin-storefront/types';
import {
  Alert,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Skeleton,
  Stack,
  useToast,
} from '@/shared/ui';

import { AddBrandDialog } from './add-brand-dialog';
import { BrandCard } from './brand-card';
import { TabHeading } from './tab-heading';

const SKELETON_TILES = ['a', 'b', 'c', 'd'] as const;

/**
 * "Thương hiệu / HTX" (`449:23429`): the cooperatives flagged `is_featured`,
 * in storefront order. Add and remove are both
 * `PATCH admin/vendors/:id/featured` (DR-0042, user decision 2026-11-01).
 */
export function BrandsTab() {
  const { t } = useTranslation('adminStorefront');
  const { showToast } = useToast();
  const vendors = useFeaturedVendors();
  const setFeatured = useSetVendorFeatured();

  const [isAdding, setIsAdding] = useState(false);
  const [removing, setRemoving] = useState<StorefrontVendor | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);

  const items = vendors.data ?? [];
  const nextSortOrder =
    items.reduce((highest, vendor) => Math.max(highest, vendor.featuredSortOrder), -1) + 1;

  function onConfirmRemove(): void {
    if (removing === null) return;
    const vendor = removing;
    setFeatured.mutate(
      { id: vendor.id, isFeatured: false, featuredSortOrder: 0 },
      {
        onSuccess: () => {
          setRemoving(null);
          showToast({ type: 'success', message: t('brands.toast.removed', { name: vendor.name }) });
        },
        onError: (error) => {
          setRemoving(null);
          setRefusal(error.message);
        },
      },
    );
  }

  function content() {
    if (vendors.isError) {
      return (
        <ErrorState
          title={t('brands.loadFailed')}
          action={
            <Button
              variant="outline"
              onClick={() => {
                void vendors.refetch();
              }}
            >
              {t('common.retry')}
            </Button>
          }
        />
      );
    }
    if (vendors.data === undefined) {
      return (
        <div
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          aria-busy="true"
          aria-label={t('common.loading')}
        >
          {SKELETON_TILES.map((key) => (
            <Skeleton key={key} className="h-48 w-full" />
          ))}
        </div>
      );
    }
    if (items.length === 0) {
      return (
        <EmptyState
          icon={<Store className="size-8" aria-hidden="true" />}
          title={t('brands.empty.title')}
          description={t('brands.empty.description')}
        />
      );
    }
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((vendor) => (
          <BrandCard
            key={vendor.id}
            vendor={vendor}
            isPending={setFeatured.isPending && removing?.id === vendor.id}
            onRemove={() => {
              setRefusal(null);
              setRemoving(vendor);
            }}
          />
        ))}
      </div>
    );
  }

  return (
    <Stack gap="normal">
      <TabHeading
        title={t('brands.title')}
        description={t('brands.description')}
        action={
          <Button
            onClick={() => {
              setRefusal(null);
              setIsAdding(true);
            }}
          >
            <Plus className="size-4" aria-hidden="true" />
            {t('brands.add')}
          </Button>
        }
      />

      {refusal === null ? null : <Alert tone="danger">{refusal}</Alert>}

      {content()}

      {isAdding ? (
        <AddBrandDialog
          nextSortOrder={nextSortOrder}
          onClose={() => {
            setIsAdding(false);
          }}
          onSaved={(message) => {
            setIsAdding(false);
            showToast({ type: 'success', message });
          }}
        />
      ) : null}

      {removing === null ? null : (
        <ConfirmDialog
          title={t('brands.confirmRemove.title')}
          message={t('brands.confirmRemove.message', { name: removing.name })}
          confirmLabel={t('brands.confirmRemove.confirm')}
          cancelLabel={t('common.cancel')}
          closeLabel={t('common.close')}
          tone="danger"
          isPending={setFeatured.isPending}
          onConfirm={onConfirmRemove}
          onCancel={() => {
            setRemoving(null);
          }}
        />
      )}
    </Stack>
  );
}
