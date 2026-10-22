import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { OCOP_MIN_STARS } from '@repo/shared-types';

import {
  useAddProduct,
  useDeleteProduct,
  useSaveApplication,
} from '@/features/vendor-onboarding/api';
import {
  useBankOptions,
  useProvinceOptions,
  useWardOptions,
} from '@/features/vendor-onboarding/api/use-reference-data';
import type { CertificateDraft } from '@/features/vendor-onboarding/components/certification-step';
import type { LegalStepValues } from '@/features/vendor-onboarding/components/legal-step';
import type { StorefrontStepValues } from '@/features/vendor-onboarding/components/storefront-step';
import { useDraftStorage } from '@/features/vendor-onboarding/hooks/use-draft-storage';
import {
  legalStepSchema,
  storefrontStepSchema,
} from '@/features/vendor-onboarding/schemas/wizard.schema';
import type { VendorApplication } from '@/features/vendor-onboarding/types';
import type { MissingEntry, SelectOption } from '@/shared/ui';

const EMPTY_LEGAL: LegalStepValues = {
  entityType: 'COOPERATIVE',
  legalName: '',
  taxId: '',
  hotline: '',
  legalRepName: '',
  legalRepCccd: '',
  addressProvince: '',
  addressWard: '',
  addressDetail: '',
};

const EMPTY_STOREFRONT: StorefrontStepValues = {
  brandName: '',
  hotline: '',
  hotlineZaloEnabled: false,
  pickupAddressProvince: '',
  pickupAddressWard: '',
  pickupAddressDetail: '',
  bankCode: '',
  bankName: '',
  bankAccountNumber: '',
  bankAccountHolder: '',
};

/**
 * Drops the keys a partial parse left `undefined`.
 *
 * `exactOptionalPropertyTypes` is the compiler saying the same thing the API
 * does: an absent field and a field explicitly set to `undefined` are not the
 * same request. Sending the second would ask the server to clear a value the
 * applicant never touched.
 */
type Defined<T> = { [K in keyof T]-?: Exclude<T[K], undefined> };

function withoutUndefined<T extends Record<string, unknown>>(values: T): Partial<Defined<T>> {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined),
  ) as Partial<Defined<T>>;
}

/**
 * Drops the fields left empty. Step 4 is optional until submit, but its schema
 * still refuses `''` for a name or an account number — so an applicant who had
 * not reached step 4 could not save step 2 at all: the partial parse failed on
 * the blank storefront and `persist` quietly did nothing.
 */
function withoutBlank<T extends object>(values: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== ''),
  ) as Partial<T>;
}

export interface PersistOptions {
  /**
   * Save if the form allows it, without marking fields red. A file picked
   * before the draft exists tries a save in the background; a form full of
   * errors the applicant never asked for is the wrong answer to picking a file.
   */
  isQuiet?: boolean | undefined;
}

/** Compared without diacritics or case: bank statements abbreviate and shout. */
function normalizeName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/gu, '')
    .replace(/[^a-zA-Z0-9]/gu, '')
    .toUpperCase();
}

/**
 * All the wizard's state in one hook, so the page stays a layout.
 *
 * Validation never restates a rule: it runs the step schemas derived from
 * `@repo/shared-types`, which is what the API validates with. A value this
 * accepts is a value the server accepts.
 */
/**
 * The wizard's state, returned as one object so the page stays a layout.
 *
 * Written out rather than inferred: a 25-key inferred return is unreadable at
 * the call site, and the shape is the contract between this hook and the page.
 */
