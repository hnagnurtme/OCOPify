import { useMutation, type UseMutationResult } from '@tanstack/react-query';

import { rawRequest, type ApiError } from '@/lib/http/client';

const REFUND_EVIDENCE_PRESIGNED_URL = '/api/v1/user-profile/refund-evidence/presigned-url';

export const EVIDENCE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const EVIDENCE_MAX_BYTES = 5 * 1024 * 1024;

function putToStorage(url: string, file: File): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('PUT', url, true);
    request.setRequestHeader('Content-Type', file.type);
    request.addEventListener('load', () => {
      if (request.status >= 200 && request.status < 300) resolve();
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

/**
 * One evidence photo to storage; resolves to its public `https://` URL.
 *
 * There is deliberately no data-URL fallback: the refund API accepts only
 * `https://` evidence, so a fallback would pass here and fail on submit.
 */
export function useUploadRefundEvidence(): UseMutationResult<string, ApiError | Error, File> {
  return useMutation<string, ApiError | Error, File>({
    mutationFn: async (file) => {
      const presigned = await rawRequest<{ uploadUrl: string; publicUrl: string }>(
        REFUND_EVIDENCE_PRESIGNED_URL,
        {
          method: 'POST',
          body: JSON.stringify({
            fileName: file.name,
            mimeType: file.type,
            fileSizeBytes: file.size,
          }),
        },
      );
      await putToStorage(presigned.uploadUrl, file);
      return presigned.publicUrl;
    },
  });
}
