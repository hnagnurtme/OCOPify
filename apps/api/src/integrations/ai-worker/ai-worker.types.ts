export type AssistantPersona = 'CUSTOMER_CONCIERGE' | 'VENDOR_STRATEGIST' | 'ADMIN_COPILOT';

export type AssistantCallerRole =
  'PUBLIC' | 'CUSTOMER' | 'VENDOR_ADMIN' | 'VENDOR_STAFF' | 'PLATFORM_ADMIN';

export interface ChatMessageDto {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface AssistantSynthesizeRequestDto {
  role: AssistantCallerRole;
  persona: AssistantPersona;
  user_message: string;
  conversation_history: ChatMessageDto[];
  tool_data: Record<string, unknown>;
}

export interface AssistantCardDto {
  type: 'PRODUCT_CARD' | 'KPI_CARD' | 'INSIGHT_CARD' | 'APPLICATION_CARD';
  title: string;
  data: Record<string, unknown>;
}

export interface AssistantSynthesizeResponseDto {
  answer_markdown: string;
  suggested_prompts: string[];
  cards: AssistantCardDto[];
  citations: string[];
  model_used: string;
  is_fallback: boolean;
}
