import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useUpdateVendorProfile } from '@/features/admin-vendors/api/use-vendor-actions';
import {
  buildProfilePatch,
  DESCRIPTION_MAX,
  DISPLAY_NAME_MAX,
  HOTLINE_MAX,
  profileRules,
  validateProfile,
  valuesOf,
  type ProfileDraft,
  type ProfileValues,
} from '@/features/admin-vendors/profile-rules';
import type { AdminVendor, ProvinceSummary } from '@/features/admin-vendors/types';
import { vendorErrorKey } from '@/features/admin-vendors/vendor-errors';
import { SectionCard } from '@/shared/components/section-card';
import { Alert, Button, Input, Select, StickyFormBar, Textarea, useToast } from '@/shared/ui';

export interface VendorProfileFormProps {
  vendor: AdminVendor;
  /** `undefined` while the province list is loading or failed to load. */
  provinces: readonly ProvinceSummary[] | undefined;
}

/**
 * Four editable fields, in the order of `UpdateVendorProfileSchema`. Logo and
 * cover are shown read-only in the panel (Q-V6), and the nine fields that come
 * from the approved application have no endpoint that edits them, so none of
 * them appears here as a disabled input.
 *
 * The draft holds only what the admin typed; everything else reads from the
 * vendor, so the diff is "draft against loaded value" and a save sends only the
 * keys that changed. With nothing changed the button is disabled and no request
 * is made, rather than sending `{}`. The panel re-keys this component on every
 * `updatedAt`, which throws the draft away after a successful save.
 *
 * A `READY_FOR_SALE` shop may not blank its description or province: the form
 * enforces that before the server's 409 (`profile-rules.ts`).
 */
export function VendorProfileForm({ vendor, provinces }: VendorProfileFormProps) {
  const { t } = useTranslation('adminVendors');
  const { showToast } = useToast();
  const update = useUpdateVendorProfile();
  const [draft, setDraft] = useState<ProfileDraft>({});
  const [isSubmitted, setIsSubmitted] = useState(false);

  // The detail carries a province *code*; the PATCH wants the *id*.
  const currentProvince = provinces?.find(
    (province) => province.code === vendor.location?.provinceCode,
  );
  const original: ProfileValues = {
    displayName: vendor.displayName ?? '',
    description: vendor.description ?? '',
    hotline: vendor.hotline ?? '',
    provinceId: currentProvince?.id ?? '',
  };
  const values = valuesOf(original, draft);
  const rules = profileRules(vendor.operationalStatus);
  const errors = validateProfile(rules, original, draft);
  const patch = buildProfilePatch(original, draft);
  const isDirty = Object.keys(patch).length > 0;
  const shown = isSubmitted ? errors : {};
  const hasErrors = Object.keys(errors).length > 0;

  function edit(next: ProfileDraft) {
    setDraft((current) => ({ ...current, ...next }));
    update.reset();
  }

  function submit() {
    setIsSubmitted(true);
    if (hasErrors || !isDirty) return;
    update.mutate(
      { id: vendor.id, patch },
      {
        onSuccess: () => {
          showToast({ type: 'success', message: t('toasts.profile') });
        },
      },
    );
  }

  const errorText = (key: 'required' | 'tooLong' | undefined, field: string) =>
    key === undefined ? undefined : t(`profile.errors.${field}.${key}`);

  return (
    <form
      noValidate
      aria-label={t('profile.title')}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="space-y-4"
    >
      <SectionCard variant="plain" title={t('profile.title')}>
        <div className="space-y-4">
          <p className="text-muted-foreground text-label">
            {rules.isDescriptionRequired ? t('profile.liveRule') : t('profile.images')}
          </p>
          <Input
            label={t('profile.displayName')}
            value={values.displayName}
            maxLength={DISPLAY_NAME_MAX}
            error={errorText(shown.displayName, 'displayName')}
            isRequired
            disabled={update.isPending}
            onChange={(event) => {
              edit({ displayName: event.target.value });
            }}
          />
          <Textarea
            label={t('profile.description')}
            value={values.description}
            maxLength={DESCRIPTION_MAX}
            rows={5}
            className="min-h-32 leading-relaxed"
            error={errorText(shown.description, 'description')}
            isRequired={rules.isDescriptionRequired}
            disabled={update.isPending}
            onChange={(event) => {
              edit({ description: event.target.value });
            }}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label={t('profile.hotline')}
              value={values.hotline}
              maxLength={HOTLINE_MAX}
              error={errorText(shown.hotline, 'hotline')}
              disabled={update.isPending}
              onChange={(event) => {
                edit({ hotline: event.target.value });
              }}
            />
            <Select
              label={t('profile.province')}
              value={values.provinceId}
              hint={provinces === undefined ? t('profile.provincesLoading') : undefined}
              error={errorText(shown.provinceId, 'provinceId')}
              isRequired={!rules.isProvinceClearable}
              disabled={update.isPending || provinces === undefined}
              {...(rules.isProvinceClearable || original.provinceId === ''
                ? { placeholder: t('profile.provinceNone') }
                : {})}
              options={(provinces ?? []).map((province) => ({
                value: province.id,
                label: province.name,
              }))}
              onChange={(event) => {
                edit({ provinceId: event.target.value });
              }}
            />
          </div>

          {update.isError ? (
            <Alert tone="danger">
              <p>{t(vendorErrorKey(update.error, 'profile'))}</p>
            </Alert>
          ) : null}
        </div>
      </SectionCard>

      <StickyFormBar status={isDirty ? t('profile.unsaved') : t('profile.noChanges')}>
        <Button
          type="button"
          variant="outline"
          disabled={!isDirty || update.isPending}
          onClick={() => {
            setDraft({});
            setIsSubmitted(false);
            update.reset();
          }}
        >
          {t('profile.undo')}
        </Button>
        <Button type="submit" disabled={!isDirty} isLoading={update.isPending}>
          {t('profile.save')}
        </Button>
      </StickyFormBar>
    </form>
  );
}
