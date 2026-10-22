import { CheckCircle2, Clock, FileWarning, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate } from 'react-router-dom';

import { selectHasActiveVendor, useAuthStore } from '@/entities/session';
import {
  destinationFor,
  VENDOR_APPLY_PATH,
  VENDOR_DASHBOARD_PATH,
} from '@/entities/vendor-application';
import { useMyApplication } from '@/features/vendor-onboarding/api';
import { cn } from '@/lib/utils';
import {
  Alert,
  Button,
  buttonVariants,
  Card,
  DataList,
  ErrorState,
  PageLoader,
  StepChain,
  type StepChainEntry,
} from '@/shared/ui';

/**
 * What an applicant sees once the hồ sơ is out of their hands.
 *
 * It is also the result page for a rejection, because the two carry the same
 * facts and differ only in the verdict — a second page would duplicate the
 * identity block and then drift from it.
 */
/**
 * Where the hồ sơ is, as four milestones.
 *
 * Derived from `status` and nothing else, so the picture cannot drift from the
 * state machine: a page that remembered its own progress would keep showing
 * "đang thẩm định" after an admin sent the hồ sơ back.
 */
function timelineFor(status: string, t: (key: string) => string): readonly StepChainEntry[] {
  const isSubmitted = status !== 'DRAFT' && status !== 'WITHDRAWN';
  const isDecided = status === 'ACCEPTED' || status === 'REJECTED';
  const isSentBack = status === 'NEED_INFO';

  return [
    {
      id: 'submitted',
      label: t('pending.timeline.submitted'),
      state: isSubmitted ? 'done' : 'current',
    },
    {
      id: 'review',
      label: t('pending.timeline.review'),
      state: isDecided ? 'done' : isSentBack ? 'rejected' : isSubmitted ? 'current' : 'pending',
    },
    {
      id: 'decision',
      label: t('pending.timeline.decision'),
      state: status === 'REJECTED' ? 'rejected' : isDecided ? 'done' : 'pending',
    },
    {
      id: 'store',
      label: t('pending.timeline.store'),
      state: status === 'ACCEPTED' ? 'done' : 'pending',
    },
  ];
}

