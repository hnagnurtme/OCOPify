import { useEffect, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';

import {
  useBankAccount,
  useBankCatalogue,
  useCancelBankChange,
  useRequestBankChange,
  useResendBankOtp,
  useVerifyBankChange,
} from '@/features/vendor-ops/api/use-bank-account';
import type { BankAccountView, PendingBankChange } from '@/features/vendor-ops/types';
import { useAbility } from '@/lib/auth';
import {
  Alert,
  Button,
  Card,
  DataList,
  Divider,
  Input,
  OtpInput,
  Select,
  Stack,
  useToast,
} from '@/shared/ui';

const OTP_LENGTH = 6;
const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1000;
const ACCOUNT_NUMBER_PATTERN = /^(?:\s*\d){6,19}\s*$/;

/** Whole seconds until `iso`; `0` for `null` or a time already past. */
function secondsUntil(iso: string | null): number {
  if (iso === null) return 0;
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / MS_PER_SECOND));
}

/** Ticks once a second until the moment passes. */
function useSecondsUntil(iso: string | null): number {
  const [seconds, setSeconds] = useState(() => secondsUntil(iso));

  useEffect(() => {
    setSeconds(secondsUntil(iso));
    if (iso === null) return undefined;
    const timer = setInterval(() => {
      setSeconds(secondsUntil(iso));
    }, MS_PER_SECOND);
    return () => {
      clearInterval(timer);
    };
  }, [iso]);

  return seconds;
}

function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / SECONDS_PER_MINUTE);
  const seconds = totalSeconds % SECONDS_PER_MINUTE;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message !== '' ? error.message : fallback;
}

function AccountEntries({
  account,
  idPrefix,
}: {
  account: Pick<
    BankAccountView,
    'bankName' | 'bankShortName' | 'accountNumberMasked' | 'accountHolder'
  >;
  idPrefix: string;
}) {
  const { t } = useTranslation('vendorOps');
  return (
    <DataList
      entries={[
        { id: `${idPrefix}-bank`, label: t('settings.bank.fields.bank'), value: account.bankName },
        {
          id: `${idPrefix}-number`,
          label: t('settings.bank.fields.accountNumber'),
          value: account.accountNumberMasked,
        },
        {
          id: `${idPrefix}-holder`,
          label: t('settings.bank.fields.accountHolder'),
          value: account.accountHolder,
        },
      ]}
      fallback={t('common.notProvided')}
    />
  );
}

