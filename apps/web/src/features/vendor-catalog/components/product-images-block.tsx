import { ImagePlus, Star, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  useAttachProductImage,
  useRemoveProductImage,
  useReorderProductImages,
} from '@/features/vendor-catalog/api/use-product-media-mutations';
import { MediaThumb } from '@/features/vendor-catalog/components/media-thumb';
import type { MediaQueue } from '@/features/vendor-catalog/hooks/use-media-queue';
import { MAX_ALBUM_IMAGES, moveToFront } from '@/features/vendor-catalog/media-queue';
import type { ImageReviewStatus, VendorProductImage } from '@/features/vendor-catalog/types';
import { IMAGE_MIME_TYPES, rejectionFor, uploadVendorMedia } from '@/features/vendor-ops';
import { ConfirmActionButton, OpsStatusBadge } from '@/shared/components';
import {
  Alert,
  Button,
  FileInput,
  IconButton,
  Stack,
  UploadProgress,
  type BadgeTone,
} from '@/shared/ui';

const STATUS_TONE: Record<ImageReviewStatus, BadgeTone> = {
  PENDING: 'warning',
  VERIFIED: 'success',
  PUBLISHED: 'success',
  REJECTED: 'danger',
};

export interface ProductImagesBlockProps {
  /** `undefined` on the create page: the photos wait in `queue`. */
  productId: string | undefined;
  images: readonly VendorProductImage[];
  queue: MediaQueue;
  /** The detail screen: the album is shown with its labels, nothing to press. */
  isReadOnly: boolean;
}

interface Tile {
  key: string;
  source: string | File | null;
  alt: string;
  status: ImageReviewStatus | 'QUEUED' | null;
  onMakeCover: () => void;
  onRemove: () => void;
}

/**
 * The album of the product form (DR-0055 §2, §4).
 *
 * Two sources behind one grid. On the edit page a photo goes up the moment it
 * is chosen and arrives `PENDING`; on the create page it stays here as a file
 * until the product has an id. Either way it is the platform that decides when
 * a photo reaches the storefront, which is why every tile carries its state.
 */
