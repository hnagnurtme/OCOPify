import { Check, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { formatDateTime } from '@/features/vendor-orders/format';
import type { VendorOrderHistoryEntry, VendorOrderStatus } from '@/features/vendor-orders/types';
import { cn } from '@/lib/utils';
import { Badge, type BadgeTone } from '@/shared/ui';

/**
 * Figma's `Tiến trình xử lý` (`497:42015`): the four steps of fulfilment read
 * top to bottom, each one marked done, in hand, or not reached.
 *
 * Figma writes a packing checklist under each step — carton size, best-before
 * margin, seal number. None of that exists in the data model, and inventing it
 * would put four sentences on screen that no record anywhere can contradict.
 * The four steps are instead the four transitions the state machine actually
 * has (`AWAITING_CONFIRMATION → CONFIRMED → PACKING → SHIPPING → DELIVERED`),
 * and the second line of each finished step is the moment it happened, taken
 * from `order_state_history` — a fact the server can be held to.
 *
 * `StepRail` and `StepChain` in `shared/ui` are both horizontal and both carry
 * tab semantics: they are the header of a wizard whose body is the step in
 * hand. This is a read-only vertical ladder inside a card, with a second line
 * and a chip per step, so it stays an `<ol>` here rather than bending a rail
 * that four other screens depend on.
 */

/** How far along the run a status is. The index each step is finished at. */
const STATUS_PROGRESS: Record<VendorOrderStatus, number> = {
  PENDING_PAYMENT: 0,
  AWAITING_CONFIRMATION: 0,
  CONFIRMED: 1,
  PACKING: 2,
  SHIPPING: 3,
  DELIVERED: 4,
  COMPLETED: 4,
  /* A run that ended early: no step is "in hand", so the ladder shows what was
     reached and stops pointing at a next step nobody may take. */
  CANCELLED: 0,
  DISPUTED: 3,
  RETURNED: 4,
};

/** The statuses in which the shop still has a next step to take. */
const LIVE_STATUSES: readonly VendorOrderStatus[] = [
  'AWAITING_CONFIRMATION',
  'CONFIRMED',
  'PACKING',
  'SHIPPING',
  'DELIVERED',
];

/** Each step, and the history row whose `toStatus` dates it. */
const STEPS = [
  { id: 'confirmation', reachedBy: 'CONFIRMED' },
  { id: 'packing', reachedBy: 'PACKING' },
  { id: 'handover', reachedBy: 'SHIPPING' },
  { id: 'delivery', reachedBy: 'DELIVERED' },
] as const;

type StepState = 'done' | 'current' | 'pending';

const MARKER_STYLES: Record<StepState, string> = {
  done: 'border-primary bg-primary text-primary-foreground',
  current: 'border-primary bg-primary-light text-primary',
  pending: 'border-border bg-card text-muted-foreground',
};

const CONNECTOR_STYLES: Record<StepState, string> = {
  done: 'bg-primary-light',
  current: 'bg-border',
  pending: 'bg-border',
};

const PILL_TONES: Record<StepState, BadgeTone> = {
  done: 'success',
  current: 'primary',
  pending: 'neutral',
};

export interface OrderProgressProps {
  status: VendorOrderStatus;
  history: readonly VendorOrderHistoryEntry[];
  language: string;
}

export function OrderProgress({ status, history, language }: OrderProgressProps) {
  const { t } = useTranslation('vendorOrders');

  const isCancelled = status === 'CANCELLED';
  /* A cancelled run stops where it stopped: the steps the history dates stay
     done, and a closing row says why nothing after them moved. */
  const reached = isCancelled
    ? STEPS.filter((step) => history.some((entry) => entry.toStatus === step.reachedBy)).length
    : STATUS_PROGRESS[status];
  const isLive = LIVE_STATUSES.includes(status);
  const cancelledAt = isCancelled
    ? [...history].reverse().find((entry) => entry.toStatus === 'CANCELLED')
    : undefined;

  return (
    <ol className="flex flex-col">
      {STEPS.map((step, index) => {
        const state: StepState =
          index < reached ? 'done' : index === reached && isLive ? 'current' : 'pending';
        const isLast = index === STEPS.length - 1 && !isCancelled;

        const reachedAt = history.find((entry) => entry.toStatus === step.reachedBy);
        const stamp =
          reachedAt === undefined ? null : formatDateTime(language, reachedAt.createdAt);

        return (
          <li key={step.id} className="flex gap-3">
            {/* The marker column: the disc, then the line that runs into the
                next one. The line is painted by the step it leaves, so the
                track fills in behind the run exactly once. */}
            <div className="flex flex-col items-center">
              <span
                aria-hidden="true"
                className={cn(
                  'text-caption rounded-pill flex size-7 shrink-0 items-center justify-center border-2 font-semibold tabular-nums',
                  MARKER_STYLES[state],
                )}
              >
                {state === 'done' ? <Check className="size-4" /> : String(index + 1)}
              </span>
              {isLast ? null : (
                <span aria-hidden="true" className={cn('w-0.5 flex-1', CONNECTOR_STYLES[state])} />
              )}
            </div>

            <div
              className={cn(
                'flex min-w-0 flex-1 flex-wrap items-start justify-between gap-2',
                isLast ? '' : 'pb-4',
              )}
            >
              <div className="min-w-0">
                <p className="text-foreground text-body font-semibold">
                  {t(`progress.${step.id}.title`)}
                </p>
                <p className="text-muted-foreground text-caption">
                  {stamp ?? t(`progress.${step.id}.hint`)}
                </p>
              </div>
              <Badge tone={PILL_TONES[state]}>{t(`progress.state.${state}`)}</Badge>
            </div>
          </li>
        );
      })}
      {isCancelled ? (
        <li className="flex gap-3">
          <div className="flex flex-col items-center">
            <span
              aria-hidden="true"
              className="border-destructive bg-destructive-light text-destructive text-caption rounded-pill flex size-7 shrink-0 items-center justify-center border-2 font-semibold"
            >
              <X className="size-4" />
            </span>
          </div>
          <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-foreground text-body font-semibold">
                {t('progress.cancelled.title')}
              </p>
              <p className="text-muted-foreground text-caption">
                {(cancelledAt === undefined
                  ? null
                  : formatDateTime(language, cancelledAt.createdAt)) ??
                  t('progress.cancelled.hint')}
              </p>
            </div>
            <Badge tone="danger">{t('status.CANCELLED')}</Badge>
          </div>
        </li>
      ) : null}
    </ol>
  );
}
