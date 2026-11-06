import { ArrowRight, CircleCheck, CircleX, FileText, FileWarning } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';

import {
  useApproveRenewal,
  useRejectRenewal,
  useRenewal,
  useRequestRenewalInfo,
  type CertificationView,
  type RenewalDetail,
} from '@/features/compliance-review/api/use-renewals';
import { RemainingDaysBadge } from '@/features/compliance-review/components/remaining-days-badge';
import {
  Alert,
  Badge,
  Button,
  Card,
  DataList,
  ErrorState,
  PageHeader,
  PageShell,
  Skeleton,
  Textarea,
  TEXT_LINK,
  useToast,
  type DataListEntry,
} from '@/shared/ui';

const MAX_NOTE_LENGTH = 1000;
const MIN_NOTE_LENGTH = 5;

type ComparedField = 'certificateNumber' | 'stars' | 'issuedAt' | 'expiresAt' | 'authority';

function compareValue(view: CertificationView, field: ComparedField): string {
  switch (field) {
    case 'certificateNumber':
      return view.certificateNumber;
    case 'stars':
      return String(view.starRating);
    case 'issuedAt':
      return view.issuedAt;
    case 'expiresAt':
      return view.expiresAt;
    case 'authority':
      return view.issuingAuthority;
  }
}

const COMPARED_FIELDS: readonly ComparedField[] = [
  'certificateNumber',
  'stars',
  'issuedAt',
  'expiresAt',
  'authority',
];

/**
 * One certificate column of "Đối chiếu dữ liệu chứng nhận" (Figma `504:50756`
 * and `504:50782`). On the proposed side, a field that differs from the
 * current certificate is drawn in the primary tone and named as changed for a
 * screen reader — the colour alone would not say it (rule 11 §G2).
 */
function CertificationPanel({
  title,
  badge,
  view,
  other,
  isProposed,
}: {
  title: string;
  badge: ReactNode;
  view: CertificationView;
  /** The certificate it replaces; null for a first-time declaration, so nothing is "changed". */
  other: CertificationView | null;
  isProposed: boolean;
}) {
  const { t, i18n } = useTranslation('compliance');
  const formatDate = (iso: string) => new Date(iso).toLocaleDateString(i18n.language);

  const display: Record<ComparedField, string> = {
    certificateNumber: view.certificateNumber,
    stars: t('certifications.stars', { count: view.starRating }),
    issuedAt: formatDate(view.issuedAt),
    expiresAt: formatDate(view.expiresAt),
    authority: view.issuingAuthority,
  };

  const entries: DataListEntry[] = COMPARED_FIELDS.map((field) => {
    const isChanged =
      isProposed && other !== null && compareValue(view, field) !== compareValue(other, field);
    return {
      id: field,
      label: t(`renewals.fields.${field}`),
      value: isChanged ? (
        <span className="text-primary font-semibold">
          {display[field]}
          <span className="sr-only"> ({t('renewals.changed')})</span>
        </span>
      ) : (
        display[field]
      ),
    };
  });

  entries.push({
    id: 'document',
    label: t('renewals.fields.document'),
    value:
      view.document === null ? null : view.document.url === null ? (
        <span className="text-muted-foreground">{t('renewals.documentUnavailable')}</span>
      ) : (
        <a
          className={TEXT_LINK}
          href={view.document.url}
          target="_blank"
          rel="noreferrer"
          aria-label={t('renewals.viewDocument', { name: view.document.fileName })}
        >
          <FileText className="mr-1 inline size-4" aria-hidden="true" />
          {view.document.fileName}
        </a>
      ),
    isStacked: true,
  });

  return (
    <section
      className={isProposed ? 'bg-primary-light rounded-inner p-4' : 'bg-muted rounded-inner p-4'}
      aria-label={title}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-label text-foreground font-semibold">{title}</h3>
        {badge}
      </div>
      <DataList entries={entries} fallback={t('renewals.noDocument')} />
    </section>
  );
}

