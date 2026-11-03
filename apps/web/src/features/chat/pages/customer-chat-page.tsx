import {
  ChevronDown,
  ExternalLink,
  MessageCircle,
  Package,
  Search,
  Store,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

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
import { StorefrontHeader } from '@/features/home';
import { cn } from '@/lib/utils';

export const CustomerChatPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const vendorParam = searchParams.get('vendor');
  const productIdParam = searchParams.get('productId');
  const orderCodeParam = searchParams.get('orderCode');

  const { draftProduct, draftOrderCode, clearDraftProduct, selectConversation } =
    useChatDockStore();

  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [search, setSearch] = useState('');
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const user = useAuthStore((s) => s.user);

  // Queries & Mutations
  const { data: convsData, isLoading: isLoadingConvs } = useCustomerConversations();
  const startConversationMutation = useStartConversation();
  const toggleReactionMutation = useToggleMessageReaction(selectedConversationId);

  // Reset selected conversation when user changes (e.g. switch customer accounts without F5)
  useEffect(() => {
    setSelectedConversationId(null);
  }, [user?.id]);

  // If currently selected conversation does not exist in user's loaded conversations, reset or auto-select first
  useEffect(() => {
    if (
      selectedConversationId &&
      convsData?.conversations &&
      !convsData.conversations.some((c) => c.id === selectedConversationId)
    ) {
      setSelectedConversationId(convsData.conversations[0]?.id ?? null);
    }
  }, [convsData, selectedConversationId]);

  const activeConv = useMemo(() => {
    if (!convsData?.conversations) return null;
    return convsData.conversations.find((c) => c.id === selectedConversationId) ?? null;
  }, [convsData, selectedConversationId]);

  // Handle URL query param `vendor` (direct from product or shop page)
  useEffect(() => {
    if (!vendorParam) return;

    if (convsData?.conversations) {
      const match = convsData.conversations.find(
        (c) => c.vendor?.slug === vendorParam || c.vendorId === vendorParam,
      );

      if (match) {
        if (selectedConversationId !== match.id) {
          setSelectedConversationId(match.id);
          selectConversation(match.id, match.vendor);
        }
        return;
      }
    }

    // If conversation doesn't exist yet, start it
    if (!startConversationMutation.isPending && !selectedConversationId) {
      startConversationMutation.mutate(
        {
          vendorSlug: vendorParam,
          productId: productIdParam ?? draftProduct?.id ?? undefined,
          productPayload: draftProduct ?? undefined,
          orderCode: orderCodeParam ?? draftOrderCode ?? undefined,
        },
        {
          onSuccess: (newConv) => {
            setSelectedConversationId(newConv.id);
            selectConversation(newConv.id, newConv.vendor);
          },
        },
      );
    }
  }, [
    vendorParam,
    productIdParam,
    orderCodeParam,
    draftProduct,
    draftOrderCode,
    convsData,
    selectedConversationId,
    selectConversation,
    startConversationMutation,
  ]);

  // Auto-select first conversation if none selected and no vendor param
  useEffect(() => {
    if (
      !selectedConversationId &&
      !vendorParam &&
      convsData?.conversations &&
      convsData.conversations.length > 0
    ) {
      setSelectedConversationId(convsData.conversations[0]?.id ?? null);
    }
  }, [convsData, selectedConversationId, vendorParam]);

  const { data: messages = [], isLoading: isLoadingMessages } =
    useCustomerMessages(selectedConversationId);
  const sendMessageMutation = useSendCustomerMessage(selectedConversationId);

  // Sound notification state & mute toggle
  const [soundEnabled, setSoundEnabled] = useState(isChatSoundEnabled());
  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    setChatSoundEnabled(next);
  };

  const prevMessagesCountRef = useRef(messages.length);
  const isInitialLoadRef = useRef(true);

  // Play notification chime when new incoming message from VENDOR arrives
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

  // Scroll to bottom on new messages if user is not reviewing history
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
    sendMessageMutation.mutate(payload);
    // Simulate vendor typing a response
    setIsVendorTyping(true);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      setIsVendorTyping(false);
    }, 2800);
  };

  const totalUnread = convsData?.totalUnreadCount ?? 0;
  const totalConvs = convsData?.conversations.length ?? 0;

  const filteredConversations = useMemo(() => {
    let list = convsData?.conversations ?? [];
    if (filter === 'unread') {
      list = list.filter((c) => c.customerUnreadCount > 0);
    }
    if (!search.trim()) return list;
    const q = search.toLowerCase();
    return list.filter(
      (c) =>
        Boolean(c.vendor?.name.toLowerCase().includes(q)) ||
        c.lastMessagePreview.toLowerCase().includes(q),
    );
  }, [convsData?.conversations, filter, search]);

  const activeOrderRef = draftOrderCode ?? orderCodeParam ?? null;

  return (
    <div className="bg-background flex h-screen flex-col overflow-hidden">
      <StorefrontHeader />

      <div className="flex min-h-0 w-full flex-1 overflow-hidden">
        {/* Left Column: Conversations List */}
        <div className="sm:w-88 border-border/60 flex w-80 shrink-0 flex-col border-r bg-white">
          {/* Search & Filter Bar */}
          <div className="border-border/40 space-y-2 border-b bg-white p-3">
            <div className="relative">
              <Search className="text-muted-foreground absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Tìm cửa hàng..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                }}
                className="border-border/60 bg-muted/30 placeholder:text-muted-foreground focus:ring-primary w-full rounded-xl border py-2 pl-9 pr-8 text-xs transition-colors focus:bg-white focus:outline-none focus:ring-1"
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
            <div className="bg-muted/40 flex gap-1 rounded-xl p-1">
              <button
                type="button"
                onClick={() => {
                  setFilter('all');
                }}
                className={cn(
                  'flex-1 rounded-md px-2 py-1.5 text-center text-xs font-medium transition-all',
                  filter === 'all'
                    ? 'text-foreground shadow-2xs bg-white font-semibold'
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
                    ? 'text-foreground shadow-2xs bg-white font-semibold'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <span>Chưa đọc</span>
                {totalUnread > 0 && (
                  <span className="py-0.2 rounded-full bg-red-500 px-1.5 text-[10px] font-bold text-white">
                    {totalUnread}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* List of Store Conversations */}
          <div className="flex-1 space-y-1 overflow-y-auto bg-white p-2">
            {isLoadingConvs ? (
              <div className="text-muted-foreground p-8 text-center text-xs">
                Đang tải danh sách cuộc trò chuyện...
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="text-muted-foreground p-8 text-center text-xs leading-relaxed">
                {filter === 'unread'
                  ? 'Không có cuộc trò chuyện nào chưa đọc.'
                  : 'Chưa có cuộc trò chuyện nào. Bạn có thể bấm "Tư vấn trực tiếp" tại trang sản phẩm để bắt đầu!'}
              </div>
            ) : (
              filteredConversations.map((conv) => {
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
                      selectConversation(conv.id, conv.vendor);
                    }}
                    className={cn(
                      'flex w-full cursor-pointer items-start gap-3 rounded-xl p-3 text-left transition-all',
                      isActive
                        ? 'bg-primary/10 text-foreground font-medium'
                        : 'hover:bg-primary/[0.04] text-foreground bg-white',
                    )}
                  >
                    <div
                      className={cn(
                        'relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full transition-colors',
                        isActive
                          ? 'bg-primary/15 text-primary'
                          : 'bg-muted/60 text-muted-foreground',
                      )}
                    >
                      {conv.vendor?.logoUrl ? (
                        <img
                          src={conv.vendor.logoUrl}
                          alt={conv.vendor.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Store className="h-4 w-4" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-foreground truncate text-xs font-semibold">
                          {conv.vendor?.name ?? 'Cửa hàng'}
                        </span>
                        <span className="text-muted-foreground shrink-0 text-[10.5px]">
                          {formattedTime}
                        </span>
                      </div>

                      {conv.vendor?.addressProvince && (
                        <p className="text-muted-foreground truncate text-[11px]">
                          {conv.vendor.addressProvince}
                        </p>
                      )}

                      <div className="mt-0.5 flex items-center justify-between gap-1">
                        <p className="text-muted-foreground truncate text-xs">
                          {conv.lastMessagePreview || 'Bắt đầu cuộc trò chuyện'}
                        </p>
                        {conv.customerUnreadCount > 0 && (
                          <span className="flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                            {conv.customerUnreadCount}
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
              {/* Store Header */}
              <div className="border-border/60 flex h-14 shrink-0 items-center justify-between border-b bg-white px-5">
                <div className="flex items-center gap-3">
                  <div className="bg-muted border-border flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border">
                    {activeConv?.vendor?.logoUrl ? (
                      <img
                        src={activeConv.vendor.logoUrl}
                        alt="Logo"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Store className="text-muted-foreground h-4 w-4" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-foreground text-sm font-semibold">
                        {activeConv?.vendor?.name ?? 'Cửa hàng'}
                      </h2>
                      {activeConv?.vendor?.addressProvince && (
                        <span className="text-muted-foreground text-[11px]">
                          • {activeConv.vendor.addressProvince}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {/* Sound Notification Mute/Unmute Toggle */}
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

                  {activeConv?.vendor?.slug && (
                    <Link
                      to={`/vendors/${activeConv.vendor.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-muted-foreground hover:text-foreground border-border hover:bg-muted/50 inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors"
                    >
                      <span>Xem gian hàng</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  )}
                </div>
              </div>

              {/* Order Context Banner if attached */}
              {activeOrderRef && (
                <div className="bg-muted/40 border-border text-foreground flex shrink-0 items-center justify-between border-b px-4 py-2 text-xs">
                  <div className="flex items-center gap-2">
                    <Package className="text-primary h-4 w-4 shrink-0" />
                    <span>
                      Đang trao đổi về đơn hàng <strong>#{activeOrderRef}</strong>
                    </span>
                  </div>
                  <Link
                    to={`/profile/orders?search=${activeOrderRef}`}
                    className="text-primary text-[11px] font-medium hover:underline"
                  >
                    Chi tiết đơn →
                  </Link>
                </div>
              )}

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
                      Bắt đầu cuộc trò chuyện với Cửa hàng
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
                  <ChatTypingIndicator senderName={activeConv?.vendor?.name ?? 'Cửa hàng'} />
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Customer Composer with centered Scroll to bottom button */}
              <div className="relative">
                {showScrollBottom && (
                  <button
                    type="button"
                    onClick={scrollToBottom}
                    aria-label="Cuộn xuống tin nhắn mới nhất"
                    title="Cuộn xuống tin nhắn mới nhất"
                    className="dark:bg-card text-foreground border-border hover:bg-muted/80 animate-in fade-in zoom-in-90 group absolute -top-11 left-1/2 z-20 flex h-9 w-9 -translate-x-1/2 cursor-pointer items-center justify-center rounded-full border bg-white shadow-md transition-all duration-200 hover:shadow-lg"
                  >
                    <ChevronDown className="text-muted-foreground group-hover:text-foreground h-5 w-5 transition-transform group-hover:translate-y-0.5" />
                  </button>
                )}

                <ChatComposer
                  perspective="CUSTOMER"
                  onSendMessage={handleSendMessage}
                  isSending={sendMessageMutation.isPending}
                  draftProduct={draftProduct}
                  onClearDraftProduct={clearDraftProduct}
                  orderCodeRef={activeOrderRef}
                />
              </div>
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center space-y-2 p-8 text-center">
              <MessageCircle className="text-muted-foreground/40 h-10 w-10" />
              <h2 className="text-foreground text-sm font-semibold">
                Chọn một cửa hàng để bắt đầu tư vấn
              </h2>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
