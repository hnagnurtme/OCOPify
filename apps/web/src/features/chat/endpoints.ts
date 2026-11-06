export const CHAT_ENDPOINTS = {
  CONVERSATIONS: '/api/v1/chat/conversations',
  VENDOR_CONVERSATIONS: '/api/v1/chat/vendor/conversations',
  MEDIA_PRESIGNED_URL: '/api/v1/chat/media/presigned-url',
  MESSAGE_REACTIONS: (messageId: string) => `/api/v1/chat/messages/${messageId}/reactions`,
} as const;
