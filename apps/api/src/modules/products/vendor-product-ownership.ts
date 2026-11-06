import { subject } from '@casl/ability';

import { defineAbilityFor } from '@repo/shared-types';

import type { AuthContext } from '@/common/index.js';
import type { Tx } from '@/core/database/drizzle.module.js';

import { ProductNotFoundError, VendorContextRequiredError } from './errors/product.errors.js';
import type { ProductEntity } from './product.mapper.js';
import type { ProductsRepository } from './products.repository.js';

/**
 * The shop bound to this session. Read from `AuthContext.activeVendorId`, which
 * `JwtAuthGuard` resolved from the membership table rather than from a token
 * claim, and never from the request body (rule 02 §E3).
 */
export function requireVendorId(user: AuthContext): string {
  const vendorId = user.activeVendorId;
  if (vendorId === undefined || vendorId === '') throw new VendorContextRequiredError();
  return vendorId;
}

/**
 * Layer 2 of the three. RLS already hides another shop's rows, but it cannot
 * tell an OWNER from a STAFF member, so the ownership question is asked again
 * against the row that was actually read.
 *
 * The refusal is a 404, not a 403: answering 403 would confirm to one
 * cooperative that a given product id belongs to another
 * (docs/rules/06-api-design.md C5).
 */
export async function readOwnProduct(
  repo: ProductsRepository,
  id: string,
  vendorId: string,
  user: AuthContext,
  tx: Tx,
): Promise<ProductEntity> {
  const product = await repo.findById(id, tx);
  if (product?.vendorId !== vendorId) throw new ProductNotFoundError(id);

  const ability = defineAbilityFor(user);
  const allowed = ability.can(
    'manage',
    subject('Product', {
      id: product.id,
      vendorId: product.vendorId,
      isPublished: product.status === 'PUBLISHED',
    }),
  );
  if (!allowed) throw new ProductNotFoundError(id);

  return product;
}
