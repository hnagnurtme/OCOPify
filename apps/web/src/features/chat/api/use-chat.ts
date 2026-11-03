/* eslint-disable no-restricted-globals */
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { useAuthStore } from '@/entities/session';
import { CHAT_ENDPOINTS } from '@/features/chat/endpoints';
import type {
  ChatConversationItem,
  ChatMessage,
  SendChatMessageInput,
  StartConversationPayload,
} from '@/features/chat/types';
import { rawRequest, type ApiError } from '@/lib/http/client';

export const CHAT_KEYS = {
  customerConversations: (userId?: string | null) =>
    ['chat', 'customer', userId ?? 'anonymous', 'conversations'] as const,
  customerMessages: (convId: string | null, userId?: string | null) =>
    ['chat', 'customer', userId ?? 'anonymous', 'messages', convId] as const,
  vendorConversations: (
    query?: { filter?: string | undefined; search?: string | undefined },
    vendorId?: string | null,
  ) => ['chat', 'vendor', vendorId ?? 'anonymous', 'conversations', query] as const,
  vendorMessages: (convId: string | null, vendorId?: string | null) =>
    ['chat', 'vendor', vendorId ?? 'anonymous', 'messages', convId] as const,
};

async function putToStorage(url: string, file: File): Promise<void> {
  const response = await fetch(url, {
    method: 'PUT',
    body: file,
    headers: {
      'Content-Type': file.type,
    },
  });

  if (!response.ok) {
    throw new Error(`Upload ảnh lên kho lưu trữ thất bại: ${response.statusText}`);
  }
}

/**
 * 1. Khách hàng: Lấy danh sách hội thoại với Cửa hàng
 */
export function useCustomerConversations(): UseQueryResult<
  { conversations: ChatConversationItem[]; totalUnreadCount: number },
  ApiError
> {
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');

  return useQuery({
    queryKey: CHAT_KEYS.customerConversations(user?.id),
    queryFn: () =>
      rawRequest<{
        conversations: ChatConversationItem[];
        totalUnreadCount: number;
      }>(CHAT_ENDPOINTS.CONVERSATIONS, { method: 'GET' }),
    enabled: isAuthenticated && Boolean(user?.id),
    staleTime: 0,
    refetchInterval: 15_000,
  });
}

/**
 * 2. Khách hàng: Bắt đầu hoặc mở lại cuộc trò chuyện với Cửa hàng
 */
export function useStartConversation(): UseMutationResult<
  ChatConversationItem,
  ApiError,
  StartConversationPayload
> {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload) =>
      rawRequest<ChatConversationItem>(CHAT_ENDPOINTS.CONVERSATIONS, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['chat', 'customer'] });
    },
  });
}

/**
 * 3. Khách hàng: Lấy danh sách tin nhắn trong một cuộc hội thoại (Smart Polling 3s)
 */
export function useCustomerMessages(
  conversationId: string | null,
): UseQueryResult<ChatMessage[], ApiError> {
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');

  return useQuery({
    queryKey: CHAT_KEYS.customerMessages(conversationId, user?.id),
    queryFn: () =>
      rawRequest<ChatMessage[]>(
        `${CHAT_ENDPOINTS.CONVERSATIONS}/${conversationId ?? ''}/messages`,
        {
          method: 'GET',
        },
      ),
    enabled: isAuthenticated && Boolean(user?.id) && Boolean(conversationId),
    staleTime: 0,
    refetchInterval: 3_000,
    refetchIntervalInBackground: false,
  });
}

/**
 * 4. Khách hàng: Gửi tin nhắn mới
 */
