import {
  ChevronDown,
  ExternalLink,
  MessageCircle,
  Minus,
  Search,
  Store,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { useAuthStore } from '@/entities/session';
import {
  useCustomerConversations,
  useCustomerMessages,
  useSendCustomerMessage,
  useStartConversation,
  useToggleMessageReaction,
} from '@/features/chat/api/use-chat';
import { ChatComposer } from '@/features/chat/components/chat-composer';
import { ChatMessageBubble } from '@/features/chat/components/chat-message-bubble';
import { ChatTypingIndicator } from '@/features/chat/components/chat-typing-indicator';
import { useChatDockStore } from '@/features/chat/model/chat-dock-store';
import type { SendChatMessageInput } from '@/features/chat/types';
import {
  isChatSoundEnabled,
  playMessageNotificationSound,
  setChatSoundEnabled,
} from '@/features/chat/utils/chat-sound';
import { cn } from '@/lib/utils';

export const StorefrontChatWidget: React.FC = () => {
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');
  const user = useAuthStore((s) => s.user);

  const {
    isOpen,
    isMinimized,
    activeConversationId,
    targetVendor,
    draftProduct,
    draftOrderCode,
    openDock,
    closeDock,
    toggleMinimize,
    selectConversation,
    clearDraftProduct,
  } = useChatDockStore();

  const [searchQuery, setSearchQuery] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  // Queries & Mutations
  const { data: conversationsData } = useCustomerConversations();
  const startConversationMutation = useStartConversation();

  const activeConv = useMemo(() => {
    if (!conversationsData?.conversations) return null;
    return conversationsData.conversations.find((c) => c.id === activeConversationId) ?? null;
  }, [conversationsData, activeConversationId]);

  // If activeConversationId does not exist in user's loaded conversations, reset it
  useEffect(() => {
    if (
      activeConversationId &&
      conversationsData?.conversations &&
      !conversationsData.conversations.some((c) => c.id === activeConversationId) &&
      !targetVendor
    ) {
      useChatDockStore.getState().selectConversation(null);
    }
  }, [conversationsData, activeConversationId, targetVendor]);

  const { data: messages = [], isLoading: isLoadingMessages } =
    useCustomerMessages(activeConversationId);
  const sendMessageMutation = useSendCustomerMessage(activeConversationId);
  const toggleReactionMutation = useToggleMessageReaction(activeConversationId);

  // Sound notification state & mute toggle
  const [soundEnabled, setSoundEnabled] = useState(isChatSoundEnabled());
  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    setChatSoundEnabled(next);
  };

  const prevMessagesCountRef = useRef(messages.length);
  const isInitialLoadRef = useRef(true);

  // Play sound when incoming message from VENDOR arrives
  useEffect(() => {
    if (isInitialLoadRef.current) {
      if (messages.length > 0) {
        isInitialLoadRef.current = false;
        prevMessagesCountRef.current = messages.length;
      }
      return;
    }

    if (messages.length > prevMessagesCountRef.current) {
      const latestMsg = messages[messages.length - 1];
      if (latestMsg?.senderRole === 'VENDOR') {
        playMessageNotificationSound();
        setIsVendorTyping(false);
      }
      prevMessagesCountRef.current = messages.length;
    }
  }, [messages]);

  // Typing indicator simulation when customer interacts
  const [isVendorTyping, setIsVendorTyping] = useState(false);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const timer = typingTimerRef.current;
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, []);

  // Auto-start or select conversation when targetVendor changes
  useEffect(() => {
    if (!isAuthenticated || !isOpen || !targetVendor) return;

    if (conversationsData?.conversations) {
      const match = conversationsData.conversations.find(
        (c) =>
          Boolean(targetVendor.id && c.vendorId === targetVendor.id) ||
          c.vendor?.slug === targetVendor.slug,
      );

      if (match) {
        if (activeConversationId !== match.id) {
          selectConversation(match.id, targetVendor);
        }
        return;
      }
    }

    // If not found in loaded list, call startOrGetConversation
    if (!startConversationMutation.isPending && !activeConversationId) {
      startConversationMutation.mutate(
        {
          vendorId: targetVendor.id,
          vendorSlug: targetVendor.slug,
          productId: draftProduct?.id,
          productPayload: draftProduct ?? undefined,
          orderCode: draftOrderCode ?? undefined,
        },
        {
          onSuccess: (newConv) => {
            selectConversation(newConv.id, targetVendor);
          },
        },
      );
    }
  }, [
    isAuthenticated,
    isOpen,
    targetVendor,
    conversationsData,
    activeConversationId,
    draftProduct,
    draftOrderCode,
    selectConversation,
    startConversationMutation,
  ]);

  const handleScroll = () => {
    if (!scrollContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current;
    const isScrolledUp = scrollHeight - scrollTop - clientHeight > 100;
    setShowScrollBottom(isScrolledUp);
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    setShowScrollBottom(false);
  };

  // Scroll to bottom on new messages if not reviewing history
  useEffect(() => {
    if (!isMinimized && isOpen && messages.length > 0 && !showScrollBottom) {
      if (typeof messagesEndRef.current?.scrollIntoView === 'function') {
        messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
      }
    }
  }, [messages, isMinimized, isOpen, showScrollBottom]);

  // Reset scroll state when changing active conversation
  useEffect(() => {
    setShowScrollBottom(false);
  }, [activeConversationId]);

  const totalUnreadCount = conversationsData?.totalUnreadCount ?? 0;

  const filteredConversations = useMemo(() => {
    if (!conversationsData?.conversations) return [];
    if (!searchQuery.trim()) return conversationsData.conversations;
    const q = searchQuery.toLowerCase();
    return conversationsData.conversations.filter(
      (c) =>
        Boolean(c.vendor?.name.toLowerCase().includes(q)) ||
        c.lastMessagePreview.toLowerCase().includes(q),
    );
  }, [conversationsData, searchQuery]);

  const handleSendMessage = (payload: SendChatMessageInput) => {
    sendMessageMutation.mutate(payload);
    setIsVendorTyping(true);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      setIsVendorTyping(false);
    }, 2800);
  };

  const handleOpenClick = () => {
    if (!isAuthenticated) {
      void navigate('/login');
      return;
    }
    openDock();
  };

  if (!isAuthenticated && !isOpen) {
    return null;
  }

  // 1. Minimized Floating Button
  if (!isOpen || isMinimized) {
    return (
      <div className="fixed bottom-5 right-5 z-40">
        <button
          type="button"
          onClick={handleOpenClick}
          className="bg-primary hover:bg-primary-hover group relative flex items-center gap-2.5 rounded-full px-4 py-3 text-white shadow-xl transition-all duration-200 hover:scale-105 active:scale-95"
          aria-label="Mở cửa sổ Chat tư vấn"
        >
          <div className="relative">
            <MessageCircle className="h-5 w-5 transition-transform group-hover:rotate-6" />
            {totalUnreadCount > 0 && (
              <span className="shadow-xs absolute -right-2 -top-2 flex h-4 min-w-4 animate-pulse items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                {totalUnreadCount > 99 ? '99+' : totalUnreadCount}
              </span>
            )}
          </div>
          <span className="pr-1 text-sm font-semibold">Chat tư vấn</span>
        </button>
      </div>
    );
  }

  // 2. Expanded 2-Column Chat Window
  return (
    <div
      className="border-border bg-card animate-in zoom-in-95 fixed bottom-4 right-4 z-50 flex h-[560px] max-h-[90vh] w-[740px] max-w-[calc(100vw-32px)] flex-col overflow-hidden rounded-2xl border shadow-2xl duration-200"
      aria-label="Cửa sổ Chat tư vấn"
    >
      {/* Main Container */}
      <div className="divide-border flex h-full min-h-0 divide-x">
        {/* Left Column: Conversations List (240px) */}
        <div className="bg-muted/20 flex w-64 shrink-0 flex-col">
          {/* Header */}
          <div className="border-border border-b p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-foreground text-sm font-bold">Hộp thoại tư vấn</span>
              {totalUnreadCount > 0 && (
                <span className="text-primary text-[11px] font-semibold">
                  {totalUnreadCount} tin chưa đọc
                </span>
              )}
            </div>
            {/* Search Input */}
            <div className="relative">
              <Search className="text-muted-foreground absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Tìm cửa hàng..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                }}
                className="border-border bg-background focus:ring-primary w-full rounded-lg border py-1.5 pl-8 pr-2.5 text-xs focus:outline-none focus:ring-1"
              />
            </div>
          </div>

          {/* List */}
          <div className="divide-border/40 flex-1 divide-y overflow-y-auto">
            {filteredConversations.length === 0 ? (
              <div className="text-muted-foreground p-6 text-center text-xs">
                Chưa có cuộc trò chuyện nào
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const isActive = conv.id === activeConversationId;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => {
                      selectConversation(conv.id, {
                        id: conv.vendor?.id,
                        slug: conv.vendor?.slug ?? '',
                        name: conv.vendor?.name ?? 'Cửa hàng',
                        logoUrl: conv.vendor?.logoUrl ?? null,
                      });
                    }}
                    className={cn(
                      'hover:bg-muted/60 flex w-full items-start gap-2.5 p-3 text-left transition-colors',
                      isActive && 'bg-primary/10 border-l-3 border-l-primary',
                    )}
                  >
                    <div className="bg-primary/10 border-primary/20 relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border">
                      {conv.vendor?.logoUrl ? (
                        <img
                          src={conv.vendor.logoUrl}
                          alt={conv.vendor.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Store className="text-primary h-4 w-4" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <span className="text-foreground truncate text-xs font-semibold">
                          {conv.vendor?.name ?? 'Cửa hàng'}
                        </span>
                        {conv.customerUnreadCount > 0 && (
                          <span className="ml-1 flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                            {conv.customerUnreadCount}
                          </span>
                        )}
                      </div>
                      <p className="text-muted-foreground mt-0.5 truncate text-[11px]">
                        {conv.lastMessagePreview || 'Bắt đầu cuộc trò chuyện'}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Active Conversation Desk */}
        <div className="bg-background relative flex min-w-0 flex-1 flex-col">
          {/* Header */}
          <div className="h-13 border-border bg-card flex items-center justify-between border-b px-4 py-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="bg-primary/10 border-primary/20 flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border">
                {(activeConv?.vendor?.logoUrl ?? targetVendor?.logoUrl) ? (
                  <img
                    src={activeConv?.vendor?.logoUrl ?? targetVendor?.logoUrl ?? ''}
                    alt="Logo"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Store className="text-primary h-4 w-4" />
                )}
              </div>
              <div className="min-w-0">
                <span className="text-foreground block truncate text-xs font-bold">
                  {activeConv?.vendor?.name ?? targetVendor?.name ?? 'Cửa hàng'}
                </span>
                {Boolean(activeConv?.vendor?.slug ?? targetVendor?.slug) && (
                  <Link
                    to={`/vendors/${activeConv?.vendor?.slug ?? targetVendor?.slug ?? ''}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary inline-flex items-center gap-1 text-[10.5px] font-medium hover:underline"
                  >
                    <span>Xem cửa hàng</span>
                    <ExternalLink className="h-2.5 w-2.5" />
                  </Link>
                )}
              </div>
            </div>

            {/* Window Controls */}
            <div className="text-muted-foreground flex items-center gap-1">
              {/* Sound Notification Toggle */}
              <button
                type="button"
                onClick={toggleSound}
                className="hover:bg-muted hover:text-foreground cursor-pointer rounded-lg p-1.5 transition-colors"
                title={soundEnabled ? 'Tắt âm thanh thông báo' : 'Bật âm thanh thông báo'}
                aria-label={soundEnabled ? 'Tắt âm thanh thông báo' : 'Bật âm thanh thông báo'}
              >
                {soundEnabled ? (
                  <Volume2 className="text-primary h-4 w-4" />
                ) : (
                  <VolumeX className="text-muted-foreground h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                onClick={toggleMinimize}
                className="hover:bg-muted hover:text-foreground rounded-lg p-1.5 transition-colors"
                title="Thu nhỏ"
              >
                <Minus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={closeDock}
                className="hover:bg-muted hover:text-foreground rounded-lg p-1.5 transition-colors"
                title="Đóng chat"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Message Stream */}
          <div
            ref={scrollContainerRef}
            onScroll={handleScroll}
            className="flex-1 space-y-1 overflow-y-auto p-4"
          >
            {isLoadingMessages ? (
              <div className="text-muted-foreground flex h-full items-center justify-center text-xs">
                Đang tải tin nhắn...
              </div>
            ) : messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center space-y-2 p-6 text-center">
                <div className="bg-primary/10 text-primary flex h-12 w-12 items-center justify-center rounded-full">
                  <MessageCircle className="h-6 w-6" />
                </div>
                <p className="text-foreground text-xs font-semibold">
                  Bắt đầu cuộc trò chuyện với Cửa hàng
                </p>
                <p className="text-muted-foreground max-w-xs text-[11px] leading-relaxed">
                  Bạn có thể hỏi về nguồn gốc, hạn sử dụng, hoặc gửi kèm sản phẩm bạn đang quan tâm!
                </p>
              </div>
            ) : (
              messages.map((msg) => (
                <ChatMessageBubble
                  key={msg.id}
                  message={msg}
                  isSelf={msg.senderRole === 'CUSTOMER'}
                  senderName={
                    msg.senderRole === 'VENDOR'
                      ? (activeConv?.vendor?.name ?? 'Cửa hàng')
                      : undefined
                  }
                  currentUserId={user?.id}
                  onReact={(messageId, emoji) => {
                    toggleReactionMutation.mutate({ messageId, emoji });
                  }}
                />
              ))
            )}

            {/* Typing Indicator */}
            {isVendorTyping && (
              <ChatTypingIndicator
                senderName={activeConv?.vendor?.name ?? targetVendor?.name ?? 'Cửa hàng'}
              />
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Composer with centered Scroll to bottom button */}
          <div className="relative">
            {showScrollBottom && (
              <button
                type="button"
                onClick={scrollToBottom}
                aria-label="Cuộn xuống tin nhắn mới nhất"
                title="Cuộn xuống tin nhắn mới nhất"
                className="dark:bg-card text-foreground border-border hover:bg-muted/80 animate-in fade-in zoom-in-90 group absolute -top-10 left-1/2 z-20 flex h-8 w-8 -translate-x-1/2 cursor-pointer items-center justify-center rounded-full border bg-white shadow-md transition-all duration-200 hover:shadow-lg"
              >
                <ChevronDown className="text-muted-foreground group-hover:text-foreground h-4 w-4 transition-transform group-hover:translate-y-0.5" />
              </button>
            )}

            <ChatComposer
              perspective="CUSTOMER"
              onSendMessage={handleSendMessage}
              isSending={sendMessageMutation.isPending}
              draftProduct={draftProduct}
              onClearDraftProduct={clearDraftProduct}
              orderCodeRef={draftOrderCode}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
