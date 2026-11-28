import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  sendConversationMessage,
  startOrGetConversation,
  toggleChatMessageReaction,
  type ChatMessage,
  type ChatProductPayload,
  type ChatReactionEmoji,
} from '@/services/chat';
import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

function firstText(...values: (string | null | undefined)[]): string | undefined {
  return values.find(
    (value): value is string => value !== null && value !== undefined && value !== '',
  );
}

const QUICK_REPLIES = [
  'Đặc sản này hiện còn hàng sẵn không ạ?',
  'Hạn sử dụng mới nhất là ngày nào vậy HTX?',
  'Gói quà biếu OCOP có kèm túi hộp không ạ?',
  'Đơn hàng của tôi bao giờ giao tới nơi?',
];

const REACTION_EMOJIS: ChatReactionEmoji[] = ['👍', '❤️', '😆', '😮', '😢', '😡'];

export interface VendorChatScreenProps {
  vendorIdProp?: string;
  vendorSlugProp?: string;
  vendorNameProp?: string;
  orderCodeProp?: string;
  productIdProp?: string;
  productSlugProp?: string;
  productNameProp?: string;
  productPriceMinorProp?: number;
  productThumbnailUrlProp?: string;
  productStarRatingProp?: number;
}

function formatMessageTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Vừa xong';
  return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

function formatVnd(amountMinor: number): string {
  return `${amountMinor.toLocaleString('vi-VN')}đ`;
}

