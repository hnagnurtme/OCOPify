import {
  AFFINITY_WEIGHTS,
  DIVERSITY_PENALTY,
  OCOP_STAR_BONUS,
  RECENCY_DECAY,
} from './recommendation.constants.js';

export interface CandidateProduct {
  id: string;
  categoryId: string;
  originProvinceId: string;
  originRegionId: string;
  vendorId: string;
  isFeatured: boolean;
  featuredSortOrder: number | null;
  publishedAt: Date;
  ocopStarRating: 3 | 4 | 5;
}

export interface SubjectAffinity {
  /** Điểm quan tâm theo ngành hàng (đã nhân trọng số tương tác và decay trong SQL) */
  categoryScores: Map<string, number> | Record<string, number>;
  /** Điểm quan tâm theo vùng miền (đã nhân trọng số tương tác và decay trong SQL) */
  regionScores: Map<string, number> | Record<string, number>;
  /** Danh sách ID sản phẩm đã tương tác gần đây */
  recentProductIds?: Set<string> | string[];
}

export interface RankedProductItem {
  id: string;
  score: number;
}

/**
 * Tính hệ số suy giảm theo thời gian (exponential decay):
 * decay = 2^(-ageDays / halfLifeDays)
 * Nếu ageDays > maxDays (90 ngày) -> trả về 0
 */
export function calculateRecencyDecay(
  occurredAt: Date,
  now: Date = new Date(),
  halfLifeDays = RECENCY_DECAY.HALF_LIFE_DAYS,
  maxDays = RECENCY_DECAY.MAX_DAYS,
): number {
  const ageMs = Math.max(0, now.getTime() - occurredAt.getTime());
  const ageDays = ageMs / (1000 * 60 * 60 * 24);
  if (ageDays > maxDays) return 0;
  return Math.pow(0.5, ageDays / halfLifeDays);
}

function getScoreFromMap(
  scores: Map<string, number> | Record<string, number> | undefined,
  key: string,
): number {
  if (!scores) return 0;
  if (scores instanceof Map) {
    return scores.get(key) ?? 0;
  }
  return scores[key] ?? 0;
}

function getMaxScore(scores: Map<string, number> | Record<string, number> | undefined): number {
  if (!scores) return 1.0;
  let max = 0;
  if (scores instanceof Map) {
    for (const val of scores.values()) {
      if (val > max) max = val;
    }
  } else {
    for (const val of Object.values(scores)) {
      if (val > max) max = val;
    }
  }
  return max > 0 ? max : 1.0;
}

/**
 * Xếp hạng Cold Start khi chủ thể chưa có dữ liệu tương tác hoặc khách vãng lai mới:
 * 1. Sản phẩm nổi bật (isFeatured = true) lên trước, sắp theo featuredSortOrder asc.
 * 2. Tiếp theo là sản phẩm mới xuất bản gần đây (publishedAt desc).
 * 3. Tie-break ổn định theo id asc.
 */
export function rankColdStartProducts(
  candidates: CandidateProduct[],
  ocopStarRatingFilter?: 3 | 4 | 5,
): string[] {
  let list = candidates;
  if (ocopStarRatingFilter !== undefined) {
    list = list.filter((c) => c.ocopStarRating === ocopStarRatingFilter);
  }

  const sorted = [...list].sort((a, b) => {
    // 1. isFeatured: true trước false
    if (a.isFeatured !== b.isFeatured) {
      return a.isFeatured ? -1 : 1;
    }

    // Nếu cả hai đều featured -> so sánh featuredSortOrder asc
    if (a.isFeatured && b.isFeatured) {
      const orderA = a.featuredSortOrder ?? Number.MAX_SAFE_INTEGER;
      const orderB = b.featuredSortOrder ?? Number.MAX_SAFE_INTEGER;
      if (orderA !== orderB) {
        return orderA - orderB;
      }
    }

    // 2. publishedAt: mới hơn trước
    const timeA = a.publishedAt.getTime();
    const timeB = b.publishedAt.getTime();
    if (timeA !== timeB) {
      return timeB - timeA;
    }

    // 3. Stable tie-break: id asc
    return a.id.localeCompare(b.id);
  });

  return sorted.map((c) => c.id);
}

