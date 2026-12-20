import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { FlatList, Image, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';

import {
  useCartStore,
  groupCartItems,
  selectCartCount,
  selectCartTotal,
} from '@/entities/cart/store';
import { COLORS, RADIUS, SPACING } from '@/shared/ui/tokens';
import { useSessionStore } from '@/entities/session/store';

const formatVnd = (value: number): string => `${value.toLocaleString('vi-VN')}đ`;

function Checkbox({ checked, onPress }: { checked: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={onPress}>
      <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
        {checked ? <Ionicons color={COLORS.surface} name="checkmark" size={14} /> : null}
      </View>
    </Pressable>
  );
}

export default function CartScreen() {
  const items = useCartStore((state) => state.items);
  const isLoading = useCartStore((state) => state.isLoading);
  const errorMessage = useCartStore((state) => state.errorMessage);
  const hydrate = useCartStore((state) => state.hydrate);
  const updateQuantity = useCartStore((state) => state.updateQuantity);
  const removeItem = useCartStore((state) => state.removeItem);
  const toggleItem = useCartStore((state) => state.toggleItem);
  const toggleAll = useCartStore((state) => state.toggleAll);
  const toggleVendor = useCartStore((state) => state.toggleVendor);
  const accessToken = useSessionStore((state) => state.accessToken);
  useEffect(() => {
    void hydrate(accessToken ?? undefined);
  }, [accessToken, hydrate]);
  const groups = groupCartItems(items);
  const selectedCount = items.filter((item) => item.isSelected).length;
  const total = selectCartTotal(items);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Pressable accessibilityLabel="Quay lại" onPress={() => router.back()}>
          <Ionicons color={COLORS.textPrimary} name="chevron-back" size={26} />
        </Pressable>
        <Text style={styles.headerTitle}>Giỏ hàng</Text>
        <View style={styles.headerSpacer} />
      </View>

      <FlatList
        contentContainerStyle={styles.listContent}
        data={groups}
        keyExtractor={(group) => group.vendorId}
        ListEmptyComponent={
          <Text style={styles.emptyText}>
            {isLoading ? 'Đang tải giỏ hàng…' : (errorMessage ?? 'Giỏ hàng đang trống.')}
          </Text>
        }
        renderItem={({ item: group }) => (
          <View style={styles.vendorCard}>
            <View style={styles.vendorHeader}>
              <Checkbox
                checked={group.items.every((item) => item.isSelected)}
                onPress={() => {
                  const shouldSelect = !group.items.every((item) => item.isSelected);
                  void toggleVendor(group.vendorId, shouldSelect, accessToken ?? undefined);
                }}
              />
              <Text style={styles.vendorName}>{group.vendorName}</Text>
              <Text style={styles.vendorLink}>Xem thêm</Text>
            </View>
            {group.items.map((item) => (
              <View key={item.id} style={styles.itemRow}>
                <Checkbox
                  checked={item.isSelected}
                  onPress={() => void toggleItem(item.id, accessToken ?? undefined)}
                />
                {item.imageUrl ? (
                  <Image source={{ uri: item.imageUrl }} style={styles.itemImage} />
                ) : (
                  <View style={[styles.itemImage, styles.imagePlaceholder]}>
                    <Ionicons color={COLORS.primary} name="leaf-outline" size={24} />
                  </View>
                )}
                <View style={styles.itemInfo}>
                  <Text numberOfLines={2} style={styles.itemName}>
                    {item.name}
                  </Text>
                  <Text style={styles.itemVariant}>{item.variant}</Text>
                  <View style={styles.itemBottom}>
                    <Text style={styles.itemPrice}>{formatVnd(item.price)}</Text>
                    <View style={styles.quantityControl}>
                      <Pressable
                        onPress={() =>
                          void updateQuantity(item.id, item.quantity - 1, accessToken ?? undefined)
                        }
                      >
                        <Text style={styles.quantityAction}>−</Text>
                      </Pressable>
                      <Text style={styles.quantity}>{item.quantity}</Text>
                      <Pressable
                        onPress={() =>
                          void updateQuantity(item.id, item.quantity + 1, accessToken ?? undefined)
                        }
                      >
                        <Text style={styles.quantityAction}>＋</Text>
                      </Pressable>
                    </View>
                    <Pressable
                      accessibilityLabel="Xóa sản phẩm"
                      onPress={() => void removeItem(item.id, accessToken ?? undefined)}
                    >
                      <Ionicons color={COLORS.textMuted} name="close-circle-outline" size={20} />
                    </Pressable>
                  </View>
                </View>
              </View>
            ))}
            <Text style={styles.shippingHint}>
              Phí vận chuyển sẽ được tính theo địa chỉ nhận hàng.
            </Text>
          </View>
        )}
        showsVerticalScrollIndicator={false}
      />

      <View style={styles.bottomBar}>
        <View style={styles.selectAll}>
          <Checkbox
            checked={items.length > 0 && selectedCount === items.length}
            onPress={() => void toggleAll(selectedCount !== items.length, accessToken ?? undefined)}
          />
          <Text style={styles.selectAllLabel}>Chọn tất cả</Text>
        </View>
        <View style={styles.totalBlock}>
          <Text style={styles.totalLabel}>{selectCartCount(items)} sản phẩm</Text>
          <Text style={styles.totalValue}>{formatVnd(total)}</Text>
        </View>
        <Pressable
          disabled={selectedCount === 0}
          onPress={() => router.push('/checkout')}
          style={[styles.buyButton, selectedCount === 0 && styles.buyButtonDisabled]}
        >
          <Text style={styles.buyButtonText}>Mua hàng</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: COLORS.background, flex: 1 },
  header: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderBottomColor: COLORS.divider,
    borderBottomWidth: 1,
    flexDirection: 'row',
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.lg,
  },
  headerTitle: {
    color: COLORS.textPrimary,
    fontSize: 22,
    fontWeight: '700',
    marginLeft: SPACING.sm,
  },
  headerSpacer: { flex: 1 },
  listContent: { gap: SPACING.lg, padding: SPACING.xl, paddingBottom: 150 },
  vendorCard: { backgroundColor: COLORS.surface, borderRadius: RADIUS.xl, padding: SPACING.lg },
  vendorHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.lg,
  },
  vendorName: { color: COLORS.textPrimary, flex: 1, fontSize: 15, fontWeight: '700' },
  vendorLink: { color: COLORS.primary, fontSize: 12, fontWeight: '700' },
  checkbox: {
    alignItems: 'center',
    borderColor: COLORS.border,
    borderRadius: RADIUS.xs,
    borderWidth: 2,
    height: 20,
    justifyContent: 'center',
    width: 20,
  },
  checkboxChecked: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  itemRow: {
    borderBottomColor: COLORS.divider,
    borderBottomWidth: 1,
    flexDirection: 'row',
    gap: SPACING.sm,
    paddingBottom: SPACING.lg,
    paddingTop: SPACING.sm,
  },
  itemImage: { borderRadius: RADIUS.sm, height: 78, width: 78 },
  imagePlaceholder: {
    alignItems: 'center',
    backgroundColor: COLORS.mintContainer,
    justifyContent: 'center',
  },
  itemInfo: { flex: 1, gap: SPACING.xs },
  itemName: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '700', lineHeight: 19 },
  itemVariant: { color: COLORS.textMuted, fontSize: 12 },
  itemBottom: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  itemPrice: { color: COLORS.primary, flex: 1, fontSize: 15, fontWeight: '700' },
  quantityControl: {
    alignItems: 'center',
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    flexDirection: 'row',
    gap: SPACING.md,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  quantityAction: { color: COLORS.textMuted, fontSize: 17 },
  quantity: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '700' },
  shippingHint: { color: COLORS.textMuted, fontSize: 12, marginTop: SPACING.md },
  emptyText: { color: COLORS.textMuted, fontSize: 15, paddingTop: 80, textAlign: 'center' },
  bottomBar: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderTopColor: COLORS.divider,
    borderTopWidth: 1,
    bottom: 0,
    flexDirection: 'row',
    gap: SPACING.sm,
    left: 0,
    padding: SPACING.lg,
    position: 'absolute',
    right: 0,
  },
  selectAll: { alignItems: 'center', flexDirection: 'row', gap: SPACING.xs },
  selectAllLabel: { color: COLORS.textBody, fontSize: 12, fontWeight: '600' },
  totalBlock: { alignItems: 'flex-end', flex: 1 },
  totalLabel: { color: COLORS.textMuted, fontSize: 11 },
  totalValue: { color: COLORS.primary, fontSize: 16, fontWeight: '800' },
  buyButton: {
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    minWidth: 112,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
  },
  buyButtonDisabled: { opacity: 0.45 },
  buyButtonText: { color: COLORS.surface, fontSize: 14, fontWeight: '700' },
});
