import {
  Check,
  CheckCheck,
  ExternalLink,
  Image as ImageIcon,
  SmilePlus,
  Star,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import type { ChatMessage, ChatProductPayload } from '@/features/chat/types';
import { MESSENGER_REACTION_EMOJIS, OCOP_STICKERS } from '@/features/chat/types';
import { formatVnd } from '@/features/home';
import { cn } from '@/lib/utils';

export interface ChatMessageBubbleProps {
  message: ChatMessage;
  isSelf: boolean;
  senderName?: string | null | undefined;
  onReact?: ((messageId: string, emoji: string) => void) | undefined;
  currentUserId?: string | undefined;
}

export const ChatMessageBubble: React.FC<ChatMessageBubbleProps> = ({
  message,
  isSelf,
  senderName,
  onReact,
  currentUserId,
}) => {
  const [activeLightboxImg, setActiveLightboxImg] = useState<string | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showPicker) return;
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setShowPicker(false);
      }
    };
    document.addEventListener('pointerdown', handleClickOutside);
    return () => {
      document.removeEventListener('pointerdown', handleClickOutside);
    };
  }, [showPicker]);

  const reactionGroups = useMemo(() => {
    const map = new Map<string, { count: number; users: string[]; hasReacted: boolean }>();

    (message.reactions ?? []).forEach((r) => {
      const existing = map.get(r.emoji) ?? {
        count: 0,
        users: [],
        hasReacted: false,
      };
      existing.count += 1;
      const isMe = Boolean(currentUserId && r.userId === currentUserId);
      const name = isMe
        ? 'Bạn'
        : (r.userName ?? (r.userRole === 'VENDOR' ? 'Cửa hàng' : 'Khách hàng'));
      existing.users.push(name);
      if (isMe) {
        existing.hasReacted = true;
      }
      map.set(r.emoji, existing);
    });

    return Array.from(map.entries());
  }, [message.reactions, currentUserId]);

  const currentUserReaction = useMemo(() => {
    if (!currentUserId || !message.reactions) return null;
    return message.reactions.find((r) => r.userId === currentUserId)?.emoji ?? null;
  }, [message.reactions, currentUserId]);

  const formattedTime = new Date(message.createdAt).toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div
      className={cn(
        'group/row relative mb-3.5 flex max-w-[85%] flex-col',
        isSelf ? 'ml-auto items-end' : 'mr-auto items-start',
      )}
    >
      {/* Sender Name if not self */}
      {!isSelf && Boolean(senderName) && (
        <span className="text-muted-foreground mb-1 px-1 text-[11px] font-medium">
          {senderName}
        </span>
      )}

      {/* Bubble + Action trigger row */}
      <div
        className={cn(
          'relative flex items-center gap-1.5',
          isSelf ? 'flex-row-reverse' : 'flex-row',
        )}
      >
        {/* Main Container */}
        <div
          className={cn(
            'shadow-xs overflow-hidden rounded-2xl text-sm transition-colors',
            isSelf
              ? 'bg-primary text-primary-foreground rounded-br-xs'
              : 'bg-card text-card-foreground border-border/80 rounded-bl-xs border',
          )}
        >
          {/* 1. Attached Product Card */}
          {message.productPayload && (
            <div className="p-2.5 pb-1">
              <ChatProductCard product={message.productPayload} isSelf={isSelf} />
            </div>
          )}

          {/* 2. Sticker Bubble */}
          {message.messageType === 'STICKER' && message.stickerId && (
            <div className="p-3">
              <ChatStickerBubble stickerId={message.stickerId} />
            </div>
          )}

          {/* 3. Image Grid */}
          {message.mediaUrls.length > 0 && (
            <div className="p-2 pb-1">
              <div
                className={cn(
                  'grid gap-1.5 overflow-hidden rounded-xl',
                  message.mediaUrls.length === 1
                    ? 'max-w-[260px] grid-cols-1'
                    : 'max-w-[280px] grid-cols-2',
                )}
              >
                {message.mediaUrls.map((url, idx) => (
                  <button
                    key={url}
                    type="button"
                    onClick={() => {
                      setActiveLightboxImg(url);
                    }}
                    className="bg-muted/40 group relative aspect-square cursor-pointer overflow-hidden transition-opacity hover:opacity-90"
                  >
                    <img
                      src={url}
                      alt={`Ảnh đính kèm ${String(idx + 1)}`}
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/20 opacity-0 transition-opacity group-hover:opacity-100">
                      <ImageIcon className="h-5 w-5 text-white" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 4. Text Content */}
          {Boolean(message.content && message.content.trim().length > 0) && (
            <div
              className={cn(
                'whitespace-pre-wrap break-words px-3.5 py-2 text-[13.5px] leading-relaxed',
                isSelf ? 'text-primary-foreground' : 'text-foreground',
              )}
            >
              {message.content}
            </div>
          )}

          {/* Footer: Time & Read Status */}
          <div
            className={cn(
              'flex items-center gap-1 px-3 pb-1.5 text-[10.5px]',
              isSelf
                ? 'text-primary-foreground/75 justify-end'
                : 'text-muted-foreground justify-start',
            )}
          >
            <span>{formattedTime}</span>
            {isSelf && (
              <span title={message.isRead ? 'Đã xem' : 'Đã gửi'}>
                {message.isRead ? (
                  <CheckCheck className="text-primary-foreground h-3.5 w-3.5" />
                ) : (
                  <Check className="text-primary-foreground/70 h-3.5 w-3.5" />
                )}
              </span>
            )}
          </div>
        </div>

        {/* Reaction Action Trigger Button & Floating Bar */}
        {Boolean(onReact) && (
          <div ref={pickerRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowPicker((prev) => !prev);
              }}
              aria-label="Thả cảm xúc"
              className={cn(
                'cursor-pointer rounded-full p-1.5 transition-all',
                showPicker
                  ? 'bg-muted text-foreground ring-border opacity-100 ring-1'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted/80 opacity-0 group-hover/row:opacity-100',
              )}
            >
              <SmilePlus className="h-4 w-4" />
            </button>

            {/* Floating Messenger Reaction Bar */}
            {showPicker && (
              <div
                className={cn(
                  'bg-card border-border/80 shadow-floating animate-in fade-in zoom-in-95 absolute bottom-full z-30 mb-1.5 flex items-center gap-1 rounded-full border p-1 duration-150',
                  isSelf ? 'right-0' : 'left-0',
                )}
                role="toolbar"
                aria-label="Bảng cảm xúc"
              >
                {MESSENGER_REACTION_EMOJIS.map((emoji) => {
                  const isSelected = currentUserReaction === emoji;
                  return (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => {
                        onReact?.(message.id, emoji);
                        setShowPicker(false);
                      }}
                      className={cn(
                        'hover:scale-130 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-lg leading-none transition-transform active:scale-90',
                        isSelected ? 'bg-primary/20 ring-primary/40 ring-1' : 'hover:bg-muted/60',
                      )}
                      aria-label={`Thả cảm xúc ${emoji}`}
                      title={isSelected ? `Bỏ cảm xúc ${emoji}` : `Thả cảm xúc ${emoji}`}
                    >
                      {emoji}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Reaction Pill Badges below bubble */}
      {reactionGroups.length > 0 && (
        <div
          className={cn(
            'mt-1 flex flex-wrap items-center gap-1 px-1',
            isSelf ? 'justify-end' : 'justify-start',
          )}
          aria-label="Danh sách cảm xúc đã thả"
        >
          {reactionGroups.map(([emoji, group]) => (
            <button
              key={emoji}
              type="button"
              onClick={() => onReact?.(message.id, emoji)}
              className={cn(
                'shadow-raised inline-flex cursor-pointer select-none items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition-all',
                group.hasReacted
                  ? 'bg-primary/10 border-primary/40 text-primary hover:bg-primary/20 font-semibold'
                  : 'border-border/80 bg-card hover:bg-muted/70 text-foreground',
              )}
              title={group.users.join(', ')}
              aria-label={`Cảm xúc ${emoji}: ${String(group.count)} (${group.users.join(', ')})`}
            >
              <span>{emoji}</span>
              {group.count > 1 && <span className="text-[11px] font-medium">{group.count}</span>}
            </button>
          ))}
        </div>
      )}

      {/* Lightbox Modal */}
      {activeLightboxImg && (
        <div
          className="animate-in fade-in-0 fixed inset-0 z-50 flex items-center justify-center p-4 duration-200"
          role="dialog"
          aria-modal="true"
        >
          <button
            type="button"
            className="backdrop-blur-xs fixed inset-0 cursor-default bg-black/80"
            onClick={() => {
              setActiveLightboxImg(null);
            }}
            aria-label="Đóng xem ảnh"
          />
          <div className="relative z-10 max-h-[90vh] max-w-3xl">
            <button
              type="button"
              onClick={() => {
                setActiveLightboxImg(null);
              }}
              className="absolute -top-10 right-0 rounded-full bg-white/10 p-1 text-white/80 hover:text-white"
              aria-label="Đóng xem ảnh"
            >
              <X className="h-6 w-6" />
            </button>
            <img
              src={activeLightboxImg}
              alt="Phóng to ảnh"
              className="max-h-[85vh] w-auto max-w-full rounded-xl object-contain shadow-2xl"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export const ChatProductCard: React.FC<{
  product: ChatProductPayload;
  isSelf: boolean;
}> = ({ product, isSelf }) => {
  return (
    <Link
      to={`/products/${product.slug}`}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        'group/product hover:shadow-raised flex max-w-[280px] cursor-pointer items-center gap-2.5 rounded-xl border p-2 text-left transition-all',
        isSelf
          ? 'border-primary-foreground/20 bg-primary-foreground/15 text-primary-foreground hover:bg-primary-foreground/25'
          : 'bg-muted/40 border-border/80 text-foreground hover:bg-muted/70',
      )}
    >
      <div className="bg-muted border-border/40 relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border">
        {product.thumbnailUrl ? (
          <img
            src={product.thumbnailUrl}
            alt={product.name}
            className="h-full w-full object-cover transition-transform duration-200 group-hover/product:scale-105"
          />
        ) : (
          <div className="text-muted-foreground flex h-full w-full items-center justify-center text-xs font-semibold">
            OCOP
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1 pr-1">
        <p className="line-clamp-1 text-xs font-semibold leading-snug group-hover/product:underline">
          {product.name}
        </p>
        <div className="mt-0.5 flex items-center gap-1.5">
          <span
            className={cn(
              'text-xs font-bold',
              isSelf ? 'text-primary-foreground' : 'text-ocop-star',
            )}
          >
            {formatVnd(product.priceMinor)}
          </span>
          {Boolean(product.ocopStarRating) && (
            <span
              className={cn(
                'py-0.2 inline-flex items-center gap-0.5 rounded-sm px-1 text-[10px] font-bold',
                isSelf
                  ? 'bg-primary-foreground/20 text-primary-foreground'
                  : 'bg-ocop-star-light text-ocop-star-foreground',
              )}
            >
              <Star className="h-2.5 w-2.5 fill-current" />
              {product.ocopStarRating}★
            </span>
          )}
        </div>

        <div
          className={cn(
            'mt-1 inline-flex items-center gap-1 text-[11px] font-medium',
            isSelf ? 'text-primary-foreground/90' : 'text-primary font-semibold',
          )}
        >
          <span>Xem chi tiết</span>
          <ExternalLink className="h-2.5 w-2.5" />
        </div>
      </div>
    </Link>
  );
};

export const ChatStickerBubble: React.FC<{ stickerId: string }> = ({ stickerId }) => {
  const sticker = OCOP_STICKERS.find((s) => s.id === stickerId) ?? {
    id: stickerId,
    label: 'Nhãn dán OCOP',
    emoji: '🌾',
    subtext: 'Đặc sản Việt',
  };

  return (
    <div className="relative flex min-w-[80px] cursor-default select-none items-center justify-center p-2 transition-transform hover:scale-105">
      <span className="drop-shadow-xs select-none text-6xl leading-none">{sticker.emoji}</span>
      <span className="sr-only">{sticker.label}</span>
      <span className="sr-only">{sticker.subtext}</span>
    </div>
  );
};
