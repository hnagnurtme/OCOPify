import { Pool } from 'pg';

import { loadEnvFile, validateEnv } from '@/config/index.js';

/**
 * Curated packaging, shipping and specification data for the Dr. Trung showcase
 * products. `seed-master-data` only writes a placeholder variant ("Quy cách tiêu chuẩn",
 * all packaging columns null) and `seed-cart` guesses by keyword, so a "Hộp 15g" of
 * cordyceps ended up as a "Túi zip 500g". This script overwrites both with values that
 * match each product.
 *
 * Keyed by the dataset product id, which is the numeric suffix of the product slug.
 * Weights and boxes are estimates for demo data, not measurements.
 * Idempotent; run after `db:seed-master` and `db:seed-cart`. Uses MIGRATION_DATABASE_URL.
 */
interface PackagingDef {
  variantName: string;
  unitLabel: string;
  netWeightGrams: number;
  grossWeightGrams: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  shelfLifeDays: number;
  packagingSpec: string;
  isFragile: boolean;
  attributes: { key: string; label: string; value: string; unit?: string }[];
  specifications: { key: string; label: string; value: string }[];
}

const STORAGE_DRY = 'Bảo quản nơi khô ráo, thoáng mát, tránh ánh nắng trực tiếp';

function cordyceps(
  variantName: string,
  netGrams: number,
  grossGrams: number,
  box: [number, number, number],
  grade: string,
): PackagingDef {
  return {
    variantName,
    unitLabel: 'Hộp',
    netWeightGrams: netGrams,
    grossWeightGrams: grossGrams,
    lengthCm: box[0],
    widthCm: box[1],
    heightCm: box[2],
    shelfLifeDays: 730,
    packagingSpec: `Hộp giấy cứng, ${String(netGrams)}g đông trùng hạ thảo sấy thăng hoa đựng trong hũ kín kèm gói hút ẩm`,
    isFragile: false,
    attributes: [
      { key: 'net_weight', label: 'Khối lượng tịnh', value: String(netGrams), unit: 'g' },
      { key: 'grade', label: 'Phân loại', value: grade },
      { key: 'processing', label: 'Chế biến', value: 'Sấy thăng hoa' },
    ],
    specifications: [
      { key: 'ingredients', label: 'Thành phần', value: 'Đông trùng hạ thảo sấy thăng hoa' },
      { key: 'shelf_life', label: 'Hạn sử dụng', value: '24 tháng kể từ ngày sản xuất' },
      { key: 'storage', label: 'Hướng dẫn bảo quản', value: STORAGE_DRY },
      { key: 'origin', label: 'Xuất xứ', value: 'Đà Nẵng, Việt Nam' },
    ],
  };
}

function giftSet(
  items: string,
  count: number,
  grossGrams: number,
  box: [number, number, number],
  fragile: boolean,
): PackagingDef {
  return {
    variantName: `Hộp quà ${String(count)} món`,
    unitLabel: 'Hộp quà',
    netWeightGrams: Math.round(grossGrams * 0.65),
    grossWeightGrams: grossGrams,
    lengthCm: box[0],
    widthCm: box[1],
    heightCm: box[2],
    shelfLifeDays: 180,
    packagingSpec: `Hộp quà nam châm kèm túi xách, gồm ${items}`,
    isFragile: fragile,
    attributes: [
      { key: 'item_count', label: 'Số món trong set', value: String(count), unit: 'món' },
      { key: 'contents', label: 'Thành phần set', value: items },
      { key: 'packaging', label: 'Đóng gói', value: 'Hộp nam châm cứng kèm túi xách' },
    ],
    specifications: [
      { key: 'contents', label: 'Thành phần set quà', value: items },
      {
        key: 'shelf_life',
        label: 'Hạn sử dụng',
        value: '6 tháng kể từ ngày sản xuất (theo món ngắn hạn nhất)',
      },
      { key: 'storage', label: 'Hướng dẫn bảo quản', value: STORAGE_DRY },
      { key: 'invoice', label: 'Hóa đơn', value: 'Có xuất hóa đơn VAT cho doanh nghiệp' },
    ],
  };
}

