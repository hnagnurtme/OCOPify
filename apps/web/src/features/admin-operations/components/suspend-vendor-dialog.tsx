import { AlertTriangle, Bell } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { formatCount, formatRateBps, formatThresholdBps } from '@/features/admin-operations/format';
import type { DisciplineThresholds, VendorOperationRow } from '@/features/admin-operations/types';
import { Alert, Button, DataList, Dialog, IconText, Stack, Textarea } from '@/shared/ui';

/** Same ceiling as `CreateVendorSuspensionSchema.reason` on the API. */
const MAX_REASON_LENGTH = 1000;

export interface SuspendVendorDialogProps {
  row: VendorOperationRow;
  /** From the page's meta; `undefined` while it loads, which only drops the "vượt ngưỡng" note. */
  thresholds: DisciplineThresholds | undefined;
  windowDays: number | undefined;
  isPending: boolean;
  /** The API's sentence when the lock was refused, e.g. a second lock (409). */
  errorMessage: string | undefined;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}

/**
 * "Xác nhận Khóa gian hàng" — Figma `421:21635`, with the DR-0042 §3 changes:
 * a required reason (Lệch #13), "tối thiểu 07 ngày" (Lệch #14), the channel
 * sentence "Gửi thông báo cho Chủ nhiệm HTX" in place of Zalo (Lệch #12, Q34),
 * the confirm reading "Xác nhận khoá" rather than the copied "Xác nhận Từ chối"
 * (Lệch #11), and a lucide icon in place of the warning glyph (Lệch #43).
 *
 * The "sản phẩm đang hiển thị" line of Lệch #13 is not drawn: no admin read
 * returns `publishedProductCount` yet (`AdminVendorDetailSchema` lacks it).
 */
export function SuspendVendorDialog({
  row,
  thresholds,
  windowDays,
  isPending,
  errorMessage,
  onCancel,
  onConfirm,
}: SuspendVendorDialogProps) {
  const { t, i18n } = useTranslation('adminOperations');
  const [reason, setReason] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);

  const trimmed = reason.trim();
  const reasonError = isSubmitted && trimmed === '' ? t('suspend.reasonRequired') : undefined;

  const rate = formatRateBps(i18n.language, row.cancellationRateBps);
  const isOverLimit =
    thresholds !== undefined && row.cancellationRateBps > thresholds.violationAboveBps;

  function submit() {
    setIsSubmitted(true);
    if (trimmed === '') return;
    onConfirm(trimmed);
  }

  return (
    <Dialog
      title={t('suspend.title')}
      closeLabel={t('actions.close')}
      onClose={onCancel}
      width="sm"
      closeOnOverlayClick={false}
      footer={
        <>
          <Button variant="outline" onClick={onCancel} disabled={isPending}>
            {t('actions.cancel')}
          </Button>
          <Button variant="destructive" onClick={submit} isLoading={isPending}>
            {t('suspend.confirm')}
          </Button>
        </>
      }
    >
      <Stack gap="normal">
        <span className="bg-warning-light text-warning rounded-pill flex size-12 items-center justify-center self-center">
          <AlertTriangle className="size-6" aria-hidden="true" />
        </span>

        <div className="bg-destructive-light border-destructive-border rounded-surface border p-4">
          <DataList
            entries={[
              { id: 'vendor', label: t('suspend.vendor'), value: row.vendorName },
              {
                id: 'rate',
                label: t('suspend.rate'),
                value: (
                  <span className="text-destructive font-semibold">
                    {isOverLimit
                      ? t('suspend.rateOverLimit', {
                          rate,
                          limit: formatThresholdBps(i18n.language, thresholds.violationAboveBps),
                        })
                      : rate}
                  </span>
                ),
              },
              {
                id: 'cancelled',
                label: t('suspend.cancelled'),
                value:
                  windowDays === undefined
                    ? t('suspend.cancelledValue', {
                        cancelled: formatCount(i18n.language, row.cancelledSubOrders),
                        total: formatCount(i18n.language, row.totalSubOrders),
                      })
                    : t('suspend.cancelledValueWindow', {
                        cancelled: formatCount(i18n.language, row.cancelledSubOrders),
                        total: formatCount(i18n.language, row.totalSubOrders),
                        days: windowDays,
                      }),
              },
            ]}
          />
        </div>

        <p className="text-muted-foreground text-body leading-relaxed">{t('suspend.body')}</p>

        <IconText
          icon={<Bell className="size-4" aria-hidden="true" />}
          className="text-foreground text-label"
        >
          {t('suspend.notify')}
        </IconText>

        <Textarea
          label={t('suspend.reasonLabel')}
          placeholder={t('suspend.reasonPlaceholder')}
          isRequired
          value={reason}
          maxLength={MAX_REASON_LENGTH}
          disabled={isPending}
          error={reasonError}
          onChange={(event) => {
            setReason(event.target.value);
          }}
        />

        {errorMessage === undefined ? null : <Alert tone="danger">{errorMessage}</Alert>}
      </Stack>
    </Dialog>
  );
}