export function ProductImagesBlock({
  productId,
  images,
  queue,
  isReadOnly,
}: ProductImagesBlockProps) {
  const { t } = useTranslation('vendorCatalog');
  const inputRef = useRef<HTMLInputElement>(null);

  const attach = useAttachProductImage();
  const remove = useRemoveProductImage();
  const reorder = useReorderProductImages();

  const [upload, setUpload] = useState<{ name: string; percent: number } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const isEditing = productId !== undefined;
  const count = isEditing ? images.length : queue.images.length;
  const isFull = count >= MAX_ALBUM_IMAGES;
  const isBusy = upload !== null || remove.isPending || reorder.isPending;

  async function uploadOne(id: string, file: File): Promise<boolean> {
    setUpload({ name: file.name, percent: 0 });
    try {
      const asset = await uploadVendorMedia(file, 'PRODUCT_IMAGE', (percent) => {
        setUpload({ name: file.name, percent });
      });
      await attach.mutateAsync({ productId: id, body: { assetId: asset.id } });
      return true;
    } catch {
      setProblem(t('images.errors.uploadFailed', { name: file.name }));
      return false;
    } finally {
      setUpload(null);
    }
  }

  async function onPick(files: readonly File[]): Promise<void> {
    setProblem(null);

    const accepted: File[] = [];
    for (const file of files) {
      const rejection = rejectionFor(file, 'PRODUCT_IMAGE');
      if (rejection === null) {
        accepted.push(file);
      } else {
        setProblem(
          rejection === 'too-large'
            ? t('images.errors.tooLarge', { name: file.name })
            : t('images.errors.wrongType', { name: file.name }),
        );
      }
    }
    if (accepted.length === 0) return;

    if (productId === undefined) {
      queue.addImages(accepted);
      return;
    }

    const room = Math.max(0, MAX_ALBUM_IMAGES - images.length);
    for (const file of accepted.slice(0, room)) {
      // One at a time: the order they were chosen in is the order they land in,
      // and a refused file stops the line instead of racing the next one.
      if (!(await uploadOne(productId, file))) break;
    }
  }

  const tiles: Tile[] =
    productId === undefined
      ? queue.images.map((entry) => ({
          key: entry.key,
          source: entry.file,
          alt: entry.file.name,
          status: 'QUEUED',
          onMakeCover: () => {
            queue.makeCover(entry.key);
          },
          onRemove: () => {
            queue.removeImage(entry.key);
          },
        }))
      : images.map((image, index) => ({
          key: image.id,
          source: image.image?.url ?? null,
          alt: image.altText ?? image.image?.altText ?? '',
          status: image.status,
          onMakeCover: () => {
            reorder.mutate(
              { productId, imageIds: moveToFront(images, index).map((entry) => entry.id) },
              {
                onError: (error) => {
                  setProblem(error.message);
                },
              },
            );
          },
          onRemove: () => {
            remove.mutate(image.id, {
              onError: (error) => {
                setProblem(error.message);
              },
            });
          },
        }));

  return (
    <Stack gap="snug">
      {tiles.length === 0 ? (
        <p className="text-muted-foreground text-body">{t('form.imagesEmpty')}</p>
      ) : (
        <ul className="flex flex-wrap gap-3">
          {tiles.map((tile, index) => (
            <li key={tile.key} className="w-28 space-y-1.5">
              <div className="relative">
                {tile.source === null ? (
                  <div className="bg-muted rounded-surface size-28" />
                ) : (
                  <MediaThumb source={tile.source} alt={tile.alt} />
                )}
                {/* Figma marks the first tile `Ảnh bìa`: the album's order is
                    what decides the picture every other screen shows. */}
                {index === 0 ? (
                  <span className="bg-primary text-primary-foreground text-caption rounded-inner absolute bottom-1 left-1 px-2 py-0.5">
                    {t('form.imagesCover')}
                  </span>
                ) : null}
              </div>

              {tile.status === null ? null : (
                <OpsStatusBadge
                  tone={tile.status === 'QUEUED' ? 'neutral' : STATUS_TONE[tile.status]}
                  label={t(`images.status.${tile.status}`)}
                />
              )}

              {isReadOnly ? null : (
                <div className="flex items-center gap-1">
                  {index === 0 ? null : (
                    <IconButton
                      size="sm"
                      label={t('images.makeCover', { position: index + 1 })}
                      icon={<Star className="size-4" aria-hidden="true" />}
                      disabled={isBusy}
                      onClick={tile.onMakeCover}
                    />
                  )}
                  {isEditing ? (
                    <ConfirmActionButton
                      isIconOnly
                      size="sm"
                      variant="subtle"
                      icon={Trash2}
                      label={t('images.remove', { position: index + 1 })}
                      disabled={isBusy}
                      confirm={{
                        title: t('images.remove', { position: index + 1 }),
                        message: t('images.hint'),
                        tone: 'danger',
                      }}
                      onConfirm={tile.onRemove}
                    />
                  ) : (
                    <IconButton
                      size="sm"
                      label={t('images.remove', { position: index + 1 })}
                      icon={<Trash2 className="size-4" aria-hidden="true" />}
                      disabled={isBusy}
                      onClick={tile.onRemove}
                    />
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {upload === null ? null : (
        <UploadProgress
          status="uploading"
          percent={upload.percent}
          fileName={upload.name}
          progressLabel={t('images.uploading')}
          retryLabel={t('images.retry')}
          removeLabel={t('images.cancel')}
        />
      )}

      {problem === null ? null : <Alert tone="danger">{problem}</Alert>}

      {isReadOnly ? null : (
        <Stack gap="tight">
          <div>
            <FileInput
              ref={inputRef}
              multiple
              accept={IMAGE_MIME_TYPES.join(',')}
              aria-label={t('images.add')}
              onChange={(event) => {
                const input = event.target;
                const files = Array.from(input.files ?? []);
                // Without this, choosing the same file again fires no change event.
                input.value = '';
                void onPick(files);
              }}
            />
            <Button
              variant="outline"
              size="sm"
              disabled={isFull || isBusy}
              onClick={() => {
                inputRef.current?.click();
              }}
            >
              <ImagePlus className="size-4" aria-hidden="true" />
              {t('images.add')}
            </Button>
          </div>
          <p className="text-muted-foreground text-label">
            {isFull ? t('images.full', { max: MAX_ALBUM_IMAGES }) : t('images.hint')}
          </p>
          {isEditing ? null : (
            <p className="text-muted-foreground text-label">{t('images.queuedNote')}</p>
          )}
        </Stack>
      )}
    </Stack>
  );
}
