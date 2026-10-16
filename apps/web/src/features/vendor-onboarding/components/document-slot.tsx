import { Paperclip, Upload } from 'lucide-react';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';

import type { DocumentType } from '@repo/shared-types';

import { ACCEPT_ATTRIBUTE, MAX_DOCUMENT_SIZE_BYTES } from '@/features/vendor-onboarding/api';
import type { ApplicationDocument } from '@/features/vendor-onboarding/types';
import { formatFileSize } from '@/lib/i18n/format';
import { Button, FileInput, Label } from '@/shared/ui';

export interface DocumentSlotProps {
  label: string;
  documentType: DocumentType;
  documents: readonly ApplicationDocument[];
  isReadOnly: boolean;
  onUpload: (file: File, documentType: DocumentType) => void;
}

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
  documents,
  isReadOnly,
  onUpload,
}: DocumentSlotProps) {
  const { t, i18n } = useTranslation('vendorOnboarding');
  const inputRef = useRef<HTMLInputElement>(null);

  const existing = documents.find((document) => document.documentType === documentType);

  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>

      {existing === undefined ? (
        /*
         * A dashed drop zone rather than a bare button: it is the affordance
         * the Figma frame uses, and it gives the size limit somewhere to live
         * where an applicant reads it before choosing a 20 MB photo.
         */
        <div className="border-border rounded-surface flex flex-col items-center gap-2 border border-dashed p-4">
          <Upload className="text-muted-foreground size-5" aria-hidden="true" />
          <Button
            variant="ghost"
            size="sm"
            disabled={isReadOnly}
            onClick={() => {
              inputRef.current?.click();
            }}
          >
            {t('upload.choose')}
          </Button>
          <p className="text-caption text-muted-foreground">
            {t('upload.hint', { limit: formatFileSize(MAX_DOCUMENT_SIZE_BYTES, i18n.language) })}
          </p>
        </div>
      ) : (
        <div className="border-border bg-card rounded-surface flex items-center gap-2 border p-3">
          <Paperclip className="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
          <span className="text-body min-w-0 flex-1 truncate">{existing.fileName}</span>
          <Button
            variant="ghost"
            size="sm"
            disabled={isReadOnly}
            onClick={() => {
              inputRef.current?.click();
            }}
          >
            {t('upload.replace')}
          </Button>
        </div>
      )}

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
