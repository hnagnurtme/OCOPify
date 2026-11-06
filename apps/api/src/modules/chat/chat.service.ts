import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { and, desc, eq, gt, ilike, sql } from 'drizzle-orm';

import * as schema from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import {
  STORAGE_PROVIDER,
  type StorageProvider,
} from '@/integrations/storage/storage.interface.js';

import type {
  ListConversationsQueryDto,
  PresignedChatMediaDto,
  PresignedChatMediaResponseDto,
  SendChatMessageDto,
  StartConversationDto,
} from './dto/chat.dto.js';

export interface EnrichedConversationItem {
  id: string;
  customerId: string;
  vendorId: string;
  lastProductId: string | null;
  lastMessagePreview: string;
  lastMessageAt: Date;
  customerUnreadCount: number;
  vendorUnreadCount: number;
  createdAt: Date;
  updatedAt: Date;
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

@Injectable()
export class ChatService {
  constructor(
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Optional() @Inject(STORAGE_PROVIDER) private readonly storage?: StorageProvider,
  ) {}

  private formatPublicUrl(storageKey: string | null | undefined): string | null {
    if (!storageKey) return null;
    if (!this.storage) return `/${storageKey}`;
    try {
      return this.storage.getPublicUrl(storageKey);
    } catch {
      return `/${storageKey}`;
    }
  }

  private computeMessagePreview(dto: SendChatMessageDto): string {
    if (dto.messageType === 'PRODUCT_CARD' && dto.productPayload) {
      return `[Thẻ sản phẩm: ${dto.productPayload.name}]`;
    }
    if (dto.messageType === 'STICKER') {
      return '[Nhãn dán OCOP]';
    }
    if (dto.messageType === 'IMAGE') {
      return '[Hình ảnh]';
    }
    if (dto.content && dto.content.trim().length > 0) {
      if (dto.productPayload) {
        return `[SP: ${dto.productPayload.name}] ${dto.content.trim()}`;
      }
      return dto.content.trim();
    }
    if (dto.productPayload) {
      return `[Thẻ sản phẩm: ${dto.productPayload.name}]`;
    }
    return '[Tin nhắn]';
  }

  /**
   * 1. Khách hàng: Lấy danh sách hội thoại kèm thông tin Cửa hàng
   */
  async listCustomerConversations(customerId: string): Promise<{
    conversations: EnrichedConversationItem[];
    totalUnreadCount: number;
  }> {
    return this.txManager.runAsCustomer(customerId, async (tx) => {
      const rows = await tx
        .select({
          conv: schema.chatConversations,
          vendor: {
            id: schema.vendors.id,
            slug: schema.vendors.slug,
            name: schema.vendors.name,
            addressProvince: schema.vendors.addressProvince,
          },
          vendorLogoKey: schema.mediaAssets.storageKey,
          lastProduct: {
            id: schema.products.id,
            slug: schema.products.slug,
            name: schema.products.name,
          },
          lastProductPriceMinor: sql<number>`coalesce((SELECT min(pv.price_minor) FROM public.product_variants pv WHERE pv.product_id = ${schema.products.id}), 0)::int`,
          lastProductThumbnailKey: sql<
            string | null
          >`(SELECT ma.storage_key FROM public.product_images pi JOIN public.media_assets ma ON ma.id = pi.asset_id WHERE pi.product_id = ${schema.products.id} AND pi.deleted_at IS NULL ORDER BY pi.sort_order ASC LIMIT 1)`,
        })
        .from(schema.chatConversations)
        .innerJoin(schema.vendors, eq(schema.vendors.id, schema.chatConversations.vendorId))
        .leftJoin(schema.mediaAssets, eq(schema.mediaAssets.id, schema.vendors.logoAssetId))
        .leftJoin(schema.products, eq(schema.products.id, schema.chatConversations.lastProductId))
        .where(eq(schema.chatConversations.customerId, customerId))
        .orderBy(desc(schema.chatConversations.lastMessageAt));

      let totalUnreadCount = 0;
      const conversations: EnrichedConversationItem[] = rows.map((r) => {
        totalUnreadCount += r.conv.customerUnreadCount;
        return {
          id: r.conv.id,
          customerId: r.conv.customerId,
          vendorId: r.conv.vendorId,
          lastProductId: r.conv.lastProductId,
          lastMessagePreview: r.conv.lastMessagePreview,
          lastMessageAt: r.conv.lastMessageAt,
          customerUnreadCount: r.conv.customerUnreadCount,
          vendorUnreadCount: r.conv.vendorUnreadCount,
          createdAt: r.conv.createdAt,
          updatedAt: r.conv.updatedAt,
          vendor: {
            id: r.vendor.id,
            slug: r.vendor.slug,
            name: r.vendor.name,
            logoUrl: this.formatPublicUrl(r.vendorLogoKey),
            addressProvince: r.vendor.addressProvince,
          },
          lastProduct: r.lastProduct
            ? {
                id: r.lastProduct.id,
                slug: r.lastProduct.slug,
                name: r.lastProduct.name,
                priceMinor: r.lastProductPriceMinor,
                thumbnailUrl: this.formatPublicUrl(r.lastProductThumbnailKey),
              }
            : null,
        };
      });

      return { conversations, totalUnreadCount };
    });
  }

