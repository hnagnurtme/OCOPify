import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { components } from '@repo/api-contract';

import { useCartStore } from '@/entities/cart';
import type { TabKey } from '@/features/home';
import { BottomNavigation } from '@/features/home';
import { HomeHeader } from '@/features/home';
import {
  ProductReviewModal,
  promptConfirmSubOrderDelivery,
  RefundRequestBottomSheetModal,
  type RefundTargetInfo,
  type ReviewableProductItem,
} from '@/features/profile/components/post-purchase-modals';
import { ProfileHeader } from '@/features/profile/components/profile-header';
import { apiRequest, isRecord } from '@/services/api-client';
import {
  getUserNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  type NotificationActionType,
} from '@/services/notifications';
import { ApiFeedback } from '@/shared/ui/api-feedback';
import { COLORS } from '@/shared/ui/tokens';

interface OrderItem {
  id: string;
  subOrderId: string;
  orderNumber: string;
  vendorName: string;
  productName: string;
  variantName: string;
  thumbnailUrl: string | null;
  quantity: number;
  status: string;
  rawStatus: string;
  totalFormatted: string;
  reviewItems: ReviewableProductItem[];
}

interface NoticeItem {
  id: string;
  title: string;
  body: string;
  date: string;
  category: string;
  icon: keyof typeof Ionicons.glyphMap;
  unread: boolean;
  actionType: NotificationActionType;
  actionLabel: string | null;
  actionLink: string | null;
}

interface VoucherItem {
  id: string;
  code: string;
  brand: string;
  voucherType: string;
  badgeLabel: string;
  isExpiringSoon: boolean;
  title: string;
  condition: string;
  expiry: string;
  color: string;
}

interface BankAccountItem {
  id: string;
  bankCode: string;
  bankName: string;
  accountHolder: string;
  maskedAccountNumber: string;
  isDefault: boolean;
}

interface PaymentCardItem {
  id: string;
  cardBrand: string;
  cardNumberMasked: string;
  cardholderName: string;
  expiryDate: string;
  isDefault: boolean;
}

interface BanksPayload {
  bankAccounts: BankAccountItem[];
  cards: PaymentCardItem[];
}

interface AddressItem {
  id: string;
  recipientName: string;
  phoneNumber: string;
  addressLine: string;
  wardDistrictProvince: string;
  isDefault: boolean;
  isPickup: boolean;
}

const ORDER_TABS = ['Tất cả', 'Chờ thanh toán', 'Vận chuyển', 'Đang giao', 'Hoàn thành', 'Đã hủy'];

function readString(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim().length > 0 ? value : fallback;
}

function formatMinorVnd(amountMinor: number): string {
  return `${amountMinor.toLocaleString('vi-VN')}đ`;
}

function unwrapArray(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) {
    return payload.filter(isRecord);
  }
  if (!isRecord(payload)) return [];
  const data = payload['data'];
  if (Array.isArray(data)) {
    return data.filter(isRecord);
  }
  if (isRecord(data) && Array.isArray(data['items'])) {
    return data['items'].filter(isRecord);
  }
  return [];
}

