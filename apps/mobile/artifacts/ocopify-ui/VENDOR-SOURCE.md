# Vendor Detail — mã nguồn đầy đủ

Workspace đang chạy: `/Users/klynh/Developer/OCOPify/mobile`.

## Copy một file

Toàn bộ nội dung `vendor-detail.tsx.txt` có thể copy đè vào `src/app/vendor/[id].tsx`. Bản này gộp fixture, component, styles và route, không cần import feature hoặc token của dự án. Cần các package Expo/React Native hiện đã có trong package.json và ảnh local bên dưới. Không cài thêm thư viện.

Trong workspace, bản đang chạy được chia thành route, feature và mock để dễ bảo trì. Không cần copy nếu dùng ngay workspace này.

## Mở màn hình

```tsx
import { router } from 'expo-router';
router.push('/vendor/htx-buoi-chung');
```

- Gian hàng: `/vendor/htx-buoi-chung`
- Tất cả sản phẩm: `/vendor/htx-buoi-chung?tab=products`
- Bộ sưu tập: `/vendor/htx-buoi-chung?tab=collections`
- Chi tiết bộ sưu tập: `/vendor/htx-buoi-chung?collection=tra-thao-duoc`

Dữ liệu là fixture dùng chung cho bản xem thử; id route chưa truy vấn API và chưa đại diện dữ liệu của từng HTX thật. Theo dõi, lưu ưu đãi và giỏ hàng chỉ tồn tại trong phiên màn hình. Chat/QR thông báo chưa kết nối. Chạm sản phẩm điều hướng thẳng sang màn Chi tiết sản phẩm (`/product/[id]`).

## Assets đã có

- `assets/images/figma/logo_header.png`
- `assets/images/figma/product_honey.png`
- `assets/images/figma/mini_thumb_1.png`
- `assets/images/figma/mini_thumb_3.png`
- `assets/images/figma/hero_tea_harvest.png`

Ảnh bộ sưu tập dùng lại ảnh local nên không giống tuyệt đối ảnh thiết kế. Ưu tiên header avatar theo ảnh, cover nằm ở câu chuyện và bộ sưu tập. Ảnh nằm trong khung aspectRatio với Image có width và height 100%, tránh kích thước ảnh gốc kéo giãn layout.

## Toàn bộ file copy trực tiếp

Bản responsive: hook tính chiều rộng đã được gộp ngay trong file.

