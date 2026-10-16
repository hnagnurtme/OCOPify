import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';

import type { DocumentType } from '@repo/shared-types';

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
  upload: (file: File, documentType: DocumentType) => Promise<void>;
  /** Repeats hop 3 with the same `storageKey`; never re-uploads the bytes. */
  retry: () => Promise<void>;
  reset: () => void;
}

export function useUploadDocument(applicationId: string | undefined): UseUploadDocumentResult {
  const queryClient = useQueryClient();
  const [state, setState] = useState<UploadState>(IDLE);

  const runConfirm = useCallback(
    async (prepared: PreparedUpload) => {
      if (applicationId === undefined) return;

      setState({ status: 'confirming', percent: 100, prepared });

      try {
        await confirmUpload(applicationId, prepared);
        setState({ status: 'done', percent: 100 });
        // The application carries its documents, so the list refreshes itself.
        await queryClient.invalidateQueries({ queryKey: vendorApplicationKeys.mine() });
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
      }
    },
    [applicationId, queryClient],
  );

  const upload = useCallback(
    async (file: File, documentType: DocumentType) => {
      if (applicationId === undefined) return;

      setState({ status: 'uploading', percent: 0 });

      let prepared: PreparedUpload;
      try {
        prepared = await putDocument({
          applicationId,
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
        return;
      }

      await runConfirm(prepared);
    },
    [applicationId, runConfirm],
  );

  const retry = useCallback(async () => {
    if (state.prepared !== undefined) {
      await runConfirm(state.prepared);
    }
  }, [runConfirm, state.prepared]);

  const reset = useCallback(() => {
    setState(IDLE);
  }, []);

  return { state, upload, retry, reset };
}
