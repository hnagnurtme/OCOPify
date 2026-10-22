import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';

import type { DocumentType } from '@repo/shared-types';

import type { ApplicationDocument } from '@/features/vendor-onboarding/types';
import type { UploadStatus } from '@/shared/ui';

import { vendorApplicationKeys } from './keys';
import { confirmUpload, putDocument, type PreparedUpload } from './upload-document';

interface UploadState {
  status: UploadStatus;
  percent: number;
  error?: string | undefined;
  /** Kept after a failed confirm, so the retry is hop 3 alone. */
  prepared?: PreparedUpload | undefined;
}

const IDLE: UploadState = { status: 'idle', percent: 0 };

/**
 * One document's upload, as three hops with a state the UI can name.
 *
 * Not a `useMutation`: the middle hop reports progress and the third is
 * retryable on its own, neither of which a single mutation models — and a
 * retry that re-ran all three would orphan the bytes the first attempt already
 * put in the bucket.
 */
export interface UseUploadDocumentResult {
  state: UploadState;
  /**
   * `applicationId` overrides the hook's own, for the first upload of an
   * applicant who had no draft: the page creates one, and the id it gets back
   * is not in this hook's closure until the next render.
   */
  upload: (
    file: File,
    documentType: DocumentType,
    applicationId?: string,
  ) => Promise<ApplicationDocument | undefined>;
  /** Repeats hop 3 with the same `storageKey`; never re-uploads the bytes. */
  retry: () => Promise<void>;
  reset: () => void;
}

export function useUploadDocument(applicationId: string | undefined): UseUploadDocumentResult {
  const queryClient = useQueryClient();
  const [state, setState] = useState<UploadState>(IDLE);
  // The id the last upload went to, so `retry` confirms against the same row.
  const lastIdRef = useRef<string | undefined>(applicationId);

  const runConfirm = useCallback(
    async (prepared: PreparedUpload, id: string): Promise<ApplicationDocument | undefined> => {
      setState({ status: 'confirming', percent: 100, prepared });

      try {
        const document = await confirmUpload(id, prepared);
        setState({ status: 'done', percent: 100 });
        // The application carries its documents, so the list refreshes itself.
        await queryClient.invalidateQueries({ queryKey: vendorApplicationKeys.mine() });
        // The row, for a caller that links it — an OCOP certificate (DR-0023).
        return document;
      } catch (error) {
        /*
         * The bytes are in the bucket; only the row is missing. `prepared` is
         * kept so `retry` repeats this hop with the same `storageKey` instead
         * of uploading a second copy.
         */
        setState({
          status: 'error',
          percent: 100,
          prepared,
          error: error instanceof Error ? error.message : 'confirm-failed',
        });
        return undefined;
      }
    },
    [queryClient],
  );

  const upload = useCallback(
    async (file: File, documentType: DocumentType, override?: string) => {
      const id = override ?? applicationId;
      // The page creates a draft before calling with no id; reaching here
      // without one is a bug, and saying so beats a click that does nothing.
      if (id === undefined) {
        setState({ status: 'error', percent: 0, error: 'no-application' });
        return undefined;
      }
      lastIdRef.current = id;

      setState({ status: 'uploading', percent: 0 });

      let prepared: PreparedUpload;
      try {
        prepared = await putDocument({
          applicationId: id,
          documentType,
          file,
          onProgress: (percent) => {
            setState((current) => ({ ...current, percent }));
          },
        });
      } catch (error) {
        setState({
          status: 'error',
          percent: 0,
          error: error instanceof Error ? error.message : 'upload-failed',
        });
        return undefined;
      }

      return runConfirm(prepared, id);
    },
    [applicationId, runConfirm],
  );

  const retry = useCallback(async () => {
    const id = lastIdRef.current ?? applicationId;
    if (state.prepared !== undefined && id !== undefined) {
      await runConfirm(state.prepared, id);
    }
  }, [applicationId, runConfirm, state.prepared]);

  const reset = useCallback(() => {
    setState(IDLE);
  }, []);

  return { state, upload, retry, reset };
}
