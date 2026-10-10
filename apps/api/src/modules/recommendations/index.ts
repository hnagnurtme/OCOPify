export { RecommendationsModule } from './recommendations.module.js';
export { RecommendationsService } from './recommendations.service.js';
export {
  QueryProductRecommendationsDto,
  RecordProductInteractionsDto,
  ProductRecommendationsResponseDto,
  RecordInteractionsResponseDto,
  type RecommendationMeta,
  type RecommendationMode,
} from './dto/index.js';
export {
  RECOMMENDATION_ALGORITHM_VERSION,
  RECOMMENDATION_SNAPSHOT_TTL_SECONDS,
  MAX_INTERACTION_BATCH_SIZE,
} from './recommendation.constants.js';