  /**
   * 2. Khách hàng: Mở hoặc tạo mới cuộc hội thoại với Cửa hàng
   */
  async startOrGetConversation(
    customerId: string,
    dto: StartConversationDto,
  ): Promise<EnrichedConversationItem> {
    return this.txManager.runAsCustomer(customerId, async (tx) => {
      let vendorId = dto.vendorId;

      if (!vendorId && dto.vendorSlug) {
        const [found] = await tx
          .select({ id: schema.vendors.id })
          .from(schema.vendors)
          .where(eq(schema.vendors.slug, dto.vendorSlug))
          .limit(1);

        if (!found) {
          throw new NotFoundException(`Không tìm thấy cửa hàng với định danh: ${dto.vendorSlug}`);
        }
        vendorId = found.id;
      }

      if (!vendorId) {
        throw new BadRequestException('Vui lòng cung cấp vendorId hoặc vendorSlug');
      }

      // Tìm cuộc hội thoại đã tồn tại
      const [existing] = await tx
        .select()
        .from(schema.chatConversations)
        .where(
          and(
            eq(schema.chatConversations.customerId, customerId),
            eq(schema.chatConversations.vendorId, vendorId),
          ),
        )
        .limit(1);

      let conversation = existing;
      const targetProductId = dto.productId ?? dto.productPayload?.id ?? null;

      if (!conversation) {
        const [inserted] = await tx
          .insert(schema.chatConversations)
          .values({
            customerId,
            vendorId,
            lastProductId: targetProductId,
            lastMessagePreview: dto.productPayload
              ? `[Hỏi về: ${dto.productPayload.name}]`
              : 'Bắt đầu cuộc trò chuyện',
          })
          .returning();
        conversation = inserted;
      } else if (targetProductId && conversation.lastProductId !== targetProductId) {
        const [updated] = await tx
          .update(schema.chatConversations)
          .set({
            lastProductId: targetProductId,
            updatedAt: new Date(),
          })
          .where(eq(schema.chatConversations.id, conversation.id))
          .returning();
        conversation = updated;
      }

      if (!conversation) {
        throw new Error('Không thể khởi tạo cuộc hội thoại');
      }

      // Lấy thông tin Vendor để trả về
      const [vendorRow] = await tx
        .select({
          id: schema.vendors.id,
          slug: schema.vendors.slug,
          name: schema.vendors.name,
          addressProvince: schema.vendors.addressProvince,
          logoKey: schema.mediaAssets.storageKey,
        })
        .from(schema.vendors)
        .leftJoin(schema.mediaAssets, eq(schema.mediaAssets.id, schema.vendors.logoAssetId))
        .where(eq(schema.vendors.id, vendorId))
        .limit(1);

      return {
        id: conversation.id,
        customerId: conversation.customerId,
        vendorId: conversation.vendorId,
        lastProductId: conversation.lastProductId,
        lastMessagePreview: conversation.lastMessagePreview,
        lastMessageAt: conversation.lastMessageAt,
        customerUnreadCount: conversation.customerUnreadCount,
        vendorUnreadCount: conversation.vendorUnreadCount,
        createdAt: conversation.createdAt,
        updatedAt: conversation.updatedAt,
        vendor: vendorRow
          ? {
              id: vendorRow.id,
              slug: vendorRow.slug,
              name: vendorRow.name,
              logoUrl: this.formatPublicUrl(vendorRow.logoKey),
              addressProvince: vendorRow.addressProvince,
            }
          : undefined,
        lastProduct: dto.productPayload
          ? {
              id: dto.productPayload.id,
              slug: dto.productPayload.slug,
              name: dto.productPayload.name,
              priceMinor: dto.productPayload.priceMinor,
              thumbnailUrl: dto.productPayload.thumbnailUrl ?? null,
            }
          : null,
      };
    });
  }

