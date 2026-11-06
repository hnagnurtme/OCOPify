import { FileText } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/**
 * A numbered group of a read-only record: "1. Thông tin tổ chức". The look the
 * compliance desk reads an application in, shared so the shop's own legal tab
 * draws the same file the same way.
 */
export function RecordSection({
  index,
  heading,
  children,
}: {
  index: number;
  heading: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4">
      <h3 className="text-body text-foreground border-border border-b pb-2 font-semibold">
        {index}. {heading}
      </h3>
      {children}
    </section>
  );
}

/** One label and its value; an empty value reads as "—" rather than a blank. */
export function RecordField({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  const isEmpty = children === null || children === undefined || children === '';
  return (
    <div className={cn('min-w-0', className)}>
      <dt className="text-label text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          'text-body mt-1 break-words',
          isEmpty ? 'text-muted-foreground' : 'text-foreground',
        )}
      >
        {isEmpty ? '—' : children}
      </dd>
    </div>
  );
}

export function RecordFields({ children }: { children: ReactNode }) {
  return <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">{children}</dl>;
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
