export const RECOMMENDATION_ALGORITHM_VERSION = 'behavior-v1';

/** Thời gian sống của Redis snapshot gợi ý sản phẩm (5 phút) */
export const RECOMMENDATION_SNAPSHOT_TTL_SECONDS = 300;

/** Giới hạn số lượng sự kiện tương tác trong 1 batch */
export const MAX_INTERACTION_BATCH_SIZE = 50;

/** Giới hạn thời gian sự kiện phía client (tối đa 7 ngày trước) */
export const MAX_CLIENT_EVENT_AGE_DAYS = 7;

/** Giới hạn thời gian sự kiện phía client (tối đa 5 phút trong tương lai) */
export const MAX_CLIENT_EVENT_FUTURE_MINUTES = 5;

/** Thời gian lưu trữ dữ liệu tương tác phục vụ cá nhân hóa (90 ngày) */
export const RETENTION_PERIOD_DAYS = 90;

/** Phân trang mặc định cho API gợi ý */
export const DEFAULT_PAGE = 1;
export const DEFAULT_LIMIT = 10;
export const MAX_LIMIT = 50;

/** Số lượng sản phẩm ứng viên tối đa được lấy vào bộ nhớ để xếp hạng */
export const MAX_CANDIDATES_POOL = 100;

/** Loại sự kiện tương tác sản phẩm */
export const INTERACTION_EVENT_TYPES = ['PRODUCT_CLICK', 'PRODUCT_VIEW'] as const;
export type InteractionEventType = (typeof INTERACTION_EVENT_TYPES)[number];

/** Nguồn phát sinh sự kiện tương tác */
export const INTERACTION_SOURCES = [
  'HOME_RECOMMENDATIONS',
  'HOME_FLASH_SALE',
  'HOME_FEATURED',
  'PRODUCT_DETAIL',
] as const;
export type InteractionSource = (typeof INTERACTION_SOURCES)[number];

/** Trọng số của từng loại tương tác */
export const INTERACTION_WEIGHTS: Record<InteractionEventType, number> = {
  PRODUCT_CLICK: 3.0,
  PRODUCT_VIEW: 1.0,
};

/** Tham số hàm suy giảm theo thời gian (exponential decay với chu kỳ bán rã 14 ngày) */
export const RECENCY_DECAY = {
  HALF_LIFE_DAYS: 14,
  MAX_DAYS: 90,
} as const;

/** Trọng số ưu tiên mức độ gắn bó (affinity) */
export const AFFINITY_WEIGHTS = {
  CATEGORY: 4.0,
  REGION: 2.0,
} as const;

/** Điểm cộng cho hạng sao chứng nhận OCOP */
export const OCOP_STAR_BONUS: Record<3 | 4 | 5, number> = {
  5: 1.5,
  4: 1.0,
  3: 0.5,
};

/** Phạt điểm trùng lặp vendor và ngành hàng nhằm đảm bảo tính đa dạng sản phẩm */
export const DIVERSITY_PENALTY = {
  VENDOR_REPEAT: 0.8,
  CATEGORY_REPEAT: 0.5,
} as const;

/** Giới hạn số lượng sự kiện có hiệu lực tối đa trên 1 sản phẩm trong cùng 1 ngày */
export const MAX_DAILY_EVENTS_PER_PRODUCT = 3;

/** Giới hạn tần suất gọi API tương tác (Rate Limit) theo subject / IP */
export const INTERACTIONS_RATE_LIMIT = {
  TTL_SECONDS: 60,
  MAX_REQUESTS: 60,
} as const;