  /**
   * 3. Khách hàng: Lấy tin nhắn trong cuộc hội thoại & Đánh dấu đã đọc
   */
  async getCustomerMessages(
    customerId: string,
    conversationId: string,
  ): Promise<schema.ChatMessage[]> {
    return this.txManager.runAsCustomer(customerId, async (tx) => {
      const [conversation] = await tx
        .select()
        .from(schema.chatConversations)
        .where(
          and(
            eq(schema.chatConversations.id, conversationId),
            eq(schema.chatConversations.customerId, customerId),
          ),
        )
        .limit(1);

      if (!conversation) {
        throw new NotFoundException('Không tìm thấy cuộc hội thoại');
      }

      // Đánh dấu đã đọc phía Customer
      if (conversation.customerUnreadCount > 0) {
        await tx
          .update(schema.chatConversations)
          .set({
            customerUnreadCount: 0,
            updatedAt: new Date(),
          })
          .where(eq(schema.chatConversations.id, conversationId));

        await tx
          .update(schema.chatMessages)
          .set({ isRead: true })
          .where(
            and(
              eq(schema.chatMessages.conversationId, conversationId),
              eq(schema.chatMessages.senderRole, 'VENDOR'),
              eq(schema.chatMessages.isRead, false),
            ),
          );
      }

      return tx
        .select()
        .from(schema.chatMessages)
        .where(eq(schema.chatMessages.conversationId, conversationId))
        .orderBy(schema.chatMessages.createdAt);
    });
  }

  /**
   * 4. Khách hàng: Gửi tin nhắn đến Cửa hàng
   */
  async sendCustomerMessage(
    customerId: string,
    conversationId: string,
    dto: SendChatMessageDto,
  ): Promise<schema.ChatMessage> {
    return this.txManager.runAsCustomer(customerId, async (tx) => {
      const [conversation] = await tx
        .select()
        .from(schema.chatConversations)
        .where(
          and(
            eq(schema.chatConversations.id, conversationId),
            eq(schema.chatConversations.customerId, customerId),
          ),
        )
        .limit(1);

      if (!conversation) {
        throw new NotFoundException('Không tìm thấy cuộc hội thoại');
      }

      const preview = this.computeMessagePreview(dto);
      const now = new Date();

      const productPayload: schema.ChatProductPayload | null = dto.productPayload
        ? {
            id: dto.productPayload.id,
            slug: dto.productPayload.slug,
            name: dto.productPayload.name,
            thumbnailUrl: dto.productPayload.thumbnailUrl ?? null,
            priceMinor: dto.productPayload.priceMinor,
            ocopStarRating: dto.productPayload.ocopStarRating ?? null,
          }
        : null;

      const [insertedMessage] = await tx
        .insert(schema.chatMessages)
        .values({
          conversationId,
          senderRole: 'CUSTOMER',
          senderUserId: customerId,
          messageType: dto.messageType,
          content: dto.content?.trim() ? dto.content.trim() : null,
          stickerId: dto.stickerId ?? null,
          mediaUrls: dto.mediaUrls ?? [],
          productPayload,
          orderCodeRef: dto.orderCodeRef ?? null,
          createdAt: now,
        })
        .returning();

      if (!insertedMessage) {
        throw new Error('Không thể gửi tin nhắn');
      }

      const nextLastProductId = dto.productPayload?.id ?? conversation.lastProductId;

      await tx
        .update(schema.chatConversations)
        .set({
          lastMessagePreview: preview,
          lastMessageAt: now,
          lastProductId: nextLastProductId,
          vendorUnreadCount: sql`${schema.chatConversations.vendorUnreadCount} + 1`,
          updatedAt: now,
        })
        .where(eq(schema.chatConversations.id, conversationId));

      return insertedMessage;
    });
  }

