import { MessageSquare } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';

import { selectHasActiveVendor, useAuthStore } from '@/entities/session';
import { ShopStatusChip } from '@/entities/vendor';
import { useVendorReviews } from '@/features/vendor-ops/api/use-reviews';
import { useVendorTickets } from '@/features/vendor-ops/api/use-tickets';
import { ReviewCard } from '@/features/vendor-ops/components/review-card';
import { TicketPanel } from '@/features/vendor-ops/components/ticket-panel';
import { formatDate } from '@/features/vendor-ops/format';
import {
  TICKET_TAB_CATEGORIES,
  type ReviewReplyFilter,
  type SupportTicket,
} from '@/features/vendor-ops/types';
import {
  OpsDataTable,
  OpsPagination,
  OpsStatusBadge,
  OpsTableToolbar,
  RowActions,
  resolveTableState,
  type OpsTableColumn,
} from '@/shared/components';
import {
  Alert,
  Button,
  Card,
  DateTimeCell,
  EmptyState,
  ErrorState,
  PageHeader,
  PageShell,
  SegmentedControl,
  Skeleton,
  Stack,
  Tabs,
  TextCell,
} from '@/shared/ui';

const DEFAULT_PAGE_SIZE = 20;

const TABS = ['reviews', 'complaints', 'returns'] as const;
type TabValue = (typeof TABS)[number];

const REPLY_FILTERS = ['all', 'unanswered', 'answered'] as const;

/**
 * "Chăm sóc khách hàng": three queues behind `?tab=`.
 *
 * Wave one shipped only the reviews tab, with one counter rather than three
 * zeros — a fake `0` reads worse than a missing card. Now that
 * `support_tickets` exists, all three counters are real: the review counter
 * comes from the review list's `meta`, the two ticket counters from
 * `meta.counts`, which is computed over the shop's whole table and therefore
 * does not move when a filter does (plan/07 §4.4).
 */
