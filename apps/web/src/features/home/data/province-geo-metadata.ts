export type AgriculturalBiome =
  'NORTH_HIGHLAND' | 'RED_BASALT' | 'FERTILE_ALLUVIAL' | 'COASTAL_CENTRAL';

export interface ProvinceGeoMetadata {
  provinceCode: string;
  provinceName: string;
  regionCode: string;
  /** Tọa độ điểm neo SVG trên canvas 400x800 chuẩn dáng chữ S Việt Nam */
  mapCoords: {
    x: number; // Tọa độ X (0 - 400)
    y: number; // Tọa độ Y (0 - 800)
  };
  /** Tọa độ thực GPS (kinh độ, vĩ độ) phục vụ bản đồ số Goong Maps / MapLibre */
  gpsCoords: {
    lng: number; // Kinh độ (East)
    lat: number; // Vĩ độ (North)
  };
  biome: AgriculturalBiome;
  biomeLabel: string;
  climateSubtitle: string;
  spotlightHeading: string;
  storyDescription: string;
  materialAreaHa: string;
  defaultStarTier: 4 | 5;
}

export const BIOME_COLORS: Record<AgriculturalBiome, { bg: string; text: string; dot: string }> = {
  NORTH_HIGHLAND: {
    bg: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    text: 'text-emerald-700',
    dot: 'bg-emerald-600',
  },
  RED_BASALT: {
    bg: 'bg-amber-50 text-amber-900 border-amber-200',
    text: 'text-amber-800',
    dot: 'bg-amber-700',
  },
  FERTILE_ALLUVIAL: {
    bg: 'bg-teal-50 text-teal-800 border-teal-200',
    text: 'text-teal-700',
    dot: 'bg-teal-600',
  },
  COASTAL_CENTRAL: {
    bg: 'bg-sky-50 text-sky-800 border-sky-200',
    text: 'text-sky-700',
    dot: 'bg-sky-600',
  },
};

export const SOVEREIGN_ISLANDS = [
  {
    code: 'HOANG_SA',
    name: 'Quần đảo Hoàng Sa',
    sovereigntySubtitle: 'TP. Đà Nẵng, Việt Nam',
    gpsCoords: { lng: 112.0333, lat: 16.5367 },
    starTier: 5,
    description: 'Chủ quyền lãnh thổ thiêng liêng và bất khả xâm phạm của Nước CHXHCN Việt Nam.',
  },
  {
    code: 'TRUONG_SA',
    name: 'Quần đảo Trường Sa',
    sovereigntySubtitle: 'Tỉnh Khánh Hòa, Việt Nam',
    gpsCoords: { lng: 111.9189, lat: 8.6433 },
    starTier: 5,
    description: 'Chủ quyền lãnh thổ thiêng liêng và bất khả xâm phạm của Nước CHXHCN Việt Nam.',
  },
] as const;

export const PROVINCE_GPS_MAP: Record<string, { lng: number; lat: number }> = {
  SL: {
    lng: 103.9148,
    lat: 21.3283,
  },
  HN: {
    lng: 105.8542,
    lat: 21.0285,
  },
  LC: {
    lng: 103.9707,
    lat: 22.4856,
  },
  TQ: {
    lng: 105.2144,
    lat: 21.8236,
  },
  QN: {
    lng: 107.2925,
    lat: 21.0064,
  },
  DN: {
    lng: 108.2022,
    lat: 16.0544,
  },
  HUE: {
    lng: 107.5909,
    lat: 16.4637,
  },
  DLK: {
    lng: 108.0383,
    lat: 12.6667,
  },
  LD: {
    lng: 108.4583,
    lat: 11.9404,
  },
  HCM: {
    lng: 106.6297,
    lat: 10.8231,
  },
  DT: {
    lng: 105.6322,
    lat: 10.4578,
  },
  CT: {
    lng: 105.7469,
    lat: 10.0452,
  },
  CM: {
    lng: 105.1524,
    lat: 9.1769,
  },
  BN: {
    lng: 106.0743,
    lat: 21.1861,
  },
  HP: {
    lng: 106.6881,
    lat: 20.8449,
  },
  HY: {
    lng: 106.0511,
    lat: 20.6464,
  },
  NB: {
    lng: 105.9745,
    lat: 20.2506,
  },
  PT: {
    lng: 105.2144,
    lat: 21.3228,
  },
  CB: {
    lng: 106.2625,
    lat: 22.6667,
  },
  LS: {
    lng: 106.7622,
    lat: 21.8533,
  },
  LCH: {
    lng: 103.4642,
    lat: 22.3956,
  },
  DB: {
    lng: 103.0188,
    lat: 21.3869,
  },
  TN: {
    lng: 105.8442,
    lat: 21.5928,
  },
  TH: {
    lng: 105.7852,
    lat: 19.8067,
  },
  NA: {
    lng: 105.6813,
    lat: 18.6734,
  },
  HT: {
    lng: 105.9059,
    lat: 18.3429,
  },
  QT: {
    lng: 107.1855,
    lat: 16.75,
  },
  QNG: {
    lng: 108.7923,
    lat: 15.1205,
  },
  KH: {
    lng: 109.1967,
    lat: 12.2388,
  },
  GL: {
    lng: 108,
    lat: 13.9833,
  },
  DNA: {
    lng: 106.8427,
    lat: 10.9574,
  },
  TNIN: {
    lng: 106.0989,
    lat: 11.3129,
  },
  AG: {
    lng: 105.4185,
    lat: 10.3759,
  },
  VL: {
    lng: 105.9745,
    lat: 10.2537,
  },
};

