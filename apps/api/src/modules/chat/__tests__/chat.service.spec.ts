import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type Tx } from '@/core/database/drizzle.module.js';
import { type TransactionManager } from '@/core/database/transaction.manager.js';
import { type StorageProvider } from '@/integrations/storage/storage.interface.js';
import { ChatService } from '@/modules/chat/chat.service.js';
import type { SendChatMessageDto, StartConversationDto } from '@/modules/chat/dto/chat.dto.js';

const CUSTOMER_ID = '11111111-1111-1111-1111-111111111111';
const VENDOR_ID = '22222222-2222-2222-2222-222222222222';
const PRODUCT_ID = '33333333-3333-3333-3333-333333333333';
const CONV_ID = '44444444-4444-4444-4444-444444444444';
const MSG_ID = '55555555-5555-5555-5555-555555555555';

describe('ChatService (TDD)', () => {
  let service: ChatService;
  let txManager: Partial<TransactionManager>;
  let storage: Partial<StorageProvider>;
  let mockTx: any;

  beforeEach(() => {
    mockTx = {
      select: vi.fn(),
      insert: vi.fn(),
      update: vi.fn(),
    };

    txManager = {
      runAsCustomer: vi.fn().mockImplementation((_cid, cb) => cb(mockTx as Tx)),
      runInVendorContext: vi.fn().mockImplementation((_vid, cb) => cb(mockTx as Tx)),
      runAsAdmin: vi.fn().mockImplementation((_reason, cb) => cb(mockTx as Tx)),
    };

    storage = {
      generatePresignedUploadUrl: vi.fn().mockResolvedValue({
        uploadUrl: 'https://storage.mock/upload/chat.jpg',
        storageKey: 'chat/user/test.jpg',
        publicUrl: 'https://cdn.mock/chat/user/test.jpg',
      }),
      getPublicUrl: vi.fn().mockImplementation((key: string) => `https://cdn.mock/${key}`),
    };

    service = new ChatService(txManager as TransactionManager, storage as StorageProvider);
  });

  describe('startOrGetConversation', () => {
    it('creates a new conversation with draft product attached when none exists', async () => {
      // 1. Check existing: none found
      const selectChainExisting = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([]),
      };

      // 2. Insert new conversation
      const insertChain = {
        values: vi.fn().mockReturnThis(),
        returning: vi.fn().mockResolvedValue([
          {
            id: CONV_ID,
            customerId: CUSTOMER_ID,
            vendorId: VENDOR_ID,
            lastProductId: PRODUCT_ID,
            lastMessagePreview: '[Hỏi về: Trà Sen Tây Hồ]',
            lastMessageAt: new Date('2026-11-01T10:00:00Z'),
            customerUnreadCount: 0,
            vendorUnreadCount: 0,
            createdAt: new Date('2026-11-01T10:00:00Z'),
            updatedAt: new Date('2026-11-01T10:00:00Z'),
          },
        ]),
      };

      // 3. Query vendor details
      const selectChainVendor = {
        from: vi.fn().mockReturnThis(),
        leftJoin: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([
          {
            id: VENDOR_ID,
            slug: 'tra-sen-tay-ho',
            name: 'HTX Trà Sen Quảng An',
            addressProvince: 'Hà Nội',
            logoKey: 'vendors/logo.png',
          },
        ]),
      };

      mockTx.select.mockReturnValueOnce(selectChainExisting).mockReturnValueOnce(selectChainVendor);
      mockTx.insert.mockReturnValueOnce(insertChain);

      const dto: StartConversationDto = {
        vendorId: VENDOR_ID,
        productId: PRODUCT_ID,
        productPayload: {
          id: PRODUCT_ID,
          slug: 'tra-sen-thuong-hang',
          name: 'Trà Sen Tây Hồ',
          priceMinor: 25000000,
          thumbnailUrl: 'https://cdn.mock/tra.jpg',
          ocopStarRating: 5,
        },
      };

      const result = await service.startOrGetConversation(CUSTOMER_ID, dto);

      expect(result.id).toBe(CONV_ID);
      expect(result.vendor?.name).toBe('HTX Trà Sen Quảng An');
      expect(result.vendor?.logoUrl).toBe('https://cdn.mock/vendors/logo.png');
      expect(result.lastProduct?.name).toBe('Trà Sen Tây Hồ');
      expect(result.lastProduct?.priceMinor).toBe(25000000);
      expect(mockTx.insert).toHaveBeenCalledTimes(1);
    });
  });

  describe('sendCustomerMessage', () => {
    it('sends customer message with productPayload and increments vendorUnreadCount', async () => {
      // 1. Verify conversation exists
      const selectChain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([
          {
            id: CONV_ID,
            customerId: CUSTOMER_ID,
            vendorId: VENDOR_ID,
            lastProductId: null,
            customerUnreadCount: 0,
            vendorUnreadCount: 1,
          },
        ]),
      };

      // 2. Insert message
      const insertChain = {
        values: vi.fn().mockReturnThis(),
        returning: vi.fn().mockResolvedValue([
          {
            id: MSG_ID,
            conversationId: CONV_ID,
            senderRole: 'CUSTOMER',
            senderUserId: CUSTOMER_ID,
            messageType: 'TEXT',
            content: 'Chào cửa hàng, sản phẩm date mới không ạ?',
            stickerId: null,
            mediaUrls: [],
            productPayload: {
              id: PRODUCT_ID,
              slug: 'tra-sen',
              name: 'Trà Sen',
              priceMinor: 20000000,
              thumbnailUrl: null,
            },
            isRead: false,
            createdAt: new Date(),
          },
        ]),
      };

      // 3. Update conversation last message & unread count
      const updateChain = {
        set: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([]),
      };

      mockTx.select.mockReturnValueOnce(selectChain);
      mockTx.insert.mockReturnValueOnce(insertChain);
      mockTx.update.mockReturnValueOnce(updateChain);

      const dto: SendChatMessageDto = {
        messageType: 'TEXT',
        content: 'Chào cửa hàng, sản phẩm date mới không ạ?',
        productPayload: {
          id: PRODUCT_ID,
          slug: 'tra-sen',
          name: 'Trà Sen',
          priceMinor: 20000000,
        },
      };

      const result = await service.sendCustomerMessage(CUSTOMER_ID, CONV_ID, dto);

      expect(result.id).toBe(MSG_ID);
      expect(result.senderRole).toBe('CUSTOMER');
      expect(result.productPayload?.name).toBe('Trà Sen');
      expect(mockTx.update).toHaveBeenCalledTimes(1);
    });
  });

  describe('sendVendorMessage', () => {
    it('sends vendor message and increments customerUnreadCount', async () => {
      const selectChain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([
          {
            id: CONV_ID,
            customerId: CUSTOMER_ID,
            vendorId: VENDOR_ID,
            lastProductId: PRODUCT_ID,
            customerUnreadCount: 0,
            vendorUnreadCount: 0,
          },
        ]),
      };

      const insertChain = {
        values: vi.fn().mockReturnThis(),
        returning: vi.fn().mockResolvedValue([
          {
            id: MSG_ID,
            conversationId: CONV_ID,
            senderRole: 'VENDOR',
            senderUserId: 'vendor-user-1',
            messageType: 'TEXT',
            content: 'Dạ chào bạn, date sản phẩm vừa xuất kho tuần này ạ!',
            isRead: false,
            createdAt: new Date(),
          },
        ]),
      };

      const updateChain = {
        set: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([]),
      };

      mockTx.select.mockReturnValueOnce(selectChain);
      mockTx.insert.mockReturnValueOnce(insertChain);
      mockTx.update.mockReturnValueOnce(updateChain);

      const dto: SendChatMessageDto = {
        messageType: 'TEXT',
        content: 'Dạ chào bạn, date sản phẩm vừa xuất kho tuần này ạ!',
      };

      const result = await service.sendVendorMessage(VENDOR_ID, 'vendor-user-1', CONV_ID, dto);

      expect(result.senderRole).toBe('VENDOR');
      expect(mockTx.update).toHaveBeenCalledTimes(1);
    });
  });

  describe('getChatMediaPresignedUrl', () => {
    it('generates presigned url with correct extension and storage key', async () => {
      const result = await service.getChatMediaPresignedUrl(CUSTOMER_ID, {
        fileName: 'anh-that.jpg',
        mimeType: 'image/jpeg',
        fileSizeBytes: 1024 * 500,
      });

      expect(result.uploadUrl).toBe('https://storage.mock/upload/chat.jpg');
      expect(result.publicUrl).toBe('https://cdn.mock/chat/user/test.jpg');
    });
  });

  describe('listVendorConversations', () => {
    it('returns vendor conversations with customer details via runAsAdmin', async () => {
      const selectChain = {
        from: vi.fn().mockReturnThis(),
        leftJoin: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockResolvedValue([
          {
            conv: {
              id: CONV_ID,
              customerId: CUSTOMER_ID,
              vendorId: VENDOR_ID,
              lastProductId: PRODUCT_ID,
              lastMessagePreview: 'Chào cửa hàng',
              lastMessageAt: new Date(),
              customerUnreadCount: 0,
              vendorUnreadCount: 1,
              createdAt: new Date(),
              updatedAt: new Date(),
            },
            customer: {
              id: CUSTOMER_ID,
              fullName: 'Nguyễn Văn A',
              avatarUrl: null,
              email: 'customer@ocopify.vn',
            },
            lastProduct: null,
            lastProductPriceMinor: 0,
            lastProductThumbnailKey: null,
          },
        ]),
      };

      mockTx.select.mockReturnValueOnce(selectChain);

      const result = await service.listVendorConversations(VENDOR_ID, { filter: 'all' });

      expect(result.conversations).toHaveLength(1);
      expect(result.conversations[0]?.customer?.fullName).toBe('Nguyễn Văn A');
      expect(result.totalUnreadCount).toBe(1);
      expect(txManager.runAsAdmin).toHaveBeenCalled();
    });
  });

  describe('toggleMessageReaction', () => {
    it('adds a new reaction when none exists', async () => {
      const selectMsgChain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([
          {
            id: MSG_ID,
            conversationId: CONV_ID,
            reactions: [],
          },
        ]),
      };

      const selectConvChain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([
          {
            id: CONV_ID,
            customerId: CUSTOMER_ID,
            vendorId: VENDOR_ID,
          },
        ]),
      };

      const selectUserChain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([
          {
            id: CUSTOMER_ID,
            fullName: 'Nguyễn Văn A',
            vendorId: null,
          },
        ]),
      };

      const updateChain = {
        set: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        returning: vi.fn().mockImplementation(() => [
          {
            id: MSG_ID,
            conversationId: CONV_ID,
            reactions: [{ emoji: '❤️', userId: CUSTOMER_ID, userRole: 'CUSTOMER' }],
          },
        ]),
      };

      mockTx.select
        .mockReturnValueOnce(selectMsgChain)
        .mockReturnValueOnce(selectConvChain)
        .mockReturnValueOnce(selectUserChain);
      mockTx.update.mockReturnValueOnce(updateChain);

      const result = await service.toggleMessageReaction(CUSTOMER_ID, MSG_ID, '❤️');

      expect(result.reactions).toHaveLength(1);
      expect(result.reactions[0]?.emoji).toBe('❤️');
      expect(mockTx.update).toHaveBeenCalled();
    });

    it('toggles off when the same emoji is clicked again', async () => {
      const selectMsgChain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([
          {
            id: MSG_ID,
            conversationId: CONV_ID,
            reactions: [{ emoji: '❤️', userId: CUSTOMER_ID, userRole: 'CUSTOMER' }],
          },
        ]),
      };

      const selectConvChain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([
          {
            id: CONV_ID,
            customerId: CUSTOMER_ID,
            vendorId: VENDOR_ID,
          },
        ]),
      };

      const selectUserChain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([
          {
            id: CUSTOMER_ID,
            fullName: 'Nguyễn Văn A',
            vendorId: null,
          },
        ]),
      };

      const updateChain = {
        set: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        returning: vi.fn().mockImplementation(() => [
          {
            id: MSG_ID,
            conversationId: CONV_ID,
            reactions: [],
          },
        ]),
      };

      mockTx.select
        .mockReturnValueOnce(selectMsgChain)
        .mockReturnValueOnce(selectConvChain)
        .mockReturnValueOnce(selectUserChain);
      mockTx.update.mockReturnValueOnce(updateChain);

      const result = await service.toggleMessageReaction(CUSTOMER_ID, MSG_ID, '❤️');

      expect(result.reactions).toHaveLength(0);
    });
  });
});
