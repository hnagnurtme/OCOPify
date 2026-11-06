import { FileCheck2 } from 'lucide-react';
import { useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import {
  STAR_RATINGS,
  type CertificationDraft,
  type StarRatingValue,
} from '@/features/vendor-catalog/media-queue';
import { DOCUMENT_MIME_TYPES, rejectionFor } from '@/features/vendor-ops';
import { Button, FileInput, Input, Select, Stack } from '@/shared/ui';

export interface CertificationDraftFieldsProps {
  draft: CertificationDraft;
  onChange: (patch: Partial<CertificationDraft>) => void;
  /** A message about the scan: refused type or size. */
  fileError?: string | undefined;
  onFileError: (message: string | undefined) => void;
  isDisabled?: boolean;
}

function isStarRating(value: string): value is StarRatingValue {
  return STAR_RATINGS.some((candidate) => candidate === value);
}

/**
 * The four fields and the scan of a certificate, held by the caller. The same
 * fields serve the edit page (sent on a button) and the create page (kept until
 * the product exists), so the two cannot grow different rules.
 */
export function CertificationDraftFields({
  draft,
  onChange,
  fileError,
  onFileError,
  isDisabled = false,
}: CertificationDraftFieldsProps) {
  const { t } = useTranslation('vendorCatalog');
  const inputRef = useRef<HTMLInputElement>(null);
  const hintId = useId();

  return (
    <Stack gap="normal">
      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          label={t('certification.starRating')}
          options={STAR_RATINGS.map((value) => ({
            value,
            label: t('ocop.stars', { count: Number.parseInt(value, 10) }),
          }))}
          value={draft.starRating}
          disabled={isDisabled}
          onChange={(event) => {
            if (isStarRating(event.target.value)) onChange({ starRating: event.target.value });
          }}
        />
        <Input
          label={t('certification.number')}
          value={draft.certificateNumber}
          disabled={isDisabled}
          onChange={(event) => {
            onChange({ certificateNumber: event.target.value });
          }}
        />
      </div>

      <Input
        label={t('certification.authority')}
        value={draft.issuingAuthority}
        disabled={isDisabled}
        onChange={(event) => {
          onChange({ issuingAuthority: event.target.value });
        }}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          type="date"
          label={t('form.certIssuedAt')}
          value={draft.issuedAt}
          disabled={isDisabled}
          onChange={(event) => {
            onChange({ issuedAt: event.target.value });
          }}
        />
        <Input
          type="date"
          label={t('form.certExpiresAt')}
          value={draft.expiresAt}
          disabled={isDisabled}
          onChange={(event) => {
            onChange({ expiresAt: event.target.value });
          }}
        />
      </div>

      <Stack gap="tight">
        <p className="text-foreground text-label font-semibold">{t('certification.fileLabel')}</p>
        <Stack direction="row" gap="snug">
          <FileInput
            ref={inputRef}
            accept={DOCUMENT_MIME_TYPES.join(',')}
            aria-label={t('certification.fileLabel')}
            aria-describedby={hintId}
            disabled={isDisabled}
            onChange={(event) => {
              const input = event.target;
              const file = input.files?.[0] ?? null;
              input.value = '';
              if (file === null) return;

              const rejection = rejectionFor(file, 'CERTIFICATION_DOCUMENT');
              if (rejection !== null) {
                onFileError(
                  rejection === 'too-large'
                    ? t('certification.errors.fileTooLarge')
                    : t('certification.errors.fileWrongType'),
                );
                return;
              }
              onFileError(undefined);
              onChange({ file });
            }}
          />
          <Button
            variant="outline"
            size="sm"
            disabled={isDisabled}
            onClick={() => {
              inputRef.current?.click();
            }}
          >
            {draft.file === null ? t('certification.fileChoose') : t('certification.fileReplace')}
          </Button>
          {draft.file === null ? null : (
            <span className="text-success text-label inline-flex items-center gap-1">
              <FileCheck2 className="size-4" aria-hidden="true" />
              {draft.file.name}
            </span>
          )}
        </Stack>
        <p id={hintId} className="text-muted-foreground text-label">
          {t('certification.fileHint')}
        </p>
        {fileError === undefined ? null : (
          <p role="alert" className="text-destructive text-label">
            {fileError}
          </p>
        )}
      </Stack>
    </Stack>
  );
}
