import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAdminReviews } from '@/features/admin-reviews/api/use-admin-reviews';
import { useHideReview, useUnhideReview } from '@/features/admin-reviews/api/use-review-moderation';
import { HideReviewDialog } from '@/features/admin-reviews/components/hide-review-dialog';
import { ReviewDetail } from '@/features/admin-reviews/components/review-detail';
import { ReviewFilters } from '@/features/admin-reviews/components/review-filters';
import { ReviewList } from '@/features/admin-reviews/components/review-list';
import { ReviewStats } from '@/features/admin-reviews/components/review-stats';
import { formatCount } from '@/features/admin-reviews/format';
import { useReviewParams } from '@/features/admin-reviews/hooks/use-review-params';
import type { AdminReview } from '@/features/admin-reviews/types';
import { OpsPagination, OpsTableToolbar } from '@/shared/components';
import {
  Alert,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  PageHeader,
  PageShell,
  useToast,
  type FilterChip,
} from '@/shared/ui';

const DEFAULT_PAGE_SIZE = 20;

type ModerationDialog =
  { kind: 'hide'; review: AdminReview } | { kind: 'unhide'; review: AdminReview };

/**
 * "Kiểm duyệt đánh giá sản phẩm" (Figma `504:52049`, DR-0042 §6), built for
 * post-moderation (Q38): reviews are public the moment they are written, and
 * the platform hides them afterwards — with a reason — or brings them back.
 *
 * Layout as Figma: the "Chỉ số đánh giá" tiles, then "Không gian kiểm duyệt"
 * with the list on the left and the selected review on the right. Left out on
 * purpose (DR-0042 Lệch #36–#38): the AI flag band, the "RV-…" codes, the risk
 * labels, the OCR box, and the "Phê duyệt" / "Từ chối" pre-moderation buttons.
 *
 * Filters, page and the selected review live in the URL (rule 04 §C3). With no
 * `?review=` the first row of the page is shown, so the panel is never empty
 * while there is something to read.
 */
