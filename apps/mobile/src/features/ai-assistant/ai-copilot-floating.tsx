import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  clearAiConversation,
  DEFAULT_CUSTOMER_PROMPTS,
  getAiAssistantStatus,
  sendAiAssistantMessage,
  type AiCitation,
  type AiStructuredCard,
} from '@/services/ai-assistant';
import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro static asset
const OCOPIFY_LOGO_MARK = require('../../../assets/images/logo-mark.png') as ImageSourcePropType;

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  cards?: AiStructuredCard[];
  citations?: AiCitation[];
}

function formatMoneyVnd(value: unknown): string | null {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num <= 0) return null;
  return `${num.toLocaleString('vi-VN')}đ`;
}

function cleanMarkdownText(md: string): string {
  return md
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/^#{1,4}\s+/gm, '• ')
    .trim();
}

export function AiCopilotFloating({ bottomOffset = 92 }: { bottomOffset?: number }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(false);
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [suggestedPrompts, setSuggestedPrompts] = useState<string[]>(DEFAULT_CUSTOMER_PROMPTS);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const seqRef = useRef(1);
  const listRef = useRef<FlatList<ChatTurn> | null>(null);

  const [messages, setMessages] = useState<ChatTurn[]>([
    {
      id: 'welcome-ai',
      role: 'assistant',
      content:
        'Xin chào! Tôi là Trợ lý AI Mua sắm OCOPify (Customer Concierge). Bạn muốn tìm đặc sản OCOP 3–5 sao của tỉnh thành nào, chọn bộ quà tặng nông sản hay tra cứu chính sách Bảo vệ 72 giờ (Escrow)?',
      timestamp: 'Trực tuyến',
    },
  ]);

  useEffect(() => {
    let active = true;
    void getAiAssistantStatus().then((status) => {
      if (!active) return;
      if (status.suggestedPrompts.length > 0) {
        setSuggestedPrompts(status.suggestedPrompts);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSend = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isSending) return;

    const seq = ++seqRef.current;
    const userTurn: ChatTurn = {
      id: `user-${String(seq)}`,
      role: 'user',
      content: trimmed,
      timestamp: 'Vừa xong',
    };

    setMessages((prev) => [...prev, userTurn]);
    setInput('');
    setIsSending(true);

    try {
      const res = await sendAiAssistantMessage({
        message: trimmed,
        ...(conversationId ? { conversationId } : {}),
        persona: 'CUSTOMER_CONCIERGE',
      });
      setConversationId(res.conversationId);
      if (res.suggestedPrompts.length > 0) {
        setSuggestedPrompts(res.suggestedPrompts);
      }

      const aiTurn: ChatTurn = {
        id: `ai-${String(seq)}`,
        role: 'assistant',
        content: cleanMarkdownText(res.answerMarkdown),
        timestamp: res.isFallback ? 'Trợ lý OCOPify' : 'AI Concierge',
        ...(res.cards.length > 0 ? { cards: res.cards } : {}),
        ...(res.citations.length > 0 ? { citations: res.citations } : {}),
      };
      setMessages((prev) => [...prev, aiTurn]);
    } finally {
      setIsSending(false);
      setTimeout(() => {
        listRef.current?.scrollToEnd({ animated: true });
      }, 120);
    }
  };

  const handleResetConversation = async () => {
    const prevId = conversationId;
    setConversationId(undefined);
    setMessages([
      {
        id: `welcome-${String(Date.now())}`,
        role: 'assistant',
        content:
          'Đã làm mới hội thoại! Hãy chọn một gợi ý bên dưới hoặc nhập đặc sản OCOP bạn đang tìm kiếm nhé.',
        timestamp: 'Vừa xong',
      },
    ]);
    if (prevId) {
      await clearAiConversation(prevId);
    }
  };

  const handleNavigateProductCard = (card: AiStructuredCard) => {
    const slugOrId =
      typeof card.data['slug'] === 'string' && card.data['slug'].trim()
        ? card.data['slug'].trim()
        : typeof card.data['id'] === 'string' && card.data['id'].trim()
          ? card.data['id'].trim()
          : typeof card.data['productId'] === 'string' && card.data['productId'].trim()
            ? card.data['productId'].trim()
            : '';

    setVisible(false);
    if (slugOrId) {
      router.push({ pathname: '/product/[id]', params: { id: slugOrId } });
    } else {
      router.push({ pathname: '/search', params: { q: card.title } });
    }
  };

  return (
    <>
      {/* Nút Floating AI Copilot (Nhỏ gọn, không che khuất nội dung hay BottomNavigation) */}
      <View
        pointerEvents="box-none"
        style={[
          styles.fabWrapper,
          {
            bottom: bottomOffset + Math.max(insets.bottom, 6),
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Mở Trợ lý AI OCOPify"
          onPress={() => {
            setVisible(true);
          }}
          style={({ pressed }) => [styles.fabButton, pressed && styles.fabButtonPressed]}
        >
          <View style={styles.fabIconCircle}>
            <Image
              accessibilityLabel="Logo OCOPify"
              resizeMode="contain"
              source={OCOPIFY_LOGO_MARK}
              style={styles.logoMarkImage}
            />
          </View>
          <Text style={styles.fabLabel}>Trợ lý AI</Text>
        </Pressable>
      </View>

      {/* Bottom Sheet / Modal Drawer Trợ lý AI OCOPify */}
      <Modal
        visible={visible}
        animationType="slide"
        transparent
        onRequestClose={() => {
          setVisible(false);
        }}
      >
        <View style={styles.modalBackdrop}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={[styles.sheetContainer, { paddingBottom: Math.max(insets.bottom, 12) }]}
          >
            {/* Header Drawer */}
            <View style={styles.sheetHeader}>
              <View style={styles.headerBrandRow}>
                <View style={styles.headerAvatar}>
                  <Image
                    accessibilityLabel="Logo Trợ lý AI OCOPify"
                    resizeMode="contain"
                    source={OCOPIFY_LOGO_MARK}
                    style={styles.logoMarkImage}
                  />
                </View>
                <View style={styles.flex}>
                  <View style={styles.titleWithBadgeRow}>
                    <Text numberOfLines={1} style={styles.sheetTitle}>
                      Trợ lý AI OCOPify
                    </Text>
                    <View style={styles.personaBadge}>
                      <Text style={styles.personaBadgeText}>CONCIERGE</Text>
                    </View>
                  </View>
                  <Text numberOfLines={1} style={styles.sheetSubtitle}>
                    Tư vấn đặc sản 34 tỉnh thành · Quà tặng · Bảo vệ 72h
                  </Text>
                </View>
              </View>

              <View style={styles.headerActions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Làm mới đoạn chat AI"
                  onPress={() => void handleResetConversation()}
                  style={styles.headerIconBtn}
                >
                  <Ionicons name="refresh-outline" size={18} color={COLORS.textPrimary} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Đóng Trợ lý AI"
                  onPress={() => {
                    setVisible(false);
                  }}
                  style={styles.headerIconBtn}
                >
                  <Ionicons name="close" size={20} color={COLORS.textPrimary} />
                </Pressable>
              </View>
            </View>

            {/* Danh sách tin nhắn & Thẻ sản phẩm gợi ý */}
            <FlatList
              ref={listRef}
              data={messages}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.chatListContent}
              showsVerticalScrollIndicator={false}
              ListFooterComponent={
                isSending ? (
                  <View style={styles.typingIndicatorRow}>
                    <ActivityIndicator size="small" color={COLORS.primary} />
                    <Text style={styles.typingText}>
                      Trợ lý AI OCOPify đang phân tích dữ liệu đặc sản...
                    </Text>
                  </View>
                ) : undefined
              }
              renderItem={({ item }) => {
                const isUser = item.role === 'user';
                return (
                  <View style={styles.turnContainer}>
                    <View
                      style={[
                        styles.bubbleRow,
                        isUser ? styles.bubbleRowUser : styles.bubbleRowAssistant,
                      ]}
                    >
                      {!isUser ? (
                        <View style={styles.assistantAvatar}>
                          <Image
                            accessibilityLabel="Avatar Trợ lý AI OCOPify"
                            resizeMode="contain"
                            source={OCOPIFY_LOGO_MARK}
                            style={styles.logoMarkImage}
                          />
                        </View>
                      ) : null}
                      <View
                        style={[styles.bubble, isUser ? styles.bubbleUser : styles.bubbleAssistant]}
                      >
                        <Text
                          style={[
                            styles.bubbleText,
                            isUser ? styles.bubbleTextUser : styles.bubbleTextAssistant,
                          ]}
                        >
                          {item.content}
                        </Text>
                        <Text
                          style={[
                            styles.bubbleTime,
                            isUser ? styles.bubbleTimeUser : styles.bubbleTimeAssistant,
                          ]}
                        >
                          {item.timestamp}
                        </Text>
                      </View>
                    </View>

                    {/* Structured Cards (PRODUCT_CARD / INSIGHT_CARD / KPI_CARD) */}
                    {item.cards && item.cards.length > 0 ? (
                      <View style={styles.cardsWrap}>
                        {item.cards.map((card, idx) => {
                          const priceLabel = formatMoneyVnd(
                            card.data['priceMinor'] ?? card.data['price'],
                          );
                          const starRating =
                            typeof card.data['ocopStarRating'] === 'number'
                              ? card.data['ocopStarRating']
                              : typeof card.data['starRating'] === 'number'
                                ? card.data['starRating']
                                : null;
                          const provinceLabel =
                            typeof card.data['provinceName'] === 'string'
                              ? card.data['provinceName']
                              : typeof card.data['vendorName'] === 'string'
                                ? card.data['vendorName']
                                : null;

                          return (
                            <Pressable
                              key={`${item.id}-card-${String(idx)}`}
                              accessibilityRole="button"
                              onPress={() => {
                                handleNavigateProductCard(card);
                              }}
                              style={styles.structuredCard}
                            >
                              <View style={styles.structuredCardIcon}>
                                <Ionicons
                                  name={
                                    card.type === 'PRODUCT_CARD' ? 'gift-outline' : 'bulb-outline'
                                  }
                                  size={18}
                                  color={COLORS.primary}
                                />
                              </View>
                              <View style={styles.flex}>
                                <View style={styles.structuredCardTopRow}>
                                  <Text numberOfLines={1} style={styles.structuredCardTitle}>
                                    {card.title}
                                  </Text>
                                  {starRating ? (
                                    <View style={styles.starPill}>
                                      <Ionicons name="star" size={10} color="#B45309" />
                                      <Text style={styles.starPillText}>{starRating}★</Text>
                                    </View>
                                  ) : null}
                                </View>
                                {provinceLabel ? (
                                  <Text numberOfLines={1} style={styles.structuredCardSub}>
                                    {provinceLabel}
                                  </Text>
                                ) : null}
                                {priceLabel ? (
                                  <Text style={styles.structuredCardPrice}>{priceLabel}</Text>
                                ) : null}
                              </View>
                              <Ionicons name="chevron-forward" size={16} color={COLORS.primary} />
                            </Pressable>
                          );
                        })}
                      </View>
                    ) : null}

                    {/* Citations */}
                    {item.citations && item.citations.length > 0 ? (
                      <View style={styles.citationsRow}>
                        {item.citations.map((cit, idx) => (
                          <View key={`${item.id}-cit-${String(idx)}`} style={styles.citationPill}>
                            <Ionicons
                              name="checkmark-circle-outline"
                              size={11}
                              color={COLORS.primary}
                            />
                            <Text numberOfLines={1} style={styles.citationText}>
                              {cit.label}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </View>
                );
              }}
            />

            {/* Gợi ý câu hỏi nhanh (Suggested Prompts) */}
            <View style={styles.promptsBar}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.promptsScroll}
              >
                {suggestedPrompts.map((prompt) => (
                  <Pressable
                    key={prompt}
                    accessibilityRole="button"
                    disabled={isSending}
                    onPress={() => void handleSend(prompt)}
                    style={styles.promptChip}
                  >
                    <Ionicons name="sparkles-outline" size={12} color={COLORS.primary} />
                    <Text numberOfLines={1} style={styles.promptChipText}>
                      {prompt}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>

            {/* Ô nhập câu hỏi */}
            <View style={styles.inputRow}>
              <TextInput
                value={input}
                onChangeText={setInput}
                editable={!isSending}
                placeholder="Hỏi AI về đặc sản OCOP, quà biếu, đơn hàng..."
                placeholderTextColor={COLORS.textMuted}
                style={styles.textInput}
                returnKeyType="send"
                onSubmitEditing={() => void handleSend(input)}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Gửi câu hỏi cho AI"
                disabled={!input.trim() || isSending}
                onPress={() => void handleSend(input)}
                style={[styles.sendBtn, (!input.trim() || isSending) && styles.sendBtnDisabled]}
              >
                <Ionicons name="send" size={17} color="#FFFFFF" />
              </Pressable>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  fabWrapper: {
    position: 'absolute',
    right: 16,
    zIndex: 50,
  },
  fabButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#064E3B',
    paddingLeft: 8,
    paddingRight: 13,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#34D399',
    shadowColor: '#064E3B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 8,
    elevation: 6,
  },
  fabButtonPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.97 }],
  },
  fabIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    padding: 3,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoMarkImage: {
    width: '100%',
    height: '100%',
  },
  fabLabel: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    backgroundColor: COLORS.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '86%',
    minHeight: '68%',
    overflow: 'hidden',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 14,
    backgroundColor: '#064E3B',
    borderBottomWidth: 1,
    borderBottomColor: '#047857',
  },
  headerBrandRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#34D399',
    padding: 4,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleWithBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sheetTitle: {
    color: '#FFFFFF',
    fontSize: FONT_SIZE.lg,
    fontWeight: '800',
  },
  personaBadge: {
    backgroundColor: 'rgba(52, 211, 153, 0.22)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#34D399',
  },
  personaBadgeText: {
    color: '#A7F3D0',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  sheetSubtitle: {
    color: '#A7F3D0',
    fontSize: 11,
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatListContent: {
    padding: SPACING.lg,
    gap: 14,
  },
  turnContainer: {
    gap: 8,
  },
  bubbleRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  bubbleRowAssistant: {
    justifyContent: 'flex-start',
  },
  bubbleRowUser: {
    justifyContent: 'flex-end',
  },
  assistantAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    padding: 3,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubble: {
    maxWidth: '82%',
    borderRadius: RADIUS.xl,
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 4,
  },
  bubbleAssistant: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  bubbleUser: {
    backgroundColor: COLORS.primary,
  },
  bubbleText: {
    fontSize: 14,
    lineHeight: 20,
  },
  bubbleTextAssistant: {
    color: COLORS.textPrimary,
  },
  bubbleTextUser: {
    color: '#FFFFFF',
  },
  bubbleTime: {
    fontSize: 10,
    alignSelf: 'flex-end',
  },
  bubbleTimeAssistant: {
    color: COLORS.textMuted,
  },
  bubbleTimeUser: {
    color: '#D1FAE5',
  },
  cardsWrap: {
    marginLeft: 36,
    gap: 8,
  },
  structuredCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: RADIUS.lg,
    padding: 10,
  },
  structuredCardIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  structuredCardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  structuredCardTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  starPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  starPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#B45309',
  },
  structuredCardSub: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  structuredCardPrice: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primary,
    marginTop: 2,
  },
  citationsRow: {
    marginLeft: 36,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  citationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  citationText: {
    fontSize: 10,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  typingIndicatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  typingText: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontStyle: 'italic',
  },
  promptsBar: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.surface,
    paddingVertical: 8,
  },
  promptsScroll: {
    paddingHorizontal: SPACING.lg,
    gap: 8,
  },
  promptChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    maxWidth: 260,
  },
  promptChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: SPACING.lg,
    paddingTop: 10,
    paddingBottom: 6,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  textInput: {
    flex: 1,
    height: 44,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 999,
    paddingHorizontal: 16,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    opacity: 0.45,
  },
});
