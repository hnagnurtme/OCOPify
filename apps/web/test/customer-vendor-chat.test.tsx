import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/entities/session';
import {
  ChatComposer,
  ChatMessageBubble,
  CustomerChatPage,
  FloatingChatTrigger,
  StorefrontChatWidget,
  useChatDockStore,
} from '@/features/chat';
import type { ChatConversationItem, ChatMessage, ChatProductPayload } from '@/features/chat';

vi.mock('@/features/home/components/layout/storefront-header', () => ({
  StorefrontHeader: () => <header data-testid="mock-storefront-header">Mock Header</header>,
}));

vi.mock('@/features/home/components/layout/storefront-footer', () => ({
  StorefrontFooter: () => <footer data-testid="mock-storefront-footer">Mock Footer</footer>,
}));

const mockMutateSend = vi.fn();
const mockMutateStart = vi.fn();
const mockMutateToggleReaction = vi.fn();

const mockConversations: ChatConversationItem[] = [
  {
    id: 'conv-1',
    customerId: 'user-1',
    vendorId: 'vendor-1',
    lastProductId: 'prod-1',
    lastMessagePreview: '[SP: Trà Sen Tây Hồ] Dạ trà date mới xuất kho',
    lastMessageAt: '2026-11-01T10:00:00Z',
    customerUnreadCount: 2,
    vendorUnreadCount: 0,
    createdAt: '2026-11-01T09:00:00Z',
    updatedAt: '2026-11-01T10:00:00Z',
    vendor: {
      id: 'vendor-1',
      slug: 'htx-tra-sen',
      name: 'HTX Trà Sen Quảng An',
      logoUrl: null,
      addressProvince: 'Hà Nội',
    },
  },
];

const mockMessages: ChatMessage[] = [
  {
    id: 'msg-1',
    conversationId: 'conv-1',
    senderRole: 'CUSTOMER',
    senderUserId: 'user-1',
    messageType: 'TEXT',
    content: 'Chào cửa hàng, sản phẩm date mới không ạ?',
    stickerId: null,
    mediaUrls: [],
    productPayload: {
      id: 'prod-1',
      slug: 'tra-sen-tay-ho',
      name: 'Trà Sen Tây Hồ Thượng Hạng',
      priceMinor: 25000000,
      thumbnailUrl: null,
      ocopStarRating: 5,
    },
    orderCodeRef: null,
    isRead: true,
    createdAt: '2026-11-01T09:00:00Z',
  },
  {
    id: 'msg-2',
    conversationId: 'conv-1',
    senderRole: 'VENDOR',
    senderUserId: 'vendor-user',
    messageType: 'TEXT',
    content: 'Dạ chào bạn, date trà bên mình vừa sấy xong trong tuần này ạ!',
    stickerId: null,
    mediaUrls: [],
    productPayload: null,
    orderCodeRef: null,
    isRead: false,
    createdAt: '2026-11-01T09:05:00Z',
  },
];

let mockCustomMessagesOverride: ChatMessage[] | null = null;

vi.mock('@/features/chat/api/use-chat', () => ({
  useCustomerConversations: () => ({
    data: {
      conversations: mockConversations,
      totalUnreadCount: 2,
    },
    isLoading: false,
  }),
  useCustomerMessages: () => ({
    data: mockCustomMessagesOverride ?? mockMessages,
    isLoading: false,
  }),
  useSendCustomerMessage: () => ({
    mutate: mockMutateSend,
    isPending: false,
  }),
  useStartConversation: () => ({
    mutate: mockMutateStart,
    isPending: false,
  }),
  useToggleMessageReaction: () => ({
    mutate: mockMutateToggleReaction,
    isPending: false,
  }),
  useUploadChatMedia: () => ({
    mutateAsync: vi.fn().mockResolvedValue('https://cdn.mock/uploaded.jpg'),
    isPending: false,
  }),
}));

function renderWithClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Customer ↔ Vendor Chat System (TDD)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCustomMessagesOverride = null;
    useAuthStore.setState({
      status: 'authenticated',
      isAuthenticated: true,
      user: {
        id: 'user-1',
        email: 'khachhang@ocop.vn',
        fullName: 'Nguyễn Văn A',
        avatarUrl: null,
        role: 'CUSTOMER',
      },
    });
    useChatDockStore.setState({
      isOpen: false,
      isMinimized: true,
      activeConversationId: null,
      targetVendor: null,
      draftProduct: null,
      draftOrderCode: null,
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('renders minimized floating chat button with unread count badge', () => {
    renderWithClient(<StorefrontChatWidget />);

    expect(screen.getByText('Chat tư vấn')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument(); // Unread badge
  });

  it('clicking minimized button opens 2-column chat dock showing conversations', () => {
    renderWithClient(<StorefrontChatWidget />);

    const openButton = screen.getByRole('button', { name: /Mở cửa sổ Chat tư vấn/i });
    fireEvent.click(openButton);

    expect(screen.getByText('Hộp thoại tư vấn')).toBeInTheDocument();
    expect(screen.getByText('HTX Trà Sen Quảng An')).toBeInTheDocument();
  });

  it('opening chat with vendor via store sets targetVendor and draftProduct', () => {
    const sampleProduct: ChatProductPayload = {
      id: 'prod-99',
      slug: 'mat-ong-bac-ha',
      name: 'Mật Ong Bạc Hà Mèo Vạc',
      priceMinor: 32000000,
      thumbnailUrl: null,
      ocopStarRating: 4,
    };

    useChatDockStore.getState().openChatWithVendor({
      vendor: {
        id: 'vendor-meo-vac',
        slug: 'htx-meo-vac',
        name: 'HTX Mật Ong Bạc Hà Mèo Vạc',
      },
      product: sampleProduct,
    });

    renderWithClient(<StorefrontChatWidget />);

    // Should display pinned product banner
    expect(screen.getByText(/Đang gắn kèm sản phẩm tư vấn/i)).toBeInTheDocument();
    expect(screen.getByText('Mật Ong Bạc Hà Mèo Vạc')).toBeInTheDocument();
    expect(screen.getByText(/32/i)).toBeInTheDocument();

    // 3 quick consultation chips should be visible
    expect(
      screen.getByText('Sản phẩm này hạn sử dụng (date) còn mới không cửa hàng ơi?'),
    ).toBeInTheDocument();
    expect(screen.getByText('Mặt hàng này hiện còn sẵn để giao ngay không ạ?')).toBeInTheDocument();
  });

  it('clicking a quick question chip sends message with attached product', () => {
    const handleSend = vi.fn();
    const sampleProduct: ChatProductPayload = {
      id: 'prod-99',
      slug: 'mat-ong-bac-ha',
      name: 'Mật Ong Bạc Hà Mèo Vạc',
      priceMinor: 32000000,
      thumbnailUrl: null,
      ocopStarRating: 4,
    };

    render(
      <ChatComposer
        perspective="CUSTOMER"
        draftProduct={sampleProduct}
        onSendMessage={handleSend}
      />,
    );

    const quickChip = screen.getByText('Mặt hàng này hiện còn sẵn để giao ngay không ạ?');
    fireEvent.click(quickChip);

    expect(handleSend).toHaveBeenCalledTimes(1);
    expect(handleSend).toHaveBeenCalledWith(
      expect.objectContaining({
        messageType: 'TEXT',
        content: 'Mặt hàng này hiện còn sẵn để giao ngay không ạ?',
        productPayload: sampleProduct,
      }),
    );
  });

  it('renders chat message bubble with attached product card and link', () => {
    const sampleMsg: ChatMessage = {
      id: 'msg-test',
      conversationId: 'conv-1',
      senderRole: 'CUSTOMER',
      senderUserId: 'user-1',
      messageType: 'TEXT',
      content: 'Cửa hàng còn bao nhiêu hũ loại này ạ?',
      stickerId: null,
      mediaUrls: [],
      productPayload: {
        id: 'prod-1',
        slug: 'tra-sen-tay-ho',
        name: 'Trà Sen Tây Hồ Thượng Hạng',
        priceMinor: 25000000,
        thumbnailUrl: null,
        ocopStarRating: 5,
      },
      orderCodeRef: null,
      isRead: false,
      createdAt: '2026-11-01T10:00:00Z',
    };

    render(
      <MemoryRouter>
        <ChatMessageBubble message={sampleMsg} isSelf={true} />
      </MemoryRouter>,
    );

    expect(screen.getByText('Trà Sen Tây Hồ Thượng Hạng')).toBeInTheDocument();
    expect(screen.getByText('5★')).toBeInTheDocument();
    expect(screen.getByText('Xem chi tiết')).toBeInTheDocument();
    expect(screen.getByText('Cửa hàng còn bao nhiêu hũ loại này ạ?')).toBeInTheDocument();

    const productLink = screen.getByRole('link', { name: /Trà Sen Tây Hồ Thượng Hạng/i });
    expect(productLink).toBeInTheDocument();
    expect(productLink).toHaveAttribute('href', '/products/tra-sen-tay-ho');
    expect(productLink).toHaveAttribute('target', '_blank');
    expect(productLink).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('renders OCOP sticker bubble correctly', () => {
    const stickerMsg: ChatMessage = {
      id: 'msg-sticker',
      conversationId: 'conv-1',
      senderRole: 'VENDOR',
      senderUserId: 'vendor-1',
      messageType: 'STICKER',
      content: null,
      stickerId: 'ocop_star',
      mediaUrls: [],
      productPayload: null,
      orderCodeRef: null,
      isRead: true,
      createdAt: '2026-11-01T10:00:00Z',
    };

    render(
      <MemoryRouter>
        <ChatMessageBubble message={stickerMsg} isSelf={false} senderName="Cửa hàng" />
      </MemoryRouter>,
    );

    expect(screen.getByText('Chuẩn OCOP!')).toBeInTheDocument();
    expect(screen.getByText('Chứng nhận chất lượng')).toBeInTheDocument();
  });

  it('renders circular floating chat trigger with unread badge and navigates to /chat', () => {
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <MemoryRouter initialEntries={['/']}>
          <FloatingChatTrigger />
          <Routes>
            <Route path="/" element={<div>Home Page</div>} />
            <Route path="/chat" element={<div>Destination Customer Chat Page</div>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const fab = screen.getByRole('button', { name: /Mở trang Chat tư vấn với Cửa hàng/i });
    expect(fab).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();

    fireEvent.click(fab);
    expect(screen.getByText('Destination Customer Chat Page')).toBeInTheDocument();
  });

  it('hides circular floating chat trigger when already on /chat route', () => {
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <MemoryRouter initialEntries={['/chat']}>
          <FloatingChatTrigger />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(
      screen.queryByRole('button', { name: /Mở trang Chat tư vấn với Cửa hàng/i }),
    ).not.toBeInTheDocument();
  });

  it('renders CustomerChatPage with 2-column desk, conversations list, and message stream', () => {
    renderWithClient(<CustomerChatPage />);

    expect(screen.getAllByText('HTX Trà Sen Quảng An').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Chào cửa hàng, sản phẩm date mới không ạ?')).toBeInTheDocument();
    expect(
      screen.getByText('Dạ chào bạn, date trà bên mình vừa sấy xong trong tuần này ạ!'),
    ).toBeInTheDocument();
  });

  it('allows filtering conversations by unread status and searching by store name in CustomerChatPage', () => {
    renderWithClient(<CustomerChatPage />);

    expect(screen.getByText('Tất cả (1)')).toBeInTheDocument();
    expect(screen.getByText('Chưa đọc')).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText('Tìm cửa hàng...');
    fireEvent.change(searchInput, { target: { value: 'Quảng An' } });
    expect(screen.getAllByText('HTX Trà Sen Quảng An').length).toBeGreaterThanOrEqual(1);

    fireEvent.change(searchInput, { target: { value: 'Non-existent Store' } });
    expect(
      screen.getByText(
        'Chưa có cuộc trò chuyện nào. Bạn có thể bấm "Tư vấn trực tiếp" tại trang sản phẩm để bắt đầu!',
      ),
    ).toBeInTheDocument();
  });

  it('renders reaction badges and handles clicking reaction badge and floating reaction bar', () => {
    const onReact = vi.fn();
    const messageWithReactions: ChatMessage = {
      id: 'msg-react-1',
      conversationId: 'conv-1',
      senderRole: 'VENDOR',
      senderUserId: 'vendor-user',
      messageType: 'TEXT',
      content: 'Cảm ơn quý khách đã tin dùng sản phẩm OCOP!',
      stickerId: null,
      mediaUrls: [],
      productPayload: null,
      orderCodeRef: null,
      reactions: [
        {
          emoji: '❤️',
          userId: 'user-1',
          userRole: 'CUSTOMER',
          userName: 'Nguyễn Văn A',
          createdAt: '2026-11-01T10:00:00Z',
        },
        {
          emoji: '👍',
          userId: 'vendor-user',
          userRole: 'VENDOR',
          userName: 'HTX Trà Sen',
          createdAt: '2026-11-01T10:01:00Z',
        },
      ],
      isRead: true,
      createdAt: '2026-11-01T09:30:00Z',
    };

    render(
      <MemoryRouter>
        <ChatMessageBubble
          message={messageWithReactions}
          isSelf={false}
          currentUserId="user-1"
          onReact={onReact}
        />
      </MemoryRouter>,
    );

    // Should display ❤️ and 👍 reaction badges
    const heartBadge = screen.getByRole('button', { name: /Cảm xúc ❤️/i });
    expect(heartBadge).toBeInTheDocument();
    expect(heartBadge).toHaveTextContent('❤️');

    const thumbBadge = screen.getByRole('button', { name: /Cảm xúc 👍/i });
    expect(thumbBadge).toBeInTheDocument();
    expect(thumbBadge).toHaveTextContent('👍');

    // Clicking existing reaction pill directly calls onReact
    fireEvent.click(heartBadge);
    expect(onReact).toHaveBeenCalledWith('msg-react-1', '❤️');

    // Open floating reaction bar by clicking trigger button
    const reactionTrigger = screen.getByRole('button', { name: /Thả cảm xúc/i });
    fireEvent.click(reactionTrigger);

    // Floating reaction bar should now display all Messenger emojis
    expect(screen.getByRole('toolbar', { name: /Bảng cảm xúc/i })).toBeInTheDocument();
    const laughEmojiBtn = screen.getByRole('button', { name: /Thả cảm xúc 😆/i });
    fireEvent.click(laughEmojiBtn);

    expect(onReact).toHaveBeenCalledWith('msg-react-1', '😆');
  });

  it('triggers toggleMessageReaction when reacting from CustomerChatPage', () => {
    renderWithClient(<CustomerChatPage />);

    const reactionTriggerButtons = screen.getAllByRole('button', { name: /Thả cảm xúc/i });
    expect(reactionTriggerButtons.length).toBeGreaterThan(0);

    fireEvent.click(reactionTriggerButtons[0]!);
    const heartBtn = screen.getByRole('button', { name: /Thả cảm xúc ❤️/i });
    fireEvent.click(heartBtn);

    expect(mockMutateToggleReaction).toHaveBeenCalledWith({
      messageId: 'msg-1',
      emoji: '❤️',
    });
  });

  it('resets chat dock state when resetDock is called on logout or account switch', () => {
    useChatDockStore.getState().openChatWithVendor({
      vendor: {
        id: 'vendor-1',
        slug: 'htx-tra-sen',
        name: 'HTX Trà Sen',
      },
    });
    useChatDockStore.getState().selectConversation('conv-1');

    expect(useChatDockStore.getState().activeConversationId).toBe('conv-1');
    expect(useChatDockStore.getState().isOpen).toBe(true);

    useChatDockStore.getState().resetDock();

    expect(useChatDockStore.getState().activeConversationId).toBeNull();
    expect(useChatDockStore.getState().targetVendor).toBeNull();
    expect(useChatDockStore.getState().isOpen).toBe(false);
  });

  it('displays scroll-to-bottom button when scrolled up in CustomerChatPage and scrolls to bottom on click', () => {
    const scrollIntoViewMock = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoViewMock;

    const { container } = renderWithClient(<CustomerChatPage />);

    // By default at bottom, scroll button is not shown
    expect(
      screen.queryByRole('button', { name: /Cuộn xuống tin nhắn mới nhất/i }),
    ).not.toBeInTheDocument();

    // Find scrollable messages container and simulate scrolling up
    const streamContainer = container.querySelector('.overflow-y-auto.p-4');
    expect(streamContainer).toBeInTheDocument();

    Object.defineProperty(streamContainer, 'scrollHeight', { value: 1000, configurable: true });
    Object.defineProperty(streamContainer, 'clientHeight', { value: 400, configurable: true });
    Object.defineProperty(streamContainer, 'scrollTop', { value: 100, configurable: true }); // scrolled up (1000 - 100 - 400 = 500 > 120)

    fireEvent.scroll(streamContainer!);

    // Button should now be visible
    const scrollDownBtn = screen.getByRole('button', { name: /Cuộn xuống tin nhắn mới nhất/i });
    expect(scrollDownBtn).toBeInTheDocument();

    // Clicking it triggers scrollIntoView
    fireEvent.click(scrollDownBtn);
    expect(scrollIntoViewMock).toHaveBeenCalledWith({ behavior: 'smooth' });
  });

  it('renders store header cleanly with name and location in CustomerChatPage', () => {
    renderWithClient(<CustomerChatPage />);

    expect(
      screen.getByRole('heading', { name: 'HTX Trà Sen Quảng An', level: 2 }),
    ).toBeInTheDocument();
    expect(screen.getByText('• Hà Nội')).toBeInTheDocument();
    expect(screen.queryByText('Đang hoạt động')).not.toBeInTheDocument();
  });

  it('toggles chat sound notification mute button and persists setting in localStorage', () => {
    renderWithClient(<CustomerChatPage />);

    const muteBtn = screen.getByRole('button', { name: /âm thanh thông báo/i });
    expect(muteBtn).toBeInTheDocument();
    expect(muteBtn).toHaveAttribute('title', 'Tắt âm thanh thông báo');

    // Click to toggle off
    fireEvent.click(muteBtn);
    expect(muteBtn).toHaveAttribute('title', 'Bật âm thanh thông báo');
    expect(localStorage.getItem('ocopify_chat_sound_enabled')).toBe('false');

    // Click to toggle on
    fireEvent.click(muteBtn);
    expect(muteBtn).toHaveAttribute('title', 'Tắt âm thanh thông báo');
    expect(localStorage.getItem('ocopify_chat_sound_enabled')).toBe('true');
  });

  it('renders typing indicator when message is sent by customer', () => {
    renderWithClient(<CustomerChatPage />);

    // Initially typing indicator is not present
    expect(screen.queryByTestId('chat-typing-indicator')).not.toBeInTheDocument();

    // Type a message in composer and send
    const textarea = screen.getByPlaceholderText(/Nhập tin nhắn tư vấn/i);
    fireEvent.change(textarea, { target: { value: 'Shop còn hàng không?' } });

    const sendBtn = screen.getByRole('button', { name: /Gửi tin nhắn/i });
    fireEvent.click(sendBtn);

    // Typing indicator should now be displayed
    const typingIndicator = screen.getByTestId('chat-typing-indicator');
    expect(typingIndicator).toBeInTheDocument();
    expect(typingIndicator).toHaveTextContent(/đang soạn tin nhắn.../i);
  });

  it('displays empty state placeholder when conversation has no messages', () => {
    mockCustomMessagesOverride = [];
    renderWithClient(<CustomerChatPage />);

    expect(screen.getByText('Bắt đầu cuộc trò chuyện với Cửa hàng')).toBeInTheDocument();
    expect(screen.queryByTestId('chat-welcome-banner')).not.toBeInTheDocument();
  });
});