/**
 * Xếp hạng Cá nhân hóa theo thuật toán behavior-v1:
 * - Tính điểm cơ sở (Base Score) từ Category Affinity, Region Affinity, OCOP Star Bonus và Recency.
 * - Áp dụng Greedy Diversity Re-ranking với Vendor Repetition Penalty.
 * - Tie-break ổn định theo id asc.
 */
export function rankPersonalizedProducts(
  candidates: CandidateProduct[],
  affinity: SubjectAffinity,
  now: Date = new Date(),
  ocopStarRatingFilter?: 3 | 4 | 5,
): string[] {
  let list = candidates;
  if (ocopStarRatingFilter !== undefined) {
    list = list.filter((c) => c.ocopStarRating === ocopStarRatingFilter);
  }

  if (list.length === 0) return [];

  const maxCat = getMaxScore(affinity.categoryScores);
  const maxReg = getMaxScore(affinity.regionScores);

  // 1. Tính điểm cơ sở cho từng ứng viên
  const candidateScores = new Map<string, { product: CandidateProduct; baseScore: number }>();

  for (const product of list) {
    const rawCatScore = getScoreFromMap(affinity.categoryScores, product.categoryId);
    const normalizedCatScore = rawCatScore / maxCat;
    const catScore = AFFINITY_WEIGHTS.CATEGORY * normalizedCatScore;

    const rawRegScore = getScoreFromMap(affinity.regionScores, product.originRegionId);
    const normalizedRegScore = rawRegScore / maxReg;
    const regScore = AFFINITY_WEIGHTS.REGION * normalizedRegScore;

    const starBonus = OCOP_STAR_BONUS[product.ocopStarRating];

    // Recency bonus của thời điểm xuất bản sản phẩm (half-life 30 ngày)
    const pubAgeDays = Math.max(0, now.getTime() - product.publishedAt.getTime()) / 86_400_000;
    const pubRecencyBonus = Math.pow(0.5, pubAgeDays / 30);

    const baseScore = catScore + regScore + starBonus + pubRecencyBonus;
    candidateScores.set(product.id, { product, baseScore });
  }

  // 2. Greedy Selection with Vendor and Category Diversity Penalty
  const remaining = new Set(list.map((c) => c.id));
  const selectedIds: string[] = [];
  const vendorPickCount = new Map<string, number>();
  const categoryPickCount = new Map<string, number>();

  while (remaining.size > 0) {
    let bestId: string | null = null;
    let highestScore = -Infinity;

    for (const id of remaining) {
      const entry = candidateScores.get(id);
      if (!entry) continue;

      const vendorCount = vendorPickCount.get(entry.product.vendorId) ?? 0;
      const categoryCount = categoryPickCount.get(entry.product.categoryId) ?? 0;
      const penalty =
        vendorCount * DIVERSITY_PENALTY.VENDOR_REPEAT +
        categoryCount * DIVERSITY_PENALTY.CATEGORY_REPEAT;
      const adjustedScore = entry.baseScore - penalty;

      if (bestId === null) {
        bestId = id;
        highestScore = adjustedScore;
      } else {
        const scoreDiff = adjustedScore - highestScore;
        // Điểm cao hơn rõ rệt (vượt ngưỡng epsilon)
        if (scoreDiff > 1e-6) {
          bestId = id;
          highestScore = adjustedScore;
        } else if (Math.abs(scoreDiff) <= 1e-6) {
          // Điểm bằng nhau -> Tie-break ổn định theo id asc
          if (id.localeCompare(bestId) < 0) {
            bestId = id;
            highestScore = adjustedScore;
          }
        }
      }
    }

    if (!bestId) break;

    remaining.delete(bestId);
    selectedIds.push(bestId);

    const selectedEntry = candidateScores.get(bestId);
    if (selectedEntry) {
      const currentVendorCount = vendorPickCount.get(selectedEntry.product.vendorId) ?? 0;
      vendorPickCount.set(selectedEntry.product.vendorId, currentVendorCount + 1);

      const currentCategoryCount = categoryPickCount.get(selectedEntry.product.categoryId) ?? 0;
      categoryPickCount.set(selectedEntry.product.categoryId, currentCategoryCount + 1);
    }
  }

  return selectedIds;
}