/** The inputs of a new account. Its own state: this is not part of the profile form. */
function ChangeRequestForm({
  onClose,
  onRequested,
}: {
  onClose: () => void;
  onRequested: () => void;
}) {
  const { t } = useTranslation('vendorOps');
  const { showToast } = useToast();
  const banks = useBankCatalogue();
  const request = useRequestBankChange();

  const [bankCode, setBankCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [errors, setErrors] = useState<{ bank?: string; number?: string; holder?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);

  async function submit(): Promise<void> {
    const next: typeof errors = {};
    if (bankCode === '') next.bank = t('settings.bank.errors.bankRequired');
    if (!ACCOUNT_NUMBER_PATTERN.test(accountNumber)) {
      next.number = t('settings.bank.errors.accountNumber');
    }
    if (accountHolder.trim().length < 2) next.holder = t('settings.bank.errors.holderRequired');
    setErrors(next);
    setServerError(null);
    if (Object.keys(next).length > 0) return;

    try {
      await request.mutateAsync({
        bankCode,
        accountNumber: accountNumber.replaceAll(/\s+/g, ''),
        accountHolder: accountHolder.trim(),
      });
      showToast({ type: 'success', message: t('settings.bank.toast.requested') });
      onRequested();
    } catch (error) {
      setServerError(messageOf(error, t('settings.bank.errors.generic')));
    }
  }

  return (
    <Stack gap="normal">
      <Select
        label={t('settings.bank.fields.bank')}
        isRequired
        value={bankCode}
        options={(banks.data ?? []).map((bank) => ({ value: bank.code, label: bank.name }))}
        placeholder={
          banks.isPending
            ? t('settings.bank.fields.bankLoading')
            : t('settings.bank.fields.bankPlaceholder')
        }
        disabled={banks.isPending}
        error={errors.bank}
        onChange={(event) => {
          setBankCode(event.target.value);
        }}
      />
      <div className="grid gap-3 md:grid-cols-2">
        <Input
          label={t('settings.bank.fields.accountNumber')}
          isRequired
          inputMode="numeric"
          autoComplete="off"
          value={accountNumber}
          error={errors.number}
          onChange={(event) => {
            setAccountNumber(event.target.value);
          }}
        />
        <Input
          label={t('settings.bank.fields.accountHolder')}
          isRequired
          autoComplete="off"
          value={accountHolder}
          error={errors.holder}
          hint={t('settings.bank.fields.accountHolderHint')}
          onChange={(event) => {
            setAccountHolder(event.target.value);
          }}
        />
      </div>

      {serverError === null ? null : <Alert tone="danger">{serverError}</Alert>}

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={request.isPending}>
          {t('settings.bank.actions.close')}
        </Button>
        <Button
          isLoading={request.isPending}
          onClick={() => {
            void submit();
          }}
        >
          {t('settings.bank.actions.sendOtp')}
        </Button>
      </div>
    </Stack>
  );
}

/** Figma `497:42444`: the warning, six boxes, the clock, and the three buttons. */
function PendingChangePanel({
  pending,
  canManage,
}: {
  pending: PendingBankChange;
  canManage: boolean;
}) {
  const { t } = useTranslation('vendorOps');
  const { showToast } = useToast();
  const verify = useVerifyBankChange();
  const resend = useResendBankOtp();
  const cancel = useCancelBankChange();

  const [otp, setOtp] = useState('');
  const [otpError, setOtpError] = useState<string | undefined>(undefined);
  const [actionError, setActionError] = useState<string | null>(null);

  const codeSeconds = useSecondsUntil(pending.otpExpiresAt);
  const resendSeconds = useSecondsUntil(pending.resendAvailableAt);
  const isCodeLive = codeSeconds > 0;

  async function onVerify(): Promise<void> {
    setActionError(null);
    if (otp.length !== OTP_LENGTH) {
      setOtpError(t('settings.bank.errors.otpIncomplete'));
      return;
    }
    setOtpError(undefined);
    try {
      await verify.mutateAsync(otp);
      setOtp('');
      showToast({ type: 'success', message: t('settings.bank.toast.verified') });
    } catch (error) {
      setOtpError(messageOf(error, t('settings.bank.errors.otpInvalid')));
    }
  }

  async function onResend(): Promise<void> {
    setActionError(null);
    setOtpError(undefined);
    try {
      await resend.mutateAsync();
      setOtp('');
      showToast({ type: 'success', message: t('settings.bank.toast.resent') });
    } catch (error) {
      setActionError(messageOf(error, t('settings.bank.errors.generic')));
    }
  }

  async function onCancel(): Promise<void> {
    setActionError(null);
    try {
      await cancel.mutateAsync();
      showToast({ type: 'success', message: t('settings.bank.toast.cancelled') });
    } catch (error) {
      setActionError(messageOf(error, t('settings.bank.errors.generic')));
    }
  }

  if (!canManage) {
    return <Alert tone="warning">{t('settings.bank.pending.readOnly')}</Alert>;
  }

  const isBusy = verify.isPending || resend.isPending || cancel.isPending;

  return (
    <Stack gap="normal">
      <Alert tone="warning" title={t('settings.bank.pending.title')}>
        {t('settings.bank.pending.body', { hint: pending.deliveryHint })}
      </Alert>

      <p className="text-foreground text-label font-semibold">
        {t('settings.bank.pending.target')}
      </p>
      <AccountEntries account={pending} idPrefix="pending" />

      <OtpInput
        id="bank-change-otp"
        label={t('settings.bank.pending.otpLabel')}
        value={otp}
        onChange={(value) => {
          setOtp(value);
          setOtpError(undefined);
        }}
        error={otpError}
        isDisabled={isBusy || !isCodeLive}
      />

      <p
        className={isCodeLive ? 'text-muted-foreground text-label' : 'text-warning text-label'}
        aria-live="polite"
      >
        {isCodeLive
          ? t('settings.bank.pending.expiresIn', { time: formatClock(codeSeconds) })
          : t('settings.bank.pending.codeExpired')}
      </p>

      {actionError === null ? null : <Alert tone="danger">{actionError}</Alert>}

      <div className="flex flex-wrap justify-end gap-2">
        <Button
          variant="outline"
          onClick={() => {
            void onResend();
          }}
          disabled={resendSeconds > 0 || isBusy}
          isLoading={resend.isPending}
        >
          {resendSeconds > 0
            ? t('settings.bank.actions.resendIn', { seconds: resendSeconds })
            : t('settings.bank.actions.resend')}
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            void onCancel();
          }}
          disabled={isBusy}
          isLoading={cancel.isPending}
        >
          {t('settings.bank.actions.cancel')}
        </Button>
        <Button
          onClick={() => {
            void onVerify();
          }}
          disabled={!isCodeLive || cancel.isPending || resend.isPending}
          isLoading={verify.isPending}
        >
          {t('settings.bank.actions.verify')}
        </Button>
      </div>
    </Stack>
  );
}

