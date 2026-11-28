import { apiRequest, isRecord } from './api-client';

export type AiPersona = 'CUSTOMER_CONCIERGE' | 'VENDOR_STRATEGIST' | 'ADMIN_COPILOT';

export type AiCardType = 'PRODUCT_CARD' | 'KPI_CARD' | 'INSIGHT_CARD' | 'APPLICATION_CARD';

export interface AiStructuredCard {
  type: AiCardType;
  title: string;
  data: Record<string, unknown>;
}

export interface AiCitation {
  label: string;
  source: string;
  url?: string;
}

export interface AiAssistantStatus {
  enabled: boolean;
  roles: string[];
  currentPersona: AiPersona;
  suggestedPrompts: string[];
}

export interface AiChatResponse {
  conversationId: string;
  answerMarkdown: string;
  suggestedPrompts: string[];
  cards: AiStructuredCard[];
  citations: AiCitation[];
  isFallback: boolean;
}

export const DEFAULT_CUSTOMER_PROMPTS: string[] = [
  'Gợi ý đặc sản OCOP 5 sao làm quà biếu cao cấp',
  'Đặc sản trà & cà phê vùng Tây Bắc và Tây Nguyên',
  'Chính sách Bảo vệ người mua 72 giờ (Escrow) là gì?',
  'Cách áp dụng Voucher hoàn tiền RFD và mã giảm giá HTX',
];

function readString(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback;
}

function buildLocalFallbackResponse(message: string, conversationId?: string): AiChatResponse {
  const q = message.toLowerCase();
  let answerMarkdown =
    'Xin chào! Tôi là **Trợ lý Mua sắm AI OCOPify (Customer Concierge)**. Tôi có thể giúp bạn tìm kiếm đặc sản OCOP 3-5 sao theo 34 tỉnh thành, tư vấn bộ quà tặng nông sản bản địa, hoặc giải đáp chính sách Bảo vệ 72 giờ (Escrow).';

  if (q.includes('5 sao') || q.includes('quà') || q.includes('biếu')) {
    answerMarkdown =
      'Các sản phẩm **OCOP 5 Sao cấp Quốc gia** rất được ưa chuộng làm quà biếu ngoại giao và gia đình gồm:\n\n• **Trà Đinh Tân Cương (Thái Nguyên)** & **Trà Shan Tuyết Cổ Thụ (Sơn La, Tuyên Quang)**\n• **Cà phê Robusta & Hạt Mắc ca Đắk Lắk**\n• **Yến sào Khánh Hòa & Tỏi cô đơn Lý Sơn (Quảng Ngãi)**\n\nBạn có thể mở **Bản đồ số OCOP 34 tỉnh thành** và lọc tab **5 Sao** để xem trực tiếp từng Hợp tác xã chính gốc.';
  } else if (q.includes('72') || q.includes('escrow') || q.includes('hoàn tiền')) {
    answerMarkdown =
      'Chính sách **Bảo vệ người mua 72 giờ (Escrow)** của OCOPify bảo vệ 100% quyền lợi của bạn:\n\n1. Tiền thanh toán được giữ an toàn trong **Quỹ Ký Quỹ (Escrow)** của sàn.\n2. Trong vòng **72 giờ kể từ khi giao hàng thành công**, nếu nông sản bị dập nát hoặc sai mô tả, bạn có thể gửi yêu cầu Hoàn tiền kèm ảnh/video.\n3. Bạn được chọn nhận **Voucher Hoàn Tiền 100% (mã RFD-...)** ngay lập tức (không cần trả hàng với nông sản tươi sống) hoặc hoàn tiền 100% về tài khoản Ngân hàng.';
  } else if (q.includes('voucher') || q.includes('giảm giá')) {
    answerMarkdown =
      'Trên OCOPify, bạn có thể kết hợp **2 tầng ưu đãi cùng lúc** khi thanh toán:\n\n• **Voucher của Hợp tác xã (Vendor Voucher)**: Áp dụng riêng cho từng kiện hàng HTX.\n• **OCOPify Voucher (Platform Voucher / Voucher RFD-...)**: Áp dụng trên tổng đơn hàng toàn sàn tại bước Giỏ hàng hoặc Thanh toán.';
  }

  return {
    conversationId: conversationId ?? `local-${String(Date.now())}`,
    answerMarkdown,
    suggestedPrompts: DEFAULT_CUSTOMER_PROMPTS,
    cards: [],
    citations: [
      {
        label: 'Cẩm nang OCOPify & Bảo vệ 72h',
        source: 'Hệ thống Trợ lý AI OCOPify',
      },
    ],
    isFallback: true,
  };
}

