import type { UseFormRegisterReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { REASON_MAX_LENGTH, REASON_MIN_LENGTH } from '@/features/admin-users/types';
import { Textarea } from '@/shared/ui';

/**
 * The reason every write on this screen requires (at least five characters,
 * the same floor as the server and the other admin modals). It is stored in the
 * audit log, so the hint says not to put personal data in it.
 */
export function reasonRules(message: string) {
  return {
    validate: (value: string) => value.trim().length >= REASON_MIN_LENGTH || message,
  };
}

export interface ReasonFieldProps {
  registration: UseFormRegisterReturn;
  error: string | undefined;
  isDisabled: boolean;
}

export function ReasonField({ registration, error, isDisabled }: ReasonFieldProps) {
  const { t } = useTranslation('adminUsers');

  return (
    <Textarea
      label={t('reason.label')}
      hint={t('reason.hint')}
      placeholder={t('reason.placeholder')}
      maxLength={REASON_MAX_LENGTH}
      isRequired
      disabled={isDisabled}
      error={error}
      {...registration}
    />
  );
}