function DecisionCard({ detail, onApproved }: { detail: RenewalDetail; onApproved: () => void }) {
  const { t } = useTranslation('compliance');
  const { showToast } = useToast();
  const id = detail.renewal.id;
  const approve = useApproveRenewal(id);
  const requestInfo = useRequestRenewalInfo(id);
  const reject = useRejectRenewal(id);

  const [note, setNote] = useState('');
  const [isNoteMissing, setIsNoteMissing] = useState(false);

  const status = detail.renewal.status;
  const isPending = status === 'PENDING';
  const isOpen = status === 'PENDING' || status === 'NEED_INFO';
  const trimmed = note.trim();

  const withNote = (action: (value: string) => void) => {
    if (trimmed.length < MIN_NOTE_LENGTH) {
      setIsNoteMissing(true);
      return;
    }
    setIsNoteMissing(false);
    action(trimmed);
  };

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-heading text-foreground">{t('renewals.decisionTitle')}</h2>
        <p className="text-caption text-muted-foreground">{t('renewals.decisionHint')}</p>
      </div>

      {detail.renewal.reviewNote === null ? null : (
        <Alert tone="warning">
          {t('renewals.previousNote', { note: detail.renewal.reviewNote })}
        </Alert>
      )}
      {status === 'NEED_INFO' ? <Alert tone="info">{t('renewals.awaitingVendor')}</Alert> : null}

      <div className="flex flex-col gap-4 lg:flex-row lg:items-end">
        <div className="flex-1">
          <Textarea
            label={t('renewals.noteLabel')}
            placeholder={t('renewals.notePlaceholder')}
            rows={3}
            maxLength={MAX_NOTE_LENGTH}
            value={note}
            disabled={!isOpen}
            {...(isNoteMissing ? { error: t('renewals.noteRequired') } : {})}
            onChange={(event) => {
              setNote(event.target.value);
            }}
          />
        </div>
        <div className="flex flex-col items-stretch gap-2 lg:items-end">
          <Button
            disabled={!isPending}
            isLoading={approve.isPending}
            onClick={() => {
              approve.mutate(undefined, {
                onSuccess: () => {
                  showToast({
                    type: 'success',
                    message: t(
                      detail.kind === 'NEW'
                        ? 'renewals.toasts.approvedNew'
                        : 'renewals.toasts.approved',
                    ),
                  });
                  onApproved();
                },
              });
            }}
          >
            <CircleCheck className="size-4" aria-hidden="true" />
            {t(detail.kind === 'NEW' ? 'renewals.approveNew' : 'renewals.approve')}
          </Button>
          <div className="flex gap-2">
            <Button
              variant="outline"
              disabled={!isPending}
              isLoading={requestInfo.isPending}
              onClick={() => {
                withNote((value) => {
                  requestInfo.mutate(value, {
                    onSuccess: () => {
                      setNote('');
                      showToast({ type: 'success', message: t('renewals.toasts.needInfo') });
                    },
                  });
                });
              }}
            >
              <FileWarning className="size-4" aria-hidden="true" />
              {t('renewals.requestInfo')}
            </Button>
            <Button
              variant="destructive"
              disabled={!isOpen}
              isLoading={reject.isPending}
              onClick={() => {
                withNote((value) => {
                  reject.mutate(value, {
                    onSuccess: () => {
                      setNote('');
                      showToast({ type: 'success', message: t('renewals.toasts.rejected') });
                    },
                  });
                });
              }}
            >
              <CircleX className="size-4" aria-hidden="true" />
              {t('renewals.reject')}
            </Button>
          </div>
        </div>
      </div>

      {[approve.error, requestInfo.error, reject.error].map((error) =>
        error === null ? null : (
          <Alert key={error.message} tone="danger">
            {error.message}
          </Alert>
        ),
      )}
    </Card>
  );
}

/**
 * "Thẩm định gia hạn chứng nhận OCOP" — `/compliance/certifications/renewals/:id`,
 * Figma `504:50694` (plan/10 4b, Q49, DR-0044 §7).
 *
 * Approval reuses the verification endpoint the desk already holds; "Yêu cầu
 * bổ sung" and "Từ chối" are the two refusals migration 0039 made possible.
 */