export async function getAiAssistantStatus(): Promise<AiAssistantStatus> {
  try {
    const raw = await apiRequest('/ai-assistant/status');
    const root = isRecord(raw) && isRecord(raw['data']) ? raw['data'] : raw;
    if (isRecord(root)) {
      const promptsRaw = Array.isArray(root['suggestedPrompts']) ? root['suggestedPrompts'] : [];
      const suggestedPrompts = promptsRaw
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim());
      return {
        enabled: typeof root['enabled'] === 'boolean' ? root['enabled'] : true,
        roles: Array.isArray(root['roles'])
          ? root['roles'].filter((r): r is string => typeof r === 'string')
          : ['PUBLIC', 'CUSTOMER'],
        currentPersona: 'CUSTOMER_CONCIERGE',
        suggestedPrompts: suggestedPrompts.length > 0 ? suggestedPrompts : DEFAULT_CUSTOMER_PROMPTS,
      };
    }
  } catch {
    // Fallback default status when offline
  }
  return {
    enabled: true,
    roles: ['PUBLIC', 'CUSTOMER'],
    currentPersona: 'CUSTOMER_CONCIERGE',
    suggestedPrompts: DEFAULT_CUSTOMER_PROMPTS,
  };
}

export async function sendAiAssistantMessage(input: {
  message: string;
  conversationId?: string;
  persona?: AiPersona;
}): Promise<AiChatResponse> {
  try {
    const raw = await apiRequest('/ai-assistant/messages', {
      method: 'POST',
      body: {
        message: input.message.trim(),
        ...(input.conversationId ? { conversationId: input.conversationId } : {}),
        persona: input.persona ?? 'CUSTOMER_CONCIERGE',
      },
    });
    const root = isRecord(raw) && isRecord(raw['data']) ? raw['data'] : raw;
    if (isRecord(root)) {
      const answerMarkdown =
        readString(root['answerMarkdown']) ||
        readString(root['reply']) ||
        readString(root['message']);
      if (answerMarkdown) {
        const promptsRaw = Array.isArray(root['suggestedPrompts']) ? root['suggestedPrompts'] : [];
        const suggestedPrompts = promptsRaw
          .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
          .map((p) => p.trim());

        const cardsRaw = Array.isArray(root['cards']) ? root['cards'] : [];
        const cards: AiStructuredCard[] = [];
        for (const item of cardsRaw) {
          if (isRecord(item) && isRecord(item['data'])) {
            const rawType = readString(item['type'], 'INSIGHT_CARD');
            const cardType: AiCardType =
              rawType === 'PRODUCT_CARD' ||
              rawType === 'KPI_CARD' ||
              rawType === 'INSIGHT_CARD' ||
              rawType === 'APPLICATION_CARD'
                ? rawType
                : 'INSIGHT_CARD';
            cards.push({
              type: cardType,
              title: readString(item['title'], 'Gợi ý từ AI'),
              data: item['data'],
            });
          }
        }

        const citationsRaw = Array.isArray(root['citations']) ? root['citations'] : [];
        const citations: AiCitation[] = [];
        for (const c of citationsRaw) {
          if (isRecord(c)) {
            const label = readString(c['label']);
            const source = readString(c['source']);
            const url = readString(c['url']);
            if (label) {
              citations.push({
                label,
                source: source || 'OCOPify',
                ...(url ? { url } : {}),
              });
            }
          }
        }

        return {
          conversationId: readString(root['conversationId'], `conv-${String(Date.now())}`),
          answerMarkdown,
          suggestedPrompts:
            suggestedPrompts.length > 0 ? suggestedPrompts : DEFAULT_CUSTOMER_PROMPTS,
          cards,
          citations,
          isFallback: Boolean(root['isFallback']),
        };
      }
    }
  } catch {
    // Graceful local fallback if network or AI Worker is temporarily unreachable
  }

  return buildLocalFallbackResponse(input.message, input.conversationId);
}

export async function clearAiConversation(conversationId: string): Promise<void> {
  if (!conversationId || conversationId.startsWith('local-')) return;
  try {
    await apiRequest(`/ai-assistant/conversations/${encodeURIComponent(conversationId)}`, {
      method: 'DELETE',
    });
  } catch {
    // Ignore delete error
  }
}
