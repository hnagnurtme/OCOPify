/*
 * Builds apps/api/data/ocop_master_dataset.json from two public OCOP storefronts:
 *   - ocopfoods.vn    (KiotViet storefront; each product page embeds __NEXT_DATA__)
 *   - ocopviet.com.vn (Haravan storefront; /collections/all/products.json)
 *
 * Usage:
 *   node scripts/build-ocop-dataset.mjs [--out=apps/api/data/ocop_master_dataset.json]
 *                                       [--cache=.cache/ocop-crawl] [--refresh]
 *   pnpm --filter @repo/api db:seed-master
 *
 * Pages are cached on disk, so a re-run costs no requests unless --refresh is passed.
 * Both sites allow these paths in robots.txt; ocopfoods.vn disallows /api/*, which is
 * why product data is read from the rendered page instead of its JSON API.
 *
 * Real fields: name, description, images, price, product code, stock, category, brand, unit.
 * Fabricated fields, all marked FABRICATED below: province, OCOP star rating, decision
 * number, issuing body, tax id, phone, product story.
 */
import fs from 'node:fs';
import path from 'node:path';

const OCOPFOODS_SITEMAP = 'https://ocopfoods.vn/sitemaps/500285315/product1/product.xml';
const OCOPVIET_FEED = 'https://ocopviet.com.vn/collections/all/products.json?limit=250';
const USER_AGENT = 'OCOPify-seed-bot/0.1 (local development seed)';
const REQUEST_DELAY_MS = 400;

function arg(name, fallback) {
  const hit = process.argv.slice(2).find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
}

const OUT = path.resolve(arg('out', 'apps/api/data/ocop_master_dataset.json'));
const CACHE = path.resolve(arg('cache', '.cache/ocop-crawl'));
const REFRESH = process.argv.includes('--refresh');
const PAGES_DIR = path.join(CACHE, 'ocopfoods-pages');
const VIET_FEED_FILE = path.join(CACHE, 'ocopviet.json');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchText(url) {
  const res = await fetch(url, { headers: { 'user-agent': USER_AGENT } });
  if (!res.ok) throw new Error(`GET ${url} -> ${String(res.status)}`);
  return res.text();
}

/** Downloads every product page listed in the sitemap, reusing whatever is cached. */
async function crawl() {
  fs.mkdirSync(PAGES_DIR, { recursive: true });

  if (REFRESH || !fs.existsSync(VIET_FEED_FILE)) {
    fs.writeFileSync(VIET_FEED_FILE, await fetchText(OCOPVIET_FEED));
    process.stdout.write('ocopviet.com.vn: feed downloaded\n');
  }

  const sitemap = await fetchText(OCOPFOODS_SITEMAP);
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  let downloaded = 0;

  for (const [index, url] of urls.entries()) {
    const file = path.join(PAGES_DIR, `${String(index + 1).padStart(3, '0')}.html`);
    if (!REFRESH && fs.existsSync(file) && fs.statSync(file).size > 0) continue;
    fs.writeFileSync(file, await fetchText(url));
    downloaded++;
    await sleep(REQUEST_DELAY_MS);
  }
  process.stdout.write(
    `ocopfoods.vn: ${String(urls.length)} products in sitemap, ${String(downloaded)} downloaded, rest from cache\n`,
  );
}