export function useSendCustomerMessage(
  conversationId: string | null,
): UseMutationResult<ChatMessage, ApiError, SendChatMessageInput> {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);

  return useMutation({
    mutationFn: (input) => {
      if (!conversationId) {
        throw new Error('Chưa chọn cuộc hội thoại');
      }
      return rawRequest<ChatMessage>(`${CHAT_ENDPOINTS.CONVERSATIONS}/${conversationId}/messages`, {
        method: 'POST',
        body: JSON.stringify(input),
      });
    },
    onMutate: async (newMessage) => {
      if (!conversationId) return;
      const targetKey = CHAT_KEYS.customerMessages(conversationId, user?.id);
      await queryClient.cancelQueries({ queryKey: targetKey });
      const previousMessages = queryClient.getQueryData<ChatMessage[]>(targetKey) ?? [];

      const optimisticMsg: ChatMessage = {
        id: `optimistic-${String(Date.now())}`,
        conversationId,
        senderRole: 'CUSTOMER',
        senderUserId: user?.id ?? 'current-user',
        messageType: newMessage.messageType,
        content: newMessage.content ?? null,
        stickerId: newMessage.stickerId ?? null,
        mediaUrls: newMessage.mediaUrls ?? [],
        productPayload: newMessage.productPayload ?? null,
        orderCodeRef: newMessage.orderCodeRef ?? null,
        isRead: false,
        createdAt: new Date().toISOString(),
      };

      queryClient.setQueryData<ChatMessage[]>(targetKey, [...previousMessages, optimisticMsg]);

      return { previousMessages, targetKey };
    },
    onError: (_err, _vars, context) => {
      if (context?.previousMessages) {
        queryClient.setQueryData(context.targetKey, context.previousMessages);
      }
    },
    onSettled: () => {
      if (conversationId) {
        void queryClient.invalidateQueries({
          queryKey: CHAT_KEYS.customerMessages(conversationId, user?.id),
        });
      }
      void queryClient.invalidateQueries({ queryKey: ['chat', 'customer'] });
    },
  });
}

/**
 * 5. Cửa hàng: Lấy danh sách cuộc hội thoại tư vấn
 */
export function useVendorConversations(
  query: { filter?: 'all' | 'unread' | undefined; search?: string | undefined } = {},
): UseQueryResult<{ conversations: ChatConversationItem[]; totalUnreadCount: number }, ApiError> {
  const user = useAuthStore((s) => s.user);
  const sessionContext = useAuthStore((s) => s.sessionContext);
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');
  const vendorId = sessionContext?.activeVendorId ?? user?.id;

  return useQuery({
    queryKey: CHAT_KEYS.vendorConversations(query, vendorId),
    queryFn: () => {
      const searchParams = new URLSearchParams();
      if (query.filter) searchParams.set('filter', query.filter);
      if (query.search) searchParams.set('search', query.search);
      const queryString = searchParams.toString();
      const url = `${CHAT_ENDPOINTS.VENDOR_CONVERSATIONS}${queryString ? `?${queryString}` : ''}`;
      return rawRequest<{
        conversations: ChatConversationItem[];
        totalUnreadCount: number;
      }>(url, { method: 'GET' });
    },
    enabled: isAuthenticated && Boolean(vendorId),
    staleTime: 0,
    refetchInterval: 5_000,
  });
}

/**
 * 6. Cửa hàng: Lấy tin nhắn của khách trong cuộc hội thoại (Smart Polling 3s)
 */
export function useVendorMessages(
  conversationId: string | null,
): UseQueryResult<ChatMessage[], ApiError> {
  const user = useAuthStore((s) => s.user);
  const sessionContext = useAuthStore((s) => s.sessionContext);
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');
  const vendorId = sessionContext?.activeVendorId ?? user?.id;

  return useQuery({
    queryKey: CHAT_KEYS.vendorMessages(conversationId, vendorId),
    queryFn: () =>
      rawRequest<ChatMessage[]>(
        `${CHAT_ENDPOINTS.VENDOR_CONVERSATIONS}/${conversationId ?? ''}/messages`,
        {
          method: 'GET',
        },
      ),
    enabled: isAuthenticated && Boolean(vendorId) && Boolean(conversationId),
    staleTime: 0,
    refetchInterval: 3_000,
    refetchIntervalInBackground: false,
  });
}

