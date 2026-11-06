import { useRef, useState } from 'react';

import {
  useAttachProductImage,
  useDeclareProductCertification,
} from '@/features/vendor-catalog/api/use-product-media-mutations';
import {
  BLANK_CERTIFICATION_DRAFT,
  MAX_ALBUM_IMAGES,
  certificationDraftState,
  moveToFront,
  toDeclareBody,
  type CertificationDraft,
  type MediaFailure,
  type QueuedImage,
} from '@/features/vendor-catalog/media-queue';
import { uploadVendorMedia } from '@/features/vendor-ops';

export interface MediaQueue {
  images: QueuedImage[];
  addImages: (files: readonly File[]) => void;
  removeImage: (key: string) => void;
  makeCover: (key: string) => void;
  certification: CertificationDraft;
  changeCertification: (patch: Partial<CertificationDraft>) => void;
  /** Set by the form when the draft is half filled; cleared on the next edit. */
  hasCertificationGap: boolean;
  setCertificationGap: (value: boolean) => void;
  /** `true` while the queue is being sent after the product was created. */
  isSending: boolean;
  /**
   * Uploads the queued photos in the order they were added, then the
   * certificate. Each item is tried on its own, so one refused file does not
   * strand the ones behind it; what did not go up is returned by name.
   */
  send: (productId: string) => Promise<MediaFailure[]>;
}

/**
 * The photos and the certificate of a product that does not exist yet.
 *
 * DR-0055 §2: creating a draft just to have an id leaves a stray product for
 * every page opened and abandoned, so the files stay here and go up only after
 * `POST vendor/products` has answered.
 */
export function useMediaQueue(): MediaQueue {
  const nextKey = useRef(0);
  const [images, setImages] = useState<QueuedImage[]>([]);
  const [certification, setCertification] = useState<CertificationDraft>(BLANK_CERTIFICATION_DRAFT);
  const [hasCertificationGap, setCertificationGap] = useState(false);
  const [isSending, setSending] = useState(false);

  const attach = useAttachProductImage();
  const declare = useDeclareProductCertification();

  return {
    images,
    addImages: (files) => {
      setImages((current) => {
        const room = Math.max(0, MAX_ALBUM_IMAGES - current.length);
        const added = files.slice(0, room).map((file) => {
          nextKey.current += 1;
          return { key: `queued-${String(nextKey.current)}`, file };
        });
        return [...current, ...added];
      });
    },
    removeImage: (key) => {
      setImages((current) => current.filter((entry) => entry.key !== key));
    },
    makeCover: (key) => {
      setImages((current) =>
        moveToFront(
          current,
          current.findIndex((entry) => entry.key === key),
        ),
      );
    },
    certification,
    changeCertification: (patch) => {
      setCertification((current) => ({ ...current, ...patch }));
      setCertificationGap(false);
    },
    hasCertificationGap,
    setCertificationGap,
    isSending,
    send: async (productId) => {
      const failures: MediaFailure[] = [];
      setSending(true);

      try {
        for (const entry of images) {
          try {
            const asset = await uploadVendorMedia(entry.file, 'PRODUCT_IMAGE');
            await attach.mutateAsync({ productId, body: { assetId: asset.id } });
          } catch {
            failures.push({ kind: 'image', name: entry.file.name });
          }
        }

        const file = certification.file;
        if (certificationDraftState(certification) === 'complete' && file !== null) {
          try {
            const asset = await uploadVendorMedia(file, 'CERTIFICATION_DOCUMENT');
            await declare.mutateAsync({
              productId,
              body: toDeclareBody(certification, asset.id),
            });
          } catch {
            failures.push({ kind: 'certification', name: file.name });
          }
        }
      } finally {
        setSending(false);
      }

      return failures;
    },
  };
}
