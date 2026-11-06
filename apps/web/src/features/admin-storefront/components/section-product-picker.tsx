import { Plus, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useProductSearch } from '@/features/admin-storefront/api/use-product-search';
import { HOME_SECTION_MAX_ITEMS, type PickedProduct } from '@/features/admin-storefront/types';
import { Alert, Badge, Button, IconButton, Input, Spinner } from '@/shared/ui';

export interface SectionProductPickerProps {
  value: PickedProduct[];
  onChange: (next: PickedProduct[]) => void;
  /** The section's "Số lượng SP tối đa": products past it are spares. */
  maxItems: number | null;
  isDisabled?: boolean;
}

/** Same pause as the cooperative picker: typing a name is one request. */
const SEARCH_DEBOUNCE_MS = 300;

/**
 * The hand-picked products of a carousel section (Q39). Figma draws no product
 * control — "Tiêu chí chọn sản phẩm: Chọn thủ công" only names the rule — so
 * this is the cooperative picker's shape applied to `GET admin/products`:
 * search, add, and an ordered list that can be trimmed. The home page shows
 * them in this order.
 */
export function SectionProductPicker({
  value,
  onChange,
  maxItems,
  isDisabled = false,
}: SectionProductPickerProps) {
  const { t } = useTranslation('adminStorefront');
  const [term, setTerm] = useState('');
  const [debounced, setDebounced] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(term);
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [term]);

  const results = useProductSearch(debounced);
  const pickedIds = new Set(value.map((product) => product.id));
  const isFull = value.length >= HOME_SECTION_MAX_ITEMS;

  function resultList() {
    if (debounced.trim() === '') {
      return <p className="text-muted-foreground text-label">{t('sections.picker.startTyping')}</p>;
    }
    if (results.isError) return <Alert tone="danger">{t('sections.picker.searchFailed')}</Alert>;
    if (results.data === undefined) return <Spinner label={t('common.loading')} />;
    if (results.data.length === 0) {
      return (
        <p className="text-muted-foreground text-label">
          {t('sections.picker.noResults', { term: debounced.trim() })}
        </p>
      );
    }
    return (
      <ul
        aria-label={t('sections.picker.results')}
        className="divide-border border-border rounded-surface divide-y border"
      >
        {results.data.map((product) => {
          const isPicked = pickedIds.has(product.id);
          return (
            <li key={product.id} className="flex items-center justify-between gap-2 p-3">
              <div className="min-w-0">
                <p className="text-foreground text-body truncate font-medium">{product.name}</p>
                {product.vendorName === null ? null : (
                  <p className="text-muted-foreground text-caption truncate">
                    {product.vendorName}
                  </p>
                )}
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={isDisabled || isPicked || isFull}
                aria-label={t('sections.picker.addNamed', { name: product.name })}
                onClick={() => {
                  onChange([...value, product]);
                }}
              >
                {isPicked ? null : <Plus className="size-4" aria-hidden="true" />}
                {isPicked ? t('sections.picker.added') : t('sections.picker.add')}
              </Button>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <fieldset className="flex flex-col gap-3" disabled={isDisabled}>
      <legend className="text-foreground text-label mb-1 font-medium">
        {t('sections.picker.legend')}
      </legend>

      <Input
        type="search"
        label={t('sections.picker.search')}
        placeholder={t('sections.picker.searchPlaceholder')}
        hint={t('sections.picker.searchHint')}
        startIcon={<Search className="size-4" aria-hidden="true" />}
        value={term}
        onChange={(event) => {
          setTerm(event.target.value);
        }}
      />
      {resultList()}

      <div className="space-y-2">
        <p className="text-foreground text-label font-medium">
          {t('sections.picker.picked', { count: value.length })}
        </p>
        {value.length === 0 ? (
          <p className="text-muted-foreground text-label">{t('sections.picker.none')}</p>
        ) : (
          <ol
            aria-label={t('sections.picker.pickedList')}
            className="divide-border border-border rounded-surface divide-y border"
          >
            {value.map((product, index) => (
              <li key={product.id} className="flex items-center justify-between gap-2 p-3">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="text-muted-foreground text-label tabular-nums">
                    {index + 1}.
                  </span>
                  <span className="text-foreground text-body truncate">{product.name}</span>
                  {product.isPublic ? null : (
                    <Badge tone="warning">{t('sections.picker.notPublic')}</Badge>
                  )}
                  {maxItems !== null && index >= maxItems ? (
                    <Badge tone="neutral">{t('sections.picker.spare')}</Badge>
                  ) : null}
                </div>
                <IconButton
                  size="sm"
                  label={t('sections.picker.removeNamed', { name: product.name })}
                  icon={<X className="size-4" aria-hidden="true" />}
                  disabled={isDisabled}
                  onClick={() => {
                    onChange(value.filter((candidate) => candidate.id !== product.id));
                  }}
                />
              </li>
            ))}
          </ol>
        )}
      </div>
    </fieldset>
  );
}