export function VendorReviewsPage() {
  const { t, i18n } = useTranslation(['vendorOps', 'common']);
  const [params, setParams] = useSearchParams();
  const hasActiveVendor = useAuthStore(selectHasActiveVendor);

  const tab: TabValue = TABS.find((candidate) => candidate === params.get('tab')) ?? 'reviews';
  const page = Math.max(1, Number(params.get('page') ?? '1'));
  const rawPageSize = Number(params.get('pageSize') ?? String(DEFAULT_PAGE_SIZE));
  const pageSize =
    Number.isInteger(rawPageSize) && rawPageSize > 0 ? rawPageSize : DEFAULT_PAGE_SIZE;
  const openTicketId = params.get('ticket') ?? undefined;
  const replyFilter: ReviewReplyFilter =
    REPLY_FILTERS.find((candidate) => candidate === params.get('reply')) ?? 'all';

  const reviews = useVendorReviews({ page, limit: pageSize, replyFilter });
  const complaints = useVendorTickets(TICKET_TAB_CATEGORIES.complaints, page);
  const returns = useVendorTickets(TICKET_TAB_CATEGORIES.returns, page);

  const counts = complaints.data?.meta.counts;
  const complaintCount = counts?.COMPLAINT ?? 0;
  const returnCount = (counts?.RETURN ?? 0) + (counts?.RTO ?? 0);
  const reviewCount = reviews.data?.meta.total ?? 0;
  const awaitingReply = reviews.data?.meta.awaitingReplyCount ?? 0;

  function setParam(key: string, value: string | undefined): void {
    const next = new URLSearchParams(params);
    const isDefaultPageSize = key === 'pageSize' && value === String(DEFAULT_PAGE_SIZE);
    if (value === undefined || isDefaultPageSize) next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.delete('page');
    setParams(next);
  }

  function setTicket(value: string | undefined): void {
    const next = new URLSearchParams(params);
    if (value === undefined) next.delete('ticket');
    else next.set('ticket', value);
    setParams(next, { replace: true });
  }

  const tickets = tab === 'complaints' ? complaints : returns;
  const ticketRows = tickets.data?.items ?? [];

  const ticketColumns: readonly OpsTableColumn<SupportTicket>[] = [
    {
      id: 'subject',
      header: t('reviews.tabs.complaints'),
      width: 'fill',
      hideable: false,
      cell: (row) => <TextCell value={row.subject} secondary={row.description} />,
    },
    {
      id: 'orderRef',
      header: t('reviews.ticket.orderRef'),
      kind: 'code',
      width: 'sm',
      cell: (row) => <TextCell value={row.orderRef ?? t('reviews.ticket.noOrderRef')} />,
    },
    {
      id: 'category',
      header: t('table.columns', { ns: 'common' }),
      kind: 'badge',
      width: 'sm',
      priority: 2,
      cell: (row) => (
        <OpsStatusBadge
          variant="outline"
          tone="info"
          label={t(`reviews.ticketCategory.${row.category}`)}
        />
      ),
    },
    {
      id: 'createdAt',
      header: t('table.sortBy', { ns: 'common' }),
      kind: 'datetime',
      width: 'sm',
      priority: 2,
      cell: (row) => <DateTimeCell value={formatDate(i18n.language, row.createdAt)} />,
    },
    {
      id: 'status',
      header: t('promotions.columns.status'),
      kind: 'status',
      width: 'sm',
      cell: (row) => (
        <OpsStatusBadge
          variant={row.status === 'ESCALATED' ? 'solid' : 'status'}
          tone={row.status === 'ESCALATED' ? 'warning' : 'neutral'}
          label={t(`reviews.ticketStatus.${row.status}`)}
        />
      ),
    },
    {
      id: 'actions',
      header: t('table.actions', { ns: 'common' }),
      kind: 'actions',
      width: 'md',
      sticky: 'right',
      hideable: false,
      cell: (row) => (
        <RowActions
          actions={[
            {
              key: 'conversation',
              label: t('reviews.ticket.conversation'),
              icon: MessageSquare,
              showLabelInline: true,
              onClick: () => {
                setTicket(row.id);
              },
            },
          ]}
        />
      ),
    },
  ];

  return (
    <PageShell
      width="full"
      header={
        <PageHeader
          title={t('reviews.title')}
          subtitle={t('reviews.subtitle')}
          titleAdornment={<ShopStatusChip isActive={hasActiveVendor} />}
        />
      }
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-muted-foreground text-label">{t('reviews.stats.reviews')}</p>
          <p className="text-foreground text-title font-bold">{reviewCount}</p>
        </Card>
        <Card>
          <p className="text-muted-foreground text-label">{t('reviews.stats.complaints')}</p>
          <p className="text-foreground text-title font-bold">{complaintCount}</p>
        </Card>
        <Card>
          <p className="text-muted-foreground text-label">{t('reviews.stats.returns')}</p>
          <p className="text-foreground text-title font-bold">{returnCount}</p>
        </Card>
      </div>

      <Tabs
        label={t('reviews.tabsLabel')}
        value={tab}
        options={[
          { value: 'reviews', label: `${t('reviews.tabs.reviews')} · ${String(reviewCount)}` },
          {
            value: 'complaints',
            label: `${t('reviews.tabs.complaints')} · ${String(complaintCount)}`,
          },
          { value: 'returns', label: `${t('reviews.tabs.returns')} · ${String(returnCount)}` },
        ]}
        onValueChange={(value) => {
          setParam('tab', value === 'reviews' ? undefined : value);
        }}
      >
        <Stack gap="normal">
          {tab === 'reviews' ? (
            <>
              {awaitingReply === 0 ? null : (
                <Alert tone="info">{t('reviews.awaitingReply', { count: awaitingReply })}</Alert>
              )}

              <SegmentedControl
                value={replyFilter}
                options={REPLY_FILTERS.map((value) => ({
                  value,
                  label: t(`reviews.filters.${value}`),
                }))}
                onValueChange={(value) => {
                  setParam('reply', value === 'all' ? undefined : value);
                }}
              />

              {reviews.isError ? (
                <Alert tone="danger">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>{t('common.loadFailed')}</span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        void reviews.refetch();
                      }}
                    >
                      {t('common.retry')}
                    </Button>
                  </div>
                </Alert>
              ) : null}

              {reviews.isPending ? (
                <Stack gap="snug">
                  <Skeleton className="h-32 w-full" />
                  <Skeleton className="h-32 w-full" />
                </Stack>
              ) : reviews.data?.items.length === 0 ? (
                <EmptyState title={t('reviews.empty.reviews')} />
              ) : (
                (reviews.data?.items ?? []).map((review) => (
                  <ReviewCard key={review.id} review={review} />
                ))
              )}

              {reviews.data === undefined || reviews.data.meta.totalPages <= 1 ? null : (
                <OpsPagination
                  page={reviews.data.meta.page}
                  totalPages={reviews.data.meta.totalPages}
                  total={reviews.data.meta.total}
                  pageSize={pageSize}
                  summary={t('common.pageSummary', { total: reviews.data.meta.total })}
                  previousLabel={t('common.previous')}
                  nextLabel={t('common.next')}
                  onPageChange={(next) => {
                    setParam('page', String(next));
                  }}
                  onPageSizeChange={(size) => {
                    setParam('pageSize', String(size));
                  }}
                />
              )}
            </>
          ) : (
            <OpsDataTable
              tableId={`vendor-tickets-${tab}`}
              caption={t(`reviews.tabs.${tab}`)}
              columns={ticketColumns}
              rows={ticketRows}
              rowKey={(row) => row.id}
              highlightedRowId={openTicketId}
              {...resolveTableState({
                query: tickets,
                hasData: tickets.data !== undefined,
                rowCount: ticketRows.length,
                hasFilters: false,
              })}
              onRetry={() => {
                void tickets.refetch();
              }}
              toolbar={(columnsControl) => (
                <OpsTableToolbar
                  columnsControl={columnsControl}
                  onReload={() => {
                    void tickets.refetch();
                  }}
                  reloadLabel={t('table.reload', { ns: 'common' })}
                  isReloading={tickets.isFetching}
                />
              )}
              emptyState={<EmptyState isInline title={t('reviews.empty.tickets')} />}
              errorState={
                <ErrorState
                  isInline
                  title={t('common.loadFailed')}
                  action={
                    <Button
                      variant="outline"
                      onClick={() => {
                        void tickets.refetch();
                      }}
                    >
                      {t('common.retry')}
                    </Button>
                  }
                />
              }
              footer={
                tickets.data === undefined || tickets.data.meta.totalPages <= 1 ? null : (
                  <OpsPagination
                    page={tickets.data.meta.page}
                    totalPages={tickets.data.meta.totalPages}
                    total={tickets.data.meta.total}
                    summary={t('common.pageSummary', { total: tickets.data.meta.total })}
                    previousLabel={t('common.previous')}
                    nextLabel={t('common.next')}
                    onPageChange={(next) => {
                      setParam('page', String(next));
                    }}
                  />
                )
              }
            />
          )}
        </Stack>
      </Tabs>

      {openTicketId === undefined ? null : (
        <TicketPanel
          ticketId={openTicketId}
          onClose={() => {
            setTicket(undefined);
          }}
        />
      )}
    </PageShell>
  );
}
