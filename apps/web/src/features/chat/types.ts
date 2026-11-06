export type ChatSenderRole = 'CUSTOMER' | 'VENDOR';
export type ChatMessageType = 'TEXT' | 'IMAGE' | 'STICKER' | 'PRODUCT_CARD';

export interface ChatProductPayload {
  id: string;
  slug: string;
  name: string;
  thumbnailUrl?: string | null | undefined;
  priceMinor: number;
  ocopStarRating?: number | null | undefined;
}

export interface ChatMessageReaction {
  emoji: string;
  userId: string;
  userRole: ChatSenderRole;
  userName?: string | undefined;
  createdAt: string;
}

export const MESSENGER_REACTION_EMOJIS = ['👍', '❤️', '😆', '😮', '😢', '🙏'] as const;

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderRole: ChatSenderRole;
  senderUserId: string;
  messageType: ChatMessageType;
  content: string | null;
  stickerId: string | null;
  mediaUrls: string[];
  productPayload: ChatProductPayload | null;
  orderCodeRef: string | null;
  reactions?: ChatMessageReaction[] | undefined;
  isRead: boolean;
  createdAt: string;
}

export interface ChatConversationItem {
  id: string;
  customerId: string;
  vendorId: string;
  lastProductId: string | null;
  lastMessagePreview: string;
  lastMessageAt: string;
  customerUnreadCount: number;
  vendorUnreadCount: number;
  createdAt: string;
  updatedAt: string;
  vendor?:
    | {
        id: string;
        slug: string;
        name: string;
        logoUrl: string | null;
        addressProvince: string | null;
      }
    | undefined;
  customer?:
    | {
        id: string;
        fullName: string;
        avatarUrl: string | null;
        email: string;
      }
    | undefined;
  lastProduct?:
    | {
        id: string;
        slug: string;
        name: string;
        priceMinor: number;
        thumbnailUrl: string | null;
      }
    | null
    | undefined;
}

export interface StartConversationPayload {
  vendorId?: string | undefined;
  vendorSlug?: string | undefined;
  productId?: string | undefined;
  productPayload?: ChatProductPayload | undefined;
  orderCode?: string | undefined;
}

export interface SendChatMessageInput {
  messageType: ChatMessageType;
  content?: string | undefined;
  stickerId?: string | undefined;
  mediaUrls?: string[] | undefined;
  productPayload?: ChatProductPayload | undefined;
  orderCodeRef?: string | undefined;
}

export interface OcopSticker {
  id: string;
  label: string;
  emoji: string;
  subtext: string;
  category?: 'greeting' | 'quality' | 'delivery' | 'trade' | 'review' | undefined;
}

export const STICKER_CATEGORIES = [
  { id: 'all', label: 'Tất cả' },
  { id: 'greeting', label: 'Chào hỏi' },
  { id: 'quality', label: 'Chất lượng OCOP' },
  { id: 'delivery', label: 'Vận chuyển' },
  { id: 'trade', label: 'Ưu đãi & Đơn' },
  { id: 'review', label: 'Cảm ơn' },
] as const;