export function AdminReviewsPage() {
  const { t, i18n } = useTranslation('adminReviews');
  const { showToast } = useToast();
  const { filter, page, pageSize, selectedId, setFilter, linkTo, clearFilters } = useReviewParams();
  const [dialog, setDialog] = useState<ModerationDialog | null>(null);

  const list = useAdminReviews({ ...filter, page, limit: pageSize });
  const hide = useHideReview();
  const unhide = useUnhideReview();

  const rows = list.data?.items ?? [];
  const selected = rows.find((row) => row.id === selectedId) ?? rows[0];
  const isFiltered =
    filter.status !== undefined ||
    filter.rating !== undefined ||
    filter.vendorId !== undefined ||
    (filter.q ?? '') !== '';

  function confirmHide(review: AdminReview, reason: string) {
    hide.mutate(
      { id: review.id, reason },
      {
        onSuccess: () => {
          showToast({ type: 'success', message: t('toast.hidden', { name: review.reviewerName }) });
          setDialog(null);
        },
        onError: (error) => {
          showToast({ type: 'error', message: error.message });
          setDialog(null);
        },
      },
    );
  }

  function confirmUnhide(review: AdminReview) {
    unhide.mutate(review.id, {
      onSuccess: () => {
        showToast({ type: 'success', message: t('toast.restored', { name: review.reviewerName }) });
        setDialog(null);
      },
      onError: (error) => {
        showToast({ type: 'error', message: error.message });
        setDialog(null);
      },
    });
  }

  const listLabel = t('list.title');
  const hasLoaded = list.data !== undefined;
  const isRefetchError = list.isError && hasLoaded;

  const chips: FilterChip[] = [
    ...(filter.status === undefined
      ? []
      : [
          {
            key: 'status',
            label: t(`status.${filter.status}`),
            removeLabel: t('actions.clearFilters'),
            onRemove: () => {
              setFilter('status', undefined);
            },
          },
        ]),
    ...(filter.rating === undefined
      ? []
      : [
          {
            key: 'rating',
            label: `${String(filter.rating)}/5`,
            removeLabel: t('actions.clearFilters'),
            onRemove: () => {
              setFilter('rating', undefined);
            },
          },
        ]),
  ];

  return (
    <PageShell width="full" header={<PageHeader subtitle={t('subtitle')} />}>
      <ReviewStats />

      <section aria-labelledby="review-workspace-heading" className="space-y-4">
        <h2 id="review-workspace-heading" className="text-heading text-foreground font-semibold">
          {t('workspace.heading')}
        </h2>

        <div className="grid items-start gap-4 lg:grid-cols-5">
          <Card isFlush className="lg:col-span-2">
            <div className="border-border space-y-1 border-b p-4">
              <h3 className="text-foreground text-body font-semibold">{listLabel}</h3>
              <p className="text-muted-foreground text-label">
                {list.data === undefined
                  ? t('list.subtitleLoading')
                  : t('list.subtitle', {
                      count: list.data.meta.total,
                      total: formatCount(i18n.language, list.data.meta.total),
                    })}
              </p>
            </div>

            <OpsTableToolbar
              searchValue={filter.q ?? ''}
              searchLabel={t('search.label')}
              searchPlaceholder={t('search.placeholder')}
              clearSearchLabel={t('actions.clearSearch')}
              onSearchChange={(value) => {
                setFilter('q', value);
              }}
              filters={<ReviewFilters filter={filter} onChange={setFilter} />}
              chips={chips}
              clearAllLabel={t('actions.clearFilters')}
              onClearAllFilters={clearFilters}
              onReload={() => {
                void list.refetch();
              }}
              reloadLabel={t('actions.reload')}
              isReloading={list.isFetching}
            />

            {list.isFetching && !list.isPending ? (
              <div aria-hidden="true" className="bg-sunken h-0.5 overflow-hidden">
                <div className="bg-primary h-full w-1/3 animate-pulse" />
              </div>
            ) : null}

            {isRefetchError ? (
              <div className="border-border border-b p-3">
                <Alert
                  tone="warning"
                  action={
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        void list.refetch();
                      }}
                    >
                      {t('actions.retry')}
                    </Button>
                  }
                >
                  {t('error.title')}
                </Alert>
              </div>
            ) : null}

            {filter.vendorId === undefined ? null : (
              <div className="px-4 py-2">
                <Alert
                  tone="info"
                  action={
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setFilter('vendorId', undefined);
                      }}
                    >
                      {t('vendorFilter.clear')}
                    </Button>
                  }
                >
                  <p>
                    {rows[0] === undefined
                      ? t('vendorFilter.active')
                      : t('vendorFilter.named', { vendor: rows[0].vendor.name })}
                  </p>
                </Alert>
              </div>
            )}

            {list.isError && !hasLoaded ? (
              <div className="p-4">
                <ErrorState
                  isInline
                  title={t('error.title')}
                  description={t('error.description')}
                  action={
                    <Button
                      variant="outline"
                      onClick={() => {
                        void list.refetch();
                      }}
                    >
                      {t('actions.retry')}
                    </Button>
                  }
                />
              </div>
            ) : !list.isPending && rows.length === 0 ? (
              <div className="p-4">
                {isFiltered ? (
                  <EmptyState
                    isInline
                    title={t('noResults.title')}
                    description={t('noResults.description')}
                    action={
                      <Button variant="outline" onClick={clearFilters}>
                        {t('actions.clearFilters')}
                      </Button>
                    }
                  />
                ) : (
                  <EmptyState
                    isInline
                    title={t('empty.title')}
                    description={t('empty.description')}
                  />
                )}
              </div>
            ) : (
              <ReviewList
                label={listLabel}
                items={rows}
                selectedId={selected?.id ?? null}
                isLoading={list.isPending}
                linkTo={linkTo}
              />
            )}

            {list.data === undefined ? null : (
              <div className="border-border border-t px-4 py-3">
                <OpsPagination
                  page={list.data.meta.page}
                  pageSize={pageSize}
                  total={list.data.meta.total}
                  totalPages={list.data.meta.totalPages}
                  summary={t('list.pageSummary', {
                    total: formatCount(i18n.language, list.data.meta.total),
                  })}
                  hideWhenSinglePage
                  onPageChange={(next) => {
                    setFilter('page', String(next));
                  }}
                  onPageSizeChange={(nextSize) => {
                    setFilter(
                      'limit',
                      nextSize === DEFAULT_PAGE_SIZE ? undefined : String(nextSize),
                    );
                  }}
                />
              </div>
            )}
          </Card>

          <div className="lg:col-span-3">
            {selected === undefined ? (
              list.isPending ? null : (
                <Card>
                  <EmptyState
                    isInline
                    title={t('detail.noneTitle')}
                    description={t('detail.noneDescription')}
                  />
                </Card>
              )
            ) : (
              <ReviewDetail
                review={selected}
                vendorLink={linkTo({
                  vendorId: selected.vendor.id,
                  review: undefined,
                  page: undefined,
                })}
                isPending={
                  (hide.isPending && hide.variables.id === selected.id) ||
                  (unhide.isPending && unhide.variables === selected.id)
                }
                onHide={() => {
                  setDialog({ kind: 'hide', review: selected });
                }}
                onUnhide={() => {
                  setDialog({ kind: 'unhide', review: selected });
                }}
              />
            )}
          </div>
        </div>
      </section>

      {dialog?.kind === 'hide' ? (
        <HideReviewDialog
          review={dialog.review}
          isPending={hide.isPending}
          onCancel={() => {
            setDialog(null);
          }}
          onConfirm={(reason) => {
            confirmHide(dialog.review, reason);
          }}
        />
      ) : null}

      {dialog?.kind === 'unhide' ? (
        <ConfirmDialog
          title={t('unhide.title')}
          message={t('unhide.message', { name: dialog.review.reviewerName })}
          confirmLabel={t('unhide.confirm')}
          cancelLabel={t('actions.cancel')}
          closeLabel={t('actions.close')}
          isPending={unhide.isPending}
          onConfirm={() => {
            confirmUnhide(dialog.review);
          }}
          onCancel={() => {
            setDialog(null);
          }}
        />
      ) : null}
    </PageShell>
  );
}
