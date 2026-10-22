import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import {
  useUpdateVendorProfile,
  useVendorProfile,
  type UpdateProfileBody,
} from '@/features/vendor-ops/api/use-profile';
import { BrandingImageField } from '@/features/vendor-ops/components/branding-image-field';
import {
  Alert,
  Badge,
  Button,
  Card,
  DataList,
  Input,
  PageHeader,
  PageLoader,
  Stack,
  StickyFormBar,
  Textarea,
  useToast,
} from '@/shared/ui';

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

/** `''` clears the column; the API takes `null` for "no value". */
function nullable(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

/**
 * "Thông tin cửa hàng".
 *
 * The page shows the whole shop record and lets the cooperative edit the part
 * that is theirs. The legal fields and the platform's switches are rendered as
 * read-only facts rather than disabled inputs: a disabled input invites a
 * click, a stated value does not — and the server refuses them either way,
 * because `UpdateVendorSelfProfileSchema` never names them (plan/06 §4.3).
 *
 * The "Đang hoạt động" badge and the OCOP star both arrive decided by the
 * server (DR-0024 Q23, Q25); neither is recomputed here.
 */
export function VendorSettingsPage() {
  const { t } = useTranslation('vendorOps');
  const { showToast } = useToast();
  const profile = useVendorProfile();
  const updateProfile = useUpdateVendorProfile();

  const [logoAssetId, setLogoAssetId] = useState<string | null>(null);
  const [coverAssetId, setCoverAssetId] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<FormValues>({ defaultValues: BLANK });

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
      <div className="p-4 sm:p-6">
        <Alert tone="danger">{t('common.loadFailed')}</Alert>
      </div>
    );
  }

  const hasBrandingChange = logoAssetId !== null || coverAssetId !== null;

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
    <div className="p-4 sm:p-6">
      <form
        noValidate
        onSubmit={(event) => {
          void handleSubmit(onSubmit)(event);
        }}
      >
        <Stack gap="loose">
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

          <Card>
            <Stack gap="normal">
              <h2 className="text-foreground text-heading">{t('settings.sections.identity')}</h2>

              <BrandingImageField
                label={t('settings.logo.label')}
                buttonLabel={t('settings.logo.change')}
                purpose="STORE_LOGO"
                current={data.logo}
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
            </Stack>
          </Card>

          <Card>
            <Stack gap="normal">
              <h2 className="text-foreground text-heading">{t('settings.sections.contact')}</h2>
              <Input label={t('settings.fields.hotline')} {...register('hotline')} />
            </Stack>
          </Card>

          <Card>
            <Stack gap="normal">
              <h2 className="text-foreground text-heading">{t('settings.sections.address')}</h2>
              <Input
                label={t('settings.fields.addressProvince')}
                {...register('addressProvince')}
              />
              <Input label={t('settings.fields.addressWard')} {...register('addressWard')} />
              <Input label={t('settings.fields.addressDetail')} {...register('addressDetail')} />
            </Stack>
          </Card>

          <Card>
            <Stack gap="normal">
              <h2 className="text-foreground text-heading">{t('settings.sections.legal')}</h2>
              <p className="text-muted-foreground text-label">{t('settings.legalHint')}</p>
              <DataList
                entries={[
                  { id: 'legalName', label: t('settings.fields.legalName'), value: data.name },
                  { id: 'taxId', label: t('settings.fields.taxId'), value: data.taxId },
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
                  { id: 'slug', label: t('settings.fields.slug'), value: data.slug },
                ]}
                fallback={t('common.notProvided')}
              />
            </Stack>
          </Card>
        </Stack>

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
    </div>
  );
}