```tsx
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import type { ImageSourcePropType } from 'react-native';

const COLORS = {
  // Brand Colors (Figma Dev Mode exact)
  primary: '#1E6915',
  primaryDark: '#151E19',
  primaryLight: '#EAF7E8',
  mintBanner: '#DAE6DC',
  mintContainer: '#F3FAF6',

  // Neutrals & Surfaces
  background: '#F7F9F6',
  surface: '#FFFFFF',
  border: '#E1EBE2',
  divider: '#E3E9E5',
  text: '#151E19',
  textPrimary: '#151E19',
  textBody: '#3E4942',
  textMuted: '#66736B',
  textLight: '#78909C',

  // Seasonal & Flash Sale Palette
  flashSaleBg: '#FFF5ED',
  flashSaleOrange: '#CD4700',
  flashSaleTrack: '#F2D4BF',
  flashSaleDark: '#A43700',

  // 5-Star National OCOP Gold Palette
  goldBg: '#FFF8E1',
  goldStar: '#FFB300',
  goldBorder: '#EBC09F',

  // Badges
  badgeOcop4Bg: '#EAF7E8',

  // System
  accent: '#FF8F00',
  error: '#DC2626',
} as const;

// All dimensions are React Native logical pixels (points), not physical pixels.
function getResponsiveLayout(windowWidth: number, fontScale = 1, leftInset = 0, rightInset = 0, gap = 8) {
  const viewportWidth = Math.max(1, windowWidth - leftInset - rightInset);
  const contentWidth = Math.max(1, viewportWidth - 32);
  const minimumCardWidth = 136 * Math.max(1, fontScale);
  const columns = contentWidth >= minimumCardWidth * 2 + gap ? 2 : 1;
  const cardWidth = (contentWidth - gap * (columns - 1)) / columns;
  return {
    viewportWidth,
    contentWidth,
    columns,
    cardWidth,
    isCompact: viewportWidth < 375 || fontScale > 1.3,
    horizontalCardWidth: Math.min(contentWidth, Math.max(156 * Math.max(1, fontScale), Math.min(220, cardWidth))),
  };
}

function useResponsiveLayout(gap = 8) {
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return {
    ...getResponsiveLayout(width, fontScale, insets.left, insets.right, gap),
    fontScale,
    height,
    insets,
  };
}

// UI fixtures only. These are not API response models or live commercial claims.
const VENDOR_IMAGES = {
  logo: require('../../../assets/images/figma/logo_header.png'),
  honey: require('../../../assets/images/figma/product_honey.png'),
  tea: require('../../../assets/images/figma/mini_thumb_1.png'),
  gift: require('../../../assets/images/figma/mini_thumb_3.png'),
  harvest: require('../../../assets/images/figma/hero_tea_harvest.png'),
} satisfies Record<string, ImageSourcePropType>;

type VendorProduct = {
  id: string;
  name: string;
  image: ImageSourcePropType;
  price: number;
  province: string;
  rating: number;
  ocopStars: number;
  sold: number;
  category: string;
  addedOrder: number;
};

const PRODUCT_SEEDS = [
  {
    name: 'Mật ong hoa rừng Tam Đảo 500ml',
    image: VENDOR_IMAGES.honey,
    price: 176000,
    province: 'Đắk Lắk',
    category: 'Mật ong',
    ocopStars: 4,
  },
  {
    name: 'Mật ong nguyên chất 500ml',
    image: VENDOR_IMAGES.honey,
    price: 189000,
    province: 'Sơn La',
    category: 'Mật ong',
    ocopStars: 4,
  },
  {
    name: 'Trà Shan Tuyết cổ thụ 100g',
    image: VENDOR_IMAGES.tea,
    price: 155000,
    province: 'Yên Bái',
    category: 'Trà & Thảo Dược',
    ocopStars: 5,
  },
  {
    name: 'Trà xanh thượng hạng 200g',
    image: VENDOR_IMAGES.tea,
    price: 289000,
    province: 'Sơn La',
    category: 'Trà & Thảo Dược',
    ocopStars: 5,
  },
  {
    name: 'Hộp quà trà Shan Tuyết 500g',
    image: VENDOR_IMAGES.gift,
    price: 680000,
    province: 'Yên Bái',
    category: 'Quà tặng',
    ocopStars: 5,
  },
];

const VENDOR_PRODUCTS: VendorProduct[] = Array.from({ length: 15 }, (_, index) => {
  const seed = PRODUCT_SEEDS[index % PRODUCT_SEEDS.length] ?? PRODUCT_SEEDS[0];
  if (!seed) throw new Error('Vendor product fixtures must contain at least one product.');
  return {
    ...seed,
    id: `vendor-demo-product-${index + 1}`,
    price: seed.price + Math.floor(index / PRODUCT_SEEDS.length) * 10000,
    rating: index % 4 === 3 ? 4.8 : 4.9,
    sold: index < 2 ? 1200 : 960 - index * 31,
    addedOrder: index,
  };
});

type VendorCollection = {
  id: string;
  name: string;
  image: ImageSourcePropType;
  description: string;
  productIds: string[];
};

const VENDOR_COLLECTIONS: VendorCollection[] = [
  {
    id: 'tra-thao-duoc',
    name: 'Trà & Thảo Dược Cao Cấp',
    image: VENDOR_IMAGES.harvest,
    description:
      'Tuyển chọn những loại trà và thảo dược quý hiếm từ vùng cao Sơn La, được thu hái và chế biến thủ công theo phương pháp truyền thống nhằm giữ trọn vẹn hương vị thiên nhiên đặc trưng nguyên bản nhất.',
    productIds: VENDOR_PRODUCTS.filter((product) => product.category === 'Trà & Thảo Dược').map(
      (product) => product.id,
    ),
  },
  {
    id: 'mat-ong',
    name: 'Mật Ong Nguyên Chất',
    image: VENDOR_IMAGES.honey,
    description:
      'Vị ngọt dịu từ những mùa hoa rừng. Khám phá bộ sưu tập mật ong được tuyển chọn từ các hộ nông dân đồng hành cùng hợp tác xã.',
    productIds: VENDOR_PRODUCTS.filter((product) => product.category === 'Mật ong')
      .slice(0, 3)
      .map((product) => product.id),
  },
  {
    id: 'qua-tang',
    name: 'Quà Tặng Từ Miền Xanh',
    image: VENDOR_IMAGES.gift,
    description: 'Những món quà mộc mạc, chỉn chu từ đặc sản địa phương dành tặng người thân và đối tác.',
    productIds: VENDOR_PRODUCTS.filter((product) => product.category === 'Quà tặng').map((product) => product.id),
  },
  {
    id: 'dac-san',
    name: 'Đặc Sản Vùng Cao',
    image: VENDOR_IMAGES.harvest,
    description: 'Hương vị núi rừng và câu chuyện của những người nông dân chăm chút từng mùa vụ.',
    productIds: VENDOR_PRODUCTS.slice(3, 8).map((product) => product.id),
  },
  {
    id: 'tra-co-thu',
    name: 'Tinh Hoa Trà Cổ Thụ',
    image: VENDOR_IMAGES.tea,
    description: 'Lá trà được hái bằng tay, sao thủ công, mang theo hương vị thanh khiết của vùng núi phía Bắc.',
    productIds: VENDOR_PRODUCTS.filter((product) => product.category === 'Trà & Thảo Dược')
      .slice(0, 3)
      .map((product) => product.id),
  },
  {
    id: 'yeu-thich',
    name: 'Được Yêu Thích Nhất',
    image: VENDOR_IMAGES.gift,
    description: 'Những sản phẩm được khách hàng yêu thích, cùng bạn mang đặc sản địa phương vào cuộc sống mỗi ngày.',
    productIds: VENDOR_PRODUCTS.slice(0, 6).map((product) => product.id),
  },
];

const VENDOR_DEMO = {
  id: 'htx-buoi-chung',
  name: 'HTX Bưởi Chùng',
  initials: 'HTX',
  province: 'Sơn La',
  rating: 4.9,
  reviewCount: 320,
  followers: 1400,
  responseRate: 95,
  story: 'Kết nối người tiêu dùng với các hộ đồng bào người Mông tại Sơn La.',
  description:
    'Thu hái, sơ chế và đóng gói tại vườn, đảm bảo chất lượng OCOP và nguồn gốc minh bạch. Từ trà Shan Tuyết cổ thụ đến mật ong hoa rừng, chất lượng được kiểm soát từ thu hoạch đến đóng gói, hướng đến chuỗi nông sản sạch, công bằng và minh bạch trên toàn quốc.',
  metrics: [
    { value: '300+', label: 'Hộ nông dân' },
    { value: '320', label: 'Sản phẩm đã bán' },
    { value: '100%', label: 'Chứng nhận OCOP' },
  ],
};

const VENDOR_COUPONS = [
  { id: 'welcome', title: 'Giảm 15%', minimum: 'Đơn tối thiểu 300k' },
  { id: 'tea', title: 'Giảm 10%', minimum: 'Đơn tối thiểu 200k' },
  { id: 'gift', title: 'Giảm 50k', minimum: 'Đơn tối thiểu 500k' },
  { id: 'honey', title: 'Giảm 20k', minimum: 'Đơn tối thiểu 150k' },
  { id: 'loyal', title: 'Giảm 12%', minimum: 'Đơn tối thiểu 400k' },
];

type VendorTab = 'storefront' | 'products' | 'collections';
type SortKey = 'popular' | 'newest' | 'sold' | 'priceAsc' | 'priceDesc';
type Panel = 'filters' | 'cart' | 'story' | 'search' | null;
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
const CATEGORIES = ['Tất cả', 'Trà & Thảo Dược', 'Mật ong', 'Quà tặng'];
const formatMoney = (value: number) => `${value.toLocaleString('vi-VN')}đ`;
const formatSold = (value: number) => (value >= 1000 ? `${(value / 1000).toFixed(1)}k` : `${value}`);
const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();

function Icon({ name, size = 20, color = COLORS.primary }: { name: IconName; size?: number; color?: string }) {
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
    <Pressable accessibilityRole="button" onPress={onPress} style={[s.action, isPrimary && s.primaryAction]}>
      {icon ? <Icon name={icon} size={16} color={isPrimary ? COLORS.surface : COLORS.primary} /> : null}
      <Text style={[s.actionText, isPrimary && s.whiteText]}>{title}</Text>
    </Pressable>
  );
}

function SectionTitle({ title, caption, onPress }: { title: string; caption?: string; onPress?: () => void }) {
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
  collection: VendorCollection;
  onPress: () => void;
  isLarge?: boolean;
}) {
  const { fontScale } = useWindowDimensions();
  const products = VENDOR_PRODUCTS.filter((product) => collection.productIds.includes(product.id));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Mở ${collection.name}`}
      onPress={onPress}
      style={s.collectionCard}
    >
      <View style={[s.collectionCover, isLarge && s.largeCover, { minHeight: 110 * fontScale }]}>
        <Image source={collection.image} resizeMode="cover" style={s.fillImage} />
        <View style={s.shade} />
        <View style={s.collectionCaption}>
          <Text style={s.collectionName}>{collection.name}</Text>
          <View style={s.countBadge}>
            <Text style={s.countText}>{products.length} sản phẩm</Text>
          </View>
        </View>
      </View>
      <View style={s.previews}>
        <Text style={s.previewLabel}>XEM NHANH SẢN PHẨM NỔI BẬT</Text>
        <View style={s.inline}>
          {products.slice(0, 3).map((product) => (
            <View key={product.id} style={s.previewCircle}>
              <Image source={product.image} resizeMode="cover" style={s.fillImage} />
            </View>
          ))}
          {products.length > 3 ? (
            <View style={s.previewCircle}>
              <Text style={s.link}>+{products.length - 3}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

function ProductCard({
  product,
  width,
  isCollection,
  onPress,
  onAdd,
}: {
  product: VendorProduct;
  width: number;
  isCollection: boolean;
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
            <Image source={product.image} resizeMode="cover" style={s.fillImage} />
            {isCollection ? <Text style={s.imageBadge}>☆ OCOP {product.ocopStars}★</Text> : null}
          </View>
          <Text numberOfLines={2} style={s.productName}>
            {product.name}
          </Text>
          <View style={s.between}>
            <View style={s.location}>
              <Icon name="location-outline" size={12} />
              <Text numberOfLines={1} style={s.smallMuted}>
                {product.province}
              </Text>
            </View>
            <Text style={s.rating}>★ {product.rating}</Text>
          </View>
          <View style={s.between}>
            <Text style={s.price}>{formatMoney(product.price)}</Text>
            {isCollection ? <Text style={s.tinyMuted}>Đã bán {formatSold(product.sold)}</Text> : null}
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
      {!isCollection ? (
        <View style={s.productMeta}>
          <Text style={s.ocopBadge}>☆ OCOP {product.ocopStars}★</Text>
          <Text style={s.tinyMuted}>Đã bán {formatSold(product.sold)}</Text>
        </View>
      ) : null}
    </View>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={s.modalRoot} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Đóng cửa sổ"
          onPress={onClose}
          style={s.modalBackdrop}
        />
        <View
          accessibilityViewIsModal
          style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 16), maxHeight: '85%' }]}
        >
          <View style={s.between}>
            <Text style={s.heading}>{title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Đóng" onPress={onClose} style={s.iconButton}>
              <Icon name="close" />
            </Pressable>
          </View>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function VendorDetailScreen({
  vendorId,
  initialTab = 'storefront',
  initialCollectionId,
}: {
  vendorId: string;
  initialTab?: VendorTab;
  initialCollectionId?: string;
}) {
  const { viewportWidth: width, insets, cardWidth, columns, isCompact, fontScale } = useResponsiveLayout(12);
  const productList = useRef<FlatList<VendorProduct>>(null);
  const collectionList = useRef<FlatList<VendorCollection>>(null);
  const initialCollection = VENDOR_COLLECTIONS.find((item) => item.id === initialCollectionId) ?? null;
  const [tab, setTab] = useState<VendorTab>(initialCollection ? 'collections' : initialTab);
  const [collection, setCollection] = useState<VendorCollection | null>(initialCollection);
  const [isFollowing, setIsFollowing] = useState(false);
  const [savedCoupons, setSavedCoupons] = useState<string[]>([]);
  const [category, setCategory] = useState('Tất cả');
  const [isFiveStarOnly, setIsFiveStarOnly] = useState(false);
  const [sort, setSort] = useState<SortKey>('popular');
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(12);
  const [panel, setPanel] = useState<Panel>(null);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [notice, setNotice] = useState('');
  const cartCount = Object.values(cart).reduce((total, quantity) => total + quantity, 0);
  const cartProducts = VENDOR_PRODUCTS.filter((product) => (cart[product.id] ?? 0) > 0);
  const cartTotal = cartProducts.reduce((total, product) => total + product.price * (cart[product.id] ?? 0), 0);
  const isCollectionDetail = collection !== null;

  const filteredProducts = useMemo(() => {
    const normalizedQuery = normalize(query.trim());
    const products = VENDOR_PRODUCTS.filter(
      (product) =>
        (!collection || collection.productIds.includes(product.id)) &&
        (category === 'Tất cả' || product.category === category) &&
        (!isFiveStarOnly || product.ocopStars === 5) &&
        (!normalizedQuery || normalize(product.name).includes(normalizedQuery)),
    );
    return products.sort((left, right) => {
      if (sort === 'newest') return right.addedOrder - left.addedOrder;
      if (sort === 'sold') return right.sold - left.sold;
      if (sort === 'priceAsc') return left.price - right.price;
      if (sort === 'priceDesc') return right.price - left.price;
      return right.rating - left.rating || right.sold - left.sold;
    });
  }, [category, collection, isFiveStarOnly, query, sort]);
  const visibleProducts = filteredProducts.slice(
    0,
    tab === 'storefront' ? 2 : isCollectionDetail ? filteredProducts.length : visibleCount,
  );

  const scrollToTop = () => {
    productList.current?.scrollToOffset({ offset: 0, animated: false });
    collectionList.current?.scrollToOffset({ offset: 0, animated: false });
  };
  const selectTab = (next: VendorTab) => {
    scrollToTop();
    setTab(next);
    setCollection(null);
    setVisibleCount(12);
    setNotice('');
    setCategory('Tất cả');
    setIsFiveStarOnly(false);
    setQuery('');
    setSort('popular');
  };
  const openCollection = (next: VendorCollection) => {
    scrollToTop();
    setTab('collections');
    setCollection(next);
    setCategory('Tất cả');
    setIsFiveStarOnly(false);
    setQuery('');
    setSort('popular');
  };
  const changeQuantity = (product: VendorProduct, difference: number) => {
    setCart((previous) => ({
      ...previous,
      [product.id]: Math.max(0, (previous[product.id] ?? 0) + difference),
    }));
    if (difference > 0) setNotice(`Đã thêm ${product.name}`);
  };
  const goBack = () => {
    if (collection) {
      selectTab('collections');
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace('/home');
  };
  const changeSort = (next: SortKey) => {
    setSort(next === 'priceAsc' && sort === 'priceAsc' ? 'priceDesc' : next);
    setVisibleCount(12);
  };
  const resetFilters = () => {
    setCategory('Tất cả');
    setIsFiveStarOnly(false);
    setQuery('');
    setVisibleCount(12);
  };

  const identityHeader = (
    <View style={s.header}>
      <View style={s.identity}>
        <View style={[s.avatar, isCompact && s.compactAvatar]}>
          <Text maxFontSizeMultiplier={1.2} style={s.avatarText}>
            {VENDOR_DEMO.initials}
          </Text>
        </View>
        <View style={s.identityText}>
          <Text style={s.vendorName}>{VENDOR_DEMO.name}</Text>
          <Text style={s.online}>● Online 5 phút trước</Text>
          {!isCollectionDetail ? (
            <View style={[s.identityActions, fontScale > 1.4 && s.stackedActions]}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: isFollowing }}
                onPress={() => setIsFollowing((value) => !value)}
                style={[s.followButton, fontScale > 1.4 && s.stackedActionButton]}
              >
                <Text style={s.followText}>{isFollowing ? '✓ Đang theo dõi' : '+ Theo dõi'}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  Alert.alert(
                    'Liên hệ gian hàng',
                    'Đây là gian hàng mẫu. Tính năng chat chưa kết nối với nhà bán hàng.',
                  )
                }
                style={[s.chatButton, fontScale > 1.4 && s.stackedActionButton]}
              >
                <Text style={s.chatText}>Chat</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </View>
      {!isCollectionDetail ? (
        <View style={s.stats}>
          <View style={s.statsRow}>
            <Text style={s.stat}>
              Sản Phẩm: <Text style={s.statValue}>{VENDOR_PRODUCTS.length}</Text>
            </Text>
            <Text style={s.stat}>
              Theo dõi: <Text style={s.statValue}>{isFollowing ? '1.401' : '1.4k'}</Text>
            </Text>
          </View>
          <View style={s.statsRow}>
            <Text style={s.stat}>
              Đánh Giá:{' '}
              <Text style={s.statValue}>
                {VENDOR_DEMO.rating} ({VENDOR_DEMO.reviewCount} đánh giá)
              </Text>
            </Text>
            <Text style={s.stat}>
              Phản hồi chat: <Text style={s.statValue}>{VENDOR_DEMO.responseRate}%</Text>
            </Text>
          </View>
          <View style={s.inline}>
            <Icon name="checkmark-circle-outline" size={17} />
            <Text style={s.link}>Gian hàng nông sản OCOP</Text>
          </View>
        </View>
      ) : null}
      <View accessibilityRole="tablist" style={s.tabs}>
        {TABS.map((item) => (
          <Pressable
            key={item.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === item.id }}
            onPress={() => selectTab(item.id)}
            style={[s.tab, tab === item.id && s.selectedTab]}
          >
            <Text style={[s.tabText, tab === item.id && s.greenText]}>{item.title}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );

  const sortControls = (
    <View style={s.sortSection}>
      <Text style={s.smallMuted}>Sắp xếp theo:</Text>
      <View style={s.sortRow}>
        {SORTS.map((item) => {
          const isSelected = item.id === sort || (item.id === 'priceAsc' && sort === 'priceDesc');
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              onPress={() => changeSort(item.id)}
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
  );

  const productHeader = (
    <View>
      {identityHeader}
      {tab === 'storefront' ? (
        <View style={s.couponSection}>
          <View style={s.horizontalPadding}>
            <SectionTitle title="Ưu đãi độc quyền" caption={`${VENDOR_COUPONS.length} ưu đãi`} />
          </View>
          <FlatList
            horizontal
            showsHorizontalScrollIndicator={false}
            data={VENDOR_COUPONS}
            keyExtractor={(item) => item.id}
            contentContainerStyle={s.couponList}
            renderItem={({ item }) => {
              const isSaved = savedCoupons.includes(item.id);
              return (
                <View style={s.coupon}>
                  <View style={s.couponText}>
                    <Text style={s.couponTitle}>{item.title}</Text>
                    <Text style={s.smallMuted}>{item.minimum}</Text>
                    <Text style={s.smallMuted}>HSD: 30/10/2026</Text>
                  </View>
                  <View style={s.couponEnd}>
                    <View style={s.ticketDot} />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${isSaved ? 'Bỏ lưu' : 'Lưu'} ưu đãi ${item.title}`}
                      onPress={() =>
                        setSavedCoupons((previous) =>
                          isSaved ? previous.filter((id) => id !== item.id) : [...previous, item.id],
                        )
                      }
                      style={[s.saveCoupon, isSaved && s.savedCoupon]}
                    >
                      <Text style={[s.followText, isSaved && s.greenText]}>{isSaved ? 'Đã lưu' : 'Lưu'}</Text>
                    </Pressable>
                    <View style={s.ticketDot} />
                  </View>
                </View>
              );
            }}
          />
        </View>
      ) : null}
      <View style={s.horizontalPadding}>
        {collection ? (
          <>
            <View style={s.detailCover}>
              <Image source={collection.image} resizeMode="cover" style={s.fillImage} />
              <View style={s.shade} />
              <View style={s.detailCoverCaption}>
                <Text style={s.detailTitle}>{collection.name}</Text>
                <Text style={s.whiteText}>
                  {collection.productIds.length} sản phẩm • {VENDOR_DEMO.name}
                </Text>
              </View>
            </View>
            <Text style={s.description}>{collection.description}</Text>
          </>
        ) : null}
        {!collection ? (
          <View style={s.filterRow}>
            <Pressable accessibilityRole="button" onPress={() => setPanel('filters')} style={s.categoryPill}>
              <Text style={s.link}>{category === 'Tất cả' ? 'Trà & Thảo Dược' : category}</Text>
            </Pressable>
            <Action
              title={tab === 'products' ? 'Lọc' : ''}
              icon="options-outline"
              onPress={() => setPanel('filters')}
            />
          </View>
        ) : null}
        <SectionTitle
          title={tab === 'products' ? 'Tất cả sản phẩm' : 'Sản phẩm nổi bật'}
          caption={tab === 'storefront' ? 'Xem tất cả' : `${filteredProducts.length} sản phẩm`}
          {...(tab === 'storefront' ? { onPress: () => selectTab('products') } : {})}
        />
        {collection ? (
          <View style={s.collectionSort}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Thay đổi thứ tự sắp xếp"
              onPress={() =>
                setSort((previous) =>
                  previous === 'popular' ? 'priceAsc' : previous === 'priceAsc' ? 'priceDesc' : 'popular',
                )
              }
              style={s.sortDropdown}
            >
              <Text style={s.body}>
                Sắp xếp: {sort === 'priceAsc' ? 'Giá tăng dần' : sort === 'priceDesc' ? 'Giá giảm dần' : 'Nổi bật'}
              </Text>
              <Icon name="chevron-down" size={16} color={COLORS.textMuted} />
            </Pressable>
            <Action title="Bộ lọc" icon="options-outline" onPress={() => setPanel('filters')} />
          </View>
        ) : tab === 'products' ? (
          sortControls
        ) : null}
        {query || isFiveStarOnly || category !== 'Tất cả' ? (
          <View style={s.activeFilters}>
            <Text style={s.smallMuted}>
              {[query && `“${query}”`, category !== 'Tất cả' && category, isFiveStarOnly && 'OCOP 5 sao']
                .filter(Boolean)
                .join(' • ')}
            </Text>
            <Pressable accessibilityRole="button" onPress={resetFilters}>
              <Text style={s.link}>Xóa lọc</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </View>
  );

  const storefrontFooter = (
    <View style={s.footerSection}>
      <Pressable accessibilityRole="button" onPress={() => setPanel('story')} style={s.storyCard}>
        <View style={s.storyImage}>
          <Image source={VENDOR_IMAGES.harvest} resizeMode="cover" style={s.fillImage} />
        </View>
        <View style={s.storyBody}>
          <Text style={s.smallMuted}>
            {VENDOR_DEMO.province}　•　{VENDOR_DEMO.name}
          </Text>
          <Text style={s.storyTitle}>Câu chuyện nhà vườn</Text>
          <Text style={s.description}>{VENDOR_DEMO.story}</Text>
          <Text style={s.link}>Khám phá câu chuyện →</Text>
        </View>
      </Pressable>
      <Text style={s.description}>{VENDOR_DEMO.description}</Text>
      <View style={s.metrics}>
        {VENDOR_DEMO.metrics.map((metric) => (
          <View key={metric.label} style={s.metric}>
            <Text style={s.metricValue}>{metric.value}</Text>
            <Text style={s.tinyMuted}>{metric.label}</Text>
          </View>
        ))}
      </View>
      <SectionTitle title="Bộ sưu tập" caption="Xem tất cả" onPress={() => selectTab('collections')} />
      {VENDOR_COLLECTIONS.slice(0, 1).map((item) => (
        <CollectionCard key={item.id} collection={item} onPress={() => openCollection(item)} isLarge />
      ))}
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
        <Image source={VENDOR_IMAGES.logo} resizeMode="contain" style={s.logo} />
        <View style={s.flex} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Tìm trong gian hàng"
          onPress={() => setPanel('search')}
          style={s.iconButton}
        >
          <Icon name="search-outline" color={COLORS.text} size={25} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Giỏ hàng mẫu, ${cartCount} sản phẩm`}
          onPress={() => setPanel('cart')}
          style={s.iconButton}
        >
          <Icon name="cart-outline" color={COLORS.text} size={26} />
          {cartCount > 0 ? (
            <View style={s.cartBadge}>
              <Text style={s.cartBadgeText}>{cartCount}</Text>
            </View>
          ) : null}
        </Pressable>
      </View>
      {tab === 'collections' && !collection ? (
        <FlatList
          ref={collectionList}
          key="collections"
          style={s.list}
          data={VENDOR_COLLECTIONS}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <>
              {identityHeader}
              <View style={s.collectionListHeading}>
                <SectionTitle title="Bộ sưu tập" caption={`${VENDOR_COLLECTIONS.length} bộ sưu tập`} />
              </View>
            </>
          }
          renderItem={({ item }) => (
            <View style={s.collectionListItem}>
              <CollectionCard collection={item} onPress={() => openCollection(item)} />
            </View>
          )}
          ListFooterComponent={<Text style={s.endLabel}>Bạn đã xem tất cả bộ sưu tập</Text>}
        />
      ) : (
        <FlatList
          ref={productList}
          key={`products-${tab}-${collection?.id ?? 'all'}-${columns}`}
          style={s.list}
          data={visibleProducts}
          numColumns={columns}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          columnWrapperStyle={columns > 1 ? s.gridRow : undefined}
          initialNumToRender={6}
          windowSize={5}
          maxToRenderPerBatch={6}
          ListHeaderComponent={productHeader}
          renderItem={({ item }) => (
            <View style={columns === 1 ? s.singleProduct : undefined}>
              <ProductCard
                product={item}
                width={cardWidth}
                isCollection={isCollectionDetail}
                onPress={() => router.push({ pathname: '/product/[id]', params: { id: item.id } })}
                onAdd={() => changeQuantity(item, 1)}
              />
            </View>
          )}
          ListEmptyComponent={
            <View style={s.empty}>
              <Icon name="leaf-outline" size={40} />
              <Text style={s.heading}>Chưa có sản phẩm phù hợp</Text>
              <Text style={s.description}>Thử tìm tên khác hoặc bỏ bớt bộ lọc.</Text>
              <Action title="Xóa bộ lọc" onPress={resetFilters} />
            </View>
          }
          ListFooterComponent={
            tab === 'storefront' ? (
              storefrontFooter
            ) : collection ? (
              <View style={s.relatedSection}>
                <View style={s.horizontalPadding}>
                  <SectionTitle title="Bộ sưu tập khác" />
                </View>
                <FlatList
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  data={VENDOR_COLLECTIONS.filter((item) => item.id !== collection.id)}
                  keyExtractor={(item) => item.id}
                  contentContainerStyle={s.couponList}
                  renderItem={({ item }) => (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => openCollection(item)}
                      style={[s.relatedCollection, { width: Math.min(width - 64, 340) }]}
                    >
                      <View style={s.relatedCover}>
                        <Image source={item.image} resizeMode="cover" style={s.fillImage} />
                      </View>
                      <View style={s.between}>
                        <Text style={s.relatedName}>{item.name}</Text>
                        <Text style={s.link}>{item.productIds.length} SP</Text>
                      </View>
                    </Pressable>
                  )}
                />
              </View>
            ) : (
              <View style={s.loadMore}>
                <Text style={s.smallMuted}>
                  Đã hiển thị {visibleProducts.length} / {filteredProducts.length} sản phẩm
                </Text>
                {visibleProducts.length < filteredProducts.length ? (
                  <Action
                    title="Xem thêm sản phẩm"
                    icon="chevron-down"
                    onPress={() => setVisibleCount((count) => count + 12)}
                  />
                ) : (
                  <Text style={s.smallMuted}>Bạn đã xem tất cả sản phẩm</Text>
                )}
              </View>
            )
          }
        />
      )}
      {notice ? (
        <View style={s.notice} accessibilityLiveRegion="polite">
          <Text numberOfLines={1} style={s.noticeText}>
            {notice}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setPanel('cart');
              setNotice('');
            }}
          >
            <Text style={s.link}>Xem giỏ</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ẩn thông báo"
            onPress={() => setNotice('')}
            hitSlop={8}
          >
            <Icon name="close" size={16} />
          </Pressable>
        </View>
      ) : null}
      <View style={[s.bottomNav, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        {(
          [
            {
              label: 'Trang chủ',
              icon: 'home-outline',
              action: () => router.navigate('/home'),
              active: true,
            },
            {
              label: 'Danh mục',
              icon: 'grid-outline',
              action: () => router.push('/search'),
              active: false,
            },
            {
              label: 'Quét QR',
              icon: 'scan-outline',
              action: () => Alert.alert('Quét QR', 'Tính năng quét mã chưa được kết nối trong bản xem thử.'),
              active: false,
            },
            {
              label: 'Giỏ hàng',
              icon: 'cart-outline',
              action: () => setPanel('cart'),
              active: false,
            },
            {
              label: 'Tài khoản',
              icon: 'person-outline',
              action: () => router.push('/login'),
              active: false,
            },
          ] satisfies { label: string; icon: IconName; action: () => void; active: boolean }[]
        ).map((item) => (
          <Pressable key={item.label} accessibilityRole="button" onPress={item.action} style={s.navItem}>
            <View style={[s.navIcon, item.active && s.activeNavIcon]}>
              <Icon name={item.icon} size={24} color={item.active ? COLORS.primary : COLORS.textMuted} />
            </View>
            <Text style={[s.navLabel, item.active && s.greenText]}>{item.label}</Text>
          </Pressable>
        ))}
      </View>

      {panel === 'filters' ? (
        <Sheet title="Bộ lọc sản phẩm" onClose={() => setPanel(null)}>
          <Text style={s.body}>Danh mục</Text>
          <View style={s.filterOptions}>
            {CATEGORIES.map((item) => (
              <Pressable
                key={item}
                accessibilityRole="button"
                accessibilityState={{ selected: category === item }}
                onPress={() => {
                  setCategory(item);
                  setVisibleCount(12);
                }}
                style={[s.filterOption, category === item && s.selectedOption]}
              >
                <Text style={category === item ? s.link : s.body}>{item}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isFiveStarOnly }}
            onPress={() => {
              setIsFiveStarOnly((value) => !value);
              setVisibleCount(12);
            }}
            style={s.inline}
          >
            <Icon name={isFiveStarOnly ? 'checkbox' : 'square-outline'} />
            <Text style={s.body}>Chỉ sản phẩm OCOP 5 sao</Text>
          </Pressable>
          <Text style={s.smallMuted}>{filteredProducts.length} sản phẩm phù hợp</Text>
          <View style={s.inline}>
            <Action title="Đặt lại" onPress={resetFilters} />
            <View style={s.flex}>
              <Action
                title="Xem kết quả"
                isPrimary
                onPress={() => {
                  if (tab === 'storefront') {
                    setTab('products');
                    scrollToTop();
                  }
                  setPanel(null);
                }}
              />
            </View>
          </View>
        </Sheet>
      ) : null}
      {panel === 'search' ? (
        <Sheet title="Tìm trong gian hàng" onClose={() => setPanel(null)}>
          <TextInput
            accessibilityLabel="Tên sản phẩm cần tìm"
            placeholder="Tìm trà, mật ong, quà tặng…"
            placeholderTextColor={COLORS.textMuted}
            value={query}
            onChangeText={setQuery}
            autoFocus
            returnKeyType="search"
            style={s.searchInput}
            onSubmitEditing={() => {
              setTab('products');
              setCollection(null);
              setVisibleCount(12);
              setPanel(null);
              scrollToTop();
            }}
          />
          <Action
            title="Tìm sản phẩm"
            icon="search-outline"
            isPrimary
            onPress={() => {
              setTab('products');
              setCollection(null);
              setVisibleCount(12);
              setPanel(null);
              scrollToTop();
            }}
          />
        </Sheet>
      ) : null}
      {panel === 'story' ? (
        <Sheet title="Câu chuyện nhà vườn" onClose={() => setPanel(null)}>
          <ScrollView>
            <View style={s.storyImage}>
              <Image source={VENDOR_IMAGES.harvest} resizeMode="cover" style={s.fillImage} />
            </View>
            <Text style={s.storyTitle}>Từ miền xanh đến từng mái nhà</Text>
            <Text style={s.description}>{VENDOR_DEMO.story}</Text>
            <Text style={s.description}>{VENDOR_DEMO.description}</Text>
            <Text style={s.description}>
              Mỗi mùa vụ là sự tiếp nối của kinh nghiệm truyền đời và sự chăm chút của người làm vườn. Hợp tác xã đồng
              hành cùng bà con, gìn giữ hương vị bản địa và tạo sinh kế bền vững.
            </Text>
          </ScrollView>
        </Sheet>
      ) : null}
      {panel === 'cart' ? (
        <Sheet title={`Giỏ hàng mẫu (${cartCount})`} onClose={() => setPanel(null)}>
          <Text style={s.smallMuted}>Sản phẩm được lưu tạm trong phiên xem thử này.</Text>
          <FlatList
            data={cartProducts}
            keyExtractor={(item) => item.id}
            style={s.cartList}
            ListEmptyComponent={<Text style={s.endLabel}>Giỏ hàng đang trống. Hãy chọn sản phẩm bạn thích.</Text>}
            renderItem={({ item }) => (
              <View style={s.cartRow}>
                <Image source={item.image} resizeMode="cover" style={s.cartImage} />
                <View style={s.flex}>
                  <Text style={s.body}>{item.name}</Text>
                  <Text style={s.price}>{formatMoney(item.price)}</Text>
                  <View style={s.inline}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Giảm số lượng ${item.name}`}
                      onPress={() => changeQuantity(item, -1)}
                      style={s.quantityButton}
                    >
                      <Icon name="remove" size={18} />
                    </Pressable>
                    <Text style={s.body}>{cart[item.id] ?? 0}</Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Tăng số lượng ${item.name}`}
                      onPress={() => changeQuantity(item, 1)}
                      style={s.quantityButton}
                    >
                      <Icon name="add" size={18} />
                    </Pressable>
                  </View>
                </View>
              </View>
            )}
          />
          <View style={s.between}>
            <Text style={s.heading}>Tạm tính</Text>
            <Text style={s.price}>{formatMoney(cartTotal)}</Text>
          </View>
        </Sheet>
      ) : null}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.surface },
  flex: { flex: 1 },
  list: { flex: 1, backgroundColor: COLORS.background },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    height: 64,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
  },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  logo: { width: 132, height: 48 },
  header: { backgroundColor: COLORS.surface },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, paddingBottom: 20 },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: COLORS.textBody,
    alignItems: 'center',
    justifyContent: 'center',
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
    minHeight: 44,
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
  body: { color: COLORS.textBody, fontSize: 14, lineHeight: 21, flexShrink: 1 },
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
    minHeight: 112,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  couponText: { flex: 1, padding: 15, justifyContent: 'center', gap: 3 },
  couponTitle: { color: COLORS.primary, fontSize: 24, fontWeight: '700' },
  couponEnd: {
    width: 88,
    borderLeftWidth: 5,
    borderColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ticketDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS.background },
  saveCoupon: {
    paddingHorizontal: 15,
    minHeight: 40,
    borderRadius: 6,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
  },
  savedCoupon: { backgroundColor: COLORS.primaryLight },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
  },
  categoryPill: { padding: 12, backgroundColor: COLORS.mintBanner, borderRadius: 8 },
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
  fillImage: { width: '100%', height: '100%' },
  productName: {
    color: COLORS.textBody,
    fontSize: 14,
    lineHeight: 19,
    minHeight: 38,
    marginTop: 8,
  },
  location: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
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
  productMeta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  ocopBadge: {
    color: COLORS.textLight,
    backgroundColor: COLORS.divider,
    fontSize: 10,
    fontWeight: '700',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
  },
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
    fontSize: 22,
    lineHeight: 29,
    fontWeight: '700',
    marginVertical: 8,
  },
  description: { color: COLORS.textMuted, fontSize: 14, lineHeight: 22, marginVertical: 10 },
  metrics: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  metric: { flex: 1, backgroundColor: COLORS.mintContainer, borderRadius: 10, padding: 9, gap: 4 },
  metricValue: { color: COLORS.text, fontWeight: '700', fontSize: 22, lineHeight: 28 },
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
  endLabel: {
    textAlign: 'center',
    color: COLORS.textMuted,
    fontSize: 13,
    lineHeight: 21,
    padding: 20,
  },
  detailCover: {
    width: '100%',
    aspectRatio: 1.95,
    marginTop: 18,
    borderRadius: 10,
    overflow: 'hidden',
  },
  detailCoverCaption: { position: 'absolute', bottom: 16, left: 16, right: 16, gap: 8 },
  detailTitle: { color: COLORS.surface, fontSize: 24, lineHeight: 30, fontWeight: '700' },
  collectionSort: { flexDirection: 'row', gap: 8, paddingBottom: 14 },
  sortDropdown: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    backgroundColor: COLORS.surface,
  },
  activeFilters: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    paddingBottom: 12,
  },
  relatedSection: { paddingVertical: 16 },
  relatedCollection: {
    borderRadius: 12,
    padding: 10,
    gap: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  relatedCover: { width: '100%', aspectRatio: 2.6, borderRadius: 8, overflow: 'hidden' },
  relatedName: { flex: 1, color: COLORS.textBody, fontSize: 14, fontWeight: '700' },
  loadMore: { padding: 16, paddingBottom: 24, gap: 12, alignItems: 'stretch' },
  empty: { alignItems: 'center', padding: 24, gap: 10 },
  bottomNav: {
    flexDirection: 'row',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
    backgroundColor: COLORS.surface,
  },
  navItem: { flex: 1, minWidth: 0, alignItems: 'center', gap: 4 },
  navIcon: {
    width: 48,
    height: 32,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeNavIcon: { backgroundColor: COLORS.primaryLight },
  navLabel: { color: COLORS.textMuted, fontSize: 10, fontWeight: '600', textAlign: 'center' },
  cartBadge: {
    position: 'absolute',
    top: 2,
    right: 0,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
  },
  cartBadgeText: { color: COLORS.surface, fontSize: 10, fontWeight: '700' },
  notice: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: COLORS.primaryLight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  noticeText: { flex: 1, color: COLORS.primary, fontSize: 12 },
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  modalBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: COLORS.primaryDark,
    opacity: 0.5,
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    gap: 16,
  },
  filterOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  filterOption: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, padding: 12 },
  selectedOption: { backgroundColor: COLORS.primaryLight, borderColor: COLORS.primary },
  searchInput: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 14,
    fontSize: 16,
    color: COLORS.text,
  },
  cartList: { maxHeight: 350 },
  cartRow: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
  },
  cartImage: { width: 72, height: 72, borderRadius: 8 },
  quantityButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 6,
  },
});

export default function VendorDetailRoute() {
  const { id, tab, collection } = useLocalSearchParams<{
    id: string | string[];
    tab?: string;
    collection?: string;
  }>();
  const vendorId = Array.isArray(id) ? id[0] : id;
  const initialTab = tab === 'products' || tab === 'collections' ? tab : 'storefront';
  return (
    <VendorDetailScreen
      key={`${vendorId ?? 'demo'}:${initialTab}:${collection ?? ''}`}
      vendorId={vendorId ?? 'htx-buoi-chung'}
      initialTab={initialTab}
      {...(collection ? { initialCollectionId: collection } : {})}
    />
  );
}
```
