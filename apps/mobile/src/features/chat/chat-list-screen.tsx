import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getFeaturedVendors } from '@/services/catalog';
import { getCustomerConversations, type ChatConversationSummary } from '@/services/chat';
import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

function formatRelativeTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Vừa xong';
  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60_000);
  if (diffMins < 1) return 'Vừa xong';
  if (diffMins < 60) return `${String(diffMins)} phút`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${String(diffHours)} giờ`;
  return date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
}

export function ChatListScreen() {
  const router = useRouter();
  const [threads, setThreads] = useState<ChatConversationSummary[]>([]);
  const [totalUnread, setTotalUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const loadThreads = useCallback(async () => {
    setLoading(true);
    try {
      const result = await getCustomerConversations();
      if (result.conversations.length > 0) {
        setThreads(result.conversations);
        setTotalUnread(result.totalUnreadCount);
        return;
      }

      const featured = await getFeaturedVendors();
      const fallbackThreads: ChatConversationSummary[] = featured.slice(0, 6).map((v, idx) => ({
        id: `conv-${v.id}`,
        vendorId: v.id,
        vendorSlug: v.slug,
        vendorName: v.displayName,
        vendorLogoUrl: v.logoUrl,
        vendorProvinceName: v.provinceName || 'Việt Nam',
        customerId: 'customer',
        customerName: 'Khách hàng',
        customerAvatarUrl: null,
        lastMessagePreview:
          idx === 0
            ? 'Dạ HTX vừa thu hoạch mẻ đặc sản OCOP mới trong ngày, mời anh/chị tham khảo ạ!'
            : `Chào mừng bạn đến với gian hàng chính hãng ${v.displayName} (${v.provinceName}).`,
        lastMessageAt: new Date(Date.now() - idx * 3600_000).toISOString(),
        unreadCount: idx === 0 ? 1 : 0,
        isOnline: true,
      }));
      setThreads(fallbackThreads);
      setTotalUnread(fallbackThreads.reduce((sum, item) => sum + item.unreadCount, 0));
    } catch {
      setThreads([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadThreads();
    }, [loadThreads]),
  );

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.vendorName.toLowerCase().includes(q) ||
        t.vendorProvinceName.toLowerCase().includes(q) ||
        t.lastMessagePreview.toLowerCase().includes(q),
    );
  }, [threads, searchQuery]);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace('/');
          }}
          style={styles.backBtn}
        >
          <Ionicons name="arrow-back" size={22} color={COLORS.textPrimary} />
        </Pressable>
        <View style={styles.headerTitleWrap}>
          <View style={styles.headerTitleRow}>
            <Text style={styles.headerTitle}>Tin nhắn Gian hàng (HTX)</Text>
            {totalUnread > 0 ? (
              <View style={styles.unreadHeaderBadge}>
                <Text style={styles.unreadHeaderBadgeText}>{totalUnread}</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.headerSubtitle}>Trao đổi trực tiếp với các Hợp tác xã OCOP</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Hỗ trợ CSKH OCOPify"
          onPress={() => {
            router.push('/support');
          }}
          style={styles.supportShortcutBtn}
        >
          <Ionicons name="headset-outline" size={20} color={COLORS.primary} />
        </Pressable>
      </View>

      <View style={styles.searchContainer}>
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={COLORS.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Tìm tên Hợp tác xã, tỉnh thành hoặc tin nhắn..."
            placeholderTextColor={COLORS.textMuted}
            style={styles.searchInput}
          />
          {searchQuery.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setSearchQuery('');
              }}
              hitSlop={8}
            >
              <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Đang đồng bộ hộp thư HTX...</Text>
        </View>
      ) : filteredThreads.length === 0 ? (
        <View style={styles.centerBox}>
          <View style={styles.emptyIconCircle}>
            <Ionicons name="chatbubbles-outline" size={34} color={COLORS.primary} />
          </View>
          <Text style={styles.emptyTitle}>Chưa có cuộc trò chuyện nào</Text>
          <Text style={styles.emptySubtitle}>
            Hãy ghé thăm gian hàng Hợp tác xã OCOP và nhấn &ldquo;Chat ngay&rdquo; để được tư vấn
            đặc sản chính gốc.
          </Text>
        </View>
      ) : (
        <FlatList
          data={filteredThreads}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                router.push({
                  pathname: '/chat/[vendorId]',
                  params: {
                    vendorId: item.vendorId || item.id,
                    vendorSlug: item.vendorSlug || item.vendorId,
                    vendorName: item.vendorName,
                  },
                });
              }}
              style={({ pressed }) => [styles.threadCard, pressed && styles.threadCardPressed]}
            >
              <View style={styles.avatarWrap}>
                {item.vendorLogoUrl ? (
                  <Image source={{ uri: item.vendorLogoUrl }} style={styles.avatarImg} />
                ) : (
                  <View style={styles.avatarFallback}>
                    <Ionicons name="storefront" size={22} color={COLORS.primary} />
                  </View>
                )}
                {item.isOnline ? <View style={styles.onlineDot} /> : null}
              </View>

              <View style={styles.threadBody}>
                <View style={styles.threadTopRow}>
                  <View style={styles.vendorTitleGroup}>
                    <Text numberOfLines={1} style={styles.vendorName}>
                      {item.vendorName}
                    </Text>
                    {item.vendorProvinceName ? (
                      <View style={styles.provinceChip}>
                        <Text numberOfLines={1} style={styles.provinceChipText}>
                          {item.vendorProvinceName}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={styles.timestampText}>{formatRelativeTime(item.lastMessageAt)}</Text>
                </View>

                <View style={styles.threadBottomRow}>
                  <Text
                    numberOfLines={1}
                    style={[styles.lastMessageText, item.unreadCount > 0 && styles.lastMessageBold]}
                  >
                    {item.lastMessagePreview}
                  </Text>
                  {item.unreadCount > 0 ? (
                    <View style={styles.unreadBadge}>
                      <Text style={styles.unreadBadgeText}>
                        {item.unreadCount > 99 ? '99+' : item.unreadCount}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F8FAFC',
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
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleWrap: {
    flex: 1,
    minWidth: 0,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: FONT_SIZE.xl,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  unreadHeaderBadge: {
    backgroundColor: COLORS.error,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  unreadHeaderBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  headerSubtitle: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  supportShortcutBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#EAFBF2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchContainer: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: '#F1F5F9',
    borderRadius: RADIUS.lg,
    paddingHorizontal: SPACING.md,
    height: 44,
  },
  searchInput: {
    flex: 1,
    fontSize: FONT_SIZE.base,
    color: COLORS.textPrimary,
  },
  listContent: {
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  threadCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADIUS.xl,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  threadCardPressed: {
    backgroundColor: '#F0FDF4',
  },
  avatarWrap: {
    position: 'relative',
  },
  avatarImg: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#E2E8F0',
  },
  avatarFallback: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#EAFBF2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  onlineDot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 13,
    height: 13,
    borderRadius: 7,
    backgroundColor: '#10B981',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  threadBody: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  threadTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  vendorTitleGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
  },
  vendorName: {
    flexShrink: 1,
    fontSize: FONT_SIZE.lg,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  provinceChip: {
    backgroundColor: '#EAFBF2',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  provinceChipText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.primary,
  },
  timestampText: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textMuted,
  },
  threadBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  lastMessageText: {
    flex: 1,
    fontSize: FONT_SIZE.base,
    color: COLORS.textMuted,
  },
  lastMessageBold: {
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  unreadBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 10,
  },
  loadingText: {
    fontSize: FONT_SIZE.base,
    color: COLORS.textMuted,
  },
  emptyIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#EAFBF2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: FONT_SIZE.xl,
    fontWeight: '700',
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: FONT_SIZE.base,
    color: COLORS.textMuted,
    textAlign: 'center',
    lineHeight: 21,
  },
});