/**
 * 7. Cửa hàng: Gửi tin nhắn phản hồi cho khách
 */
export function useSendVendorMessage(
  conversationId: string | null,
): UseMutationResult<ChatMessage, ApiError, SendChatMessageInput> {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const sessionContext = useAuthStore((s) => s.sessionContext);
  const vendorId = sessionContext?.activeVendorId ?? user?.id;

  return useMutation({
    mutationFn: (input) => {
      if (!conversationId) {
        throw new Error('Chưa chọn cuộc hội thoại');
      }
      return rawRequest<ChatMessage>(
        `${CHAT_ENDPOINTS.VENDOR_CONVERSATIONS}/${conversationId}/messages`,
        {
          method: 'POST',
          body: JSON.stringify(input),
        },
      );
    },
    onMutate: async (newMessage) => {
      if (!conversationId) return;
      const targetKey = CHAT_KEYS.vendorMessages(conversationId, vendorId);
      await queryClient.cancelQueries({ queryKey: targetKey });
      const previousMessages = queryClient.getQueryData<ChatMessage[]>(targetKey) ?? [];

      const optimisticMsg: ChatMessage = {
        id: `optimistic-vendor-${String(Date.now())}`,
        conversationId,
        senderRole: 'VENDOR',
        senderUserId: user?.id ?? 'vendor-user',
        messageType: newMessage.messageType,
        content: newMessage.content ?? null,
        stickerId: newMessage.stickerId ?? null,
        mediaUrls: newMessage.mediaUrls ?? [],
        productPayload: newMessage.productPayload ?? null,
        orderCodeRef: newMessage.orderCodeRef ?? null,
        isRead: false,
        createdAt: new Date().toISOString(),
      };

      queryClient.setQueryData<ChatMessage[]>(targetKey, [...previousMessages, optimisticMsg]);

      return { previousMessages, targetKey };
    },
    onError: (_err, _vars, context) => {
      if (context?.previousMessages) {
        queryClient.setQueryData(context.targetKey, context.previousMessages);
      }
    },
    onSettled: () => {
      if (conversationId) {
        void queryClient.invalidateQueries({
          queryKey: CHAT_KEYS.vendorMessages(conversationId, vendorId),
        });
      }
      void queryClient.invalidateQueries({ queryKey: ['chat', 'vendor'] });
    },
  });
}

/**
 * 8. Upload ảnh trong chat (Presigned URL + Direct R2/S3 Upload)
 */
export function useUploadChatMedia(): UseMutationResult<string, ApiError, File> {
  return useMutation({
    mutationFn: async (file: File) => {
      const presigned = await rawRequest<{
        uploadUrl: string;
        storageKey: string;
        publicUrl: string;
      }>(CHAT_ENDPOINTS.MEDIA_PRESIGNED_URL, {
        method: 'POST',
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type,
          fileSizeBytes: file.size,
        }),
      });

      await putToStorage(presigned.uploadUrl, file);
      return presigned.publicUrl;
    },
  });
}

/**
 * 9. Thả / gỡ cảm xúc tin nhắn (Messenger style)
 */
export function useToggleMessageReaction(
  conversationId?: string | null,
): UseMutationResult<ChatMessage, ApiError, { messageId: string; emoji: string }> {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ messageId, emoji }) =>
      rawRequest<ChatMessage>(CHAT_ENDPOINTS.MESSAGE_REACTIONS(messageId), {
        method: 'POST',
        body: JSON.stringify({ emoji }),
      }),
    onSuccess: (updatedMsg) => {
      if (conversationId) {
        queryClient.setQueriesData<ChatMessage[]>({ queryKey: ['chat'] }, (old = []) =>
          old.map((m) => (m.id === updatedMsg.id ? updatedMsg : m)),
        );
      }
    },
  });
}
