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
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  PageShell,
  Pagination,
  SegmentedControl,
  Stack,
  Tabs,
} from '@/shared/ui';

const PAGE_SIZE = 20;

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
  const { t, i18n } = useTranslation('vendorOps');
  const [params, setParams] = useSearchParams();
  const hasActiveVendor = useAuthStore(selectHasActiveVendor);

  const tab: TabValue = TABS.find((candidate) => candidate === params.get('tab')) ?? 'reviews';
  const page = Math.max(1, Number(params.get('page') ?? '1'));
  const openTicketId = params.get('ticket') ?? undefined;
  const replyFilter: ReviewReplyFilter =
    REPLY_FILTERS.find((candidate) => candidate === params.get('reply')) ?? 'all';

  const reviews = useVendorReviews({ page, limit: PAGE_SIZE, replyFilter });
  const complaints = useVendorTickets(TICKET_TAB_CATEGORIES.complaints, page);
  const returns = useVendorTickets(TICKET_TAB_CATEGORIES.returns, page);

  const counts = complaints.data?.meta.counts;
  const complaintCount = counts?.COMPLAINT ?? 0;
  const returnCount = (counts?.RETURN ?? 0) + (counts?.RTO ?? 0);
  const reviewCount = reviews.data?.meta.total ?? 0;
  const awaitingReply = reviews.data?.meta.awaitingReplyCount ?? 0;

  function setParam(key: string, value: string | undefined): void {
    const next = new URLSearchParams(params);
    if (value === undefined) next.delete(key);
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

  function renderTickets(rows: SupportTicket[]) {
    if (rows.length === 0) {
      return <EmptyState title={t('reviews.empty.tickets')} />;
    }

    return rows.map((row) => (
      <Card key={row.id}>
        <Stack gap="snug">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-foreground text-body font-semibold">{row.subject}</span>
            <Stack direction="row" gap="snug">
              <Badge tone={row.status === 'ESCALATED' ? 'warning' : 'neutral'}>
                {t(`reviews.ticketStatus.${row.status}`)}
              </Badge>
              <Badge tone="info">{t(`reviews.ticketCategory.${row.category}`)}</Badge>
            </Stack>
          </div>

          <p className="text-muted-foreground text-label">
            {row.orderRef === null
              ? t('reviews.ticket.noOrderRef')
              : `${t('reviews.ticket.orderRef')}: ${row.orderRef}`}{' '}
            · {formatDate(i18n.language, row.createdAt)}
          </p>

          <p className="text-foreground text-body">{row.description}</p>

          <Stack direction="row" gap="snug">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setTicket(row.id);
              }}
            >
              {t('reviews.ticket.conversation')}
            </Button>
          </Stack>
        </Stack>
      </Card>
    ));
  }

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

              {reviews.isError ? <Alert tone="danger">{t('common.loadFailed')}</Alert> : null}

              {reviews.data?.items.length === 0 ? (
                <EmptyState title={t('reviews.empty.reviews')} />
              ) : null}

              {(reviews.data?.items ?? []).map((review) => (
                <ReviewCard key={review.id} review={review} />
              ))}

              {reviews.data === undefined || reviews.data.meta.totalPages <= 1 ? null : (
                <Pagination
                  page={reviews.data.meta.page}
                  totalPages={reviews.data.meta.totalPages}
                  summary={t('common.pageSummary', { total: reviews.data.meta.total })}
                  previousLabel={t('common.previous')}
                  nextLabel={t('common.next')}
                  onPageChange={(next) => {
                    setParam('page', String(next));
                  }}
                />
              )}
            </>
          ) : tickets.isError ? (
            <Alert tone="danger">{t('common.loadFailed')}</Alert>
          ) : (
            renderTickets(tickets.data?.items ?? [])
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
