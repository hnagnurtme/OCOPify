import { FileText, type LucideIcon } from 'lucide-react';
import type { ComponentType, ReactNode } from 'react';

import { cn } from '@/lib/utils';

export type RecordSectionTone =
  'primary' | 'info' | 'success' | 'warning' | 'destructive' | 'neutral';

export interface RecordSectionProps {
  index?: number | string | undefined;
  heading: ReactNode;
  description?: ReactNode | undefined;
  icon?: ComponentType<{ className?: string }> | ReactNode | undefined;
  tone?: RecordSectionTone | undefined;
  badge?: ReactNode | undefined;
  action?: ReactNode | undefined;
  variant?: 'plain' | 'card' | undefined;
  className?: string | undefined;
  children: ReactNode;
}

const SECTION_TONE_ICON: Record<RecordSectionTone, string> = {
  primary: 'bg-primary-subtle text-primary border-primary/20',
  info: 'bg-info-light text-info border-info-border',
  success: 'bg-success-light text-success border-success-border',
  warning: 'bg-warning-light text-warning border-warning-border',
  destructive: 'bg-destructive-light text-destructive border-destructive-border',
  neutral: 'bg-muted text-foreground-secondary border-border',
};

const SECTION_TONE_PILL: Record<RecordSectionTone, string> = {
  primary: 'bg-primary-subtle text-primary border-primary/20',
  info: 'bg-info-light text-info border-info-border',
  success: 'bg-success-light text-success border-success-border',
  warning: 'bg-warning-light text-warning border-warning-border',
  destructive: 'bg-destructive-light text-destructive border-destructive-border',
  neutral: 'bg-muted text-foreground-secondary border-border',
};

/**
 * A numbered group of a read-only record: "1. Thông tin tổ chức".
 * Supports icons, tone accents, badges, and card or plain styles.
 */
export function RecordSection({
  index,
  heading,
  description,
  icon,
  tone = 'primary',
  badge,
  action,
  variant = 'plain',
  className,
  children,
}: RecordSectionProps) {
  const isComponentIcon =
    typeof icon === 'function' ||
    (typeof icon === 'object' && icon !== null && 'render' in (icon as object));

  const renderedIcon = icon
    ? isComponentIcon
      ? (() => {
          const IconComp = icon as LucideIcon;
          return <IconComp className="size-4 shrink-0" aria-hidden="true" />;
        })()
      : icon
    : null;

  if (variant === 'card') {
    return (
      <section
        className={cn(
          'rounded-surface border-border bg-card shadow-raised space-y-5 border p-5 transition-all sm:p-6',
          className,
        )}
      >
        <header className="border-border/80 flex flex-col justify-between gap-3 border-b pb-3.5 sm:flex-row sm:items-center">
          <div className="flex min-w-0 items-start gap-3 sm:items-center">
            {renderedIcon ? (
              <div
                className={cn(
                  'rounded-control shadow-xs flex size-9 shrink-0 items-center justify-center border',
                  SECTION_TONE_ICON[tone],
                )}
              >
                {renderedIcon}
              </div>
            ) : index !== undefined ? (
              <span
                className={cn(
                  'rounded-control text-caption shadow-xs flex size-7 shrink-0 items-center justify-center border font-bold',
                  SECTION_TONE_PILL[tone],
                )}
              >
                {index}
              </span>
            ) : null}

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                {index !== undefined && renderedIcon ? (
                  <span
                    className={cn(
                      'rounded-pill text-caption border px-2 py-0.5 font-bold',
                      SECTION_TONE_PILL[tone],
                    )}
                  >
                    {index}
                  </span>
                ) : null}
                <h3 className="text-foreground text-heading font-bold tracking-tight">{heading}</h3>
                {badge}
              </div>
              {description ? (
                <p className="text-muted-foreground text-label mt-0.5 leading-relaxed">
                  {description}
                </p>
              ) : null}
            </div>
          </div>
          {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
        </header>
        <div>{children}</div>
      </section>
    );
  }

  return (
    <section className={cn('space-y-4', className)}>
      <div className="border-border/80 flex items-center justify-between border-b pb-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          {renderedIcon ? (
            <div
              className={cn(
                'rounded-control shadow-xs flex size-7 shrink-0 items-center justify-center border',
                SECTION_TONE_ICON[tone],
              )}
            >
              {renderedIcon}
            </div>
          ) : null}
          <h3 className="text-foreground text-body sm:text-heading font-bold">
            {index !== undefined && !renderedIcon ? `${String(index)}. ` : null}
            {heading}
          </h3>
          {badge}
        </div>
        {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
      </div>
      {description ? (
        <p className="text-muted-foreground text-label -mt-2 leading-relaxed">{description}</p>
      ) : null}
      {children}
    </section>
  );
}