export interface ApplyForm {
  legal: LegalStepValues;
  legalErrors: Partial<Record<keyof LegalStepValues, string>>;
  setLegalField: <K extends keyof LegalStepValues>(field: K, value: LegalStepValues[K]) => void;
  storefront: StorefrontStepValues;
  storefrontErrors: Partial<Record<keyof StorefrontStepValues, string>>;
  setStorefrontField: <K extends keyof StorefrontStepValues>(
    field: K,
    value: StorefrontStepValues[K],
  ) => void;
  certificateDraft: CertificateDraft | undefined;
  certificateErrors: Partial<Record<keyof CertificateDraft, string>>;
  isSavingCertificate: boolean;
  startCertificate: () => void;
  saveCertificate: () => void;
  cancelCertificate: () => void;
  setCertificateField: (field: keyof CertificateDraft, value: string) => void;
  removeCertificate: (productId: string) => void;
  /**
   * Saves what the form holds. Resolves to the application's id, or `null`
   * when a step failed validation (its errors are then on screen).
   */
  persist: (options?: PersistOptions) => Promise<string | null>;
  missingEntries: () => MissingEntry[];
  focusMissing: (id: string) => void;
  hasHolderMismatch: boolean;
  lastUploadName: string;
  setLastUploadName: (name: string) => void;
  provinces: readonly SelectOption[];
  isLoadingProvinces: boolean;
  wards: { options: readonly SelectOption[]; isPending: boolean; isEnabled: boolean };
  legalWards: { options: readonly SelectOption[]; isPending: boolean; isEnabled: boolean };
  banks: readonly SelectOption[];
}

