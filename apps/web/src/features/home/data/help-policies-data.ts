/**
 * Re-exports the canonical Single Source of Truth (SSOT) from `@repo/shared-types`.
 * Guarantees that storefront UI pages and backend / AI services share identical definitions.
 */

export type {
  FaqItem,
  HelpCategoryItem,
  HelpSectionId,
  OcopStarGuideItem,
  PlatformPrivacyItem,
  PlatformTermItem,
  ProtectionStep,
  QualityCommitmentItem,
} from '@repo/shared-types';

export {
  FAQ_ITEMS,
  HELP_CATEGORIES,
  OCOPIFY_AI_KNOWLEDGE_SUMMARY,
  OCOPIFY_ESCROW_PROTECTION,
  OCOPIFY_PLATFORM_INFO,
  OCOPIFY_PRIVACY_POLICY,
  OCOPIFY_QUALITY_COMMITMENTS,
  OCOPIFY_RETURN_POLICY,
  OCOPIFY_SHIPPING_POLICY,
  OCOPIFY_TERMS_OF_SERVICE,
  OCOPIFY_VENDOR_POLICY,
  OCOP_STAR_GUIDES,
  PROTECTION_72H_STEPS,
} from '@repo/shared-types';
