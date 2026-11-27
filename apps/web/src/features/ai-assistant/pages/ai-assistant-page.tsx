import { AlertTriangle, Plus, RotateCcw, Send, Sparkles, User } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { useAuthStore } from '@/entities/session';
import {
  useClearAiConversation,
  useSendAiMessage,
  useVendorAiQuota,
  useVerifyVendorAiPurchase,
} from '@/features/ai-assistant/api/use-ai-assistant';
import { EntityCard } from '@/features/ai-assistant/components/entity-card';
import { FormattedAiContent } from '@/features/ai-assistant/components/formatted-ai-content';
import { VendorAiPackageModal } from '@/features/ai-assistant/components/vendor-ai-package-modal';
import type { AiPersona, ChatMessageItem } from '@/features/ai-assistant/types';
import { cn } from '@/lib/utils';
import { Spinner, useToast } from '@/shared/ui';

interface StarterPrompt {
  title: string;
  query: string;
}

const VENDOR_STARTER_PROMPTS: StarterPrompt[] = [
  {
    title: 'Báo cáo doanh số 7 ngày qua',
    query: 'Báo cáo doanh số và số lượng đơn hàng của shop tôi trong 7 ngày qua?',
  },
  {
    title: 'Top sản phẩm bán chạy nhất',
    query: 'Sản phẩm nào đang bán chạy nhất của gian hàng tôi và đã bán được bao nhiêu lượt?',
  },
  {
    title: 'Đề xuất chiến lược tuần tới',
    query:
      'Đề xuất chiến lược kinh doanh và ngành hàng OCOP tiềm năng cho gian hàng trong tuần tới?',
  },
];

const ADMIN_STARTER_PROMPTS: StarterPrompt[] = [
  {
    title: 'Tổng quan GMV hôm nay',
    query: 'Báo cáo tổng quan GMV toàn sàn, số lượng đơn hàng và tình hình vận hành hôm nay?',
  },
  {
    title: 'Số dư quỹ tạm giữ (Escrow)',
    query: 'Báo cáo tổng quan GMV toàn sàn, số dư quỹ Escrow đang tạm giữ đối soát?',
  },
  {
    title: 'Hồ sơ HTX chờ duyệt',
    query: 'Kiểm tra xem hiện tại có hồ sơ hợp tác xã nào đang chờ duyệt hay không?',
  },
];

export interface AiAssistantPageProps {
  persona?: AiPersona;
}

