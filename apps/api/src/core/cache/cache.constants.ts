/**
 * Redis key holding the catalog cache generation.
 *
 * Every cached catalog entry carries this number in its key, so bumping it
 * retires the whole generation at once. The alternative — scanning for keys by
 * prefix and deleting them — walks the keyspace on a shared Redis and is the
 * operation most likely to stall every other caller.
 */
export const CATALOG_VERSION_KEY = 'cache:catalog:version';

/** Prefix for every key this module writes, so the keyspace stays greppable. */
export const CACHE_KEY_PREFIX = 'cache:catalog';

/**
 * Cache namespaces. One per read shape: two reads that can return different
 * data must never be able to collide on a key.
 */
export const CACHE_NAMESPACE = {
  publicProducts: 'public-products',
  publicProductFacets: 'public-product-facets',
  publicProductDetail: 'public-product-detail',
  vendorPublicProducts: 'vendor-public-products',
  vendorLiveCounts: 'vendor-live-counts',
  publicVendors: 'public-vendors',
  publicVendorDetail: 'public-vendor-detail',
} as const;

export type CacheNamespace = (typeof CACHE_NAMESPACE)[keyof typeof CACHE_NAMESPACE];

/**
 * How long a catalog entry may be served after the data behind it changed, when
 * nothing bumped the generation.
 *
 * This is the safety floor of the whole design, not a tuning knob: a mutation
 * path that forgets to call `invalidateCatalog` goes stale for this long rather
 * than forever. Raising it widens that window for every path at once.
 */
export const CATALOG_TTL_SECONDS = 60;
