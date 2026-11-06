import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { VENDOR_APPLICATION_STEPS, type DocumentType } from '@repo/shared-types';

import {
  destinationFor,
  isEditable,
  VENDOR_APPLY_STATUS_PATH,
} from '@/entities/vendor-application';
import {
  useMyApplication,
  useSaveApplication,
  useSubmitApplication,
  useUploadDocument,
} from '@/features/vendor-onboarding/api';
import { CertificationStep } from '@/features/vendor-onboarding/components/certification-step';
import type { LocalFile, LocalFiles } from '@/features/vendor-onboarding/components/document-slot';
import { LegalStep } from '@/features/vendor-onboarding/components/legal-step';
import { StorefrontStep } from '@/features/vendor-onboarding/components/storefront-step';
import { WizardProgress } from '@/features/vendor-onboarding/components/wizard-progress';
import { useWizardStep } from '@/features/vendor-onboarding/hooks/use-wizard-step';
import { LEGAL_STEP_FIELDS } from '@/features/vendor-onboarding/schemas/wizard.schema';
import type { VendorApplication } from '@/features/vendor-onboarding/types';
import { useWizardAppBarSlot } from '@/features/vendor-onboarding/wizard-outlet';
import { ApiError } from '@/lib/http/client';
import {
  Alert,
  Button,
  Card,
  Dialog,
  ErrorState,
  MissingList,
  PageLoader,
  stepPanelId,
  StepRail,
  UploadProgress,
  useToast,
} from '@/shared/ui';

import { useApplyForm, type PersistOptions } from './use-apply-form';

/**
 * The four-step onboarding wizard.
 *
 * It renders from the application the server returned, never from wizard-local
 * state alone: the row carries the status, and the status decides whether this
 * is a form, a read-only view, or a redirect somewhere else entirely.
 */
type PendingUploads = Partial<Record<DocumentType, File>>;

