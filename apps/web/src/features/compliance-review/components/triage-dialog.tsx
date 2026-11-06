import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  SLA_HOLD_STATUSES,
  SLA_SEVERITIES,
  useComplianceReviewers,
  useTriageApplication,
  type SlaBacklogItem,
  type SlaHoldStatus,
  type SlaSeverity,
} from '@/features/compliance-review/api/use-sla-backlog';
import { Button, Dialog, Select, useToast } from '@/shared/ui';

const NO_REVIEWER = '';
const NO_HOLD = '';

function toSeverity(value: string): SlaSeverity | undefined {
  return SLA_SEVERITIES.find((candidate) => candidate === value);
}

function toHold(value: string): SlaHoldStatus | null {
  return SLA_HOLD_STATUSES.find((candidate) => candidate === value) ?? null;
}

/**
 * "Phân loại" of one backlog row: who holds it, how bad it is, whether it is
 * parked (plan/10 4a, DR-0044 §6). Figma `504:50363` shows the three values
 * as columns; this dialog is where they are set.
 */
export function TriageDialog({ item, onClose }: { item: SlaBacklogItem; onClose: () => void }) {
  const { t } = useTranslation('compliance');
  const { showToast } = useToast();
  const reviewers = useComplianceReviewers();
  const triage = useTriageApplication();

  const [reviewerId, setReviewerId] = useState(item.assignedReviewer?.id ?? NO_REVIEWER);
  const [severity, setSeverity] = useState<SlaSeverity>(item.severity);
  const [hold, setHold] = useState<string>(item.reviewHoldStatus ?? NO_HOLD);

  return (
    <Dialog
      title={t('slaBacklog.triageDialog.title', { name: item.legalName })}
      closeLabel={t('close')}
      onClose={onClose}
      width="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button
            isLoading={triage.isPending}
            onClick={() => {
              triage.mutate(
                {
                  id: item.id,
                  body: {
                    assignedReviewerId: reviewerId === NO_REVIEWER ? null : reviewerId,
                    severity,
                    reviewHoldStatus: toHold(hold),
                  },
                },
                {
                  onSuccess: () => {
                    showToast({ type: 'success', message: t('slaBacklog.toasts.triaged') });
                    onClose();
                  },
                },
              );
            }}
          >
            {t('slaBacklog.triageDialog.save')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Select
          label={t('slaBacklog.triageDialog.reviewer')}
          value={reviewerId}
          placeholder={t('slaBacklog.noReviewer')}
          disabled={reviewers.isPending}
          options={(reviewers.data ?? []).map((reviewer) => ({
            value: reviewer.id,
            label: reviewer.isHead
              ? t('slaBacklog.triageDialog.head', { name: reviewer.fullName })
              : reviewer.fullName,
          }))}
          onChange={(event) => {
            setReviewerId(event.target.value);
          }}
        />
        <Select
          label={t('slaBacklog.triageDialog.severity')}
          value={severity}
          options={SLA_SEVERITIES.map((candidate) => ({
            value: candidate,
            label: t(`slaBacklog.severities.${candidate}`),
          }))}
          onChange={(event) => {
            setSeverity(toSeverity(event.target.value) ?? 'NORMAL');
          }}
        />
        <Select
          label={t('slaBacklog.triageDialog.hold')}
          value={hold}
          placeholder={t('slaBacklog.triageDialog.holdNone')}
          options={SLA_HOLD_STATUSES.map((candidate) => ({
            value: candidate,
            label: t(`slaBacklog.states.${candidate}`),
          }))}
          onChange={(event) => {
            setHold(event.target.value);
          }}
        />
      </div>
    </Dialog>
  );
}