/**
 * "Thay đổi tài khoản ngân hàng" — Figma `497:42421`, DR-0053.
 *
 * Three states drawn from one query: at rest (the masked current account and a
 * change button), entering a new account, and waiting for the emailed code.
 * Only an OWNER sees the form (`can('manage', 'Payout')`); every other member
 * sees the masked account. The full number never reaches this component.
 *
 * It is a separate flow from the profile form it sits inside the page of: two
 * saves, two error paths. It holds no `<form>` of its own because the page
 * renders it inside the profile `<form>`, so Enter is stopped here instead of
 * submitting the profile.
 */
export function BankAccountCard() {
  const { t } = useTranslation('vendorOps');
  const ability = useAbility();
  const canManage = ability.can('manage', 'Payout');
  const bank = useBankAccount();
  const [isEditing, setIsEditing] = useState(false);

  const data = bank.data;
  const pending = data?.pending ?? null;

  function swallowEnter(event: KeyboardEvent<HTMLElement>): void {
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement) event.preventDefault();
  }

  return (
    // The handler only stops Enter from reaching the enclosing profile form's
    // implicit submission; the group is not a control.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the group is not a control; it only intercepts Enter
    <div role="group" aria-label={t('settings.bank.title')} onKeyDown={swallowEnter}>
      <Card>
        <Stack gap="normal">
          <div>
            <h2 className="text-foreground text-heading font-bold">{t('settings.bank.title')}</h2>
            <p className="text-muted-foreground text-label">{t('settings.bank.hint')}</p>
          </div>

          {bank.isPending ? (
            <p className="text-muted-foreground text-label">{t('common.loading')}</p>
          ) : bank.isError || data === undefined ? (
            <Alert tone="danger">{t('common.loadFailed')}</Alert>
          ) : (
            <>
              <Stack gap="snug">
                <p className="text-foreground text-label font-semibold">
                  {t('settings.bank.current')}
                </p>
                {data.active === null ? (
                  <p className="text-muted-foreground text-label">{t('settings.bank.none')}</p>
                ) : (
                  <AccountEntries account={data.active} idPrefix="active" />
                )}
              </Stack>

              <Divider />

              {pending !== null ? (
                <PendingChangePanel pending={pending} canManage={canManage} />
              ) : !canManage ? (
                <p className="text-muted-foreground text-label">{t('settings.bank.ownerOnly')}</p>
              ) : isEditing ? (
                <ChangeRequestForm
                  onClose={() => {
                    setIsEditing(false);
                  }}
                  onRequested={() => {
                    setIsEditing(false);
                  }}
                />
              ) : (
                <div className="flex justify-end">
                  <Button
                    variant="outline"
                    onClick={() => {
                      setIsEditing(true);
                    }}
                  >
                    {t('settings.bank.actions.change')}
                  </Button>
                </div>
              )}
            </>
          )}
        </Stack>
      </Card>
    </div>
  );
}
