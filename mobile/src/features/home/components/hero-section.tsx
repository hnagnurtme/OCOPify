import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

const REGIONS = [
  {
    id: 'bac',
    name: 'Miền Bắc',
    provinces: [
      { id: 'yenbai', name: 'Yên Bái', stars: '5★', count: 18, specialty: 'Bạch Trà Shan Tuyết' },
      { id: 'hagiang', name: 'Hà Giang', stars: '5★', count: 24, specialty: 'Mật ong bạc hà' },
      { id: 'sonla', name: 'Sơn La', stars: '4★', count: 32, specialty: 'Cà phê Arabica' },
      { id: 'thainguyen', name: 'Thái Nguyên', stars: '5★', count: 45, specialty: 'Trà Tân Cương' },
    ],
  },
  {
    id: 'trung',
    name: 'Miền Trung',
    provinces: [
      { id: 'quangnam', name: 'Quảng Nam', stars: '5★', count: 29, specialty: 'Sâm Ngọc Linh' },
      { id: 'hue', name: 'Thừa Thiên Huế', stars: '4★', count: 21, specialty: 'Trà Cung Đình' },
      { id: 'nghean', name: 'Nghệ An', stars: '4★', count: 36, specialty: 'Tương Nam Đàn' },
    ],
  },
  {
    id: 'taynguyen',
    name: 'Tây Nguyên',
    provinces: [
      { id: 'daklak', name: 'Đắk Lắk', stars: '5★', count: 40, specialty: 'Cà phê Buôn Ma Thuột' },
      { id: 'lamdong', name: 'Lâm Đồng', stars: '5★', count: 52, specialty: 'Trà Oolong Cầu Đất' },
      { id: 'gialai', name: 'Gia Lai', stars: '4★', count: 19, specialty: 'Mật ong hoa cà phê' },
    ],
  },
  {
    id: 'nam',
    name: 'Miền Nam',
    provinces: [
      { id: 'bentre', name: 'Bến Tre', stars: '5★', count: 35, specialty: 'Kẹo dừa & Dầu dừa' },
      { id: 'soctrang', name: 'Sóc Trăng', stars: '5★', count: 28, specialty: 'Gạo ST25' },
      { id: 'angian', name: 'An Giang', stars: '4★', count: 22, specialty: 'Thốt nốt Bảy Núi' },
    ],
  },
] as const;

type HeroSectionProps = {
  onExplorePress?: () => void;
  onStandardPress?: () => void;
  onProvinceSelect?: (provinceId: string) => void;
};

