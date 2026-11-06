import { Check, Clock3, MapPin, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { useBankAccount } from '@/features/vendor-ops/api/use-bank-account';
import { useProvinceOptions, useWardOptions } from '@/features/vendor-ops/api/use-geography';
import {
  useUpdateVendorProfile,
  useVendorProfile,
  type UpdateProfileBody,
} from '@/features/vendor-ops/api/use-profile';
import { BankAccountCard } from '@/features/vendor-ops/components/bank-account-card';
import { BrandingImageField } from '@/features/vendor-ops/components/branding-image-field';
import type { VendorSelfProfile } from '@/features/vendor-ops/types';
import {
  Alert,
  Badge,
  Button,
  Card,
  DataList,
  Divider,
  Input,
  PageHeader,
  Select,
  PageShell,
  PageLoader,
  Stack,
  StickyFormBar,
  Tabs,
  Textarea,
  useToast,
} from '@/shared/ui';

type SettingsTab = 'info' | 'operations' | 'payment' | 'security';

const SETTINGS_TABS: readonly SettingsTab[] = ['info', 'operations', 'payment', 'security'];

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

function SectionHeading({ title, hint }: { title: string; hint?: string }) {
  return (
    <div>
      <h2 className="text-foreground text-heading font-bold">{title}</h2>
      {hint === undefined ? null : <p className="text-muted-foreground text-label">{hint}</p>}
    </div>
  );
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
  note?: string;
  fallback: string;
}) {
  return (
    <div className="w-full space-y-1.5">
      <p className="text-foreground text-label font-semibold">{label}</p>
      <p className="border-border bg-sunken text-muted-foreground rounded-control text-body border px-3 py-2.5">
        {value === null || value.trim() === '' ? fallback : value}
      </p>
      {note === undefined ? null : <p className="text-muted-foreground text-label">{note}</p>}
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
  const { showToast } = useToast();
  const profile = useVendorProfile();
  const updateProfile = useUpdateVendorProfile();
  const bankAccount = useBankAccount();

  const [logoAssetId, setLogoAssetId] = useState<string | null>(null);
  const [coverAssetId, setCoverAssetId] = useState<string | null>(null);
  const [tab, setTab] = useState<SettingsTab>('info');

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
        <Alert tone="danger">{t('common.loadFailed')}</Alert>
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
                <Badge tone="success">{t('settings.badges.operating')}</Badge>
              ) : null}
              {/* No badge at all when nothing qualifies — never "0 sao"
                  (DR-0024 Q25). */}
              {data.ocopStarRating === null ? null : (
                <Badge tone="primary">
                  {t('settings.badges.ocopStar', { count: data.ocopStarRating })}
                </Badge>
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
          setTab(value as SettingsTab);
        }}
      >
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
          <div className="grid gap-5 xl:grid-cols-3">
            <Stack gap="loose" className="xl:col-span-2">
              {tab === 'info' ? (
                <Card>
                  <Stack gap="normal">
                    <SectionHeading
                      title={t('settings.sections.identity')}
                      hint={t('settings.sections.identityHint')}
                    />

                    {/* Figma `497:42333`: the 80px logo, the shop's name with its
                    verified pill, the format line, then the button. */}
                    <BrandingImageField
                      label={t('settings.logo.label')}
                      buttonLabel={t('settings.logo.change')}
                      purpose="STORE_LOGO"
                      current={data.logo}
                      heading={
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-foreground text-heading font-bold">
                            {data.displayName ?? data.name}
                          </p>
                          {data.isOperating ? (
                            <Badge tone="success">{t('settings.badges.verified')}</Badge>
                          ) : null}
                        </div>
                      }
                      onUploaded={(assetId) => {
                        setLogoAssetId(assetId);
                      }}
                    />

                    <BrandingImageField
                      label={t('settings.logo.cover')}
                      buttonLabel={t('settings.logo.changeCover')}
                      purpose="STORE_COVER"
                      current={data.cover}
                      onUploaded={(assetId) => {
                        setCoverAssetId(assetId);
                      }}
                    />

                    <Divider />

                    <Input
                      label={t('settings.fields.displayName')}
                      error={errors.displayName?.message}
                      {...register('displayName', { required: true, maxLength: 255 })}
                    />

                    <Textarea
                      label={t('settings.fields.description')}
                      rows={4}
                      {...register('description', { maxLength: 2000 })}
                    />

                    {/* Figma `497:42354` puts the two verified codes side by side,
                    inside the identity card rather than in a file of their own. */}
                    <div className="grid gap-3 md:grid-cols-2">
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
                  </Stack>
                </Card>
              ) : null}

              {tab === 'operations' ? (
                <Card>
                  <Stack gap="normal">
                    <SectionHeading
                      title={t('settings.sections.address')}
                      hint={t('settings.sections.addressHint')}
                    />

                    {/* Figma `497:42368` pins the address on a map; there are no
                    coordinates in the contract, so the strip states the address
                    the courier will be given and nothing more (DR-0030). */}
                    {pickupAddress === '' ? null : (
                      <div className="bg-primary-light border-primary rounded-inner flex items-center gap-3 border p-3">
                        <span className="bg-primary-subtle text-primary rounded-inner flex size-10 shrink-0 items-center justify-center">
                          <MapPin className="size-5" aria-hidden="true" />
                        </span>
                        <div>
                          <p className="text-foreground text-label font-semibold">
                            {t('settings.pickup.currentLabel')}
                          </p>
                          <p className="text-muted-foreground text-label">{pickupAddress}</p>
                        </div>
                      </div>
                    )}

                    {/* Figma `497:42386` pairs the two short fields in one row and
                    gives the long one the whole width. */}
                    <div className="grid gap-3 md:grid-cols-2">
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
                          setValue('addressProvince', event.target.value, { shouldDirty: true });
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
                    </div>
                    <Input
                      label={t('settings.fields.addressDetail')}
                      {...register('addressDetail')}
                    />
                  </Stack>
                </Card>
              ) : null}

              {tab === 'operations' ? (
                <Card>
                  <Stack gap="normal">
                    <SectionHeading
                      title={t('settings.sections.contact')}
                      hint={t('settings.sections.contactHint')}
                    />
                    {/* Half width, as Figma `497:42400` draws it; the other half
                    carries the Zalo link, which has no field behind it. */}
                    <div className="grid gap-3 md:grid-cols-2">
                      <Input label={t('settings.fields.hotline')} {...register('hotline')} />
                    </div>
                  </Stack>
                </Card>
              ) : null}

              {tab === 'payment' ? (
                <Card>
                  <Stack gap="normal">
                    <SectionHeading
                      title={t('settings.sections.legal')}
                      hint={t('settings.legalHint')}
                    />
                    <DataList
                      entries={[
                        {
                          id: 'legalName',
                          label: t('settings.fields.legalName'),
                          value: data.name,
                        },
                        {
                          id: 'entityType',
                          label: t('settings.fields.entityType'),
                          value: data.entityType,
                        },
                        {
                          id: 'legalRepresentative',
                          label: t('settings.fields.legalRepresentative'),
                          value: data.legalRepresentativeName,
                        },
                      ]}
                      fallback={t('common.notProvided')}
                    />
                  </Stack>
                </Card>
              ) : null}

              {tab === 'payment' ? <BankAccountCard /> : null}

              {tab === 'security' ? (
                <Card>
                  <Stack gap="snug">
                    <h2 className="text-foreground text-heading font-bold">
                      {t('settings.security.title')}
                    </h2>
                    <p className="text-muted-foreground text-label">
                      {t('settings.security.body')}
                    </p>
                  </Stack>
                </Card>
              ) : null}
            </Stack>

            <Stack gap="loose">
              <Card>
                <Stack gap="normal">
                  <h2 className="text-foreground text-heading font-bold">
                    {t('settings.completion.title')}
                  </h2>

                  {/* Figma `497:42474`: a 64px ring carrying the percentage, with
                    the count and the next step beside it. The sweep is the one
                    genuinely dynamic length here, so it is a style rather than
                    a class — the same reason `ProgressBar` gives. */}
                  <div className="flex items-center gap-3">
                    <div
                      role="progressbar"
                      aria-label={t('settings.completion.title')}
                      aria-valuemin={0}
                      aria-valuemax={completion.length}
                      aria-valuenow={doneCount}
                      style={{
                        background: `conic-gradient(var(--color-primary) ${String(donePercent)}%, var(--color-primary-light) 0)`,
                      }}
                      className="rounded-pill flex size-16 shrink-0 items-center justify-center"
                    >
                      <span className="bg-card rounded-pill text-primary text-heading flex size-12 items-center justify-center font-bold">
                        {t('settings.completion.percent', { percent: donePercent })}
                      </span>
                    </div>
                    <div>
                      <p className="text-foreground text-label font-semibold">
                        {t('settings.completion.progress', {
                          done: doneCount,
                          total: completion.length,
                        })}
                      </p>
                      <p className="text-muted-foreground text-label">
                        {t('settings.completion.summaryHint')}
                      </p>
                    </div>
                  </div>

                  <Divider />

                  <ul className="space-y-2">
                    {completion.map((entry) => (
                      <li key={entry.id} className="flex items-center gap-2">
                        {entry.isDone ? (
                          <Check className="text-primary size-4 shrink-0" aria-hidden="true" />
                        ) : (
                          <Clock3 className="text-warning size-4 shrink-0" aria-hidden="true" />
                        )}
                        <span className="text-foreground text-label">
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
                    <p className="text-muted-foreground text-label">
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
      </Tabs>
    </PageShell>
  );
}