// ---------------------------------------------------------------- utilities
function slugify(input) {
  return input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[đĐ]/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Storefront feeds carry marketplace-synced prices like 42883; snap them to a retail step. */
function roundPrice(value) {
  if (value <= 0) return 0;
  return Math.max(1000, Math.round(value / 1000) * 1000);
}

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const ALLOWED_TAGS = new Set(['p', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'strong', 'em', 'br', 'b', 'i']);

/** Strips inline styles, fonts and storefront wrapper divs; keeps text structure. */
function cleanHtml(raw) {
  if (!raw) return '';
  let html = raw
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/<\/?(div|span|font|section|table|tbody|tr|td|figure|a)\b[^>]*>/gi, (m) =>
      /^<\/?(div|section|table|tbody|tr)\b/i.test(m) ? '\n' : '',
    )
    .replace(/<img\b[^>]*>/gi, '')
    .replace(/<(\/?)([a-z0-9]+)\b[^>]*>/gi, (m, close, tag) => {
      const t = tag.toLowerCase();
      return ALLOWED_TAGS.has(t) ? `<${close}${t}>` : '';
    })
    .replace(/&nbsp;/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .replace(/<p>\s*<\/p>/g, '')
    .replace(/(<br>\s*){3,}/g, '<br>')
    .trim();

  // Wrap the bare text lines left behind by the stripped wrapper divs.
  return html
    .split('\n')
    .map((line) => {
      const t = line.trim();
      if (!t) return '';
      return /^<(p|h[234]|ul|ol|li)\b/.test(t) ? t : `<p>${t}</p>`;
    })
    .filter(Boolean)
    .join('\n');
}

function toPlain(html, limit) {
  const text = html
    .replace(/<br>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit);
  const lastSpace = cut.lastIndexOf(' ');
  return `${cut.slice(0, lastSpace > 40 ? lastSpace : limit)}...`;
}

/** Place names the sentence-case pass would otherwise lower. */
const PROPER_NOUN_FORMS = {
  'đà nẵng': 'Đà Nẵng',
  'hà nội': 'Hà Nội',
  'huế': 'Huế',
  'tây nguyên': 'Tây Nguyên',
  'sài gòn': 'Sài Gòn',
  'việt nam': 'Việt Nam',
  'ocop': 'OCOP',
};
const PROPER_NOUNS = new RegExp(Object.keys(PROPER_NOUN_FORMS).join('|'), 'gi');

/** Storefront categories are typed in ALL CAPS; render them as sentence case. */
function normalizeTitle(input) {
  const trimmed = input.trim().replace(/\s+/g, ' ');
  const isAllCaps = trimmed === trimmed.toLocaleUpperCase('vi');
  if (!isAllCaps) return trimmed;
  const lower = trimmed.toLocaleLowerCase('vi');
  const sentence = lower.charAt(0).toLocaleUpperCase('vi') + lower.slice(1);
  return sentence.replace(PROPER_NOUNS, (m) => PROPER_NOUN_FORMS[m.toLocaleLowerCase('vi')] ?? m);
}

/** Drops the storefront's own section header so descriptions start on content. */
const BOILERPLATE = /(PH\u1EA6N\s+)?M\u00D4\s+T\u1EA2\s+CHI\s+TI\u1EBET\s*:?/i;

function stripBoilerplate(html) {
  return html
    .replace(BOILERPLATE, '')
    .replace(/<strong>\s*<\/strong>/g, '')
    .replace(/<p>\s*<\/p>/g, '')
    .replace(/^(<p>)\s*(<br>\s*)+/, '$1')
    .replace(/^(<br>|\s)+/, '')
    .trim();
}

/**
 * Renders the cleaned markup as newline-separated paragraphs. The web client prints
 * `product.description` as text and splits it on '\n', so tags must not survive.
 */
function toParagraphs(html) {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|h[234]|li|ul|ol)>/gi, '\n')
    .replace(/<li>/gi, '- ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

// --------------------------------------------- FABRICATED reference tables
/** Brand home province. Known brands are real; the rest are assigned deterministically. */
const BRAND_PROVINCE = {
  Sokfarm: 'Trà Vinh',
  'OCOP Việt': 'Đồng Tháp',
  'Dr. Trung': 'Đà Nẵng',
  'Bh Nong': 'Đà Nẵng',
  'Chất Việt': 'Đà Nẵng',
};

const PROVINCE_POOL = [
  'Hà Nội', 'Lào Cai', 'Sơn La', 'Thái Nguyên', 'Hà Giang', 'Quảng Ninh',
  'Thanh Hóa', 'Nghệ An', 'Thừa Thiên Huế', 'Đà Nẵng', 'Quảng Nam',
  'Lâm Đồng', 'Đắk Lắk', 'Gia Lai', 'Khánh Hòa', 'Bến Tre', 'Trà Vinh',
  'Đồng Tháp', 'An Giang', 'Cần Thơ', 'Cà Mau', 'Tiền Giang',
];

const ISSUING_BODIES = [
  'Ủy ban nhân dân tỉnh',
  'Hội đồng đánh giá sản phẩm OCOP cấp tỉnh',
  'Sở Nông nghiệp và Phát triển nông thôn',
];

function provinceFor(brand) {
  if (BRAND_PROVINCE[brand]) return BRAND_PROVINCE[brand];
  return PROVINCE_POOL[hash(brand) % PROVINCE_POOL.length];
}

/** Maps a storefront category name onto the seed script's root category groups. */
function groupCodeFor(name) {
  const n = name.toLowerCase();
  if (/trà|tra |thảo mộc|thao moc|đông trùng|dong trung|yến|sâm/.test(n)) return 'HERBAL';
  if (/nước|nuoc|thức uống|thuc uong|rượu|ruou|cà phê|ca phe|sữa|sua/.test(n)) return 'BEVERAGE';
  if (/thủ công|thu cong|quà tặng|qua tang|set quà/.test(n)) return 'FOOD';
  return 'FOOD';
}

// ------------------------------------------------------- source: ocopfoods
function readOcopFoods() {
  const dir = PAGES_DIR;
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const file of fs.readdirSync(dir).sort()) {
    const html = fs.readFileSync(path.join(dir, file), 'utf8');
    const m = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
    if (!m) continue;
    let detail;
    try {
      detail = JSON.parse(m[1]).props?.pageProps?.initialState?.products?.productDetail;
    } catch {
      continue;
    }
    if (!detail?.name) continue;
    const images = (detail.ref_attachments ?? [])
      .filter((a) => a.type === 'image' && a.url)
      .map((a) => a.url);
    if (images.length === 0) continue;
    out.push({
      source: 'ocopfoods.vn',
      sourceCode: detail.code,
      name: detail.name.trim(),
      unit: (detail.ref_attributes ?? []).find((a) => a.name === 'Đơn vị')?.value ?? null,
      brand: (detail.trade_mark_name || 'OCOP Foods').trim(),
      categoryName: normalizeTitle(detail.category_name || 'Đặc sản vùng miền'),
      price: roundPrice(Number(detail.price) || 0),
      stock: Number(detail.on_hand) || 0,
      descriptionHtml: stripBoilerplate(cleanHtml(detail.description)),
      images,
    });
  }
  return out;
}

