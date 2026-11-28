import { ImagePlus, Loader2, Package, Send, Smile, Sticker, X, Zap } from 'lucide-react';
import React, { useMemo, useRef, useState } from 'react';

import { useUploadChatMedia } from '@/features/chat/api/use-chat';
import type { ChatProductPayload, SendChatMessageInput } from '@/features/chat/types';
import {
  CHAT_EMOJIS,
  CUSTOMER_QUICK_QUESTIONS,
  OCOP_STICKERS,
  STICKER_CATEGORIES,
  VENDOR_QUICK_REPLIES,
} from '@/features/chat/types';
import { formatVnd } from '@/features/home';
import { cn } from '@/lib/utils';

export interface ChatComposerProps {
  onSendMessage: (payload: SendChatMessageInput) => void;
  isSending?: boolean;
  draftProduct?: ChatProductPayload | null;
  onClearDraftProduct?: () => void;
  orderCodeRef?: string | null;
  perspective?: 'CUSTOMER' | 'VENDOR';
  placeholder?: string;
}

export const ChatComposer: React.FC<ChatComposerProps> = ({
  onSendMessage,
  isSending = false,
  draftProduct = null,
  onClearDraftProduct,
  orderCodeRef = null,
  perspective = 'CUSTOMER',
  placeholder = 'Nhập tin nhắn tư vấn...',
}) => {
  const [text, setText] = useState('');
  const [pendingImages, setPendingImages] = useState<string[]>([]);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showStickerPicker, setShowStickerPicker] = useState(false);
  const [selectedStickerCategory, setSelectedStickerCategory] = useState<string>('all');
  const [showQuickReplies, setShowQuickReplies] = useState(false);

  const filteredStickers = useMemo(() => {
    if (selectedStickerCategory === 'all') return OCOP_STICKERS;
    return OCOP_STICKERS.filter((s) => s.category === selectedStickerCategory);
  }, [selectedStickerCategory]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const uploadMediaMutation = useUploadChatMedia();

  const handleSend = () => {
    if (isSending || uploadMediaMutation.isPending) return;

    const trimmedText = text.trim();
    if (!trimmedText && pendingImages.length === 0 && !draftProduct) {
      return;
    }

    if (pendingImages.length > 0) {
      onSendMessage({
        messageType: 'IMAGE',
        content: trimmedText ? trimmedText : undefined,
        mediaUrls: pendingImages,
        productPayload: draftProduct ?? undefined,
        orderCodeRef: orderCodeRef ?? undefined,
      });
      setPendingImages([]);
    } else if (draftProduct && !trimmedText) {
      onSendMessage({
        messageType: 'PRODUCT_CARD',
        content: undefined,
        productPayload: draftProduct,
        orderCodeRef: orderCodeRef ?? undefined,
      });
      onClearDraftProduct?.();
    } else {
      onSendMessage({
        messageType: 'TEXT',
        content: trimmedText,
        productPayload: draftProduct ?? undefined,
        orderCodeRef: orderCodeRef ?? undefined,
      });
      if (draftProduct) {
        onClearDraftProduct?.();
      }
    }

    setText('');
    setShowEmojiPicker(false);
    setShowStickerPicker(false);
    setShowQuickReplies(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleSelectEmoji = (emoji: string) => {
    setText((prev) => prev + emoji);
    textareaRef.current?.focus();
  };

  const handleSendSticker = (stickerId: string) => {
    onSendMessage({
      messageType: 'STICKER',
      stickerId,
      productPayload: draftProduct ?? undefined,
      orderCodeRef: orderCodeRef ?? undefined,
    });
    if (draftProduct) {
      onClearDraftProduct?.();
    }
    setShowStickerPicker(false);
  };

  const handleQuickQuestionClick = (question: string) => {
    onSendMessage({
      messageType: 'TEXT',
      content: question,
      productPayload: draftProduct ?? undefined,
      orderCodeRef: orderCodeRef ?? undefined,
    });
    onClearDraftProduct?.();
  };

  const handleVendorQuickReply = (reply: string) => {
    setText(reply);
    setShowQuickReplies(false);
    textareaRef.current?.focus();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const availableSlots = 4 - pendingImages.length;
    if (availableSlots <= 0) return;

    const filesToUpload = Array.from(files).slice(0, availableSlots);

    void (async () => {
      for (const file of filesToUpload) {
        try {
          const uploadedUrl = await uploadMediaMutation.mutateAsync(file);
          setPendingImages((prev) => [...prev, uploadedUrl]);
        } catch {
          // Ignore individual upload failure
        }
      }

      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    })();
  };

  const handleRemoveImage = (indexToRemove: number) => {
    setPendingImages((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  return (
    <div className="border-border bg-card relative space-y-2 border-t p-3">
      {/* 1. Pinned Product Banner (Draft Product Attachment) */}
      {draftProduct && (
        <div className="border-primary/30 bg-primary/5 animate-in fade-in-50 space-y-2 rounded-xl border p-2.5 duration-200">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <div className="bg-muted border-border/50 relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border">
                {draftProduct.thumbnailUrl ? (
                  <img
                    src={draftProduct.thumbnailUrl}
                    alt={draftProduct.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Package className="text-primary m-auto h-5 w-5" />
                )}
              </div>
              <div className="min-w-0">
                <span className="text-primary block text-[11px] font-semibold">
                  Đang gắn kèm sản phẩm tư vấn:
                </span>
                <p className="text-foreground max-w-[240px] truncate text-xs font-bold">
                  {draftProduct.name}
                </p>
                <span className="text-warning text-xs font-extrabold">
                  {formatVnd(draftProduct.priceMinor)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onClearDraftProduct?.();
              }}
              className="text-muted-foreground hover:text-foreground hover:bg-muted/80 rounded-full p-1 transition-colors"
              title="Bỏ ghim sản phẩm"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* 3 Quick consultation chips for customer */}
          {perspective === 'CUSTOMER' && (
            <div className="border-primary/20 flex flex-wrap gap-1.5 border-t pt-1">
              {CUSTOMER_QUICK_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => {
                    handleQuickQuestionClick(q);
                  }}
                  disabled={isSending}
                  className="bg-card border-primary/30 text-primary hover:bg-primary hover:text-primary-foreground shadow-raised rounded-full border px-2.5 py-1 text-left text-[11.5px] font-medium transition-all"
                >
                  {q}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 2. Uploaded Pending Images Preview */}
      {pendingImages.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto py-1">
          {pendingImages.map((imgUrl, idx) => (
            <div
              key={imgUrl}
              className="border-border group relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border"
            >
              <img src={imgUrl} alt="Preview" className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => {
                  handleRemoveImage(idx);
                }}
                className="absolute right-0.5 top-0.5 rounded-full bg-black/60 p-0.5 text-white opacity-90 hover:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
          {uploadMediaMutation.isPending && (
            <div className="border-primary/50 flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-dashed">
              <Loader2 className="text-primary h-5 w-5 animate-spin" />
            </div>
          )}
        </div>
      )}

      {/* 3. Popover: Emoji Picker */}
      {showEmojiPicker && (
        <div className="border-border bg-card animate-in slide-in-from-bottom-2 absolute bottom-full left-3 z-20 mb-2 w-72 rounded-2xl border p-3 shadow-xl duration-150">
          <div className="border-border/60 mb-2 flex items-center justify-between border-b pb-2">
            <span className="text-foreground text-xs font-semibold">Biểu tượng cảm xúc</span>
            <button
              type="button"
              onClick={() => {
                setShowEmojiPicker(false);
              }}
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid max-h-44 grid-cols-6 gap-1 overflow-y-auto">
            {CHAT_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => {
                  handleSelectEmoji(emoji);
                }}
                className="hover:bg-muted flex items-center justify-center rounded-lg p-1.5 text-xl transition-colors"
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 4. Popover: Sticker Picker */}
      {showStickerPicker && (
        <div className="border-border bg-card animate-in slide-in-from-bottom-2 absolute bottom-full left-2 z-20 mb-2 w-[320px] rounded-2xl border p-3 shadow-xl duration-150 sm:left-3 sm:w-[350px]">
          <div className="border-border/60 mb-2 flex items-center justify-between border-b pb-2">
            <div className="flex items-center gap-1.5">
              <Sticker className="text-primary h-4 w-4" />
              <span className="text-foreground text-xs font-bold">Nhãn dán OCOP</span>
              <span className="text-muted-foreground bg-muted py-0.2 rounded-full px-1.5 text-[10.5px] font-semibold">
                {filteredStickers.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowStickerPicker(false);
              }}
              className="text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer rounded-md p-1 transition-colors"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Category Filter Tabs */}
          <div className="scrollbar-none mb-1.5 flex items-center gap-1 overflow-x-auto pb-2">
            {STICKER_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSelectedStickerCategory(cat.id);
                }}
                className={cn(
                  'cursor-pointer whitespace-nowrap rounded-lg px-2 py-0.5 text-[10.5px] font-medium transition-colors',
                  selectedStickerCategory === cat.id
                    ? 'bg-primary text-primary-foreground shadow-2xs font-semibold'
                    : 'text-muted-foreground hover:text-foreground bg-muted/40 hover:bg-muted',
                )}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Pure Sticker Grid (Stickers only, clean & aesthetic) */}
          <div className="grid max-h-56 grid-cols-5 gap-1.5 overflow-y-auto p-1">
            {filteredStickers.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  handleSendSticker(s.id);
                }}
                className="hover:bg-muted/70 hover:scale-115 relative flex aspect-square cursor-pointer items-center justify-center rounded-xl transition-all active:scale-95"
              >
                <span className="select-none text-3xl leading-none">{s.emoji}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 5. Popover: Vendor Quick Replies */}
      {showQuickReplies && perspective === 'VENDOR' && (
        <div className="w-88 border-border bg-card animate-in slide-in-from-bottom-2 absolute bottom-full left-3 z-20 mb-2 rounded-2xl border p-3 shadow-xl duration-150">
          <div className="border-border/60 mb-2 flex items-center justify-between border-b pb-2">
            <div className="text-foreground flex items-center gap-1.5 text-xs font-bold">
              <Zap className="text-warning h-3.5 w-3.5" />
              <span>Mẫu câu phản hồi nhanh</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowQuickReplies(false);
              }}
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="max-h-52 space-y-1.5 overflow-y-auto">
            {VENDOR_QUICK_REPLIES.map((reply) => (
              <button
                key={reply}
                type="button"
                onClick={() => {
                  handleVendorQuickReply(reply);
                }}
                className="hover:bg-muted/80 text-foreground border-border/50 w-full rounded-xl border p-2 text-left text-xs transition-colors"
              >
                {reply}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 6. Textarea Input */}
      <div className="relative flex items-end gap-2">
        <textarea
          ref={textareaRef}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          rows={2}
          className="border-border bg-background text-foreground placeholder:text-muted-foreground focus:ring-primary/20 focus:border-primary max-h-28 w-full resize-none rounded-xl border px-3 py-2 text-sm focus:outline-none focus:ring-2"
        />

        <button
          type="button"
          onClick={handleSend}
          disabled={
            isSending ||
            uploadMediaMutation.isPending ||
            (!text.trim() && pendingImages.length === 0 && !draftProduct)
          }
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-all',
            text.trim() || pendingImages.length > 0 || draftProduct
              ? 'bg-primary text-primary-foreground hover:bg-primary-hover shadow-xs cursor-pointer'
              : 'bg-muted text-muted-foreground cursor-not-allowed',
          )}
          title="Gửi tin nhắn (Enter)"
        >
          {isSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </button>
      </div>

      {/* 7. Action Toolbar */}
      <div className="text-muted-foreground flex items-center justify-between pt-1">
        <div className="flex items-center gap-1">
          {/* Emoji Toggle */}
          <button
            type="button"
            onClick={() => {
              setShowEmojiPicker(!showEmojiPicker);
              setShowStickerPicker(false);
              setShowQuickReplies(false);
            }}
            className={cn(
              'hover:bg-muted hover:text-foreground rounded-lg p-1.5 transition-colors',
              showEmojiPicker && 'text-primary bg-primary/10',
            )}
            title="Biểu tượng cảm xúc"
          >
            <Smile className="h-4 w-4" />
          </button>

          {/* Sticker Toggle */}
          <button
            type="button"
            onClick={() => {
              setShowStickerPicker(!showStickerPicker);
              setShowEmojiPicker(false);
              setShowQuickReplies(false);
            }}
            className={cn(
              'hover:bg-muted hover:text-foreground rounded-lg p-1.5 transition-colors',
              showStickerPicker && 'text-primary bg-primary/10',
            )}
            title="Nhãn dán OCOP"
          >
            <Sticker className="h-4 w-4" />
          </button>

          {/* Image Upload Button */}
          <button
            type="button"
            onClick={() => {
              fileInputRef.current?.click();
            }}
            disabled={pendingImages.length >= 4 || uploadMediaMutation.isPending}
            className="hover:bg-muted hover:text-foreground rounded-lg p-1.5 transition-colors disabled:opacity-40"
            title="Gửi hình ảnh (tối đa 4 ảnh)"
          >
            <ImagePlus className="h-4 w-4" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="hidden"
            onChange={handleFileChange}
          />

          {/* Vendor Quick Replies */}
          {perspective === 'VENDOR' && (
            <button
              type="button"
              onClick={() => {
                setShowQuickReplies(!showQuickReplies);
                setShowEmojiPicker(false);
                setShowStickerPicker(false);
              }}
              className={cn(
                'hover:bg-muted hover:text-foreground flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold transition-colors',
                showQuickReplies && 'bg-warning-light text-warning',
              )}
              title="Câu trả lời mẫu"
            >
              <Zap className="h-3.5 w-3.5" />
              <span>Mẫu câu</span>
            </button>
          )}
        </div>

        <span className="text-muted-foreground/80 hidden text-[11px] sm:inline">
          Nhấn Enter để gửi, Shift+Enter xuống dòng
        </span>
      </div>
    </div>
  );
};
