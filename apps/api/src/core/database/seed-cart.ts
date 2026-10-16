import { and, desc, eq, ilike, isNull, or } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { loadEnvFile, validateEnv } from '@/config/index.js';

import * as schema from './schema/index.js';

/**
 * Seed data chuyên biệt cho tính năng Giỏ hàng (Shopping Cart),
 * Thuộc tính Động JSONB cho sản phẩm OCOP, Voucher Toàn sàn và Địa chỉ giao hàng.
 *
 * Chạy bằng quyền MIGRATION_DATABASE_URL để bypass RLS một cách an toàn.
 * Tính chất: Idempotent (chạy nhiều lần không gây lỗi hoặc trùng lặp dữ liệu).
 */
async function main(): Promise<void> {
  loadEnvFile();
  const env = validateEnv(process.env);

  const pool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 1 });
  const db = drizzle(pool, { schema, casing: 'snake_case' });

  try {
    process.stdout.write('==> Bắt đầu seed dữ liệu cho Shopping Cart & OCOP JSONB Attributes...\n');

    // =========================================================================
    // 1. CẬP NHẬT THUỘC TÍNH ĐỘNG JSONB CHO TỪNG NHÓM SẢN PHẨM OCOP
    // =========================================================================
    process.stdout.write(
      '1. Cập nhật specifications (products) & attributes (product_variants)...\n',
    );

    // 1.1. Nhóm Trà / Cà phê / Bột thảo mộc
    await db
      .update(schema.products)
      .set({
        specifications: [
          {
            key: 'origin_altitude',
            label: 'Vùng nguyên liệu',
            value: 'Canh tác hữu cơ vùng cao đạt chuẩn OCOP',
          },
          {
            key: 'shelf_life',
            label: 'Hạn sử dụng',
            value: '12 tháng kể từ ngày sản xuất (cam kết còn > 70% hạn)',
          },
          {
            key: 'storage',
            label: 'Hướng dẫn bảo quản',
            value: 'Bảo quản nơi khô ráo, thoáng mát, đậy kín sau khi mở bao bì',
          },
        ],
      })
      .where(
        or(
          ilike(schema.products.name, '%trà%'),
          ilike(schema.products.name, '%cà phê%'),
          ilike(schema.products.name, '%bột%'),
        ),
      );

    await pool.query(`
      UPDATE product_variants pv
      SET
        name = CASE WHEN pv.name = 'Quy cách tiêu chuẩn' THEN 'Hộp 200g' ELSE pv.name END,
        attributes = '{
          "unitLabel": "Hộp",
          "customAttributes": [
            {"key": "net_weight", "label": "Khối lượng tịnh", "value": "200", "unit": "g"},
            {"key": "processing", "label": "Chế biến", "value": "Sao tay truyền thống • Giữ nguyên hương tự nhiên"}
          ],
          "shipping": {"weightGrams": 280, "lengthCm": 16, "widthCm": 10, "heightCm": 8}
        }'::jsonb
      FROM products p
      WHERE pv.product_id = p.id
        AND (p.name ILIKE '%trà%' OR p.name ILIKE '%cà phê%' OR p.name ILIKE '%bột%');
    `);

    // 1.2. Nhóm Yến sào / Tổ yến cao cấp
    await db
      .update(schema.products)
      .set({
        specifications: [
          { key: 'purity', label: 'Độ nguyên chất', value: '100% sợi yến thiên nhiên tuyển chọn' },
          { key: 'shelf_life', label: 'Hạn sử dụng', value: '24 tháng kể từ ngày sản xuất' },
          {
            key: 'storage',
            label: 'Hướng dẫn bảo quản',
            value: 'Nơi khô ráo, tránh ánh nắng trực tiếp',
          },
        ],
      })
      .where(ilike(schema.products.name, '%yến%'));

    await pool.query(`
      UPDATE product_variants pv
      SET
        name = CASE WHEN pv.name = 'Quy cách tiêu chuẩn' THEN 'Hộp quà 6 hũ x 70ml' ELSE pv.name END,
        attributes = '{
          "unitLabel": "Hộp quà",
          "customAttributes": [
            {"key": "pack_spec", "label": "Quy cách đóng gói", "value": "Hộp 6 hũ thủy tinh chưng sẵn (70ml/hũ)"},
            {"key": "nest_ratio", "label": "Hàm lượng yến tươi", "value": "35", "unit": "%"}
          ],
          "shipping": {"weightGrams": 950, "lengthCm": 25, "widthCm": 18, "heightCm": 9, "isFragile": true}
        }'::jsonb
      FROM products p
      WHERE pv.product_id = p.id AND p.name ILIKE '%yến%';
    `);

    // 1.3. Nhóm Bánh đặc sản / Cốm / Xôi / Bánh đa nem
    await db
      .update(schema.products)
      .set({
        specifications: [
          {
            key: 'ingredients',
            label: 'Thành phần chính',
            value: 'Nông sản bản địa chọn lọc, không chất bảo quản tổng hợp',
          },
          { key: 'shelf_life', label: 'Hạn sử dụng', value: '6 tháng kể từ ngày sản xuất' },
          {
            key: 'storage',
            label: 'Hướng dẫn bảo quản',
            value: 'Nơi thoáng mát, buộc kín miệng túi sau khi lấy bánh',
          },
        ],
      })
      .where(
        or(
          ilike(schema.products.name, '%bánh%'),
          ilike(schema.products.name, '%cốm%'),
          ilike(schema.products.name, '%xôi%'),
        ),
      );

    await pool.query(`
      UPDATE product_variants pv
      SET
        name = CASE WHEN pv.name = 'Quy cách tiêu chuẩn' THEN 'Hộp 10 cái (400g)' ELSE pv.name END,
        attributes = '{
          "unitLabel": "Hộp",
          "customAttributes": [
            {"key": "piece_count", "label": "Số lượng", "value": "10", "unit": "cái/hộp"},
            {"key": "net_weight", "label": "Khối lượng tịnh", "value": "400", "unit": "g"}
          ],
          "shipping": {"weightGrams": 480, "lengthCm": 22, "widthCm": 15, "heightCm": 7}
        }'::jsonb
      FROM products p
      WHERE pv.product_id = p.id
        AND (p.name ILIKE '%bánh%' OR p.name ILIKE '%cốm%' OR p.name ILIKE '%xôi%');
    `);

    // 1.4. Nhóm Chả cá / Xúc xích / Thực phẩm chế biến
    await db
      .update(schema.products)
      .set({
        specifications: [
          {
            key: 'meat_ratio',
            label: 'Hàm lượng nguyên liệu',
            value: '95% cá/thịt tươi nguyên chất đạt chuẩn VietGAP',
          },
          {
            key: 'shelf_life',
            label: 'Hạn sử dụng',
            value: '6 tháng ở nhiệt độ -18°C hoặc 30 ngày ở ngăn mát',
          },
          {
            key: 'storage',
            label: 'Hướng dẫn bảo quản',
            value: 'Bảo quản lạnh từ 0°C đến 4°C hoặc cấp đông',
          },
        ],
      })
      .where(or(ilike(schema.products.name, '%chả%'), ilike(schema.products.name, '%xúc xích%')));

    await pool.query(`
      UPDATE product_variants pv
      SET
        name = CASE WHEN pv.name = 'Quy cách tiêu chuẩn' THEN 'Gói hút chân không 500g' ELSE pv.name END,
        attributes = '{
          "unitLabel": "Gói",
          "customAttributes": [
            {"key": "net_weight", "label": "Khối lượng tịnh", "value": "500", "unit": "g"},
            {"key": "packaging", "label": "Đóng gói", "value": "Túi PA hút chân không giữ lạnh"}
          ],
          "shipping": {"weightGrams": 580, "lengthCm": 20, "widthCm": 15, "heightCm": 6}
        }'::jsonb
      FROM products p
      WHERE pv.product_id = p.id
        AND (p.name ILIKE '%chả%' OR p.name ILIKE '%xúc xích%');
    `);

    // 1.5. Nhóm Nước khoáng / Rượu / Dầu lạc / Mật ong
    await db
      .update(schema.products)
      .set({
        specifications: [
          {
            key: 'extraction',
            label: 'Phương pháp chế biến',
            value: 'Ép lạnh / Khai thác tự nhiên giữ nguyên khoáng chất',
          },
          { key: 'shelf_life', label: 'Hạn sử dụng', value: '18 tháng kể từ ngày sản xuất' },
          {
            key: 'storage',
            label: 'Hướng dẫn bảo quản',
            value: 'Đặt nơi thoáng mát, tránh ánh nắng trực tiếp',
          },
        ],
      })
      .where(
        or(
          ilike(schema.products.name, '%nước%'),
          ilike(schema.products.name, '%dầu%'),
          ilike(schema.products.name, '%rượu%'),
          ilike(schema.products.name, '%mật%'),
        ),
      );

    await pool.query(`
      UPDATE product_variants pv
      SET
        name = CASE WHEN pv.name = 'Quy cách tiêu chuẩn' THEN 'Chai 1 Lít' ELSE pv.name END,
        attributes = '{
          "unitLabel": "Chai",
          "customAttributes": [
            {"key": "volume", "label": "Dung tích thực", "value": "1000", "unit": "ml"},
            {"key": "container", "label": "Quy cách đóng chai", "value": "Chai nguyên sinh niêm phong màng co"}
          ],
          "shipping": {"weightGrams": 1150, "lengthCm": 28, "widthCm": 10, "heightCm": 10, "isFragile": true}
        }'::jsonb
      FROM products p
      WHERE pv.product_id = p.id
        AND (p.name ILIKE '%nước%' OR p.name ILIKE '%dầu%' OR p.name ILIKE '%rượu%' OR p.name ILIKE '%mật%');
    `);

    // 1.6. Fallback cho các sản phẩm còn lại
    await pool.query(`
      UPDATE products
      SET specifications = '[
        {"key": "standard", "label": "Tiêu chuẩn chất lượng", "value": "Chứng nhận OCOP chính ngạch • Truy xuất nguồn gốc QR"},
        {"key": "shelf_life", "label": "Hạn sử dụng", "value": "12 tháng kể từ ngày sản xuất"},
        {"key": "storage", "label": "Hướng dẫn bảo quản", "value": "Bảo quản nơi khô ráo, thoáng mát"}
      ]'::jsonb
      WHERE specifications = '[]'::jsonb;

      UPDATE product_variants
      SET
        name = CASE WHEN name = 'Quy cách tiêu chuẩn' THEN 'Túi zip 500g' ELSE name END,
        attributes = '{
          "unitLabel": "Túi",
          "customAttributes": [
            {"key": "net_weight", "label": "Khối lượng tịnh", "value": "500", "unit": "g"},
            {"key": "quality", "label": "Phân loại", "value": "Hàng tuyển chọn Loại 1"}
          ],
          "shipping": {"weightGrams": 540, "lengthCm": 22, "widthCm": 16, "heightCm": 8}
        }'::jsonb
      WHERE attributes = '{}'::jsonb;
    `);

    // =========================================================================
    // 2. SEED MÃ GIẢM GIÁ TOÀN SÀN (PLATFORM VOUCHERS) & VOUCHER HTX
    // =========================================================================
    process.stdout.write('2. Seed Platform Vouchers & Vendor Vouchers...\n');

    await pool.query(`
      INSERT INTO platform_vouchers (
        code, title, description, voucher_scope, discount_type, discount_value,
        min_order_value_minor, max_discount_minor, usage_limit, used_count,
        starts_at, expires_at, is_active
      ) VALUES
        (
          'FREESHIP_OCOP',
          'Miễn phí vận chuyển Nông sản OCOP',
          'Hỗ trợ tối đa 50.000₫ phí vận chuyển cho đơn hàng từ 150.000₫ trên toàn sàn OCOPify.',
          'SHIPPING_DISCOUNT',
          'FIXED_AMOUNT',
          50000,
          150000,
          50000,
          1000,
          12,
          now() - interval '7 days',
          now() + interval '180 days',
          true
        ),
        (
          'OCOP50K',
          'Giảm 50.000₫ đơn Đặc sản OCOP',
          'Giảm trực tiếp 50.000₫ tiền hàng cho đơn tổng từ 300.000₫ (phân bổ Pro-rata cho các HTX).',
          'ORDER_DISCOUNT',
          'FIXED_AMOUNT',
          50000,
          300000,
          50000,
          500,
          5,
          now() - interval '7 days',
          now() + interval '180 days',
          true
        ),
        (
          'OCOP10',
          'Ưu đãi 10% Đặc sản vùng miền',
          'Giảm 10% tối đa 100.000₫ cho đơn hàng từ 500.000₫.',
          'ORDER_DISCOUNT',
          'PERCENTAGE',
          10,
          500000,
          100000,
          500,
          8,
          now() - interval '7 days',
          now() + interval '180 days',
          true
        )
      ON CONFLICT (code) WHERE deleted_at IS NULL DO UPDATE SET
        discount_value = EXCLUDED.discount_value,
        min_order_value_minor = EXCLUDED.min_order_value_minor,
        max_discount_minor = EXCLUDED.max_discount_minor,
        expires_at = EXCLUDED.expires_at,
        is_active = true;
    `);

    // Voucher HTX mẫu (HTX20K) cho mọi HTX đang hoạt động
    await pool.query(`
      INSERT INTO vendor_vouchers (
        vendor_id, code, title, description, discount_type, discount_value,
        min_order_value_minor, max_discount_minor, usage_limit, used_count,
        starts_at, expires_at, is_active
      )
      SELECT DISTINCT
        v.id,
        'HTX20K',
        'Ưu đãi 20.000₫ từ Hợp tác xã',
        'Giảm 20.000₫ cho đơn hàng từ 100.000₫ mua tại gian hàng HTX.',
        'FIXED_AMOUNT',
        20000,
        100000,
        20000,
        200,
        0,
        now() - interval '3 days',
        now() + interval '90 days',
        true
      FROM vendors v
      WHERE v.deleted_at IS NULL AND v.is_active = true
      ON CONFLICT (vendor_id, code) WHERE deleted_at IS NULL DO NOTHING;
    `);

    // =========================================================================
    // 3. SEED ĐỊA CHỈ NHẬN NÔNG SẢN & GIỎ HÀNG MẪU (FIGMA 12:1336)
    // =========================================================================
    process.stdout.write('3. Seed User Addresses & Sample Cart...\n');

    const [danang] = await db
      .select({ id: schema.provinces.id, name: schema.provinces.name })
      .from(schema.provinces)
      .where(or(eq(schema.provinces.code, 'DN'), ilike(schema.provinces.name, '%Đà Nẵng%')))
      .limit(1);

    const [hanoi] = await db
      .select({ id: schema.provinces.id, name: schema.provinces.name })
      .from(schema.provinces)
      .where(or(eq(schema.provinces.code, 'HN'), ilike(schema.provinces.name, '%Hà Nội%')))
      .limit(1);

    const [freeshipVoucher] = await db
      .select({ id: schema.platformVouchers.id })
      .from(schema.platformVouchers)
      .where(
        and(
          eq(schema.platformVouchers.code, 'FREESHIP_OCOP'),
          isNull(schema.platformVouchers.deletedAt),
        ),
      )
      .limit(1);

    if (danang) {
      const targetUsers = await db
        .select({ id: schema.users.id, fullName: schema.users.fullName, email: schema.users.email })
        .from(schema.users)
        .where(
          or(
            eq(schema.users.email, 'luongvanvo10@gmail.com'),
            eq(schema.users.email, 'voluongdev@gmail.com'),
            eq(schema.users.email, 'customer@example.com'),
          ),
        );

      for (const u of targetUsers) {
        // 3.1. Địa chỉ Đà Nẵng mặc định (chuẩn Figma 12:1336)
        let [defaultAddr] = await db
          .select({ id: schema.userAddresses.id })
          .from(schema.userAddresses)
          .where(
            and(eq(schema.userAddresses.userId, u.id), eq(schema.userAddresses.isDefault, true)),
          )
          .limit(1);

        if (!defaultAddr) {
          const [inserted] = await db
            .insert(schema.userAddresses)
            .values({
              userId: u.id,
              recipientName: u.fullName || 'Võ Thành Đạt',
              recipientPhone: '0912 345 678',
              provinceId: danang.id,
              provinceName: 'TP. Đà Nẵng',
              districtName: 'Quận Liên Chiểu',
              wardName: 'Phường Hòa Khánh Bắc',
              streetAddress: 'K45/12 đường Ngô Thì Nhậm',
              isDefault: true,
            })
            .returning({ id: schema.userAddresses.id });
          defaultAddr = inserted;
        }

        // Địa chỉ phụ tại Hà Nội để test tính lại ship liên vùng khi đổi địa chỉ
        if (hanoi) {
          const [secondaryAddr] = await db
            .select({ id: schema.userAddresses.id })
            .from(schema.userAddresses)
            .where(
              and(eq(schema.userAddresses.userId, u.id), eq(schema.userAddresses.isDefault, false)),
            )
            .limit(1);

          if (!secondaryAddr) {
            await db.insert(schema.userAddresses).values({
              userId: u.id,
              recipientName: u.fullName || 'Võ Thành Đạt',
              recipientPhone: '0988 765 432',
              provinceId: hanoi.id,
              provinceName: 'Thành phố Hà Nội',
              districtName: 'Quận Cầu Giấy',
              wardName: 'Phường Dịch Vọng Hậu',
              streetAddress: 'Số 18 đường Duy Tân',
              isDefault: false,
            });
          }
        }

        // 3.2. Giỏ hàng mẫu (Cart & Cart Items)
        let [userCart] = await db
          .select({ id: schema.carts.id })
          .from(schema.carts)
          .where(eq(schema.carts.userId, u.id))
          .limit(1);

        if (!userCart) {
          const [insertedCart] = await db
            .insert(schema.carts)
            .values({
              userId: u.id,
              selectedAddressId: defaultAddr?.id ?? null,
              appliedPlatformVoucherId: freeshipVoucher?.id ?? null,
            })
            .returning({ id: schema.carts.id });
          userCart = insertedCart;
        }

        if (!userCart) {
          continue;
        }

        // Lấy 3 sản phẩm từ 2 HTX khác nhau đưa vào giỏ
        const existingItems = await db
          .select({ id: schema.cartItems.id })
          .from(schema.cartItems)
          .where(eq(schema.cartItems.cartId, userCart.id));

        if (existingItems.length === 0) {
          const sampleProducts = await db
            .select({
              productId: schema.products.id,
              vendorId: schema.products.vendorId,
              variantId: schema.productVariants.id,
              priceMinor: schema.productVariants.priceMinor,
            })
            .from(schema.products)
            .innerJoin(
              schema.productVariants,
              and(
                eq(schema.productVariants.productId, schema.products.id),
                eq(schema.productVariants.isDefault, true),
                isNull(schema.productVariants.deletedAt),
              ),
            )
            .where(and(eq(schema.products.status, 'PUBLISHED'), isNull(schema.products.deletedAt)))
            .orderBy(desc(schema.products.isFeatured), desc(schema.products.createdAt))
            .limit(3);

          for (const [i, sp] of sampleProducts.entries()) {
            await db
              .insert(schema.cartItems)
              .values({
                cartId: userCart.id,
                productId: sp.productId,
                variantId: sp.variantId,
                vendorId: sp.vendorId,
                quantity: i === 0 ? 2 : 1,
                isSelected: true,
                unitPriceSnapshotMinor: sp.priceMinor,
              })
              .onConflictDoNothing();
          }
        }
      }
    }

    process.stdout.write(
      '==> Seed dữ liệu Shopping Cart & OCOP JSONB Attributes HOÀN TẤT THÀNH CÔNG! ✅\n',
    );
  } catch (error) {
    process.stderr.write(`==> Lỗi khi seed dữ liệu: ${String(error)}\n`);
    throw error;
  } finally {
    await pool.end();
  }
}

main().catch(() => {
  process.exit(1);
});
