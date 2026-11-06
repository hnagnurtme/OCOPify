import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { useUpdateVendorOperation } from '@/features/admin-vendors/api/use-vendor-actions';
import { missingReadiness } from '@/features/admin-vendors/profile-rules';
import {
  VENDOR_OPERATIONAL_STATUSES,
  type AdminVendor,
  type VendorOperationalStatus,
} from '@/features/admin-vendors/types';
import { isSuspendedError, vendorErrorKey } from '@/features/admin-vendors/vendor-errors';
import { cn } from '@/lib/utils';
import {
  Alert,
  Button,
  CheckboxField,
  Dialog,
  MissingList,
  Select,
  Stack,
  TEXT_LINK,
  useToast,
} from '@/shared/ui';

export interface OperationModalProps {
  vendor: AdminVendor;
  onClose: () => void;
  /** Takes the admin to the panel, where the profile form can fix a missing field. */
  onFixProfile: (vendorId: string) => void;
}

/**
 * "Đổi trạng thái" — the most dangerous action on the screen (plan/03 §5.3).
 *
 * `operationalStatus` and `isActive` are two switches with two meanings
 * (Q-V3): the status hides the products, `isActive` hides the whole shop page.
 * They stay two controls and are never merged into a "lock shop" button.
 *
 * Three branches by target status:
 * - `READY_FOR_SALE`: lists the conditions the client can read, never disables
 *   the button on them (the server also checks two the client cannot see), and
 *   translates a 409 from its code.
 * - `OFFLINE`: two beats. The first choice only reveals the consequences; the
 *   second click sends. Scrim does not close the dialog.
 * - Clearing `isActive` (to any status): two beats as well. Turning it back
 *   on is one beat.
 * - `ONBOARDING`: one beat, but it also takes products off the storefront, so
 *   it carries a warning.
 */
export function OperationModal({ vendor, onClose, onFixProfile }: OperationModalProps) {
  const { t } = useTranslation('adminVendors');
  const { showToast } = useToast();
  const update = useUpdateVendorOperation();
  const activeId = useId();

  const [status, setStatus] = useState<VendorOperationalStatus>(
    vendor.operationalStatus ?? 'ONBOARDING',
  );
  const [isActive, setIsActive] = useState(vendor.isActive);
  const [step, setStep] = useState<1 | 2>(1);

  const isStatusChanged = status !== vendor.operationalStatus;
  const isActiveChanged = isActive !== vendor.isActive;
  const hasChange = isStatusChanged || isActiveChanged;
  const isGoingOffline = status === 'OFFLINE' && isStatusChanged;
  // Clearing `isActive` 404s the whole shop page, as heavy as OFFLINE, so it
  // takes the same second beat. Both in one save share one confirmation.
  const isDeactivating = vendor.isActive && !isActive;
  const needsConfirm = isGoingOffline || isDeactivating;
  const isConfirming = needsConfirm && step === 2;

  const missing = status === 'READY_FOR_SALE' ? missingReadiness(vendor, isActive) : [];
  const statusLabel = t(`status.${status}`);

  function reset() {
    setStep(1);
    update.reset();
  }

  function submit() {
    update.mutate(
      { id: vendor.id, operationalStatus: status, ...(isActiveChanged ? { isActive } : {}) },
      {
        onSuccess: () => {
          showToast({ type: 'success', message: t('toasts.operation') });
          onClose();
        },
      },
    );
  }

  function advance() {
    if (needsConfirm && step === 1) setStep(2);
    else submit();
  }

  function fix(id: string) {
    if (id === 'isActive') {
      document.getElementById(activeId)?.focus();
      return;
    }
    onFixProfile(vendor.id);
    onClose();
  }

  return (
    <Dialog
      title={t('operation.title')}
      closeLabel={t('actions.close')}
      onClose={onClose}
      closeOnOverlayClick={false}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={update.isPending}>
            {t('actions.cancel')}
          </Button>
          {isConfirming ? (
            <Button variant="outline" onClick={reset} disabled={update.isPending}>
              {t('actions.back')}
            </Button>
          ) : null}
          <Button
            variant={isConfirming ? 'destructive' : 'primary'}
            onClick={advance}
            disabled={!hasChange}
            isLoading={update.isPending}
          >
            {isConfirming
              ? isGoingOffline
                ? t('operation.confirmOffline')
                : t('operation.confirmDeactivate')
              : isGoingOffline
                ? t('operation.next', { status: statusLabel })
                : needsConfirm
                  ? t('operation.nextDeactivate')
                  : t('operation.submit')}
          </Button>
        </>
      }
    >
      <Stack gap="normal">
        <p className="text-muted-foreground text-label">
          {t('operation.subtitle', { name: vendor.displayName ?? vendor.name })}
        </p>

        <Select
          label={t('operation.status')}
          value={status}
          disabled={update.isPending}
          options={VENDOR_OPERATIONAL_STATUSES.map((value) => ({
            value,
            label: t(`status.${value}`),
          }))}
          onChange={(event) => {
            const next = VENDOR_OPERATIONAL_STATUSES.find((value) => value === event.target.value);
            if (next === undefined) return;
            setStatus(next);
            reset();
          }}
        />

        <CheckboxField
          id={activeId}
          label={t('operation.isActive')}
          checked={isActive}
          disabled={update.isPending}
          onChange={(event) => {
            setIsActive(event.target.checked);
            reset();
          }}
        />
        <p className="text-muted-foreground text-label">{t('operation.isActiveHint')}</p>

        {isDeactivating && !isConfirming ? (
          <Alert tone="warning">
            <p>{t('operation.deactivateWarning')}</p>
          </Alert>
        ) : null}

        {status === 'READY_FOR_SALE' ? (
          <>
            <MissingList
              title={t('operation.missingTitle')}
              entries={missing.map((key) => ({ id: key, label: t(`operation.missing.${key}`) }))}
              onSelect={fix}
            />
            <p className="text-muted-foreground text-label">{t('operation.serverChecks')}</p>
          </>
        ) : null}

        {status === 'ONBOARDING' && isStatusChanged ? (
          <Alert tone="warning">
            <p>{t('operation.onboardingWarning')}</p>
          </Alert>
        ) : null}

        {isConfirming && isDeactivating && !isGoingOffline ? (
          <Alert tone="danger" title={t('operation.deactivateTitle')}>
            <p>{t('operation.deactivateWarning')}</p>
          </Alert>
        ) : null}

        {isConfirming && isGoingOffline ? (
          <Alert tone="danger" title={t('operation.offlineTitle')}>
            <ul className="list-disc space-y-1 pl-5">
              <li>{t('operation.offlineHidden')}</li>
              <li>{t('operation.offlineKept')}</li>
              {isDeactivating ? <li>{t('operation.deactivateWarning')}</li> : null}
            </ul>
            {/* Open question, TODO(vendor-offline-orders): what OFFLINE does to orders in flight is an open
                business question (DR-0013 Q-V2). Until it is answered this copy promises
                nothing about orders, in either direction. */}
          </Alert>
        ) : null}

        {update.isError ? (
          <Alert tone="danger">
            <p>{t(vendorErrorKey(update.error, 'operation'))}</p>
            {isSuspendedError(update.error) ? (
              <Link to="/admin/operations" className={cn(TEXT_LINK, 'text-label')}>
                {t('operation.suspendedLink')}
              </Link>
            ) : null}
          </Alert>
        ) : null}
      </Stack>
    </Dialog>
  );
}