export function useApplyForm(application: VendorApplication | null): ApplyForm {
  const { t } = useTranslation('vendorOnboarding');

  const save = useSaveApplication();
  const addProduct = useAddProduct(application?.id);
  const deleteProduct = useDeleteProduct(application?.id);
  const draftStore = useDraftStorage<Record<string, unknown>>(application?.id);
  const provinceOptions = useProvinceOptions();

  const [legal, setLegal] = useState<LegalStepValues>(EMPTY_LEGAL);
  const [storefront, setStorefront] = useState<StorefrontStepValues>(EMPTY_STOREFRONT);

  const bankOptions = useBankOptions();
  /*
   * The wards of the chosen province, by name: the row stores names, and the
   * endpoint filters by code, so the province name is resolved through the
   * provinces list rather than kept as a second field in the form.
   */
  const wardOptions = useWardOptions(storefront.pickupAddressProvince, provinceOptions.codeByName);
  /** The same list for the legal seat on step 2, keyed by its own province. */
  const legalWardOptions = useWardOptions(legal.addressProvince, provinceOptions.codeByName);
  const [legalErrors, setLegalErrors] = useState<Partial<Record<keyof LegalStepValues, string>>>(
    {},
  );
  const [storefrontErrors, setStorefrontErrors] = useState<
    Partial<Record<keyof StorefrontStepValues, string>>
  >({});
  const [certificateDraft, setCertificateDraft] = useState<CertificateDraft | undefined>(undefined);
  const [certificateErrors, setCertificateErrors] = useState<
    Partial<Record<keyof CertificateDraft, string>>
  >({});
  const [lastUploadName, setLastUploadName] = useState('');

  /*
   * The server's row is the source of truth, and it wins over a local draft:
   * the draft can only be older. It is applied once per application id rather
   * than on every render, so typing is not overwritten by a refetch.
   */
  const hydratedFor = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (application === null || hydratedFor.current === application.id) return;
    hydratedFor.current = application.id;

    setLegal({
      entityType: application.entityType,
      legalName: application.legalName,
      taxId: application.taxId,
      hotline: application.hotline,
      addressProvince: application.addressProvince,
      addressWard: application.addressWard,
      addressDetail: application.addressDetail,
      legalRepName: application.legalRepName,
      // Masked for the applicant, so it is never pre-filled from the response:
      // showing `040099****56` in an editable field invites saving that back.
      legalRepCccd: '',
    });

    setStorefront({
      brandName: application.brandName ?? '',
      hotline: application.hotline,
      hotlineZaloEnabled: application.hotlineZaloEnabled,
      pickupAddressProvince: application.pickupAddressProvince ?? '',
      pickupAddressWard: application.pickupAddressWard ?? '',
      pickupAddressDetail: application.pickupAddressDetail ?? '',
      bankCode: application.bankCode ?? '',
      bankName: application.bankName ?? '',
      bankAccountNumber: '',
      bankAccountHolder: application.bankAccountHolder ?? '',
    });
  }, [application]);

  const setLegalField = useCallback(
    <K extends keyof LegalStepValues>(field: K, value: LegalStepValues[K]) => {
      setLegal((current) => {
        const next = { ...current, [field]: value };

        // Same rule as the pickup address: a new province invalidates the ward
        // under it, and posting a mismatched pair puts the seat in a place that
        // does not exist.
        if (field === 'addressProvince') {
          next.addressWard = '';
        }

        draftStore.save(next);
        return next;
      });
      // Clear the field's own error as soon as it is touched: leaving it up
      // while the value changes makes the form argue with the person using it.
      setLegalErrors((current) => ({ ...current, [field]: undefined }));
    },
    [draftStore],
  );

  const setStorefrontField = useCallback(
    <K extends keyof StorefrontStepValues>(field: K, value: StorefrontStepValues[K]) => {
      setStorefront((current) => {
        const next = { ...current, [field]: value };

        /*
         * Choosing a new province invalidates the ward under it: the form must
         * not post a province and a ward that belong to different places,
         * because the courier quote is computed from the pair.
         */
        if (field === 'pickupAddressProvince') {
          next.pickupAddressWard = '';
        }

        /*
         * The bank travels as a pair: the code for a transfer integration, the
         * name as the evidence this application was signed off with. The person
         * types or picks a name, so the code is resolved here rather than asked
         * for (DR-0003). An unrecognised name clears the code instead of
         * keeping a stale one from a previous pick.
         */
        if (field === 'bankName') {
          next.bankCode = bankOptions.codeByName.get(next.bankName) ?? '';
        }

        draftStore.save(next);
        return next;
      });
      setStorefrontErrors((current) => ({ ...current, [field]: undefined }));
    },
    [bankOptions.codeByName, draftStore],
  );

  /** Runs the shared schema for whichever step owns these fields. */
  const persist = useCallback(
    async ({ isQuiet = false }: PersistOptions = {}) => {
      const legalResult = legalStepSchema.safeParse(legal);
      const storefrontResult = storefrontStepSchema.partial().safeParse(withoutBlank(storefront));

      if (!legalResult.success) {
        const next: Partial<Record<keyof LegalStepValues, string>> = {};
        for (const issue of legalResult.error.issues) {
          const field = issue.path[0];
          if (typeof field === 'string') next[field as keyof LegalStepValues] = issue.message;
        }
        if (!isQuiet) setLegalErrors(next);
        return null;
      }

      if (!storefrontResult.success) {
        const next: Partial<Record<keyof StorefrontStepValues, string>> = {};
        for (const issue of storefrontResult.error.issues) {
          const field = issue.path[0];
          if (typeof field === 'string') next[field as keyof StorefrontStepValues] = issue.message;
        }
        if (!isQuiet) setStorefrontErrors(next);
        return null;
      }

      const body = {
        ...withoutUndefined(legalResult.data),
        ...withoutUndefined(storefrontResult.data),
      };

      if (application === null) {
        /*
         * Two calls, not one. `POST` is `getOrCreateDraft` and takes exactly the
         * NOT NULL columns, which is exactly what step 2 collects — so the create
         * body is `legalResult.data` untouched, with no partial merged in and no
         * cast to make the shapes meet. Whatever step 4 has so far follows as a
         * patch on the row that call just created.
         */
        const created = await save.mutateAsync({ kind: 'create', input: legalResult.data });

        const extras = withoutUndefined(storefrontResult.data);
        if (Object.keys(extras).length > 0) {
          await save.mutateAsync({ kind: 'update', id: created.id, input: extras });
        }

        draftStore.clear();
        return created.id;
      }

      await save.mutateAsync({ kind: 'update', id: application.id, input: body });

      // The server has the values now, so a local copy can only go stale.
      draftStore.clear();
      return application.id;
    },
    [application, draftStore, legal, save, storefront],
  );

  const startCertificate = useCallback(() => {
    setCertificateDraft({
      productName: '',
      starRating: String(OCOP_MIN_STARS),
      issuedDate: '',
      expiresAt: '',
      documentFileId: '',
    });
  }, []);

  const saveCertificate = useCallback(() => {
    if (certificateDraft === undefined) return;

    const errors: Partial<Record<keyof CertificateDraft, string>> = {};
    if (certificateDraft.productName.trim().length < 2) {
      errors.productName = t('certification.productNameRequired');
    }
    if (certificateDraft.issuedDate === '') errors.issuedDate = t('certification.dateRequired');
    if (certificateDraft.expiresAt === '') errors.expiresAt = t('certification.dateRequired');
    // The reviewer checks each product against its own decision (DR-0023).
    if (certificateDraft.documentFileId === '') {
      errors.documentFileId = t('certification.documentRequired');
    }
    if (
      certificateDraft.issuedDate !== '' &&
      certificateDraft.expiresAt !== '' &&
      certificateDraft.expiresAt <= certificateDraft.issuedDate
    ) {
      errors.expiresAt = t('certification.expiryAfterIssue');
    }

    if (Object.keys(errors).length > 0) {
      setCertificateErrors(errors);
      return;
    }

    addProduct.mutate(
      {
        productName: certificateDraft.productName,
        starRating: Number(certificateDraft.starRating),
        issuedDate: certificateDraft.issuedDate,
        expiresAt: certificateDraft.expiresAt,
        documentFileId: certificateDraft.documentFileId,
      },
      {
        onSuccess: () => {
          setCertificateDraft(undefined);
          setCertificateErrors({});
        },
      },
    );
  }, [addProduct, certificateDraft, t]);

  /**
   * What `submit` is still waiting on.
   *
   * Each entry's id is the DOM id of the control it names, so the dialog can
   * scroll to it and focus it — a list that only says what is wrong is a
   * treasure hunt across four steps.
   */
  const missingEntries = useCallback((): MissingEntry[] => {
    const missing: MissingEntry[] = [];

    if (!legalStepSchema.safeParse(legal).success) {
      missing.push({ id: 'legalName', label: t('legal.title') });
    }
    if ((application?.products.length ?? 0) === 0) {
      missing.push({ id: 'certification', label: t('certification.title') });
    }
    if (storefront.hotline === '') {
      missing.push({ id: 'hotline', label: t('storefront.hotline') });
    }
    if (storefront.bankAccountHolder === '') {
      missing.push({ id: 'bankAccountHolder', label: t('storefront.bankAccountHolder') });
    }

    return missing;
  }, [application?.products.length, legal, storefront, t]);

  /** Scroll **and** focus: scrolling alone abandons the keyboard user. */
  const focusMissing = useCallback((id: string) => {
    const element = document.getElementById(id);
    element?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    element?.focus();
  }, []);

  const hasHolderMismatch = useMemo(() => {
    if (storefront.bankAccountHolder === '' || application === null) return false;

    const holder = normalizeName(storefront.bankAccountHolder);
    return (
      holder !== normalizeName(application.legalName) &&
      holder !== normalizeName(application.legalRepName)
    );
  }, [application, storefront.bankAccountHolder]);

  return {
    legal,
    legalErrors,
    setLegalField,
    storefront,
    storefrontErrors,
    setStorefrontField,
    certificateDraft,
    certificateErrors,
    isSavingCertificate: addProduct.isPending,
    startCertificate,
    saveCertificate,
    cancelCertificate: () => {
      setCertificateDraft(undefined);
      setCertificateErrors({});
    },
    setCertificateField: (field: keyof CertificateDraft, value: string) => {
      setCertificateDraft((current) =>
        current === undefined ? current : { ...current, [field]: value },
      );
      setCertificateErrors((current) => ({ ...current, [field]: undefined }));
    },
    removeCertificate: (productId: string) => {
      deleteProduct.mutate(productId);
    },
    persist,
    missingEntries,
    focusMissing,
    hasHolderMismatch,
    lastUploadName,
    setLastUploadName,
    /*
     * Reference data for the storefront step. Provinces come from the public
     * catalogue endpoint the storefront already calls; the bank list is a
     * constant, because a bank's registered name is the string a transfer has
     * to be addressed to and not UI copy.
     */
    provinces: provinceOptions.options,
    isLoadingProvinces: provinceOptions.isPending,
    wards: wardOptions,
    legalWards: legalWardOptions,
    banks: bankOptions.options,
  };
}
