import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { useSetPlatformVoucherBudget } from '@/features/admin-promotions/api/use-platform-voucher-mutations';
import { formatPrice } from '@/features/admin-promotions/format';
import { monthParts } from '@/features/admin-promotions/period';
import { ApiError } from '@/lib/http/client';
import { Alert, Button, Dialog, NumberField } from '@/shared/ui';

const WHOLE_NUMBER = /^\d+$/;

interface BudgetValues {
  amountMinor: string;
}

interface VoucherBudgetDialogProps {
  /** `YYYY-MM`, the month the period select shows. */
  month: string;
  /** The budget already set for `month`, or `null` when there is none yet. */
  allocatedMinor: number | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

/**
 * "Đặt ngân sách tháng" — the platform-wide promotion budget of one month
 * (plan/09 Q35). Figma draws the budget tile but no dialog for it; this one is
 * the smallest that fits: one amount, the month taken from the period select.
 *
 * The amount is a ceiling to watch, not a switch: going over it shows a warning
 * on the page and no voucher is paused (Q35).
 */
export function VoucherBudgetDialog({
  month,
  allocatedMinor,
  onClose,
  onSaved,
}: VoucherBudgetDialogProps) {
  const { t, i18n } = useTranslation('adminPromotions');
  const setBudget = useSetPlatformVoucherBudget();
  const isEditing = allocatedMinor !== null;

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<BudgetValues>({
    defaultValues: { amountMinor: allocatedMinor === null ? '' : String(allocatedMinor) },
  });

  async function onSubmit(values: BudgetValues): Promise<void> {
    const amountMinor = Number.parseInt(values.amountMinor.trim(), 10);
    try {
      await setBudget.mutateAsync({ month, amountMinor });
      onSaved(
        t('budget.saved', {
          ...monthParts(month),
          amount: formatPrice(i18n.language, amountMinor),
        }),
      );
    } catch (error) {
      if (error instanceof ApiError) {
        const reason = error.invalidParams?.find((param) => param.name === 'amountMinor')?.reason;
        if (reason !== undefined) setError('amountMinor', { message: reason });
      }
    }
  }

  return (
    <Dialog
      title={isEditing ? t('budget.editTitle') : t('budget.setTitle')}
      closeLabel={t('common.close')}
      onClose={onClose}
      width="sm"
      closeOnOverlayClick={false}
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(event) => {
          void handleSubmit(onSubmit)(event);
        }}
      >
        {setBudget.error === null ? null : <Alert tone="danger">{setBudget.error.message}</Alert>}
        <p className="text-muted-foreground text-body">
          {t('budget.description', monthParts(month))}
        </p>

        <NumberField
          label={t('budget.amount')}
          placeholder={t('budget.amountPlaceholder')}
          unit={t('form.unitCurrency')}
          min={0}
          isRequired
          hint={t('budget.amountHint')}
          error={errors.amountMinor?.message}
          {...register('amountMinor', {
            required: t('budget.errors.required'),
            validate: (value) => WHOLE_NUMBER.test(value.trim()) || t('budget.errors.wholeNumber'),
          })}
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" disabled={setBudget.isPending} onClick={onClose}>
            {t('form.cancel')}
          </Button>
          <Button type="submit" isLoading={setBudget.isPending}>
            {t('budget.save')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