export function VendorApplyPage() {
  const { t } = useTranslation('vendorOnboarding');
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { step, hasExplicitStep, isFirst, isLast, goToStep, goNext, goBack } = useWizardStep();

  const { data: application, isPending, isError, refetch } = useMyApplication();
  const save = useSaveApplication();
  const submit = useSubmitApplication(application?.id);
  const upload = useUploadDocument(application?.id);

  const form = useApplyForm(application ?? null);
  const [isConfirmOpen, setConfirmOpen] = useState(false);
  /*
   * Files picked before the applicant has a draft. A document hangs off an
   * application row, so it cannot go to the server yet — but picking a file
   * must not depend on having filled the form: the slot shows it as chosen,
   * and it goes up the moment a draft exists.
   */
  const pendingUploads = useRef<PendingUploads>({});
  // Uploads run one after another: the progress bar and retry follow one file.
  const uploadChain = useRef<Promise<unknown>>(Promise.resolve());
  // What each slot shows for a file picked here: its name, a preview, and
  // whether it is still waiting for a draft.
  const [localFiles, setLocalFiles] = useState<LocalFiles>({});
  const [certificateFile, setCertificateFile] = useState<LocalFile | undefined>(undefined);
  // A new certificate starts with an empty decision slot.
  const isDraftingCertificate = form.certificateDraft !== undefined;
  useEffect(() => {
    if (!isDraftingCertificate) setCertificateFile(undefined);
  }, [isDraftingCertificate]);
  const previewUrls = useRef(new Set<string>());

  // Object URLs hold the file in memory until revoked.
  useEffect(() => {
    const urls = previewUrls.current;
    return () => {
      for (const url of urls) URL.revokeObjectURL(url);
    };
  }, []);
  const applicationId = application?.id;

  /** Queues one file behind the uploads already running. */
  const enqueueUpload = useCallback(
    (file: File, documentType: DocumentType, id: string) => {
      const run = uploadChain.current.then(async () => {
        form.setLastUploadName(file.name);
        setLocalFiles((current) => {
          const entry = current[documentType];
          return entry === undefined
            ? current
            : { ...current, [documentType]: { ...entry, isPending: false } };
        });
        return upload.upload(file, documentType, id);
      });
      uploadChain.current = run.catch(() => undefined);
      return run;
    },
    [form, upload],
  );

  /**
   * Saves the form, then sends every file that was waiting for a draft, and
   * resolves only when they are all up. Every path that moves on — next step,
   * save, submit — goes through here, so a picked file is never left behind
   * by navigating away or submitting before it arrived.
   */
  const persistAndFlush = useCallback(
    async (options?: PersistOptions) => {
      try {
        const id = await form.persist(options);
        if (id === null) {
          // Validation failed. The field errors are on the step that owns
          // them; say so here too, or the button looks dead.
          if (options?.isQuiet !== true) {
            const invalid = form.invalidFields();
            /*
             * Legal errors live on step 2. Someone past it — step 3 reached
             * without a saved draft — would see a toast about red fields
             * that are not on screen, so go back to where they are.
             */
            const isLegal = invalid.some((field) => LEGAL_STEP_FIELDS.includes(field));
            if (isLegal && step !== 2) goToStep(2);
            showToast({
              type: 'error',
              message: `${t('wizard.saveBlocked')} (${invalid.join(', ')})`,
            });
          }
          return null;
        }

        const waiting = Object.entries(pendingUploads.current) as [DocumentType, File][];
        pendingUploads.current = {};
        for (const [documentType, file] of waiting) void enqueueUpload(file, documentType, id);
        await uploadChain.current;
        return id;
      } catch (error) {
        // A refused save used to vanish into an unhandled rejection.
        if (options?.isQuiet !== true) {
          showToast({
            type: 'error',
            message:
              error instanceof ApiError
                ? (error.details?.detail ?? t('wizard.saveFailed'))
                : t('wizard.saveFailed'),
          });
        }
        return null;
      }
    },
    [enqueueUpload, form, goToStep, showToast, step, t],
  );
  const appBarSlot = useWizardAppBarSlot();

  /*
   * A submitted or decided application does not belong in a form. The
   * redirect lives here rather than in the router because only the fetched row
   * knows the status, and `destinationFor` is the single place that maps one to
   * the other.
   */
  useEffect(() => {
    if (application === undefined || application === null) return;

    const destination = destinationFor({
      status: application.status,
      requestedFields: application.requestedChanges?.fields,
    });

    if (isEditable(application.status)) {
      /*
       * Editable rows normally stay put — except a `NEED_INFO` row opened
       * without a step. `destinationFor` knows which step holds the first
       * field the reviewer flagged, and sending somebody to the default step
       * instead leaves them hunting for an unmarked field across four of them.
       * An explicit `?step=` always wins: it is how the email links, and how a
       * reload keeps its place.
       */
      if (application.status !== 'NEED_INFO' || hasExplicitStep) return;
      void navigate(destination.path, { replace: true });
      return;
    }

    void navigate(destination.path, { replace: destination.replace });
  }, [application, hasExplicitStep, navigate]);

  const flaggedFields = useMemo(
    () => application?.requestedChanges?.fields ?? [],
    [application?.requestedChanges?.fields],
  );

  if (isPending) return <PageLoader />;
  if (isError) {
    return (
      <ErrorState
        title={t('wizard.loadFailed')}
        action={
          <Button
            onClick={() => {
              void refetch();
            }}
          >
            {t('wizard.retry')}
          </Button>
        }
      />
    );
  }

  const isReadOnly = application !== null && !isEditable(application.status);

  /*
   * With a draft, the file goes straight up. Without one it waits in
   * `pendingUploads`, and a quiet save is tried: if step 2 already has what a
   * draft needs, the draft is made and the effect above sends the file. If not,
   * nothing turns red — the file waits for the next save.
   */
  const handleUpload = (file: File, documentType: DocumentType) => {
    const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined;
    if (previewUrl !== undefined) previewUrls.current.add(previewUrl);
    setLocalFiles((current) => {
      const replaced = current[documentType]?.previewUrl;
      if (replaced !== undefined) {
        URL.revokeObjectURL(replaced);
        previewUrls.current.delete(replaced);
      }
      return {
        ...current,
        [documentType]: { name: file.name, previewUrl, isPending: applicationId === undefined },
      };
    });

    if (applicationId !== undefined) {
      void enqueueUpload(file, documentType, applicationId);
      return;
    }

    // No draft yet: the file waits, and a quiet save is tried now. If step 2
    // is not complete it stays queued and goes up with the next save.
    pendingUploads.current = { ...pendingUploads.current, [documentType]: file };
    void persistAndFlush({ isQuiet: true });
  };

  /*
   * The decision scan of the certificate being typed. It goes up at once — a
   * certificate is a server row, so by step 3 the draft exists — and the id the
   * server gives back is what the certificate links to on save (DR-0023).
   */
  const handleDecisionUpload = (file: File) => {
    const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined;
    if (previewUrl !== undefined) previewUrls.current.add(previewUrl);
    setCertificateFile({ name: file.name, previewUrl, isPending: false });
    form.setCertificateField('documentFileId', '');
    form.setLastUploadName(file.name);

    void (async () => {
      const id = applicationId ?? (await persistAndFlush({ isQuiet: true })) ?? undefined;
      if (id === undefined) return;
      const document = await enqueueUpload(file, 'OCOP_CERTIFICATE', id);
      if (document !== undefined) form.setCertificateField('documentFileId', document.id);
    })();
  };

  const handleSubmit = () => {
    const missing = form.missingEntries();
    if (missing.length > 0) {
      setConfirmOpen(true);
      return;
    }

    /*
     * Save first: step 4 is the last step, so nothing has written its fields
     * yet — "Tiếp tục" is what persists a step, and there is no next one. A
     * submit without this left the brand, pickup address and bank account blank
     * on the server, and the reviewer saw an empty storefront section. `null`
     * means a field failed validation, and its error is already on screen.
     */
    void persistAndFlush({ isStorefrontStrict: true }).then((savedId) => {
      if (savedId === null) return;
      submit.mutate(undefined, {
        onSuccess: () => {
          void navigate(VENDOR_APPLY_STATUS_PATH, { replace: true });
        },
      });
    });
  };

  const backButton = (
    <Button variant="outline" size="lg" disabled={isFirst} onClick={goBack}>
      {t('wizard.back')}
    </Button>
  );

  const saveDraftButton = (size: 'sm' | 'lg') => (
    <Button
      variant={size === 'sm' ? 'ghost' : 'outline'}
      size={size}
      isLoading={save.isPending}
      onClick={() => {
        void persistAndFlush();
      }}
    >
      {t('wizard.saveDraft')}
    </Button>
  );

  const nextButton = isLast ? (
    <Button size="lg" className="flex-1" isLoading={submit.isPending} onClick={handleSubmit}>
      {t('wizard.submit')}
    </Button>
  ) : (
    <Button
      size="lg"
      className="flex-1"
      isLoading={save.isPending}
      onClick={() => {
        void persistAndFlush().then((id) => {
          if (id !== null) goNext();
        });
      }}
    >
      {t('wizard.next')}
    </Button>
  );

  return (
    // Room under the last field for the bar fixed to the foot of a phone.
    <div className="pb-24 sm:pb-12">
      <WizardProgress step={step} className="mb-6 sm:hidden" />

      <StepRail
        label={t('wizard.steps.account')}
        className="mb-8 hidden sm:flex"
        selectedId={String(step)}
        entries={VENDOR_APPLICATION_STEPS.map((entry) => ({
          id: String(entry.step),
          label: t(`wizard.steps.${entry.key}`),
          state: entry.step < step ? 'done' : entry.step === step ? 'current' : 'pending',
          // The account step is done before the wizard opens and has no panel.
          isDisabled: entry.step === 1,
        }))}
        onSelect={(id) => {
          // Backwards only: jumping ahead would skip the save that creates the
          // row the later steps patch.
          const target = Number(id);
          if (target < step) goToStep(target as (typeof VENDOR_APPLICATION_STEPS)[number]['step']);
        }}
      />

      {application?.status === 'NEED_INFO' && application.needInfoMessage !== null ? (
        <Alert tone="warning" className="mb-6">
          {/* The heading and the reviewer's words, so the message is read as an
              instruction rather than as a status label. */}
          <strong className="block">{t('wizard.needInfoTitle')}</strong>
          {application.needInfoMessage}
        </Alert>
      ) : null}

      {isReadOnly ? (
        <Alert tone="info" className="mb-6">
          {t('wizard.readOnly')}
        </Alert>
      ) : null}

      {/*
        A refused submit has to say why. The state machine rejects a second
        submit — `SUBMITTED` does not transition to `SUBMITTED` — and without
        this the applicant clicks a button that appears to do nothing while
        their hồ sơ is already in the queue. The server's `detail` is shown when
        it sends one, because it is written for the applicant; the generic line
        is for a network failure, which has no `detail`.
      */}
      {submit.isError ? (
        <Alert tone="danger" className="mb-6">
          {submit.error.details?.detail ?? t('wizard.submitFailed')}
        </Alert>
      ) : null}

      {upload.state.status !== 'idle' ? (
        <UploadProgress
          className="mb-6"
          fileName={form.lastUploadName}
          status={upload.state.status}
          percent={upload.state.percent}
          errorMessage={
            upload.state.error === undefined
              ? undefined
              : // No draft on the server yet: the legal step has to be complete
                // before a file has anywhere to go, and saying so beats a retry
                // that cannot work.
                upload.state.error === 'no-application'
                ? t('upload.needDraft')
                : t('upload.failed')
          }
          retryLabel={t('upload.retry')}
          removeLabel={t('upload.remove')}
          progressLabel={t('upload.progress')}
          onRetry={() => {
            void upload.retry();
          }}
          onRemove={upload.reset}
        />
      ) : null}

      {/*
        One surface per step (Figma 222:8986). Fields laid straight on the page
        background left the step with no edge, so a long form read as the whole
        page rather than as the one thing being filled in.
      */}
      {/* On a phone the step sits straight on the page (Figma 661:46540): a
          card inside a 390px screen spends 32px of every row on its own edge. */}
      <Card
        id={stepPanelId(String(step))}
        role="tabpanel"
        className="max-sm:border-0 max-sm:bg-transparent max-sm:p-0 max-sm:shadow-none sm:p-8"
      >
        {step === 2 ? (
          <LegalStep
            values={form.legal}
            provinces={form.provinces}
            isLoadingProvinces={form.isLoadingProvinces}
            wards={form.legalWards}
            errors={form.legalErrors}
            isReadOnly={isReadOnly}
            flaggedFields={flaggedFields}
            application={application}
            onChange={form.setLegalField}
            localFiles={localFiles}
            onUpload={handleUpload}
          />
        ) : null}

        {step === 3 ? (
          <CertificationStep
            products={application?.products ?? []}
            draft={form.certificateDraft}
            draftErrors={form.certificateErrors}
            isReadOnly={isReadOnly}
            isSaving={form.isSavingCertificate}
            onDraftChange={form.setCertificateField}
            onStartDraft={form.startCertificate}
            onSaveDraft={form.saveCertificate}
            onCancelDraft={form.cancelCertificate}
            onRemove={form.removeCertificate}
            documents={application?.documents ?? []}
            draftFile={certificateFile}
            onUploadDecision={handleDecisionUpload}
          />
        ) : null}

        {step === 4 ? (
          <StorefrontStep
            values={form.storefront}
            errors={form.storefrontErrors}
            isReadOnly={isReadOnly}
            application={application}
            provinces={form.provinces}
            isLoadingProvinces={form.isLoadingProvinces}
            wards={form.wards}
            banks={form.banks}
            hasHolderMismatch={form.hasHolderMismatch}
            onChange={form.setStorefrontField}
            localFiles={localFiles}
            onUpload={handleUpload}
          />
        ) : null}

        {/*
          Wide screens: the actions close the card, under the last field, as
          Figma 222:9345 draws them. A bar stuck to the window covered the
          fields in the middle of step 2 and 4 (DR-0021).
        */}
        {isReadOnly ? null : (
          <div className="mt-8 hidden items-center gap-3 sm:flex">
            {backButton}
            {saveDraftButton('lg')}
            {nextButton}
          </div>
        )}
      </Card>

      {/*
        Phones: Back and Next in a bar held to the foot of the screen (Figma
        661:46540). Step 4 is 1632px tall there, and a Submit at the end of it
        is a Submit nobody reaches. "Lưu nháp" goes up to the app bar.
      */}
      {isReadOnly ? null : (
        <div className="border-border bg-card shadow-floating fixed inset-x-0 bottom-0 z-10 flex gap-3 border-t p-4 sm:hidden">
          {backButton}
          {nextButton}
        </div>
      )}

      {isReadOnly || appBarSlot === null ? null : createPortal(saveDraftButton('sm'), appBarSlot)}

      {/*
        Not a toast. A generic "please complete the form" leaves the applicant
        scanning four steps; each entry here is a link that scrolls to and
        focuses the control it names.
      */}
      {isConfirmOpen ? (
        <Dialog
          title={t('wizard.missingTitle', { count: form.missingEntries().length })}
          closeLabel={t('wizard.close')}
          onClose={() => {
            setConfirmOpen(false);
          }}
        >
          <MissingList
            title={t('wizard.missingHint')}
            entries={form.missingEntries()}
            onSelect={(id) => {
              setConfirmOpen(false);
              form.focusMissing(id);
            }}
          />
        </Dialog>
      ) : null}
    </div>
  );
}

export type { VendorApplication };