/** One label and its value; formatted as a clean data cell. */
export function RecordField({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string | undefined;
}) {
  const isEmpty = children === null || children === undefined || children === '';
  return (
    <div
      className={cn(
        'border-border/70 bg-muted/30 rounded-control min-w-0 border p-3 transition-colors',
        className,
      )}
    >
      <dt className="text-muted-foreground text-caption font-semibold uppercase tracking-wider">
        {label}
      </dt>
      <dd
        className={cn(
          'text-body mt-1 break-words font-medium',
          isEmpty ? 'text-muted-foreground font-normal' : 'text-foreground',
        )}
      >
        {isEmpty ? '—' : children}
      </dd>
    </div>
  );
}

export function RecordFields({
  children,
  className,
}: {
  children: ReactNode;
  className?: string | undefined;
}) {
  return <dl className={cn('grid gap-3 sm:grid-cols-2', className)}>{children}</dl>;
}

/**
 * Joins non-empty address segments with commas into a clean address string.
 */
export function joinAddress(...parts: readonly (string | null | undefined)[]): string {
  return parts
    .filter((part): part is string => typeof part === 'string' && part.trim() !== '')
    .join(', ');
}

export interface RecordAddressFieldProps {
  label: string;
  detail?: string | null | undefined;
  ward?: string | null | undefined;
  province?: string | null | undefined;
  formattedAddress?: string | null | undefined;
  className?: string | undefined;
}

/**
 * Standard address field for record views (legal address, pickup address, etc.).
 */
export function RecordAddressField({
  label,
  detail,
  ward,
  province,
  formattedAddress,
  className = 'sm:col-span-2',
}: RecordAddressFieldProps) {
  const address = formattedAddress ?? joinAddress(detail, ward, province);
  return (
    <RecordField label={label} className={className}>
      {address}
    </RecordField>
  );
}

export interface RecordBankFieldsProps {
  bankName?: string | null | undefined;
  bankCode?: string | null | undefined;
  accountNumber?: string | null | undefined;
  accountHolder?: string | null | undefined;
  labels?:
    | {
        bankName?: string | undefined;
        accountNumber?: string | undefined;
        accountHolder?: string | undefined;
      }
    | undefined;
}

/**
 * Standard 3-field set for bank account records (Bank name, Account number, Account holder).
 */
export function RecordBankFields({
  bankName,
  bankCode,
  accountNumber,
  accountHolder,
  labels,
}: RecordBankFieldsProps) {
  const bankLabel = labels?.bankName ?? 'Ngân hàng';
  const numberLabel = labels?.accountNumber ?? 'Số tài khoản';
  const holderLabel = labels?.accountHolder ?? 'Chủ tài khoản';

  const resolvedBank = bankName ?? bankCode;

  return (
    <>
      <RecordField label={bankLabel}>{resolvedBank}</RecordField>
      <RecordField label={numberLabel}>
        {accountNumber ? <span className="tabular-nums">{accountNumber}</span> : null}
      </RecordField>
      <RecordField label={holderLabel} className="sm:col-span-2">
        {accountHolder}
      </RecordField>
    </>
  );
}

export interface RecordDocument {
  fileName: string;
  mimeType?: string | null | undefined;
  signedUrl?: string | null | undefined;
}

/**
 * One attachment shown whole and opening full-size in a new tab: the signed URL
 * is short-lived, and leaving the page loses the reader's place.
 */
export function RecordDocumentPreview({
  label,
  document,
  emptyLabel,
  shape = 'tile',
}: {
  label: string;
  document: RecordDocument | undefined;
  /** Shown in the dashed box when nothing was uploaded. */
  emptyLabel: string;
  shape?: 'tile' | 'round';
}) {
  const url = document?.signedUrl ?? undefined;
  const isImage = document?.mimeType?.startsWith('image/') === true;

  return (
    <figure
      className={cn('min-w-0 space-y-1.5', shape === 'round' && 'flex flex-col items-center')}
    >
      <figcaption
        className={cn('text-label text-muted-foreground', shape === 'round' && 'text-center')}
      >
        {label}
      </figcaption>
      {document === undefined ? (
        <div
          className={cn(
            'border-border text-label text-muted-foreground flex items-center justify-center border border-dashed',
            shape === 'round' ? 'rounded-pill size-24' : 'rounded-surface h-36',
          )}
        >
          {emptyLabel}
        </div>
      ) : (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          title={document.fileName}
          className={cn(
            'border-border bg-muted hover:border-primary flex items-center justify-center overflow-hidden border transition-colors',
            shape === 'round'
              ? 'rounded-pill size-24'
              : isImage
                ? 'rounded-surface w-fit max-w-full'
                : 'rounded-surface h-36 w-full',
          )}
        >
          {isImage && url !== undefined ? (
            <img
              src={url}
              alt={label}
              className={cn(
                shape === 'round' ? 'size-full object-cover' : 'max-h-72 w-auto max-w-full',
              )}
            />
          ) : (
            <span className="text-muted-foreground flex flex-col items-center gap-1 px-2 text-center">
              <FileText className="size-6" aria-hidden="true" />
              <span className="text-label line-clamp-2">{document.fileName}</span>
            </span>
          )}
        </a>
      )}
    </figure>
  );
}
