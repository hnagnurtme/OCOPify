import { eq } from 'drizzle-orm';

import type { Tx } from '@/core/database/drizzle.module.js';
import { categories } from '@/core/database/schema/categories.js';
import { provinces } from '@/core/database/schema/provinces.js';
import { vendors } from '@/core/database/schema/vendors.js';
import type { StorageProvider } from '@/integrations/storage/storage.interface.js';

import { ProductNotFoundError } from './errors/product.errors.js';
import { toAdminProductDetail, type AdminProductDetail } from './product.mapper.js';
import type { ProductsRepository } from './products.repository.js';

/**
 * Reads the full management view of one product inside a caller-supplied
 * transaction, so the same shape serves the platform surface and the vendor
 * surface without either one reaching into the other's service.
 *
 * Two of the three lookups below are visible only in `admin` mode:
 * `categories_access_policy` and `provinces_access_policy`
 * (`apps/api/drizzle/0003_medical_micromax.sql:159,186`, widened for `public`
 * by `0006_storefront_access.sql:90`) still have no `vendor` branch. A
 * vendor-mode read therefore falls back to the `'N/A'` placeholder for the
 * category and province names, exactly as it already did when a row was
 * missing. Fixing that needs a migration, which belongs to lane `contract`.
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

  const mappedImages = images.map((img) => ({
    ...img,
    url:
      img.asset?.visibility === 'PUBLIC' && img.asset.status === 'PUBLISHED'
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
  );
}