  /**
   * 5. Cửa hàng: Lấy danh sách khách hàng đang nhắn tin tư vấn
   */
  async listVendorConversations(
    vendorId: string,
    query: ListConversationsQueryDto = {},
  ): Promise<{
    conversations: EnrichedConversationItem[];
    totalUnreadCount: number;
  }> {
    return this.txManager.runAsAdmin(`vendor-chat-conversations:${vendorId}`, async (tx) => {
      let conditions = eq(schema.chatConversations.vendorId, vendorId);

      if (query.filter === 'unread') {
        const unreadCond = and(conditions, gt(schema.chatConversations.vendorUnreadCount, 0));
        if (unreadCond) {
          conditions = unreadCond;
        }
      }

      const rows = await tx
        .select({
          conv: schema.chatConversations,
          customer: {
            id: schema.users.id,
            fullName: schema.users.fullName,
            avatarUrl: schema.users.avatarUrl,
            email: schema.users.email,
          },
          lastProduct: {
            id: schema.products.id,
            slug: schema.products.slug,
            name: schema.products.name,
          },
          lastProductPriceMinor: sql<number>`coalesce((SELECT min(pv.price_minor) FROM public.product_variants pv WHERE pv.product_id = ${schema.products.id}), 0)::int`,
          lastProductThumbnailKey: sql<
            string | null
          >`(SELECT ma.storage_key FROM public.product_images pi JOIN public.media_assets ma ON ma.id = pi.asset_id WHERE pi.product_id = ${schema.products.id} AND pi.deleted_at IS NULL ORDER BY pi.sort_order ASC LIMIT 1)`,
        })
        .from(schema.chatConversations)
        .leftJoin(schema.users, eq(schema.users.id, schema.chatConversations.customerId))
        .leftJoin(schema.products, eq(schema.products.id, schema.chatConversations.lastProductId))
        .where(
          query.search && query.search.trim().length > 0
            ? and(conditions, ilike(schema.users.fullName, `%${query.search.trim()}%`))
            : conditions,
        )
        .orderBy(desc(schema.chatConversations.lastMessageAt));

      let totalUnreadCount = 0;
      const conversations: EnrichedConversationItem[] = rows.map((r) => {
        totalUnreadCount += r.conv.vendorUnreadCount;
        return {
          id: r.conv.id,
          customerId: r.conv.customerId,
          vendorId: r.conv.vendorId,
          lastProductId: r.conv.lastProductId,
          lastMessagePreview: r.conv.lastMessagePreview,
          lastMessageAt: r.conv.lastMessageAt,
          customerUnreadCount: r.conv.customerUnreadCount,
          vendorUnreadCount: r.conv.vendorUnreadCount,
          createdAt: r.conv.createdAt,
          updatedAt: r.conv.updatedAt,
          customer: {
            id: r.customer?.id ?? r.conv.customerId,
            fullName: r.customer?.fullName ?? 'Khách hàng',
            avatarUrl: r.customer?.avatarUrl ?? null,
            email: r.customer?.email ?? '',
          },
          lastProduct: r.lastProduct
            ? {
                id: r.lastProduct.id,
                slug: r.lastProduct.slug,
                name: r.lastProduct.name,
                priceMinor: r.lastProductPriceMinor,
                thumbnailUrl: this.formatPublicUrl(r.lastProductThumbnailKey),
              }
            : null,
        };
      });

      return { conversations, totalUnreadCount };
    });
  }