export const OCOP_STICKERS: OcopSticker[] = [
  // 1. Chào hỏi & Giao tiếp (Greetings)
  {
    id: 'ocop_hello',
    label: 'Chào bạn nhé!',
    emoji: '👋',
    subtext: 'Nông sản xin chào',
    category: 'greeting',
  },
  {
    id: 'ocop_consult',
    label: 'Cần tư vấn!',
    emoji: '💬',
    subtext: 'Hỗ trợ tức thì',
    category: 'greeting',
  },
  {
    id: 'ocop_call',
    label: 'Alo có ngay!',
    emoji: '📞',
    subtext: 'Tư vấn nhiệt tình',
    category: 'greeting',
  },
  {
    id: 'ocop_welcome',
    label: 'Rất hân hạnh!',
    emoji: '🤝',
    subtext: 'Đón chào quý khách',
    category: 'greeting',
  },

  // 2. Tiêu chuẩn & Chất lượng OCOP (Quality & Standards)
  {
    id: 'ocop_star',
    label: 'Chuẩn OCOP!',
    emoji: '⭐',
    subtext: 'Chứng nhận chất lượng',
    category: 'quality',
  },
  {
    id: 'ocop_genuine',
    label: 'Hàng chính gốc',
    emoji: '🏅',
    subtext: 'Đặc sản địa phương',
    category: 'quality',
  },
  {
    id: 'ocop_organic',
    label: '100% Tự nhiên',
    emoji: '🍃',
    subtext: 'Xanh sạch an lành',
    category: 'quality',
  },
  {
    id: 'ocop_certified',
    label: 'Bao chuẩn vị',
    emoji: '🛡️',
    subtext: 'Đạt chuẩn kiểm định',
    category: 'quality',
  },
  {
    id: 'ocop_fresh',
    label: 'Hàng tươi mới!',
    emoji: '🥬',
    subtext: 'Thu hoạch trong ngày',
    category: 'quality',
  },
  {
    id: 'ocop_harvest',
    label: 'Mới ra lò!',
    emoji: '🌾',
    subtext: 'Vừa sấy đóng gói',
    category: 'quality',
  },
  {
    id: 'ocop_honey',
    label: 'Thơm ngọt lành',
    emoji: '🍯',
    subtext: 'Mật ngọt vùng cao',
    category: 'quality',
  },
  {
    id: 'ocop_tea',
    label: 'Đặc sản trà',
    emoji: '🍵',
    subtext: 'Hương vị truyền thống',
    category: 'quality',
  },

  // 3. Đóng gói & Vận chuyển (Packaging & Shipping)
  {
    id: 'ocop_packed',
    label: 'Đóng gói kỹ!',
    emoji: '📦',
    subtext: 'Hộp chuẩn xuất khẩu',
    category: 'delivery',
  },
  {
    id: 'ocop_fast',
    label: 'Giao siêu tốc!',
    emoji: '🚚',
    subtext: 'Giao hàng hỏa tốc',
    category: 'delivery',
  },
  {
    id: 'ocop_cool',
    label: 'Bảo quản lạnh',
    emoji: '❄️',
    subtext: 'Giữ trọn độ tươi',
    category: 'delivery',
  },
  {
    id: 'ocop_safe',
    label: 'Bọc chống sốc',
    emoji: '📦',
    subtext: 'An tâm nguyên vẹn',
    category: 'delivery',
  },

  // 4. Mua bán & Ưu đãi (Trading & Deals)
  {
    id: 'ocop_deal',
    label: 'Chốt đơn nhé!',
    emoji: '📝',
    subtext: 'Ưu đãi tốt nhất',
    category: 'trade',
  },
  {
    id: 'ocop_voucher',
    label: 'Mã giảm giá!',
    emoji: '🎫',
    subtext: 'Áp voucher ngay',
    category: 'trade',
  },
  {
    id: 'ocop_gift',
    label: 'Tặng quà kèm!',
    emoji: '🎁',
    subtext: 'Tri ân khách hàng',
    category: 'trade',
  },
  {
    id: 'ocop_discount',
    label: 'Giá cực tốt!',
    emoji: '🏷️',
    subtext: 'Trợ giá trực tiếp',
    category: 'trade',
  },

  // 5. Cảm ơn & Đánh giá (Thanks & Reviews)
  {
    id: 'ocop_thanks',
    label: 'Cảm ơn bạn!',
    emoji: '🙏',
    subtext: 'Hân hạnh phục vụ',
    category: 'review',
  },
  {
    id: 'ocop_great',
    label: 'Tuyệt vời!',
    emoji: '🎉',
    subtext: 'Đặc sản chất lượng',
    category: 'review',
  },
  {
    id: 'ocop_like',
    label: '10 điểm ưng ý!',
    emoji: '👍',
    subtext: 'Sẽ ủng hộ tiếp',
    category: 'review',
  },
  {
    id: 'ocop_love',
    label: 'Yêu thích luôn!',
    emoji: '❤️',
    subtext: 'Hài lòng 100%',
    category: 'review',
  },
];

export const CHAT_EMOJIS = [
  '😊',
  '😁',
  '🥰',
  '😍',
  '👍',
  '🙏',
  '❤️',
  '🔥',
  '✨',
  '🎉',
  '🥬',
  '🍎',
  '🍊',
  '🌾',
  '🍵',
  '🍯',
  '📦',
  '🚚',
  '⭐',
  '💯',
  '👏',
  '🤝',
  '😋',
  '🤩',
  '💚',
  '💛',
  '👋',
  '💬',
  '📍',
  '✅',
];

export const CUSTOMER_QUICK_QUESTIONS = [
  'Sản phẩm này hạn sử dụng (date) còn mới không cửa hàng ơi?',
  'Mặt hàng này hiện còn sẵn để giao ngay không ạ?',
  'Cửa hàng tư vấn thêm giúp mình về quy cách đóng gói nhé!',
];

export const VENDOR_QUICK_REPLIES = [
  'Dạ chào bạn, sản phẩm bên mình luôn cam kết Date mới > 50% và đạt chuẩn OCOP ạ!',
  'Dạ mặt hàng này cửa hàng đang có sẵn tại kho, bạn đặt đơn hôm nay sẽ được đóng gói giao ngay nhé!',
  'Cảm ơn bạn đã tin chọn nông sản của cửa hàng. Bạn kiểm tra sản phẩm thoải mái trong 72 giờ bảo vệ thanh toán nhé!',
];
