import { CloudUpload, Paperclip, RefreshCw } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { DocumentType } from '@repo/shared-types';

import { ACCEPT_ATTRIBUTE, MAX_DOCUMENT_SIZE_BYTES } from '@/features/vendor-onboarding/api';
import type { ApplicationDocument } from '@/features/vendor-onboarding/types';
import { formatFileSize } from '@/lib/i18n/format';
import { cn } from '@/lib/utils';
import { Button, FieldError, FileInput, FOCUS_RING, IconButton, Label } from '@/shared/ui';

/** A file picked in this browser session. */
export interface LocalFile {
  name: string;
  /** An object URL for an image; absent for a PDF. */
  previewUrl?: string | undefined;
  /** True while it waits for a draft to attach to. */
  isPending: boolean;
}

export type LocalFiles = Partial<Record<DocumentType, LocalFile>>;

export interface DocumentSlotProps {
  label: string;
  documentType: DocumentType;
  /**
   * `zone`: a full-width drop zone with the size limit (licence, OCOP decision).
   * `tile`: a smaller zone for a slot that shares its row (CCCD sides, cover).
   * `round`: a circle, for the store logo, the shape it takes on the storefront.
   */
  shape?: 'zone' | 'tile' | 'round' | undefined;
  documents: readonly ApplicationDocument[];
  /** The file picked here this session, if any; it supplies the preview. */
  localFile?: LocalFile | undefined;
  /**
   * Pins the slot to one document instead of the latest of its type: each OCOP
   * certificate has its own decision (DR-0023). `null` means none yet.
   */
  documentId?: string | null | undefined;
  error?: string | undefined;
  isReadOnly: boolean;
  onUpload: (file: File, documentType: DocumentType) => void;
}

const ZONE_BASE =
  'border-border rounded-surface flex w-full cursor-pointer flex-col items-center justify-center gap-2 border border-dashed text-center transition-colors hover:border-primary hover:bg-primary-subtle disabled:cursor-not-allowed disabled:opacity-60';

const ZONE_SHAPE = {
  zone: 'p-6',
  tile: 'p-4',
  round: 'rounded-pill size-24 shrink-0 p-0',
} as const;

/**
 * One required attachment: its label, whether it has arrived, and the picker.
 *
 * It reads the document list rather than holding state of its own, so a page
 * reload shows what the server has. A slot that remembered its own upload would
 * look filled on a session that never finished confirming it.
 */
export function DocumentSlot({
  label,
  documentType,
  shape = 'zone',
  documents,
  localFile,
  documentId,
  error,
  isReadOnly,
  onUpload,
}: DocumentSlotProps) {
  const { t, i18n } = useTranslation('vendorOnboarding');
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setDragging] = useState(false);

  // The last of its type: "Đổi tệp" adds a row rather than replacing one, and
  // the API lists them oldest first.
  const existing =
    documentId === undefined
      ? documents.filter((document) => document.documentType === documentType).at(-1)
      : documents.find((document) => document.id === documentId);
  const fileName = localFile?.name ?? existing?.fileName ?? '';
  const previewUrl =
    localFile?.previewUrl ??
    (existing?.mimeType?.startsWith('image/') === true
      ? (existing.signedUrl ?? undefined)
      : undefined);

  const pick = () => {
    inputRef.current?.click();
  };

  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>

      {existing === undefined && localFile === undefined ? (
        /*
         * The whole zone is the button, and it takes a dropped file (Figma
         * 222:9345 says "kéo thả"). A dropped file goes through the same
         * `onUpload` as a picked one, so the size and type checks still run
         * before any request.
         */
        <button
          type="button"
          disabled={isReadOnly}
          aria-label={shape === 'round' ? `${label}: ${t('upload.choose')}` : undefined}
          className={cn(
            ZONE_BASE,
            ZONE_SHAPE[shape],
            FOCUS_RING,
            isDragging ? 'border-primary bg-primary-subtle' : '',
          )}
          onClick={pick}
          onDragOver={(event) => {
            if (isReadOnly) return;
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => {
            setDragging(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            const file = event.dataTransfer.files[0];
            if (!isReadOnly && file !== undefined) onUpload(file, documentType);
          }}
        >
          <span
            aria-hidden="true"
            className="bg-primary-subtle text-primary rounded-pill flex size-10 items-center justify-center"
          >
            <CloudUpload className="size-5" />
          </span>
          {shape === 'round' ? null : (
            <span className="text-body text-foreground font-medium">
              {shape === 'zone' ? t('upload.dropTitle') : t('upload.choose')}
            </span>
          )}
          {shape === 'zone' ? (
            <span className="text-label text-muted-foreground">
              {t('upload.hint', {
                limit: formatFileSize(MAX_DOCUMENT_SIZE_BYTES, i18n.language),
              })}
            </span>
          ) : null}
        </button>
      ) : (
        /*
         * A picked file is shown, not just named: a blurred CCCD or the wrong
         * side of it is caught here, not by a reviewer a day later. The local
         * object URL comes first — it is the file just chosen — then the
         * server's signed URL for a document from an earlier session.
         */
        <div className="border-border bg-card rounded-surface flex items-center gap-3 border p-2">
          {/* Thumbnail beside the name, whole (`object-contain`): a cropped
              CCCD hides the edge a reviewer rejects it for. */}
          <span
            className={cn(
              'bg-muted flex size-12 shrink-0 items-center justify-center overflow-hidden',
              shape === 'round' ? 'rounded-pill' : 'rounded-control',
            )}
          >
            {previewUrl === undefined ? (
              <Paperclip className="text-muted-foreground size-5" aria-hidden="true" />
            ) : (
              <img
                src={previewUrl}
                alt={t('upload.previewAlt', { label })}
                className="size-full object-contain"
              />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="text-body block truncate">{fileName}</span>
            {localFile?.isPending === true ? (
              <span className="text-label text-muted-foreground block">{t('upload.pending')}</span>
            ) : null}
          </span>
          {/* An icon in a narrow slot: two CCCD sides share a 390px row, and a
              worded button left the file name two letters wide. */}
          {/* Read-only shows the file, not a control that cannot be used. */}
          {isReadOnly ? null : shape === 'zone' ? (
            <Button variant="ghost" size="sm" onClick={pick}>
              {t('upload.replace')}
            </Button>
          ) : (
            <IconButton
              label={t('upload.replace')}
              icon={<RefreshCw className="size-4" />}
              onClick={pick}
            />
          )}
        </div>
      )}

      {error === undefined ? null : <FieldError id={`${documentType}-error`}>{error}</FieldError>}

      <FileInput
        ref={inputRef}
        accept={ACCEPT_ATTRIBUTE}
        aria-label={label}
        disabled={isReadOnly}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file !== undefined) onUpload(file, documentType);
          /*
           * Cleared through the ref, not the event parameter: choosing the same
           * file twice has to fire `change` again, which is the retry path
           * after a failed upload, and a browser suppresses it while the input
           * still holds that file.
           */
          if (inputRef.current !== null) inputRef.current.value = '';
        }}
      />
    </div>
  );
}
