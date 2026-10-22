import { Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { OCOP_MAX_STARS, OCOP_MIN_STARS } from '@repo/shared-types';

import type { ApplicationProduct } from '@/features/vendor-onboarding/types';
import {
  Button,
  Card,
  DateTimeField,
  EmptyState,
  IconButton,
  Input,
  Select,
  Stack,
} from '@/shared/ui';

export interface CertificateDraft {
  productName: string;
  starRating: string;
  issuedDate: string;
  expiresAt: string;
}

export interface CertificationStepProps {
  products: readonly ApplicationProduct[];
  /** The row being added or edited; `undefined` while the list is just shown. */
  draft: CertificateDraft | undefined;
  draftErrors: Partial<Record<keyof CertificateDraft, string>>;
  isReadOnly: boolean;
  isSaving: boolean;
  onDraftChange: (field: keyof CertificateDraft, value: string) => void;
  onStartDraft: () => void;
  onSaveDraft: () => void;
  onCancelDraft: () => void;
  onRemove: (productId: string) => void;
}

const STAR_OPTIONS = Array.from(
  { length: OCOP_MAX_STARS - OCOP_MIN_STARS + 1 },
  (_, index) => OCOP_MIN_STARS + index,
);

/**
 * Step 3: the OCOP certificates.
 *
 * Each card is a row on the server, not a line in a client-side array — a
 * cooperative may declare ten products, and holding them in form state means
 * one lost connection discards all ten. Adding writes immediately; the draft
 * below is only the row being typed.
 */
export function CertificationStep({
  products,
  draft,
  draftErrors,
  isReadOnly,
  isSaving,
  onDraftChange,
  onStartDraft,
  onSaveDraft,
  onCancelDraft,
  onRemove,
}: CertificationStepProps) {
  const { t } = useTranslation('vendorOnboarding');

  return (
    <Stack gap="loose">
      {/* `tabIndex={-1}`: the step has no single control to blame for "no
          certificate yet", so the missing-item link focuses the heading. */}
      <header id="certification" tabIndex={-1}>
        <h1 className="text-title sm:text-heading text-foreground">{t('certification.title')}</h1>
        <p className="text-body text-muted-foreground mt-1">{t('certification.subtitle')}</p>
      </header>

      {products.length === 0 && draft === undefined ? (
        <EmptyState
          icon={<ShieldCheck className="size-6" aria-hidden="true" />}
          title={t('certification.empty')}
          description={t('certification.emptyHint')}
        />
      ) : null}

      {products.map((product, index) => (
        <Card key={product.id}>
          <div className="bg-primary-subtle rounded-surface mb-4 flex items-center gap-2 p-3">
            <ShieldCheck className="text-primary size-5" aria-hidden="true" />
            <h2 className="text-heading text-foreground">
              {t('certification.cardTitle', { index: index + 1 })}
            </h2>
            <div className="flex-1" />
            {isReadOnly ? null : (
              <IconButton
                size="sm"
                variant="ghost"
                label={t('certification.remove')}
                icon={<Trash2 className="size-4" />}
                onClick={() => {
                  onRemove(product.id);
                }}
              />
            )}
          </div>

          <dl className="grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-label text-muted-foreground">{t('certification.productName')}</dt>
              <dd className="text-body text-foreground">{product.productName}</dd>
            </div>
            <div>
              <dt className="text-label text-muted-foreground">{t('certification.starRating')}</dt>
              <dd className="text-body text-foreground">
                {t('certification.stars', { count: product.starRating })}
              </dd>
            </div>
          </dl>
        </Card>
      ))}

      {draft === undefined ? (
        isReadOnly ? null : (
          /* A dashed outline rather than a solid button: it adds a row, it does
             not advance the wizard, and the two must not look alike. */
          <Button
            variant="outline"
            isFullWidth
            className="border-primary border-dashed"
            onClick={onStartDraft}
          >
            <Plus className="size-4" aria-hidden="true" />
            {t('certification.add')}
          </Button>
        )
      ) : (
        <Card>
          <Stack gap="normal">
            <Input
              label={t('certification.productName')}
              value={draft.productName}
              error={draftErrors.productName}
              onChange={(event) => {
                onDraftChange('productName', event.target.value);
              }}
            />

            <Select
              label={t('certification.starRating')}
              value={draft.starRating}
              error={draftErrors.starRating}
              options={STAR_OPTIONS.map((stars) => ({
                value: String(stars),
                label: t('certification.stars', { count: stars }),
              }))}
              onChange={(event) => {
                onDraftChange('starRating', event.target.value);
              }}
            />

            {/* Side by side, because the pair is one fact — a validity window —
                and reading them a column apart invites swapping them. */}
            <div className="grid gap-3 sm:grid-cols-2">
              <DateTimeField
                label={t('certification.issuedDate')}
                mode="date"
                value={draft.issuedDate}
                error={draftErrors.issuedDate}
                onChange={(event) => {
                  onDraftChange('issuedDate', event.target.value);
                }}
              />
              <DateTimeField
                label={t('certification.expiresAt')}
                mode="date"
                value={draft.expiresAt}
                error={draftErrors.expiresAt}
                onChange={(event) => {
                  onDraftChange('expiresAt', event.target.value);
                }}
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={onCancelDraft}>
                {t('wizard.back')}
              </Button>
              <Button isLoading={isSaving} onClick={onSaveDraft}>
                {t('certification.add')}
              </Button>
            </div>
          </Stack>
        </Card>
      )}
    </Stack>
  );
}
