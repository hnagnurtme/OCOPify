import { MessageCircle } from 'lucide-react';
import React from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';

import { useAuthStore } from '@/entities/session';
import { useCustomerConversations } from '@/features/chat/api/use-chat';

export const FloatingChatTrigger: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');
  const { data: conversationsData } = useCustomerConversations();
  const totalUnreadCount = conversationsData?.totalUnreadCount ?? 0;

  // Ẩn nút tròn nếu đang ở trực tiếp trên trang /chat
  if (location.pathname === '/chat') {
    return null;
  }

  const handleClick = () => {
    if (!isAuthenticated) {
      void navigate('/login?redirect=/chat');
      return;
    }
    void navigate('/chat');
  };

  return createPortal(
    <div className="pointer-events-auto fixed bottom-6 right-6 z-50 flex flex-col items-center gap-3">
      {/* Nút Chat tư vấn Customer ↔ Vendor: Biểu tượng hình tròn góc dưới bên phải */}
      <button
        type="button"
        onClick={handleClick}
        className="size-13 bg-primary hover:bg-primary-hover hover:scale-108 group relative flex cursor-pointer items-center justify-center rounded-full text-white shadow-xl transition-all duration-200 active:scale-95"
        aria-label="Mở trang Chat tư vấn với Cửa hàng"
        title="Chat tư vấn với Cửa hàng"
      >
        <MessageCircle className="size-6 transition-transform group-hover:scale-110" />
        {totalUnreadCount > 0 && (
          <span className="shadow-xs absolute -right-1 -top-1 flex size-5 min-w-5 animate-pulse items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-bold text-white">
            {totalUnreadCount > 99 ? '99+' : totalUnreadCount}
          </span>
        )}
      </button>

      {/* Vị trí dành sẵn để xếp thêm nút Chatbot AI sau này */}
    </div>,
    document.body,
  );
};
