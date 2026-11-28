import { ChevronDown, MessageCircle, Search, User, Volume2, VolumeX, X } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';

import { useAuthStore } from '@/entities/session';
import {
  useSendVendorMessage,
  useToggleMessageReaction,
  useVendorConversations,
  useVendorMessages,
} from '@/features/chat/api/use-chat';
import { ChatComposer } from '@/features/chat/components/chat-composer';
import { ChatMessageBubble } from '@/features/chat/components/chat-message-bubble';
import { ChatTypingIndicator } from '@/features/chat/components/chat-typing-indicator';
import type { SendChatMessageInput } from '@/features/chat/types';
import {
  isChatSoundEnabled,
  playMessageNotificationSound,
  setChatSoundEnabled,
} from '@/features/chat/utils/chat-sound';
import { cn } from '@/lib/utils';

export const VendorChatPage: React.FC = () => {
  const user = useAuthStore((s) => s.user);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [search, setSearch] = useState('');
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  // Queries
  const { data: convsData, isLoading: isLoadingConvs } = useVendorConversations({
    filter,
    search: search.trim() ? search.trim() : undefined,
  });

  const activeConv = useMemo(() => {
    if (!convsData?.conversations) return null;
    return convsData.conversations.find((c) => c.id === selectedConversationId) ?? null;
  }, [convsData, selectedConversationId]);

  // Reset selected conversation when user changes
  useEffect(() => {
    setSelectedConversationId(null);
  }, [user?.id]);

  useEffect(() => {
    if (
      selectedConversationId &&
      convsData?.conversations &&
      !convsData.conversations.some((c) => c.id === selectedConversationId)
    ) {
      setSelectedConversationId(convsData.conversations[0]?.id ?? null);
    }
  }, [convsData, selectedConversationId]);

  // Auto-select first conversation if none selected
  useEffect(() => {
    if (!selectedConversationId && convsData?.conversations && convsData.conversations.length > 0) {
      setSelectedConversationId(convsData.conversations[0]?.id ?? null);
    }
  }, [convsData, selectedConversationId]);

  const { data: messages = [], isLoading: isLoadingMessages } =
    useVendorMessages(selectedConversationId);
  const sendVendorMsgMutation = useSendVendorMessage(selectedConversationId);
  const toggleReactionMutation = useToggleMessageReaction(selectedConversationId);

  // Sound notification state & mute toggle
  const [soundEnabled, setSoundEnabled] = useState(isChatSoundEnabled());
  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    setChatSoundEnabled(next);
  };

  const prevMessagesCountRef = useRef(messages.length);
  const isInitialLoadRef = useRef(true);

  // Play sound when incoming message from CUSTOMER arrives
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
      if (latestMsg?.senderRole === 'CUSTOMER') {
        playMessageNotificationSound();
        setIsCustomerTyping(false);
      }
      prevMessagesCountRef.current = messages.length;
    }
  }, [messages]);

  // Typing indicator simulation when customer interacts
  const [isCustomerTyping, setIsCustomerTyping] = useState(false);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const timer = typingTimerRef.current;
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, []);

  const handleScroll = () => {
    if (!scrollContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current;
    const isScrolledUp = scrollHeight - scrollTop - clientHeight > 120;
    setShowScrollBottom(isScrolledUp);
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    setShowScrollBottom(false);
  };

  // Scroll to bottom on messages update if not reviewing history
  useEffect(() => {
    if (messages.length > 0 && !showScrollBottom) {
      if (typeof messagesEndRef.current?.scrollIntoView === 'function') {
        messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
      }
    }
  }, [messages, showScrollBottom]);

  // Reset scroll state when changing conversation
  useEffect(() => {
    setShowScrollBottom(false);
  }, [selectedConversationId]);

  const handleSendMessage = (payload: SendChatMessageInput) => {
    sendVendorMsgMutation.mutate(payload);
  };

  const conversations = convsData?.conversations ?? [];
  const totalUnread = convsData?.totalUnreadCount ?? 0;
  const totalConvs = conversations.length;

  return (
    <div className="bg-background flex h-full min-h-0 w-full flex-row overflow-hidden">
      {/* Left Column: Conversations List */}
      <div className="sm:w-88 border-border/60 bg-card flex w-80 shrink-0 flex-col border-r">
        {/* Search & Filter Bar */}
        <div className="border-border/40 bg-card space-y-2 border-b p-3">
          <div className="relative">
            <Search className="text-muted-foreground absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Tìm khách hàng..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
              }}
              className="border-border/60 bg-muted/40 text-foreground placeholder:text-muted-foreground focus:bg-card focus:ring-primary w-full rounded-xl border py-2 pl-9 pr-8 text-xs transition-colors focus:outline-none focus:ring-1"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                }}
                className="text-muted-foreground hover:text-foreground absolute right-2.5 top-1/2 -translate-y-1/2"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Segmented Control */}
          <div className="bg-muted/50 flex gap-1 rounded-xl p-1">
            <button
              type="button"
              onClick={() => {
                setFilter('all');
              }}
              className={cn(
                'flex-1 rounded-md px-2 py-1.5 text-center text-xs font-medium transition-all',
                filter === 'all'
                  ? 'bg-card text-foreground shadow-raised font-semibold'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              Tất cả ({totalConvs})
            </button>
            <button
              type="button"
              onClick={() => {
                setFilter('unread');
              }}
              className={cn(
                'flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-center text-xs font-medium transition-all',
                filter === 'unread'
                  ? 'bg-card text-foreground shadow-raised font-semibold'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <span>Chưa đọc</span>
              {totalUnread > 0 && (
                <span className="py-0.2 bg-destructive text-destructive-foreground rounded-full px-1.5 text-[10px] font-bold">
                  {totalUnread}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* List of Customer Conversations */}
        <div className="bg-card flex-1 space-y-1 overflow-y-auto p-2">
          {isLoadingConvs ? (
            <div className="text-muted-foreground p-8 text-center text-xs">
              Đang tải danh sách cuộc trò chuyện...
            </div>
          ) : conversations.length === 0 ? (
            <div className="text-muted-foreground p-8 text-center text-xs leading-relaxed">
              {filter === 'unread'
                ? 'Không có cuộc trò chuyện nào chưa đọc.'
                : 'Chưa có cuộc trò chuyện nào với khách hàng.'}
            </div>
          ) : (
            conversations.map((conv) => {
              const isActive = conv.id === selectedConversationId;
              const formattedTime = new Date(conv.lastMessageAt).toLocaleDateString('vi-VN', {
                month: 'numeric',
                day: 'numeric',
              });

              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => {
                    setSelectedConversationId(conv.id);
                  }}
                  className={cn(
                    'flex w-full cursor-pointer items-start gap-3 rounded-xl p-3 text-left transition-all',
                    isActive
                      ? 'bg-primary/10 text-foreground font-medium'
                      : 'bg-card text-foreground hover:bg-muted/60',
                  )}
                >
                  <div
                    className={cn(
                      'relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full transition-colors',
                      isActive ? 'bg-primary/15 text-primary' : 'bg-muted/60 text-muted-foreground',
                    )}
                  >
                    {conv.customer?.avatarUrl ? (
                      <img
                        src={conv.customer.avatarUrl}
                        alt={conv.customer.fullName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <User className="h-4 w-4" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-foreground truncate text-xs font-semibold">
                        {conv.customer?.fullName ?? 'Khách hàng'}
                      </span>
                      <span className="text-muted-foreground shrink-0 text-[10.5px]">
                        {formattedTime}
                      </span>
                    </div>

                    <div className="mt-0.5 flex items-center justify-between gap-1">
                      <p className="text-muted-foreground truncate text-xs">
                        {conv.lastMessagePreview || 'Bắt đầu cuộc trò chuyện'}
                      </p>
                      {conv.vendorUnreadCount > 0 && (
                        <span className="bg-destructive text-destructive-foreground flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full px-1 text-[10px] font-bold">
                          {conv.vendorUnreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Column: Chat Stream & Composer */}
      <div className="bg-background relative flex min-w-0 flex-1 flex-col">
        {selectedConversationId ? (
          <>
            {/* Customer Info Header */}
            <div className="border-border/60 bg-card flex h-14 shrink-0 items-center justify-between border-b px-5">
              <div className="flex items-center gap-3">
                <div className="bg-muted border-border flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border">
                  {activeConv?.customer?.avatarUrl ? (
                    <img
                      src={activeConv.customer.avatarUrl}
                      alt="Avatar"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <User className="text-muted-foreground h-4 w-4" />
                  )}
                </div>
                <div>
                  <h2 className="text-foreground text-sm font-semibold">
                    {activeConv?.customer?.fullName ?? 'Khách hàng'}
                  </h2>
                  {activeConv?.customer?.email && (
                    <p className="text-muted-foreground text-[11px]">{activeConv.customer.email}</p>
                  )}
                </div>
              </div>

              {/* Sound Notification Mute/Unmute Toggle */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleSound}
                  title={soundEnabled ? 'Tắt âm thanh thông báo' : 'Bật âm thanh thông báo'}
                  aria-label={soundEnabled ? 'Tắt âm thanh thông báo' : 'Bật âm thanh thông báo'}
                  className="border-border/60 text-muted-foreground hover:text-foreground hover:bg-muted/50 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border transition-colors"
                >
                  {soundEnabled ? (
                    <Volume2 className="text-primary h-4 w-4" />
                  ) : (
                    <VolumeX className="text-muted-foreground h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Messages Stream */}
            <div
              ref={scrollContainerRef}
              onScroll={handleScroll}
              className="flex-1 space-y-1 overflow-y-auto p-4 sm:p-5"
            >
              {isLoadingMessages ? (
                <div className="text-muted-foreground flex h-full items-center justify-center text-xs">
                  Đang tải tin nhắn...
                </div>
              ) : messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center space-y-2 p-6 text-center">
                  <MessageCircle className="text-muted-foreground/40 h-10 w-10" />
                  <p className="text-foreground text-sm font-semibold">
                    Chưa có tin nhắn trong cuộc trò chuyện này
                  </p>
                </div>
              ) : (
                messages.map((msg) => (
                  <ChatMessageBubble
                    key={msg.id}
                    message={msg}
                    isSelf={msg.senderRole === 'VENDOR'}
                    senderName={
                      msg.senderRole === 'CUSTOMER'
                        ? (activeConv?.customer?.fullName ?? 'Khách hàng')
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
              {isCustomerTyping && (
                <ChatTypingIndicator senderName={activeConv?.customer?.fullName ?? 'Khách hàng'} />
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Vendor Composer with centered Scroll to bottom button */}
            <div className="relative">
              {showScrollBottom && (
                <button
                  type="button"
                  onClick={scrollToBottom}
                  aria-label="Cuộn xuống tin nhắn mới nhất"
                  title="Cuộn xuống tin nhắn mới nhất"
                  className="bg-card text-foreground border-border hover:bg-muted/80 shadow-floating animate-in fade-in zoom-in-90 group absolute -top-11 left-1/2 z-20 flex h-9 w-9 -translate-x-1/2 cursor-pointer items-center justify-center rounded-full border transition-all duration-200"
                >
                  <ChevronDown className="text-muted-foreground group-hover:text-foreground h-5 w-5 transition-transform group-hover:translate-y-0.5" />
                </button>
              )}

              <ChatComposer
                perspective="VENDOR"
                onSendMessage={handleSendMessage}
                isSending={sendVendorMsgMutation.isPending}
                placeholder="Nhập nội dung phản hồi khách hàng..."
              />
            </div>
          </>
        ) : (
          <div className="flex h-full flex-col items-center justify-center space-y-2 p-8 text-center">
            <MessageCircle className="text-muted-foreground/40 h-10 w-10" />
            <h2 className="text-foreground text-sm font-semibold">
              Chọn một cuộc trò chuyện để bắt đầu tư vấn
            </h2>
          </div>
        )}
      </div>
    </div>
  );
};
