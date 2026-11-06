import { Check, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  useSetVendorFeatured,
  useVendorSearch,
} from '@/features/admin-storefront/api/use-storefront-vendors';
import { isShownOnHome, type StorefrontVendor } from '@/features/admin-storefront/types';
import { Alert, Badge, Button, Dialog, Input, Spinner } from '@/shared/ui';

export interface AddBrandDialogProps {
  /** Where the new HTX lands: after the last featured one. */
  nextSortOrder: number;
  onClose: () => void;
  onSaved: (message: string) => void;
}

/** Long enough that typing a name is one request, short enough to feel live. */
const SEARCH_DEBOUNCE_MS = 300;

/**
 * "Thêm Thương hiệu / HTX" (`449:30066`), reshaped by the user's decision of
 * 2026-11-01: not a free-form partner with a typed name, uploaded logo and
 * website, but a picker over existing cooperatives (`GET admin/vendors`),
 * saved with `PATCH admin/vendors/:id/featured`. Already-featured ones are
 * left out of the results, so the list only offers a change.
 */
export function AddBrandDialog({ nextSortOrder, onClose, onSaved }: AddBrandDialogProps) {
  const { t } = useTranslation('adminStorefront');
  const [term, setTerm] = useState('');
  const [debounced, setDebounced] = useState('');
  const [selected, setSelected] = useState<StorefrontVendor | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(term);
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [term]);

  const results = useVendorSearch(debounced);
  const setFeatured = useSetVendorFeatured();

  function save(): void {
    if (selected === null) {
      setError(t('brands.dialog.selectionRequired'));
      return;
    }
    setError(null);
    setFeatured.mutate(
      { id: selected.id, isFeatured: true, featuredSortOrder: nextSortOrder },
      {
        onSuccess: () => {
          onSaved(t('brands.toast.added', { name: selected.name }));
        },
        onError: (failure) => {
          setError(failure.message);
        },
      },
    );
  }

  function resultList() {
    if (debounced.trim() === '') {
      return <p className="text-muted-foreground text-label">{t('brands.dialog.startTyping')}</p>;
    }
    if (results.isError) return <Alert tone="danger">{t('brands.dialog.searchFailed')}</Alert>;
    if (results.data === undefined) return <Spinner label={t('common.loading')} />;
    if (results.data.length === 0) {
      return (
        <p className="text-muted-foreground text-label">
          {t('brands.dialog.noResults', { term: debounced.trim() })}
        </p>
      );
    }
    return (
      <ul className="divide-border border-border rounded-surface divide-y border">
        {results.data.map((vendor) => {
          const isSelected = selected?.id === vendor.id;
          return (
            <li key={vendor.id} className="flex items-center justify-between gap-2 p-3">
              <div className="min-w-0 space-y-1">
                <p className="text-foreground text-body truncate font-medium">{vendor.name}</p>
                {isShownOnHome(vendor) ? null : (
                  <Badge tone="neutral">{t('brands.status.notShown')}</Badge>
                )}
              </div>
              <Button
                size="sm"
                variant={isSelected ? 'primary' : 'outline'}
                aria-pressed={isSelected}
                aria-label={t('brands.dialog.selectNamed', { name: vendor.name })}
                onClick={() => {
                  setSelected(vendor);
                  setError(null);
                }}
              >
                {isSelected ? <Check className="size-4" aria-hidden="true" /> : null}
                {isSelected ? t('brands.dialog.selected') : t('brands.dialog.select')}
              </Button>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <Dialog
      title={t('brands.dialog.title')}
      closeLabel={t('common.close')}
      onClose={onClose}
      width="sm"
      closeOnOverlayClick={!setFeatured.isPending}
      footer={
        <>
          <Button variant="outline" disabled={setFeatured.isPending} onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button isLoading={setFeatured.isPending} onClick={save}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <Input
        type="search"
        label={t('brands.dialog.search')}
        placeholder={t('brands.dialog.searchPlaceholder')}
        hint={t('brands.dialog.searchHint')}
        startIcon={<Search className="size-4" aria-hidden="true" />}
        value={term}
        onChange={(event) => {
          setTerm(event.target.value);
        }}
      />
      {resultList()}
      {error === null ? null : <Alert tone="danger">{error}</Alert>}
    </Dialog>
  );
}