export function HeroSection({
  onExplorePress,
  onStandardPress,
  onProvinceSelect,
}: HeroSectionProps) {
  const [selectedRegionId, setSelectedRegionId] = useState<string>('bac');
  const [selectedProvinceId, setSelectedProvinceId] = useState<string>('yenbai');

  const activeRegion = REGIONS.find((r) => r.id === selectedRegionId) ?? REGIONS[0];
  const activeProvince =
    activeRegion.provinces.find((p) => p.id === selectedProvinceId) ??
    activeRegion.provinces[0];

  const handleRegionChange = (regionId: string) => {
    setSelectedRegionId(regionId);
    const region = REGIONS.find((r) => r.id === regionId);
    if (region && region.provinces[0]) {
      setSelectedProvinceId(region.provinces[0].id);
      onProvinceSelect?.(region.provinces[0].id);
    }
  };

  const handleProvinceChange = (provinceId: string) => {
    setSelectedProvinceId(provinceId);
    onProvinceSelect?.(provinceId);
  };

  return (
    <View style={styles.container}>
      {/* OCOP discovery banner */}
      <View style={styles.bannerContainer}>
        {/* Banner image */}
        <Image
          accessibilityLabel="Thu hoạch trà cổ thụ trên đồi chè Việt Nam"
          resizeMode="cover"
          source={require('../../../../assets/images/figma/hero_tea_harvest.png')}
          style={styles.bannerImage}
        />

        {/* Discovery Message Box */}
        <View style={styles.discoveryMessage}>
          {/* Official marketplace authority */}
          <View style={styles.authorityRow}>
            <Ionicons color={COLORS.primary} name="shield-checkmark" size={16} />
            <Text style={styles.authorityLabel}>SÀN THƯƠNG MẠI OCOP CHÍNH THỨC</Text>
          </View>

          {/* Title */}
          <Text style={styles.title}>
            {'Khám phá đặc sản\nOCOP Việt Nam'}
          </Text>

          {/* Description */}
          <Text style={styles.description}>
            Chính hãng từ các nhà sản xuất và hợp tác xã địa phương trên toàn quốc. Trải
            nghiệm tinh hoa 63 tỉnh thành tận tâm gửi trao.
          </Text>

          {/* Browse action button */}
          <Pressable
            accessibilityRole="button"
            onPress={onExplorePress}
            style={({ pressed }) => [styles.exploreButton, pressed && styles.buttonPressed]}
          >
            <Text style={styles.exploreButtonText}>Khám phá ngay</Text>
            <Ionicons color={COLORS.surface} name="arrow-forward" size={16} />
          </Pressable>

          {/* OCOP standard action */}
          <Pressable accessibilityRole="button" onPress={onStandardPress} style={styles.standardLink}>
            <Text style={styles.standardLinkText}>Tìm hiểu chuẩn OCOP</Text>
          </Pressable>
        </View>

        {/* Interactive Multi-tier Regional Map Section */}
        <View style={styles.mapCard}>
          <View style={styles.mapHeaderRow}>
            <View style={styles.mapTitleRow}>
              <Ionicons color={COLORS.primary} name="map-outline" size={16} />
              <Text style={styles.mapTitle}>Bản đồ OCOP 63 Tỉnh Thành</Text>
            </View>
            <Text style={styles.mapSubtitle}>Chọn vùng miền</Text>
          </View>

          {/* Level 1: Region Selector Tabs */}
          <View style={styles.regionTabs}>
            {REGIONS.map((region) => {
              const isSelected = region.id === selectedRegionId;
              return (
                <Pressable
                  key={region.id}
                  onPress={() => handleRegionChange(region.id)}
                  style={[styles.regionTab, isSelected && styles.regionTabActive]}
                >
                  <Text style={[styles.regionTabText, isSelected && styles.regionTabTextActive]}>
                    {region.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Level 2: Province Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.provinceChipsContainer}
          >
            {activeRegion.provinces.map((province) => {
              const isSelected = province.id === selectedProvinceId;
              return (
                <Pressable
                  key={province.id}
                  onPress={() => handleProvinceChange(province.id)}
                  style={[styles.provinceChip, isSelected && styles.provinceChipActive]}
                >
                  <Text style={[styles.provinceChipText, isSelected && styles.provinceChipTextActive]}>
                    {province.name}
                  </Text>
                  <View style={[styles.starBadge, isSelected && styles.starBadgeActive]}>
                    <Text style={[styles.starBadgeText, isSelected && styles.starBadgeTextActive]}>
                      {province.stars}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Level 3: Active Province Highlight Banner */}
          {activeProvince ? (
            <View style={styles.provinceHighlight}>
              <View style={styles.provinceInfoLeft}>
                <View style={styles.locationBadge}>
                  <Ionicons color={COLORS.primary} name="location" size={12} />
                  <Text style={styles.locationText}>{activeProvince.name}</Text>
                </View>
                <Text style={styles.specialtyText}>
                  Đặc sản tiêu biểu: <Text style={styles.specialtyName}>{activeProvince.specialty}</Text>
                </Text>
              </View>
              <View style={styles.countBadge}>
                <Text style={styles.countNumber}>{activeProvince.count}</Text>
                <Text style={styles.countLabel}>sản phẩm</Text>
              </View>
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: SPACING.xl,
    width: '100%',
  },
  bannerContainer: {
    backgroundColor: COLORS.mintBanner,
    overflow: 'hidden',
    width: '100%',
  },
  bannerImage: {
    height: 164,
    width: '100%',
  },
  discoveryMessage: {
    gap: SPACING.lg,
    padding: SPACING.xxl,
  },
  authorityRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  authorityLabel: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.xs,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xxxl,
    fontWeight: '700',
    lineHeight: 33,
  },
  description: {
    color: COLORS.textBody,
    fontSize: FONT_SIZE.base,
    fontWeight: '400',
    lineHeight: 20,
  },
  exploreButton: {
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.lg,
    flexDirection: 'row',
    height: 44,
    justifyContent: 'center',
    gap: SPACING.md,
  },
  exploreButtonText: {
    color: COLORS.surface,
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
  },
  buttonPressed: {
    opacity: 0.9,
  },
  standardLink: {
    alignItems: 'center',
    paddingVertical: SPACING.xs,
  },
  standardLinkText: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.md,
    fontWeight: '600',
  },
  mapCard: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    marginHorizontal: SPACING.xxl,
    marginBottom: SPACING.xxl,
    padding: SPACING.lg,
  },
  mapHeaderRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  mapTitleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  mapTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.base,
    fontWeight: '700',
  },
  mapSubtitle: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.sm,
  },
  regionTabs: {
    flexDirection: 'row',
    gap: SPACING.xs,
    marginBottom: SPACING.md,
  },
  regionTab: {
    backgroundColor: COLORS.background,
    borderColor: COLORS.border,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    flex: 1,
    paddingVertical: SPACING.sm,
    alignItems: 'center',
  },
  regionTabActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  regionTabText: {
    color: COLORS.textBody,
    fontSize: FONT_SIZE.sm,
    fontWeight: '500',
  },
  regionTabTextActive: {
    color: COLORS.surface,
    fontWeight: '700',
  },
  provinceChipsContainer: {
    gap: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  provinceChip: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.base,
    paddingVertical: SPACING.sm,
  },
  provinceChipActive: {
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.primary,
  },
  provinceChipText: {
    color: COLORS.textBody,
    fontSize: FONT_SIZE.md,
    fontWeight: '500',
  },
  provinceChipTextActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  starBadge: {
    backgroundColor: COLORS.goldBg,
    borderRadius: RADIUS.xs,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  starBadgeActive: {
    backgroundColor: COLORS.goldStar,
  },
  starBadgeText: {
    color: COLORS.flashSaleDark,
    fontSize: 9,
    fontWeight: '700',
  },
  starBadgeTextActive: {
    color: COLORS.surface,
  },
  provinceHighlight: {
    alignItems: 'center',
    backgroundColor: COLORS.mintContainer,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: SPACING.md,
    padding: SPACING.base,
  },
  provinceInfoLeft: {
    flex: 1,
    gap: 3,
  },
  locationBadge: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 3,
  },
  locationText: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.base,
    fontWeight: '700',
  },
  specialtyText: {
    color: COLORS.textBody,
    fontSize: FONT_SIZE.sm,
  },
  specialtyName: {
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  countBadge: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderColor: COLORS.border,
    borderWidth: 1,
    paddingHorizontal: SPACING.base,
    paddingVertical: SPACING.xs,
  },
  countNumber: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.base,
    fontWeight: '700',
  },
  countLabel: {
    color: COLORS.textMuted,
    fontSize: 9,
  },
});