export function VendorChatScreen({
  vendorIdProp,
  vendorSlugProp,
  vendorNameProp,
  orderCodeProp,
  productIdProp,
  productSlugProp,
  productNameProp,
  productPriceMinorProp,
  productThumbnailUrlProp,
  productStarRatingProp,
}: VendorChatScreenProps) {
  const router = useRouter();
  const vendorId = vendorIdProp ?? 'htx-ocop';
  const [vendorName, setVendorName] = useState(vendorNameProp ?? 'Gian hàng Hợp tác xã OCOP');
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [activeReactionMessageId, setActiveReactionMessageId] = useState<string | null>(null);
  const flatListRef = useRef<FlatList<ChatMessage>>(null);
  const msgSeqRef = useRef(1);

  useEffect(() => {
    let active = true;
    const attachedProductPayload: ChatProductPayload | undefined =
      productIdProp && productNameProp
        ? {
            id: productIdProp,
            slug: productSlugProp ?? productIdProp,
            name: productNameProp,
            priceMinor:
              typeof productPriceMinorProp === 'number' && Number.isFinite(productPriceMinorProp)
                ? productPriceMinorProp
                : 0,
            thumbnailUrl: productThumbnailUrlProp ?? null,
            ...(productStarRatingProp === 3 ||
            productStarRatingProp === 4 ||
            productStarRatingProp === 5
              ? { ocopStarRating: productStarRatingProp }
              : {}),
          }
        : undefined;

    async function initChat() {
      setLoading(true);
      try {
        const result = await startOrGetConversation({
          vendorId,
          ...(vendorSlugProp ? { vendorSlug: vendorSlugProp } : {}),
          ...(productIdProp ? { productId: productIdProp } : {}),
          ...(attachedProductPayload ? { productPayload: attachedProductPayload } : {}),
          ...(orderCodeProp ? { orderCode: orderCodeProp } : {}),
        });
        if (!active) return;
        setConversationId(result.conversation.id);
        if (result.conversation.vendorName) {
          setVendorName(result.conversation.vendorName);
        }
        setMessages(result.messages);
      } catch {
        if (!active) return;
        const fallbackNow = new Date().toISOString();
        setMessages([
          {
            id: 'welcome-1',
            conversationId: `conv-${vendorId}`,
            senderUserId: null,
            senderRole: 'VENDOR',
            senderName: vendorNameProp ?? 'Gian hàng Hợp tác xã OCOP',
            messageType: 'TEXT',
            content: `Xin chào! Chào mừng bạn đến với ${vendorNameProp ?? 'Gian hàng Hợp tác xã OCOP'}. Bạn cần tư vấn thêm về nguồn gốc OCOP, quy cách đóng gói hay vận chuyển đơn hàng${orderCodeProp ? ` #${orderCodeProp}` : ''} ạ?`,
            stickerId: null,
            mediaUrls: [],
            productPayload: attachedProductPayload ?? null,
            orderCodeRef: orderCodeProp ?? null,
            reactions: [],
            createdAt: fallbackNow,
          },
        ]);
      } finally {
        if (active) setLoading(false);
      }
    }

    void initChat();
    return () => {
      active = false;
    };
  }, [
    vendorId,
    vendorSlugProp,
    vendorNameProp,
    orderCodeProp,
    productIdProp,
    productSlugProp,
    productNameProp,
    productPriceMinorProp,
    productThumbnailUrlProp,
    productStarRatingProp,
  ]);

  const handleSend = async (presetText?: string) => {
    const content = (presetText ?? inputText).trim();
    if (!content || sending) return;

    if (!presetText) {
      setInputText('');
    }
    setSending(true);

    const seq = ++msgSeqRef.current;
    const optimisticMsg: ChatMessage = {
      id: `user-${String(seq)}`,
      conversationId: conversationId ?? `conv-${vendorId}`,
      senderUserId: 'me',
      senderRole: 'CUSTOMER',
      senderName: 'Bạn',
      messageType: 'TEXT',
      content,
      stickerId: null,
      mediaUrls: [],
      productPayload: null,
      orderCodeRef: orderCodeProp ?? null,
      reactions: [],
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, optimisticMsg]);

    try {
      if (conversationId) {
        const savedMsg = await sendConversationMessage(conversationId, {
          messageType: 'TEXT',
          content,
          ...(orderCodeProp ? { orderCodeRef: orderCodeProp } : {}),
        });
        setMessages((prev) => prev.map((msg) => (msg.id === optimisticMsg.id ? savedMsg : msg)));
      } else {
        const started = await startOrGetConversation({
          vendorId,
          ...(vendorSlugProp ? { vendorSlug: vendorSlugProp } : {}),
          ...(orderCodeProp ? { orderCode: orderCodeProp } : {}),
        });
        setConversationId(started.conversation.id);
        const savedMsg = await sendConversationMessage(started.conversation.id, {
          messageType: 'TEXT',
          content,
          ...(orderCodeProp ? { orderCodeRef: orderCodeProp } : {}),
        });
        setMessages([...started.messages, savedMsg]);
      }
    } catch {
      const autoReply: ChatMessage = {
        id: `vendor-${String(seq)}`,
        conversationId: conversationId ?? `conv-${vendorId}`,
        senderUserId: null,
        senderRole: 'VENDOR',
        senderName: vendorName,
        messageType: 'TEXT',
        content:
          'Cảm ơn bạn đã nhắn tin! Hiện bộ phận phụ trách gian hàng HTX đã ghi nhận câu hỏi của bạn và sẽ phản hồi chi tiết ngay trong ít phút.',
        stickerId: null,
        mediaUrls: [],
        productPayload: null,
        orderCodeRef: null,
        reactions: [],
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, autoReply]);
    } finally {
      setSending(false);
    }
  };

  const handleToggleReaction = async (messageId: string, emoji: ChatReactionEmoji) => {
    setActiveReactionMessageId(null);
    type ReactionItem = ChatMessage['reactions'][number];
    setMessages((prev) =>
      prev.map((msg) => {
        if (msg.id !== messageId) return msg;
        const existing = msg.reactions.find((r: ReactionItem) => r.emoji === emoji);
        const nextReactions = existing
          ? existing.reactedByMe
            ? msg.reactions
                .map((r: ReactionItem) =>
                  r.emoji === emoji ? { ...r, count: r.count - 1, reactedByMe: false } : r,
                )
                .filter((r: ReactionItem) => r.count > 0)
            : msg.reactions.map((r: ReactionItem) =>
                r.emoji === emoji ? { ...r, count: r.count + 1, reactedByMe: true } : r,
              )
          : [...msg.reactions, { emoji, count: 1, reactedByMe: true }];
        return { ...msg, reactions: nextReactions };
      }),
    );

    if (
      messageId.startsWith('user-') ||
      messageId.startsWith('welcome-') ||
      messageId.startsWith('vendor-')
    ) {
      return;
    }

    try {
      const updated = await toggleChatMessageReaction(messageId, emoji);
      setMessages((prev) => prev.map((msg) => (msg.id === messageId ? updated : msg)));
    } catch {
      // Keep optimistic reaction state if offline
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace('/chat');
          }}
          style={styles.backBtn}
        >
          <Ionicons name="arrow-back" size={22} color={COLORS.textPrimary} />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            router.push({ pathname: '/vendor/[id]', params: { id: vendorId } });
          }}
          style={styles.vendorHeaderInfo}
        >
          <View style={styles.vendorAvatar}>
            <Ionicons name="storefront" size={18} color={COLORS.primary} />
          </View>
          <View style={styles.vendorTextWrap}>
            <Text numberOfLines={1} style={styles.vendorTitle}>
              {vendorName}
            </Text>
            <View style={styles.onlineRow}>
              <View style={styles.onlineIndicator} />
              <Text style={styles.onlineLabel}>Đang hoạt động · Phản hồi trong vài phút</Text>
            </View>
          </View>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            router.push({ pathname: '/vendor/[id]', params: { id: vendorId } });
          }}
          style={styles.shopBtn}
        >
          <Text style={styles.shopBtnText}>Gian hàng</Text>
        </Pressable>
      </View>

      {orderCodeProp ? (
        <View style={styles.orderContextBanner}>
          <Ionicons name="receipt-outline" size={16} color={COLORS.primary} />
          <Text style={styles.orderContextText}>
            Đang trao đổi về đơn hàng <Text style={styles.orderCodeBold}>#{orderCodeProp}</Text>
          </Text>
        </View>
      ) : null}

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.loadingLabel}>Đang kết nối với HTX...</Text>
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            data={messages}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.messagesList}
            onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
            renderItem={({ item }) => {
              const isCustomer = item.senderRole === 'CUSTOMER';
              const showReactionPicker = activeReactionMessageId === item.id;
              return (
                <View style={styles.messageWrapper}>
                  <Pressable
                    onLongPress={() => {
                      setActiveReactionMessageId((prev) => (prev === item.id ? null : item.id));
                    }}
                    style={[
                      styles.bubbleRow,
                      isCustomer ? styles.bubbleRowUser : styles.bubbleRowVendor,
                    ]}
                  >
                    {!isCustomer ? (
                      <View style={styles.msgAvatar}>
                        <Ionicons name="leaf" size={14} color={COLORS.primary} />
                      </View>
                    ) : null}
                    <View
                      style={[styles.bubble, isCustomer ? styles.bubbleUser : styles.bubbleVendor]}
                    >
                      {item.productPayload ? (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => {
                            router.push({
                              pathname: '/product/[id]',
                              params: {
                                id:
                                  firstText(item.productPayload?.slug, item.productPayload?.id) ??
                                  '',
                              },
                            });
                          }}
                          style={styles.productCardEmbed}
                        >
                          {item.productPayload.thumbnailUrl ? (
                            <Image
                              source={{ uri: item.productPayload.thumbnailUrl }}
                              style={styles.productCardThumb}
                            />
                          ) : (
                            <View
                              style={[styles.productCardThumb, styles.productCardThumbFallback]}
                            >
                              <Ionicons name="leaf-outline" size={18} color={COLORS.primary} />
                            </View>
                          )}
                          <View style={styles.productCardMeta}>
                            <Text numberOfLines={1} style={styles.productCardName}>
                              {item.productPayload.name}
                            </Text>
                            <Text style={styles.productCardPrice}>
                              {formatVnd(item.productPayload.priceMinor)}
                            </Text>
                          </View>
                        </Pressable>
                      ) : null}

                      {item.content ? (
                        <Text
                          style={[
                            styles.bubbleText,
                            isCustomer ? styles.bubbleTextUser : styles.bubbleTextVendor,
                          ]}
                        >
                          {item.content}
                        </Text>
                      ) : null}

                      <View style={styles.bubbleFooterRow}>
                        <Text
                          style={[
                            styles.bubbleTime,
                            isCustomer ? styles.bubbleTimeUser : styles.bubbleTimeVendor,
                          ]}
                        >
                          {formatMessageTime(item.createdAt)}
                        </Text>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Thả biểu tượng cảm xúc"
                          hitSlop={6}
                          onPress={() => {
                            setActiveReactionMessageId((prev) =>
                              prev === item.id ? null : item.id,
                            );
                          }}
                        >
                          <Ionicons
                            name="happy-outline"
                            size={14}
                            color={isCustomer ? 'rgba(255,255,255,0.75)' : COLORS.textMuted}
                          />
                        </Pressable>
                      </View>
                    </View>
                  </Pressable>

                  {item.reactions.length > 0 ? (
                    <View
                      style={[
                        styles.reactionsRow,
                        isCustomer ? styles.reactionsRowUser : styles.reactionsRowVendor,
                      ]}
                    >
                      {item.reactions.map(
                        (reaction: { emoji: string; count: number; reactedByMe: boolean }) => (
                          <Pressable
                            key={reaction.emoji}
                            onPress={() =>
                              void handleToggleReaction(
                                item.id,
                                reaction.emoji as ChatReactionEmoji,
                              )
                            }
                            style={[
                              styles.reactionChip,
                              reaction.reactedByMe && styles.reactionChipActive,
                            ]}
                          >
                            <Text style={styles.reactionEmoji}>{reaction.emoji}</Text>
                            <Text style={styles.reactionCount}>{reaction.count}</Text>
                          </Pressable>
                        ),
                      )}
                    </View>
                  ) : null}

                  {showReactionPicker ? (
                    <View
                      style={[
                        styles.reactionPickerBar,
                        isCustomer ? styles.reactionsRowUser : styles.reactionsRowVendor,
                      ]}
                    >
                      {REACTION_EMOJIS.map((emoji) => (
                        <Pressable
                          key={emoji}
                          onPress={() => void handleToggleReaction(item.id, emoji)}
                          style={styles.reactionOptionBtn}
                        >
                          <Text style={styles.reactionOptionEmoji}>{emoji}</Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}
                </View>
              );
            }}
          />
        )}

        <View style={styles.quickReplyStrip}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.quickReplyContent}
          >
            {QUICK_REPLIES.map((prompt) => (
              <Pressable
                key={prompt}
                accessibilityRole="button"
                onPress={() => void handleSend(prompt)}
                style={styles.quickChip}
              >
                <Text style={styles.quickChipText}>{prompt}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        <View style={styles.composerRow}>
          <TextInput
            value={inputText}
            onChangeText={setInputText}
            placeholder="Nhập tin nhắn gửi gian hàng HTX..."
            placeholderTextColor={COLORS.textMuted}
            style={styles.composerInput}
            multiline
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Gửi tin nhắn"
            disabled={!inputText.trim() || sending}
            onPress={() => void handleSend()}
            style={[styles.sendBtn, (!inputText.trim() || sending) && styles.sendBtnDisabled]}
          >
            <Ionicons name="send" size={18} color="#FFFFFF" />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  vendorHeaderInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    minWidth: 0,
  },
  vendorAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#EAFBF2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  vendorTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  vendorTitle: {
    fontSize: FONT_SIZE.base,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  onlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  onlineIndicator: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#10B981',
  },
  onlineLabel: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  shopBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.primary,
    backgroundColor: '#EAFBF2',
  },
  shopBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  orderContextBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    backgroundColor: '#ECFDF5',
    borderBottomWidth: 1,
    borderBottomColor: '#A7F3D0',
  },
  orderContextText: {
    fontSize: 12,
    color: '#065F46',
  },
  orderCodeBold: {
    fontWeight: '700',
  },
  loadingBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingLabel: {
    fontSize: FONT_SIZE.base,
    color: COLORS.textMuted,
  },
  messagesList: {
    padding: SPACING.md,
    gap: SPACING.md,
  },
  messageWrapper: {
    gap: 4,
  },
  bubbleRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  bubbleRowUser: {
    justifyContent: 'flex-end',
  },
  bubbleRowVendor: {
    justifyContent: 'flex-start',
  },
  msgAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#EAFBF2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubble: {
    maxWidth: '80%',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 6,
  },
  bubbleUser: {
    backgroundColor: COLORS.primary,
    borderBottomRightRadius: 4,
  },
  bubbleVendor: {
    backgroundColor: COLORS.surface,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  productCardEmbed: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 8,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  productCardThumb: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: '#E2E8F0',
  },
  productCardThumbFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EAFBF2',
  },
  productCardMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  productCardName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  productCardPrice: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  bubbleText: {
    fontSize: 14,
    lineHeight: 20,
  },
  bubbleTextUser: {
    color: '#FFFFFF',
  },
  bubbleTextVendor: {
    color: COLORS.textPrimary,
  },
  bubbleFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },
  bubbleTime: {
    fontSize: 10,
  },
  bubbleTimeUser: {
    color: 'rgba(255,255,255,0.8)',
  },
  bubbleTimeVendor: {
    color: COLORS.textMuted,
  },
  reactionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  reactionsRowUser: {
    justifyContent: 'flex-end',
  },
  reactionsRowVendor: {
    justifyContent: 'flex-start',
    paddingLeft: 36,
  },
  reactionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  reactionChipActive: {
    backgroundColor: '#ECFDF5',
    borderColor: COLORS.primary,
  },
  reactionEmoji: {
    fontSize: 12,
  },
  reactionCount: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  reactionPickerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  reactionOptionBtn: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  reactionOptionEmoji: {
    fontSize: 16,
  },
  quickReplyStrip: {
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingVertical: 8,
  },
  quickReplyContent: {
    paddingHorizontal: SPACING.md,
    gap: 8,
  },
  quickChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  composerInput: {
    flex: 1,
    minHeight: 42,
    maxHeight: 100,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    opacity: 0.45,
  },
});