// -------------------------------------------------------- source: ocopviet
function readOcopViet() {
  const file = VIET_FEED_FILE;
  if (!fs.existsSync(file)) return [];
  const { products } = JSON.parse(fs.readFileSync(file, 'utf8'));
  return products
    .filter((p) => p.images?.length)
    .map((p) => {
      const variant = p.variants?.[0];
      const price = Number(variant?.price) || 0;
      return {
        source: 'ocopviet.com.vn',
        sourceCode: variant?.sku || null,
        name: p.title.replace(/\s*[–-]\s*(Chua ngọt|Ngọt tự nhiên|Ngon Rẻ).*$/i, '').trim(),
        unit: 'Gói',
        brand: (p.vendor || 'OCOP Việt').trim(),
        categoryName: normalizeTitle(p.product_type || 'Trái cây sấy'),
        // FABRICATED: the storefront publishes price 0 for every variant.
        price: roundPrice(price > 0 ? price : 45_000 + (hash(p.handle) % 8) * 5_000),
        stock: 40 + (hash(p.handle) % 120),
        descriptionHtml: stripBoilerplate(cleanHtml(p.body_html)),
        images: p.images.map((i) => i.src),
      };
    });
}

// ------------------------------------------------------------------ build
await crawl();

const raw = [...readOcopFoods(), ...readOcopViet()];