export function AiAssistantPage({ persona: propPersona }: AiAssistantPageProps) {
  const location = useLocation();
  const user = useAuthStore((s) => s.user);

  const activePersona: AiPersona =
    propPersona ?? (location.pathname.startsWith('/admin') ? 'ADMIN_COPILOT' : 'VENDOR_STRATEGIST');

  const isVendor = activePersona === 'VENDOR_STRATEGIST';
  const starterPrompts = isVendor ? VENDOR_STARTER_PROMPTS : ADMIN_STARTER_PROMPTS;

  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [inputText, setInputText] = useState('');
  const [isPackageModalOpen, setIsPackageModalOpen] = useState(false);

  const { data: quotaDetails, isLoading: isQuotaLoading } = useVendorAiQuota({
    enabled: isVendor,
  });

  const remainingCredits = quotaDetails?.quota.remainingCredits;
  const isQuotaExceeded = isVendor && typeof remainingCredits === 'number' && remainingCredits <= 0;

  const sendMutation = useSendAiMessage();
  const clearMutation = useClearAiConversation();
  const navigate = useNavigate();
  const verifyMutation = useVerifyVendorAiPurchase();
  const { showToast } = useToast();
  const processedOrderCodeRef = useRef<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Check URL query parameters upon returning from PayOS
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const paymentStatus = params.get('payment');
    const orderCode = params.get('orderCode');

    if (!paymentStatus && !orderCode) return;

    if (paymentStatus === 'success' && orderCode) {
      if (processedOrderCodeRef.current === orderCode) return;
      processedOrderCodeRef.current = orderCode;

      // Immediately clear URL search params using navigate to prevent repeated execution on re-renders
      void navigate(location.pathname, { replace: true });

      showToast({
        type: 'info',
        title: 'Đang xác thực',
        message: 'Hệ thống đang kiểm tra trạng thái thanh toán từ PayOS...',
      });

      verifyMutation.mutate(orderCode, {
        onSuccess: (res) => {
          if (res.success) {
            showToast({
              type: 'success',
              title: 'Nạp lượt thành công',
              message: res.message,
            });
          } else {
            showToast({
              type: 'info',
              title: 'Chờ thanh toán',
              message: res.message,
            });
          }
        },
        onError: (err) => {
          showToast({
            type: 'error',
            title: 'Lỗi xác thực',
            message: err.message || 'Không thể xác thực giao dịch với PayOS.',
          });
        },
      });
    } else if (paymentStatus === 'cancel') {
      const cancelKey = `cancel_${orderCode ?? 'none'}`;
      if (processedOrderCodeRef.current === cancelKey) return;
      processedOrderCodeRef.current = cancelKey;

      void navigate(location.pathname, { replace: true });

      showToast({
        type: 'info',
        title: 'Đã hủy',
        message: 'Giao dịch thanh toán PayOS đã bị hủy.',
      });
    }
  }, [location.pathname, location.search, navigate, showToast, verifyMutation]);

  // Auto scroll to bottom on new messages
  useEffect(() => {
    if (typeof messagesEndRef.current?.scrollIntoView === 'function') {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, sendMutation.isPending]);

  // Focus textarea on page load
  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  const handleSendMessage = (textToSend?: string) => {
    if (isQuotaExceeded) {
      setIsPackageModalOpen(true);
      return;
    }

    const text = (textToSend ?? inputText).trim();
    if (!text || sendMutation.isPending) return;

    const userMsg: ChatMessageItem = {
      id: 'usr-' + String(Date.now()),
      sender: 'user',
      content: text,
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputText('');

    const targetConvId = conversationId ?? crypto.randomUUID();
    if (!conversationId) {
      setConversationId(targetConvId);
    }

    sendMutation.mutate(
      {
        message: text,
        persona: activePersona,
        ...(targetConvId ? { conversationId: targetConvId } : {}),
      },
      {
        onSuccess: (data) => {
          setConversationId(data.conversationId);
          const assistantMsg: ChatMessageItem = {
            id: 'ai-' + String(Date.now()),
            sender: 'assistant',
            content: data.answerMarkdown,
            timestamp: new Date().toISOString(),
            cards: data.cards,
            citations: data.citations,
            isFallback: data.isFallback,
          };
          setMessages((prev) => [...prev, assistantMsg]);
        },
        onError: (error) => {
          if (error.code === 'AI_QUOTA_EXCEEDED') {
            setIsPackageModalOpen(true);
            const quotaMsg: ChatMessageItem = {
              id: 'err-' + String(Date.now()),
              sender: 'assistant',
              content:
                'Gian hàng của bạn đã hết lượt hỏi AIPify. Vui lòng nạp thêm gói lượt để tiếp tục nhận hỗ trợ phân tích chuyên sâu nhé!',
              timestamp: new Date().toISOString(),
            };
            setMessages((prev) => [...prev, quotaMsg]);
            return;
          }
          const errorMsg: ChatMessageItem = {
            id: 'err-' + String(Date.now()),
            sender: 'assistant',
            content: 'Có lỗi xảy ra khi kết nối tới AIPify. Vui lòng thử lại sau giây lát nhé!',
            timestamp: new Date().toISOString(),
          };
          setMessages((prev) => [...prev, errorMsg]);
        },
      },
    );
  };

  const handleClearChat = () => {
    if (messages.length === 0) return;
    if (window.confirm('Bạn có chắc muốn bắt đầu cuộc trò chuyện mới?')) {
      if (conversationId) {
        clearMutation.mutate(conversationId);
      }
      setConversationId(undefined);
      setMessages([]);
      textareaRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  return (
    <div className="bg-background flex h-full min-h-0 w-full flex-col">
      {/* ── Top Header ── */}
      <header className="border-border/60 bg-card flex h-14 shrink-0 items-center justify-between border-b px-4 sm:px-8">
        <div className="flex items-center gap-3">
          <div className="border-primary/20 bg-primary/5 flex size-9 shrink-0 items-center justify-center rounded-full border p-1">
            <img src="/logo-ocopify-emblem.svg" alt="AIPify" className="size-6 object-contain" />
          </div>
          <div>
            <h1 className="text-foreground text-sm font-bold">AIPify</h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isVendor && quotaDetails?.quota && (
            <div className="flex items-center gap-2">
              <div
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold',
                  (remainingCredits ?? 0) > 3
                    ? 'border-success-border bg-success-light text-success'
                    : (remainingCredits ?? 0) > 0
                      ? 'border-warning-border bg-warning-light text-warning'
                      : 'border-destructive-border bg-destructive-light text-destructive',
                )}
              >
                <Sparkles className="size-3.5" />
                <span>AI: {remainingCredits} lượt</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsPackageModalOpen(true);
                }}
                className="hover:bg-primary/10 border-primary/30 bg-primary/5 text-primary inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors"
                title="Mua thêm gói lượt AI"
              >
                <Plus className="size-3" />
                <span>Mua thêm lượt</span>
              </button>
            </div>
          )}

          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleClearChat}
              className="hover:bg-muted text-muted-foreground hover:text-foreground border-border/60 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs transition-colors"
              title="Bắt đầu cuộc trò chuyện mới"
            >
              <RotateCcw className="size-3.5" />
              <span>Cuộc trò chuyện mới</span>
            </button>
          )}
        </div>
      </header>

      {/* ── Chat Messages Stream (Centered Max-w-3xl) ── */}
      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-3xl space-y-4">
          {messages.length === 0 ? (
            <div className="my-10 flex flex-col items-center justify-center text-center">
              <div className="border-primary/20 bg-card shadow-raised mb-4 flex size-16 items-center justify-center rounded-2xl border p-3">
                <img
                  src="/logo-ocopify-emblem.svg"
                  alt="AIPify"
                  className="size-10 object-contain"
                />
              </div>
              <h2 className="text-foreground text-base font-bold">Xin chào! Tôi là AIPify</h2>
              <p className="text-muted-foreground mt-1.5 max-w-md text-xs leading-relaxed">
                {isVendor
                  ? 'Tôi có thể hỗ trợ bạn kiểm tra doanh số bán hàng, đơn hàng gần đây, kiểm tra sản phẩm bán chạy, cảnh báo tồn kho và gợi ý chiến lược kinh doanh.'
                  : 'Tôi có thể báo cáo số liệu toàn hệ thống, theo dõi số dư quỹ Escrow, rủi ro đơn hàng và hỗ trợ xét duyệt hồ sơ hợp tác xã.'}
              </p>

              {/* Starter Prompt Cards */}
              <div className="mt-6 grid w-full max-w-lg grid-cols-1 gap-2.5 sm:grid-cols-3">
                {starterPrompts.map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => {
                      handleSendMessage(item.query);
                    }}
                    className="border-border/70 bg-card hover:border-primary/50 hover:shadow-raised flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-all active:scale-[0.98]"
                  >
                    <span className="text-foreground line-clamp-1 text-xs font-semibold">
                      {item.title}
                    </span>
                    <span className="text-muted-foreground text-[11px]">Hỏi ngay →</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.sender === 'user';
              return (
                <div
                  key={msg.id}
                  className={cn(
                    'group flex w-full gap-2.5 sm:gap-3',
                    isUser ? 'justify-end' : 'justify-start',
                  )}
                >
                  {/* Left Avatar for AIPify */}
                  {!isUser && (
                    <div className="border-primary/20 bg-primary/5 flex size-8 shrink-0 items-center justify-center rounded-full border p-1">
                      <img
                        src="/logo-ocopify-emblem.svg"
                        alt="AIPify"
                        className="size-5 object-contain"
                      />
                    </div>
                  )}

                  {/* Bubble Container */}
                  <div
                    className={cn(
                      'flex max-w-[88%] flex-col sm:max-w-[82%]',
                      isUser ? 'items-end' : 'items-start',
                    )}
                  >
                    <div
                      className={cn(
                        'shadow-raised rounded-2xl p-4 text-xs',
                        isUser
                          ? 'rounded-tr-xs bg-primary text-primary-foreground font-medium'
                          : 'border-border/70 rounded-tl-xs bg-card text-foreground border',
                      )}
                    >
                      {isUser ? (
                        <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                      ) : (
                        <FormattedAiContent content={msg.content} />
                      )}

                      {/* Structured Entity Cards (e.g. KPI Grid) */}
                      {msg.cards && msg.cards.length > 0 && (
                        <div className="mt-3 flex flex-col gap-2">
                          {msg.cards.map((card) => {
                            const cardKey =
                              card.type +
                              '-' +
                              (card.title || 'card') +
                              '-' +
                              Object.keys(card.data).join('-');
                            return <EntityCard key={cardKey} card={card} />;
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right Avatar for User */}
                  {isUser && (
                    <div className="bg-primary/10 text-primary flex size-8 shrink-0 items-center justify-center rounded-full">
                      {user?.fullName ? (
                        <span className="text-xs font-bold uppercase">
                          {user.fullName.charAt(0)}
                        </span>
                      ) : (
                        <User className="size-4" />
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}

          {/* Pending Thinking Indicator */}
          {sendMutation.isPending && (
            <div className="flex items-center gap-2.5">
              <div className="border-primary/20 bg-primary/5 flex size-8 shrink-0 items-center justify-center rounded-full border p-1">
                <img
                  src="/logo-ocopify-emblem.svg"
                  alt="AIPify"
                  className="size-5 object-contain"
                />
              </div>
              <div className="border-border/70 bg-card shadow-raised flex items-center gap-2 rounded-2xl border px-4 py-3 text-xs">
                <Spinner className="text-primary size-3.5" />
                <span className="text-muted-foreground font-medium">AIPify đang trả lời...</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* ── Bottom Composer (Centered Max-w-3xl) ── */}
      <div className="border-border/60 bg-card border-t p-3 sm:p-4">
        <div className="mx-auto max-w-3xl">
          {isQuotaExceeded && (
            <div className="border-destructive/30 bg-destructive/5 text-destructive mb-2.5 flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                <AlertTriangle className="size-4 shrink-0" />
                <span>
                  Gian hàng của bạn đã dùng hết lượt AI. Vui lòng mua thêm gói lượt để tiếp tục phân
                  tích doanh số.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsPackageModalOpen(true);
                }}
                className="shrink-0 font-bold underline hover:opacity-80"
              >
                Nạp ngay →
              </button>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="border-border/80 bg-muted/50 focus-within:border-primary/80 focus-within:bg-card focus-within:ring-primary/20 relative flex items-end gap-2 rounded-2xl border p-2 transition-all focus-within:ring-2"
          >
            <textarea
              ref={textareaRef}
              rows={1}
              value={inputText}
              onChange={(e) => {
                setInputText(e.target.value);
              }}
              onKeyDown={handleKeyDown}
              placeholder={
                isQuotaExceeded
                  ? 'Gian hàng đã hết lượt AI. Vui lòng nạp thêm để tiếp tục.'
                  : 'Nhắn tin cho AIPify...'
              }
              disabled={sendMutation.isPending || isQuotaExceeded}
              className="text-foreground placeholder:text-muted-foreground/70 max-h-32 min-h-[40px] flex-1 resize-none bg-transparent px-3 py-2 text-xs focus:outline-none disabled:opacity-50"
            />

            <button
              type="submit"
              disabled={!inputText.trim() || sendMutation.isPending || isQuotaExceeded}
              className="bg-primary text-primary-foreground hover:bg-primary/90 flex size-9 shrink-0 items-center justify-center rounded-xl transition-all disabled:opacity-40"
              aria-label="Gửi tin nhắn"
            >
              <Send className="size-4" />
            </button>
          </form>
        </div>
      </div>

      {/* Vendor AI Top-up Modal */}
      {isVendor && (
        <VendorAiPackageModal
          isOpen={isPackageModalOpen}
          onClose={() => {
            setIsPackageModalOpen(false);
          }}
          quotaDetails={quotaDetails}
          isLoading={isQuotaLoading}
        />
      )}
    </div>
  );
}
