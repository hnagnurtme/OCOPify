import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useCartStore } from '@/entities/cart';
import { BottomNavigation } from '@/features/home';
import type { TabKey } from '@/features/home';
import { getInitials } from '@/features/profile';
import {
  getPublicVendorCollections,
  getPublicVendorDetail,
  getPublicVendorProducts,
  getPublicVendorStory,
  getPublicVendorVouchers,
} from '@/services/catalog';
import type {
  PublicVendorCollection,
  PublicVendorStory,
  PublicVendorSummary,
  PublicVendorVoucher,
} from '@/services/catalog';
import type { ProductCard as Product } from '@/services/products';
import { useResponsiveLayout } from '@/shared/hooks/use-responsive-layout';
import { ApiFeedback } from '@/shared/ui/api-feedback';
import { COLORS } from '@/shared/ui/tokens';

export type VendorTab = 'storefront' | 'products' | 'collections';
type SortKey = 'popular' | 'newest' | 'sold' | 'priceAsc' | 'priceDesc';
type IconName = keyof typeof Ionicons.glyphMap;

const TABS: { id: VendorTab; title: string }[] = [
  { id: 'storefront', title: 'Gian hàng' },
  { id: 'products', title: 'Tất cả sản phẩm' },
  { id: 'collections', title: 'Bộ sưu tập' },
];

const SORTS: { id: SortKey; title: string }[] = [
  { id: 'popular', title: 'Phổ biến' },
  { id: 'newest', title: 'Mới nhất' },
  { id: 'sold', title: 'Bán chạy' },
  { id: 'priceAsc', title: 'Giá ↑' },
];

const formatMoney = (value: number) => `${value.toLocaleString('vi-VN')}đ`;
const formatSold = (value: number) =>
  value >= 1000 ? `${(value / 1000).toFixed(1)}k` : String(value);
const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();

function Icon({
  name,
  size = 20,
  color = COLORS.primary,
}: {
  name: IconName;
  size?: number;
  color?: string;
}) {
  return <Ionicons name={name} size={size} color={color} />;
}

function Action({
  title,
  onPress,
  icon,
  isPrimary = false,
}: {
  title: string;
  onPress: () => void;
  icon?: IconName;
  isPrimary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[s.action, isPrimary && s.primaryAction]}
    >
      {icon ? (
        <Icon name={icon} size={16} color={isPrimary ? COLORS.surface : COLORS.primary} />
      ) : null}
      <Text style={[s.actionText, isPrimary && s.whiteText]}>{title}</Text>
    </Pressable>
  );
}

function SectionTitle({
  title,
  caption,
  onPress,
}: {
  title: string;
  caption?: string;
  onPress?: () => void;
}) {
  return (
    <View style={s.sectionTitle}>
      <Text style={s.heading}>{title}</Text>
      {caption ? (
        onPress ? (
          <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8}>
            <Text style={s.link}>{caption}</Text>
          </Pressable>
        ) : (
          <Text style={s.smallMuted}>{caption}</Text>
        )
      ) : null}
    </View>
  );
}