// Deduplicate by normalized name; keep the entry with more images.
const byName = new Map();
for (const item of raw) {
  const key = slugify(item.name);
  const prev = byName.get(key);
  if (!prev || item.images.length > prev.images.length) byName.set(key, item);
}
const items = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name, 'vi'));

const categories = [];
const categoryIdByName = new Map();
for (const item of items) {
  if (categoryIdByName.has(item.categoryName)) continue;
  const id = categories.length + 1;
  categoryIdByName.set(item.categoryName, id);
  categories.push({
    id,
    name: item.categoryName,
    slug: slugify(item.categoryName),
    group_code: groupCodeFor(item.categoryName),
  });
}

const stores = [];
const storeIdByBrand = new Map();
for (const item of items) {
  if (storeIdByBrand.has(item.brand)) continue;
  const id = stores.length + 1;
  storeIdByBrand.set(item.brand, id);
  const province = provinceFor(item.brand);
  stores.push({
    id,
    store_name: item.brand,
    slug: slugify(item.brand),
    // FABRICATED: tax id and phone are not published by either storefront.
    tax_id: String(3_000_000_000 + hash(item.brand) % 999_999_999),
    contact_phone: `09${String(10_000_000 + (hash(item.brand) % 89_999_999))}`,
    address_province: province,
    address_detail: `Khu sản xuất tập trung, ${province}`,
  });
}

const products = [];
const product_media = [];
const ocop_certifications = [];
const product_stories = [];

items.forEach((item, index) => {
  const id = index + 1;
  const h = hash(item.name);
  products.push({
    id,
    store_id: storeIdByBrand.get(item.brand),
    category_id: categoryIdByName.get(item.categoryName),
    name: item.unit ? `${item.name} (${item.unit})` : item.name,
    slug: slugify(item.name),
    short_description: toPlain(item.descriptionHtml, 220) || item.name,
    description: toParagraphs(item.descriptionHtml) || item.name,
    base_price: item.price,
    is_featured: index < 12,
    source_url: item.source,
    source_code: item.sourceCode,
    stock_quantity: item.stock,
  });

  item.images.forEach((url, idx) => {
    product_media.push({ product_id: id, media_url: url, is_primary: idx === 0 });
  });

  // FABRICATED: no storefront publishes the OCOP decision behind a product.
  const stars = [3, 4, 4, 5][h % 4];
  ocop_certifications.push({
    product_id: id,
    star_rating: stars,
    decision_number: `${1000 + (h % 8999)}/QD-UBND`,
    issuing_body: ISSUING_BODIES[h % ISSUING_BODIES.length],
    proof_url: item.images[0],
  });

  product_stories.push({
    product_id: id,
    title: `Câu chuyện ${item.name}`,
    cultural_context: `${item.name} là sản phẩm tiêu biểu của ${provinceFor(item.brand)}, gắn với tập quán canh tác và chế biến của địa phương.`,
    crafting_process: toPlain(item.descriptionHtml, 400) || 'Chế biến theo quy trình truyền thống kết hợp thiết bị hiện đại.',
    ingredients_origin: `Nguyên liệu thu mua từ vùng trồng tại ${provinceFor(item.brand)}.`,
  });
});

const dataset = {
  generated_at: new Date().toISOString(),
  sources: ['https://ocopfoods.vn/', 'https://ocopviet.com.vn/'],
  categories,
  stores,
  products,
  product_media,
  ocop_certifications,
  product_stories,
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(dataset, null, 2));

process.stdout.write(
  `categories=${categories.length} stores=${stores.length} products=${products.length} media=${product_media.length}\n` +
    `price 0: ${products.filter((p) => p.base_price === 0).length}\n` +
    `empty description: ${products.filter((p) => !p.description || p.description === p.name).length}\n` +
    `written: ${OUT}\n`,
);
