import * as fs from 'node:fs';
import * as path from 'node:path';

import * as argon2 from 'argon2';
import { eq, notInArray, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { loadEnvFile, validateEnv } from '@/config/index.js';

import * as schema from './schema/index.js';

/** `apps/api`, three levels up from `src/core/database`. */
const API_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');

// ============================================================================
// 1. TỪ ĐIỂN 6 VÙNG SINH THÁI & 34 TỈNH THÀNH PHỐ MỚI (NQ 202/2025/QH15)
// ============================================================================
interface RegionDef {
  code: string;
  slug: string;
  name: string;
  sortOrder: number;
}

const REGIONS: RegionDef[] = [
  { code: 'DBSH', slug: 'dong-bang-song-hong', name: 'Đồng bằng sông Hồng', sortOrder: 1 },
  {
    code: 'TDMNPB',
    slug: 'trung-du-va-mien-nui-phia-bac',
    name: 'Trung du & Miền núi phía Bắc',
    sortOrder: 2,
  },
  {
    code: 'BTB_DHMT',
    slug: 'bac-trung-bo-va-duyen-hai-mien-trung',
    name: 'Bắc Trung Bộ & Duyên hải miền Trung',
    sortOrder: 3,
  },
  { code: 'TAY_NGUYEN', slug: 'tay-nguyen', name: 'Tây Nguyên', sortOrder: 4 },
  { code: 'DONG_NAM_BO', slug: 'dong-nam-bo', name: 'Đông Nam Bộ', sortOrder: 5 },
  {
    code: 'DBSCL',
    slug: 'dong-bang-song-cuu-long',
    name: 'Đồng bằng sông Cửu Long',
    sortOrder: 6,
  },
];

interface ProvinceDef {
  code: string;
  name: string;
  regionCode: string;
}
interface BankDef {
  code: string;
  name: string;
  shortName: string;
}

/**
 * The payout banks, as of 2026-10. `name` is the registered name a transfer has
 * to be addressed to, `shortName` the trading name a narrow column can print.
 * Not translated: a bank name in English addresses no transfer (plan §10).
 */
const BANKS: BankDef[] = [
  {
    code: 'VCB',
    name: 'Ngân hàng TMCP Ngoại thương Việt Nam (Vietcombank)',
    shortName: 'Vietcombank',
  },
  { code: 'BIDV', name: 'Ngân hàng TMCP Đầu tư và Phát triển Việt Nam (BIDV)', shortName: 'BIDV' },
  {
    code: 'VBA',
    name: 'Ngân hàng Nông nghiệp và Phát triển Nông thôn Việt Nam (Agribank)',
    shortName: 'Agribank',
  },
  {
    code: 'CTG',
    name: 'Ngân hàng TMCP Công thương Việt Nam (VietinBank)',
    shortName: 'VietinBank',
  },
  {
    code: 'TCB',
    name: 'Ngân hàng TMCP Kỹ thương Việt Nam (Techcombank)',
    shortName: 'Techcombank',
  },
  { code: 'MB', name: 'Ngân hàng TMCP Quân đội (MB)', shortName: 'MB' },
  { code: 'ACB', name: 'Ngân hàng TMCP Á Châu (ACB)', shortName: 'ACB' },
  { code: 'VPB', name: 'Ngân hàng TMCP Việt Nam Thịnh Vượng (VPBank)', shortName: 'VPBank' },
  { code: 'TPB', name: 'Ngân hàng TMCP Tiên Phong (TPBank)', shortName: 'TPBank' },
  { code: 'STB', name: 'Ngân hàng TMCP Sài Gòn Thương Tín (Sacombank)', shortName: 'Sacombank' },
  {
    code: 'HDB',
    name: 'Ngân hàng TMCP Phát triển Thành phố Hồ Chí Minh (HDBank)',
    shortName: 'HDBank',
  },
  { code: 'VIB', name: 'Ngân hàng TMCP Quốc tế Việt Nam (VIB)', shortName: 'VIB' },
  { code: 'SHB', name: 'Ngân hàng TMCP Sài Gòn — Hà Nội (SHB)', shortName: 'SHB' },
  { code: 'OCB', name: 'Ngân hàng TMCP Phương Đông (OCB)', shortName: 'OCB' },
  { code: 'MSB', name: 'Ngân hàng TMCP Hàng hải Việt Nam (MSB)', shortName: 'MSB' },
  { code: 'SEAB', name: 'Ngân hàng TMCP Đông Nam Á (SeABank)', shortName: 'SeABank' },
  { code: 'EIB', name: 'Ngân hàng TMCP Xuất Nhập khẩu Việt Nam (Eximbank)', shortName: 'Eximbank' },
  { code: 'LPB', name: 'Ngân hàng TMCP Lộc Phát Việt Nam (LPBank)', shortName: 'LPBank' },
  { code: 'NAB', name: 'Ngân hàng TMCP Nam Á (Nam A Bank)', shortName: 'Nam A Bank' },
  { code: 'ABB', name: 'Ngân hàng TMCP An Bình (ABBANK)', shortName: 'ABBANK' },
  { code: 'BVB', name: 'Ngân hàng TMCP Bản Việt (BVBank)', shortName: 'BVBank' },
  { code: 'PVCB', name: 'Ngân hàng TMCP Đại Chúng Việt Nam (PVcomBank)', shortName: 'PVcomBank' },
  { code: 'BAB', name: 'Ngân hàng TMCP Bắc Á (BAC A BANK)', shortName: 'BAC A BANK' },
  { code: 'VAB', name: 'Ngân hàng TMCP Việt Á (VietABank)', shortName: 'VietABank' },
  { code: 'KLB', name: 'Ngân hàng TMCP Kiên Long (KienlongBank)', shortName: 'KienlongBank' },
  { code: 'VCCB', name: 'Ngân hàng TMCP Việt Nam Thương Tín (VietBank)', shortName: 'VietBank' },
  { code: 'NCB', name: 'Ngân hàng TMCP Quốc Dân (NCB)', shortName: 'NCB' },
  { code: 'PGB', name: 'Ngân hàng TMCP Thịnh vượng và Phát triển (PGBank)', shortName: 'PGBank' },
  {
    code: 'SGICB',
    name: 'Ngân hàng TMCP Sài Gòn Công Thương (Saigonbank)',
    shortName: 'Saigonbank',
  },
  { code: 'VRB', name: 'Ngân hàng Liên doanh Việt — Nga (VRB)', shortName: 'VRB' },
  { code: 'CAKE', name: 'Ngân hàng số Cake by VPBank', shortName: 'Cake by VPBank' },
  { code: 'TIMO', name: 'Ngân hàng số Timo by BVBank', shortName: 'Timo by BVBank' },
  { code: 'CIMB', name: 'Ngân hàng TNHH MTV CIMB Việt Nam (CIMB)', shortName: 'CIMB' },
  {
    code: 'SCVN',
    name: 'Ngân hàng TNHH MTV Standard Chartered Việt Nam',
    shortName: 'TNHH MTV Standard Chartered Việt Nam',
  },
  {
    code: 'SHBVN',
    name: 'Ngân hàng TNHH MTV Shinhan Việt Nam (Shinhan Bank)',
    shortName: 'Shinhan Bank',
  },
  { code: 'HSBC', name: 'Ngân hàng TNHH MTV HSBC Việt Nam', shortName: 'TNHH MTV HSBC Việt Nam' },
  { code: 'WOO', name: 'Ngân hàng TNHH MTV Woori Việt Nam (Woori Bank)', shortName: 'Woori Bank' },
  { code: 'UOB', name: 'Ngân hàng TNHH MTV United Overseas Bank Việt Nam (UOB)', shortName: 'UOB' },
  {
    code: 'PBVN',
    name: 'Ngân hàng TNHH MTV Public Việt Nam (Public Bank)',
    shortName: 'Public Bank',
  },
  { code: 'COOPB', name: 'Ngân hàng Hợp tác xã Việt Nam (Co-opBank)', shortName: 'Co-opBank' },
];

/** One row of `data/administrative-units.json`: a province or one of its wards. */
interface AdministrativeUnit {
  code: string;
  name: string;
  fullName: string;
  level: 'PROVINCE' | 'WARD';
  parentCode: string | null;
}

/**
 * The 34 provinces and cities in force after NQ 202/2025/QH15.
 *
 * `name` is also the join key against `data/administrative-units.json`, which
 * is where the wards come from, so the two lists cannot drift apart unnoticed:
 * the seed reports any province name the dump does not carry.
 *
 * It used to hold 40 rows — the 34 plus eight provinces the mergers dissolved
 * (Quảng Bình, Bình Định, Bình Thuận, Bình Dương, Bà Rịa - Vũng Tàu, Long An,
 * Tiền Giang, Trà Vinh) — while missing Quảng Trị and Vĩnh Long, two of the
 * units that survived. `PROVINCE_MAPPING` below sends the old names to the
 * province each was merged into.
 *
 * The letter codes stay: `provinces.code` already holds them, and rows in
 * other tables point at these provinces by id.
 */
const PROVINCES: ProvinceDef[] = [
  // 1. Đồng bằng sông Hồng (6 đơn vị)
  { code: 'HN', name: 'Thành phố Hà Nội', regionCode: 'DBSH' },
  { code: 'HP', name: 'Thành phố Hải Phòng', regionCode: 'DBSH' },
  { code: 'BN', name: 'Tỉnh Bắc Ninh', regionCode: 'DBSH' },
  { code: 'HY', name: 'Tỉnh Hưng Yên', regionCode: 'DBSH' },
  { code: 'NB', name: 'Tỉnh Ninh Bình', regionCode: 'DBSH' },
  { code: 'PT', name: 'Tỉnh Phú Thọ', regionCode: 'DBSH' },

  // 2. Trung du & Miền núi phía Bắc (9 đơn vị)
  { code: 'CB', name: 'Tỉnh Cao Bằng', regionCode: 'TDMNPB' },
  { code: 'LS', name: 'Tỉnh Lạng Sơn', regionCode: 'TDMNPB' },
  { code: 'LCH', name: 'Tỉnh Lai Châu', regionCode: 'TDMNPB' },
  { code: 'DB', name: 'Tỉnh Điện Biên', regionCode: 'TDMNPB' },
  { code: 'SL', name: 'Tỉnh Sơn La', regionCode: 'TDMNPB' },
  { code: 'QN', name: 'Tỉnh Quảng Ninh', regionCode: 'TDMNPB' },
  { code: 'TQ', name: 'Tỉnh Tuyên Quang', regionCode: 'TDMNPB' },
  { code: 'LC', name: 'Tỉnh Lào Cai', regionCode: 'TDMNPB' },
  { code: 'TN', name: 'Tỉnh Thái Nguyên', regionCode: 'TDMNPB' },

  // 3. Bắc Trung Bộ & Duyên hải miền Trung (8 đơn vị)
  { code: 'TH', name: 'Tỉnh Thanh Hóa', regionCode: 'BTB_DHMT' },
  { code: 'NA', name: 'Tỉnh Nghệ An', regionCode: 'BTB_DHMT' },
  { code: 'HT', name: 'Tỉnh Hà Tĩnh', regionCode: 'BTB_DHMT' },
  { code: 'QT', name: 'Tỉnh Quảng Trị', regionCode: 'BTB_DHMT' },
  { code: 'HUE', name: 'Thành phố Huế', regionCode: 'BTB_DHMT' },
  { code: 'DN', name: 'Thành phố Đà Nẵng', regionCode: 'BTB_DHMT' },
  { code: 'QNG', name: 'Tỉnh Quảng Ngãi', regionCode: 'BTB_DHMT' },
  { code: 'KH', name: 'Tỉnh Khánh Hòa', regionCode: 'BTB_DHMT' },

  // 4. Tây Nguyên (3 đơn vị)
  { code: 'GL', name: 'Tỉnh Gia Lai', regionCode: 'TAY_NGUYEN' },
  { code: 'DLK', name: 'Tỉnh Đắk Lắk', regionCode: 'TAY_NGUYEN' },
  { code: 'LD', name: 'Tỉnh Lâm Đồng', regionCode: 'TAY_NGUYEN' },

  // 5. Đông Nam Bộ (3 đơn vị)
  { code: 'HCM', name: 'Thành phố Hồ Chí Minh', regionCode: 'DONG_NAM_BO' },
  { code: 'DNA', name: 'Tỉnh Đồng Nai', regionCode: 'DONG_NAM_BO' },
  { code: 'TNIN', name: 'Tỉnh Tây Ninh', regionCode: 'DONG_NAM_BO' },

  // 6. Đồng bằng sông Cửu Long (5 đơn vị)
  { code: 'CT', name: 'Thành phố Cần Thơ', regionCode: 'DBSCL' },
  { code: 'DT', name: 'Tỉnh Đồng Tháp', regionCode: 'DBSCL' },
  { code: 'AG', name: 'Tỉnh An Giang', regionCode: 'DBSCL' },
  { code: 'VL', name: 'Tỉnh Vĩnh Long', regionCode: 'DBSCL' },
  { code: 'CM', name: 'Tỉnh Cà Mau', regionCode: 'DBSCL' },
];

/**
 * Crawler province names to the province that survived the 2025 mergers.
 *
 * The crawl predates NQ 202/2025/QH15, so it still names provinces that no
 * longer exist. Each one points at the unit it was merged into; dropping those
 * stores instead would lose a large part of the catalogue, and keeping the old
 * names as provinces would put a dissolved province in a courier address.
 */
const PROVINCE_MAPPING: Record<string, string> = {
  'Hà Nội': 'HN',
  'Hải Phòng': 'HP',
  'Bắc Ninh': 'BN',
  'Bắc Giang': 'BN',
  'Hưng Yên': 'HY',
  'Thái Bình': 'HY',
  'Hà Nam': 'NB',
  'Nam Định': 'NB',
  'Ninh Bình': 'NB',
  'Vĩnh Phúc': 'PT',
  'Phú Thọ': 'PT',
  'Hòa Bình': 'PT',
  'Hải Dương': 'HP',
  'Hà Giang': 'TQ',
  'Tuyên Quang': 'TQ',
  'Cao Bằng': 'CB',
  'Bắc Kạn': 'TN',
  'Thái Nguyên': 'TN',
  'Lào Cai': 'LC',
  'Yên Bái': 'LC',
  'Lạng Sơn': 'LS',
  'Quảng Ninh': 'QN',
  'Điện Biên': 'DB',
  'Lai Châu': 'LCH',
  'Sơn La': 'SL',
  'Thanh Hóa': 'TH',
  'Nghệ An': 'NA',
  'Hà Tĩnh': 'HT',
  'Quảng Bình': 'QT',
  'Quảng Trị': 'QT',
  'Thừa Thiên Huế': 'HUE',
  Huế: 'HUE',
  'Đà Nẵng': 'DN',
  'Quảng Nam': 'DN',
  'Quảng Ngãi': 'QNG',
  'Bình Định': 'GL',
  'Phú Yên': 'DLK',
  'Khánh Hòa': 'KH',
  'Ninh Thuận': 'KH',
  'Bình Thuận': 'LD',
  'Kon Tum': 'GL',
  'Gia Lai': 'GL',
  'Đắk Lắk': 'DLK',
  'Đắk Nông': 'DLK',
  'Lâm Đồng': 'LD',
  'Bình Phước': 'DNA',
  'Tây Ninh': 'TNIN',
  'Bình Dương': 'HCM',
  'Đồng Nai': 'DNA',
  'Bà Rịa - Vũng Tàu': 'HCM',
  'TP. Hồ Chí Minh': 'HCM',
  'Hồ Chí Minh': 'HCM',
  'Long An': 'TNIN',
  'Tiền Giang': 'DT',
  'Bến Tre': 'VL',
  'Trà Vinh': 'VL',
  'Vĩnh Long': 'VL',
  'Đồng Tháp': 'DT',
  'An Giang': 'AG',
  'Kiên Giang': 'AG',
  'Cần Thơ': 'CT',
  'Hậu Giang': 'CT',
  'Sóc Trăng': 'CT',
  'Bạc Liêu': 'CM',
  'Cà Mau': 'CM',
};

const ROOT_CATEGORIES = [
  { name: 'Thực phẩm', slug: 'thuc-pham', sortOrder: 1 },
  { name: 'Đồ uống', slug: 'do-uong', sortOrder: 2 },
  { name: 'Thảo dược & Trà', slug: 'thao-duoc-va-tra', sortOrder: 3 },
  { name: 'Thủ công mỹ nghệ', slug: 'thu-cong-my-nghe', sortOrder: 4 },
  { name: 'Vải & May mặc', slug: 'vai-va-may-mac', sortOrder: 5 },
  { name: 'Du lịch cộng đồng', slug: 'du-lich-cong-dong', sortOrder: 6 },
];

function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[đĐ]/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

interface CrawlerCategory {
  id: number;
  name: string;
  slug: string;
  group_code?: string;
}

interface CrawlerStore {
  id: number;
  store_name: string;
  slug: string;
  tax_id?: string;
  contact_phone?: string;
  address_province?: string;
  address_detail?: string;
}

interface CrawlerProduct {
  id: number;
  store_id: number;
  category_id: number;
  name: string;
  slug: string;
  short_description?: string;
  description?: string;
  base_price: number;
  is_featured?: boolean;
}

interface CrawlerMedia {
  product_id: number;
  media_url: string;
  is_primary?: boolean;
}

interface CrawlerCert {
  product_id: number;
  star_rating: number;
  decision_number: string;
  issuing_body: string;
  proof_url?: string;
}

interface CrawlerStory {
  product_id: number;
  title: string;
  cultural_context?: string;
  crafting_process?: string;
  ingredients_origin?: string;
}

interface MasterDataset {
  categories: CrawlerCategory[];
  stores: CrawlerStore[];
  products: CrawlerProduct[];
  product_media: CrawlerMedia[];
  ocop_certifications: CrawlerCert[];
  product_stories: CrawlerStory[];
}

// ============================================================================
// 2. MAIN SEEDING PIPELINE
// ============================================================================
async function main() {
  loadEnvFile();
  const env = validateEnv(process.env);
  const pool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 2 });
  const db = drizzle(pool, { schema, casing: 'snake_case' });

  /*
   * The crawler dataset is not in the repository: it is ~360 products with
   * media, produced by a separate scraper. The path was a literal pointing at
   * one developer's home directory, so the recipe could not run anywhere else —
   * and it threw before the regions and provinces below, which are declared in
   * this file and need no dataset at all. Reference data is what the onboarding
   * wizard reads, so it must not depend on a file only one machine has.
   */
  const datasetPath = path.resolve(
    process.env['OCOP_MASTER_DATASET'] ?? path.join(API_ROOT, 'data/ocop_master_dataset.json'),
  );
  const hasDataset = fs.existsSync(datasetPath);

  try {
    // ------------------------------------------------------------------------
    // A. Đảm bảo Admin User tồn tại
    // ------------------------------------------------------------------------
    const passwordHash = await argon2.hash('Password123!', {
      type: argon2.argon2id,
      memoryCost: env.ARGON2_MEMORY_COST,
      timeCost: 2,
      parallelism: 1,
    });

    const [adminUser] = await db
      .insert(schema.users)
      .values({
        email: 'admin@example.com',
        fullName: 'Platform Admin',
        role: 'PLATFORM_ADMIN',
        passwordHash,
      })
      .onConflictDoUpdate({
        target: schema.users.email,
        set: { fullName: 'Platform Admin' },
      })
      .returning();

    if (!adminUser) throw new Error('Không thể khởi tạo Platform Admin');
    const adminId = adminUser.id;

    // Một tài khoản cho mỗi bàn nhân sự sàn (DR-0043): cùng role, quyền hẹp hơn.
    const DESK_ACCOUNTS = [
      { email: 'compliance@example.com', fullName: 'Ban Kiểm duyệt', platformDesk: 'COMPLIANCE' },
      { email: 'finance@example.com', fullName: 'Kế toán Sàn', platformDesk: 'FINANCE' },
      { email: 'dispute@example.com', fullName: 'Cán bộ Phân xử', platformDesk: 'DISPUTE' },
    ] as const;
    for (const account of DESK_ACCOUNTS) {
      await db
        .insert(schema.users)
        .values({ ...account, role: 'PLATFORM_ADMIN', passwordHash })
        .onConflictDoUpdate({
          target: schema.users.email,
          set: { fullName: account.fullName, platformDesk: account.platformDesk },
        });
    }

    // ------------------------------------------------------------------------
    // B. Seed 6 Vùng & 34 Tỉnh thành phố
    // ------------------------------------------------------------------------
    process.stdout.write(`1. Đang nạp 6 Vùng sinh thái và 34 Tỉnh thành phố mới...\n`);
    const regionIdMap = new Map<string, string>();

    for (const r of REGIONS) {
      const [inserted] = await db
        .insert(schema.regions)
        .values({
          code: r.code,
          slug: r.slug,
          name: r.name,
          sortOrder: r.sortOrder,
          isActive: true,
        })
        .onConflictDoUpdate({
          target: schema.regions.code,
          set: { name: r.name, sortOrder: r.sortOrder, isActive: true },
        })
        .returning();
      if (inserted) regionIdMap.set(r.code, inserted.id);
    }

    const provinceIdMap = new Map<string, string>();

    for (const p of PROVINCES) {
      const regionId = regionIdMap.get(p.regionCode);
      if (!regionId) continue;

      const [inserted] = await db
        .insert(schema.provinces)
        .values({
          code: p.code,
          name: p.name,
          regionId,
          isActive: true,
        })
        .onConflictDoUpdate({
          target: schema.provinces.code,
          set: { name: p.name, regionId, isActive: true },
        })
        .returning();
      if (inserted) provinceIdMap.set(p.code, inserted.id);
    }

    /*
     * Provinces dissolved by the mergers stay as rows and lose `is_active`:
     * other tables point at them by id, and an application submitted last month
     * named one of them. Deactivated keeps the history readable while taking
     * the province out of every public list, which a DELETE could not do.
     */
    const retired = await db
      .update(schema.provinces)
      .set({ isActive: false, updatedAt: new Date() })
      .where(
        notInArray(
          schema.provinces.code,
          PROVINCES.map((p) => p.code),
        ),
      )
      .returning({ code: schema.provinces.code });

    if (retired.length > 0) {
      process.stdout.write(
        `   Đã tắt ${String(retired.length)} tỉnh không còn trong bản đồ hành chính: ` +
          `${retired.map((r) => r.code).join(', ')}.\n`,
      );
    }

    // ------------------------------------------------------------------------
    // B2. Seed phường/xã và danh mục ngân hàng nhận tiền
    // ------------------------------------------------------------------------
    /*
     * The ward list comes from `data/administrative-units.json`, a committed
     * dump of the 34 provinces and their 3,321 wards — the same file the `rts`
     * repository migrates from. A committed file rather than a call to a public
     * API: CI has no outbound internet, and a division list that changes under a
     * running seed is worse than one that changes in a review.
     *
     * The dump keys provinces by their numeric code, this repository by letter
     * code, so the join goes through the province name. A name in the dump that
     * this seed does not know is reported rather than skipped silently: it means
     * the two lists have drifted, and a missing province means missing wards.
     */
    const unitsPath = path.resolve(
      process.env['OCOP_ADMIN_UNITS'] ?? path.join(API_ROOT, 'data/administrative-units.json'),
    );

    if (fs.existsSync(unitsPath)) {
      const units = JSON.parse(fs.readFileSync(unitsPath, 'utf-8')) as AdministrativeUnit[];

      const provinceCodeByDumpCode = new Map<string, string>();
      const unknownProvinces: string[] = [];

      for (const unit of units) {
        if (unit.level !== 'PROVINCE') continue;

        const known = PROVINCES.find((p) => p.name === unit.name);
        if (known === undefined) {
          unknownProvinces.push(unit.name);
          continue;
        }
        provinceCodeByDumpCode.set(unit.code, known.code);
      }

      if (unknownProvinces.length > 0) {
        process.stdout.write(
          `   CẢNH BÁO: dump có tỉnh mà PROVINCES không có: ${unknownProvinces.join(', ')}. ` +
            `Phường/xã của chúng không được nạp.\n`,
        );
      }

      let seededWards = 0;
      let orphanWards = 0;

      for (const unit of units) {
        if (unit.level !== 'WARD' || unit.parentCode === null) continue;

        const provinceCode = provinceCodeByDumpCode.get(unit.parentCode);
        const provinceId = provinceCode === undefined ? undefined : provinceIdMap.get(provinceCode);

        if (provinceId === undefined) {
          orphanWards += 1;
          continue;
        }

        await db
          .insert(schema.wards)
          .values({ code: unit.code, name: unit.name, provinceId, isActive: true })
          .onConflictDoUpdate({
            target: schema.wards.code,
            set: { name: unit.name, provinceId, isActive: true },
          });
        seededWards += 1;
      }

      process.stdout.write(
        `   Đã nạp ${String(seededWards)} phường/xã từ ${unitsPath}` +
          (orphanWards > 0 ? `, bỏ qua ${String(orphanWards)} phường không khớp tỉnh` : '') +
          `.\n`,
      );
    } else {
      process.stdout.write(
        `   Bỏ qua phường/xã: không có dump tại ${unitsPath}. ` + `Đặt OCOP_ADMIN_UNITS để nạp.\n`,
      );
    }

    process.stdout.write(`   Đang nạp ${String(BANKS.length)} ngân hàng nhận tiền...\n`);

    for (const [position, bank] of BANKS.entries()) {
      await db
        .insert(schema.banks)
        .values({
          code: bank.code,
          name: bank.name,
          shortName: bank.shortName,
          sortOrder: position,
          isActive: true,
        })
        .onConflictDoUpdate({
          target: schema.banks.code,
          set: {
            name: bank.name,
            shortName: bank.shortName,
            sortOrder: position,
            isActive: true,
          },
        });
    }

    /*
     * Everything from here on is built from the crawler dataset. Without it the
     * run stops here, successfully: the reference data above is seeded, which is
     * what /api/v1/provinces and the wizard's address step need.
     */
    if (!hasDataset) {
      process.stdout.write(
        `\nDataset không có tại ${datasetPath}, nên dừng sau phần dữ liệu tham chiếu.\n` +
          `Đã nạp: 6 vùng sinh thái, ${String(provinceIdMap.size)} tỉnh thành, ` +
          `${String(BANKS.length)} ngân hàng.\n` +
          `Nạp tiếp danh mục, HTX và sản phẩm: đặt OCOP_MASTER_DATASET trỏ tới ocop_master_dataset.json.\n`,
      );
      return;
    }

    process.stdout.write(`Đang đọc dữ liệu từ ${datasetPath}...\n`);
    const masterData = JSON.parse(fs.readFileSync(datasetPath, 'utf-8')) as MasterDataset;

    // ------------------------------------------------------------------------
    // C. Seed Categories (Cây 2 cấp)
    // ------------------------------------------------------------------------
    process.stdout.write(`2. Đang nạp Cây Danh mục OCOP 2 cấp...\n`);
    const rootCatIdMap = new Map<string, string>();

    for (const root of ROOT_CATEGORIES) {
      const [inserted] = await db
        .insert(schema.categories)
        .values({
          name: root.name,
          slug: root.slug,
          sortOrder: root.sortOrder,
          isActive: true,
        })
        .onConflictDoUpdate({
          target: schema.categories.slug,
          set: { name: root.name, isActive: true },
        })
        .returning();
      if (inserted) rootCatIdMap.set(root.slug, inserted.id);
    }

    const crawlerCatIdMap = new Map<number, string>();

    for (const cat of masterData.categories) {
      let parentSlug = 'thuc-pham';
      if (cat.group_code === 'BEVERAGE') parentSlug = 'do-uong';
      else if (cat.group_code === 'HERBAL') parentSlug = 'thao-duoc-va-tra';
      else if (cat.group_code === 'CRAFT') parentSlug = 'thu-cong-my-nghe';
      else if (cat.group_code === 'FABRIC') parentSlug = 'vai-va-may-mac';

      const parentId = rootCatIdMap.get(parentSlug) ?? rootCatIdMap.get('thuc-pham');
      const safeSlug = `${slugify(cat.name)}-${String(cat.id)}`;

      const [inserted] = await db
        .insert(schema.categories)
        .values({
          name: cat.name,
          slug: safeSlug,
          parentId,
          sortOrder: cat.id,
          isActive: true,
        })
        .onConflictDoUpdate({
          target: schema.categories.slug,
          set: { name: cat.name, isActive: true },
        })
        .returning();

      if (inserted) crawlerCatIdMap.set(cat.id, inserted.id);
    }

    // ------------------------------------------------------------------------
    // D. Seed Vendors (196 HTX / Chủ thể OCOP)
    // ------------------------------------------------------------------------
    process.stdout.write(`3. Đang nạp 196 Hợp tác xã / Chủ thể OCOP...\n`);
    const storeIdToVendorId = new Map<number, string>();

    for (const s of masterData.stores) {
      const provCode = PROVINCE_MAPPING[s.address_province ?? ''] ?? 'HN';
      const provinceId = provinceIdMap.get(provCode) ?? provinceIdMap.get('HN');
      const vendorSlug = `${slugify(s.store_name)}-${String(s.id)}`;
      const isFeatured = s.id <= 6;

      const [inserted] = await db
        .insert(schema.vendors)
        .values({
          name: s.store_name,
          displayName: s.store_name,
          slug: vendorSlug,
          taxId: s.tax_id ?? `0100000${String(s.id)}`,
          hotline: s.contact_phone ?? '1900 6868',
          // The seeded stores are cooperatives (`HTX`); without it the legal
          // profile card reads "Loại hình: Chưa có".
          entityType: 'COOPERATIVE',
          legalRepresentativeName: 'Ban Quản Trị HTX',
          addressProvince: s.address_province,
          addressDetail: s.address_detail ?? s.address_province,
          operationalStatus: 'READY_FOR_SALE',
          description: 'Hợp tác xã nông sản đạt chuẩn OCOP quốc gia.',
          provinceId,
          isActive: true,
          isFeatured,
          featuredSortOrder: s.id,
          followerCount: s.id === 1 ? 1420 : 350 + s.id * 80,
          chatResponseRate: s.id === 1 ? 95 : 90 + (s.id % 10),
          farmerCount: s.id === 1 ? 300 : 50 + s.id * 20,
          totalSoldCount: s.id === 1 ? 320 : 120 + s.id * 40,
        })
        .onConflictDoUpdate({
          target: schema.vendors.slug,
          set: {
            displayName: s.store_name,
            entityType: 'COOPERATIVE',
            legalRepresentativeName: 'Ban Quản Trị HTX',
            operationalStatus: 'READY_FOR_SALE',
            isActive: true,
            isFeatured,
            followerCount: s.id === 1 ? 1420 : 350 + s.id * 80,
            chatResponseRate: s.id === 1 ? 95 : 90 + (s.id % 10),
            farmerCount: s.id === 1 ? 300 : 50 + s.id * 20,
            totalSoldCount: s.id === 1 ? 320 : 120 + s.id * 40,
          },
        })
        .returning();

      if (inserted) storeIdToVendorId.set(s.id, inserted.id);

      /*
       * One login per cooperative, and an ACTIVE membership to go with it.
       * The row in `users` is not enough on its own: `resolveUserContext` reads
       * `vendor_memberships`, and `defineAbilityFor` opens nothing without an
       * `activeVendorId`, so a seeded account without a membership can sign in
       * and then find every gian hàng screen closed.
       *
       * The address is derived from the slug so the credential list in
       * `docs/seed-accounts.md` can be regenerated from the dataset alone.
       */
      if (inserted) {
        const vendorEmail = `${vendorSlug}@vendor.ocopify.test`;

        const [vendorUser] = await db
          .insert(schema.users)
          .values({
            email: vendorEmail,
            fullName: `Chủ gian hàng ${s.store_name}`,
            phoneNumber: s.contact_phone ?? null,
            role: 'VENDOR_ADMIN',
            vendorId: inserted.id,
            passwordHash,
            isEmailVerified: true,
          })
          .onConflictDoUpdate({
            target: schema.users.email,
            set: {
              fullName: `Chủ gian hàng ${s.store_name}`,
              role: 'VENDOR_ADMIN',
              vendorId: inserted.id,
              passwordHash,
              isActive: true,
              isEmailVerified: true,
            },
          })
          .returning();

        if (vendorUser) {
          await db
            .insert(schema.vendorMemberships)
            .values({
              userId: vendorUser.id,
              vendorId: inserted.id,
              role: 'OWNER',
              status: 'ACTIVE',
            })
            .onConflictDoUpdate({
              target: [schema.vendorMemberships.userId, schema.vendorMemberships.vendorId],
              set: { role: 'OWNER', status: 'ACTIVE' },
            });
        }
      }
    }

    // ------------------------------------------------------------------------
    // E. Seed Media Assets & Product Images & Certifications & Products
    // ------------------------------------------------------------------------
    process.stdout.write(
      `4. Đang nạp 360 Sản phẩm OCOP, Biến thể, Ảnh và Giấy chứng nhận 3-5 sao...\n`,
    );

    const mediaByProductId = new Map<number, string[]>();
    for (const m of masterData.product_media) {
      let list = mediaByProductId.get(m.product_id);
      if (!list) {
        list = [];
        mediaByProductId.set(m.product_id, list);
      }
      if (m.media_url) {
        list.push(m.media_url);
      }
    }

    const certByProductId = new Map<number, CrawlerCert>();
    for (const c of masterData.ocop_certifications) {
      certByProductId.set(c.product_id, c);
    }

    const defaultProvinceId = provinceIdMap.get('HN') ?? '';
    const defaultCategoryId = rootCatIdMap.get('thuc-pham') ?? '';
    const defaultVendorId = storeIdToVendorId.get(1) ?? '';

    const insertedProductIds: string[] = [];
    const insertedVariantIds: string[] = [];
    const primaryAssetIdByProductId = new Map<number, string>();

    let countProducts = 0;
    for (const p of masterData.products) {
      countProducts++;
      const vendorId = storeIdToVendorId.get(p.store_id) ?? defaultVendorId;
      const categoryId = crawlerCatIdMap.get(p.category_id) ?? defaultCategoryId;

      const storeObj = masterData.stores.find((s) => s.id === p.store_id);
      const provCode = PROVINCE_MAPPING[storeObj?.address_province ?? ''] ?? 'HN';
      const provinceId = provinceIdMap.get(provCode) ?? defaultProvinceId;

      const productSlug = `${slugify(p.name)}-${String(p.id)}`;
      const isFeatured = p.is_featured ?? countProducts <= 12;

      // 1. Insert product
      const [prod] = await db
        .insert(schema.products)
        .values({
          vendorId,
          categoryId,
          originProvinceId: provinceId,
          name: p.name,
          slug: productSlug,
          summary: p.short_description ?? p.name,
          description: p.description ?? p.short_description ?? p.name,
          status: 'PUBLISHED',
          publishedAt: new Date(Date.now() - (360 - countProducts) * 3600_000),
          isFeatured,
          featuredSortOrder: countProducts,
        })
        .onConflictDoUpdate({
          target: schema.products.slug,
          set: {
            // Re-running the seed must pick up an edited dataset, not just flip the status.
            name: p.name,
            summary: p.short_description ?? p.name,
            description: p.description ?? p.short_description ?? p.name,
            categoryId,
            vendorId,
            status: 'PUBLISHED',
            isFeatured,
            updatedAt: sql`now()`,
          },
        })
        .returning();

      if (!prod) continue;
      insertedProductIds.push(prod.id);

      // 2. Insert Default Variant
      const basePrice = p.base_price > 0 ? p.base_price : 50_000;
      const priceMinor = BigInt(Math.max(10_000, basePrice));
      const stockQuantity = 50 + (((p.id || 5) * 13) % 150);
      const [variant] = await db
        .insert(schema.productVariants)
        .values({
          productId: prod.id,
          vendorId,
          sku: `SKU-${prod.id.slice(0, 8).toUpperCase()}`,
          name: 'Quy cách tiêu chuẩn',
          priceMinor,
          stockQuantity,
          currencyCode: 'VND',
          isDefault: true,
          isActive: true,
        })
        .onConflictDoUpdate({
          target: [schema.productVariants.vendorId, schema.productVariants.sku],
          set: { priceMinor, stockQuantity, isActive: true },
        })
        .returning();

      if (variant) insertedVariantIds.push(variant.id);

      // 3. Insert Media Assets & Product Images
      const imageUrls = mediaByProductId.get(p.id) ?? [
        'https://cdn.nhandan.vn/images/pFrZWEPnO0p5ONU2BV7bqeSJ3J0RBVeWTHIlIn0Zr5-9yWVe-SFv60Qc3R8q74YiZyuVf3LqvJzrXQTmv-Aanw/c5-9969.png.avif',
      ];

      for (let idx = 0; idx < imageUrls.length; idx++) {
        const imgUrl = imageUrls[idx] ?? '';
        if (!imgUrl) continue;

        const [asset] = await db
          .insert(schema.mediaAssets)
          .values({
            storageKey: imgUrl,
            originalFileName: `product-${String(p.id)}-img-${String(idx)}.webp`,
            mimeType: 'image/webp',
            sizeBytes: 150_000,
            width: 800,
            height: 800,
            visibility: 'PUBLIC',
            status: 'PUBLISHED',
            createdByUserId: adminId,
          })
          .onConflictDoUpdate({
            target: schema.mediaAssets.storageKey,
            set: { status: 'PUBLISHED', visibility: 'PUBLIC' },
          })
          .returning();

        if (asset) {
          if (idx === 0) {
            primaryAssetIdByProductId.set(p.id, asset.id);
          }
          await db
            .insert(schema.productImages)
            .values({
              productId: prod.id,
              assetId: asset.id,
              altText: p.name,
              sortOrder: idx,
            })
            .onConflictDoNothing();
        }
      }

      // 4. Insert Certification (3, 4, 5 sao)
      const certData = certByProductId.get(p.id) ?? {
        product_id: p.id,
        star_rating: 4,
        decision_number: `QĐ-${String(p.id)}/UBND`,
        issuing_body: 'Ủy ban nhân dân tỉnh',
        proof_url:
          'https://cdn.nhandan.vn/images/pFrZWEPnO0p5ONU2BV7bqeSJ3J0RBVeWTHIlIn0Zr5-9yWVe-SFv60Qc3R8q74YiZyuVf3LqvJzrXQTmv-Aanw/c5-9969.png.avif',
      };

      const certProofUrl =
        certData.proof_url ??
        'https://cdn.nhandan.vn/images/pFrZWEPnO0p5ONU2BV7bqeSJ3J0RBVeWTHIlIn0Zr5-9yWVe-SFv60Qc3R8q74YiZyuVf3LqvJzrXQTmv-Aanw/c5-9969.png.avif';

      const [certAsset] = await db
        .insert(schema.mediaAssets)
        .values({
          storageKey: certProofUrl,
          originalFileName: `cert-${String(p.id)}.webp`,
          mimeType: 'image/webp',
          sizeBytes: 200_000,
          width: 800,
          height: 1200,
          visibility: 'PUBLIC',
          status: 'PUBLISHED',
          createdByUserId: adminId,
        })
        .onConflictDoUpdate({
          target: schema.mediaAssets.storageKey,
          set: { status: 'PUBLISHED', visibility: 'PUBLIC' },
        })
        .returning();

      if (certAsset) {
        await db
          .insert(schema.productCertifications)
          .values({
            productId: prod.id,
            vendorId,
            starRating: certData.star_rating as 3 | 4 | 5,
            certificateNumber: certData.decision_number,
            issuingAuthority: certData.issuing_body,
            // Relative to the run, so a seed replayed years later still yields a
            // current certificate (OCOP certificates run 36 months).
            issuedAt: new Date(Date.now() - 365 * 86_400_000),
            expiresAt: new Date(Date.now() + 2 * 365 * 86_400_000),
            documentAssetId: certAsset.id,
            status: 'VERIFIED',
            isCurrent: true,
            verifiedByUserId: adminId,
            verifiedAt: sql`now()`,
          })
          .onConflictDoNothing();
      }
    }

    // ------------------------------------------------------------------------
    // F. Seed Hero Banners (3 banners cho HOME_HERO)
    // ------------------------------------------------------------------------
    process.stdout.write(`5. Đang nạp Banners Hero Carousel...\n`);
    const bannerAssets = [
      {
        url: 'https://cdn.nhandan.vn/images/IvCZyovHroGqKo00FqhL-Lnch3K_Qz4KGQV6Yhj4aR9oKf1PwvCmANQhOKuHdI1Ha0ZSyIkBkAsqd645aW5STqr-NXIVeUlilX5IvCjCMylc-s1e6JjRgQKQEJSNmEag/ruou-ba-kich-sam-cau-tam-dao-1-3821.jpg.webp',
        title: 'Tinh Hoa Nông Sản Việt — Khám Phá Đặc Sản OCOP 34 Tỉnh Thành',
        description:
          'Trải nghiệm sản phẩm đạt chuẩn quốc gia từ các hợp tác xã uy tín hàng đầu Việt Nam.',
        ctaLabel: 'Khám phá ngay',
      },
      {
        url: 'https://cdn.nhandan.vn/images/pFrZWEPnO0p5ONU2BV7bqeSJ3J0RBVeWTHIlIn0Zr5-9yWVe-SFv60Qc3R8q74YiZyuVf3LqvJzrXQTmv-Aanw/c5-9969.png.avif',
        title: 'Top Sản Phẩm OCOP 5 Sao Quốc Gia',
        description: 'Đặc sản thượng hạng, chất lượng quốc tế, niềm tự hào thương hiệu Việt.',
        ctaLabel: 'Xem sản phẩm 5 sao',
      },
      {
        url: 'https://cdn.nhandan.vn/images/IvCZyovHroGqKo00FqhL-Lnch3K_Qz4KGQV6Yhj4aR9oKf1PwvCmANQhOKuHdI1Ha0ZSyIkBkAsqd645aW5STqr-NXIVeUlilX5IvCjCMylc-s1e6JjRgQKQEJSNmEag/ruou-ba-kich-sam-cau-tam-dao-1-3821.jpg.webp',
        title: 'Mùa Vàng Nông Sản — Ưu Đãi Flash Sale Mùa Vụ Đến 30%',
        description: 'Hàng trăm sản phẩm chính vụ giá tốt trực tiếp từ nhà vườn và hợp tác xã.',
        ctaLabel: 'Săn ưu đãi',
      },
    ];

    for (let i = 0; i < bannerAssets.length; i++) {
      const b = bannerAssets[i];
      if (!b) continue;

      const [bAsset] = await db
        .insert(schema.mediaAssets)
        .values({
          storageKey: b.url,
          originalFileName: `banner-${String(i + 1)}.webp`,
          mimeType: 'image/webp',
          sizeBytes: 300_000,
          width: 1920,
          height: 600,
          visibility: 'PUBLIC',
          status: 'PUBLISHED',
          createdByUserId: adminId,
        })
        .onConflictDoUpdate({
          target: schema.mediaAssets.storageKey,
          set: { status: 'PUBLISHED', visibility: 'PUBLIC' },
        })
        .returning();

      if (bAsset) {
        await db
          .insert(schema.banners)
          .values({
            title: b.title,
            description: b.description,
            desktopAssetId: bAsset.id,
            mobileAssetId: bAsset.id,
            ctaLabel: b.ctaLabel,
            targetType: 'CATALOG',
            targetValue: {},
            placement: 'HOME_HERO',
            startsAt: new Date(Date.now() - 86_400_000),
            endsAt: new Date(Date.now() + 365 * 86_400_000),
            sortOrder: i + 1,
            status: 'PUBLISHED',
            publishedAt: sql`now()`,
          })
          .onConflictDoNothing();
      }
    }

    // ------------------------------------------------------------------------
    // G. Seed Flash Sale Mùa Vụ
    // ------------------------------------------------------------------------
    process.stdout.write(`6. Đang nạp Chiến dịch Flash Sale Mùa Vụ...\n`);
    const [flashSale] = await db
      .insert(schema.flashSales)
      .values({
        name: 'Flash Sale Mùa Vụ OCOP 2026',
        slug: 'flash-sale-mua-vu-2026',
        startsAt: new Date(Date.now() - 3600_000),
        endsAt: new Date(Date.now() + 48 * 3600_000),
        status: 'PUBLISHED',
        publishedAt: sql`now()`,
      })
      .onConflictDoUpdate({
        target: schema.flashSales.slug,
        set: { status: 'PUBLISHED' },
      })
      .returning();

    if (flashSale && insertedVariantIds.length > 0) {
      const selectedVariants = insertedVariantIds.slice(0, 8);
      for (let i = 0; i < selectedVariants.length; i++) {
        const vId = selectedVariants[i];
        if (!vId) continue;

        await db
          .insert(schema.flashSaleProducts)
          .values({
            flashSaleId: flashSale.id,
            variantId: vId,
            priceMinor: 75_000n,
            currencyCode: 'VND',
            sortOrder: i + 1,
          })
          .onConflictDoNothing();
      }
    }

    // ------------------------------------------------------------------------
    // H. Seed Stories (Câu chuyện văn hóa OCOP)
    // ------------------------------------------------------------------------
    process.stdout.write(`7. Đang nạp Câu chuyện văn hóa OCOP...\n`);
    await db.delete(schema.stories);

    const storiesData = masterData.product_stories;
    const [fallbackStoryAsset] = await db
      .select({ id: schema.mediaAssets.id })
      .from(schema.mediaAssets)
      .limit(1);

    for (let i = 0; i < storiesData.length; i++) {
      const s = storiesData[i];
      if (!s) continue;

      const prodObj = masterData.products.find((p) => p.id === s.product_id);
      const vendorId = prodObj ? storeIdToVendorId.get(prodObj.store_id) : undefined;
      const storeObj = prodObj
        ? masterData.stores.find((st) => st.id === prodObj.store_id)
        : undefined;
      const provCode = PROVINCE_MAPPING[storeObj?.address_province ?? ''] ?? 'HN';
      const provinceId = provinceIdMap.get(provCode);

      const coverAssetId = primaryAssetIdByProductId.get(s.product_id) ?? fallbackStoryAsset?.id;
      if (!coverAssetId) continue;

      const storyTitle = s.title || `Hành trình bản sắc: ${prodObj?.name ?? 'Đặc sản OCOP'}`;
      const storySlug = `${slugify(storyTitle)}-${String(s.product_id)}`;

      const excerpt =
        (s.cultural_context && s.cultural_context.trim().length > 0
          ? s.cultural_context.slice(0, 200)
          : null) ?? 'Khám phá câu chuyện hình thành và tinh hoa truyền thống của đặc sản OCOP.';
      const bodyContent =
        `${s.cultural_context ?? ''}\n\n### Quy trình chế biến:\n${s.crafting_process ?? ''}\n\n### Vùng nguyên liệu:\n${s.ingredients_origin ?? ''}`.trim();
      const body = bodyContent.length > 0 ? bodyContent : excerpt;

      await db
        .insert(schema.stories)
        .values({
          title: storyTitle,
          slug: storySlug,
          excerpt,
          body,
          coverAssetId,
          vendorId: vendorId ?? null,
          provinceId: provinceId ?? null,
          isFeatured: i < 6,
          featuredSortOrder: i + 1,
          status: 'PUBLISHED',
          publishedAt: new Date(Date.now() - i * 3600_000),
        })
        .onConflictDoNothing();
    }

    // --------------------------------------------------------------------------
    // 8. Seed Đánh giá mẫu cho Sản phẩm OCOP (để hiển thị Tab 3 đúng như Figma)
    // --------------------------------------------------------------------------
    process.stdout.write(`8. Đang nạp Đánh giá mẫu cho Sản phẩm OCOP...\n`);
    const allMasterProducts = await db.select().from(schema.products);
    for (const prod of allMasterProducts) {
      const existingReviews = await db
        .select({ id: schema.productReviews.id })
        .from(schema.productReviews)
        .where(eq(schema.productReviews.productId, prod.id))
        .limit(1);

      if (existingReviews.length === 0) {
        await db.insert(schema.productReviews).values([
          {
            productId: prod.id,
            reviewerName: 'Trần Hoàng Nam',
            reviewerAvatarUrl:
              'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80',
            rating: 5,
            content:
              'Trà rất thơm, nước xanh trong vắt đúng chất trà Shan tuyết cổ thụ Tây Côn Lĩnh. Uống vào ngọt hậu rất sâu. Bao bì đóng gói sang trọng, có tem QR chống hàng giả quét ra nguồn gốc rõ ràng.',
            media: [
              {
                type: 'IMAGE',
                url: 'https://images.unsplash.com/photo-1576092768241-dec231879fc3?auto=format&fit=crop&w=600&q=80',
              },
              {
                type: 'IMAGE',
                url: 'https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=600&q=80',
              },
            ],
            isVerifiedPurchase: true,
            helpfulCount: 24,
            vendorReply:
              'Hợp tác xã xin chân thành cảm ơn quý khách đã tin tưởng và ủng hộ sản phẩm trà OCOP truyền thống của đồng bào vùng cao Hà Giang!',
            vendorReplyAt: new Date(Date.now() - 86400000),
            status: 'APPROVED',
            createdAt: new Date(Date.now() - 172800000),
          },
          {
            productId: prod.id,
            reviewerName: 'Nguyễn Thị Minh Anh',
            reviewerAvatarUrl:
              'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=120&q=80',
            rating: 5,
            content:
              'Sản phẩm chuẩn OCOP 5 sao quốc gia, mua làm quà biếu đối tác ai cũng khen nức nở. Giao hàng nhanh và đóng gói chống sốc kỹ càng.',
            media: [],
            isVerifiedPurchase: true,
            helpfulCount: 15,
            status: 'APPROVED',
            createdAt: new Date(Date.now() - 345600000),
          },
          {
            productId: prod.id,
            reviewerName: 'Lê Văn Tuấn',
            reviewerAvatarUrl: null,
            rating: 4,
            content:
              'Chất lượng tuyệt vời không có gì để chê. Trừ 1 sao nhẹ vì đơn vị vận chuyển giao chậm hơn dự kiến 1 buổi chiều.',
            media: [],
            isVerifiedPurchase: true,
            helpfulCount: 6,
            status: 'APPROVED',
            createdAt: new Date(Date.now() - 518400000),
          },
        ]);
      }
    }

    // --------------------------------------------------------------------------
    // 9. Seed Ưu đãi độc quyền (Vendor Vouchers) cho các HTX
    // --------------------------------------------------------------------------
    process.stdout.write(`9. Đang nạp Ưu đãi độc quyền (Vouchers) cho các HTX...\n`);
    const allVendors = await db.select().from(schema.vendors);
    for (const v of allVendors) {
      const existingVouchers = await db
        .select({ id: schema.vendorVouchers.id })
        .from(schema.vendorVouchers)
        .where(eq(schema.vendorVouchers.vendorId, v.id))
        .limit(1);

      if (existingVouchers.length === 0) {
        const voucherItems = [
          {
            code: `${v.slug.slice(0, 4).toUpperCase()}15A`,
            title: 'Giảm 15%',
            discountValue: 15,
            minOrder: 300_000n,
          },
          {
            code: `${v.slug.slice(0, 4).toUpperCase()}15B`,
            title: 'Giảm 15%',
            discountValue: 15,
            minOrder: 300_000n,
          },
          {
            code: `${v.slug.slice(0, 4).toUpperCase()}15C`,
            title: 'Giảm 15%',
            discountValue: 15,
            minOrder: 300_000n,
          },
          {
            code: `${v.slug.slice(0, 4).toUpperCase()}15D`,
            title: 'Giảm 15%',
            discountValue: 15,
            minOrder: 300_000n,
          },
          {
            code: `${v.slug.slice(0, 4).toUpperCase()}15E`,
            title: 'Giảm 15%',
            discountValue: 15,
            minOrder: 300_000n,
          },
        ];

        for (const item of voucherItems) {
          await db
            .insert(schema.vendorVouchers)
            .values({
              vendorId: v.id,
              code: item.code,
              title: item.title,
              description: `Ưu đãi độc quyền dành cho khách hàng của ${v.displayName ?? v.name}`,
              discountType: 'PERCENTAGE',
              discountValue: item.discountValue,
              minOrderValueMinor: item.minOrder,
              // Relative to the run: a fixed date breaks
              // ck_vendor_vouchers_validity_window (expires_at > starts_at = now())
              // once it has passed.
              expiresAt: new Date(Date.now() + 90 * 86_400_000),
              isActive: true,
            })
            .onConflictDoNothing();
        }
      }
    }

    // --------------------------------------------------------------------------
    // 10. Seed Bộ sưu tập (Vendor Collections) cho các HTX
    // --------------------------------------------------------------------------
    process.stdout.write(`10. Đang nạp Bộ sưu tập nông sản đặc sản (Collections) cho các HTX...\n`);
    await db.delete(schema.vendorCollectionProducts);
    await db.delete(schema.vendorCollections);

    const [sampleAsset] = await db
      .select({ id: schema.mediaAssets.id })
      .from(schema.mediaAssets)
      .limit(1);

    for (const v of allVendors) {
      const vendorName = v.displayName ?? v.name;

      // Lấy danh sách sản phẩm và ảnh đại diện thuộc vendor
      const rawVendorProds = await db
        .select({
          id: schema.products.id,
          name: schema.products.name,
          assetId: schema.productImages.assetId,
          sortOrder: schema.productImages.sortOrder,
        })
        .from(schema.products)
        .leftJoin(schema.productImages, eq(schema.productImages.productId, schema.products.id))
        .where(eq(schema.products.vendorId, v.id))
        .orderBy(schema.products.id, schema.productImages.sortOrder);

      // Deduplicate products
      const prodMap = new Map<string, { id: string; name: string; assetId: string | null }>();
      for (const row of rawVendorProds) {
        if (!prodMap.has(row.id)) {
          prodMap.set(row.id, { id: row.id, name: row.name, assetId: row.assetId });
        }
      }
      const vendorProds = Array.from(prodMap.values());

      if (vendorProds.length > 0) {
        // Collection 1: Đặc Sản Tiêu Biểu
        const col1Title = `Đặc Sản ${vendorName}`;
        const col1Desc = `Tuyển chọn những sản phẩm tiêu biểu, trọn vị bản sắc truyền thống đạt chứng nhận OCOP của ${vendorName}.`;
        const col1Cover = vendorProds[0]?.assetId ?? sampleAsset?.id;

        const [col1] = await db
          .insert(schema.vendorCollections)
          .values({
            vendorId: v.id,
            title: col1Title,
            slug: 'dac-san-tieu-bieu',
            description: col1Desc,
            coverAssetId: col1Cover,
            sortOrder: 1,
            isActive: true,
          })
          .returning();

        if (col1) {
          const prodsToAttach = vendorProds.slice(0, 4);
          for (let i = 0; i < prodsToAttach.length; i++) {
            const pItem = prodsToAttach[i];
            if (pItem) {
              await db
                .insert(schema.vendorCollectionProducts)
                .values({
                  collectionId: col1.id,
                  productId: pItem.id,
                  sortOrder: i + 1,
                })
                .onConflictDoNothing();
            }
          }
        }

        // Collection 2: Nông Sản Chọn Lọc (nếu vendor có >= 2 sản phẩm)
        if (vendorProds.length >= 2) {
          const col2Title = `Nông Sản Chọn Lọc`;
          const col2Desc = `Các dòng nông sản và đặc sản được canh tác, chọn lọc theo quy trình tiêu chuẩn của ${vendorName}.`;
          const col2Cover = vendorProds[1]?.assetId ?? vendorProds[0]?.assetId ?? sampleAsset?.id;

          const [col2] = await db
            .insert(schema.vendorCollections)
            .values({
              vendorId: v.id,
              title: col2Title,
              slug: 'nong-san-chon-loc',
              description: col2Desc,
              coverAssetId: col2Cover,
              sortOrder: 2,
              isActive: true,
            })
            .returning();

          if (col2) {
            const prodsToAttach = vendorProds.slice(1, 5);
            for (let i = 0; i < prodsToAttach.length; i++) {
              const pItem = prodsToAttach[i];
              if (pItem) {
                await db
                  .insert(schema.vendorCollectionProducts)
                  .values({
                    collectionId: col2.id,
                    productId: pItem.id,
                    sortOrder: i + 1,
                  })
                  .onConflictDoNothing();
              }
            }
          }
        }
      }
    }

    process.stdout.write(`\n=======================================================\n`);
    process.stdout.write(` HOÀN TẤT SEED MASTER DATA THÀNH CÔNG RỰC RỠ!\n`);
    process.stdout.write(` - 6 Vùng sinh thái & 34 Tỉnh thành phố (NQ 202/2025/QH15)\n`);
    process.stdout.write(` - Cây danh mục OCOP 2 cấp (6 nhóm cha + các danh mục con)\n`);
    process.stdout.write(` - 196 Hợp tác xã OCOP (READY_FOR_SALE, có GPS, điện thoại)\n`);
    process.stdout.write(` - 360 Sản phẩm OCOP thật (PUBLISHED, variant, ảnh thật)\n`);
    process.stdout.write(` - 360 Giấy chứng nhận OCOP 3, 4, 5 sao (VERIFIED)\n`);
    process.stdout.write(` - 3 Hero Banners carousel (HOME_HERO)\n`);
    process.stdout.write(` - 1 Chiến dịch Flash Sale đang diễn ra (48h countdown)\n`);
    process.stdout.write(` - 6 Câu chuyện OCOP bản sắc nổi bật\n`);
    process.stdout.write(` - Đánh giá mẫu cho Sản phẩm OCOP (3 reviews/sản phẩm)\n`);
    process.stdout.write(` - Ưu đãi độc quyền (Vouchers) cho các HTX\n`);
    process.stdout.write(` - Bộ sưu tập nông sản đặc sản (Collections) cho các HTX\n`);
    process.stdout.write(`=======================================================\n`);
  } finally {
    await pool.end();
  }
}

void main();
