import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import {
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
  type ImageSourcePropType,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { sendAiAssistantMessage } from '@/services/ai-assistant';
import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro static asset
const OCOPIFY_LOGO_MARK = require('../../assets/images/logo-mark.png') as ImageSourcePropType;

interface SupportMessage {
  id: string;
  sender: 'agent' | 'user';
  text: string;
  timestamp: string;
}

type SupportTab = 'policies' | 'chat';

const QUICK_TOPICS = [
  'Kiểm tra tình trạng đơn hàng của tôi',
  'Hướng dẫn yêu cầu Trả hàng / Hoàn tiền',
  'Cách áp dụng mã Voucher OCOPify',
  'Liên hệ Hợp tác xã về chất lượng nông sản',
];

const ESCROW_STEPS = [
  {
    step: '01',
    title: 'Thanh toán an toàn vào Quỹ Ký Quỹ (Escrow)',
    desc: 'Tiền thanh toán của bạn được OCOPify giữ hộ an toàn, chưa chuyển ngay cho Hợp tác xã.',
  },
  {
    step: '02',
    title: 'Đồng kiểm & Bảo vệ 72 Giờ sau khi nhận hàng',
    desc: 'Kể từ lúc giao thành công, bạn có trọn vẹn 72 giờ để thưởng thức, kiểm tra tem QR truy xuất và hạn sử dụng (> 50% chu kỳ).',
  },
  {
    step: '03',
    title: 'Tự động đóng băng quỹ nếu phát sinh khiếu nại',
    desc: 'Nếu bạn gửi yêu cầu Hoàn tiền trong 72h, quỹ Escrow lập tức chuyển sang trạng thái FROZEN để bảo vệ 100% quyền lợi người mua.',
  },
];

const OCOP_STARS = [
  {
    stars: 'OCOP 5 Sao ★★★★★',
    badge: 'Cấp Quốc Gia',
    desc: 'Tinh hoa đặc sản Việt Nam đạt chuẩn quốc tế (ISO/HACCP/GlobalGAP), đủ điều kiện xuất khẩu và làm quà tặng ngoại giao.',
  },
  {
    stars: 'OCOP 4 Sao ★★★★',
    badge: 'Cấp Tỉnh Cao Cấp',
    desc: 'Sản phẩm đặc trưng vùng miền có chất lượng vượt trội, bao bì chuẩn mực, truy xuất nguồn gốc rõ ràng và có tiềm năng nâng hạng 5 sao.',
  },
  {
    stars: 'OCOP 3 Sao ★★★',
    badge: 'Đặc Sản Bản Địa Chuẩn Hóa',
    desc: 'Nông sản địa phương nguyên bản do các Hợp tác xã sản xuất, được chứng nhận vệ sinh an toàn thực phẩm và kiểm định định kỳ.',
  },
];

const FAQ_ITEMS = [
  {
    id: 'faq-1',
    question: 'Chính sách "Bảo vệ 72 giờ" của OCOPify hoạt động như thế nào?',
    answer:
      'Toàn bộ số tiền thanh toán đơn hàng của bạn được giữ trong Quỹ Ký Quỹ (Escrow) của sàn trong 72 giờ kể từ thời điểm đơn vị vận chuyển cập nhật "Đã giao hàng". Chỉ khi bạn bấm "Đã nhận được hàng" hoặc hết 72 giờ không có khiếu nại, sàn mới giải ngân cho Hợp tác xã.',
  },
  {
    id: 'faq-2',
    question: 'Sự khác biệt giữa Hoàn tiền bằng Voucher RFD và Hoàn tiền Ngân hàng?',
    answer:
      '• Luồng 1 (Nông sản tươi sống dập nát / sai mô tả - Không cần trả hàng): Bạn nhận ngay Voucher hoàn tiền 100% (mã RFD-...) vào Kho Voucher ngay khi Admin duyệt, dùng trừ trực tiếp cho đơn tiếp theo.\n• Luồng 2 (Trả hàng hoàn tiền): Sau khi bưu tá thu hồi kiện hàng về HTX, sàn hoàn 100% tiền mặt về tài khoản ngân hàng của bạn trong 1–3 ngày làm việc.',
  },
  {
    id: 'faq-3',
    question: 'Làm sao để kiểm tra chứng nhận nông sản OCOP chính hãng?',
    answer:
      'Mỗi sản phẩm trên sàn OCOPify đều công khai số Quyết định công nhận OCOP (3 Sao, 4 Sao, 5 Sao), cơ quan cấp, thời hạn hiệu lực và hồ sơ chứng nhận đính kèm ngay tại tab "Thông tin sản phẩm" trên trang chi tiết.',
  },
];

export default function SupportScreen() {
  const router = useRouter();
  const { tab: initialTabParam } = useLocalSearchParams<{ tab?: string }>();
  const [activeTab, setActiveTab] = useState<SupportTab>(
    initialTabParam === 'chat' ? 'chat' : 'policies',
  );
  const [expandedFaqId, setExpandedFaqId] = useState<string | null>('faq-1');
  const [input, setInput] = useState('');
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const messageSeqRef = useRef(1);
  const [messages, setMessages] = useState<SupportMessage[]>([
    {
      id: 'welcome-1',
      sender: 'agent',
      text: 'Xin chào! Chào mừng bạn đến với Trung tâm Hỗ trợ Khách hàng OCOPify. Tôi có thể giúp gì cho bạn hôm nay?',
      timestamp: 'Vừa xong',
    },
  ]);

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed) return;

    const seq = ++messageSeqRef.current;
    const userMsg: SupportMessage = {
      id: `user-${String(seq)}`,
      sender: 'user',
      text: trimmed,
      timestamp: 'Vừa xong',
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');

    const aiRes = await sendAiAssistantMessage({
      message: trimmed,
      ...(conversationId ? { conversationId } : {}),
      persona: 'CUSTOMER_CONCIERGE',
    });
    setConversationId(aiRes.conversationId);
    const replyText = aiRes.answerMarkdown
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/^#{1,4}\s+/gm, '• ')
      .trim();

    const replyMsg: SupportMessage = {
      id: `agent-${String(seq)}`,
      sender: 'agent',
      text: replyText,
      timestamp: 'Vừa xong',
    };

    setMessages((prev) => [...prev, replyMsg]);
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right', 'bottom']}>
      {/* Top Bar */}
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          onPress={() => {
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace('/profile');
            }
          }}
          style={styles.backBtn}
        >
          <Ionicons name="arrow-back" size={22} color={COLORS.textPrimary} />
        </Pressable>
        <View style={styles.headerInfo}>
          <Text numberOfLines={1} style={styles.headerTitle}>
            Trung tâm Trợ giúp & Chính sách
          </Text>
          <View style={styles.statusRow}>
            <View style={styles.onlineDot} />
            <Text style={styles.statusText}>Bảo vệ người mua 100% · Hỗ trợ 24/7</Text>
          </View>
        </View>
      </View>

      {/* Mode Switcher Tabs */}
      <View style={styles.switcherBar}>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setActiveTab('policies');
          }}
          style={[styles.switcherTab, activeTab === 'policies' && styles.switcherTabActive]}
        >
          <Ionicons
            name="shield-checkmark-outline"
            size={16}
            color={activeTab === 'policies' ? '#FFFFFF' : COLORS.textPrimary}
          />
          <Text
            style={[
              styles.switcherTabText,
              activeTab === 'policies' && styles.switcherTabTextActive,
            ]}
          >
            Chính sách & Bảo vệ 72h
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setActiveTab('chat');
          }}
          style={[styles.switcherTab, activeTab === 'chat' && styles.switcherTabActive]}
        >
          <Ionicons
            name="chatbubbles-outline"
            size={16}
            color={activeTab === 'chat' ? '#FFFFFF' : COLORS.textPrimary}
          />
          <Text
            style={[styles.switcherTabText, activeTab === 'chat' && styles.switcherTabTextActive]}
          >
            Chat CSKH Trực tuyến
          </Text>
        </Pressable>
      </View>

      {activeTab === 'policies' ? (
        <ScrollView
          contentContainerStyle={styles.policyContent}
          showsVerticalScrollIndicator={false}
        >
          {/* 72h Escrow Hero */}
          <View style={styles.escrowHeroCard}>
            <View style={styles.escrowPill}>
              <Ionicons name="shield-checkmark" size={14} color="#34D399" />
              <Text style={styles.escrowPillText}>BẢO VỆ NGƯỜI MUA 72 GIỜ (ESCROW)</Text>
            </View>
            <Text style={styles.escrowHeroTitle}>
              An tâm mua sắm đặc sản OCOP chính gốc từ Hợp tác xã
            </Text>
            <Text style={styles.escrowHeroDesc}>
              Mọi đơn hàng trên OCOPify đều được bảo chứng bởi Quỹ Ký Quỹ (Escrow) 72 giờ và cam kết
              Date mới trên 50% chu kỳ sử dụng.
            </Text>
          </View>

          {/* 3 Escrow Steps */}
          <View style={styles.sectionCard}>
            <Text style={styles.sectionHeading}>Cơ chế Ký quỹ Bảo vệ 72 Giờ</Text>
            {ESCROW_STEPS.map((item) => (
              <View key={item.step} style={styles.stepRow}>
                <View style={styles.stepBadge}>
                  <Text style={styles.stepBadgeText}>{item.step}</Text>
                </View>
                <View style={styles.stepBody}>
                  <Text style={styles.stepTitle}>{item.title}</Text>
                  <Text style={styles.stepDesc}>{item.desc}</Text>
                </View>
              </View>
            ))}
          </View>

          {/* 2 Refund Flows */}
          <View style={styles.sectionCard}>
            <Text style={styles.sectionHeading}>2 Luồng Hoàn tiền Minh bạch</Text>
            <View style={styles.refundFlowBox}>
              <View style={styles.refundFlowHeader}>
                <Ionicons name="flash" size={18} color="#D97706" />
                <Text style={styles.refundFlowTitle}>
                  Luồng 1: Hàng tươi sống hư hỏng (Không cần trả hàng)
                </Text>
              </View>
              <Text style={styles.refundFlowDesc}>
                Áp dụng cho nông sản tươi sống bị dập nát hoặc sai cam kết OCOP. Ngay khi Admin
                duyệt minh chứng ảnh/video, hệ thống phát hành ngay{' '}
                <Text style={styles.boldText}>Voucher Hoàn Tiền 100% (mã RFD-...)</Text> vào Kho
                Voucher của bạn.
              </Text>
            </View>

            <View style={[styles.refundFlowBox, styles.refundFlowBank]}>
              <View style={styles.refundFlowHeader}>
                <Ionicons name="business-outline" size={18} color={COLORS.primary} />
                <Text style={styles.refundFlowTitle}>
                  Luồng 2: Trả hàng & Hoàn tiền về Ngân hàng
                </Text>
              </View>
              <Text style={styles.refundFlowDesc}>
                Áp dụng khi giao sai phân loại hoặc thiếu số lượng. Bưu tá thu hồi hàng miễn phí và
                hoàn 100% tiền về tài khoản ngân hàng của bạn.
              </Text>
            </View>
          </View>

          {/* OCOP 3-4-5 Star Standards */}
          <View style={styles.sectionCard}>
            <Text style={styles.sectionHeading}>Phân hạng Tiêu chuẩn OCOP Quốc gia</Text>
            {OCOP_STARS.map((tier) => (
              <View key={tier.stars} style={styles.starTierRow}>
                <View style={styles.starTierTop}>
                  <Text style={styles.starTierTitle}>{tier.stars}</Text>
                  <View style={styles.starTierBadge}>
                    <Text style={styles.starTierBadgeText}>{tier.badge}</Text>
                  </View>
                </View>
                <Text style={styles.starTierDesc}>{tier.desc}</Text>
              </View>
            ))}
          </View>

          {/* FAQ Accordion */}
          <View style={styles.sectionCard}>
            <Text style={styles.sectionHeading}>Câu hỏi thường gặp (FAQ)</Text>
            {FAQ_ITEMS.map((faq) => {
              const isOpen = expandedFaqId === faq.id;
              return (
                <Pressable
                  key={faq.id}
                  accessibilityRole="button"
                  onPress={() => {
                    setExpandedFaqId(isOpen ? null : faq.id);
                  }}
                  style={styles.faqItem}
                >
                  <View style={styles.faqHeaderRow}>
                    <Text style={styles.faqQuestion}>{faq.question}</Text>
                    <Ionicons
                      name={isOpen ? 'chevron-up' : 'chevron-down'}
                      size={18}
                      color={COLORS.primary}
                    />
                  </View>
                  {isOpen ? <Text style={styles.faqAnswer}>{faq.answer}</Text> : null}
                </Pressable>
              );
            })}
          </View>

          {/* CTA to Live Chat */}
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setActiveTab('chat');
            }}
            style={styles.openChatBannerBtn}
          >
            <Ionicons name="headset-outline" size={20} color="#FFFFFF" />
            <Text style={styles.openChatBannerText}>
              Cần hỗ trợ trực tiếp? Chat với CSKH OCOPify ngay
            </Text>
          </Pressable>
        </ScrollView>
      ) : (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <FlatList
            data={messages}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.chatList}
            ListHeaderComponent={
              <View style={styles.topicsCard}>
                <Text style={styles.topicsTitle}>Chủ đề hỗ trợ nhanh:</Text>
                <View style={styles.topicsGrid}>
                  {QUICK_TOPICS.map((topic) => (
                    <Pressable
                      key={topic}
                      accessibilityRole="button"
                      onPress={() => sendMessage(topic)}
                      style={styles.topicChip}
                    >
                      <Ionicons name="sparkles-outline" size={14} color={COLORS.primary} />
                      <Text style={styles.topicChipText}>{topic}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            }
            renderItem={({ item }) => {
              const isUser = item.sender === 'user';
              return (
                <View
                  style={[styles.bubbleRow, isUser ? styles.bubbleRowUser : styles.bubbleRowAgent]}
                >
                  {!isUser ? (
                    <View style={styles.agentAvatar}>
                      <Image
                        accessibilityLabel="Avatar Trợ lý OCOPify"
                        resizeMode="contain"
                        source={OCOPIFY_LOGO_MARK}
                        style={styles.agentAvatarImage}
                      />
                    </View>
                  ) : null}
                  <View style={[styles.bubble, isUser ? styles.bubbleUser : styles.bubbleAgent]}>
                    <Text
                      style={[
                        styles.bubbleText,
                        isUser ? styles.bubbleTextUser : styles.bubbleTextAgent,
                      ]}
                    >
                      {item.text}
                    </Text>
                    <Text
                      style={[
                        styles.bubbleTime,
                        isUser ? styles.bubbleTimeUser : styles.bubbleTimeAgent,
                      ]}
                    >
                      {item.timestamp}
                    </Text>
                  </View>
                </View>
              );
            }}
          />

          <View style={styles.inputBar}>
            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder="Nhập câu hỏi hoặc mã đơn hàng cần hỗ trợ..."
              placeholderTextColor={COLORS.textMuted}
              style={styles.textInput}
              onSubmitEditing={() => sendMessage(input)}
              returnKeyType="send"
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Gửi tin nhắn"
              onPress={() => sendMessage(input)}
              style={[styles.sendBtn, !input.trim() && styles.sendBtnDisabled]}
              disabled={!input.trim()}
            >
              <Ionicons name="send" size={18} color={COLORS.surface} />
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.background,
  },
  headerInfo: {
    flex: 1,
    gap: 2,
  },
  headerTitle: {
    fontSize: FONT_SIZE.lg,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  onlineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#10B981',
  },
  statusText: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textMuted,
  },
  switcherBar: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 10,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  switcherTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  switcherTabActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  switcherTabText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  switcherTabTextActive: {
    color: '#FFFFFF',
  },
  policyContent: {
    padding: SPACING.lg,
    gap: SPACING.lg,
    paddingBottom: 36,
  },
  escrowHeroCard: {
    backgroundColor: '#064E3B',
    borderRadius: RADIUS.xxl,
    padding: SPACING.xl,
    gap: SPACING.sm,
  },
  escrowPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  escrowPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#A7F3D0',
    letterSpacing: 0.5,
  },
  escrowHeroTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
    lineHeight: 27,
  },
  escrowHeroDesc: {
    fontSize: 13,
    color: '#D1FAE5',
    lineHeight: 20,
  },
  sectionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: SPACING.md,
  },
  sectionHeading: {
    fontSize: FONT_SIZE.lg,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  stepBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBadgeText: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.primary,
  },
  stepBody: {
    flex: 1,
    gap: 3,
  },
  stepTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  stepDesc: {
    fontSize: 13,
    color: COLORS.textBody,
    lineHeight: 19,
  },
  refundFlowBox: {
    backgroundColor: '#FFFBEB',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: '#FDE68A',
    gap: 6,
  },
  refundFlowBank: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  refundFlowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  refundFlowTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  refundFlowDesc: {
    fontSize: 13,
    color: COLORS.textBody,
    lineHeight: 19,
  },
  boldText: {
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  starTierRow: {
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    gap: 6,
  },
  starTierTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  starTierTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.primary,
  },
  starTierBadge: {
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  starTierBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
  starTierDesc: {
    fontSize: 13,
    color: COLORS.textBody,
    lineHeight: 19,
  },
  faqItem: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
    paddingTop: SPACING.md,
    gap: 8,
  },
  faqHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  faqQuestion: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
    lineHeight: 20,
  },
  faqAnswer: {
    fontSize: 13,
    color: COLORS.textBody,
    lineHeight: 20,
  },
  openChatBannerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.xl,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  openChatBannerText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  chatList: {
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  topicsCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  topicsTitle: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  topicsGrid: {
    gap: SPACING.xs,
  },
  topicChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.primaryLight,
  },
  topicChipText: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
    color: COLORS.primary,
    flex: 1,
  },
  bubbleRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  bubbleRowAgent: {
    justifyContent: 'flex-start',
  },
  bubbleRowUser: {
    justifyContent: 'flex-end',
  },
  agentAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    padding: 3,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  agentAvatarImage: {
    width: '100%',
    height: '100%',
  },
  bubble: {
    maxWidth: '78%',
    borderRadius: RADIUS.xl,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    gap: 4,
  },
  bubbleAgent: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  bubbleUser: {
    backgroundColor: COLORS.primary,
  },
  bubbleText: {
    fontSize: FONT_SIZE.base,
    lineHeight: 20,
  },
  bubbleTextAgent: {
    color: COLORS.textPrimary,
  },
  bubbleTextUser: {
    color: COLORS.surface,
  },
  bubbleTime: {
    fontSize: 11,
    alignSelf: 'flex-end',
  },
  bubbleTimeAgent: {
    color: COLORS.textMuted,
  },
  bubbleTimeUser: {
    color: '#D1FAE5',
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  textInput: {
    flex: 1,
    minHeight: 42,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.background,
    paddingHorizontal: SPACING.lg,
    fontSize: FONT_SIZE.base,
    color: COLORS.textPrimary,
    borderWidth: 1,
    borderColor: COLORS.border,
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
