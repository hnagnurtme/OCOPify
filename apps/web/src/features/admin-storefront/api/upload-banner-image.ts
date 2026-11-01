import { ADMIN_STOREFRONT_ENDPOINTS } from '@/features/admin-storefront/endpoints';
import { apiClient } from '@/lib/http/client';

/**
 * What `CreateMediaUploadSchema` accepts, stated once on this side so the
 * picker refuses the same files the server would (DR-0042 deviation #30: the
 * hint is generated from these, not copied from Figma's "PNG, JPG, GIF up to
 * 5MB", which promised a format the API rejects).
 */
export const BANNER_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const BANNER_IMAGE_MAX_BYTES = 10 * 1024 * 1024;

type BannerImageMimeType = (typeof BANNER_IMAGE_MIME_TYPES)[number];

/** Narrowed by a lookup, not by a cast (rule 12 §I.3). */
function acceptedMimeType(file: File): BannerImageMimeType | undefined {
  return BANNER_IMAGE_MIME_TYPES.find((candidate) => candidate === file.type);
}

/**
 * The three hops every upload in this repo makes
 * (`features/vendor-ops/api/upload-vendor-media.ts`):
 *
 * 1. ask `admin/media/uploads` for a signed PUT — `PUBLIC`, because a banner
 *    is shown to every visitor and `requirePublicImages` refuses anything else;
 * 2. send the bytes straight to the bucket. Deliberately not through
 *    `lib/http/client`: that would attach our bearer token and CSRF header to a
 *    third-party request and break the signature;
 * 3. confirm, which moves the asset `PENDING → PUBLISHED`.
 *
 * Returns the asset id the banner body references.
 */
export async function uploadBannerImage(file: File): Promise<string> {
  const mimeType = acceptedMimeType(file);
  // `ImageField` has already refused anything else; reaching here with another
  // type is a caller bug, not a file for the server to judge.
  if (mimeType === undefined) throw new Error(`Unsupported file type: ${file.type}`);

  const presigned = await apiClient.post(ADMIN_STOREFRONT_ENDPOINTS.MEDIA_UPLOADS, {
    fileName: file.name,
    mimeType,
    fileSizeBytes: file.size,
    visibility: 'PUBLIC',
  });

  await putToStorage(presigned.uploadUrl, file);

  await apiClient.post(
    ADMIN_STOREFRONT_ENDPOINTS.MEDIA_CONFIRMATION,
    {},
    {
      params: { id: presigned.asset.id },
    },
  );

  return presigned.asset.id;
}

/**
 * `XMLHttpRequest` rather than `fetch`, as in `upload-vendor-media.ts`: this
 * request goes to the bucket, not to our API, so it must not pass through
 * `lib/http` (which is the only sanctioned `fetch`) and must not carry our
 * headers.
 */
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
