import { Check, Clock3, MapPin, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';

import { useBankAccount } from '@/features/vendor-ops/api/use-bank-account';
import { useProvinceOptions, useWardOptions } from '@/features/vendor-ops/api/use-geography';
import {
  useUpdateVendorProfile,
  useVendorProfile,
  type UpdateProfileBody,
} from '@/features/vendor-ops/api/use-profile';
import { BankAccountCard } from '@/features/vendor-ops/components/bank-account-card';
import { BrandingImageField } from '@/features/vendor-ops/components/branding-image-field';
import { LegalProfileTab } from '@/features/vendor-ops/components/legal-profile-tab';
import type { VendorSelfProfile } from '@/features/vendor-ops/types';
import { OpsStatusBadge } from '@/shared/components';
import { SectionCard } from '@/shared/components/section-card';
import {
  Alert,
  Button,
  Card,
  Divider,
  Input,
  PageHeader,
  PageLoader,
  PageShell,
  Select,
  Stack,
  StickyFormBar,
  Tabs,
  Textarea,
  useToast,
} from '@/shared/ui';

type SettingsTab = 'info' | 'legal';

const SETTINGS_TABS: readonly SettingsTab[] = ['info', 'legal'];

interface FormValues {
  displayName: string;
  hotline: string;
  description: string;
  addressProvince: string;
  addressWard: string;
  addressDetail: string;
}

const BLANK: FormValues = {
  displayName: '',
  hotline: '',
  description: '',
  addressProvince: '',
  addressWard: '',
  addressDetail: '',
};

const PERCENT = 100;

/** `''` clears the column; the API takes `null` for "no value". */
function nullable(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

function isFilled(value: string | null): boolean {
  return value !== null && value.trim() !== '';
}

/**
 * The groups of `497:42480`. The bank group is done once there is an active
 * account and no change waiting for its OTP: Figma's "Hoàn tất OTP ngân hàng
 * để đạt 100%" (DR-0053 §6).
 */
function completionOf(profile: VendorSelfProfile, hasSettledBankAccount: boolean) {
  return [
    {
      id: 'identity',
      isDone: isFilled(profile.displayName ?? profile.name) && profile.logo !== null,
    },
    { id: 'description', isDone: isFilled(profile.description) },
    {
      id: 'pickup',
      isDone:
        isFilled(profile.addressProvince) &&
        isFilled(profile.addressWard) &&
        isFilled(profile.addressDetail),
    },
    { id: 'hotline', isDone: isFilled(profile.hotline) },
    { id: 'bank', isDone: hasSettledBankAccount },
  ];
}

/**
 * A verified fact of the file, drawn as the filled box Figma `497:42357` draws.
 *
 * It is text rather than a disabled `Input`: a disabled control invites a
 * click, a stated value does not, and the server refuses the field either way
 * because `UpdateVendorSelfProfileSchema` never names it (plan/06 §4.3).
 */
function ReadOnlyField({
  label,
  value,
  note,
  fallback,
}: {
  label: string;
  value: string | null;
  note?: string | undefined;
  fallback: string;
}) {
  const isEmpty = value === null || value.trim() === '';
  return (
    <div className="border-border/70 bg-muted/40 rounded-control w-full space-y-1.5 border p-3.5 transition-colors">
      <p className="text-muted-foreground text-caption font-semibold uppercase tracking-wider">
        {label}
      </p>
      <p className="text-foreground text-body break-all font-mono font-semibold">
        {isEmpty ? (
          <span className="text-muted-foreground font-sans font-normal">{fallback}</span>
        ) : (
          value
        )}
      </p>
      {note === undefined ? null : (
        <p className="text-muted-foreground text-caption leading-relaxed">{note}</p>
      )}
    </div>
  );
}

/**
 * "Thiết lập cửa hàng" — Figma `497:42257`.
 *
 * Two columns from `xl`: the forms, and a summary rail that says how complete
 * the shop file is and warns about OTP phishing. The four-tab strip Figma
 * draws above them is not built — three of its four tabs have no field in
 * `UpdateVendorSelfProfileDto`, and a strip with one tab is noise (DR-0030).
 *
 * The legal fields and the platform's switches are rendered as read-only facts
 * rather than disabled inputs: a disabled input invites a click, a stated value
 * does not — and the server refuses them either way, because
 * `UpdateVendorSelfProfileSchema` never names them (plan/06 §4.3).
 *
 * The "Đang hoạt động" badge and the OCOP star both arrive decided by the
 * server (DR-0024 Q23, Q25); neither is recomputed here.
 */
export function VendorSettingsPage() {
  const { t } = useTranslation('vendorOps');
  const { t: tv } = useTranslation('vendorOnboarding');
  const { showToast } = useToast();
  const profile = useVendorProfile();
  const updateProfile = useUpdateVendorProfile();
  const bankAccount = useBankAccount();

  const [logoAssetId, setLogoAssetId] = useState<string | null>(null);
  const [coverAssetId, setCoverAssetId] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  const tab: SettingsTab = params.get('tab') === 'legal' ? 'legal' : 'info';

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isDirty },
  } = useForm<FormValues>({ defaultValues: BLANK });

  /*
   * The two administrative fields are chosen from the catalogue, not typed:
   * `GET /api/v1/provinces` and `GET /api/v1/wards?provinceCode=` are the only
   * source that matches what the courier's label needs, and a typo in a free
   * text box is what makes a pickup fail (DR-0030).
   */
  const provinceName = watch('addressProvince');
  const provinces = useProvinceOptions();
  /*
   * The profile may hold a province the catalogue spells differently, or one
   * NQ 202/2025/QH15 dissolved. Resolving it here keeps the control showing
   * what the shop has instead of an empty box, and keeps the ward request on
   * the catalogue's own spelling.
   */
  const selectedProvince = provinces.canonicalNameOf(provinceName);
  const isProvinceOffCatalogue = provinceName !== '' && selectedProvince === '';
  const wards = useWardOptions(selectedProvince, provinces.codeByName);

  const data = profile.data;

  useEffect(() => {
    if (data === undefined) return;
    reset({
      displayName: data.displayName ?? data.name,
      hotline: data.hotline ?? '',
      description: data.description ?? '',
      addressProvince: data.addressProvince ?? '',
      addressWard: data.addressWard ?? '',
      addressDetail: data.addressDetail ?? '',
    });
  }, [data, reset]);

  if (profile.isPending) return <PageLoader />;

  if (profile.isError || data === undefined) {
    return (
      <PageShell width="full">
        <Alert tone="danger">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{t('common.loadFailed')}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void profile.refetch();
              }}
            >
              {t('common.retry')}
            </Button>
          </div>
        </Alert>
      </PageShell>
    );
  }

  const hasBrandingChange = logoAssetId !== null || coverAssetId !== null;

  const completion = completionOf(
    data,
    bankAccount.data !== undefined &&
      bankAccount.data.active !== null &&
      bankAccount.data.pending === null,
  );
  const doneCount = completion.filter((entry) => entry.isDone).length;
  const donePercent = Math.round((doneCount / completion.length) * PERCENT);
  const isComplete = doneCount === completion.length;

  const pickupAddress = [data.addressDetail, data.addressWard, data.addressProvince]
    .filter((part) => part !== null && part.trim() !== '')
    .join(', ');

  async function onSubmit(values: FormValues): Promise<void> {
    const body: UpdateProfileBody = {
      displayName: values.displayName.trim(),
      hotline: nullable(values.hotline),
      description: nullable(values.description),
      addressProvince: nullable(values.addressProvince),
      addressWard: nullable(values.addressWard),
      addressDetail: nullable(values.addressDetail),
      ...(logoAssetId === null ? {} : { logoAssetId }),
      ...(coverAssetId === null ? {} : { coverAssetId }),
    };

    try {
      await updateProfile.mutateAsync(body);
      setLogoAssetId(null);
      setCoverAssetId(null);
      showToast({ type: 'success', message: t('settings.toast.saved') });
    } catch (error) {
      showToast({
        type: 'error',
        message: error instanceof Error ? error.message : t('settings.toast.failed'),
      });
    }
  }

  function onReset(): void {
    setLogoAssetId(null);
    setCoverAssetId(null);
    reset();
  }

  return (
    <PageShell
      width="full"
      header={
        <PageHeader
          title={data.displayName ?? data.name}
          subtitle={t('settings.subtitle')}
          titleAdornment={
            <Stack direction="row" gap="snug">
              {data.isOperating ? (
                <OpsStatusBadge tone="success" label={t('settings.badges.operating')} />
              ) : null}
              {/* No badge at all when nothing qualifies — never "0 sao"
                  (DR-0024 Q25). */}
              {data.ocopStarRating === null ? null : (
                <OpsStatusBadge
                  variant="tinted"
                  tone="primary"
                  label={t('settings.badges.ocopStar', { count: data.ocopStarRating })}
                />
              )}
            </Stack>
          }
        />
      }
    >
      <Tabs
        label={t('settings.tabs.label')}
        options={SETTINGS_TABS.map((value) => ({ value, label: t(`settings.tabs.${value}`) }))}
        value={tab}
        onValueChange={(value) => {
          const next = new URLSearchParams(params);
          if (value === 'legal') next.set('tab', 'legal');
          else next.delete('tab');
          setParams(next, { replace: true });
        }}
      >
        {tab === 'legal' ? (
          <LegalProfileTab profile={data} />
        ) : (
          <>
            {/* Figma `497:42322` draws the green "setup complete" banner. It is only
          true once every group is filled in, so the unfinished state says what
          is left instead of congratulating an empty file. */}
            {isComplete ? (
              <Alert tone="success">
                <p className="font-semibold">{t('settings.notice.completeTitle')}</p>
                <p className="text-label">{t('settings.notice.completeBody')}</p>
              </Alert>
            ) : (
              <Alert tone="info">
                <p className="font-semibold">
                  {t('settings.notice.incompleteTitle', {
                    count: completion.length - doneCount,
                  })}
                </p>
                <p className="text-label">{t('settings.notice.incompleteBody')}</p>
              </Alert>
            )}

            <form
              noValidate
              onSubmit={(event) => {
                void handleSubmit(onSubmit)(event);
              }}
            >
              {/* Two columns from `xl`, in a ratio of 2:1 rather than Figma's fill +
            300px: a width fixed at the call site is what rule 11 §B3 forbids. */}
              <div className="grid gap-6 xl:grid-cols-3">
                <Stack gap="loose" className="xl:col-span-2">
                  <SectionCard index={1} title={tv('storefront.identityHeading')}>
                    <div className="space-y-6">
                      {/* Media and Name Grid */}
                      <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:gap-8">
                        <div className="flex flex-col items-center sm:items-start">
                          <BrandingImageField
                            label={t('settings.logo.label')}
                            buttonLabel={t('settings.logo.change')}
                            purpose="STORE_LOGO"
                            shape="logo"
                            current={data.logo}
                            onUploaded={(assetId) => {
                              setLogoAssetId(assetId);
                            }}
                          />
                        </div>

                        <div className="min-w-0 flex-1 space-y-4">
                          <Input
                            label={t('settings.fields.displayName')}
                            error={errors.displayName?.message}
                            placeholder="Ví dụ: Gian hàng Nông sản OCOP"
                            {...register('displayName', { required: true, maxLength: 255 })}
                          />
                          <BrandingImageField
                            label={t('settings.logo.cover')}
                            buttonLabel={t('settings.logo.changeCover')}
                            purpose="STORE_COVER"
                            shape="cover"
                            current={data.cover}
                            onUploaded={(assetId) => {
                              setCoverAssetId(assetId);
                            }}
                          />
                        </div>
                      </div>

                      {/* Description - spanning full width */}
                      <Textarea
                        label={t('settings.fields.description')}
                        rows={6}
                        className="text-body min-h-36 w-full leading-relaxed"
                        placeholder="Chia sẻ câu chuyện thương hiệu, nguồn gốc nguyên liệu và chứng nhận chất lượng của gian hàng..."
                        {...register('description', { maxLength: 2000 })}
                      />

                      {/* Read-only system facts */}
                      <div className="grid gap-4 sm:grid-cols-2">
                        <ReadOnlyField
                          label={t('settings.fields.taxId')}
                          value={data.taxId}
                          note={t('settings.readOnlyNote')}
                          fallback={t('common.notProvided')}
                        />
                        <ReadOnlyField
                          label={t('settings.fields.shopCode')}
                          value={data.slug}
                          fallback={t('common.notProvided')}
                        />
                      </div>
                    </div>
                  </SectionCard>

                  <SectionCard index={2} title={tv('storefront.opsHeading')}>
                    <div className="space-y-6">
                      {/* Active Pickup Address Banner */}
                      {pickupAddress === '' ? null : (
                        <div className="border-border bg-muted/40 rounded-control flex items-start gap-3 border p-3.5">
                          <MapPin
                            className="text-primary mt-0.5 size-5 shrink-0"
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="text-foreground text-label font-semibold">
                              {t('settings.pickup.currentLabel')}
                            </p>
                            <p className="text-muted-foreground text-body leading-relaxed">
                              {pickupAddress}
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Inputs Grid */}
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div className="md:col-span-2">
                          <Input
                            label={t('settings.fields.hotline')}
                            type="tel"
                            placeholder="Số điện thoại liên hệ"
                            {...register('hotline')}
                          />
                        </div>
                        <Select
                          label={t('settings.fields.addressProvince')}
                          value={selectedProvince === '' ? provinceName : selectedProvince}
                          options={
                            isProvinceOffCatalogue
                              ? [
                                  // Shown but not choosable, so a shop whose stored
                                  // province no longer exists still sees what is on
                                  // file rather than a blank control.
                                  { value: provinceName, label: provinceName, disabled: true },
                                  ...provinces.options,
                                ]
                              : [...provinces.options]
                          }
                          disabled={provinces.isPending}
                          placeholder={
                            provinces.isPending
                              ? t('settings.addressSelect.provinceLoading')
                              : t('settings.addressSelect.provincePlaceholder')
                          }
                          onChange={(event) => {
                            setValue('addressProvince', event.target.value, {
                              shouldDirty: true,
                            });
                            // A ward belongs to one province; keeping the old one
                            // would post a pair that does not exist.
                            setValue('addressWard', '', { shouldDirty: true });
                          }}
                        />
                        <Select
                          label={t('settings.fields.addressWard')}
                          value={watch('addressWard')}
                          options={[...wards.options]}
                          disabled={!wards.isEnabled || wards.isPending}
                          placeholder={
                            wards.isEnabled
                              ? wards.isPending
                                ? t('settings.addressSelect.wardLoading')
                                : t('settings.addressSelect.wardPlaceholder')
                              : t('settings.addressSelect.wardNeedsProvince')
                          }
                          onChange={(event) => {
                            setValue('addressWard', event.target.value, { shouldDirty: true });
                          }}
                        />
                        <div className="md:col-span-2">
                          <Input
                            label={t('settings.fields.addressDetail')}
                            placeholder="Số nhà, tên đường, thôn/xóm..."
                            {...register('addressDetail')}
                          />
                        </div>
                      </div>
                    </div>
                  </SectionCard>

                  <BankAccountCard />
                </Stack>

                <Stack gap="loose">
                  <Card>
                    <Stack gap="normal">
                      <h2 className="text-foreground text-heading font-bold">
                        {t('settings.completion.title')}
                      </h2>

                      {/* Figma `497:42474`: a 64px ring carrying the percentage, with
                    the count and the next step beside it. */}
                      <div className="flex items-center gap-3.5">
                        <div
                          role="progressbar"
                          aria-label={t('settings.completion.title')}
                          aria-valuemin={0}
                          aria-valuemax={completion.length}
                          aria-valuenow={doneCount}
                          style={{
                            background: `conic-gradient(var(--color-primary) ${String(donePercent)}%, var(--color-primary-light) 0)`,
                          }}
                          className="rounded-pill shadow-xs flex size-16 shrink-0 items-center justify-center"
                        >
                          <span className="bg-card rounded-pill text-primary text-heading flex size-12 items-center justify-center font-bold">
                            {t('settings.completion.percent', { percent: donePercent })}
                          </span>
                        </div>
                        <div>
                          <p className="text-foreground text-label font-bold">
                            {t('settings.completion.progress', {
                              done: doneCount,
                              total: completion.length,
                            })}
                          </p>
                          <p className="text-muted-foreground text-caption mt-0.5">
                            {t('settings.completion.summaryHint')}
                          </p>
                        </div>
                      </div>

                      <Divider />

                      <ul className="space-y-2.5">
                        {completion.map((entry) => (
                          <li key={entry.id} className="flex items-center gap-2.5">
                            {entry.isDone ? (
                              <Check className="text-primary size-4 shrink-0" aria-hidden="true" />
                            ) : (
                              <Clock3 className="text-warning size-4 shrink-0" aria-hidden="true" />
                            )}
                            <span className="text-foreground text-label font-medium">
                              {t(`settings.completion.items.${entry.id}`)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </Stack>
                  </Card>

                  <Card>
                    <Stack gap="snug">
                      <h2 className="text-foreground text-heading font-bold">
                        {t('settings.security.title')}
                      </h2>
                      <div className="flex items-start gap-2">
                        <ShieldCheck
                          className="text-primary mt-0.5 size-5 shrink-0"
                          aria-hidden="true"
                        />
                        <p className="text-muted-foreground text-label leading-relaxed">
                          {t('settings.security.body')}
                        </p>
                      </div>
                    </Stack>
                  </Card>
                </Stack>
              </div>

              {/* The bar appears once there is something to save, so it does not sit
            at the bottom of a page nobody has touched. */}
              {isDirty || hasBrandingChange ? (
                <StickyFormBar>
                  <Button variant="outline" onClick={onReset} disabled={updateProfile.isPending}>
                    {t('settings.actions.reset')}
                  </Button>
                  <Button type="submit" isLoading={updateProfile.isPending}>
                    {t('settings.actions.save')}
                  </Button>
                </StickyFormBar>
              ) : null}
            </form>
          </>
        )}
      </Tabs>
    </PageShell>
  );
}
