import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  useCreateTaxExport,
  useResolveTaxIssue,
  useTaxVendor,
} from '@/features/finance/api/use-tax';
import { messageOf } from '@/features/finance/components/error-message';
import { saveFinanceFile } from '@/features/finance/download';
import { formatDateTime, formatMoney } from '@/features/finance/format';
import type { TaxIssue, TaxReport } from '@/features/finance/model';
import {
  Alert,
  Button,
  DataList,
  Dialog,
  ErrorState,
  Skeleton,
  StatusChip,
  Textarea,
  useToast,
} from '@/shared/ui';

/**
 * "Xuất báo cáo thuế" (Figma `312:17781`). Q54: Excel only. The XML option
 * is drawn, as Figma has it, but disabled until the accountant supplies the
 * template. TODO(tax-xml-format)
 */
export function TaxExportDialog({
  quarter,
  summary,
  onClose,
}: {
  quarter: string;
  summary: TaxReport | undefined;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation('finance');
  const { showToast } = useToast();
  const exporter = useCreateTaxExport();
  const withErrors = summary?.totals.vendorsWithErrors ?? 0;

  return (
    <Dialog
      title={t('tax.export.title', { quarter })}
      closeLabel={t('common.close')}
      width="sm"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            isLoading={exporter.isPending}
            onClick={() => {
              exporter.mutate(quarter, {
                onSuccess: (file) => {
                  saveFinanceFile(file);
                  showToast({
                    type: 'success',
                    message: t('tax.export.done', { count: file.rowCount }),
                  });
                  onClose();
                },
              });
            }}
          >
            {t('tax.export.submit')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <fieldset className="flex flex-col gap-2 border-0 p-0">
          <legend className="text-label text-foreground mb-2 font-semibold">
            {t('tax.export.formatLabel')}
          </legend>
          <label className="text-body text-foreground flex items-center gap-2">
            <input type="radio" name="tax-format" value="EXCEL" defaultChecked />
            {t('tax.export.excel')}
          </label>
          <label className="text-body text-muted-foreground flex items-center gap-2">
            <input type="radio" name="tax-format" value="XML" disabled />
            {t('tax.export.xml')}
          </label>
          <p className="text-muted-foreground text-caption">{t('tax.export.xmlPending')}</p>
        </fieldset>

        {summary === undefined ? null : (
          <DataList
            entries={[
              {
                id: 'vendors',
                label: t('tax.summary.vendors'),
                value: summary.totals.vendorCount.toLocaleString(i18n.language),
              },
              {
                id: 'revenue',
                label: t('tax.summary.revenue'),
                value: formatMoney(i18n.language, summary.totals.revenueMinor),
              },
            ]}
          />
        )}
        {withErrors > 0 ? (
          <Alert tone="warning">{t('tax.export.errorsWarning', { count: withErrors })}</Alert>
        ) : null}
        {exporter.isError ? (
          <Alert tone="danger">{messageOf(exporter.error, t('tax.export.failed'))}</Alert>
        ) : null}
      </div>
    </Dialog>
  );
}

/** "Hồ sơ thuế" of one shop (Figma `312:18046`): figures, masked identity, issues, log. */
export function TaxVendorDialog({
  vendorId,
  quarter,
  onClose,
}: {
  vendorId: string;
  quarter: string;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation('finance');
  const detail = useTaxVendor(vendorId, quarter);
  const data = detail.data;
  const money = (value: number) => formatMoney(i18n.language, value);
  const dash = (value: string | null) => value ?? t('tax.vendor.missing');

  return (
    <Dialog
      title={data === undefined ? t('tax.vendor.title') : data.report.vendorName}
      closeLabel={t('common.close')}
      width="md"
      onClose={onClose}
      footer={
        <Button variant="outline" onClick={onClose}>
          {t('common.close')}
        </Button>
      }
    >
      {detail.isError ? (
        <ErrorState isInline title={t('tax.vendor.loadFailed')} />
      ) : data === undefined ? (
        <Skeleton className="h-48 w-full" />
      ) : (
        <div className="flex flex-col gap-6">
          <DataList
            entries={[
              { id: 'taxId', label: t('tax.columns.taxId'), value: dash(data.report.taxId) },
              {
                id: 'entity',
                label: t('tax.columns.entityType'),
                value:
                  data.report.entityType === null
                    ? t('tax.vendor.missing')
                    : t(`tax.entityType.${data.report.entityType}`, {
                        defaultValue: data.report.entityType,
                      }),
              },
              { id: 'address', label: t('tax.columns.address'), value: dash(data.report.address) },
              {
                id: 'rep',
                label: t('tax.vendor.representative'),
                value: dash(data.profile.legalRepresentativeName),
              },
              { id: 'cccd', label: t('tax.vendor.cccd'), value: dash(data.profile.cccdMasked) },
              {
                id: 'bank',
                label: t('tax.vendor.bank'),
                value:
                  data.profile.bankAccountMasked === null
                    ? t('tax.vendor.missing')
                    : `${data.profile.bankName ?? ''} ${data.profile.bankAccountMasked}`.trim(),
              },
              {
                id: 'revenue',
                label: t('tax.columns.revenue'),
                value: money(data.report.revenueMinor),
              },
              {
                id: 'vat',
                label: t('tax.columns.vat'),
                value: money(data.report.vatWithheldMinor),
              },
              {
                id: 'pit',
                label: t('tax.columns.pit'),
                value: money(data.report.pitWithheldMinor),
              },
            ]}
          />

          <section className="flex flex-col gap-2">
            <h3 className="text-label text-foreground font-semibold">{t('tax.vendor.issues')}</h3>
            {data.issues.length === 0 ? (
              <p className="text-muted-foreground text-body">{t('tax.vendor.noIssues')}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {data.issues.map((issue) => (
                  <li key={issue.id} className="flex flex-wrap items-center gap-2">
                    <StatusChip
                      tone={
                        issue.status === 'OPEN'
                          ? issue.severity === 'ERROR'
                            ? 'danger'
                            : 'warning'
                          : 'neutral'
                      }
                      label={t(`tax.issueStatus.${issue.status}`)}
                    />
                    <span className="text-body text-foreground">
                      {t(`tax.field.${issue.field}`)}: {issue.detail ?? issue.issueCode}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="flex flex-col gap-2">
            <h3 className="text-label text-foreground font-semibold">{t('tax.vendor.log')}</h3>
            {data.log.length === 0 ? (
              <p className="text-muted-foreground text-body">{t('tax.vendor.noLog')}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {data.log.map((entry) => (
                  <li key={entry.id} className="text-body text-foreground">
                    <span className="text-muted-foreground">
                      {formatDateTime(i18n.language, entry.createdAt)} ·{' '}
                      {entry.actorEmail ?? t('tax.vendor.system')}
                    </span>{' '}
                    {t('tax.vendor.logResolved')}
                    {entry.note === null ? '' : `: ${entry.note}`}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </Dialog>
  );
}

/** Close one issue: "Đã xử lý" (note optional) or "Bỏ qua" (note required). */
export function ResolveTaxIssueDialog({
  issue,
  onClose,
}: {
  issue: TaxIssue;
  onClose: () => void;
}) {
  const { t } = useTranslation('finance');
  const { showToast } = useToast();
  const resolve = useResolveTaxIssue();
  const [note, setNote] = useState('');
  const trimmed = note.trim();
  const noteOk = trimmed.length === 0 || trimmed.length >= 5;

  const submit = (status: 'RESOLVED' | 'IGNORED') => {
    resolve.mutate(
      { id: issue.id, status, ...(trimmed === '' ? {} : { note: trimmed }) },
      {
        onSuccess: () => {
          showToast({ type: 'success', message: t(`tax.resolve.done.${status}`) });
          onClose();
        },
      },
    );
  };

  return (
    <Dialog
      title={t('tax.resolve.title', { vendor: issue.vendor.name })}
      closeLabel={t('common.close')}
      closeOnOverlayClick={false}
      width="sm"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="outline"
            disabled={trimmed.length < 5}
            isLoading={resolve.isPending && resolve.variables.status === 'IGNORED'}
            onClick={() => {
              submit('IGNORED');
            }}
          >
            {t('tax.resolve.ignore')}
          </Button>
          <Button
            disabled={!noteOk}
            isLoading={resolve.isPending && resolve.variables.status === 'RESOLVED'}
            onClick={() => {
              submit('RESOLVED');
            }}
          >
            {t('tax.resolve.resolved')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-body text-foreground">
          {t(`tax.field.${issue.field}`)}: {issue.detail ?? issue.issueCode}
        </p>
        <Textarea
          label={t('tax.resolve.noteLabel')}
          hint={t('tax.resolve.noteHint')}
          rows={3}
          maxLength={500}
          value={note}
          {...(!noteOk ? { error: t('common.noteTooShort') } : {})}
          onChange={(event) => {
            setNote(event.target.value);
          }}
        />
        {resolve.isError ? (
          <Alert tone="danger">{messageOf(resolve.error, t('tax.resolve.failed'))}</Alert>
        ) : null}
      </div>
    </Dialog>
  );
}
