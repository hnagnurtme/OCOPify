import type { components } from '@repo/api-contract';

import { apiRequest, isRecord } from './api-client';

export type StartConversationInput = components['schemas']['StartConversationDto'];
export type SendChatMessageInput = components['schemas']['SendChatMessageDto'];
export type ChatProductPayload = NonNullable<StartConversationInput['productPayload']>;
export type ChatReactionEmoji = '👍' | '❤️' | '😆' | '😮' | '😢' | '😡';

export interface ChatConversationSummary {
  id: string;
  vendorId: string;
  vendorSlug: string;
  vendorName: string;
  vendorLogoUrl: string | null;
  vendorProvinceName: string;
  customerId: string;
  customerName: string;
  customerAvatarUrl: string | null;
  lastMessagePreview: string;
  lastMessageAt: string;
  unreadCount: number;
  isOnline: boolean;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderUserId: string | null;
  senderRole: 'CUSTOMER' | 'VENDOR' | 'SYSTEM';
  senderName: string;
  messageType: 'TEXT' | 'IMAGE' | 'STICKER' | 'PRODUCT_CARD';
  content: string;
  stickerId: string | null;
  mediaUrls: string[];
  productPayload: ChatProductPayload | null;
  orderCodeRef: string | null;
  reactions: {
    emoji: string;
    count: number;
    reactedByMe: boolean;
  }[];
  createdAt: string;
}

export interface ChatConversationListResult {
  conversations: ChatConversationSummary[];
  totalUnreadCount: number;
}

function readString(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim().length > 0 ? value : fallback;
}

function readNullableString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function readNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function parseConversationSummary(
  raw: Record<string, unknown>,
  index = 0,
): ChatConversationSummary {
  return {
    id: readString(raw['id'], `conv-${String(index)}`),
    vendorId: readString(raw['vendorId'], readString(raw['id'], `vendor-${String(index)}`)),
    vendorSlug: readString(
      raw['vendorSlug'],
      readString(raw['vendorId'], `vendor-${String(index)}`),
    ),
    vendorName: readString(raw['vendorName'] ?? raw['displayName'], 'Gian hàng OCOP'),
    vendorLogoUrl: readNullableString(raw['vendorLogoUrl'] ?? raw['avatarUrl']),
    vendorProvinceName: readString(raw['vendorProvinceName'] ?? raw['provinceName'], 'Việt Nam'),
    customerId: readString(raw['customerId']),
    customerName: readString(raw['customerName'], 'Khách hàng'),
    customerAvatarUrl: readNullableString(raw['customerAvatarUrl']),
    lastMessagePreview: readString(
      raw['lastMessagePreview'] ?? raw['lastMessage'],
      'Bắt đầu cuộc trò chuyện với HTX OCOP',
    ),
    lastMessageAt: readString(raw['lastMessageAt'] ?? raw['updatedAt'], new Date().toISOString()),
    unreadCount: readNumber(raw['unreadCount'], 0),
    isOnline: raw['isOnline'] !== false,
  };
}

function parseProductPayload(raw: unknown): ChatProductPayload | null {
  if (!isRecord(raw)) return null;
  const id = readString(raw['id']);
  const name = readString(raw['name']);
  if (!id && !name) return null;
  const starRaw = raw['ocopStarRating'];
  const ocopStarRating: 3 | 4 | 5 | undefined =
    starRaw === 5 ? 5 : starRaw === 4 ? 4 : starRaw === 3 ? 3 : undefined;
  return {
    id: id || 'product',
    slug: readString(raw['slug'], id || 'product'),
    name: name || 'Đặc sản OCOP',
    priceMinor: readNumber(raw['priceMinor'], 0),
    thumbnailUrl: readNullableString(raw['thumbnailUrl']),
    ...(ocopStarRating ? { ocopStarRating } : {}),
  };
}

function parseChatMessage(raw: Record<string, unknown>, index = 0): ChatMessage {
  const rawRole = readString(raw['senderRole'], 'VENDOR');
  const senderRole: ChatMessage['senderRole'] =
    rawRole === 'CUSTOMER' || rawRole === 'SYSTEM' ? rawRole : 'VENDOR';

  const rawType = readString(raw['messageType'], 'TEXT');
  const messageType: ChatMessage['messageType'] =
    rawType === 'IMAGE' || rawType === 'STICKER' || rawType === 'PRODUCT_CARD' ? rawType : 'TEXT';

  const mediaUrls = Array.isArray(raw['mediaUrls'])
    ? raw['mediaUrls'].filter((u): u is string => typeof u === 'string' && u.length > 0)
    : [];

  const reactionsRaw = Array.isArray(raw['reactions']) ? raw['reactions'].filter(isRecord) : [];
  const reactions: ChatMessage['reactions'] = reactionsRaw.map((entry) => ({
    emoji: readString(entry['emoji'], '👍'),
    count: readNumber(entry['count'], 1),
    reactedByMe: Boolean(entry['reactedByMe']),
  }));

  return {
    id: readString(raw['id'], `msg-${String(index)}`),
    conversationId: readString(raw['conversationId']),
    senderUserId: readNullableString(raw['senderUserId']),
    senderRole,
    senderName: readString(raw['senderName'], senderRole === 'CUSTOMER' ? 'Bạn' : 'Gian hàng OCOP'),
    messageType,
    content: readString(raw['content'] ?? raw['text']),
    stickerId: readNullableString(raw['stickerId']),
    mediaUrls,
    productPayload: parseProductPayload(raw['productPayload']),
    orderCodeRef: readNullableString(raw['orderCodeRef']),
    reactions,
    createdAt: readString(raw['createdAt'], new Date().toISOString()),
  };
}