  /**
   * 6. Cửa hàng: Xem chi tiết tin nhắn với khách & Đánh dấu đã đọc
   */
  async getVendorMessages(vendorId: string, conversationId: string): Promise<schema.ChatMessage[]> {
    return this.txManager.runAsAdmin(
      `vendor-chat-messages:${vendorId}:${conversationId}`,
      async (tx) => {
        const [conversation] = await tx
          .select()
          .from(schema.chatConversations)
          .where(
            and(
              eq(schema.chatConversations.id, conversationId),
              eq(schema.chatConversations.vendorId, vendorId),
            ),
          )
          .limit(1);

        if (!conversation) {
          throw new NotFoundException('Không tìm thấy cuộc hội thoại');
        }

        // Đánh dấu đã đọc phía Cửa hàng
        if (conversation.vendorUnreadCount > 0) {
          await tx
            .update(schema.chatConversations)
            .set({
              vendorUnreadCount: 0,
              updatedAt: new Date(),
            })
            .where(eq(schema.chatConversations.id, conversationId));

          await tx
            .update(schema.chatMessages)
            .set({ isRead: true })
            .where(
              and(
                eq(schema.chatMessages.conversationId, conversationId),
                eq(schema.chatMessages.senderRole, 'CUSTOMER'),
                eq(schema.chatMessages.isRead, false),
              ),
            );
        }

        return tx
          .select()
          .from(schema.chatMessages)
          .where(eq(schema.chatMessages.conversationId, conversationId))
          .orderBy(schema.chatMessages.createdAt);
      },
    );
  }

  /**
   * 7. Cửa hàng: Gửi tin nhắn phản hồi đến khách hàng
   */
  async sendVendorMessage(
    vendorId: string,
    senderUserId: string,
    conversationId: string,
    dto: SendChatMessageDto,
  ): Promise<schema.ChatMessage> {
    return this.txManager.runAsAdmin(
      `vendor-chat-send:${vendorId}:${conversationId}`,
      async (tx) => {
        const [conversation] = await tx
          .select()
          .from(schema.chatConversations)
          .where(
            and(
              eq(schema.chatConversations.id, conversationId),
              eq(schema.chatConversations.vendorId, vendorId),
            ),
          )
          .limit(1);

        if (!conversation) {
          throw new NotFoundException('Không tìm thấy cuộc hội thoại');
        }

        const preview = this.computeMessagePreview(dto);
        const now = new Date();

        const productPayload: schema.ChatProductPayload | null = dto.productPayload
          ? {
              id: dto.productPayload.id,
              slug: dto.productPayload.slug,
              name: dto.productPayload.name,
              thumbnailUrl: dto.productPayload.thumbnailUrl ?? null,
              priceMinor: dto.productPayload.priceMinor,
              ocopStarRating: dto.productPayload.ocopStarRating ?? null,
            }
          : null;

        const [insertedMessage] = await tx
          .insert(schema.chatMessages)
          .values({
            conversationId,
            senderRole: 'VENDOR',
            senderUserId,
            messageType: dto.messageType,
            content: dto.content?.trim() ? dto.content.trim() : null,
            stickerId: dto.stickerId ?? null,
            mediaUrls: dto.mediaUrls ?? [],
            productPayload,
            orderCodeRef: dto.orderCodeRef ?? null,
            createdAt: now,
          })
          .returning();

        if (!insertedMessage) {
          throw new Error('Không thể gửi tin nhắn');
        }

        const nextLastProductId = dto.productPayload?.id ?? conversation.lastProductId;

        await tx
          .update(schema.chatConversations)
          .set({
            lastMessagePreview: preview,
            lastMessageAt: now,
            lastProductId: nextLastProductId,
            customerUnreadCount: sql`${schema.chatConversations.customerUnreadCount} + 1`,
            updatedAt: now,
          })
          .where(eq(schema.chatConversations.id, conversationId));

        return insertedMessage;
      },
    );
  }