const PACKAGING: Record<number, PackagingDef> = {
  13: cordyceps('Hộp 15g', 15, 85, [11, 8, 5], 'Cao cấp'),
  14: cordyceps('Hộp 15g', 15, 85, [11, 8, 5], 'Đặc biệt'),
  15: cordyceps('Hộp 30g', 30, 140, [12, 9, 6], 'Đặc biệt'),
  20: giftSet('hộp trà thảo mộc, bánh khô mè, gừng viên, táo đỏ', 4, 1100, [30, 22, 9], false),
  31: giftSet('trà Tô Diệp Thảo, bánh khô mè trắng, táo đỏ', 3, 900, [28, 20, 8], false),
  40: giftSet('hộp trà thảo mộc, bánh khô mè, táo đỏ', 3, 1000, [28, 20, 9], false),
  53: giftSet('rượu đông trùng 25% vol, táo đỏ', 2, 1500, [30, 14, 12], true),
  23: {
    variantName: 'Hũ 300g',
    unitLabel: 'Hũ',
    netWeightGrams: 300,
    grossWeightGrams: 560,
    lengthCm: 8,
    widthCm: 8,
    heightCm: 11,
    shelfLifeDays: 730,
    packagingSpec: 'Hũ thủy tinh nắp kín, bọc xốp chống sốc',
    isFragile: true,
    attributes: [
      { key: 'net_weight', label: 'Khối lượng tịnh', value: '300', unit: 'g' },
      {
        key: 'ingredients',
        label: 'Thành phần',
        value: 'Mật ong, gừng, chanh vàng, bột tắc, muối tre Sahu',
      },
      { key: 'processing', label: 'Chế biến', value: 'Không qua gia nhiệt' },
    ],
    specifications: [
      {
        key: 'ingredients',
        label: 'Thành phần',
        value: 'Mật ong thô, gừng, chanh vàng, bột tắc, muối tre Sahu (không chứa I-ốt)',
      },
      { key: 'shelf_life', label: 'Hạn sử dụng', value: '24 tháng kể từ ngày sản xuất' },
      { key: 'storage', label: 'Hướng dẫn bảo quản', value: STORAGE_DRY },
      { key: 'warning', label: 'Lưu ý', value: 'Không dùng cho trẻ dưới 12 tháng tuổi' },
    ],
  },
  24: {
    variantName: 'Chai 300ml',
    unitLabel: 'Chai',
    netWeightGrams: 420,
    grossWeightGrams: 680,
    lengthCm: 6,
    widthCm: 6,
    heightCm: 19,
    shelfLifeDays: 730,
    packagingSpec: 'Chai thủy tinh nắp kín niêm phong, bọc xốp chống sốc',
    isFragile: true,
    attributes: [
      { key: 'volume', label: 'Dung tích', value: '300', unit: 'ml' },
      { key: 'ingredients', label: 'Thành phần', value: '100% mật ong hoa cà phê nguyên chất' },
      { key: 'origin', label: 'Vùng nguyên liệu', value: 'Tây Nguyên' },
    ],
    specifications: [
      { key: 'ingredients', label: 'Thành phần', value: '100% mật ong hoa cà phê nguyên chất' },
      { key: 'origin', label: 'Xuất xứ nguyên liệu', value: 'Tây Nguyên, Việt Nam' },
      { key: 'shelf_life', label: 'Hạn sử dụng', value: '24 tháng kể từ ngày sản xuất' },
      {
        key: 'storage',
        label: 'Hướng dẫn bảo quản',
        value: `${STORAGE_DRY}; đậy kín nắp sau khi dùng. Mật ong có thể kết tinh tự nhiên khi trời lạnh.`,
      },
    ],
  },
  58: {
    variantName: 'Hộp 21 túi lọc (42g)',
    unitLabel: 'Hộp',
    netWeightGrams: 42,
    grossWeightGrams: 95,
    lengthCm: 11,
    widthCm: 7,
    heightCm: 6,
    shelfLifeDays: 548,
    packagingSpec: 'Hộp giấy chứa 21 túi lọc, mỗi túi 2g',
    isFragile: false,
    attributes: [
      { key: 'net_weight', label: 'Khối lượng tịnh', value: '42', unit: 'g' },
      { key: 'bag_count', label: 'Số túi lọc', value: '21', unit: 'túi' },
      { key: 'bag_weight', label: 'Khối lượng mỗi túi', value: '2', unit: 'g' },
    ],
    specifications: [
      {
        key: 'ingredients',
        label: 'Thành phần',
        value: 'Đông trùng hạ thảo sấy thăng hoa 45%, thìa canh 25%, khổ qua rừng 20%, cỏ ngọt 10%',
      },
      { key: 'shelf_life', label: 'Hạn sử dụng', value: '18 tháng kể từ ngày sản xuất' },
      {
        key: 'storage',
        label: 'Hướng dẫn bảo quản',
        value: 'Nhiệt độ phòng, nơi khô ráo, thoáng mát, tránh ánh nắng trực tiếp',
      },
      { key: 'origin', label: 'Xuất xứ', value: 'Đà Nẵng, Việt Nam' },
    ],
  },
};

async function main(): Promise<void> {
  loadEnvFile();
  const env = validateEnv(process.env);
  const pool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 1 });

  try {
    let updated = 0;
    for (const [datasetId, def] of Object.entries(PACKAGING)) {
      const suffix = `%-${datasetId}`;
      const attributes = {
        unitLabel: def.unitLabel,
        customAttributes: def.attributes,
        shipping: {
          weightGrams: def.grossWeightGrams,
          lengthCm: def.lengthCm,
          widthCm: def.widthCm,
          heightCm: def.heightCm,
          ...(def.isFragile ? { isFragile: true } : {}),
        },
      };

      const result = await pool.query(
        `UPDATE product_variants pv
         SET name = $2, attributes = $3::jsonb,
             net_weight_grams = $4, gross_weight_grams = $5,
             length_cm = $6, width_cm = $7, height_cm = $8,
             shelf_life_days = $9, packaging_spec = $10, updated_at = now()
         FROM products p
         WHERE pv.product_id = p.id AND pv.is_default = true AND p.slug LIKE $1`,
        [
          suffix,
          def.variantName,
          JSON.stringify(attributes),
          def.netWeightGrams,
          def.grossWeightGrams,
          def.lengthCm,
          def.widthCm,
          def.heightCm,
          def.shelfLifeDays,
          def.packagingSpec,
        ],
      );
      await pool.query(`UPDATE products SET specifications = $2::jsonb WHERE slug LIKE $1`, [
        suffix,
        JSON.stringify(def.specifications),
      ]);
      updated += result.rowCount ?? 0;
    }
    process.stdout.write(`==> Cập nhật quy cách & vận chuyển cho ${String(updated)} biến thể.\n`);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`==> Lỗi: ${String(error)}\n`);
  process.exit(1);
});
