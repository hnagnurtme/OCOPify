import type { components } from '@repo/api-contract';

export type AiStatusResponse = components['schemas']['AiAssistantStatusResponseDto'];
export type SendAiMessageDto = components['schemas']['SendAiMessageDto'];
export type AiAssistantMessageResponse = components['schemas']['AiAssistantMessageResponseDto'];
export type AiCard = AiAssistantMessageResponse['cards'][number];
export type AiPersona = NonNullable<SendAiMessageDto['persona']>;

export type VendorAiQuotaSummary = NonNullable<AiStatusResponse['vendorQuota']>;
export type VendorAiQuotaDetails = components['schemas']['VendorAiQuotaDetailsResponseDto'];
export type PurchaseVendorAiPackDto = components['schemas']['PurchaseVendorAiPackDto'];
export type PurchaseVendorAiPackResponse = components['schemas']['PurchaseVendorAiPackResponseDto'];
export type VerifyVendorAiPurchaseResponse =
  components['schemas']['VerifyVendorAiPurchaseResponseDto'];
export type VendorAiPackageItem = VendorAiQuotaDetails['packages'][number];
export type VendorAiPurchaseItem = VendorAiQuotaDetails['recentPurchases'][number];

export interface ChatMessageItem {
  id: string;
  sender: 'user' | 'assistant';
  content: string;
  timestamp: string;
  cards?: AiCard[];
  citations?: string[];
  isFallback?: boolean;
}