export const PROVINCE_GEO_METADATA_MAP: Record<string, ProvinceGeoMetadata> = {
  SL: {
    provinceCode: 'SL',
    provinceName: 'Tỉnh Sơn La',
    regionCode: 'TDMNPB',
    mapCoords: { x: 145, y: 155 },
    gpsCoords: { lng: 103.9148, lat: 21.3283 },
    biome: 'NORTH_HIGHLAND',
    biomeLabel: 'Tây Bắc Núi Cao (Á nhiệt đới)',
    climateSubtitle: 'Vùng núi cao Tây Bắc • Khí hậu cận nhiệt đới ôn hòa • Mộc Châu',
    spotlightHeading: 'Hương Vị Địa Đầu Tây Bắc',
    storyDescription:
      'Sơn La nổi tiếng với thung lũng Cà phê Arabica Mường Ảng ở độ cao trên 1.000m, Mận hậu Mộc Châu sấy dẻo và Chè Shan Tuyết cổ thụ Suối Tọ ngậm sương mù. 100% vùng nguyên liệu liên kết hợp tác xã đạt chuẩn VietGAP & GlobalGAP, bảo hộ chỉ dẫn địa lý toàn cầu.',
    materialAreaHa: '12.500',
    defaultStarTier: 5,
  },
  HN: {
    provinceCode: 'HN',
    provinceName: 'Thành phố Hà Nội',
    regionCode: 'DBSH',
    mapCoords: { x: 195, y: 145 },
    gpsCoords: { lng: 105.8542, lat: 21.0285 },
    biome: 'FERTILE_ALLUVIAL',
    biomeLabel: 'Phù Sa Màu Mỡ (Sông Hồng)',
    climateSubtitle: 'Đồng bằng sông Hồng • Đất trăm nghề thủ công truyền thống • Thăng Long',
    spotlightHeading: 'Tinh Hoa Làng Nghề Thủ Đô',
    storyDescription:
      'Hà Nội dẫn đầu cả nước về số lượng sản phẩm OCOP đạt chuẩn 4 và 5 sao, kết tinh từ các làng nghề trứ danh như Gốm sứ Bát Tràng, Trà sen Quảng An, Cốm Mễ Trì, Miến dong Minh Khai với bề dày hàng trăm năm giữ lửa văn hóa ẩm thực.',
    materialAreaHa: '18.200',
    defaultStarTier: 5,
  },
  LC: {
    provinceCode: 'LC',
    provinceName: 'Tỉnh Lào Cai',
    regionCode: 'TDMNPB',
    mapCoords: { x: 155, y: 105 },
    gpsCoords: { lng: 103.9707, lat: 22.4856 },
    biome: 'NORTH_HIGHLAND',
    biomeLabel: 'Tây Bắc Núi Cao (Mây ngàn Sa Pa)',
    climateSubtitle: 'Núi cao Hoàng Liên Sơn • Ôn đới mát mẻ quanh năm • Sa Pa & Bắc Hà',
    spotlightHeading: 'Dược Liệu & Nông Sản Mây Ngàn',
    storyDescription:
      'Vùng núi tuyết Sa Pa và cao nguyên trắng Bắc Hà là cái nôi của Mận Tam Hoa, Tương ớt Mường Khương lên men tự nhiên và các loài thảo dược quý ngâm mật ong rừng như Đương quy, Atiso, Sâm Fansipan thượng hạng.',
    materialAreaHa: '9.800',
    defaultStarTier: 5,
  },
  TQ: {
    provinceCode: 'TQ',
    provinceName: 'Tỉnh Tuyên Quang',
    regionCode: 'TDMNPB',
    mapCoords: { x: 185, y: 115 },
    gpsCoords: { lng: 105.2144, lat: 21.8236 },
    biome: 'NORTH_HIGHLAND',
    biomeLabel: 'Đồi Chè & Cam Sành Vùng Chiến Khu',
    climateSubtitle: 'Miền núi phía Bắc • Nguồn nước trong lành sông Lô • Hàm Yên',
    spotlightHeading: 'Vị Ngọt Cam Sành & Hương Chè Sông Lô',
    storyDescription:
      'Thủ phủ Cam sành Hàm Yên mọng nước, Bưởi ngọt Soi Hà cùng Trà Shan tuyết Lũng Phìn cổ thụ ngậm sương non, được bà con Hợp tác xã canh tác hữu cơ chuẩn VietGAP tạo nên hương vị đặc sản nức tiếng gần xa.',
    materialAreaHa: '10.500',
    defaultStarTier: 5,
  },
  QN: {
    provinceCode: 'QN',
    provinceName: 'Tỉnh Quảng Ninh',
    regionCode: 'TDMNPB',
    mapCoords: { x: 235, y: 140 },
    gpsCoords: { lng: 107.2925, lat: 21.0064 },
    biome: 'COASTAL_CENTRAL',
    biomeLabel: 'Vùng Biển Đảo & Miền Đông OCOP Tiên Phong',
    climateSubtitle: 'Ven biển Đông Bắc • Đất mặn mòi hải sản & Trà hoa vàng Ba Chẽ',
    spotlightHeading: 'Địa Đầu Khởi Xướng Phong Trào OCOP',
    storyDescription:
      'Quảng Ninh là chiếc nôi khởi xướng chương trình OCOP tại Việt Nam. Nơi đây hội tụ Chả mực Hạ Long giã tay, Trà hoa vàng Ba Chẽ mệnh danh nữ hoàng trà dược liệu và Nếp cái hoa vàng Đông Triều thơm dẻo đậm đà.',
    materialAreaHa: '14.100',
    defaultStarTier: 5,
  },
  DN: {
    provinceCode: 'DN',
    provinceName: 'Thành phố Đà Nẵng',
    regionCode: 'BTB_DHMT',
    mapCoords: { x: 245, y: 350 },
    gpsCoords: { lng: 108.2022, lat: 16.0544 },
    biome: 'COASTAL_CENTRAL',
    biomeLabel: 'Duyên Hải Miền Trung (Nắng gió Nam Hải)',
    climateSubtitle: 'Ven biển Nam Trung Bộ • Nắng gió đại ngàn Bà Nà • Hòa Vang',
    spotlightHeading: 'Hương Vị Sông Hàn & Nông Sản Xanh',
    storyDescription:
      'Đà Nẵng kết hợp tinh tế giữa nguồn hải sản khô Nam Ô truyền thống ủ chượm mặn mòi với nông nghiệp công nghệ cao Hòa Vang: Nấm linh chi hữu cơ, Bánh khô mè Cẩm Lệ và Tảo xoắn Spirulina đạt chuẩn OCOP quốc gia.',
    materialAreaHa: '6.200',
    defaultStarTier: 5,
  },
  HUE: {
    provinceCode: 'HUE',
    provinceName: 'Thành phố Huế',
    regionCode: 'BTB_DHMT',
    mapCoords: { x: 235, y: 310 },
    gpsCoords: { lng: 107.5909, lat: 16.4637 },
    biome: 'COASTAL_CENTRAL',
    biomeLabel: 'Cố Đô Sông Hương (Ẩm thực Cung đình)',
    climateSubtitle: 'Bắc Trung Bộ • Vùng đệm đầm phá Tam Giang • Phong Điền',
    spotlightHeading: 'Tinh Hoa Hương Vị Ẩm Thực Cung Đình',
    storyDescription:
      'Đặc sản cố đô lắng đọng trong Tinh dầu tràm tiến vua, Trà sen Cung đình Huế sấy thăng hoa, Mè xửng giòn rụm và Tỏi đen Lộc An giàu hoạt chất sinh học, mang trọn nét thanh tao tinh tế của miền di sản.',
    materialAreaHa: '7.600',
    defaultStarTier: 5,
  },
  DLK: {
    provinceCode: 'DLK',
    provinceName: 'Tỉnh Đắk Lắk',
    regionCode: 'TAY_NGUYEN',
    mapCoords: { x: 240, y: 490 },
    gpsCoords: { lng: 108.0383, lat: 12.6667 },
    biome: 'RED_BASALT',
    biomeLabel: 'Đất Đỏ Bazan (Tây Nguyên Đại Ngàn)',
    climateSubtitle: 'Cao nguyên Buôn Ma Thuột • Khí hậu nhiệt đới gió mùa cao nguyên',
    spotlightHeading: 'Thủ Phủ Cà Phê & Hạt Dinh Dưỡng Quốc Gia',
    storyDescription:
      'Đất đỏ Bazan màu mỡ triệu năm nuôi dưỡng những hạt Cà phê Robusta Buôn Ma Thuột chỉ dẫn địa lý toàn cầu, Hạt Mắc ca nứt vỏ Krông Năng béo bùi và Mật ong hoa cà phê nguyên chất sánh đậm hương rừng đại ngàn.',
    materialAreaHa: '32.000',
    defaultStarTier: 5,
  },
  LD: {
    provinceCode: 'LD',
    provinceName: 'Tỉnh Lâm Đồng',
    regionCode: 'TAY_NGUYEN',
    mapCoords: { x: 235, y: 550 },
    gpsCoords: { lng: 108.4583, lat: 11.9404 },
    biome: 'RED_BASALT',
    biomeLabel: 'Cao Nguyên Sương Mù & Thung Lũng Hoa',
    climateSubtitle: 'Cao nguyên Langbiang • Ôn đới mát lành 1.500m • Đà Lạt & Bảo Lộc',
    spotlightHeading: 'Thiên Đường Nông Sản Ôn Đới',
    storyDescription:
      'Lâm Đồng dẫn đầu về nông sản chế biến cao cấp: Trà Oolong Bảo Lộc sao hương thuần khiết, Hồng sấy gió công nghệ Nhật Bản, Cà phê Arabica Cầu Đất và Atiso Đà Lạt thanh lọc cơ thể chuẩn chất lượng OCOP 5 sao.',
    materialAreaHa: '28.500',
    defaultStarTier: 5,
  },
  HCM: {
    provinceCode: 'HCM',
    provinceName: 'Thành phố Hồ Chí Minh',
    regionCode: 'DONG_NAM_BO',
    mapCoords: { x: 205, y: 620 },
    gpsCoords: { lng: 106.6297, lat: 10.8231 },
    biome: 'FERTILE_ALLUVIAL',
    biomeLabel: 'Đô Thị Sinh Thái Vùng Đệm (Cần Giờ & Củ Chi)',
    climateSubtitle: 'Đông Nam Bộ • Rừng ngập mặn Cần Giờ & Vùng sinh thái Củ Chi',
    spotlightHeading: 'Nông Nghiệp Đô Thị Công Nghệ Cao',
    storyDescription:
      'Thành phố phát triển các dòng sản phẩm OCOP chế biến sâu giàu giá trị gia tăng: Yến sào Cần Giờ đảo khỉ, Nấm đông trùng hạ thảo sinh học, Mật dừa nước ngập mặn tự nhiên và Xoài cát Cần Giờ ngọt lành.',
    materialAreaHa: '8.400',
    defaultStarTier: 4,
  },
  DT: {
    provinceCode: 'DT',
    provinceName: 'Tỉnh Đồng Tháp',
    regionCode: 'DBSCL',
    mapCoords: { x: 175, y: 650 },
    gpsCoords: { lng: 105.6322, lat: 10.4578 },
    biome: 'FERTILE_ALLUVIAL',
    biomeLabel: 'Phù Sa Màu Mỡ (Mê Kông & Đồng Sen)',
    climateSubtitle: 'Đồng bằng sông Cửu Long • Đất sen hồng ngập nước • Sa Đéc',
    spotlightHeading: 'Hương Sắc Sen Hồng & Xứ Sở Làng Bột',
    storyDescription:
      'Đồng Tháp nổi danh với chuỗi giá trị từ Cây Sen: Hạt sen sấy giòn ăn liền, Trà lá sen thanh nhiệt, Củ sen chua ngọt và Bột gạo làng nghề Sa Đéc trăm năm làm nên sợi hủ tiếu dai ngon đạt OCOP quốc gia.',
    materialAreaHa: '16.700',
    defaultStarTier: 5,
  },
  CT: {
    provinceCode: 'CT',
    provinceName: 'Thành phố Cần Thơ',
    regionCode: 'DBSCL',
    mapCoords: { x: 165, y: 675 },
    gpsCoords: { lng: 105.7469, lat: 10.0452 },
    biome: 'FERTILE_ALLUVIAL',
    biomeLabel: 'Tây Đô Sông Nước Miệt Vườn',
    climateSubtitle: 'Trọng điểm Đồng bằng sông Cửu Long • Phù sa sông Hậu • Phong Điền',
    spotlightHeading: 'Thủ Phủ Tây Đô Hoa Trái Quanh Năm',
    storyDescription:
      'Nơi hội tụ gạo ST25 trứ danh miền Tây Nam Bộ, Bánh tét lá cẩm Cần Thơ sắc màu tự nhiên, Rượu mận Sáu Tia lên men thủ công và Trà mãng cầu xiêm đậm đà dinh dưỡng được kiểm định nghiêm ngặt.',
    materialAreaHa: '13.900',
    defaultStarTier: 4,
  },
  CM: {
    provinceCode: 'CM',
    provinceName: 'Tỉnh Cà Mau',
    regionCode: 'DBSCL',
    mapCoords: { x: 145, y: 745 },
    gpsCoords: { lng: 105.1524, lat: 9.1769 },
    biome: 'FERTILE_ALLUVIAL',
    biomeLabel: 'Đất Mũi Cực Nam (Rừng Đước & Biển Tây)',
    climateSubtitle: 'Địa đầu cực Nam Tổ quốc • Rừng tràm U Minh & Vùng triều bãi bồi',
    spotlightHeading: 'Vị Mặn Mòi Đất Mũi & Mật Ong Rừng U Minh',
    storyDescription:
      'Cà Mau tự hào với Tôm khô sinh thái Rạch Gốc nõn đỏ tự nhiên, Cua biển Năm Căn chắc ngọt nức tiếng, Ba khía muối Rạch Gốc và Mật ong hoa tràm U Minh hạ nguyên chất gác kèo truyền thống.',
    materialAreaHa: '22.000',
    defaultStarTier: 5,
  },
  BN: {
    provinceCode: 'BN',
    provinceName: 'Tỉnh Bắc Ninh',
    regionCode: 'DBSH',
    mapCoords: { x: 205, y: 135 },
    gpsCoords: { lng: 106.0743, lat: 21.1861 },
    biome: 'FERTILE_ALLUVIAL',
    biomeLabel: 'Vùng Đất Kinh Bắc Văn Hiến',
    climateSubtitle: 'Đồng bằng sông Cầu • Làng nghề truyền thống Kinh Bắc • Thuận Thành',
    spotlightHeading: 'Hương Vị Đồng Quê Kinh Bắc',
    storyDescription:
      'Vùng đất quan họ với Nem Bùi Ninh Xá gia truyền, Tỏi đen Lương Tài giàu dinh dưỡng và các sản phẩm thảo dược hữu cơ chất lượng cao được chuẩn hóa OCOP 4 sao.',
    materialAreaHa: '5.600',
    defaultStarTier: 4,
  },
  HP: {
    provinceCode: 'HP',
    provinceName: 'Thành phố Hải Phòng',
    regionCode: 'DBSH',
    mapCoords: { x: 225, y: 155 },
    gpsCoords: { lng: 106.6881, lat: 20.8449 },
    biome: 'COASTAL_CENTRAL',
    biomeLabel: 'Vùng Biển Cửa Biển Bạch Đằng & Đảo Cát Bà',
    climateSubtitle: 'Ven biển Bắc Bộ • Đảo sinh quyển Cát Bà & Vịnh Lan Hạ',
    spotlightHeading: 'Mặn Mòi Nước Mắm Cát Hải Cổ Truyền',
    storyDescription:
      'Nước mắm Cát Hải ủ chượm cá cơm biển sâu theo phương pháp gài nén truyền thống trăm năm, Mật ong hoa rừng ngập mặn Cát Bà thơm ngát hương hoa dại.',
    materialAreaHa: '8.200',
    defaultStarTier: 5,
  },
  HY: {
    provinceCode: 'HY',
    provinceName: 'Tỉnh Hưng Yên',
    regionCode: 'DBSH',
    mapCoords: { x: 205, y: 165 },
    gpsCoords: { lng: 106.0511, lat: 20.6464 },
    biome: 'FERTILE_ALLUVIAL',
    biomeLabel: 'Phù Sa Sông Hồng (Phố Hiến Ngàn Năm)',
    climateSubtitle: 'Đồng bằng sông Hồng • Vùng thâm canh nhãn lồng trứ danh • Khoái Châu',
    spotlightHeading: 'Đệ Nhất Nhãn Lồng Tiến Vua',
    storyDescription:
      'Hưng Yên trứ danh với Long nhãn Phố Hiến sấy vàng óng ả ngọt thanh, Hạt sen lồng sấy dẻo và Tinh bột nghệ đỏ Chí Tân đạt hàm lượng curcumin cao kỷ lục.',
    materialAreaHa: '11.300',
    defaultStarTier: 5,
  },
  NB: {
    provinceCode: 'NB',
    provinceName: 'Tỉnh Ninh Bình',
    regionCode: 'DBSH',
    mapCoords: { x: 195, y: 195 },
    gpsCoords: { lng: 105.9745, lat: 20.2506 },
    biome: 'NORTH_HIGHLAND',
    biomeLabel: 'Vùng Đất Cố Đô Hoa Lư & Núi Đá Vôi',
    climateSubtitle: 'Chuyển tiếp châu thổ Sông Hồng • Quần thể Tràng An di sản thế giới',
    spotlightHeading: 'Cơm Cháy Cố Đô & Tinh Túy Tràng An',
    storyDescription:
      'Cơm cháy chà bông truyền thống, Rượu nếp cái hoa vàng Kim Sơn hạ thổ chum sành và Trà thảo dược hoa vàng Cúc Phương nguyên sơ tinh khiết.',
    materialAreaHa: '7.900',
    defaultStarTier: 4,
  },
  PT: {
    provinceCode: 'PT',
    provinceName: 'Tỉnh Phú Thọ',
    regionCode: 'DBSH',
    mapCoords: { x: 175, y: 135 },
    gpsCoords: { lng: 105.2144, lat: 21.3228 },
    biome: 'NORTH_HIGHLAND',
    biomeLabel: 'Đất Tổ Hùng Vương (Đồi Chè Bát Úp)',
    climateSubtitle: 'Trung du Bắc Bộ • Đồi chè xanh mướt ngút ngàn • Thanh Sơn & Tân Sơn',
    spotlightHeading: 'Búp Chè Đất Tổ & Thịt Chua Thanh Sơn',
    storyDescription:
      'Thịt chua Thanh Sơn lên men thính gạo truyền thống người Mường, Mì gạo Hùng Lô phơi nắng gió tự nhiên và Chè búp tím Thanh Ba đậm vị mộc mạc.',
    materialAreaHa: '12.100',
    defaultStarTier: 4,
  },
  CB: {
    provinceCode: 'CB',
    provinceName: 'Tỉnh Cao Bằng',
    regionCode: 'TDMNPB',
    mapCoords: { x: 205, y: 85 },
    gpsCoords: { lng: 106.2625, lat: 22.6667 },
    biome: 'NORTH_HIGHLAND',
    biomeLabel: 'Non Nước Cao Bằng Công Viên Địa Chất',
    climateSubtitle: 'Vùng núi cao biên giới Đông Bắc • Thác Bản Giốc & Trùng Khánh',
    spotlightHeading: 'Hạt Dẻ Trùng Khánh & Miến Dong Phia Đén',
    storyDescription:
      'Hạt dẻ Trùng Khánh thơm ngậy nướng than hồng, Miến dong nguyên chất Phia Đén sợi dai giòn không nát và Thạch đen Thạch An thanh mát tự nhiên.',
    materialAreaHa: '9.400',
    defaultStarTier: 5,
  },
  LS: {
    provinceCode: 'LS',
    provinceName: 'Tỉnh Lạng Sơn',
    regionCode: 'TDMNPB',
    mapCoords: { x: 225, y: 110 },
    gpsCoords: { lng: 106.7622, lat: 21.8533 },
    biome: 'NORTH_HIGHLAND',
    biomeLabel: 'Xứ Lạng Biên Cương & Vùng Hồi Trứ Danh',
    climateSubtitle: 'Vùng núi đá Đông Bắc • Cửa khẩu mậu dịch • Chi Lăng & Bình Gia',
    spotlightHeading: 'Hồi Xứ Lạng & Quả Na Chi Lăng',
    storyDescription:
      'Thủ phủ Hoa hồi Lạng Sơn xuất khẩu khắp năm châu, Na dai Chi Lăng vươn mình trên vách đá vôi và Vịt quay Mác mật da giòn thơm nức lòng du khách.',
    materialAreaHa: '15.600',
    defaultStarTier: 5,
  },
  LCH: {
    provinceCode: 'LCH',
    provinceName: 'Tỉnh Lai Châu',
    regionCode: 'TDMNPB',
    mapCoords: { x: 125, y: 115 },
    gpsCoords: { lng: 103.4642, lat: 22.3956 },
    biome: 'NORTH_HIGHLAND',
    biomeLabel: 'Đỉnh Mây Sìn Hồ & Sâm Lai Châu',
    climateSubtitle: 'Núi cao hiểm trở Tây Bắc • Khí hậu quanh năm sương phủ 1.800m',
    spotlightHeading: 'Quốc Bảo Sâm Lai Châu & Trà Cổ Thụ',
    storyDescription:
      'Sâm Lai Châu với hàm lượng saponin vượt trội, Trà Shan tuyết cổ thụ nghìn năm Tủa Chùa và Mật ong hoa rừng Sìn Hồ ngọt đượm hương hoa dại.',
    materialAreaHa: '6.800',
    defaultStarTier: 5,
  },
  DB: {
    provinceCode: 'DB',
    provinceName: 'Tỉnh Điện Biên',
    regionCode: 'TDMNPB',
    mapCoords: { x: 115, y: 155 },
    gpsCoords: { lng: 103.0188, lat: 21.3869 },
    biome: 'NORTH_HIGHLAND',
    biomeLabel: 'Thung Lũng Lòng Chảo Mường Thanh',
    climateSubtitle: 'Tây Bắc xa xôi • Cánh đồng lúa phì nhiêu lớn nhất Tây Bắc',
    spotlightHeading: 'Hạt Gạo Mường Thanh & Thịt Trâu Gác Bếp',
    storyDescription:
      'Gạo Điện Biên dẻo thơm nức tiếng từ cánh đồng Mường Thanh lịch sử, Thịt trâu gác bếp đậm vị mắc khén hạt dổi rừng nồng ấm tình người Tây Bắc.',
    materialAreaHa: '11.800',
    defaultStarTier: 5,
  },
  TN: {
    provinceCode: 'TN',
    provinceName: 'Tỉnh Thái Nguyên',
    regionCode: 'TDMNPB',
    mapCoords: { x: 195, y: 120 },
    gpsCoords: { lng: 105.8442, lat: 21.5928 },
    biome: 'NORTH_HIGHLAND',
    biomeLabel: 'Đệ Nhất Danh Trà Đất Việt',
    climateSubtitle: 'Vùng đồi trung du • Thổ nhưỡng sỏi đỏ pha sét • Tân Cương',
    spotlightHeading: 'Đệ Nhất Danh Trà Tân Cương',
    storyDescription:
      'Trà đinh Tân Cương sao suốt thủ công búp nõn móc câu, nước xanh vàng óng ánh tiền chát hậu ngọt sâu lắng, đạt chứng nhận OCOP 5 sao quốc gia.',
    materialAreaHa: '20.500',
    defaultStarTier: 5,
  },
  TH: {
    provinceCode: 'TH',
    provinceName: 'Tỉnh Thanh Hóa',
    regionCode: 'BTB_DHMT',
    mapCoords: { x: 185, y: 220 },
    gpsCoords: { lng: 105.7852, lat: 19.8067 },
    biome: 'COASTAL_CENTRAL',
    biomeLabel: 'Xứ Thanh Đất Rộng Sông Sâu',
    climateSubtitle: 'Bắc Trung Bộ • Vùng chuyển tiếp núi rừng và đồng bằng ven biển',
    spotlightHeading: 'Nem Chua Xứ Thanh & Nước Mắm Ba Làng',
    storyDescription:
      'Nem chua Thanh Hóa vị chua thanh thơm lừng lá ổi tỏi ớt, Nước mắm cá cơm Ba Làng thơm nồng đượm đà và Chè đắng Thạch Thành giải nhiệt ngày hè.',
    materialAreaHa: '16.400',
    defaultStarTier: 4,
  },
  NA: {
    provinceCode: 'NA',
    provinceName: 'Tỉnh Nghệ An',
    regionCode: 'BTB_DHMT',
    mapCoords: { x: 180, y: 250 },
    gpsCoords: { lng: 105.6813, lat: 18.6734 },
    biome: 'COASTAL_CENTRAL',
    biomeLabel: 'Xứ Nghệ Nắng Gió Khí Chất Kiên Cường',
    climateSubtitle: 'Bắc Trung Bộ • Gió Lào rực lửa • Vùng thảo dược miền Tây Nghệ An',
    spotlightHeading: 'Cam Xã Đoài & Nhút Thanh Chương',
    storyDescription:
      'Cam Xã Đoài hương thơm quyến rũ ngọt mát lòng người, Trà hoa vàng Quỳ Châu thu hái tự nhiên và Tương Nam Đàn đậm đà hạt đỗ tương béo ngậy.',
    materialAreaHa: '18.900',
    defaultStarTier: 5,
  },
  HT: {
    provinceCode: 'HT',
    provinceName: 'Tỉnh Hà Tĩnh',
    regionCode: 'BTB_DHMT',
    mapCoords: { x: 195, y: 275 },
    gpsCoords: { lng: 105.9059, lat: 18.3429 },
    biome: 'COASTAL_CENTRAL',
    biomeLabel: 'Núi Hồng Sông La Nặng Nghĩa Tình',
    climateSubtitle: 'Bắc Trung Bộ • Đất phù sa ven sông Ngàn Phố & Hương Sơn',
    spotlightHeading: 'Bưởi Phúc Trạch & Nhung Hươu Hương Sơn',
    storyDescription:
      'Bưởi Phúc Trạch tép mọng ngọt mát không he đắng, Kẹo cu đơ Hà Tĩnh giòn rụm mật mía gừng cay và Nhung hươu Hương Sơn đại bổ cho sức khỏe.',
    materialAreaHa: '11.200',
    defaultStarTier: 5,
  },
  QT: {
    provinceCode: 'QT',
    provinceName: 'Tỉnh Quảng Trị',
    regionCode: 'BTB_DHMT',
    mapCoords: { x: 215, y: 295 },
    gpsCoords: { lng: 107.1855, lat: 16.75 },
    biome: 'COASTAL_CENTRAL',
    biomeLabel: 'Vùng Đất Lửa Đang Vươn Mình',
    climateSubtitle: 'Bắc Trung Bộ • Vùng cát trắng ven biển & Đồi đất đỏ Khe Sanh',
    spotlightHeading: 'Cà Phê Khe Sanh & Cao Cà Gai Leo',
    storyDescription:
      'Cà phê Arabica Khe Sanh vươn tầm quốc tế, Cao chè vằng La Vang lợi sữa thanh nhiệt và Tiêu Cùa cay nồng đậm đà thổ nhưỡng đất lửa miền Trung.',
    materialAreaHa: '8.700',
    defaultStarTier: 4,
  },
  QNG: {
    provinceCode: 'QNG',
    provinceName: 'Tỉnh Quảng Ngãi',
    regionCode: 'BTB_DHMT',
    mapCoords: { x: 255, y: 390 },
    gpsCoords: { lng: 108.7923, lat: 15.1205 },
    biome: 'COASTAL_CENTRAL',
    biomeLabel: 'Vương Quốc Tỏi Lý Sơn & Quế Trà Bồng',
    climateSubtitle: 'Duyên hải Nam Trung Bộ • Đảo núi lửa Lý Sơn & Rừng già Trà Bồng',
    spotlightHeading: 'Vương Quốc Tỏi Đảo Lý Sơn & Quế Trà Bồng',
    storyDescription:
      'Tỏi cô đơn Lý Sơn trồng trên đất cát san hô núi lửa độc nhất vô nhị, Quế Trà Bồng lượng tinh dầu cao số một Việt Nam và Kẹo gương ngọt thơm giòn tan.',
    materialAreaHa: '13.300',
    defaultStarTier: 5,
  },
  KH: {
    provinceCode: 'KH',
    provinceName: 'Tỉnh Khánh Hòa',
    regionCode: 'BTB_DHMT',
    mapCoords: { x: 265, y: 460 },
    gpsCoords: { lng: 109.1967, lat: 12.2388 },
    biome: 'COASTAL_CENTRAL',
    biomeLabel: 'Xứ Sở Trầm Hương & Yến Sào Biển Đảo',
    climateSubtitle: 'Nam Trung Bộ • Vịnh biển Nha Trang ngập nắng • Đảo yến tự nhiên',
    spotlightHeading: 'Yến Sào Hòn Nội & Nước Mắm Nha Trang',
    storyDescription:
      'Yến sào Khánh Hòa đảo yến thiên nhiên đạt phẩm cấp hảo hạng thế giới, Trầm hương Vạn Giã tỏa hương thơm ngát và Xoài cát Cam Lâm chín vàng ngọt lịm.',
    materialAreaHa: '10.800',
    defaultStarTier: 5,
  },
  GL: {
    provinceCode: 'GL',
    provinceName: 'Tỉnh Gia Lai',
    regionCode: 'TAY_NGUYEN',
    mapCoords: { x: 240, y: 440 },
    gpsCoords: { lng: 108, lat: 13.9833 },
    biome: 'RED_BASALT',
    biomeLabel: 'Đất Đỏ Phố Núi Pleiku & Biển Hồ',
    climateSubtitle: 'Bắc Tây Nguyên • Độ cao 800m khí hậu mát lành • Chư Sê & Đak Đoa',
    spotlightHeading: 'Hồ Tiêu Chư Sê & Cà Phê Gia Lai',
    storyDescription:
      'Hồ tiêu Chư Sê hạt mẩy cay nồng xuất khẩu, Bò một nắng Krông Pa muối kiến vàng thơm ngậy và Mật ong rừng hoa cà phê đại ngàn Gia Lai thơm phức.',
    materialAreaHa: '24.200',
    defaultStarTier: 5,
  },
  DNA: {
    provinceCode: 'DNA',
    provinceName: 'Tỉnh Đồng Nai',
    regionCode: 'DONG_NAM_BO',
    mapCoords: { x: 220, y: 590 },
    gpsCoords: { lng: 106.8427, lat: 10.9574 },
    biome: 'RED_BASALT',
    biomeLabel: 'Vùng Đất Miệt Vườn Cây Trái Miền Đông',
    climateSubtitle: 'Đông Nam Bộ • Đất đỏ bazan phì nhiêu • Long Khánh & Vĩnh Cửu',
    spotlightHeading: 'Thủ Phủ Trái Cây Miền Đông & Bưởi Tân Triều',
    storyDescription:
      'Bưởi đường lá cam Tân Triều mọng nước thanh mát, Rượu bưởi Tân Triều độc đáo thắt eo hồ lô và Hạt điều Long Khánh bùi béo giòn rụm.',
    materialAreaHa: '17.500',
    defaultStarTier: 4,
  },
  TNIN: {
    provinceCode: 'TNIN',
    provinceName: 'Tỉnh Tây Ninh',
    regionCode: 'DONG_NAM_BO',
    mapCoords: { x: 190, y: 590 },
    gpsCoords: { lng: 106.0989, lat: 11.3129 },
    biome: 'FERTILE_ALLUVIAL',
    biomeLabel: 'Dưới Chân Núi Bà Đen Hùng Vĩ',
    climateSubtitle: 'Đông Nam Bộ • Nắng ấm phương Nam • Núi Bà Đen & Gò Dầu',
    spotlightHeading: 'Muối Tôm Tây Ninh & Bánh Tráng Trảng Bàng',
    storyDescription:
      'Muối tôm Tây Ninh giã tay hạt giòn đỏ au hương vị khó quên, Bánh tráng phơi sương Trảng Bàng di sản văn hóa phi vật thể và Mãng cầu Bà Đen dai ngọt mát lành.',
    materialAreaHa: '14.800',
    defaultStarTier: 4,
  },
  AG: {
    provinceCode: 'AG',
    provinceName: 'Tỉnh An Giang',
    regionCode: 'DBSCL',
    mapCoords: { x: 145, y: 645 },
    gpsCoords: { lng: 105.4185, lat: 10.3759 },
    biome: 'FERTILE_ALLUVIAL',
    biomeLabel: 'Vùng Đất Bảy Núi Thất Sơn & Cây Thốt Nốt',
    climateSubtitle: 'Đầu nguồn Cửu Long • Vùng bán sơn địa Thất Sơn • Tri Tôn & Châu Đốc',
    spotlightHeading: 'Đường Thốt Nốt Thất Sơn & Mắm Châu Đốc',
    storyDescription:
      'Đường thốt nốt nguyên chất nướng bánh thơm nức mũi, Gạo thơm Nàng Nhen Thất Sơn dẻo thơm và Mắm cá lóc Châu Đốc ủ lu truyền thống ba đời.',
    materialAreaHa: '15.200',
    defaultStarTier: 5,
  },
  VL: {
    provinceCode: 'VL',
    provinceName: 'Tỉnh Vĩnh Long',
    regionCode: 'DBSCL',
    mapCoords: { x: 180, y: 675 },
    gpsCoords: { lng: 105.9745, lat: 10.2537 },
    biome: 'FERTILE_ALLUVIAL',
    biomeLabel: 'Vùng Đất Cù Lao Cây Lành Trái Ngọt',
    climateSubtitle: 'Giữa hai dòng Tiền Giang & Hậu Giang • Phù sa bồi đắp quanh năm',
    spotlightHeading: 'Bưởi Năm Roi Bình Minh & Khoai Lang Bình Tân',
    storyDescription:
      'Bưởi Năm Roi Bình Minh không hạt ngọt thanh chấm muối ớt, Khoai lang tím Bình Tân xuất khẩu Nhật Bản và Cam sành Tam Bình tép đỏ ngọt đậm đà.',
    materialAreaHa: '16.100',
    defaultStarTier: 5,
  },
};

export const DEFAULT_PROVINCE_CODE = 'SL';

export function getProvinceGeoMetadata(code: string): ProvinceGeoMetadata {
  return (
    PROVINCE_GEO_METADATA_MAP[code] ?? {
      provinceCode: code,
      provinceName: `Tỉnh thành ${code}`,
      regionCode: 'TDMNPB',
      mapCoords: { x: 200, y: 400 },
      gpsCoords: PROVINCE_GPS_MAP[code] ?? { lng: 107.5, lat: 16.0 },
      biome: 'FERTILE_ALLUVIAL',
      biomeLabel: 'Vùng Canh Tác Nông Nghiệp OCOP',
      climateSubtitle: 'Vùng canh tác đặc sản địa phương Việt Nam',
      spotlightHeading: 'Đặc Sản Nông Nghiệp Bản Địa',
      storyDescription:
        'Sản phẩm được nuôi trồng và chế biến theo quy trình an toàn, bảo tồn giống bản địa và liên kết chặt chẽ cùng các hợp tác xã nông nghiệp địa phương.',
      materialAreaHa: '5.000',
      defaultStarTier: 4,
    }
  );
}