export function ApplicationStatusPage() {
  const { t, i18n } = useTranslation('vendorOnboarding');
  const hasActiveVendor = useAuthStore(selectHasActiveVendor);
  const { data: application, isPending, isError, refetch } = useMyApplication();

  if (isPending) return <PageLoader />;

  if (isError) {
    return (
      <ErrorState
        title={t('wizard.loadFailed')}
        action={
          <Button
            onClick={() => {
              void refetch();
            }}
          >
            {t('wizard.retry')}
          </Button>
        }
      />
    );
  }

  if (application === null) {
    if (hasActiveVendor) {
      return <Navigate to={VENDOR_DASHBOARD_PATH} replace />;
    }
    return <Navigate to={VENDOR_APPLY_PATH} replace />;
  }

  const isRejected = application.status === 'REJECTED';
  const isAccepted = application.status === 'ACCEPTED';
  /*
   * In the queue, nothing for the applicant to do: the page is the thank-you
   * and the promise of Figma 222:11134, not a status report. The timeline and
   * the facts are for the states where something changed.
   */
  const isInQueue = application.status === 'SUBMITTED' || application.status === 'RESUBMITTED';

  /*
   * A date and a weekday, not "within 24 hours". `reviewDueAt` is computed from
   * working hours and skips the weekend, so an applicant who submits on Friday
   * afternoon reading "24 hours" phones the hotline on Saturday morning.
   */
  const dueAt =
    application.reviewDueAt === null || application.reviewDueAt === undefined
      ? undefined
      : new Intl.DateTimeFormat(i18n.language, {
          weekday: 'long',
          day: '2-digit',
          month: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        }).format(new Date(application.reviewDueAt));

  return (
    <Card className="max-w-dialog-lg mx-auto pb-24 text-center max-sm:border-0 max-sm:bg-transparent max-sm:shadow-none sm:p-8">
      {/*
        The mark sits in a filled disc (Figma 222:11136): a bare outline icon on
        a white card read as decoration, and the verdict is the first thing the
        page has to say.
      */}
      <span
        className={cn(
          'rounded-pill mx-auto mb-4 flex size-20 items-center justify-center',
          isAccepted ? 'bg-success' : isRejected ? 'bg-destructive' : 'bg-primary',
        )}
        aria-hidden="true"
      >
        {isAccepted ? (
          <CheckCircle2 className="text-primary-foreground size-10" />
        ) : isRejected ? (
          <FileWarning className="text-primary-foreground size-10" />
        ) : (
          <Clock className="text-primary-foreground size-10" />
        )}
      </span>

      <h1 className="text-title text-foreground">
        {isAccepted
          ? t('pending.acceptedTitle')
          : isRejected
            ? t('pending.rejectedTitle')
            : t('pending.title')}
      </h1>

      {isRejected ? null : (
        <p className="text-body text-muted-foreground mx-auto mt-3 max-w-prose">
          {isInQueue ? t('pending.thanks') : t('pending.body')}
        </p>
      )}

      {/*
        "24 giờ làm việc" is the server's SLA (`calculateReviewDueAt(now, 24)`),
        so the Figma line is true. The date under it stays: working hours skip
        the weekend, and a Friday applicant reading "24 hours" alone phones on
        Saturday.
      */}
      {isInQueue ? (
        <div className="bg-muted rounded-surface mt-6 flex flex-col items-center gap-2 p-4 sm:flex-row sm:text-left">
          <ShieldCheck className="text-primary size-5 shrink-0" aria-hidden="true" />
          <p className="text-body text-foreground flex-1">
            {t('pending.commitmentLead')}{' '}
            <strong className="text-primary">{t('pending.commitmentWindow')}</strong>
            {dueAt === undefined ? null : (
              <span className="text-label text-muted-foreground block">
                {t('pending.dueAt', { when: dueAt })}
              </span>
            )}
          </p>
        </div>
      ) : null}

      {isRejected && application.rejectionReason !== null ? (
        <Alert tone="danger" className="mt-4 text-left">
          <strong className="block">{t('pending.rejectedReason')}</strong>
          {application.rejectionReason}
        </Alert>
      ) : null}

      {application.status === 'NEED_INFO' && application.needInfoMessage !== null ? (
        <Alert tone="warning" className="mt-4 text-left">
          <strong className="block">{t('wizard.needInfoTitle')}</strong>
          {application.needInfoMessage}
        </Alert>
      ) : null}

      {isInQueue ? null : (
        <>
          <StepChain
            className="mt-6 justify-center"
            label={t('pending.timeline.label')}
            entries={timelineFor(application.status, t)}
          />

          <DataList
            className="mt-6 text-left"
            entries={[
              { id: 'legalName', label: t('pending.legalName'), value: application.legalName },
              ...(application.submittedAt === null || application.submittedAt === undefined
                ? []
                : [
                    {
                      id: 'submittedAt',
                      label: t('pending.submittedAt'),
                      value: new Date(application.submittedAt).toLocaleString(i18n.language),
                    },
                  ]),
              ...(dueAt === undefined
                ? []
                : [{ id: 'dueAt', label: t('pending.dueAtLabel'), value: dueAt }]),
            ]}
          />
        </>
      )}

      {/*
        Full width, primary when it is the only way on (Figma 222:11153). On a
        phone the actions are held to the foot of the screen, as in the wizard.
      */}
      <div className="border-border bg-card shadow-floating fixed inset-x-0 bottom-0 z-10 flex flex-col gap-3 border-t p-4 sm:static sm:mt-8 sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none">
        {application.status === 'NEED_INFO' ? (
          <Link
            className={buttonVariants({ size: 'lg', isFullWidth: true })}
            to={
              destinationFor({
                status: application.status,
                requestedFields: application.requestedChanges?.fields,
              }).path
            }
          >
            {t('pending.supplement')}
          </Link>
        ) : null}

        {isAccepted ? (
          <Link
            className={buttonVariants({ size: 'lg', isFullWidth: true })}
            to={VENDOR_DASHBOARD_PATH}
          >
            {t('pending.openStore')}
          </Link>
        ) : null}

        {/*
          A hồ sơ in the queue is a page with nothing to press. Without a way
          back to the storefront the applicant's only exit was the browser's
          back button, which lands them in the wizard they just left.
        */}
        {isAccepted ? null : (
          <Link
            className={buttonVariants({
              // The only action while in the queue, so it carries the weight.
              variant: application.status === 'NEED_INFO' ? 'outline' : 'primary',
              size: 'lg',
              isFullWidth: true,
            })}
            to="/"
          >
            {t('pending.backHome')}
          </Link>
        )}
      </div>
    </Card>
  );
}
