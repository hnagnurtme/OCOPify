import {
  ArrowUpRight,
  CircleCheck,
  Clock3,
  Eye,
  Inbox,
  Send,
  SlidersHorizontal,
  TriangleAlert,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';

import {
  SLA_ESCALATION_FILTERS,
  SLA_OVERDUE_BANDS,
  SLA_SEVERITIES,
  useComplianceReviewers,
  useEscalateApplications,
  useSlaBacklog,
  useSlaStats,
  type SlaBacklogItem,
  type SlaSeverity,
} from '@/features/compliance-review/api/use-sla-backlog';
import { TriageDialog } from '@/features/compliance-review/components/triage-dialog';
import { applicationCode, formatCount } from '@/features/compliance-review/format';
import {
  isEscalationToday,
  slaWorkState,
  splitOverdue,
  type SlaWorkState,
} from '@/features/compliance-review/sla-backlog';
import {
  ActionTooltip,
  OpsDataTable,
  OpsPagination,
  OpsStatusBadge,
  OpsTableToolbar,
  RowActions,
  resolveTableState,
  type OpsTableColumn,
} from '@/shared/components';
import { parseTablePageSize } from '@/shared/hooks';
import {
  Alert,
  Button,
  CheckboxField,
  Dialog,
  IdentityCell,
  PageHeader,
  PageShell,
  Select,
  StatTile,
  buttonVariants,
  useToast,
  type BadgeTone,
} from '@/shared/ui';

const DEFAULT_PAGE_SIZE = 20;

const SEVERITY_TONES = {
  NORMAL: 'neutral',
  HIGH: 'warning',
  CRITICAL: 'danger',
} as const satisfies Record<SlaSeverity, BadgeTone>;

const STATE_TONES = {
  NEW: 'info',
  IN_REVIEW: 'warning',
  AWAITING_CROSSCHECK: 'warning',
  ON_HOLD: 'danger',
} as const satisfies Record<SlaWorkState, BadgeTone>;

function pick<T extends string>(values: readonly T[], raw: string | null): T | undefined {
  return values.find((candidate) => candidate === raw);
}

/**
 * "Hồ sơ quá hạn SLA 24 giờ" — `/compliance/applications/sla`, Figma
 * `504:50363` (plan/10 4a, DR-0044 §6).
 *
 * Under "Xét duyệt gian hàng" in the sidebar (plan/10 §5.2): the path sits
 * below `/compliance/applications`, so that row lights up. Filters and page
 * live in the URL (rule 04 §C3); the selection is local and cleared whenever
 * the rows change under it.
 */
export function SlaBacklogPage() {
  const { t, i18n } = useTranslation('compliance');
  const language = i18n.language;
  const { showToast } = useToast();
  const [params, setParams] = useSearchParams();

  const page = Math.max(1, Number(params.get('page') ?? '1') || 1);
  const pageSize = parseTablePageSize(params.get('limit'), DEFAULT_PAGE_SIZE);
  const severity = pick(SLA_SEVERITIES, params.get('severity'));
  const overdue = pick(SLA_OVERDUE_BANDS, params.get('overdue'));
  const escalation = pick(SLA_ESCALATION_FILTERS, params.get('escalation'));
  const reviewerParam = params.get('reviewer') ?? '';

  const backlog = useSlaBacklog({
    page,
    limit: pageSize,
    severity,
    overdue,
    escalation,
    reviewerId: reviewerParam === '' ? undefined : reviewerParam,
  });
  const stats = useSlaStats();
  const reviewers = useComplianceReviewers();
  const escalate = useEscalateApplications();

  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [triageItem, setTriageItem] = useState<SlaBacklogItem | null>(null);
  const [isRulesOpen, setIsRulesOpen] = useState(false);

  const rows = backlog.data?.items ?? [];
  const selectableIds = rows.filter((row) => row.escalatedAt === null).map((row) => row.id);
  const selectedOnPage = selectableIds.filter((id) => selected.has(id));
  const isPageSelected = selectableIds.length > 0 && selectedOnPage.length === selectableIds.length;

  const setParam = (key: string, value: string | undefined) => {
    const next = new URLSearchParams(params);
    if (value === undefined || value === '') next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.delete('page');
    setSelected(new Set());
    setParams(next);
  };

  const toggle = (id: string, isChecked: boolean) => {
    setSelected((previous) => {
      const next = new Set(previous);
      if (isChecked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const format = (value: number | undefined) =>
    value === undefined ? '—' : formatCount(language, value);
  const formatDateTime = (iso: string | null) =>
    iso === null
      ? '—'
      : new Date(iso).toLocaleString(language, { dateStyle: 'short', timeStyle: 'short' });

  const columns: readonly OpsTableColumn<SlaBacklogItem>[] = [
    {
      id: 'select',
      header: t('slaBacklog.columns.select'),
      width: 'xs',
      isStickyStart: true,
      hideable: false,
      cell: (row) =>
        row.escalatedAt === null ? (
          <CheckboxField
            id={`sla-select-${row.id}`}
            label={
              <span className="sr-only">{t('slaBacklog.selectRow', { name: row.legalName })}</span>
            }
            checked={selected.has(row.id)}
            onChange={(event) => {
              toggle(row.id, event.target.checked);
            }}
          />
        ) : null,
    },
    {
      id: 'application',
      header: t('slaBacklog.columns.application'),
      kind: 'identity',
      width: 'fill',
      hideable: false,
      cell: (row) => (
        <IdentityCell
          to={`/compliance/applications/${row.id}`}
          primary={row.legalName}
          secondary={applicationCode(row.id)}
        />
      ),
    },
    {
      id: 'submittedAt',
      header: t('slaBacklog.columns.submittedAt'),
      kind: 'datetime',
      priority: 3,
      cell: (row) => formatDateTime(row.submittedAt),
    },
    {
      id: 'overdue',
      header: t('slaBacklog.columns.overdue'),
      cell: (row) => (
        <span className="tabular-nums">
          {t('slaBacklog.overdueDuration', splitOverdue(row.overdueMinutes))}
        </span>
      ),
    },
    {
      id: 'severity',
      header: t('slaBacklog.columns.severity'),
      kind: 'status',
      cell: (row) => (
        <OpsStatusBadge
          variant={row.severity === 'CRITICAL' ? 'solid' : 'status'}
          tone={SEVERITY_TONES[row.severity]}
          label={t(`slaBacklog.severities.${row.severity}`)}
        />
      ),
    },
    {
      id: 'state',
      header: t('slaBacklog.columns.state'),
      kind: 'status',
      priority: 2,
      cell: (row) => {
        const state = slaWorkState(row);
        return <OpsStatusBadge tone={STATE_TONES[state]} label={t(`slaBacklog.states.${state}`)} />;
      },
    },
    {
      id: 'reviewer',
      header: t('slaBacklog.columns.reviewer'),
      priority: 2,
      cell: (row) =>
        row.assignedReviewer?.fullName ?? (
          <span className="text-muted-foreground">{t('slaBacklog.noReviewer')}</span>
        ),
    },
    {
      id: 'escalation',
      header: t('slaBacklog.columns.escalation'),
      kind: 'badge',
      cell: (row) =>
        row.escalatedAt === null ? (
          <OpsStatusBadge
            variant="outline"
            tone="neutral"
            label={t('slaBacklog.escalationStates.NOT_ESCALATED')}
          />
        ) : (
          <ActionTooltip
            content={
              row.escalatedToName === null
                ? ''
                : t('slaBacklog.escalatedTo', { name: row.escalatedToName })
            }
          >
            <span>
              <OpsStatusBadge
                variant="outline"
                tone="info"
                label={t('slaBacklog.escalationStates.ESCALATED')}
              />
            </span>
          </ActionTooltip>
        ),
    },
    {
      id: 'action',
      header: t('slaBacklog.columns.action'),
      kind: 'actions',
      hideable: false,
      cell: (row) => (
        <RowActions
          maxInline={2}
          actions={[
            {
              key: 'triage',
              label: t('slaBacklog.triage'),
              icon: SlidersHorizontal,
              onClick: () => {
                setTriageItem(row);
              },
            },
            {
              key: 'detail',
              label: t('slaBacklog.detail'),
              icon: Eye,
              to: `/compliance/applications/${row.id}`,
            },
          ]}
        />
      ),
    },
  ];

  const hasFilters =
    severity !== undefined ||
    overdue !== undefined ||
    escalation !== undefined ||
    reviewerParam !== '';
  const resolvedState = resolveTableState({
    query: backlog,
    hasData: backlog.data !== undefined,
    rowCount: rows.length,
    hasFilters,
  });

  const awaitingEscalation = stats.data?.awaitingEscalation ?? 0;

  return (
    <PageShell
      width="full"
      header={
        <PageHeader
          title={t('slaBacklog.title')}
          subtitle={t('slaBacklog.subtitle')}
          actions={
            <div className="flex flex-wrap gap-2">
              <Link
                className={buttonVariants({ variant: 'ghost', size: 'sm' })}
                to="/compliance/applications"
              >
                {t('slaBacklog.back')}
              </Link>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setIsRulesOpen(true);
                }}
              >
                <Clock3 className="size-4" aria-hidden="true" />
                {t('slaBacklog.rulesButton')}
              </Button>
            </div>
          }
        />
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatTile
            label={t('slaBacklog.kpi.backlog')}
            value={format(stats.data?.backlog)}
            icon={Inbox}
            iconTone="danger"
            hint={t('slaBacklog.kpi.backlogHint')}
            isLoading={stats.isPending}
          />
          <StatTile
            label={t('slaBacklog.kpi.awaitingEscalation')}
            value={format(stats.data?.awaitingEscalation)}
            icon={TriangleAlert}
            iconTone="danger"
            hint={t('slaBacklog.kpi.awaitingEscalationHint')}
            isLoading={stats.isPending}
          />
          <StatTile
            label={t('slaBacklog.kpi.escalated')}
            value={format(stats.data?.escalated)}
            icon={ArrowUpRight}
            iconTone="warning"
            hint={t('slaBacklog.kpi.escalatedHint')}
            isLoading={stats.isPending}
          />
          <StatTile
            label={t('slaBacklog.kpi.dueSoon')}
            value={format(stats.data?.dueSoon)}
            icon={CircleCheck}
            iconTone="success"
            hint={t('slaBacklog.kpi.dueSoonHint')}
            isLoading={stats.isPending}
          />
        </div>

        {stats.data !== undefined && awaitingEscalation > 0 ? (
          <Alert
            tone="danger"
            title={t('slaBacklog.alertTitle', { count: awaitingEscalation })}
            action={
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setParam('overdue', 'OVER_72H');
                }}
              >
                {t('slaBacklog.overdueBands.OVER_72H')}
              </Button>
            }
          >
            {isEscalationToday(stats.data.nextEscalationAt)
              ? t('slaBacklog.alertToday')
              : t('slaBacklog.alertTomorrow')}
          </Alert>
        ) : null}

        <OpsDataTable
          tableId="compliance-sla-backlog"
          caption={t('slaBacklog.tableTitle')}
          columns={columns}
          rows={rows}
          rowKey={(row) => row.id}
          state={resolvedState.state}
          isRefetchError={resolvedState.isRefetchError}
          onRetry={() => {
            void backlog.refetch();
            void stats.refetch();
          }}
          pageSize={pageSize}
          emptyLabel={t('slaBacklog.empty')}
          noResultsState={{
            onClearFilters: () => {
              setSelected(new Set());
              setParams(new URLSearchParams());
            },
          }}
          rowClassName={(row) => (row.severity === 'CRITICAL' ? 'bg-destructive-light' : undefined)}
          toolbar={(columnsControl) => (
            <OpsTableToolbar
              columnsControl={columnsControl}
              onReload={() => {
                void backlog.refetch();
                void stats.refetch();
              }}
              reloadLabel={t('reload')}
              isReloading={backlog.isFetching}
              filters={
                <>
                  <Select
                    size="sm"
                    aria-label={t('slaBacklog.filters.severity')}
                    value={severity ?? ''}
                    placeholder={t('slaBacklog.filters.allSeverities')}
                    options={SLA_SEVERITIES.map((candidate) => ({
                      value: candidate,
                      label: t(`slaBacklog.severities.${candidate}`),
                    }))}
                    onChange={(event) => {
                      setParam('severity', event.target.value);
                    }}
                  />
                  <Select
                    size="sm"
                    aria-label={t('slaBacklog.filters.overdue')}
                    value={overdue ?? ''}
                    placeholder={t('slaBacklog.filters.allOverdue')}
                    options={SLA_OVERDUE_BANDS.map((candidate) => ({
                      value: candidate,
                      label: t(`slaBacklog.overdueBands.${candidate}`),
                    }))}
                    onChange={(event) => {
                      setParam('overdue', event.target.value);
                    }}
                  />
                  <Select
                    size="sm"
                    aria-label={t('slaBacklog.filters.reviewer')}
                    value={reviewerParam}
                    placeholder={t('slaBacklog.filters.allReviewers')}
                    options={[
                      { value: 'UNASSIGNED', label: t('slaBacklog.filters.unassigned') },
                      ...(reviewers.data ?? []).map((reviewer) => ({
                        value: reviewer.id,
                        label: reviewer.fullName,
                      })),
                    ]}
                    onChange={(event) => {
                      setParam('reviewer', event.target.value);
                    }}
                  />
                  <Select
                    size="sm"
                    aria-label={t('slaBacklog.filters.escalation')}
                    value={escalation ?? ''}
                    placeholder={t('slaBacklog.filters.allEscalation')}
                    options={SLA_ESCALATION_FILTERS.map((candidate) => ({
                      value: candidate,
                      label: t(`slaBacklog.escalationStates.${candidate}`),
                    }))}
                    onChange={(event) => {
                      setParam('escalation', event.target.value);
                    }}
                  />
                </>
              }
              actions={
                <div className="flex items-center gap-3">
                  <CheckboxField
                    id="sla-select-page"
                    label={t('slaBacklog.selectPage')}
                    checked={isPageSelected}
                    disabled={selectableIds.length === 0}
                    onChange={(event) => {
                      setSelected(event.target.checked ? new Set(selectableIds) : new Set());
                    }}
                  />
                  <Button
                    size="sm"
                    disabled={selected.size === 0}
                    isLoading={escalate.isPending}
                    onClick={() => {
                      escalate.mutate([...selected], {
                        onSuccess: (result) => {
                          setSelected(new Set());
                          showToast({
                            type: 'success',
                            message: t('slaBacklog.toasts.escalated', {
                              count: result.escalatedIds.length,
                            }),
                          });
                          if (result.skippedIds.length > 0) {
                            showToast({
                              type: 'info',
                              message: t('slaBacklog.toasts.skipped', {
                                count: result.skippedIds.length,
                              }),
                            });
                          }
                        },
                      });
                    }}
                  >
                    <Send className="size-4" aria-hidden="true" />
                    {selected.size === 0
                      ? t('slaBacklog.escalateSelected')
                      : t('slaBacklog.escalateSelectedCount', { count: selected.size })}
                  </Button>
                </div>
              }
            />
          )}
          footer={
            backlog.data === undefined ? null : (
              <OpsPagination
                page={backlog.data.meta.page}
                pageSize={pageSize}
                total={backlog.data.meta.total}
                totalPages={backlog.data.meta.totalPages}
                summary={t('slaBacklog.tableSummary', { count: backlog.data.meta.total })}
                onPageChange={(next) => {
                  setParam('page', String(next));
                }}
                onPageSizeChange={(nextSize) => {
                  setParam('limit', nextSize === DEFAULT_PAGE_SIZE ? undefined : String(nextSize));
                }}
              />
            )
          }
        />
      </div>

      {triageItem === null ? null : (
        <TriageDialog
          item={triageItem}
          onClose={() => {
            setTriageItem(null);
          }}
        />
      )}

      {isRulesOpen ? (
        <Dialog
          title={t('slaBacklog.rulesTitle')}
          closeLabel={t('close')}
          width="sm"
          onClose={() => {
            setIsRulesOpen(false);
          }}
        >
          <ul className="text-body list-disc space-y-2 pl-5">
            {(['deadline', 'escalation', 'manual', 'triage'] as const).map((key) => (
              <li key={key}>{t(`slaBacklog.rules.${key}`)}</li>
            ))}
          </ul>
        </Dialog>
      ) : null}
    </PageShell>
  );
}