  /**
   * 8. Lấy Cloudflare R2 / MinIO Presigned URL để upload ảnh trong chat
   */
  async getChatMediaPresignedUrl(
    userId: string,
    dto: PresignedChatMediaDto,
  ): Promise<PresignedChatMediaResponseDto> {
    if (!this.storage) {
      throw new BadRequestException('Dịch vụ lưu trữ chưa được cấu hình');
    }

    const extensionByMimeType: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
    };
    const ext = extensionByMimeType[dto.mimeType] ?? 'jpg';
    const storageKey = `chat/${userId}/${randomUUID()}.${ext}`;

    const presigned = await this.storage.generatePresignedUploadUrl({
      path: storageKey,
      mimeType: dto.mimeType,
      maxSizeBytes: dto.fileSizeBytes,
      originalFileName: dto.fileName,
      isPublic: true,
      expiresInSeconds: 900,
    });

    let publicUrl = presigned.publicUrl;
    if (!publicUrl) {
      try {
        publicUrl = this.storage.getPublicUrl(presigned.storageKey);
      } catch {
        publicUrl = `/${presigned.storageKey}`;
      }
    }

    return {
      uploadUrl: presigned.uploadUrl,
      storageKey: presigned.storageKey,
      publicUrl,
    };
  }

  /**
   * 9. Thả hoặc hủy cảm xúc tin nhắn (Messenger Reaction)
   */
  async toggleMessageReaction(
    userId: string,
    messageId: string,
    emoji: string,
  ): Promise<schema.ChatMessage> {
    return this.txManager.runAsAdmin(`chat-reaction:${messageId}`, async (tx) => {
      const [msg] = await tx
        .select()
        .from(schema.chatMessages)
        .where(eq(schema.chatMessages.id, messageId))
        .limit(1);

      if (!msg) {
        throw new NotFoundException('Không tìm thấy tin nhắn');
      }

      // Check conversation access
      const [conv] = await tx
        .select()
        .from(schema.chatConversations)
        .where(eq(schema.chatConversations.id, msg.conversationId))
        .limit(1);

      if (!conv) {
        throw new NotFoundException('Không tìm thấy cuộc hội thoại');
      }

      const isCustomer = conv.customerId === userId;
      let isVendorMember = false;
      let userName: string | undefined;

      const [userRow] = await tx
        .select({
          id: schema.users.id,
          fullName: schema.users.fullName,
          vendorId: schema.users.vendorId,
        })
        .from(schema.users)
        .where(eq(schema.users.id, userId))
        .limit(1);

      if (userRow) {
        userName = userRow.fullName;
        if (userRow.vendorId && userRow.vendorId === conv.vendorId) {
          isVendorMember = true;
        }
      }

      if (!isCustomer && !isVendorMember) {
        throw new ForbiddenException('Bạn không có quyền tương tác với tin nhắn này');
      }

      const userRole: 'CUSTOMER' | 'VENDOR' = isCustomer ? 'CUSTOMER' : 'VENDOR';

      // Current reactions
      const currentReactions: schema.ChatMessageReaction[] = Array.isArray(msg.reactions)
        ? [...msg.reactions]
        : [];

      // Check if user already reacted with the exact same emoji
      const existingSameIndex = currentReactions.findIndex(
        (r) => r.userId === userId && r.emoji === emoji,
      );

      let nextReactions: schema.ChatMessageReaction[];

      if (existingSameIndex >= 0) {
        // Toggle off (remove)
        nextReactions = currentReactions.filter((_, idx) => idx !== existingSameIndex);
      } else {
        // Remove previous reaction by this user on this message (Messenger style: 1 reaction per user)
        const filtered = currentReactions.filter((r) => r.userId !== userId);
        filtered.push({
          emoji,
          userId,
          userRole,
          userName: userName ?? undefined,
          createdAt: new Date().toISOString(),
        });
        nextReactions = filtered;
      }

      const [updated] = await tx
        .update(schema.chatMessages)
        .set({ reactions: nextReactions })
        .where(eq(schema.chatMessages.id, messageId))
        .returning();

      if (!updated) {
        throw new Error('Không thể cập nhật cảm xúc');
      }

      return updated;
    });
  }
}
