import { eq, inArray, isNull, and } from 'drizzle-orm';

import type { Tx } from '@/core/database/drizzle.module.js';
import { categories } from '@/core/database/schema/categories.js';
import { mediaAssets } from '@/core/database/schema/media-assets.js';
import { provinces } from '@/core/database/schema/provinces.js';
import { vendors } from '@/core/database/schema/vendors.js';
import type { StorageProvider } from '@/integrations/storage/storage.interface.js';

import { ProductNotFoundError } from './errors/product.errors.js';
import { toAdminProductDetail, type AdminProductDetail } from './product.mapper.js';
import type { ProductsRepository } from './products.repository.js';

/** Ten minutes, the same life DR-0022 gave the HTX application documents. */
export const CERT_LINK_TTL_SECONDS = 600;

/**
 * Reads the full management view of one product inside a caller-supplied
 * transaction, so the same shape serves the platform surface and the vendor
 * surface without either one reaching into the other's service.
 *
 * All three lookups resolve in `vendor` mode as well: migration 0020 gave
 * `categories`, `provinces` and `regions` a read branch for it, so the
 * `'N/A'` fallbacks below are back to meaning what they say — a reference row
 * that is genuinely missing or deactivated, not one the caller cannot see.
 */
export async function readProductDetail(
  repo: ProductsRepository,
  storage: StorageProvider,
  id: string,
  tx: Tx,
): Promise<AdminProductDetail> {
  const product = await repo.findById(id, tx);
  if (!product) throw new ProductNotFoundError(id);

  const variants = await repo.findVariantsByProductId(id, tx);
  const images = await repo.findImagesByProductId(id, tx);
  const certifications = await repo.findCertificationsByProductId(id, tx);

  const [vendor] = await tx
    .select({
      id: vendors.id,
      slug: vendors.slug,
      name: vendors.name,
      displayName: vendors.displayName,
    })
    .from(vendors)
    .where(eq(vendors.id, product.vendorId));

  const [category] = await tx
    .select({
      id: categories.id,
      slug: categories.slug,
      name: categories.name,
    })
    .from(categories)
    .where(eq(categories.id, product.categoryId));

  const [province] = await tx
    .select({
      id: provinces.id,
      code: provinces.code,
      name: provinces.name,
    })
    .from(provinces)
    .where(eq(provinces.id, product.originProvinceId));

  /*
   * The decision scan behind each certificate. A `PUBLIC` asset keeps its plain
   * URL; a `PRIVATE` one — which is what DR-0023 says the scans are — gets a
   * ten-minute signed link, the same life the HTX application documents use
   * (DR-0022). The link is minted per read rather than stored, so revoking the
   * asset revokes the access on the next request.
   */
  const certificationUrls = new Map<string, string>();
  // `document_asset_id` is NOT NULL in the schema, so an empty string is the
  // only absent value worth filtering here.
  const documentAssetIds = certifications
    .map((certification) => certification.documentAssetId)
    .filter((assetId) => assetId !== '');

  if (documentAssetIds.length > 0) {
    const assets = await tx
      .select()
      .from(mediaAssets)
      .where(and(inArray(mediaAssets.id, documentAssetIds), isNull(mediaAssets.deletedAt)));
    const assetById = new Map(assets.map((asset) => [asset.id, asset]));

    for (const certification of certifications) {
      const asset = assetById.get(certification.documentAssetId);
      if (asset === undefined) continue;

      certificationUrls.set(
        certification.id,
        asset.visibility === 'PUBLIC'
          ? storage.getPublicUrl(asset.storageKey)
          : await storage.generateSignedDownloadUrl(asset.storageKey, CERT_LINK_TTL_SECONDS),
      );
    }
  }

  /*
   * A `PENDING` photo has a URL too: it is already normalized into the public
   * bucket, and both the shop that uploaded it and the reviewer deciding on it
   * have to see it (DR-0055 §2). It reaches the storefront only once `PUBLISHED`
   * — `catalog_product_is_public` and the public read path filter on that. A
   * `REJECTED` photo's file is deleted, so it has no URL.
   */
  const mappedImages = images.map((img) => ({
    ...img,
    url:
      img.asset?.visibility === 'PUBLIC' &&
      (img.asset.status === 'PUBLISHED' || img.asset.status === 'PENDING')
        ? storage.getPublicUrl(img.asset.storageKey)
        : undefined,
  }));

  return toAdminProductDetail(
    product,
    vendor ?? { id: product.vendorId, slug: '', name: 'N/A', displayName: null },
    category ?? { id: product.categoryId, name: 'N/A', slug: '' },
    province ?? { id: product.originProvinceId, code: '', name: 'N/A' },
    variants,
    mappedImages,
    certifications,
    certificationUrls,
  );
}