function useRemoteList<T>(loader: () => Promise<T[]>) {
  const [items, setItems] = useState<T[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [revision, setRevision] = useState(0);

  const retry = useCallback(() => {
    setIsLoading(true);
    setError(undefined);
    setRevision((prev) => prev + 1);
  }, []);

  useFocusEffect(retry);

  useEffect(() => {
    let isActive = true;
    void loader()
      .then((result) => {
        if (isActive) {
          setItems(result);
          setError(undefined);
        }
      })
      .catch((reason: unknown) => {
        if (isActive) {
          setItems([]);
          setError(reason instanceof Error ? reason.message : 'Không thể tải dữ liệu.');
        }
      })
      .finally(() => {
        if (isActive) setIsLoading(false);
      });
    return () => {
      isActive = false;
    };
  }, [loader, revision]);

  return { items, isLoading, error, retry };
}

async function fetchUserOrders(): Promise<OrderItem[]> {
  const payload = await apiRequest('/user-profile/orders?page=1&limit=30');
  return unwrapArray(payload).map((order, idx) => {
    const items = Array.isArray(order['items']) ? order['items'].filter(isRecord) : [];
    const firstItem = items[0];
    const totalPayableMinor =
      typeof order['totalPayableMinor'] === 'number' && Number.isFinite(order['totalPayableMinor'])
        ? order['totalPayableMinor']
        : 0;
    const id = readString(order['subOrderId'] ?? order['id'], `order-${String(idx)}`);
    return {
      id,
      subOrderId: id,
      orderNumber: readString(order['orderCode'], id),
      vendorName: readString(order['vendorName'], 'Hợp tác xã OCOP'),
      productName: items.map((item) => readString(item['name'])).join(', '),
      variantName: readString(firstItem?.['variantName']),
      thumbnailUrl:
        typeof firstItem?.['thumbnailUrl'] === 'string' && firstItem['thumbnailUrl'].length > 0
          ? firstItem['thumbnailUrl']
          : null,
      quantity: items.reduce(
        (sum, item) =>
          sum +
          (typeof item['quantity'] === 'number' && Number.isFinite(item['quantity'])
            ? item['quantity']
            : 1),
        0,
      ),
      status: readString(order['statusLabel'], 'Đang xử lý'),
      rawStatus: readString(order['status'], 'PROCESSING'),
      totalFormatted: formatMinorVnd(totalPayableMinor),
      reviewItems: items.map((item, itemIdx): ReviewableProductItem => ({
        productId: readString(item['id'], `prod-${String(idx)}-${String(itemIdx)}`),
        productName: readString(item['name']),
        variantName: readString(item['variantName']),
        thumbnailUrl:
          typeof item['thumbnailUrl'] === 'string' && item['thumbnailUrl'].length > 0
            ? item['thumbnailUrl']
            : null,
        hasReviewed: Boolean(item['hasReviewed']),
        ...(typeof item['userRating'] === 'number' ? { userRating: item['userRating'] } : {}),
        ...(typeof item['userReviewContent'] === 'string'
          ? { userReviewContent: item['userReviewContent'] }
          : {}),
      })),
    };
  });
}

async function fetchProvinces(): Promise<
  components['schemas']['ProvinceSummaryListResponseDto']['data']
> {
  const response =
    await apiRequest<components['schemas']['ProvinceSummaryListResponseDto']>('/provinces');
  return response.data;
}

async function fetchUserNotifications(): Promise<NoticeItem[]> {
  const list = await getUserNotifications('ALL');
  return list.map((item) => ({
    id: item.id,
    title: item.title,
    body: item.body,
    date: item.createdAt ? new Date(item.createdAt).toLocaleString('vi-VN') : '',
    category: item.category,
    icon:
      item.category === 'ORDER'
        ? 'cube-outline'
        : item.category === 'PROMOTION'
          ? 'pricetag-outline'
          : 'notifications-outline',
    unread: !item.isRead,
    actionType: item.actionType,
    actionLabel: item.actionLabel,
    actionLink: item.actionLink,
  }));
}

async function fetchUserVouchers(): Promise<VoucherItem[]> {
  const payload = await apiRequest('/api/v1/user-profile/vouchers?page=1&limit=30');
  return unwrapArray(payload).map((raw, index) => {
    const code = readString(raw['code'] ?? raw['id'], `voucher-${String(index)}`);
    const isRefundVoucher = code.toUpperCase().startsWith('RFD-');
    const isExpiringSoon = Boolean(raw['isExpiringSoon']);
    const badgeLabel = readString(
      raw['badgeLabel'],
      isRefundVoucher ? 'Hoàn tiền 100%' : 'Số lượng có hạn',
    );
    return {
      id: readString(raw['id'] ?? raw['code'], `voucher-${String(index)}`),
      code,
      brand: readString(raw['vendorName'] ?? raw['brand'] ?? raw['voucherType'], 'OCOPify'),
      voucherType: readString(raw['voucherType'], 'PLATFORM'),
      badgeLabel,
      isExpiringSoon,
      title: readString(raw['title'] ?? raw['name'], 'Ưu đãi OCOP'),
      condition: readString(raw['description'] ?? raw['condition']),
      expiry: readString(raw['expiresAt'] ?? raw['expiry']),
      color: isRefundVoucher ? '#D97706' : COLORS.primary,
    };
  });
}

async function fetchUserBanksAndCards(): Promise<BanksPayload> {
  const payload = await apiRequest('/api/v1/user-profile/banks');
  const root = isRecord(payload) && isRecord(payload['data']) ? payload['data'] : payload;

  const rawBanks =
    isRecord(root) && Array.isArray(root['bankAccounts'])
      ? root['bankAccounts'].filter(isRecord)
      : unwrapArray(payload);

  const rawCards =
    isRecord(root) && Array.isArray(root['cards']) ? root['cards'].filter(isRecord) : [];

  return {
    bankAccounts: rawBanks.map((raw, index) => ({
      id: readString(raw['id'], `bank-${String(index)}`),
      bankCode: readString(raw['bankCode'] ?? raw['shortName'], 'BANK'),
      bankName: readString(raw['bankName'] ?? raw['name'], 'Ngân hàng'),
      accountHolder: readString(raw['accountHolderName'] ?? raw['accountHolder']),
      maskedAccountNumber: readString(
        raw['accountNumberMasked'] ?? raw['maskedAccountNumber'] ?? raw['accountNumber'],
      ),
      isDefault: Boolean(raw['isDefault']),
    })),
    cards: rawCards.map((raw, index) => ({
      id: readString(raw['id'], `card-${String(index)}`),
      cardBrand: readString(raw['cardBrand'], 'CARD'),
      cardNumberMasked: readString(raw['cardNumberMasked']),
      cardholderName: readString(raw['cardholderName']),
      expiryDate: readString(raw['expiryDate']),
      isDefault: Boolean(raw['isDefault']),
    })),
  };
}

async function fetchUserAddresses(): Promise<AddressItem[]> {
  const list = await useCartStore.getState().fetchAddresses();
  return list.map((addr) => ({
    id: addr.id,
    recipientName: addr.recipientName,
    phoneNumber: addr.recipientPhone,
    addressLine: addr.streetAddress,
    wardDistrictProvince: addr.wardDistrictProvince,
    isDefault: addr.isDefault,
    isPickup: addr.isPickup,
  }));
}

function SubpageShell({ title, children }: { title: string; children: ReactNode }) {
  const router = useRouter();
  const onTab = (tab: TabKey) => {
    if (tab === 'home') router.navigate('/');
    else if (tab === 'catalog') router.push('/search');
    else if (tab === 'profile') router.push('/profile');
    else router.push('/cart');
  };
  return (
    <SafeAreaView edges={['left', 'right']} style={styles.screen}>
      <HomeHeader
        onNotificationsPress={() => {
          router.push('/profile/notifications');
        }}
        onSearchPress={() => {
          router.push('/search');
        }}
      />
      <ProfileHeader title={title} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {children}
      </KeyboardAvoidingView>
      <BottomNavigation activeTab="profile" onTabChange={onTab} />
    </SafeAreaView>
  );
}

function TabBar({
  values = ORDER_TABS,
  activeTab,
  onSelectTab,
}: {
  values?: string[];
  activeTab?: string;
  onSelectTab?: (tab: string) => void;
}) {
  const [internalActive, setInternalActive] = useState(values[0] ?? 'Tất cả');
  const active = activeTab ?? internalActive;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.tabContent}
    >
      {values.map((tab) => (
        <Pressable
          key={tab}
          onPress={() => {
            setInternalActive(tab);
            onSelectTab?.(tab);
          }}
          style={[styles.tab, active === tab && styles.activeTab]}
        >
          <Text style={[styles.tabText, active === tab && styles.activeTabText]}>{tab}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

function EmptyStateBox({
  icon,
  title,
  subtitle,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
}) {
  return (
    <View style={styles.emptyStateBox}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={30} color={COLORS.primary} />
      </View>
      <Text style={styles.emptyStateTitle}>{title}</Text>
      <Text style={styles.emptyStateSubtitle}>{subtitle}</Text>
    </View>
  );
}

export function OrdersScreen() {
  const router = useRouter();
  const { items, isLoading, error, retry } = useRemoteList(fetchUserOrders);
  const [activeTab, setActiveTab] = useState(ORDER_TABS[0] ?? 'Tất cả');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmingMap, setConfirmingMap] = useState<Record<string, boolean>>({});
  const [locallyCompletedMap, setLocallyCompletedMap] = useState<Record<string, boolean>>({});
  const [locallyRefundedMap, setLocallyRefundedMap] = useState<Record<string, boolean>>({});
  const [localReviewsMap, setLocalReviewsMap] = useState<
    Record<string, { rating: number; content: string }>
  >({});
  const [refundTarget, setRefundTarget] = useState<RefundTargetInfo | null>(null);
  const [reviewModalState, setReviewModalState] = useState<{
    orderCode: string;
    products: ReviewableProductItem[];
    initialProductId?: string;
  } | null>(null);

  const enrichedItems = items.map((item) => {
    const isCompletedLocal = Boolean(locallyCompletedMap[item.subOrderId]);
    const isRefundedLocal = Boolean(locallyRefundedMap[item.subOrderId]);
    const nextRawStatus = isCompletedLocal
      ? 'COMPLETED'
      : isRefundedLocal
        ? 'DISPUTED'
        : item.rawStatus;
    const nextStatusLabel = isCompletedLocal
      ? 'HOÀN THÀNH'
      : isRefundedLocal
        ? 'ĐANG KHIẾU NẠI HOÀN TIỀN'
        : item.status;

    const nextReviewItems = item.reviewItems.map((prod): ReviewableProductItem => {
      const localRev = localReviewsMap[`${item.orderNumber}:${prod.productId}`];
      if (!localRev) return prod;
      return {
        ...prod,
        hasReviewed: true,
        userRating: localRev.rating,
        userReviewContent: localRev.content,
      };
    });

    return {
      ...item,
      rawStatus: nextRawStatus,
      status: nextStatusLabel,
      reviewItems: nextReviewItems,
    };
  });

  const filteredItems = enrichedItems.filter((item) => {
    const matchesTab =
      activeTab === 'Tất cả' ||
      item.status.toLowerCase().includes(activeTab.toLowerCase()) ||
      (activeTab === 'Chờ thanh toán' && item.rawStatus === 'PENDING_PAYMENT') ||
      (activeTab === 'Vận chuyển' &&
        (item.rawStatus === 'PROCESSING' || item.rawStatus === 'SHIPPING')) ||
      (activeTab === 'Đang giao' && item.rawStatus === 'DELIVERING') ||
      (activeTab === 'Hoàn thành' &&
        (item.rawStatus === 'COMPLETED' || item.rawStatus === 'DELIVERED')) ||
      (activeTab === 'Đã hủy' && item.rawStatus === 'CANCELLED');

    const term = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !term ||
      item.orderNumber.toLowerCase().includes(term) ||
      item.vendorName.toLowerCase().includes(term) ||
      item.productName.toLowerCase().includes(term);

    return matchesTab && matchesQuery;
  });

  const handleConfirmDeliveryPress = (order: OrderItem) => {
    if (confirmingMap[order.subOrderId]) return;
    promptConfirmSubOrderDelivery({
      subOrderId: order.subOrderId,
      vendorName: order.vendorName,
      onStart: () => {
        setConfirmingMap((prev) => ({ ...prev, [order.subOrderId]: true }));
      },
      onSuccess: () => {
        setLocallyCompletedMap((prev) => ({ ...prev, [order.subOrderId]: true }));
        retry();
      },
      onFinally: () => {
        setConfirmingMap((prev) => ({ ...prev, [order.subOrderId]: false }));
      },
    });
  };

  return (
    <SubpageShell title="Đơn mua">
      <FlatList
        data={isLoading || error ? [] : filteredItems}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={
          <>
            <TabBar activeTab={activeTab} onSelectTab={setActiveTab} />
            <View style={styles.searchBox}>
              <Ionicons name="search-outline" size={22} color={COLORS.textMuted} />
              <TextInput
                accessibilityLabel="Tìm đơn hàng"
                onChangeText={setSearchQuery}
                placeholder="Tên Shop, ID đơn hàng hoặc Sản phẩm"
                placeholderTextColor={COLORS.textMuted}
                style={styles.searchInput}
                value={searchQuery}
              />
            </View>
          </>
        }
        ListEmptyComponent={
          isLoading || error ? (
            <ApiFeedback loading={isLoading} {...(error ? { error } : {})} onRetry={retry} />
          ) : (
            <EmptyStateBox
              icon="cube-outline"
              title={items.length ? 'Không tìm thấy đơn hàng phù hợp' : 'Chưa có đơn hàng nào'}
              subtitle={
                items.length
                  ? 'Thử đổi bộ lọc hoặc từ khóa tìm kiếm.'
                  : 'Hãy khám phá các đặc sản OCOP trên sàn.'
              }
            />
          )
        }
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => (
          <OrderCard
            order={item}
            isConfirmingDelivery={Boolean(confirmingMap[item.subOrderId])}
            onPress={() => {
              router.push({
                pathname: '/order/tracking/[id]',
                params: { id: item.orderNumber || item.id },
              });
            }}
            onConfirmDelivery={() => {
              handleConfirmDeliveryPress(item);
            }}
            onRequestRefund={() => {
              setRefundTarget({
                subOrderId: item.subOrderId,
                subOrderCode: item.orderNumber,
                vendorName: item.vendorName,
                totalFormatted: item.totalFormatted,
              });
            }}
            onOpenReview={(initialProductId) => {
              setReviewModalState({
                orderCode: item.orderNumber,
                products: item.reviewItems,
                ...(initialProductId ? { initialProductId } : {}),
              });
            }}
          />
        )}
        showsVerticalScrollIndicator={false}
      />

      <RefundRequestBottomSheetModal
        target={refundTarget}
        onClose={() => {
          setRefundTarget(null);
        }}
        onSubmitted={(subOrderId) => {
          setLocallyRefundedMap((prev) => ({ ...prev, [subOrderId]: true }));
          retry();
        }}
      />

      <ProductReviewModal
        visible={Boolean(reviewModalState)}
        orderCode={reviewModalState?.orderCode ?? ''}
        products={reviewModalState?.products ?? []}
        {...(reviewModalState?.initialProductId
          ? { initialProductId: reviewModalState.initialProductId }
          : {})}
        onClose={() => {
          setReviewModalState(null);
        }}
        onSubmitted={(productId, rating, content) => {
          const orderCode = reviewModalState?.orderCode ?? '';
          if (orderCode) {
            setLocalReviewsMap((prev) => ({
              ...prev,
              [`${orderCode}:${productId}`]: { rating, content },
            }));
          }
          retry();
        }}
      />
    </SubpageShell>
  );
}

function OrderCard({
  order,
  isConfirmingDelivery,
  onPress,
  onConfirmDelivery,
  onRequestRefund,
  onOpenReview,
}: {
  order: OrderItem;
  isConfirmingDelivery: boolean;
  onPress: () => void;
  onConfirmDelivery: () => void;
  onRequestRefund: () => void;
  onOpenReview: (productId?: string) => void;
}) {
  const isDelivered = order.rawStatus === 'DELIVERED';
  const isCompleted = order.rawStatus === 'COMPLETED';
  const allReviewed =
    order.reviewItems.length > 0 && order.reviewItems.every((item) => item.hasReviewed);

  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.orderCard}>
      <View style={styles.rowBetween}>
        <View style={styles.shopLine}>
          <Ionicons name="storefront-outline" size={22} color={COLORS.textMuted} />
          <Text numberOfLines={1} ellipsizeMode="tail" style={styles.shopName}>
            {order.vendorName}
          </Text>
        </View>
        <Text style={styles.link}>Xem chi tiết ›</Text>
      </View>
      <Text style={styles.orderStatus}>{order.status}</Text>
      <Text numberOfLines={1} ellipsizeMode="tail" style={styles.orderMuted}>
        Mã đơn: {order.orderNumber}
      </Text>
      <View style={styles.productRow}>
        {order.thumbnailUrl ? (
          <Image source={{ uri: order.thumbnailUrl }} style={styles.orderImage} />
        ) : (
          <View style={[styles.orderImage, styles.orderImagePlaceholder]}>
            <Ionicons name="leaf-outline" size={24} color={COLORS.primary} />
          </View>
        )}
        <View style={styles.productCopy}>
          <Text numberOfLines={2} ellipsizeMode="tail" style={styles.productTitle}>
            {order.productName}
          </Text>
          <Text numberOfLines={1} ellipsizeMode="tail" style={styles.orderMuted}>
            Phân loại hàng: {order.variantName}
          </Text>
          <View style={styles.rowBetween}>
            <Text style={styles.productQty}>x{order.quantity}</Text>
            <Text style={styles.total}>{order.totalFormatted}</Text>
          </View>
        </View>
      </View>

      {isDelivered ? (
        <View style={styles.postPurchaseActionRow}>
          <Pressable
            accessibilityRole="button"
            disabled={isConfirmingDelivery}
            onPress={onRequestRefund}
            style={[styles.refundActionBtn, isConfirmingDelivery && styles.disabledBtn]}
          >
            <Ionicons name="return-up-back-outline" size={16} color="#B45309" />
            <Text numberOfLines={1} ellipsizeMode="tail" style={styles.refundActionBtnText}>
              Yêu cầu Trả hàng/Hoàn tiền
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            disabled={isConfirmingDelivery}
            onPress={onConfirmDelivery}
            style={[styles.confirmDeliveryBtn, isConfirmingDelivery && styles.disabledBtn]}
          >
            {isConfirmingDelivery ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="checkmark-done-circle-outline" size={16} color="#FFFFFF" />
            )}
            <Text numberOfLines={1} ellipsizeMode="tail" style={styles.confirmDeliveryBtnText}>
              {isConfirmingDelivery ? 'Đang xử lý...' : 'Đã nhận được hàng'}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {isCompleted && order.reviewItems.length > 0 ? (
        <View style={styles.postPurchaseActionRow}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              onOpenReview(order.reviewItems[0]?.productId);
            }}
            style={styles.reviewActionBtn}
          >
            <Ionicons name="star" size={15} color="#D97706" />
            <Text numberOfLines={1} ellipsizeMode="tail" style={styles.reviewActionBtnText}>
              {allReviewed ? 'Sửa đánh giá sản phẩm' : 'Đánh giá'}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </Pressable>
  );
}

export function NotificationsScreen() {
  const router = useRouter();
  const showToast = useCartStore((state) => state.showToast);
  const { items, isLoading, error, retry } = useRemoteList(fetchUserNotifications);
  const [activeTab, setActiveTab] = useState('Tất cả');
  const [locallyReadIds, setLocallyReadIds] = useState<Record<string, boolean>>({});
  const [isMarkingAll, setIsMarkingAll] = useState(false);

  const enrichedItems = items.map((item) => ({
    ...item,
    unread: locallyReadIds[item.id] ? false : item.unread,
  }));

  const unreadCount = enrichedItems.filter((item) => item.unread).length;

  const filteredItems = enrichedItems.filter((item) => {
    if (activeTab === 'Tất cả') return true;
    if (activeTab === 'Cập nhật đơn hàng') return item.category === 'ORDER';
    if (activeTab === 'Khuyến mãi OCOP') return item.category === 'PROMOTION';
    if (activeTab === 'Cập nhật hệ thống') return item.category === 'SYSTEM';
    return true;
  });

  const handleMarkAllRead = async () => {
    if (isMarkingAll || unreadCount === 0) return;
    setIsMarkingAll(true);
    try {
      await markAllNotificationsAsRead();
      const allMap: Record<string, boolean> = {};
      for (const item of items) {
        allMap[item.id] = true;
      }
      setLocallyReadIds(allMap);
      showToast('Đã đánh dấu đã đọc tất cả thông báo.', 'success');
    } catch {
      showToast('Không thể cập nhật trạng thái thông báo.', 'error');
    } finally {
      setIsMarkingAll(false);
    }
  };

  const handlePressNotice = (notice: NoticeItem) => {
    if (notice.unread) {
      setLocallyReadIds((prev) => ({ ...prev, [notice.id]: true }));
      void markNotificationAsRead(notice.id).catch(() => undefined);
    }
    if (notice.actionType === 'VIEW_ORDER') {
      router.push('/profile/orders');
    } else if (notice.actionType === 'USE_VOUCHER') {
      router.push('/profile/vouchers');
    } else if (notice.actionType === 'EXPLORE_VENDOR') {
      router.push('/search');
    }
  };

  return (
    <SubpageShell title="Thông báo của tôi">
      <FlatList
        data={isLoading || error ? [] : filteredItems}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={
          <>
            <TabBar
              activeTab={activeTab}
              onSelectTab={setActiveTab}
              values={['Tất cả', 'Cập nhật đơn hàng', 'Khuyến mãi OCOP', 'Cập nhật hệ thống']}
            />
            {unreadCount > 0 ? (
              <View style={styles.rowBetween}>
                <Text style={styles.orderMuted}>Bạn có {unreadCount} thông báo chưa đọc</Text>
                <Pressable
                  accessibilityRole="button"
                  disabled={isMarkingAll}
                  onPress={() => void handleMarkAllRead()}
                >
                  <Text style={styles.link}>
                    {isMarkingAll ? 'Đang cập nhật...' : 'Đánh dấu đã đọc tất cả'}
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </>
        }
        ListEmptyComponent={
          isLoading || error ? (
            <ApiFeedback loading={isLoading} {...(error ? { error } : {})} onRetry={retry} />
          ) : (
            <EmptyStateBox
              icon="notifications-outline"
              title="Bạn chưa có thông báo nào"
              subtitle="Hiện tại bạn chưa có thông báo mới nào từ hệ thống và gian hàng OCOP."
            />
          )
        }
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => (
          <NoticeCard
            notice={item}
            onPress={() => {
              handlePressNotice(item);
            }}
          />
        )}
        showsVerticalScrollIndicator={false}
      />
    </SubpageShell>
  );
}

function NoticeCard({ notice, onPress }: { notice: NoticeItem; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.noticeCard, notice.unread && styles.unreadCard]}
    >
      <View style={styles.noticeHeading}>
        <View style={styles.noticeIcon}>
          <Ionicons name={notice.icon} size={24} color={COLORS.primary} />
        </View>
        <Text numberOfLines={2} ellipsizeMode="tail" style={styles.noticeTitle}>
          {notice.title}
        </Text>
        {notice.unread ? <View style={styles.unreadDot} /> : null}
      </View>
      <Text numberOfLines={3} ellipsizeMode="tail" style={styles.noticeBody}>
        {notice.body}
      </Text>
      <View style={styles.rowBetween}>
        {notice.date ? <Text style={styles.noticeDate}>{notice.date}</Text> : <View />}
        {notice.actionLabel ? <Text style={styles.link}>{notice.actionLabel} ›</Text> : null}
      </View>
    </Pressable>
  );
}

