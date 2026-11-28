import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Image,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ImageSourcePropType,
} from 'react-native';

import { AiCopilotFloating } from '@/features/ai-assistant';
import { ProductCard } from '@/features/products';
import { SearchDiscovery } from '@/features/search';
import { useSearchDiscoveryStore } from '@/features/search';
import { getProducts } from '@/services/products';
import type { ProductCard as Product } from '@/services/products';
import { useResponsiveLayout } from '@/shared/hooks/use-responsive-layout';
import { ApiFeedback } from '@/shared/ui/api-feedback';
import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

const DEBOUNCE_MS = 350;

export default function SearchScreen() {
  const { q } = useLocalSearchParams<{ q?: string | string[] }>();
  const initialQuery = Array.isArray(q) ? (q[0] ?? '') : (q ?? '');
  return <SearchContent key={initialQuery} initialQuery={initialQuery} />;
}

function SearchContent({ initialQuery }: { initialQuery: string }) {
  const router = useRouter();
  const { insets, columns, cardWidth } = useResponsiveLayout();
  const [query, setQuery] = useState(initialQuery);
  const [products, setProducts] = useState<Product[]>([]);
  const remember = useSearchDiscoveryStore((state) => state.remember);
  const [isLoading, setIsLoading] = useState(Boolean(initialQuery.trim()));
  const [error, setError] = useState<string>();
  const [hasSearched, setHasSearched] = useState(false);
  const [revision, setRevision] = useState(0);
  const [total, setTotal] = useState(0);
  const requestVersion = useRef(0);

  useEffect(() => {
    const version = ++requestVersion.current;
    let isActive = true;
    const term = query.trim();
    if (!term) return;

    const timeout = setTimeout(() => {
      void getProducts(term)
        .then((page) => {
          if (!isActive || version !== requestVersion.current) return;
          setProducts(page.data);
          setTotal(page.meta.total);
          setHasSearched(true);
          if (term === initialQuery.trim()) remember(term);
        })
        .catch((reason: unknown) => {
          if (!isActive || version !== requestVersion.current) return;
          setError(
            reason instanceof Error ? reason.message : 'Không thể tìm sản phẩm. Vui lòng thử lại.',
          );
        })
        .finally(() => {
          if (isActive && version === requestVersion.current) setIsLoading(false);
        });
    }, DEBOUNCE_MS);

    return () => {
      isActive = false;
      clearTimeout(timeout);
    };
  }, [query, revision, initialQuery, remember]);

  const updateQuery = (value: string) => {
    // Invalidate an in-flight response immediately, before the next effect runs.
    requestVersion.current += 1;
    setQuery(value);
    setProducts([]);
    setError(undefined);
    setHasSearched(false);
    setIsLoading(Boolean(value.trim()));
    setTotal(0);
  };

  const retry = () => {
    if (!query.trim()) return;
    setProducts([]);
    setError(undefined);
    setHasSearched(false);
    setIsLoading(true);
    requestVersion.current += 1;
    setRevision((value) => value + 1);
  };

  const submitSearch = (value: string) => {
    const term = value.trim();
    Keyboard.dismiss();
    if (!term) {
      updateQuery('');
      return;
    }
    remember(term);
    if (term === query) retry();
    else updateQuery(term);
  };

  return (
    <View
      style={[
        styles.screen,
        { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right },
      ]}
    >
      <View style={styles.header}>
        <Pressable
          accessibilityLabel="Quay lại"
          accessibilityRole="button"
          onPress={() => {
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace('/');
            }
          }}
          style={styles.iconButton}
        >
          <Ionicons name="arrow-back" color={COLORS.textPrimary} size={24} />
        </Pressable>
        <Image
          // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro static asset
          source={require('../../assets/images/figma/logo_header.png') as ImageSourcePropType}
          accessibilityLabel="OCOPify"
          resizeMode="contain"
          style={styles.logo}
        />
      </View>
      <View style={styles.searchArea}>
        <View style={styles.searchBar}>
          <TextInput
            accessibilityLabel="Tìm kiếm sản phẩm OCOP"
            autoCapitalize="none"
            autoCorrect={false}
            value={query}
            onChangeText={updateQuery}
            onSubmitEditing={() => {
              submitSearch(query);
            }}
            placeholder="Tìm đặc sản, HTX, tỉnh thành"
            placeholderTextColor={COLORS.textMuted}
            returnKeyType="search"
            style={styles.input}
          />
          {query ? (
            <Pressable
              accessibilityLabel="Xóa nội dung tìm kiếm"
              accessibilityRole="button"
              onPress={() => {
                updateQuery('');
              }}
              style={styles.iconButton}
            >
              <Ionicons name="close" color={COLORS.textMuted} size={22} />
            </Pressable>
          ) : null}
        </View>
      </View>
      <FlatList
        data={!isLoading && !error ? products : []}
        key={`search-grid-${String(columns)}`}
        numColumns={columns}
        columnWrapperStyle={columns > 1 ? styles.productRow : undefined}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + SPACING.xxxl }]}
        keyExtractor={(product) => product.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          query.trim() ? (
            <Text accessibilityLiveRegion="polite" style={styles.heading}>
              {hasSearched ? `${String(total)} kết quả tìm kiếm` : 'Kết quả tìm kiếm'}
            </Text>
          ) : (
            <SearchDiscovery onSearch={submitSearch} />
          )
        }
        ListEmptyComponent={
          isLoading ? (
            <ApiFeedback loading={true} onRetry={retry} />
          ) : error ? (
            <ApiFeedback loading={false} error={error} onRetry={retry} />
          ) : hasSearched ? (
            <Text style={styles.empty}>Không tìm thấy sản phẩm phù hợp. Hãy thử từ khóa khác.</Text>
          ) : (
            <View />
          )
        }
        renderItem={({ item }) => (
          <View style={[{ width: cardWidth }, columns === 1 && styles.singleProduct]}>
            <ProductCard
              product={item}
              onPress={() => {
                remember(query);
                router.push({
                  pathname: '/product/[id]',
                  params: { id: item.slug || item.id },
                });
              }}
            />
          </View>
        )}
      />
      <AiCopilotFloating bottomOffset={20} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.surface },
  header: {
    minHeight: 64,
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.xl,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.divider,
  },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: { width: 132, height: 48 },
  searchArea: { paddingHorizontal: SPACING.xl, paddingTop: SPACING.md },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 50,
    paddingLeft: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.xl,
    backgroundColor: COLORS.background,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    paddingHorizontal: SPACING.md,
    fontSize: FONT_SIZE.lg,
    color: COLORS.textPrimary,
  },
  searchDivider: { width: 1, height: 24, backgroundColor: COLORS.border },
  qrButton: { width: 50, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  content: { flexGrow: 1, padding: SPACING.xl },
  productRow: { gap: SPACING.md, paddingBottom: SPACING.md },
  singleProduct: { marginBottom: SPACING.md },
  heading: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.lg,
    fontWeight: '700',
    paddingBottom: SPACING.lg,
  },
  empty: {
    paddingVertical: SPACING.xxxl,
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.base,
    lineHeight: 20,
    textAlign: 'center',
  },
});