export function RenewalReviewPage() {
  const { t, i18n } = useTranslation('compliance');
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const renewal = useRenewal(id);
  const formatDate = (iso: string) => new Date(iso).toLocaleDateString(i18n.language);

  const back = (
    <Link className={TEXT_LINK} to="/compliance/certifications/renewals">
      {t('renewals.back')}
    </Link>
  );

  if (renewal.isPending) {
    return (
      <PageShell width="full" header={<PageHeader title={t('renewals.title')} actions={back} />}>
        <div className="flex flex-col gap-4" aria-busy="true">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </PageShell>
    );
  }

  if (renewal.isError) {
    return (
      <PageShell width="full" header={<PageHeader title={t('renewals.title')} actions={back} />}>
        <ErrorState
          title={renewal.error.status === 404 ? t('renewals.notFound') : t('renewals.loadFailed')}
        />
      </PageShell>
    );
  }

  const detail = renewal.data;
  const { previous } = detail;
  const days = detail.daysUntilPreviousExpiry;
  /* A first-time declaration has no certificate before it: no expiry clock, no comparison. */
  const lapse = previous === null || days === null ? null : { previous, days };
  const isLapsed = lapse !== null && lapse.days < 0;
  const publishedCount = detail.affectedProducts.filter(
    (product) => product.status === 'PUBLISHED',
  ).length;

  const milestones = [
    {
      key: previous === null ? 'submittedNew' : 'submitted',
      at: detail.renewal.submittedAt,
      tone: 'success' as const,
    },
    ...(previous === null
      ? []
      : [{ key: 'previousExpires', at: previous.expiresAt, tone: 'danger' as const }]),
    { key: 'newEffective', at: detail.renewal.issuedAt, tone: 'success' as const },
  ];

  return (
    <PageShell
      width="full"
      header={
        <PageHeader
          title={t('renewals.title')}
          subtitle={t('renewals.detailSubtitle', {
            vendor: detail.vendor.name,
            product: detail.product.name,
            date: formatDate(detail.renewal.submittedAt),
          })}
          titleAdornment={
            <span className="flex items-center gap-2">
              <Badge tone={detail.kind === 'NEW' ? 'info' : 'neutral'}>
                {t(`renewals.kinds.${detail.kind}`)}
              </Badge>
              {lapse === null ? null : <RemainingDaysBadge days={lapse.days} />}
            </span>
          }
          actions={back}
        />
      }
    >
      <div className="flex flex-col gap-4">
        {previous === null ? (
          <Alert tone="info" title={t('renewals.newAlertTitle')}>
            {t('renewals.newAlertBody')}
          </Alert>
        ) : isLapsed ? (
          <Alert
            tone="danger"
            title={t('renewals.alertLapsedTitle', { date: formatDate(previous.expiresAt) })}
          >
            {t('renewals.alertLapsedBody')}
          </Alert>
        ) : (
          <Alert
            tone="warning"
            title={t('renewals.alertTitle', { date: formatDate(previous.expiresAt) })}
          >
            {t('renewals.alertBody', { count: publishedCount })}
          </Alert>
        )}

        <Card className="flex flex-col gap-4">
          <div>
            <h2 className="text-heading text-foreground">
              {t(previous === null ? 'renewals.newDataTitle' : 'renewals.compareTitle')}
            </h2>
            {previous === null ? null : (
              <p className="text-caption text-muted-foreground">{t('renewals.compareHint')}</p>
            )}
          </div>
          <div
            className={
              previous === null
                ? 'grid items-stretch gap-4'
                : 'grid items-stretch gap-4 lg:grid-cols-[1fr_auto_1fr]'
            }
          >
            {previous === null ? null : (
              <>
                <CertificationPanel
                  title={t('renewals.current')}
                  badge={
                    <Badge tone={isLapsed ? 'danger' : 'neutral'}>
                      {isLapsed ? t('renewals.lapsedBadge') : t('renewals.currentBadge')}
                    </Badge>
                  }
                  view={previous}
                  other={detail.renewal}
                  isProposed={false}
                />
                <div
                  className="text-muted-foreground hidden items-center lg:flex"
                  aria-hidden="true"
                >
                  <ArrowRight className="size-5" />
                </div>
              </>
            )}
            <CertificationPanel
              title={t(previous === null ? 'renewals.newData' : 'renewals.proposed')}
              badge={
                <Badge tone={detail.renewal.status === 'NEED_INFO' ? 'warning' : 'success'}>
                  {detail.renewal.status === 'NEED_INFO'
                    ? t('renewals.statuses.NEED_INFO')
                    : t(
                        detail.kind === 'NEW'
                          ? 'renewals.newStatusPending'
                          : 'renewals.statuses.PENDING',
                      )}
                </Badge>
              }
              view={detail.renewal}
              other={previous}
              isProposed
            />
          </div>
        </Card>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="flex flex-col gap-4">
            <div>
              <h2 className="text-heading text-foreground">{t('renewals.timelineTitle')}</h2>
              <p className="text-caption text-muted-foreground">{t('renewals.timelineHint')}</p>
            </div>
            <ol className="flex flex-col gap-3">
              {milestones.map((milestone) => (
                <li key={milestone.key} className="flex items-center gap-3">
                  <Badge tone={milestone.tone}>{formatDate(milestone.at)}</Badge>
                  <span className="text-label text-foreground">
                    {t(`renewals.milestones.${milestone.key}`)}
                  </span>
                </li>
              ))}
            </ol>
          </Card>

          <Card className="flex flex-col gap-4">
            <div>
              <h2 className="text-heading text-foreground">{t('renewals.affectedTitle')}</h2>
              <p className="text-caption text-muted-foreground">
                {t('renewals.affectedHint', {
                  count: detail.affectedProducts.length,
                  stars: (previous ?? detail.renewal).starRating,
                })}
              </p>
            </div>
            <ul className="divide-border flex flex-col divide-y">
              {detail.affectedProducts.map((product) => (
                <li
                  key={product.id}
                  className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="text-label text-foreground truncate">{product.name}</p>
                    <p className="text-caption text-muted-foreground truncate">{product.slug}</p>
                  </div>
                  <Badge tone={product.status === 'PUBLISHED' ? 'success' : 'neutral'}>
                    {product.status === 'PUBLISHED'
                      ? t('renewals.productStatuses.PUBLISHED')
                      : t('renewals.productStatuses.HIDDEN')}
                  </Badge>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <DecisionCard
          detail={detail}
          onApproved={() => {
            void navigate('/compliance/certifications/renewals');
          }}
        />
      </div>
    </PageShell>
  );
}