export function VouchersScreen() {
  const router = useRouter();
  const showToast = useCartStore((state) => state.showToast);
  const { items, isLoading, error, retry } = useRemoteList(fetchUserVouchers);
  const [voucherCode, setVoucherCode] = useState('');
  const [activeTab, setActiveTab] = useState('Tất cả');
  const [isApplying, setIsApplying] = useState(false);

  const filteredItems = items.filter((item) => {
    if (activeTab === 'Tất cả') return true;
    if (activeTab === 'OCOPify') {
      return item.voucherType === 'PLATFORM' || item.voucherType === 'FREESHIP';
    }
    if (activeTab === 'Gian hàng (HTX)') {
      return item.voucherType === 'VENDOR';
    }
    return true;
  });

  const handleApplyCode = async (codeToApply: string) => {
    const trimmed = codeToApply.trim();
    if (!trimmed) {
      showToast('Vui lòng nhập mã voucher OCOPify.', 'error');
      return;
    }

    setIsApplying(true);
    try {
      await apiRequest('/api/v1/cart/platform-voucher', {
        method: 'PUT',
        body: { code: trimmed },
      });
      setVoucherCode('');
      showToast(`Đã áp dụng mã ưu đãi ${trimmed} vào giỏ hàng.`, 'success');
      router.push('/cart');
    } catch (reason: unknown) {
      showToast(
        reason instanceof Error ? reason.message : 'Không thể áp dụng mã voucher này.',
        'error',
      );
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <SubpageShell title="Kho Voucher">
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.pageContent}
      >
        <View style={styles.voucherInput}>
          <TextInput
            accessibilityLabel="Nhập mã voucher OCOPify"
            autoCapitalize="characters"
            editable={!isApplying}
            onChangeText={setVoucherCode}
            placeholder="Nhập mã voucher OCOPify"
            placeholderTextColor={COLORS.textMuted}
            style={styles.searchInput}
            value={voucherCode}
          />
          <Pressable
            accessibilityRole="button"
            disabled={isApplying || !voucherCode.trim()}
            onPress={() => void handleApplyCode(voucherCode)}
            style={[styles.disabledSave, voucherCode.trim().length > 0 && styles.activeSaveButton]}
          >
            {isApplying ? (
              <ActivityIndicator color={COLORS.surface} size="small" />
            ) : (
              <Text
                style={[
                  styles.disabledText,
                  voucherCode.trim().length > 0 && styles.activeSaveText,
                ]}
              >
                Lưu
              </Text>
            )}
          </Pressable>
        </View>
        <TabBar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          values={['Tất cả', 'OCOPify', 'Gian hàng (HTX)']}
        />
        {isLoading || error ? (
          <ApiFeedback loading={isLoading} {...(error ? { error } : {})} onRetry={retry} />
        ) : filteredItems.length === 0 ? (
          <EmptyStateBox
            icon="ticket-outline"
            title="Chưa có dữ liệu voucher"
            subtitle="Kho voucher của bạn đang trống."
          />
        ) : (
          filteredItems.map((voucher) => (
            <VoucherCard
              key={voucher.id}
              {...voucher}
              onUse={() => void handleApplyCode(voucher.code)}
            />
          ))
        )}
      </ScrollView>
    </SubpageShell>
  );
}

