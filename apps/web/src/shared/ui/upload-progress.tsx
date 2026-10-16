import { AlertCircle, CheckCircle2, FileText, RotateCcw, X } from 'lucide-react';

import { cn } from '@/lib/utils';

import { IconButton } from './icon-button';
import { ProgressBar } from './progress-bar';

/**
 * Where one upload has got to.
 *
 * `confirming` is its own state rather than part of `uploading` because the
 * flow has three network hops, not one: ask for a presigned URL, PUT the bytes
 * straight to the bucket, then tell the API the object is there. Failing at the
 * third leaves the file uploaded but unrecorded, and the only correct retry is
 * the third call alone — so the UI has to be able to say which one broke.
 */
export type UploadStatus = 'idle' | 'uploading' | 'confirming' | 'done' | 'error';

export interface UploadProgressProps {
  fileName: string;
  /** Pre-formatted, e.g. "2.4 MB". The primitive does not know a locale. */
  fileSize?: string | undefined;
  status: UploadStatus;
  /** 0–100 while `uploading`. Ignored in every other state. */
  percent?: number | undefined;
  /** Shown in `error`; say what to do, not what went wrong (rule 11 §F3). */
  errorMessage?: string | undefined;
  /** Pre-translated labels: this primitive owns no namespace. */
  retryLabel: string;
  removeLabel: string;
  /** Accessible name for the bar, e.g. "Đang tải lên". */
  progressLabel: string;
  onRetry?: (() => void) | undefined;
  onRemove?: (() => void) | undefined;
  className?: string | undefined;
}

export function UploadProgress({
  fileName,
  fileSize,
  status,
  percent,
  errorMessage,
  retryLabel,
  removeLabel,
  progressLabel,
  onRetry,
  onRemove,
  className,
}: UploadProgressProps) {
  const isBusy = status === 'uploading' || status === 'confirming';

  return (
    <div
      className={cn(
        'border-border bg-card rounded-surface flex items-start gap-3 border p-3',
        status === 'error' && 'border-destructive-border bg-destructive-light',
        className,
      )}
    >
      <span className="text-muted-foreground mt-0.5 shrink-0" aria-hidden="true">
        {status === 'done' ? (
          <CheckCircle2 className="text-success size-5" />
        ) : status === 'error' ? (
          <AlertCircle className="text-destructive size-5" />
        ) : (
          <FileText className="size-5" />
        )}
      </span>

      <div className="min-w-0 flex-1">
        {/* `truncate` plus `min-w-0`: a scanned certificate's filename is long,
            and without both the row grows instead of clipping. */}
        <p className="text-foreground text-body truncate font-medium">{fileName}</p>

        {fileSize === undefined ? null : (
          <p className="text-muted-foreground text-caption">{fileSize}</p>
        )}

        {isBusy ? (
          <ProgressBar
            className="mt-2"
            label={progressLabel}
            /* `confirming` holds the bar at the end of the upload rather than
               resetting it: the bytes are there, only the bookkeeping is left,
               and a bar that restarts reads as a failed upload. */
            value={status === 'confirming' ? 100 : (percent ?? 0)}
            total={100}
          />
        ) : null}

        {status === 'error' && errorMessage !== undefined ? (
          <p className="text-destructive text-caption mt-1">{errorMessage}</p>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {status === 'error' && onRetry !== undefined ? (
          <IconButton
            size="sm"
            variant="ghost"
            label={retryLabel}
            icon={<RotateCcw className="size-4" />}
            onClick={onRetry}
          />
        ) : null}

        {onRemove !== undefined && !isBusy ? (
          <IconButton
            size="sm"
            variant="ghost"
            label={removeLabel}
            icon={<X className="size-4" />}
            onClick={onRemove}
          />
        ) : null}
      </div>
    </div>
  );
}
