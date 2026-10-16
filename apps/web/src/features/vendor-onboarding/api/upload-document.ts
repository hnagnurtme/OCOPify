import type { DocumentType } from '@repo/shared-types';

import { VENDOR_APPLICATION_ENDPOINTS } from '@/features/vendor-onboarding/endpoints';
import type { ApplicationDocument } from '@/features/vendor-onboarding/types';
import { apiClient } from '@/lib/http/client';

/**
 * The three-hop upload.
 *
 * 1. Ask the API for a presigned PUT.
 * 2. Send the bytes **straight to the bucket**. This hop deliberately does not
 *    go through `lib/http/client`: it is a request to R2 or MinIO, it must not
 *    carry our access token or CSRF header, and signing it with them would both
 *    leak the token to a third party and break the signature.
 * 3. Tell the API the object is there, so a row points at it.
 *
 * Failing at step 3 leaves the bytes in the bucket with nothing referencing
 * them. The only correct retry is step 3 alone with the same `storageKey`, which
 * is why `confirmUpload` is exported separately — re-uploading would orphan the
 * first copy as well.
 */

export interface UploadRequest {
  applicationId: string;
  documentType: DocumentType;
  file: File;
  /** 0–100. Reported from real `progress` events, not interpolated. */
  onProgress?: ((percent: number) => void) | undefined;
}

export interface PreparedUpload {
  storageKey: string;
  documentType: DocumentType;
  fileName: string;
  mimeType: AcceptedMimeType;
  fileSizeBytes: number;
}

const PERCENT = 100;

/**
 * What the API will sign for, taken from the contract so this list cannot drift
 * from the one the server enforces.
 *
 * Checked here rather than left to the 422: the applicant has already waited
 * for a presigned URL and an upload by then, and "file type not accepted"
 * arriving after a 40-second upload on a rural connection is a different
 * experience from arriving instantly.
 */
export const ACCEPTED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export type AcceptedMimeType = (typeof ACCEPTED_MIME_TYPES)[number];

/** `accept` for a file input, built from the same list. */
export const ACCEPT_ATTRIBUTE = ACCEPTED_MIME_TYPES.join(',');

/** The server's cap. The browser enforces it so a doomed upload never starts. */
export const MAX_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024;

export class UnsupportedFileTypeError extends Error {
  constructor(readonly received: string) {
    super(`Unsupported file type: ${received}`);
    this.name = 'UnsupportedFileTypeError';
  }
}

export class FileTooLargeError extends Error {
  constructor(readonly received: number) {
    super(`File too large: ${String(received)} bytes`);
    this.name = 'FileTooLargeError';
  }
}

function assertUploadable(file: File): AcceptedMimeType {
  if (file.size > MAX_DOCUMENT_SIZE_BYTES) throw new FileTooLargeError(file.size);

  const found = ACCEPTED_MIME_TYPES.find((type) => type === file.type);
  if (found === undefined) throw new UnsupportedFileTypeError(file.type);

  return found;
}

/** Hops 1 and 2. Returns what hop 3 needs, so a failed confirm can be retried. */
export async function putDocument({
  applicationId,
  documentType,
  file,
  onProgress,
}: UploadRequest): Promise<PreparedUpload> {
  const mimeType = assertUploadable(file);

  const presigned = await apiClient.post(
    VENDOR_APPLICATION_ENDPOINTS.PRESIGNED_URL,
    {
      documentType,
      fileName: file.name,
      mimeType,
      fileSizeBytes: file.size,
    },
    { params: { id: applicationId } },
  );

  await putToStorage(presigned.uploadUrl, file, onProgress);

  return {
    storageKey: presigned.storageKey,
    documentType,
    fileName: file.name,
    mimeType,
    fileSizeBytes: file.size,
  };
}

/** Hop 3. Safe to call again with the same `storageKey` after a failure. */
export async function confirmUpload(
  applicationId: string,
  prepared: PreparedUpload,
): Promise<ApplicationDocument> {
  return apiClient.post(VENDOR_APPLICATION_ENDPOINTS.CONFIRM_DOCUMENT, prepared, {
    params: { id: applicationId },
  });
}

/**
 * `XMLHttpRequest`, not `fetch`.
 *
 * `fetch` has no upload progress event — a `ReadableStream` request body is
 * still not supported where it matters, and without progress a 8 MB photo of a
 * business licence over a rural connection looks like a frozen page. The
 * applicant then taps again, and the second upload orphans the first.
 */
function putToStorage(
  url: string,
  file: File,
  onProgress: ((percent: number) => void) | undefined,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('PUT', url, true);
    request.setRequestHeader('Content-Type', file.type);

    if (onProgress !== undefined) {
      request.upload.addEventListener('progress', (event) => {
        // `lengthComputable` is false for a chunked body; reporting 0% forever
        // is worse than reporting nothing, so the bar stays indeterminate.
        if (event.lengthComputable) {
          onProgress(Math.round((event.loaded / event.total) * PERCENT));
        }
      });
    }

    request.addEventListener('load', () => {
      const isOk = request.status >= 200 && request.status < 300;
      // The storage error body is XML and not ours to parse; the status is the
      // only part worth surfacing.
      if (isOk) resolve();
      else reject(new Error(`Storage refused the upload (${String(request.status)})`));
    });

    request.addEventListener('error', () => {
      reject(new Error('Network error while uploading'));
    });

    request.addEventListener('abort', () => {
      reject(new Error('Upload aborted'));
    });

    request.send(file);
  });
}