function CollectionCard({
  collection,
  onPress,
  isLarge = false,
}: {
  collection: PublicVendorCollection;
  onPress: () => void;
  isLarge?: boolean;
}) {
  const { fontScale } = useWindowDimensions();
  const previews = collection.previewProducts;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Mở ${collection.name}`}
      onPress={onPress}
      style={s.collectionCard}
    >
      <View style={[s.collectionCover, isLarge && s.largeCover, { minHeight: 110 * fontScale }]}>
        {collection.coverUrl ? (
          <Image source={{ uri: collection.coverUrl }} resizeMode="cover" style={s.fillImage} />
        ) : (
          <View style={[s.fillImage, s.imagePlaceholder]}>
            <Icon name="images-outline" size={28} />
          </View>
        )}
        <View style={s.shade} />
        <View style={s.collectionCaption}>
          <Text style={s.collectionName}>{collection.name}</Text>
          <View style={s.countBadge}>
            <Text style={s.countText}>{collection.productCount} sản phẩm</Text>
          </View>
        </View>
      </View>
      {previews.length > 0 ? (
        <View style={s.previews}>
          <Text style={s.previewLabel}>XEM NHANH SẢN PHẨM NỔI BẬT</Text>
          <View style={s.inline}>
            {previews.slice(0, 3).map((product) => (
              <View key={product.id} style={s.previewCircle}>
                {product.thumbnail ? (
                  <Image
                    source={{ uri: product.thumbnail.url }}
                    resizeMode="cover"
                    style={s.fillImage}
                  />
                ) : (
                  <Icon name="leaf-outline" size={16} />
                )}
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </Pressable>
  );
}

function VendorProductCard({
  product,
  width,
  onPress,
  onAdd,
}: {
  product: Product;
  width: number;
  onPress: () => void;
  onAdd: () => void;
}) {
  return (
    <View style={{ width }}>
      <View style={s.productCard}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Xem ${product.name}`}
          onPress={onPress}
          style={s.productMain}
        >
          <View style={s.productImageFrame}>
            {product.thumbnail ? (
              <Image
                source={{ uri: product.thumbnail.url }}
                resizeMode="cover"
                style={s.fillImage}
              />
            ) : (
              <View style={[s.fillImage, s.imagePlaceholder]}>
                <Icon name="leaf-outline" size={28} />
              </View>
            )}
            <Text style={s.imageBadge}>☆ OCOP {product.ocopStarRating}★</Text>
          </View>
          <Text ellipsizeMode="tail" numberOfLines={2} style={s.productName}>
            {product.name}
          </Text>
          <View style={s.between}>
            <View style={s.location}>
              <Icon name="location-outline" size={12} />
              <Text ellipsizeMode="tail" numberOfLines={1} style={s.smallMuted}>
                {product.origin?.provinceName ?? product.vendor.displayName}
              </Text>
            </View>
            {product.ratingAverage !== null ? (
              <Text style={s.rating}>★ {product.ratingAverage.toFixed(1)}</Text>
            ) : null}
          </View>
          <View style={s.between}>
            <Text style={s.price}>{formatMoney(product.priceMinor)}</Text>
            <Text style={s.tinyMuted}>Đã bán {formatSold(product.soldCount)}</Text>
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Thêm ${product.name} vào giỏ`}
          onPress={onAdd}
          style={s.addButton}
        >
          <Icon name="cart-outline" size={16} />
          <Text style={s.addText}>Thêm vào giỏ</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function VendorDetailScreen({
  vendorId,
  initialTab = 'storefront',
  initialCollectionId,
}: {
  vendorId: string;
  initialTab?: VendorTab;
  initialCollectionId?: string;
}) {
  const { cardWidth, columns, isCompact, fontScale } = useResponsiveLayout(12);
  const productList = useRef<FlatList<Product>>(null);
  const collectionList = useRef<FlatList<PublicVendorCollection>>(null);

  const [vendor, setVendor] = useState<PublicVendorSummary | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [collections, setCollections] = useState<PublicVendorCollection[]>([]);
  const [vouchers, setVouchers] = useState<PublicVendorVoucher[]>([]);
  const [story, setStory] = useState<PublicVendorStory | null>(null);
  const [isLoading, setIsLoading] = useState(Boolean(vendorId));
  const [error, setError] = useState<string>();
  const [revision, setRevision] = useState(0);

  const [tab, setTab] = useState<VendorTab>(initialCollectionId ? 'collections' : initialTab);
  const [collection, setCollection] = useState<PublicVendorCollection | null>(null);
  const [isFollowing, setIsFollowing] = useState(false);
  const [savedCoupons, setSavedCoupons] = useState<string[]>([]);
  const [isFiveStarOnly, setIsFiveStarOnly] = useState(false);
  const [sort, setSort] = useState<SortKey>('popular');
  const [query, setQuery] = useState('');

  const retryLoad = useCallback(() => {
    setIsLoading(true);
    setError(undefined);
    setRevision((prev) => prev + 1);
  }, []);

  useEffect(() => {
    if (!vendorId) return;
    let isActive = true;
    void Promise.all([
      getPublicVendorDetail(vendorId),
      getPublicVendorProducts(vendorId).catch(() => [] as Product[]),
      getPublicVendorCollections(vendorId).catch(() => [] as PublicVendorCollection[]),
      getPublicVendorVouchers(vendorId).catch(() => [] as PublicVendorVoucher[]),
      getPublicVendorStory(vendorId).catch(() => null),
    ])
      .then(([vendorRes, productsRes, collectionsRes, vouchersRes, storyRes]) => {
        if (!isActive) return;
        setVendor(vendorRes);
        setProducts(productsRes);
        setCollections(collectionsRes);
        setVouchers(vouchersRes);
        setStory(storyRes);
        setError(undefined);
        if (initialCollectionId) {
          const matched = collectionsRes.find(
            (item) => item.id === initialCollectionId || item.slug === initialCollectionId,
          );
          if (matched) setCollection(matched);
        }
      })
      .catch((reason: unknown) => {
        if (!isActive) return;
        setVendor(null);
        setProducts([]);
        setCollections([]);
        setVouchers([]);
        setStory(null);
        setError(reason instanceof Error ? reason.message : 'Không thể tải thông tin gian hàng.');
      })
      .finally(() => {
        if (isActive) setIsLoading(false);
      });

    return () => {
      isActive = false;
    };
  }, [initialCollectionId, revision, vendorId]);

  const filteredProducts = useMemo(() => {
    const normalizedQuery = normalize(query.trim());
    const baseList = collection ? collection.previewProducts : products;
    const filtered = baseList.filter(
      (product) =>
        (!isFiveStarOnly || product.ocopStarRating === 5) &&
        (!normalizedQuery || normalize(product.name).includes(normalizedQuery)),
    );
    return [...filtered].sort((left, right) => {
      if (sort === 'sold') return right.soldCount - left.soldCount;
      if (sort === 'priceAsc') return left.priceMinor - right.priceMinor;
      if (sort === 'priceDesc') return right.priceMinor - left.priceMinor;
      return (right.ratingAverage ?? 0) - (left.ratingAverage ?? 0);
    });
  }, [collection, isFiveStarOnly, products, query, sort]);

  const selectTab = (next: VendorTab) => {
    productList.current?.scrollToOffset({ offset: 0, animated: false });
    collectionList.current?.scrollToOffset({ offset: 0, animated: false });
    setTab(next);
    setCollection(null);
  };

  const goBack = () => {
    if (collection) {
      setCollection(null);
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const resetFilters = () => {
    setIsFiveStarOnly(false);
    setQuery('');
    setSort('popular');
  };

  if (isLoading) {
    return (
      <SafeAreaView edges={['top', 'left', 'right']} style={s.screen} testID={`vendor-${vendorId}`}>
        <View style={s.topBar}>
          <Pressable accessibilityRole="button" onPress={goBack} style={s.iconButton}>
            <Icon name="arrow-back" color={COLORS.text} size={23} />
          </Pressable>
          <Text style={s.heading}>Chi tiết gian hàng</Text>
        </View>
        <View style={s.empty}>
          <ApiFeedback loading={true} onRetry={retryLoad} />
        </View>
      </SafeAreaView>
    );
  }

  if (error || !vendor) {
    return (
      <SafeAreaView edges={['top', 'left', 'right']} style={s.screen} testID={`vendor-${vendorId}`}>
        <View style={s.topBar}>
          <Pressable accessibilityRole="button" onPress={goBack} style={s.iconButton}>
            <Icon name="arrow-back" color={COLORS.text} size={23} />
          </Pressable>
          <Text style={s.heading}>Chi tiết gian hàng</Text>
        </View>
        <View style={s.empty}>
          <Icon name="storefront-outline" size={40} />
          <Text style={s.heading}>Chưa có dữ liệu gian hàng</Text>
          <Text style={s.description}>
            {error ?? 'Gian hàng này hiện chưa có dữ liệu hoặc không tồn tại.'}
          </Text>
          <View style={s.inline}>
            <Action title="Thử lại" isPrimary onPress={retryLoad} />
            <Action title="Quay lại" onPress={goBack} />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const identityHeader = (
    <View style={s.header}>
      <View style={s.identity}>
        <View style={[s.avatar, isCompact && s.compactAvatar]}>
          {vendor.logoUrl ? (
            <Image source={{ uri: vendor.logoUrl }} resizeMode="cover" style={s.fillImage} />
          ) : (
            <Text maxFontSizeMultiplier={1.2} style={s.avatarText}>
              {getInitials(vendor.displayName)}
            </Text>
          )}
        </View>
        <View style={s.identityText}>
          <Text style={s.vendorName}>{vendor.displayName}</Text>
          {vendor.provinceName ? <Text style={s.online}>● {vendor.provinceName}</Text> : null}
          {!collection ? (
            <View style={[s.identityActions, fontScale > 1.4 && s.stackedActions]}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: isFollowing }}
                onPress={() => {
                  setIsFollowing((value) => !value);
                }}
                style={[s.followButton, fontScale > 1.4 && s.stackedActionButton]}
              >
                <Text style={s.followText}>{isFollowing ? '✓ Đang theo dõi' : '+ Theo dõi'}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  router.push({
                    pathname: '/chat/[vendorId]',
                    params: {
                      vendorId: vendor.id,
                      vendorSlug: vendor.slug,
                      vendorName: vendor.displayName,
                    },
                  });
                }}
                style={[s.chatButton, fontScale > 1.4 && s.stackedActionButton]}
              >
                <Text numberOfLines={1} ellipsizeMode="tail" style={s.chatText}>
                  Chat ngay
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </View>
      {!collection ? (
        <View style={s.stats}>
          <View style={s.statsRow}>
            <Text style={s.stat}>
              Sản Phẩm: <Text style={s.statValue}>{vendor.publishedProductCount}</Text>
            </Text>
            <Text style={s.stat}>
              Theo dõi: <Text style={s.statValue}>{vendor.followerCount}</Text>
            </Text>
          </View>
          <View style={s.statsRow}>
            <Text style={s.stat}>
              Đánh Giá:{' '}
              <Text style={s.statValue}>
                {vendor.ratingAverage !== null
                  ? `${vendor.ratingAverage.toFixed(1)} (${String(vendor.ratingCount)} đánh giá)`
                  : 'Chưa có đánh giá'}
              </Text>
            </Text>
            {vendor.chatResponseRate !== null ? (
              <Text style={s.stat}>
                Phản hồi chat: <Text style={s.statValue}>{vendor.chatResponseRate}%</Text>
              </Text>
            ) : null}
          </View>
        </View>
      ) : null}
      <View accessibilityRole="tablist" style={s.tabs}>
        {TABS.map((item) => (
          <Pressable
            key={item.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === item.id }}
            onPress={() => {
              selectTab(item.id);
            }}
            style={[s.tab, tab === item.id && s.selectedTab]}
          >
            <Text style={[s.tabText, tab === item.id && s.greenText]}>{item.title}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );

  const productHeader = (
    <View>
      {identityHeader}
      {tab === 'storefront' && vouchers.length > 0 ? (
        <View style={s.couponSection}>
          <View style={s.horizontalPadding}>
            <SectionTitle title="Ưu đãi độc quyền" caption={`${String(vouchers.length)} ưu đãi`} />
          </View>
          <FlatList
            horizontal
            showsHorizontalScrollIndicator={false}
            data={vouchers}
            keyExtractor={(item) => item.id}
            contentContainerStyle={s.couponList}
            renderItem={({ item }) => {
              const isSaved = savedCoupons.includes(item.id);
              return (
                <View style={s.coupon}>
                  <View style={s.couponText}>
                    <Text style={s.couponTitle}>{item.title}</Text>
                    <Text style={s.smallMuted}>{item.description}</Text>
                    {item.expiresAt ? (
                      <Text style={s.smallMuted}>HSD: {item.expiresAt}</Text>
                    ) : null}
                  </View>
                  <View style={s.couponEnd}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        setSavedCoupons((previous) =>
                          isSaved
                            ? previous.filter((id) => id !== item.id)
                            : [...previous, item.id],
                        );
                      }}
                      style={[s.saveCoupon, isSaved && s.savedCoupon]}
                    >
                      <Text style={[s.followText, isSaved && s.greenText]}>
                        {isSaved ? 'Đã lưu' : 'Lưu'}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              );
            }}
          />
        </View>
      ) : null}

      <View style={s.horizontalPadding}>
        <View style={s.searchBox}>
          <Icon name="search-outline" size={18} color={COLORS.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Tìm sản phẩm trong gian hàng..."
            placeholderTextColor={COLORS.textMuted}
            style={s.searchInput}
          />
        </View>

        <SectionTitle
          title={tab === 'products' ? 'Tất cả sản phẩm' : 'Sản phẩm nổi bật'}
          caption={`${String(filteredProducts.length)} sản phẩm`}
        />

        <View style={s.sortSection}>
          <View style={s.sortRow}>
            {SORTS.map((item) => {
              const isSelected =
                item.id === sort || (item.id === 'priceAsc' && sort === 'priceDesc');
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => {
                    setSort(item.id === 'priceAsc' && sort === 'priceAsc' ? 'priceDesc' : item.id);
                  }}
                  style={[s.sortChip, isSelected && s.primaryAction]}
                >
                  <Text style={[s.sortLabel, isSelected && s.whiteText]}>
                    {item.id === 'priceAsc' && sort === 'priceDesc' ? 'Giá ↓' : item.title}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </View>
  );

  const storefrontFooter = (
    <View style={s.footerSection}>
      {story ? (
        <View style={s.storyCard}>
          {story.coverUrl ? (
            <View style={s.storyImage}>
              <Image source={{ uri: story.coverUrl }} resizeMode="cover" style={s.fillImage} />
            </View>
          ) : null}
          <View style={s.storyBody}>
            <Text style={s.smallMuted}>
              {story.provinceName || vendor.provinceName} • {vendor.displayName}
            </Text>
            <Text style={s.storyTitle}>{story.title || 'Câu chuyện nhà vườn'}</Text>
            <Text style={s.description}>{story.excerpt || story.content}</Text>
          </View>
        </View>
      ) : null}
      {vendor.description ? <Text style={s.description}>{vendor.description}</Text> : null}
    </View>
  );

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={s.screen} testID={`vendor-${vendorId}`}>
      <View style={s.topBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={collection ? 'Về bộ sưu tập' : 'Quay lại'}
          onPress={goBack}
          style={s.iconButton}
        >
          <Icon name="arrow-back" color={COLORS.text} size={23} />
        </Pressable>
        <Text ellipsizeMode="tail" numberOfLines={1} style={[s.heading, s.flex]}>
          {vendor.displayName}
        </Text>
      </View>

      {tab === 'collections' && !collection ? (
        <FlatList
          ref={collectionList}
          key="collections"
          style={s.list}
          data={collections}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <>
              {identityHeader}
              <View style={s.collectionListHeading}>
                <SectionTitle
                  title="Bộ sưu tập"
                  caption={`${String(collections.length)} bộ sưu tập`}
                />
              </View>
            </>
          }
          ListEmptyComponent={
            <View style={s.empty}>
              <Icon name="albums-outline" size={40} />
              <Text style={s.heading}>Chưa có dữ liệu bộ sưu tập</Text>
              <Text style={s.description}>Gian hàng hiện chưa tạo bộ sưu tập sản phẩm nào.</Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={s.collectionListItem}>
              <CollectionCard
                collection={item}
                onPress={() => {
                  setCollection(item);
                }}
              />
            </View>
          )}
        />
      ) : (
        <FlatList
          ref={productList}
          key={`products-${tab}-${collection?.id ?? 'all'}-${String(columns)}`}
          style={s.list}
          data={filteredProducts}
          numColumns={columns}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          columnWrapperStyle={columns > 1 ? s.gridRow : undefined}
          ListHeaderComponent={productHeader}
          renderItem={({ item }) => (
            <View style={columns === 1 ? s.singleProduct : undefined}>
              <VendorProductCard
                product={item}
                width={cardWidth}
                onPress={() => {
                  router.push({ pathname: '/product/[id]', params: { id: item.slug || item.id } });
                }}
                onAdd={() => {
                  const variantId = item.defaultVariantId || item.id;
                  void useCartStore
                    .getState()
                    .addItem({
                      variantId,
                      quantity: 1,
                      buyNow: false,
                      productFallback: {
                        id: variantId,
                        variantId,
                        name: item.name,
                        variant: 'Tiêu chuẩn',
                        priceMinor: item.priceMinor,
                        oldPriceMinor: item.originalPriceMinor,
                        thumbnailUrl: item.thumbnail?.url ?? null,
                        vendorName: item.vendor.displayName,
                      },
                    })
                    .catch(() => undefined);
                }}
              />
            </View>
          )}
          ListEmptyComponent={
            <View style={s.empty}>
              <Icon name="leaf-outline" size={40} />
              <Text style={s.heading}>Chưa có dữ liệu sản phẩm</Text>
              <Text style={s.description}>
                {query || isFiveStarOnly
                  ? 'Không tìm thấy sản phẩm phù hợp với bộ lọc.'
                  : 'Gian hàng hiện chưa có sản phẩm nào được đăng bán.'}
              </Text>
              {query || isFiveStarOnly ? (
                <Action title="Xóa bộ lọc" onPress={resetFilters} />
              ) : null}
            </View>
          }
          ListFooterComponent={tab === 'storefront' ? storefrontFooter : undefined}
        />
      )}

      <BottomNavigation
        activeTab="home"
        onTabChange={(nextTab: TabKey) => {
          if (nextTab === 'home') router.navigate('/');
          else if (nextTab === 'catalog') router.push('/search');
          else if (nextTab === 'cart') router.push('/cart');
          else router.push('/profile');
        }}
      />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.surface },
  flex: { flex: 1, minWidth: 0 },
  list: { flex: 1, backgroundColor: COLORS.background },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
    minHeight: 60,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
  },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  header: { backgroundColor: COLORS.surface },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, paddingBottom: 20 },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: COLORS.textBody,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarText: { color: COLORS.surface, fontSize: 22, fontWeight: '700' },
  compactAvatar: { width: 64, height: 64, borderRadius: 32 },
  identityText: { flex: 1, minWidth: 0, gap: 8 },
  identityActions: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  stackedActions: { flexDirection: 'column' },
  stackedActionButton: { flex: 0, alignSelf: 'stretch' },
  vendorName: { fontSize: 20, lineHeight: 26, fontWeight: '700', color: COLORS.text },
  online: { color: COLORS.primary, fontSize: 14, lineHeight: 20 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  followButton: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    paddingVertical: 10,
    backgroundColor: COLORS.primary,
    minHeight: 40,
    borderRadius: 8,
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  followText: {
    color: COLORS.surface,
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
    flexShrink: 1,
  },
  chatButton: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    paddingVertical: 10,
    minHeight: 40,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    justifyContent: 'center',
  },
  chatText: { color: COLORS.text, fontSize: 13, fontWeight: '600', textAlign: 'center' },
  stats: { paddingHorizontal: 16, paddingBottom: 16, gap: 10 },
  statsRow: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, color: COLORS.textBody, fontSize: 12, lineHeight: 19 },
  statValue: { color: COLORS.primary, fontWeight: '700' },
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderColor: COLORS.divider },
  tab: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 4,
    paddingVertical: 15,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    alignItems: 'center',
  },
  selectedTab: { backgroundColor: COLORS.mintContainer, borderBottomColor: COLORS.primary },
  tabText: { color: COLORS.textMuted, fontSize: 13, fontWeight: '700', textAlign: 'center' },
  greenText: { color: COLORS.primary },
  whiteText: { color: COLORS.surface },
  horizontalPadding: { paddingHorizontal: 16 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginVertical: 14,
    paddingHorizontal: 12,
    minHeight: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  searchInput: {
    flex: 1,
    color: COLORS.text,
    fontSize: 14,
    paddingVertical: 8,
  },
  sectionTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 14,
  },
  heading: { fontSize: 18, lineHeight: 25, fontWeight: '700', color: COLORS.text, flexShrink: 1 },
  link: { color: COLORS.primary, fontSize: 12, lineHeight: 18, fontWeight: '700', flexShrink: 1 },
  smallMuted: { color: COLORS.textMuted, fontSize: 12, lineHeight: 18 },
  tinyMuted: { color: COLORS.textMuted, fontSize: 10, lineHeight: 15 },
  between: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  couponSection: { paddingTop: 22, paddingBottom: 10 },
  couponList: { paddingHorizontal: 16, gap: 12, paddingBottom: 6 },
  coupon: {
    flexDirection: 'row',
    width: 266,
    minHeight: 104,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  couponText: { flex: 1, padding: 15, justifyContent: 'center', gap: 3 },
  couponTitle: { color: COLORS.primary, fontSize: 18, fontWeight: '700' },
  couponEnd: {
    width: 88,
    borderLeftWidth: 4,
    borderColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveCoupon: {
    paddingHorizontal: 15,
    minHeight: 38,
    borderRadius: 6,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
  },
  savedCoupon: { backgroundColor: COLORS.primaryLight },
  action: {
    minHeight: 42,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    borderRadius: 8,
  },
  actionText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
    flexShrink: 1,
    textAlign: 'center',
  },
  primaryAction: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  sortSection: { gap: 8, paddingBottom: 14 },
  sortRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  sortChip: {
    flex: 1,
    minWidth: 64,
    padding: 6,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 36,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 6,
    backgroundColor: COLORS.surface,
  },
  sortLabel: { color: COLORS.textBody, fontSize: 12, textAlign: 'center' },
  singleProduct: { marginHorizontal: 16, marginBottom: 16 },
  gridRow: { gap: 12, paddingHorizontal: 16, paddingBottom: 16, alignItems: 'flex-start' },
  productCard: { backgroundColor: COLORS.surface, borderRadius: 12, padding: 7, gap: 6 },
  productMain: { gap: 6 },
  productImageFrame: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: COLORS.mintContainer,
  },
  imagePlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.mintContainer,
  },
  fillImage: { width: '100%', height: '100%' },
  productName: {
    color: COLORS.textBody,
    fontSize: 14,
    lineHeight: 19,
    minHeight: 38,
    marginTop: 8,
  },
  location: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, gap: 2 },
  rating: { color: COLORS.goldStar, fontSize: 11, fontWeight: '700' },
  price: { color: COLORS.flashSaleOrange, fontWeight: '700', fontSize: 15, lineHeight: 22 },
  addButton: {
    backgroundColor: COLORS.mintContainer,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 4,
    borderRadius: 7,
    marginTop: 3,
  },
  addText: { color: COLORS.primary, fontSize: 12, fontWeight: '700' },
  imageBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    color: COLORS.textLight,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 5,
    borderRadius: 4,
    fontSize: 10,
    fontWeight: '700',
  },
  footerSection: { padding: 16, paddingTop: 6, gap: 14 },
  storyCard: { borderRadius: 12, overflow: 'hidden', backgroundColor: COLORS.surface },
  storyImage: { width: '100%', aspectRatio: 1.85, overflow: 'hidden' },
  storyBody: { padding: 20, gap: 8 },
  storyTitle: {
    color: COLORS.text,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700',
  },
  description: {
    color: COLORS.textMuted,
    fontSize: 14,
    lineHeight: 22,
    textAlign: 'center',
  },
  collectionCard: {
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    backgroundColor: COLORS.surface,
  },
  collectionCover: { width: '100%', aspectRatio: 2.45, borderRadius: 10, overflow: 'hidden' },
  largeCover: { aspectRatio: 1.65 },
  shade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.primaryDark,
    opacity: 0.4,
  },
  collectionCaption: {
    flexWrap: 'wrap',
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  collectionName: {
    flex: 1,
    color: COLORS.surface,
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 22,
  },
  countBadge: {
    borderRadius: 20,
    backgroundColor: COLORS.primary,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  countText: { color: COLORS.surface, fontSize: 11, fontWeight: '600' },
  previews: { padding: 2, paddingTop: 12, gap: 8 },
  previewLabel: { color: COLORS.textMuted, fontSize: 11, fontWeight: '600' },
  previewCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  collectionListHeading: { paddingHorizontal: 16, paddingTop: 20 },
  collectionListItem: { paddingHorizontal: 16, marginBottom: 16 },
  empty: { alignItems: 'center', padding: 28, gap: 12 },
});
