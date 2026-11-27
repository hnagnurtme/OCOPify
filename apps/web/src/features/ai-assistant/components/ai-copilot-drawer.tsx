import { AlertTriangle, Plus, Send, Sparkles, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';

import {
  useAiAssistantStatus,
  useClearAiConversation,
  useSendAiMessage,
  useVendorAiQuota,
} from '@/features/ai-assistant/api/use-ai-assistant';
import type { AiPersona, ChatMessageItem, SendAiMessageDto } from '@/features/ai-assistant/types';
import { Spinner } from '@/shared/ui';

import { EntityCard } from './entity-card';
import { FormattedAiContent } from './formatted-ai-content';
import { VendorAiPackageModal } from './vendor-ai-package-modal';

function getPersonaFromPath(pathname: string): AiPersona {
  if (pathname.startsWith('/admin')) {
    return 'ADMIN_COPILOT';
  }
  if (pathname.startsWith('/vendor')) {
    return 'VENDOR_STRATEGIST';
  }
  return 'CUSTOMER_CONCIERGE';
}

export function AiCopilotDrawer() {
  const { t } = useTranslation('aiAssistant');
  const location = useLocation();

  const isExcludedRoute =
    ['/login', '/register', '/status'].includes(location.pathname) ||
    location.pathname === '/vendor/ai-assistant' ||
    location.pathname === '/admin/ai-assistant';
  const { data: statusData, isLoading: isStatusLoading } = useAiAssistantStatus({
    enabled: !isExcludedRoute,
  });
  const sendMutation = useSendAiMessage();
  const clearMutation = useClearAiConversation();

  const [isOpen, setIsOpen] = useState(false);
  const [inputMessage, setInputMessage] = useState('');
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const activePersona = getPersonaFromPath(location.pathname);
  const isVendor = activePersona === 'VENDOR_STRATEGIST';
  const [isPackageModalOpen, setIsPackageModalOpen] = useState(false);

  const { data: quotaDetails, isLoading: isQuotaLoading } = useVendorAiQuota({
    enabled: isOpen && isVendor,
  });

  const remainingCredits = quotaDetails?.quota.remainingCredits;
  const isQuotaExceeded = isVendor && typeof remainingCredits === 'number' && remainingCredits <= 0;

  // Auto-scroll when messages update
  useEffect(() => {
    if (isOpen && typeof messagesEndRef.current?.scrollIntoView === 'function') {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, sendMutation.isPending]);

  // Focus input on drawer open
  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus();
    }
  }, [isOpen]);

  // If on excluded route, still loading, or killswitch is disabled, render nothing
  if (isExcludedRoute || isStatusLoading || !statusData?.enabled) {
    return null;
  }

  const personaSubtitles: Record<AiPersona, string> = {
    CUSTOMER_CONCIERGE: 'Trợ lý ảo hỗ trợ khám phá đặc sản OCOP',
    VENDOR_STRATEGIST: 'Cố vấn kinh doanh thông minh cho Gian hàng',
    ADMIN_COPILOT: 'Trợ lý giám sát & điều hành hệ thống OCOPify',
  };

  const currentSubtitle = personaSubtitles[activePersona];

  const handleSendMessage = (textToSend?: string) => {
    if (isQuotaExceeded) {
      setIsPackageModalOpen(true);
      return;
    }

    const text = (textToSend ?? inputMessage).trim();
    if (!text || sendMutation.isPending) return;

    const userMsg: ChatMessageItem = {
      id: 'usr-' + String(Date.now()),
      sender: 'user',
      content: text,
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputMessage('');

    const payload: SendAiMessageDto = {
      message: text,
      persona: activePersona,
      ...(conversationId ? { conversationId } : {}),
    };

    sendMutation.mutate(payload, {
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
              'Gian hàng đã hết lượt hỏi AIPify. Vui lòng nạp thêm gói lượt để tiếp tục nhé!',
            timestamp: new Date().toISOString(),
          };
          setMessages((prev) => [...prev, quotaMsg]);
          return;
        }
        const errorMsg: ChatMessageItem = {
          id: 'err-' + String(Date.now()),
          sender: 'assistant',
          content: t('errorOccurred'),
          timestamp: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, errorMsg]);
      },
    });
  };

  const handleFormSubmit = (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    handleSendMessage();
  };

  const handleClearConversation = () => {
    if (messages.length === 0) return;
    if (window.confirm(t('clearConfirm'))) {
      if (conversationId) {
        clearMutation.mutate(conversationId);
      }
      setConversationId(undefined);
      setMessages([]);
    }
  };

  return (
    <>
      {/* Floating Launcher Button with Project Icon */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => {
            setIsOpen(true);
          }}
          className="border-primary/25 bg-card shadow-floating hover:shadow-overlay fixed bottom-6 right-6 z-40 flex size-14 items-center justify-center rounded-full border transition-all duration-200 hover:scale-105 active:scale-95"
          aria-label={t('openCopilot')}
          title="AIPify - Trợ lý ảo OCOPify"
        >
          <img
            src="/logo-ocopify-emblem.svg"
            alt="AIPify"
            className="size-8.5 shrink-0 object-contain"
          />
        </button>
      )}

      {/* Floating Chat Modal Panel */}
      {isOpen && (
        <section
          aria-label={t('copilotTitle')}
          className="border-border bg-card rounded-overlay shadow-overlay fixed bottom-6 right-6 z-50 flex h-[600px] max-h-[calc(100vh-2.5rem)] w-[400px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden border motion-reduce:transition-none"
        >
          {/* Header */}
          <div className="border-border bg-card flex items-center justify-between border-b px-4 py-3">
            <div className="flex items-center gap-2.5">
              <div className="border-primary/20 bg-primary/5 flex size-8 shrink-0 items-center justify-center rounded-full border p-1">
                <img
                  src="/logo-ocopify-emblem.svg"
                  alt="AIPify"
                  className="size-5 object-contain"
                />
              </div>
              <div className="min-w-0">
                <h3 className="text-label text-foreground flex items-center gap-1.5 font-bold">
                  AIPify
                  <span className="bg-success inline-block size-1.5 rounded-full" />
                </h3>
                <p className="text-caption text-muted-foreground line-clamp-1">{currentSubtitle}</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {isVendor && quotaDetails?.quota && (
                <button
                  type="button"
                  onClick={() => {
                    setIsPackageModalOpen(true);
                  }}
                  className="hover:bg-primary/10 border-primary/30 bg-primary/5 text-primary inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold transition-colors"
                  title="Nạp thêm lượt AI"
                >
                  <Sparkles className="size-3" />
                  <span>{remainingCredits} lượt</span>
                  <Plus className="size-2.5" />
                </button>
              )}

              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    handleClearConversation();
                  }}
                  className="hover:bg-muted text-muted-foreground hover:text-foreground rounded-control flex size-8 items-center justify-center transition-colors"
                  title={t('clearConversation')}
                  aria-label={t('clearConversation')}
                >
                  <Trash2 className="size-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                }}
                className="hover:bg-muted text-muted-foreground hover:text-foreground rounded-control flex size-8 items-center justify-center transition-colors"
                title={t('closeCopilot')}
                aria-label={t('closeCopilot')}
              >
                <X className="size-4" />
              </button>
            </div>
          </div>

          {/* Conversation Body */}
          <div className="bg-background flex flex-1 flex-col gap-3 overflow-y-auto p-4">
            {messages.length === 0 ? (
              <div className="my-auto flex flex-col items-center justify-center p-4 text-center">
                <div className="border-primary/20 bg-card shadow-raised mb-3 flex size-14 items-center justify-center rounded-2xl border p-2.5">
                  <img
                    src="/logo-ocopify-emblem.svg"
                    alt="AIPify"
                    className="size-9 object-contain"
                  />
                </div>
                <h4 className="text-label text-foreground font-bold">{t('emptyStateTitle')}</h4>
                <p className="text-caption text-muted-foreground mt-1.5 max-w-[260px] leading-relaxed">
                  {t('emptyStateDesc')}
                </p>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`rounded-inner p-3 ${
                      msg.sender === 'user'
                        ? 'bg-primary text-primary-foreground max-w-[85%]'
                        : 'border-border bg-card text-foreground max-w-[92%] border'
                    }`}
                  >
                    {msg.sender === 'user' ? (
                      <p className="text-body whitespace-pre-wrap">{msg.content}</p>
                    ) : (
                      <FormattedAiContent content={msg.content} />
                    )}

                    {/* Structured Entity Cards */}
                    {msg.cards && msg.cards.length > 0 && (
                      <div className="mt-2.5 flex flex-col gap-2">
                        {msg.cards.map((card, idx) => (
                          <EntityCard key={card.title + '-' + String(idx)} card={card} />
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}

            {/* Pending state */}
            {sendMutation.isPending && (
              <div className="mr-auto flex items-center gap-2">
                <div className="border-border bg-card rounded-inner flex items-center gap-2 border p-3">
                  <Spinner className="text-primary size-4" />
                  <span className="text-caption text-muted-foreground">AIPify đang trả lời...</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Message Input Composer */}
          <div className="border-border bg-card border-t">
            {isQuotaExceeded && (
              <div className="border-destructive/20 bg-destructive/5 text-destructive flex items-center justify-between border-b px-3 py-1.5 text-[11px]">
                <div className="flex items-center gap-1.5">
                  <AlertTriangle className="size-3.5 shrink-0" />
                  <span>Hết lượt hỏi AI khả dụng.</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsPackageModalOpen(true);
                  }}
                  className="font-bold underline hover:opacity-80"
                >
                  Nạp ngay
                </button>
              </div>
            )}
            <form onSubmit={handleFormSubmit} className="flex items-center gap-2 p-3">
              <input
                ref={inputRef}
                type="text"
                value={inputMessage}
                onChange={(e) => {
                  setInputMessage(e.target.value);
                }}
                placeholder={
                  isQuotaExceeded ? 'Hết lượt AI. Bấm để nạp thêm...' : 'Nhắn tin cho AIPify...'
                }
                disabled={sendMutation.isPending || isQuotaExceeded}
                className="border-border bg-background text-foreground rounded-control text-body focus:ring-primary flex-1 border px-3 py-2 focus:outline-none focus:ring-1 disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={!inputMessage.trim() || sendMutation.isPending || isQuotaExceeded}
                className="bg-primary text-primary-foreground rounded-control hover:bg-primary/90 flex size-9 shrink-0 items-center justify-center transition-colors disabled:opacity-40"
                aria-label={t('send')}
              >
                <Send className="size-4" />
              </button>
            </form>
          </div>
        </section>
      )}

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
    </>
  );
}
