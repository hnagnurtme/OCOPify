import type { UseFormRegisterReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { DESK_CHOICES, type DeskChoice } from '@/features/admin-users/types';
import { Alert, Select } from '@/shared/ui';

/** The empty value of the placeholder entry: nothing is preselected (DR-0049). */
export type DeskChoiceValue = DeskChoice | '';

export function deskChoiceRules(message: string) {
  return { validate: (value: DeskChoiceValue) => value !== '' || message };
}

/** Narrows the `<select>` string once, rather than casting at each call site. */
export function toDeskChoice(value: DeskChoiceValue): DeskChoice | undefined {
  return DESK_CHOICES.find((choice) => choice === value);
}

export interface DeskChoiceFieldProps {
  registration: UseFormRegisterReturn;
  error: string | undefined;
  isDisabled: boolean;
}

/** Required desk `<select>`; the full admin is the last option, not the default. */
export function DeskChoiceField({ registration, error, isDisabled }: DeskChoiceFieldProps) {
  const { t } = useTranslation('adminUsers');

  return (
    <Select
      label={t('deskChoice.label')}
      placeholder={t('deskChoice.placeholder')}
      options={DESK_CHOICES.map((choice) => ({ value: choice, label: t(`deskChoice.${choice}`) }))}
      isRequired
      disabled={isDisabled}
      error={error}
      {...registration}
    />
  );
}

/** Second step shown before anyone is made, or made again, a full admin. */
export function FullAdminWarning() {
  const { t } = useTranslation('adminUsers');

  return <Alert tone="warning">{t('deskChoice.fullConfirm')}</Alert>;
}