function unwrapEnvelope(payload: unknown): Record<string, unknown> {
  if (!isRecord(payload)) return {};
  if (isRecord(payload['data'])) return payload['data'];
  return payload;
}

export async function getCustomerConversations(): Promise<ChatConversationListResult> {
  const payload = await apiRequest('/chat/conversations');
  const data = unwrapEnvelope(payload);
  const rawList = Array.isArray(data['conversations'])
    ? data['conversations'].filter(isRecord)
    : Array.isArray(payload)
      ? payload.filter(isRecord)
      : [];

  const conversations = rawList.map((item, idx) => parseConversationSummary(item, idx));
  const totalUnreadCount =
    typeof data['totalUnreadCount'] === 'number'
      ? data['totalUnreadCount']
      : conversations.reduce((sum, conv) => sum + conv.unreadCount, 0);

  return { conversations, totalUnreadCount };
}

export async function startOrGetConversation(input: StartConversationInput): Promise<{
  conversation: ChatConversationSummary;
  messages: ChatMessage[];
}> {
  const payload = await apiRequest('/chat/conversations', {
    method: 'POST',
    body: input,
  });
  const data = unwrapEnvelope(payload);
  const convRaw = isRecord(data['conversation']) ? data['conversation'] : data;
  const messagesRaw = Array.isArray(data['messages']) ? data['messages'].filter(isRecord) : [];

  return {
    conversation: parseConversationSummary(convRaw),
    messages: messagesRaw.map((item, idx) => parseChatMessage(item, idx)),
  };
}

export async function getConversationMessages(conversationId: string): Promise<{
  conversation: ChatConversationSummary;
  messages: ChatMessage[];
}> {
  const encodedId = encodeURIComponent(conversationId);
  const payload = await apiRequest(`/chat/conversations/${encodedId}/messages`);
  const data = unwrapEnvelope(payload);
  const convRaw = isRecord(data['conversation']) ? data['conversation'] : data;
  const messagesRaw = Array.isArray(data['messages']) ? data['messages'].filter(isRecord) : [];

  return {
    conversation: parseConversationSummary(convRaw),
    messages: messagesRaw.map((item, idx) => parseChatMessage(item, idx)),
  };
}

export async function sendConversationMessage(
  conversationId: string,
  input: SendChatMessageInput,
): Promise<ChatMessage> {
  const encodedId = encodeURIComponent(conversationId);
  const payload = await apiRequest(`/chat/conversations/${encodedId}/messages`, {
    method: 'POST',
    body: input,
  });
  const data = unwrapEnvelope(payload);
  return parseChatMessage(data);
}

export async function toggleChatMessageReaction(
  messageId: string,
  emoji: ChatReactionEmoji,
): Promise<ChatMessage> {
  const encodedId = encodeURIComponent(messageId);
  const payload = await apiRequest(`/chat/messages/${encodedId}/reactions`, {
    method: 'POST',
    body: { emoji },
  });
  const data = unwrapEnvelope(payload);
  return parseChatMessage(data);
}

export async function getVendorConversations(): Promise<ChatConversationListResult> {
  const payload = await apiRequest('/chat/vendor/conversations');
  const data = unwrapEnvelope(payload);
  const rawList = Array.isArray(data['conversations'])
    ? data['conversations'].filter(isRecord)
    : [];
  const conversations = rawList.map((item, idx) => parseConversationSummary(item, idx));
  const totalUnreadCount =
    typeof data['totalUnreadCount'] === 'number'
      ? data['totalUnreadCount']
      : conversations.reduce((sum, conv) => sum + conv.unreadCount, 0);

  return { conversations, totalUnreadCount };
}

export async function getVendorConversationMessages(conversationId: string): Promise<{
  conversation: ChatConversationSummary;
  messages: ChatMessage[];
}> {
  const encodedId = encodeURIComponent(conversationId);
  const payload = await apiRequest(`/chat/vendor/conversations/${encodedId}/messages`);
  const data = unwrapEnvelope(payload);
  const convRaw = isRecord(data['conversation']) ? data['conversation'] : data;
  const messagesRaw = Array.isArray(data['messages']) ? data['messages'].filter(isRecord) : [];

  return {
    conversation: parseConversationSummary(convRaw),
    messages: messagesRaw.map((item, idx) => parseChatMessage(item, idx)),
  };
}

export async function sendVendorConversationMessage(
  conversationId: string,
  input: SendChatMessageInput,
): Promise<ChatMessage> {
  const encodedId = encodeURIComponent(conversationId);
  const payload = await apiRequest(`/chat/vendor/conversations/${encodedId}/messages`, {
    method: 'POST',
    body: input,
  });
  const data = unwrapEnvelope(payload);
  return parseChatMessage(data);
}