function VoucherCard({
  code,
  brand,
  badgeLabel,
  isExpiringSoon,
  title,
  condition,
  expiry,
  color,
  onUse,
}: VoucherItem & { onUse: () => void }) {
  const isRefund = code.toUpperCase().startsWith('RFD-');
  return (
    <View
      style={[
        styles.voucherCard,
        isRefund && { borderColor: '#F59E0B', backgroundColor: '#FFFBEB' },
      ]}
    >
      <View style={styles.rowBetween}>
        <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.voucherBrand, { color }]}>
          {brand} · {code}
        </Text>
        <Text
          style={[
            styles.limited,
            isRefund && { backgroundColor: '#FEF3C7', color: '#B45309', fontWeight: '700' },
          ]}
        >
          {badgeLabel}
        </Text>
      </View>
      <View style={styles.voucherBody}>
        <View style={{ flex: 1, minWidth: 0, gap: 7 }}>
          <Text numberOfLines={2} ellipsizeMode="tail" style={styles.voucherTitle}>
            {title}
          </Text>
          <Text numberOfLines={2} ellipsizeMode="tail" style={styles.voucherCondition}>
            {condition}
          </Text>
          <Text
            numberOfLines={1}
            ellipsizeMode="tail"
            style={[
              styles.expiry,
              { color: isExpiringSoon || color === COLORS.primary ? '#F04438' : COLORS.textMuted },
            ]}
          >
            {isExpiringSoon ? `Sắp hết hạn · ${expiry}` : expiry}
          </Text>
        </View>
        <View style={[styles.voucherStripe, { backgroundColor: color }]} />
        <Pressable accessibilityRole="button" onPress={onUse} style={styles.useButton}>
          <Text style={styles.useButtonText}>Dùng ngay</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function PaymentsScreen() {
  const showToast = useCartStore((state) => state.showToast);
  const [data, setData] = useState<BanksPayload>({ bankAccounts: [], cards: [] });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [revision, setRevision] = useState(0);

  const [isAddingCard, setIsAddingCard] = useState(false);
  const [cardNumber, setCardNumber] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [cardholderName, setCardholderName] = useState('');

  const [isAddingBank, setIsAddingBank] = useState(false);
  const [bankCode, setBankCode] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountHolderName, setAccountHolderName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const retry = useCallback(() => {
    setIsLoading(true);
    setError(undefined);
    setRevision((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let isActive = true;
    void fetchUserBanksAndCards()
      .then((result) => {
        if (isActive) {
          setData(result);
          setError(undefined);
        }
      })
      .catch((reason: unknown) => {
        if (isActive) {
          setData({ bankAccounts: [], cards: [] });
          setError(
            reason instanceof Error ? reason.message : 'Không thể tải phương thức thanh toán.',
          );
        }
      })
      .finally(() => {
        if (isActive) setIsLoading(false);
      });
    return () => {
      isActive = false;
    };
  }, [revision]);

  const handleSaveCard = async () => {
    if (!cardNumber.trim() || !expiryDate.trim() || !cardholderName.trim()) {
      showToast('Vui lòng nhập đầy đủ số thẻ, ngày hết hạn và tên chủ thẻ.', 'error');
      return;
    }
    setIsSubmitting(true);
    try {
      await apiRequest('/api/v1/user-profile/cards', {
        method: 'POST',
        body: {
          cardNumber: cardNumber.trim(),
          expiryDate: expiryDate.trim(),
          cardholderName: cardholderName.trim(),
          billingAddress: null,
        },
      });
      setCardNumber('');
      setExpiryDate('');
      setCardholderName('');
      setIsAddingCard(false);
      showToast('Đã liên kết thẻ mới thành công.', 'success');
      retry();
    } catch (reason: unknown) {
      showToast(reason instanceof Error ? reason.message : 'Không thể thêm thẻ.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveBank = async () => {
    if (
      !bankCode.trim() ||
      !bankName.trim() ||
      !accountNumber.trim() ||
      !accountHolderName.trim()
    ) {
      showToast(
        'Vui lòng nhập đầy đủ mã ngân hàng, tên ngân hàng, số tài khoản và chủ tài khoản.',
        'error',
      );
      return;
    }
    setIsSubmitting(true);
    try {
      await apiRequest('/api/v1/user-profile/bank-accounts', {
        method: 'POST',
        body: {
          bankCode: bankCode.trim().toUpperCase(),
          bankName: bankName.trim(),
          accountNumber: accountNumber.trim(),
          accountHolderName: accountHolderName.trim(),
          branchName: null,
        },
      });
      setBankCode('');
      setBankName('');
      setAccountNumber('');
      setAccountHolderName('');
      setIsAddingBank(false);
      showToast('Đã thêm tài khoản ngân hàng thành công.', 'success');
      retry();
    } catch (reason: unknown) {
      showToast(
        reason instanceof Error ? reason.message : 'Không thể thêm tài khoản ngân hàng.',
        'error',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SubpageShell title="Ngân hàng & Thẻ">
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.pageContent}
      >
        <View style={styles.paymentCard}>
          <Text style={styles.cardTitle}>Thẻ Tín Dụng/Ghi Nợ</Text>
          {data.cards.length === 0 ? (
            <View style={styles.emptyPayment}>
              <View style={styles.emptyIcon}>
                <Ionicons name="card-outline" size={30} color={COLORS.primary} />
              </View>
              <Text style={styles.emptyText}>Chưa có dữ liệu thẻ liên kết.</Text>
            </View>
          ) : (
            data.cards.map((card) => (
              <View key={card.id} style={styles.bankRow}>
                <Text style={styles.bankValue}>
                  {card.cardBrand} · {card.cardNumberMasked}
                </Text>
                <Text style={styles.voucherCondition}>{card.expiryDate}</Text>
              </View>
            ))
          )}
          {isAddingCard ? (
            <View style={styles.inlineForm}>
              <TextInput
                onChangeText={setCardNumber}
                placeholder="Số thẻ (16 chữ số)"
                placeholderTextColor={COLORS.textMuted}
                keyboardType="number-pad"
                style={styles.inlineInput}
                value={cardNumber}
              />
              <TextInput
                onChangeText={setExpiryDate}
                placeholder="Ngày hết hạn (MM/YY)"
                placeholderTextColor={COLORS.textMuted}
                style={styles.inlineInput}
                value={expiryDate}
              />
              <TextInput
                onChangeText={setCardholderName}
                placeholder="Họ tên chủ thẻ"
                placeholderTextColor={COLORS.textMuted}
                autoCapitalize="characters"
                style={styles.inlineInput}
                value={cardholderName}
              />
              <Pressable
                accessibilityRole="button"
                disabled={isSubmitting}
                onPress={() => void handleSaveCard()}
                style={styles.primaryAction}
              >
                <Text style={styles.primaryActionText}>
                  {isSubmitting ? 'Đang lưu...' : 'Lưu Thẻ Mới'}
                </Text>
              </Pressable>
            </View>
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setIsAddingCard((prev) => !prev);
            }}
            style={styles.outlineAction}
          >
            <Text style={styles.actionText}>{isAddingCard ? 'Đóng' : 'Thêm Thẻ Mới'}</Text>
          </Pressable>
        </View>
        <Text style={styles.sectionTitle}>Tài Khoản Ngân Hàng</Text>
        {isLoading || error ? (
          <ApiFeedback loading={isLoading} {...(error ? { error } : {})} onRetry={retry} />
        ) : data.bankAccounts.length === 0 ? (
          <EmptyStateBox
            icon="business-outline"
            title="Chưa có dữ liệu tài khoản ngân hàng"
            subtitle="Bạn chưa liên kết tài khoản ngân hàng nào."
          />
        ) : (
          data.bankAccounts.map((bank) => (
            <View key={bank.id} style={styles.paymentCard}>
              <View style={styles.bankHeading}>
                <View style={styles.bankBadge}>
                  <Text style={styles.bankCode}>{bank.bankCode}</Text>
                </View>
                <Text style={styles.bankName}>{bank.bankName}</Text>
                {bank.isDefault ? <Text style={styles.defaultBadge}>Mặc định</Text> : null}
              </View>
              <View style={styles.bankRow}>
                <Text style={styles.voucherCondition}>Chủ tài khoản</Text>
                <Text style={styles.bankValue}>{bank.accountHolder}</Text>
              </View>
              <View style={styles.bankRow}>
                <Text style={styles.voucherCondition}>Số tài khoản</Text>
                <Text style={styles.bankValue}>{bank.maskedAccountNumber}</Text>
              </View>
            </View>
          ))
        )}
        {isAddingBank ? (
          <View style={styles.paymentCard}>
            <TextInput
              onChangeText={setBankCode}
              placeholder="Mã ngân hàng (VD: VCB, TCB, MB)"
              placeholderTextColor={COLORS.textMuted}
              autoCapitalize="characters"
              style={styles.inlineInput}
              value={bankCode}
            />
            <TextInput
              onChangeText={setBankName}
              placeholder="Tên ngân hàng"
              placeholderTextColor={COLORS.textMuted}
              style={styles.inlineInput}
              value={bankName}
            />
            <TextInput
              onChangeText={setAccountNumber}
              placeholder="Số tài khoản"
              placeholderTextColor={COLORS.textMuted}
              keyboardType="number-pad"
              style={styles.inlineInput}
              value={accountNumber}
            />
            <TextInput
              onChangeText={setAccountHolderName}
              placeholder="Tên chủ tài khoản"
              placeholderTextColor={COLORS.textMuted}
              autoCapitalize="characters"
              style={styles.inlineInput}
              value={accountHolderName}
            />
            <Pressable
              accessibilityRole="button"
              disabled={isSubmitting}
              onPress={() => void handleSaveBank()}
              style={styles.primaryAction}
            >
              <Text style={styles.primaryActionText}>
                {isSubmitting ? 'Đang lưu...' : 'Lưu Tài Khoản Ngân Hàng'}
              </Text>
            </Pressable>
          </View>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setIsAddingBank((prev) => !prev);
          }}
          style={styles.primaryAction}
        >
          <Text style={styles.primaryActionText}>
            {isAddingBank ? 'Đóng Biểu Mẫu' : 'Thêm Tài Khoản Mới'}
          </Text>
        </Pressable>
      </ScrollView>
    </SubpageShell>
  );
}

export function AddressesScreen() {
  const provinces = useRemoteList(fetchProvinces);
  const [provinceId, setProvinceId] = useState('');
  const [provinceQuery, setProvinceQuery] = useState('');
  const showToast = useCartStore((state) => state.showToast);
  const { items, isLoading, error, retry } = useRemoteList(fetchUserAddresses);
  const [isAdding, setIsAdding] = useState(false);
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [wardName, setWardName] = useState('');
  const [streetAddress, setStreetAddress] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSetDefault = async (addressId: string) => {
    try {
      await apiRequest(`/api/v1/user-addresses/${encodeURIComponent(addressId)}/default`, {
        method: 'PUT',
      });
      void useCartStore.getState().selectAddress(addressId);
      showToast('Đã đặt địa chỉ làm mặc định.', 'success');
      retry();
    } catch (reason: unknown) {
      showToast(
        reason instanceof Error ? reason.message : 'Không thể cập nhật địa chỉ mặc định.',
        'error',
      );
    }
  };

  const handleCreateAddress = async () => {
    if (
      !recipientName.trim() ||
      !recipientPhone.trim() ||
      !wardName.trim() ||
      !provinceId ||
      !streetAddress.trim()
    ) {
      showToast(
        'Vui lòng chọn tỉnh/thành và nhập đầy đủ thông tin người nhận, phường/xã, địa chỉ.',
        'error',
      );
      return;
    }

    setIsSubmitting(true);
    try {
      await apiRequest('/api/v1/user-addresses', {
        method: 'POST',
        body: {
          recipientName: recipientName.trim(),
          recipientPhone: recipientPhone.trim(),
          provinceId,
          wardName: wardName.trim(),
          streetAddress: streetAddress.trim(),
          addressType: 'HOME',
          isDefault: items.length === 0,
        },
      });
      setRecipientName('');
      setRecipientPhone('');
      setWardName('');
      setStreetAddress('');
      setProvinceId('');
      setProvinceQuery('');
      setIsAdding(false);
      showToast('Đã thêm địa chỉ nhận hàng mới.', 'success');
      retry();
    } catch (reason: unknown) {
      showToast(reason instanceof Error ? reason.message : 'Không thể thêm địa chỉ mới.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SubpageShell title="Địa chỉ của tôi">
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.pageContent}
      >
        {isLoading || error ? (
          <ApiFeedback loading={isLoading} {...(error ? { error } : {})} onRetry={retry} />
        ) : items.length === 0 ? (
          <EmptyStateBox
            icon="location-outline"
            title="Chưa có dữ liệu địa chỉ"
            subtitle="Bạn chưa lưu địa chỉ nhận hàng nào."
          />
        ) : (
          items.map((address) => (
            <View key={address.id} style={styles.addressCard}>
              <Text numberOfLines={1} ellipsizeMode="tail" style={styles.cardTitle}>
                {address.recipientName}
              </Text>
              <Text numberOfLines={1} ellipsizeMode="tail" style={styles.addressText}>
                {address.phoneNumber}
              </Text>
              <Text numberOfLines={2} ellipsizeMode="tail" style={styles.addressText}>
                {address.addressLine}
              </Text>
              {address.wardDistrictProvince ? (
                <Text numberOfLines={2} ellipsizeMode="tail" style={styles.addressText}>
                  {address.wardDistrictProvince}
                </Text>
              ) : null}
              <View style={styles.addressTags}>
                {address.isDefault ? (
                  <Text style={styles.defaultBadge}>Mặc định</Text>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void handleSetDefault(address.id)}
                  >
                    <Text style={styles.link}>Thiết lập mặc định</Text>
                  </Pressable>
                )}
                {address.isPickup ? <Text style={styles.mutedBadge}>Địa chỉ lấy hàng</Text> : null}
              </View>
            </View>
          ))
        )}
        {isAdding ? (
          <View style={styles.addressCard}>
            <TextInput
              onChangeText={setRecipientName}
              placeholder="Họ và tên người nhận"
              placeholderTextColor={COLORS.textMuted}
              style={styles.inlineInput}
              value={recipientName}
            />
            <TextInput
              keyboardType="phone-pad"
              onChangeText={setRecipientPhone}
              placeholder="Số điện thoại người nhận"
              placeholderTextColor={COLORS.textMuted}
              style={styles.inlineInput}
              value={recipientPhone}
            />
            <Text style={styles.passwordLabel}>Tỉnh / thành phố</Text>
            <TextInput
              accessibilityLabel="Tìm tỉnh thành"
              placeholder="Tìm tỉnh / thành phố"
              value={provinceQuery}
              onChangeText={setProvinceQuery}
              style={styles.inlineInput}
            />
            {provinces.isLoading || provinces.error ? (
              <ApiFeedback
                loading={provinces.isLoading}
                error={provinces.error}
                onRetry={provinces.retry}
              />
            ) : null}
            <View style={styles.provinceOptions}>
              {provinces.items
                .filter((province) =>
                  province.name
                    .toLocaleLowerCase('vi-VN')
                    .includes(provinceQuery.toLocaleLowerCase('vi-VN')),
                )
                .map((province) => (
                  <Pressable
                    key={province.id}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: provinceId === province.id }}
                    onPress={() => {
                      setProvinceId(province.id);
                    }}
                    style={[styles.tab, provinceId === province.id && styles.activeTab]}
                  >
                    <Text
                      style={[styles.tabText, provinceId === province.id && styles.activeTabText]}
                    >
                      {province.name}
                    </Text>
                  </Pressable>
                ))}
            </View>
            <TextInput
              onChangeText={setWardName}
              placeholder="Phường / Xã"
              placeholderTextColor={COLORS.textMuted}
              style={styles.inlineInput}
              value={wardName}
            />
            <TextInput
              onChangeText={setStreetAddress}
              placeholder="Số nhà, tên đường, thôn/xóm"
              placeholderTextColor={COLORS.textMuted}
              style={styles.inlineInput}
              value={streetAddress}
            />
            <Pressable
              accessibilityRole="button"
              disabled={isSubmitting}
              onPress={() => void handleCreateAddress()}
              style={styles.primaryAction}
            >
              <Text style={styles.primaryActionText}>
                {isSubmitting ? 'Đang lưu...' : 'Lưu địa chỉ'}
              </Text>
            </Pressable>
          </View>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setIsAdding((prev) => !prev);
          }}
          style={styles.primaryAction}
        >
          <Text style={styles.primaryActionText}>
            {isAdding ? 'Đóng biểu mẫu' : 'Thêm địa chỉ mới'}
          </Text>
        </Pressable>
      </ScrollView>
    </SubpageShell>
  );
}

export function ChangePasswordScreen() {
  const showToast = useCartStore((state) => state.showToast);
  const [values, setValues] = useState({ current: '', next: '', confirm: '' });
  const [visible, setVisible] = useState<Record<string, boolean>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fields = [
    { key: 'current', label: 'Mật khẩu hiện tại' },
    { key: 'next', label: 'Mật khẩu mới' },
    { key: 'confirm', label: 'Xác nhận mật khẩu' },
  ] as const;

  const handleChangePassword = async () => {
    if (!values.current || !values.next) {
      showToast('Vui lòng nhập mật khẩu hiện tại và mật khẩu mới.', 'error');
      return;
    }
    if (values.next.length < 8) {
      showToast('Mật khẩu mới cần có ít nhất 8 ký tự.', 'error');
      return;
    }
    if (values.next !== values.confirm) {
      showToast('Mật khẩu xác nhận không khớp.', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      await apiRequest('/api/v1/auth/change-password', {
        method: 'POST',
        body: {
          currentPassword: values.current,
          newPassword: values.next,
        },
      });
      setValues({ current: '', next: '', confirm: '' });
      showToast('Đổi mật khẩu thành công.', 'success');
    } catch (reason: unknown) {
      showToast(reason instanceof Error ? reason.message : 'Không thể đổi mật khẩu.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SubpageShell title="Đổi mật khẩu">
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.pageContent}
      >
        <View style={styles.securityNotice}>
          <Ionicons name="shield-checkmark-outline" size={30} color={COLORS.primary} />
          <Text style={styles.securityText}>
            Để bảo mật tài khoản, vui lòng không chia sẻ mật khẩu cho người khác
          </Text>
        </View>
        <View style={styles.passwordCard}>
          {fields.map((field) => (
            <View key={field.key} style={styles.passwordField}>
              <Text style={styles.passwordLabel}>{field.label}</Text>
              <View style={styles.passwordInput}>
                <TextInput
                  editable={!isSubmitting}
                  secureTextEntry={!visible[field.key]}
                  value={values[field.key]}
                  onChangeText={(text) => {
                    setValues((prev) => ({ ...prev, [field.key]: text }));
                  }}
                  style={styles.passwordTextInput}
                />
                <Pressable
                  onPress={() => {
                    setVisible((prev) => ({ ...prev, [field.key]: !prev[field.key] }));
                  }}
                >
                  <Ionicons
                    name={visible[field.key] ? 'eye-outline' : 'eye-off-outline'}
                    size={24}
                    color={COLORS.textMuted}
                  />
                </Pressable>
              </View>
            </View>
          ))}
          <Pressable
            accessibilityRole="button"
            disabled={isSubmitting}
            onPress={() => void handleChangePassword()}
            style={styles.primaryAction}
          >
            {isSubmitting ? (
              <ActivityIndicator color={COLORS.surface} size="small" />
            ) : (
              <Text style={styles.primaryActionText}>Xác nhận</Text>
            )}
          </Pressable>
        </View>
      </ScrollView>
    </SubpageShell>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1 },
  pageContent: { padding: 16, gap: 16, paddingBottom: 28 },
  listContent: { padding: 16, gap: 16, paddingBottom: 28 },
  tabContent: { gap: 8, paddingHorizontal: 16, paddingVertical: 16 },
  tab: {
    minHeight: 42,
    justifyContent: 'center',
    paddingHorizontal: 20,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
  },
  activeTab: { backgroundColor: COLORS.primaryLight },
  tabText: { color: COLORS.textMuted, fontSize: 14 },
  activeTabText: { color: COLORS.primary, fontWeight: '700' },
  searchBox: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 16,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  searchInput: { color: COLORS.textPrimary, fontSize: 15, flex: 1, paddingVertical: 8 },
  emptyStateBox: {
    alignItems: 'center',
    gap: 10,
    padding: 28,
    marginVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  emptyStateTitle: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptyStateSubtitle: {
    color: COLORS.textMuted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  orderCard: {
    gap: 10,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  provinceOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rowBetween: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  shopLine: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    paddingRight: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  shopName: {
    flex: 1,
    minWidth: 0,
    flexShrink: 1,
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  link: { flexShrink: 0, color: COLORS.primary, fontSize: 13, fontWeight: '600' },
  orderStatus: {
    alignSelf: 'flex-start',
    color: COLORS.primary,
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    fontSize: 13,
  },
  orderMuted: { color: COLORS.textMuted, fontSize: 14 },
  productRow: { flexDirection: 'row', gap: 12 },
  orderImage: { width: 78, height: 78, borderRadius: 8 },
  orderImagePlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.mintContainer,
  },
  productCopy: { flex: 1, minWidth: 0, gap: 6 },
  productTitle: { color: COLORS.textPrimary, fontSize: 15, fontWeight: '700', lineHeight: 20 },
  productQty: { color: COLORS.textBody, fontSize: 15 },
  total: { color: COLORS.textPrimary, fontSize: 16, fontWeight: '700' },
  noticeCard: {
    gap: 14,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  unreadCard: { borderColor: '#C9E7CD', backgroundColor: '#F0FAF2' },
  noticeHeading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  noticeIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primaryLight,
  },
  noticeTitle: { flex: 1, color: COLORS.textPrimary, fontSize: 17, fontWeight: '700' },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.primary },
  noticeBody: { color: COLORS.textMuted, fontSize: 15, lineHeight: 22 },
  noticeDate: { color: COLORS.textMuted, fontSize: 13 },
  outlineAction: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  actionText: {
    flexShrink: 1,
    textAlign: 'center',
    color: COLORS.primary,
    fontSize: 16,
    fontWeight: '700',
  },
  voucherInput: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CDD4DE',
    backgroundColor: COLORS.surface,
    paddingLeft: 14,
  },
  disabledSave: {
    minHeight: 54,
    minWidth: 78,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
    borderRadius: 10,
    backgroundColor: '#D1D5DB',
  },
  activeSaveButton: {
    backgroundColor: COLORS.primary,
  },
  disabledText: { color: '#697386', fontSize: 15, fontWeight: '700' },
  activeSaveText: { color: COLORS.surface },
  voucherCard: {
    gap: 16,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  voucherBrand: { flex: 1, flexShrink: 1, minWidth: 0, fontSize: 16, fontWeight: '700' },
  limited: {
    flexShrink: 0,
    color: COLORS.primary,
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    fontSize: 12,
  },
  voucherBody: { minHeight: 120, flexDirection: 'row', alignItems: 'center', gap: 14 },
  voucherTitle: { color: COLORS.textPrimary, fontSize: 20, fontWeight: '700' },
  voucherCondition: { color: COLORS.textMuted, fontSize: 15, lineHeight: 21 },
  expiry: { fontSize: 14 },
  voucherStripe: { width: 8, height: 100, borderRadius: 4 },
  useButton: {
    minWidth: 100,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
    backgroundColor: COLORS.primary,
  },
  useButtonText: { color: COLORS.surface, fontSize: 15, fontWeight: '700' },
  paymentCard: {
    gap: 18,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  inlineForm: {
    gap: 10,
  },
  inlineInput: {
    minHeight: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
    color: COLORS.textPrimary,
    fontSize: 15,
    paddingHorizontal: 12,
  },
  cardTitle: { color: COLORS.textPrimary, fontSize: 21, fontWeight: '700' },
  emptyPayment: { alignItems: 'center', gap: 18, paddingVertical: 18 },
  emptyIcon: {
    width: 66,
    height: 66,
    borderRadius: 33,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.background,
  },
  emptyText: { color: COLORS.textMuted, fontSize: 16 },
  sectionTitle: { color: COLORS.textPrimary, fontSize: 23, fontWeight: '700', marginTop: 8 },
  bankHeading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bankBadge: {
    minWidth: 48,
    minHeight: 48,
    padding: 8,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFF0F0',
  },
  bankCode: { color: '#E11D2E', fontSize: 15, fontWeight: '800' },
  bankName: { flex: 1, color: COLORS.textPrimary, fontSize: 17, fontWeight: '700' },
  defaultBadge: {
    color: COLORS.primary,
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    fontSize: 13,
  },
  bankRow: { flexWrap: 'wrap', flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  bankValue: {
    flexShrink: 1,
    textAlign: 'right',
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: '600',
  },
  primaryAction: {
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: COLORS.primary,
  },
  primaryActionText: {
    flexShrink: 1,
    textAlign: 'center',
    color: COLORS.surface,
    fontSize: 17,
    fontWeight: '700',
  },
  addressCard: {
    gap: 12,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  addressText: { color: COLORS.textMuted, fontSize: 16, lineHeight: 23 },
  addressTags: { flexWrap: 'wrap', flexDirection: 'row', alignItems: 'center', gap: 10 },
  mutedBadge: {
    color: COLORS.textMuted,
    backgroundColor: COLORS.background,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    fontSize: 13,
  },
  securityNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 18,
    borderRadius: 14,
    backgroundColor: COLORS.primaryLight,
  },
  securityText: { flex: 1, color: COLORS.primary, fontSize: 16, lineHeight: 23 },
  passwordCard: {
    gap: 16,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  passwordField: { gap: 7 },
  passwordLabel: { color: COLORS.textMuted, fontSize: 16 },
  passwordInput: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#CDD4DE',
    paddingHorizontal: 12,
  },
  passwordTextInput: { flex: 1, color: COLORS.textPrimary, fontSize: 16, paddingVertical: 10 },
  postPurchaseActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  refundActionBtn: {
    flex: 1,
    minWidth: 135,
    minHeight: 38,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#F59E0B',
    backgroundColor: '#FFFBEB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  refundActionBtnText: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#B45309',
  },
  confirmDeliveryBtn: {
    flex: 1,
    minWidth: 135,
    minHeight: 38,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  confirmDeliveryBtnText: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  reviewActionBtn: {
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#F59E0B',
    backgroundColor: '#FFFBEB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  reviewActionBtnText: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '700',
    color: '#B45309',
  },
  disabledBtn: {
    opacity: 0.6,
  },
});
