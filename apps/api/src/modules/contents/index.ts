export { ContentModule } from './content.module.js';
export {
  BannersService,
  type PaginatedResult as BannersPaginatedResult,
} from './banners.service.js';
export { HomeSectionsService } from './home-sections.service.js';
export {
  StoriesService,
  type PaginatedResult as StoriesPaginatedResult,
} from './stories.service.js';

export type {
  AdminBannerDetail,
  AdminBannerSummary,
  PublicBannerCard,
  PublicImage,
} from './banner.mapper.js';

export type {
  AdminStoryDetail,
  AdminStorySummary,
  PublicStoryCard,
  PublicStoryDetail,
} from './story.mapper.js';

export {
  BannerTargetSchema,
  CatalogBannerTargetSchema,
  CategoryBannerTargetSchema,
  CreateBannerDto,
  ProductBannerTargetSchema,
  QueryAdminBannersDto,
  QueryBannerDto,
  StoryBannerTargetSchema,
  UpdateBannerDto,
  VendorBannerTargetSchema,
  type BannerTarget,
  CreateStoryDto,
  QueryAdminStoriesDto,
  QueryStoriesDto,
  UpdateStoryDto,
  calculateReadingTimeMinutes,
  isValidMarkdownBody,
  WORDS_PER_MINUTE,
} from './dto/index.js';

export {
  AdminBannerDetailResponseDto,
  AdminBannersPageResponseDto,
  AdminStoriesPageResponseDto,
  AdminStoryDetailResponseDto,
  PublicBannersResponseDto,
  PublicStoriesPageResponseDto,
  PublicStoryDetailResponseDto,
} from './content.response.js';

export {
  BannerInvalidStateError,
  BannerNotFoundError,
  BannerPublicationFailedError,
  BannerScheduleInvalidError,
  BannerTargetInvalidError,
  StoryBodyInvalidError,
  StoryInvalidStateError,
  StoryNotFoundError,
  StoryPublicationFailedError,
  StorySlugConflictError,
} from './errors/content.errors.js';

export type {
  AdminHomeSection,
  AdminHomeSectionProduct,
  PublicHomeSection,
} from './home-sections.response.js';

export {
  HomeSectionNotFoundError,
  HomeSectionOrderMismatchError,
  HomeSectionProductsInvalidError,
} from './errors/home-section.errors.js';
