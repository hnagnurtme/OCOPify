import { create } from 'zustand';

import type { ChatProductPayload } from '@/features/chat/types';

export interface TargetVendorInfo {
  id?: string | undefined;
  slug: string;
  name: string;
  logoUrl?: string | null | undefined;
}

export interface ChatDockState {
  isOpen: boolean;
  isMinimized: boolean;
  activeConversationId: string | null;
  targetVendor: TargetVendorInfo | null;
  draftProduct: ChatProductPayload | null;
  draftOrderCode: string | null;

  // Actions
  openChatWithVendor: (params: {
    vendor: TargetVendorInfo;
    product?: ChatProductPayload | null;
    orderCode?: string | null;
  }) => void;
  selectConversation: (conversationId: string | null, vendorInfo?: TargetVendorInfo | null) => void;
  clearDraftProduct: () => void;
  clearDraftOrder: () => void;
  toggleMinimize: () => void;
  openDock: () => void;
  closeDock: () => void;
  resetDock: () => void;
}

export const useChatDockStore = create<ChatDockState>((set) => ({
  isOpen: false,
  isMinimized: true,
  activeConversationId: null,
  targetVendor: null,
  draftProduct: null,
  draftOrderCode: null,

  openChatWithVendor: ({ vendor, product = null, orderCode = null }) => {
    set({
      isOpen: true,
      isMinimized: false,
      targetVendor: vendor,
      draftProduct: product,
      draftOrderCode: orderCode,
    });
  },

  selectConversation: (conversationId, vendorInfo = null) => {
    set((state) => ({
      activeConversationId: conversationId,
      targetVendor: vendorInfo ?? state.targetVendor,
      isOpen: true,
      isMinimized: false,
    }));
  },

  clearDraftProduct: () => {
    set({ draftProduct: null });
  },

  clearDraftOrder: () => {
    set({ draftOrderCode: null });
  },

  toggleMinimize: () => {
    set((state) => ({ isMinimized: !state.isMinimized }));
  },

  openDock: () => {
    set({ isOpen: true, isMinimized: false });
  },

  closeDock: () => {
    set({ isOpen: false });
  },

  resetDock: () => {
    set({
      isOpen: false,
      isMinimized: true,
      activeConversationId: null,
      targetVendor: null,
      draftProduct: null,
      draftOrderCode: null,
    });
  },
}));
