import type { components } from '@repo/api-contract';

export type AiStatusResponse = components['schemas']['AiAssistantStatusResponseDto'];
export type SendAiMessageDto = components['schemas']['SendAiMessageDto'];
export type AiAssistantMessageResponse = components['schemas']['AiAssistantMessageResponseDto'];
export type AiCard = AiAssistantMessageResponse['cards'][number];
export type AiPersona = NonNullable<SendAiMessageDto['persona']>;

export interface ChatMessageItem {
  id: string;
  sender: 'user' | 'assistant';
  content: string;
  timestamp: string;
  cards?: AiCard[];
  citations?: string[];
  isFallback?: boolean;
}
