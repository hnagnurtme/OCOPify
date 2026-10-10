import { describe, expect, it } from 'vitest';

import {
  calculateRecencyDecay,
  rankColdStartProducts,
  rankPersonalizedProducts,
  type CandidateProduct,
  type SubjectAffinity,
} from '@/modules/recommendations/recommendation-ranking.js';

describe('Recommendation Ranking Engine (behavior-v1)', () => {
  const now = new Date('2026-10-10T12:00:00.000Z');

  const createCandidate = (
    partial: Partial<CandidateProduct> & { id: string },
  ): CandidateProduct => ({
    categoryId: 'cat-1',
    originProvinceId: 'prov-1',
    originRegionId: 'reg-1',
    vendorId: 'vendor-1',
    isFeatured: false,
    featuredSortOrder: null,
    publishedAt: new Date('2026-10-01T00:00:00.000Z'),
    ocopStarRating: 4,
    ...partial,
  });

  describe('calculateRecencyDecay', () => {
    it('returns 1.0 when occurredAt is now or future', () => {
      expect(calculateRecencyDecay(now, now)).toBeCloseTo(1.0, 5);
      const future = new Date(now.getTime() + 60_000);
      expect(calculateRecencyDecay(future, now)).toBeCloseTo(1.0, 5);
    });

    it('returns 0.5 at exactly half-life (14 days)', () => {
      const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
      expect(calculateRecencyDecay(fourteenDaysAgo, now)).toBeCloseTo(0.5, 3);
    });

    it('returns 0.25 at two half-lives (28 days)', () => {
      const twentyEightDaysAgo = new Date(now.getTime() - 28 * 24 * 60 * 60 * 1000);
      expect(calculateRecencyDecay(twentyEightDaysAgo, now)).toBeCloseTo(0.25, 3);
    });

    it('returns 0 when older than 90 days', () => {
      const ninetyOneDaysAgo = new Date(now.getTime() - 91 * 24 * 60 * 60 * 1000);
      expect(calculateRecencyDecay(ninetyOneDaysAgo, now)).toBe(0);
    });
  });

  describe('rankColdStartProducts', () => {
    it('returns empty array when candidates list is empty', () => {
      expect(rankColdStartProducts([])).toEqual([]);
    });

    it('places featured products before non-featured products', () => {
      const candidates: CandidateProduct[] = [
        createCandidate({ id: 'p-normal', isFeatured: false }),
        createCandidate({ id: 'p-featured', isFeatured: true, featuredSortOrder: 1 }),
      ];

      const ranked = rankColdStartProducts(candidates);
      expect(ranked).toEqual(['p-featured', 'p-normal']);
    });

    it('sorts featured products by featuredSortOrder asc', () => {
      const candidates: CandidateProduct[] = [
        createCandidate({ id: 'p-feat-3', isFeatured: true, featuredSortOrder: 3 }),
        createCandidate({ id: 'p-feat-1', isFeatured: true, featuredSortOrder: 1 }),
        createCandidate({ id: 'p-feat-2', isFeatured: true, featuredSortOrder: 2 }),
      ];

      const ranked = rankColdStartProducts(candidates);
      expect(ranked).toEqual(['p-feat-1', 'p-feat-2', 'p-feat-3']);
    });

    it('sorts non-featured products by publishedAt desc', () => {
      const candidates: CandidateProduct[] = [
        createCandidate({ id: 'p-old', publishedAt: new Date('2026-09-01') }),
        createCandidate({ id: 'p-new', publishedAt: new Date('2026-10-05') }),
        createCandidate({ id: 'p-mid', publishedAt: new Date('2026-09-20') }),
      ];

      const ranked = rankColdStartProducts(candidates);
      expect(ranked).toEqual(['p-new', 'p-mid', 'p-old']);
    });

    it('breaks ties deterministically using id asc', () => {
      const sameDate = new Date('2026-10-01');
      const candidates: CandidateProduct[] = [
        createCandidate({ id: 'p-b', publishedAt: sameDate }),
        createCandidate({ id: 'p-a', publishedAt: sameDate }),
        createCandidate({ id: 'p-c', publishedAt: sameDate }),
      ];

      const ranked = rankColdStartProducts(candidates);
      expect(ranked).toEqual(['p-a', 'p-b', 'p-c']);
    });

    it('filters by ocopStarRating when specified', () => {
      const candidates: CandidateProduct[] = [
        createCandidate({ id: 'p-3star', ocopStarRating: 3 }),
        createCandidate({ id: 'p-4star', ocopStarRating: 4 }),
        createCandidate({ id: 'p-5star', ocopStarRating: 5 }),
      ];

      expect(rankColdStartProducts(candidates, 5)).toEqual(['p-5star']);
      expect(rankColdStartProducts(candidates, 4)).toEqual(['p-4star']);
    });
  });

  describe('rankPersonalizedProducts', () => {
    it('returns empty array when candidates list is empty', () => {
      const affinity: SubjectAffinity = {
        categoryScores: {},
        regionScores: {},
      };
      expect(rankPersonalizedProducts([], affinity, now)).toEqual([]);
    });

    it('prioritizes candidate with matching category affinity', () => {
      const candidates: CandidateProduct[] = [
        createCandidate({ id: 'p-other-cat', categoryId: 'cat-2' }),
        createCandidate({ id: 'p-fav-cat', categoryId: 'cat-1' }),
      ];

      const affinity: SubjectAffinity = {
        categoryScores: { 'cat-1': 10.0, 'cat-2': 1.0 },
        regionScores: {},
      };

      const ranked = rankPersonalizedProducts(candidates, affinity, now);
      expect(ranked[0]).toBe('p-fav-cat');
    });

    it('prioritizes candidate with matching region affinity when category scores are equal', () => {
      const candidates: CandidateProduct[] = [
        createCandidate({ id: 'p-other-reg', originRegionId: 'reg-south' }),
        createCandidate({ id: 'p-fav-reg', originRegionId: 'reg-north' }),
      ];

      const affinity: SubjectAffinity = {
        categoryScores: {},
        regionScores: { 'reg-north': 8.0, 'reg-south': 1.0 },
      };

      const ranked = rankPersonalizedProducts(candidates, affinity, now);
      expect(ranked[0]).toBe('p-fav-reg');
    });

    it('gives bonus to 5-star OCOP over 4-star and 3-star when affinity is identical', () => {
      const candidates: CandidateProduct[] = [
        createCandidate({ id: 'p-3star', ocopStarRating: 3 }),
        createCandidate({ id: 'p-5star', ocopStarRating: 5 }),
        createCandidate({ id: 'p-4star', ocopStarRating: 4 }),
      ];

      const affinity: SubjectAffinity = {
        categoryScores: {},
        regionScores: {},
      };

      const ranked = rankPersonalizedProducts(candidates, affinity, now);
      expect(ranked).toEqual(['p-5star', 'p-4star', 'p-3star']);
    });

    it('applies diversity penalty to prevent consecutive dominance by the same vendor', () => {
      // Vendor A has 2 products with base score higher than Vendor B
      // After Vendor A's first product is selected, the penalty (0.8) lowers Vendor A's second product
      // allowing Vendor B's product to be ranked ahead
      const candidates: CandidateProduct[] = [
        createCandidate({
          id: 'p-v1-a',
          vendorId: 'vendor-1',
          categoryId: 'cat-fav',
          ocopStarRating: 4, // base bonus: 1.0
        }),
        createCandidate({
          id: 'p-v1-b',
          vendorId: 'vendor-1',
          categoryId: 'cat-fav',
          ocopStarRating: 4, // base bonus: 1.0
        }),
        createCandidate({
          id: 'p-v2-a',
          vendorId: 'vendor-2',
          categoryId: 'cat-fav',
          ocopStarRating: 4, // base bonus: 1.0 (difference will be driven by vendor penalty)
        }),
      ];

      const affinity: SubjectAffinity = {
        categoryScores: { 'cat-fav': 10.0 },
        regionScores: {},
      };

      const ranked = rankPersonalizedProducts(candidates, affinity, now);
      // First picked: p-v1-a (or p-v1-b by id tie-break)
      // Once picked, vendor-1 penalty = 0.8, cat-fav penalty = 0.5
      // Vendor-2 has vendor penalty = 0, cat-fav penalty = 0.5 -> Vendor-2 product ranked before Vendor-1's second product!
      expect(ranked[0]).toBe('p-v1-a');
      expect(ranked[1]).toBe('p-v2-a');
      expect(ranked[2]).toBe('p-v1-b');
    });

    it('applies category diversity penalty across different vendors to prevent category dominance', () => {
      const candidates: CandidateProduct[] = [
        createCandidate({
          id: 'p-c1-v1',
          vendorId: 'vendor-1',
          categoryId: 'cat-1',
          publishedAt: new Date('2026-10-01'),
          ocopStarRating: 4,
        }),
        createCandidate({
          id: 'p-c1-v2',
          vendorId: 'vendor-2',
          categoryId: 'cat-1',
          publishedAt: new Date('2026-10-01'),
          ocopStarRating: 4,
        }),
        createCandidate({
          id: 'p-c2-v3',
          vendorId: 'vendor-3',
          categoryId: 'cat-2',
          publishedAt: new Date('2026-10-01'),
          ocopStarRating: 4,
        }),
      ];

      // cat-1 has 10.0 (normalized = 1.0 -> 4.0 pts)
      // cat-2 has 9.0 (normalized = 0.9 -> 3.6 pts)
      // Base difference is 0.4 pts. Category penalty is 0.5 pts.
      const affinity: SubjectAffinity = {
        categoryScores: { 'cat-1': 10.0, 'cat-2': 9.0 },
        regionScores: {},
      };

      const ranked = rankPersonalizedProducts(candidates, affinity, now);
      // First picked: p-c1-v1 from cat-1 (highest base score)
      // Once picked, cat-1 penalty = 0.5 -> p-c1-v2 score decreases by 0.5, falling below p-c2-v3!
      expect(ranked[0]).toBe('p-c1-v1');
      expect(ranked[1]).toBe('p-c2-v3');
      expect(ranked[2]).toBe('p-c1-v2');
    });

    it('handles Map instance as well as Record for scores', () => {
      const candidates: CandidateProduct[] = [
        createCandidate({ id: 'p-1', categoryId: 'c-1' }),
        createCandidate({ id: 'p-2', categoryId: 'c-2' }),
      ];

      const catMap = new Map<string, number>();
      catMap.set('c-2', 5.0);
      const regMap = new Map<string, number>();

      const affinity: SubjectAffinity = {
        categoryScores: catMap,
        regionScores: regMap,
      };

      const ranked = rankPersonalizedProducts(candidates, affinity, now);
      expect(ranked[0]).toBe('p-2');
    });

    it('filters by ocopStarRating when requested', () => {
      const candidates: CandidateProduct[] = [
        createCandidate({ id: 'p-3', ocopStarRating: 3 }),
        createCandidate({ id: 'p-4', ocopStarRating: 4 }),
        createCandidate({ id: 'p-5', ocopStarRating: 5 }),
      ];

      const affinity: SubjectAffinity = {
        categoryScores: {},
        regionScores: {},
      };

      expect(rankPersonalizedProducts(candidates, affinity, now, 5)).toEqual([
        'p-5star'.replace('star', ''),
      ]);
      expect(rankPersonalizedProducts(candidates, affinity, now, 4)).toEqual(['p-4']);
    });
  });
});
