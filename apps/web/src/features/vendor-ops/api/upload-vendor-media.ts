import { VENDOR_OPS_ENDPOINTS } from '@/features/vendor-ops/endpoints';
import { toMediaAsset } from '@/features/vendor-ops/normalize';
import type { VendorMediaAsset, VendorMediaPurpose } from '@/features/vendor-ops/types';
import { apiClient } from '@/lib/http/client';

/**
 * The same three hops the onboarding wizard uses
 * (`features/vendor-onboarding/api/upload-document.ts`):
 *
 * 1. ask the API for a signed PUT,
 * 2. send the bytes straight to the bucket — deliberately *not* through
 *    `lib/http/client`, which would attach our access token and CSRF header to
 *    a third-party request and break the signature,
 * 3. tell the API the object arrived.
 *
 * The client never says where the file goes or who may read it: it sends a
 * `purpose`, and the server maps that to a bucket, a visibility and a status
 * (DR-0025 Q27).
 */

export const IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const DOCUMENT_MIME_TYPES = [...IMAGE_MIME_TYPES, 'application/pdf'] as const;

/** DR-0001, unchanged: one limit, stated in one place on each side. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export type UploadRejection = 'too-large' | 'wrong-type';

/**
 * Checked before the request, so a doomed upload never starts — on a rural
 * connection "sai định dạng" after a 40-second upload is a different
 * experience from the same words straight away.
 */
export function rejectionFor(file: File, purpose: VendorMediaPurpose): UploadRejection | null {
  if (file.size > MAX_UPLOAD_BYTES) return 'too-large';

  const accepted: readonly string[] =
    purpose === 'CERTIFICATION_DOCUMENT' ? DOCUMENT_MIME_TYPES : IMAGE_MIME_TYPES;

  return accepted.includes(file.type) ? null : 'wrong-type';
}

export type AcceptedMimeType = (typeof DOCUMENT_MIME_TYPES)[number];

/** Narrowed by a lookup, not by a cast (rule 12 §I.3). */
function acceptedMimeType(file: File): AcceptedMimeType | undefined {
  return DOCUMENT_MIME_TYPES.find((candidate) => candidate === file.type);
}

export async function uploadVendorMedia(
  file: File,
  purpose: VendorMediaPurpose,
  onProgress?: (percent: number) => void,
): Promise<VendorMediaAsset> {
  const mimeType = acceptedMimeType(file);
  // `rejectionFor` has already said no to anything else; reaching here with an
  // unknown type is a bug in the caller, not a file the server should judge.
  if (mimeType === undefined) throw new Error(`Unsupported file type: ${file.type}`);

  const presigned = await apiClient.post(VENDOR_OPS_ENDPOINTS.MEDIA_UPLOADS, {
    purpose,
    fileName: file.name,
    mimeType,
    fileSizeBytes: file.size,
  });

  await putToStorage(presigned.uploadUrl, file, onProgress);

  return toMediaAsset(
    await apiClient.post(VENDOR_OPS_ENDPOINTS.MEDIA_CONFIRMATION, undefined, {
      params: { id: presigned.asset.id },
    }),
  );
}

const PERCENT = 100;

/**
 * `XMLHttpRequest`, not `fetch`: `fetch` still has no upload progress event,
 * and an 8 MB scan uploading with no feedback looks like a frozen page — the
 * shop taps again, and the second upload orphans the first.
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
        if (event.lengthComputable) {
          onProgress(Math.round((event.loaded / event.total) * PERCENT));
        }
      });
    }

    request.addEventListener('load', () => {
      if (request.status >= 200 && request.status < 300) resolve();
      // The storage error body is XML and not ours to parse; the status is the
      // only part worth surfacing.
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
