-- GIMT.Store database schema (MySQL 8.0+ / MariaDB 10.6+)
-- Money is DECIMAL(10,2) INR, GST-inclusive. All timestamps are stored in IST (+05:30).
-- Every statement is idempotent on an empty database; `php bin/console.php migrate` runs it once.

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ───────────────────────── Users & access ─────────────────────────
CREATE TABLE users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL,
  phone VARCHAR(20) NULL,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'customer', -- customer | super_admin | manager | catalog | orders | accounts | support
  status ENUM('active','blocked') NOT NULL DEFAULT 'active',
  avatar VARCHAR(255) NULL,
  email_verified_at DATETIME NULL,
  marketing_opt_in TINYINT(1) NOT NULL DEFAULT 0,
  whatsapp_opt_in TINYINT(1) NOT NULL DEFAULT 0,           -- order updates; the choice for the next order
  whatsapp_marketing_opt_in TINYINT(1) NOT NULL DEFAULT 0,
  admin_note TEXT NULL,
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  last_login_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email),
  KEY ix_users_role (role, status),
  KEY ix_users_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE sessions (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  token_hash CHAR(64) NOT NULL,               -- sha256 of the opaque cookie token
  scope ENUM('store','admin') NOT NULL DEFAULT 'store',
  user_id INT UNSIGNED NOT NULL,
  ip VARCHAR(45) NULL,
  user_agent VARCHAR(255) NULL,
  last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_sessions_token (token_hash),
  KEY ix_sessions_user (user_id),
  KEY ix_sessions_exp (expires_at),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE user_tokens (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  type ENUM('password_reset','email_verify') NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_user_tokens (token_hash),
  KEY ix_user_tokens_user (user_id, type),
  CONSTRAINT fk_user_tokens_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE addresses (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  label VARCHAR(30) NOT NULL DEFAULT 'Home',
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  line1 VARCHAR(200) NOT NULL,
  line2 VARCHAR(200) NULL,
  landmark VARCHAR(120) NULL,
  city VARCHAR(80) NOT NULL,
  state VARCHAR(60) NOT NULL,
  pincode CHAR(6) NOT NULL,
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY ix_addresses_user (user_id),
  CONSTRAINT fk_addresses_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ───────────────────────── Catalogue ─────────────────────────
CREATE TABLE categories (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  parent_id INT UNSIGNED NULL,
  name VARCHAR(120) NOT NULL,
  short_name VARCHAR(60) NULL,                -- used in the nav bar, e.g. "Books"
  slug VARCHAR(140) NOT NULL,
  tagline VARCHAR(160) NULL,
  description TEXT NULL,
  icon VARCHAR(60) NULL,                      -- lucide icon name (kebab-case)
  image VARCHAR(255) NULL,                    -- /images/... (static) or media path
  tint VARCHAR(20) NULL,                      -- tile background hex
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  show_in_menu TINYINT(1) NOT NULL DEFAULT 1,
  seo_title VARCHAR(190) NULL,
  seo_description VARCHAR(320) NULL,
  seo_content MEDIUMTEXT NULL,                -- HTML shown below the listing
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_categories_slug (slug),
  KEY ix_categories_parent (parent_id, sort_order),
  CONSTRAINT fk_categories_parent FOREIGN KEY (parent_id) REFERENCES categories(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE brands (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kind ENUM('brand','publisher') NOT NULL DEFAULT 'brand',
  name VARCHAR(120) NOT NULL,
  slug VARCHAR(140) NOT NULL,
  logo VARCHAR(255) NULL,
  description TEXT NULL,
  website VARCHAR(190) NULL,
  seo_title VARCHAR(190) NULL,
  seo_description VARCHAR(320) NULL,
  is_featured TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_brands_slug (slug),
  KEY ix_brands_kind (kind, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE authors (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  slug VARCHAR(140) NOT NULL,
  bio TEXT NULL,
  photo VARCHAR(255) NULL,
  seo_title VARCHAR(190) NULL,
  seo_description VARCHAR(320) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_authors_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Class / course / exam / subject / board / language used by filters and landing pages.
CREATE TABLE terms (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  type ENUM('class','course','exam','subject','board','language') NOT NULL,
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(120) NOT NULL,
  tagline VARCHAR(160) NULL,
  description TEXT NULL,
  icon VARCHAR(60) NULL,
  tint VARCHAR(20) NULL,
  is_popular TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  seo_title VARCHAR(190) NULL,
  seo_description VARCHAR(320) NULL,
  UNIQUE KEY uq_terms (type, slug),
  KEY ix_terms_type (type, is_active, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE vendors (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company VARCHAR(160) NOT NULL,
  contact_name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  gstin VARCHAR(15) NULL,
  address VARCHAR(300) NULL,
  city VARCHAR(80) NULL,
  state VARCHAR(60) NULL,
  supplies VARCHAR(300) NULL,                 -- what they sell
  message TEXT NULL,
  status ENUM('applied','approved','rejected','inactive') NOT NULL DEFAULT 'applied',
  admin_note TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY ix_vendors_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE products (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  type ENUM('physical','digital') NOT NULL DEFAULT 'physical',
  is_book TINYINT(1) NOT NULL DEFAULT 0,
  is_combo TINYINT(1) NOT NULL DEFAULT 0,
  sku VARCHAR(60) NOT NULL,
  name VARCHAR(200) NOT NULL,
  slug VARCHAR(220) NOT NULL,
  subtitle VARCHAR(200) NULL,
  short_description VARCHAR(500) NULL,
  description MEDIUMTEXT NULL,                -- sanitised HTML
  highlights JSON NULL,                       -- string[]
  category_id INT UNSIGNED NOT NULL,          -- leaf (sub)category
  brand_id INT UNSIGNED NULL,                 -- brand or publisher
  vendor_id INT UNSIGNED NULL,
  mrp DECIMAL(10,2) NOT NULL,
  price DECIMAL(10,2) NOT NULL,               -- selling price incl. GST
  cost_price DECIMAL(10,2) NULL,
  gst_rate DECIMAL(5,2) NOT NULL DEFAULT 0,
  hsn_code VARCHAR(10) NULL,
  stock_qty INT NOT NULL DEFAULT 0,           -- ignored for digital
  low_stock_threshold INT NOT NULL DEFAULT 10,
  max_per_order INT NOT NULL DEFAULT 20,
  weight_grams INT NOT NULL DEFAULT 0,
  image VARCHAR(255) NULL,                    -- media path relative to /media, e.g. products/abc.webp
  status ENUM('draft','active','archived') NOT NULL DEFAULT 'active',
  is_featured TINYINT(1) NOT NULL DEFAULT 0,
  is_bestseller TINYINT(1) NOT NULL DEFAULT 0,
  is_trending TINYINT(1) NOT NULL DEFAULT 0,
  is_new TINYINT(1) NOT NULL DEFAULT 0,
  is_returnable TINYINT(1) NOT NULL DEFAULT 1,
  sold_count INT UNSIGNED NOT NULL DEFAULT 0,
  view_count INT UNSIGNED NOT NULL DEFAULT 0,
  rating_avg DECIMAL(3,2) NOT NULL DEFAULT 0,
  rating_count INT UNSIGNED NOT NULL DEFAULT 0,
  rating_is_demo TINYINT(1) NOT NULL DEFAULT 0, -- 1 = placeholder numbers from seed; never emitted as structured data
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  search_text TEXT NULL,                      -- authors, isbn, publisher, terms, tags (maintained by backend)
  seo_title VARCHAR(190) NULL,
  seo_description VARCHAR(320) NULL,
  published_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_products_sku (sku),
  UNIQUE KEY uq_products_slug (slug),
  KEY ix_products_cat (category_id, status),
  KEY ix_products_brand (brand_id, status),
  KEY ix_products_vendor (vendor_id),
  KEY ix_products_price (status, price),
  KEY ix_products_sold (status, sold_count),
  KEY ix_products_new (status, published_at),
  FULLTEXT KEY ft_products (name, subtitle, search_text),
  CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT,
  CONSTRAINT fk_products_brand FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE SET NULL,
  CONSTRAINT fk_products_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per book / e-book (products.is_book = 1).
CREATE TABLE product_books (
  product_id INT UNSIGNED PRIMARY KEY,
  isbn13 CHAR(13) NULL,
  isbn10 CHAR(10) NULL,
  edition VARCHAR(60) NULL,
  language VARCHAR(40) NULL,
  pages INT UNSIGNED NULL,
  binding VARCHAR(40) NULL,                   -- Paperback | Hardcover | PDF | EPUB
  publication_year SMALLINT UNSIGNED NULL,
  UNIQUE KEY uq_books_isbn13 (isbn13),
  KEY ix_books_isbn10 (isbn10),
  CONSTRAINT fk_books_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE product_authors (
  product_id INT UNSIGNED NOT NULL,
  author_id INT UNSIGNED NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (product_id, author_id),
  KEY ix_pa_author (author_id),
  CONSTRAINT fk_pa_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  CONSTRAINT fk_pa_author FOREIGN KEY (author_id) REFERENCES authors(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE product_terms (
  product_id INT UNSIGNED NOT NULL,
  term_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (product_id, term_id),
  KEY ix_pt_term (term_id),
  CONSTRAINT fk_pt_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  CONSTRAINT fk_pt_term FOREIGN KEY (term_id) REFERENCES terms(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE product_images (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  product_id INT UNSIGNED NOT NULL,
  path VARCHAR(255) NOT NULL,
  alt VARCHAR(200) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  KEY ix_pi_product (product_id, sort_order),
  CONSTRAINT fk_pi_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE product_specs (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  product_id INT UNSIGNED NOT NULL,
  label VARCHAR(80) NOT NULL,
  value VARCHAR(300) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  KEY ix_ps_product (product_id, sort_order),
  CONSTRAINT fk_ps_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- What a combo pack contains (display only; the combo carries its own stock).
CREATE TABLE product_bundle_items (
  bundle_id INT UNSIGNED NOT NULL,
  product_id INT UNSIGNED NOT NULL,
  qty INT NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (bundle_id, product_id),
  CONSTRAINT fk_pbi_bundle FOREIGN KEY (bundle_id) REFERENCES products(id) ON DELETE CASCADE,
  CONSTRAINT fk_pbi_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Files live in backend/storage/ebooks (outside the web root).
CREATE TABLE digital_files (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  product_id INT UNSIGNED NOT NULL,
  title VARCHAR(200) NOT NULL,
  storage_path VARCHAR(255) NOT NULL,         -- random name relative to storage/ebooks
  original_name VARCHAR(200) NOT NULL,
  mime VARCHAR(80) NOT NULL DEFAULT 'application/pdf',
  size_bytes BIGINT UNSIGNED NOT NULL DEFAULT 0,
  sha256 CHAR(64) NULL,
  is_sample TINYINT(1) NOT NULL DEFAULT 0,    -- free preview, downloadable by anyone
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_df_product (product_id, is_active),
  CONSTRAINT fk_df_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE collections (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  slug VARCHAR(140) NOT NULL,
  tagline VARCHAR(200) NULL,
  description TEXT NULL,
  image VARCHAR(255) NULL,
  icon VARCHAR(60) NULL,
  tint VARCHAR(20) NULL,
  mode ENUM('rule','manual') NOT NULL DEFAULT 'manual',
  rules JSON NULL,  -- same keys as ProductQuery: {"max_price":99,"sort":"newest","flag":"is_new","category":"slug","type":"digital","exam":"upsc","min_discount":20,"is_combo":true}
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  show_in_menu TINYINT(1) NOT NULL DEFAULT 1,
  seo_title VARCHAR(190) NULL,
  seo_description VARCHAR(320) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_collections_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE collection_products (
  collection_id INT UNSIGNED NOT NULL,
  product_id INT UNSIGNED NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (collection_id, product_id),
  KEY ix_cp_product (product_id),
  CONSTRAINT fk_cp_collection FOREIGN KEY (collection_id) REFERENCES collections(id) ON DELETE CASCADE,
  CONSTRAINT fk_cp_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Time-boxed price. While active the deal price IS the selling price everywhere.
CREATE TABLE deals (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  product_id INT UNSIGNED NOT NULL,
  title VARCHAR(120) NULL,
  deal_price DECIMAL(10,2) NOT NULL,
  starts_at DATETIME NOT NULL,
  ends_at DATETIME NOT NULL,
  is_deal_of_day TINYINT(1) NOT NULL DEFAULT 0,
  renews_daily TINYINT(1) NOT NULL DEFAULT 0, -- countdown runs to midnight; ends_at is the real end
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_deals_active (is_active, starts_at, ends_at),
  KEY ix_deals_product (product_id),
  CONSTRAINT fk_deals_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE stock_movements (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  product_id INT UNSIGNED NOT NULL,
  type ENUM('opening','purchase','sale','cancel','return','adjustment','damage') NOT NULL,
  qty INT NOT NULL,                           -- signed change
  balance_after INT NOT NULL,
  ref_type VARCHAR(30) NULL,                  -- order | purchase | return
  ref_id INT UNSIGNED NULL,
  note VARCHAR(255) NULL,
  user_id INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_sm_product (product_id, created_at),
  KEY ix_sm_ref (ref_type, ref_id),
  CONSTRAINT fk_sm_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ───────────────────────── Cart, wishlist, coupons ─────────────────────────
CREATE TABLE coupons (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(30) NOT NULL,
  title VARCHAR(120) NOT NULL,
  description VARCHAR(300) NULL,
  type ENUM('percent','fixed','free_shipping') NOT NULL,
  value DECIMAL(10,2) NOT NULL DEFAULT 0,
  max_discount DECIMAL(10,2) NULL,
  min_subtotal DECIMAL(10,2) NOT NULL DEFAULT 0,
  category_id INT UNSIGNED NULL,              -- limits the discount to this category tree
  first_order_only TINYINT(1) NOT NULL DEFAULT 0,
  usage_limit INT UNSIGNED NULL,
  per_user_limit INT UNSIGNED NULL,
  used_count INT UNSIGNED NOT NULL DEFAULT 0,
  starts_at DATETIME NULL,
  ends_at DATETIME NULL,
  is_public TINYINT(1) NOT NULL DEFAULT 1,    -- listed on /offers and in the cart
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_coupons_code (code),
  CONSTRAINT fk_coupons_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE carts (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  token_hash CHAR(64) NULL,                   -- guest cart cookie
  user_id INT UNSIGNED NULL,
  coupon_code VARCHAR(30) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_carts_token (token_hash),
  UNIQUE KEY uq_carts_user (user_id),
  CONSTRAINT fk_carts_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE cart_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  cart_id INT UNSIGNED NOT NULL,
  product_id INT UNSIGNED NOT NULL,
  qty INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_cart_items (cart_id, product_id),
  CONSTRAINT fk_ci_cart FOREIGN KEY (cart_id) REFERENCES carts(id) ON DELETE CASCADE,
  CONSTRAINT fk_ci_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE wishlists (
  user_id INT UNSIGNED NOT NULL,
  product_id INT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, product_id),
  CONSTRAINT fk_wl_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_wl_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ───────────────────────── Shipping ─────────────────────────
CREATE TABLE shipping_methods (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(30) NOT NULL,                  -- standard | express
  name VARCHAR(80) NOT NULL,
  description VARCHAR(200) NULL,
  base_charge DECIMAL(10,2) NOT NULL DEFAULT 0,   -- covers the first base_weight_grams
  base_weight_grams INT NOT NULL DEFAULT 1000,
  per_500g_charge DECIMAL(10,2) NOT NULL DEFAULT 0,
  free_above DECIMAL(10,2) NULL,
  eta_min_days INT NOT NULL DEFAULT 3,
  eta_max_days INT NOT NULL DEFAULT 7,
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_shipping_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Longest matching prefix wins; no match = serviceable with defaults.
CREATE TABLE pincode_rules (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  prefix VARCHAR(6) NOT NULL,
  label VARCHAR(100) NULL,
  is_serviceable TINYINT(1) NOT NULL DEFAULT 1,
  cod_available TINYINT(1) NOT NULL DEFAULT 1,
  extra_charge DECIMAL(10,2) NOT NULL DEFAULT 0,
  extra_days INT NOT NULL DEFAULT 0,
  UNIQUE KEY uq_pincode_prefix (prefix)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ───────────────────────── Orders & payments ─────────────────────────
CREATE TABLE orders (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_number VARCHAR(20) NOT NULL,          -- GIMT + 4..n digits, e.g. GIMT2456
  invoice_number VARCHAR(30) NULL,            -- assigned when the order is confirmed, e.g. GS/2026-27/000123
  user_id INT UNSIGNED NOT NULL,
  idempotency_key VARCHAR(64) NULL,
  status ENUM('pending_payment','placed','processing','packed','shipped','out_for_delivery','delivered','cancelled','returned') NOT NULL DEFAULT 'placed',
  payment_method ENUM('cashfree','cod') NOT NULL,
  payment_status ENUM('unpaid','paid','failed','partially_refunded','refunded') NOT NULL DEFAULT 'unpaid',
  item_count INT NOT NULL DEFAULT 0,
  has_physical TINYINT(1) NOT NULL DEFAULT 1,
  has_digital TINYINT(1) NOT NULL DEFAULT 0,
  mrp_total DECIMAL(12,2) NOT NULL DEFAULT 0,
  subtotal DECIMAL(12,2) NOT NULL DEFAULT 0,        -- sum of selling prices
  coupon_code VARCHAR(30) NULL,
  coupon_discount DECIMAL(12,2) NOT NULL DEFAULT 0,
  shipping_method VARCHAR(30) NULL,
  shipping_total DECIMAL(12,2) NOT NULL DEFAULT 0,
  cod_fee DECIMAL(12,2) NOT NULL DEFAULT 0,
  tax_total DECIMAL(12,2) NOT NULL DEFAULT 0,       -- GST contained in the totals
  grand_total DECIMAL(12,2) NOT NULL DEFAULT 0,
  refunded_total DECIMAL(12,2) NOT NULL DEFAULT 0,
  contact_name VARCHAR(120) NOT NULL,
  contact_email VARCHAR(190) NOT NULL,
  contact_phone VARCHAR(20) NOT NULL,
  ship_line1 VARCHAR(200) NULL,
  ship_line2 VARCHAR(200) NULL,
  ship_landmark VARCHAR(120) NULL,
  ship_city VARCHAR(80) NULL,
  ship_state VARCHAR(60) NULL,
  ship_pincode CHAR(6) NULL,
  gstin VARCHAR(15) NULL,
  business_name VARCHAR(160) NULL,
  customer_note VARCHAR(500) NULL,
  whatsapp_opt_in TINYINT(1) NOT NULL DEFAULT 0,    -- may get updates about this order on WhatsApp
  admin_note TEXT NULL,
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  is_test TINYINT(1) NOT NULL DEFAULT 0,            -- paid in the test mode of Cashfree: no sale, no real invoice number
  stock_released TINYINT(1) NOT NULL DEFAULT 0,     -- guards against double restock
  expires_at DATETIME NULL,                         -- unpaid online orders auto-cancel after this
  placed_at DATETIME NULL,
  delivered_at DATETIME NULL,
  cancelled_at DATETIME NULL,
  cancel_reason VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_orders_number (order_number),
  UNIQUE KEY uq_orders_invoice (invoice_number),
  UNIQUE KEY uq_orders_idem (user_id, idempotency_key),
  KEY ix_orders_user (user_id, created_at),
  KEY ix_orders_status (status, created_at),
  KEY ix_orders_created (created_at),
  CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE order_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id INT UNSIGNED NOT NULL,
  product_id INT UNSIGNED NULL,
  type ENUM('physical','digital') NOT NULL DEFAULT 'physical',
  name VARCHAR(200) NOT NULL,
  slug VARCHAR(220) NULL,
  sku VARCHAR(60) NULL,
  isbn13 CHAR(13) NULL,
  image VARCHAR(255) NULL,
  hsn_code VARCHAR(10) NULL,
  mrp DECIMAL(10,2) NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  cost_price DECIMAL(10,2) NULL,
  qty INT NOT NULL,
  discount DECIMAL(12,2) NOT NULL DEFAULT 0,        -- coupon share for this line
  gst_rate DECIMAL(5,2) NOT NULL DEFAULT 0,
  tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0,      -- GST contained in line_total
  line_total DECIMAL(12,2) NOT NULL,                -- price*qty - discount
  returned_qty INT NOT NULL DEFAULT 0,
  KEY ix_oi_order (order_id),
  KEY ix_oi_product (product_id),
  CONSTRAINT fk_oi_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_oi_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE order_events (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id INT UNSIGNED NOT NULL,
  status VARCHAR(30) NOT NULL,                -- order status or payment_* / refund_* / note
  message VARCHAR(300) NULL,
  is_public TINYINT(1) NOT NULL DEFAULT 1,    -- shown to the customer
  user_id INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_oe_order (order_id, created_at),
  CONSTRAINT fk_oe_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE shipments (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id INT UNSIGNED NOT NULL,
  courier VARCHAR(80) NOT NULL,
  tracking_number VARCHAR(80) NOT NULL,
  tracking_url VARCHAR(300) NULL,
  status ENUM('packed','shipped','in_transit','out_for_delivery','delivered','failed','returned') NOT NULL DEFAULT 'shipped',
  eta DATE NULL,
  shipped_at DATETIME NULL,
  delivered_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_ship_order (order_id),
  KEY ix_ship_tracking (tracking_number),
  CONSTRAINT fk_ship_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE payments (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id INT UNSIGNED NOT NULL,
  gateway ENUM('cashfree','cod','simulator') NOT NULL,
  account VARCHAR(120) NULL,                  -- the Cashfree account it was opened with: "sandbox:<App ID>" or "production:<App ID>"
  gateway_order_id VARCHAR(80) NULL,          -- our id sent to Cashfree (order_number + attempt)
  gateway_payment_id VARCHAR(80) NULL,        -- cf_payment_id
  payment_session_id TEXT NULL,
  amount DECIMAL(12,2) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'INR',
  status ENUM('created','pending','success','failed','expired','refunded') NOT NULL DEFAULT 'created',
  method VARCHAR(40) NULL,                    -- upi, card, netbanking…
  error_message VARCHAR(300) NULL,
  raw JSON NULL,
  paid_at DATETIME NULL,
  ask_at DATETIME NULL,                       -- the order is closed, but Cashfree gave no final answer yet: ask again then
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_payments_gateway_order (gateway, gateway_order_id),
  KEY ix_payments_order (order_id),
  KEY ix_payments_created (created_at),
  KEY ix_payments_ask (ask_at),
  CONSTRAINT fk_payments_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE payment_webhooks (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  gateway VARCHAR(20) NOT NULL,
  event_key CHAR(64) NOT NULL,                -- sha256(timestamp + raw body): dedupes retries
  event_type VARCHAR(60) NULL,
  gateway_order_id VARCHAR(80) NULL,
  payload JSON NULL,
  processed_at DATETIME NULL,
  error VARCHAR(300) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_webhook_event (gateway, event_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE refunds (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id INT UNSIGNED NOT NULL,
  payment_id INT UNSIGNED NULL,
  return_id INT UNSIGNED NULL,                -- return_requests.id that is complete when the money has gone back
  refund_ref VARCHAR(60) NOT NULL,            -- our refund_id
  gateway_refund_id VARCHAR(80) NULL,
  amount DECIMAL(12,2) NOT NULL,
  reason VARCHAR(255) NULL,
  mode ENUM('gateway','manual') NOT NULL DEFAULT 'gateway',
  status ENUM('pending','success','failed') NOT NULL DEFAULT 'pending',
  user_id INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_refund_ref (refund_ref),
  KEY ix_refunds_order (order_id),
  CONSTRAINT fk_refunds_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE return_requests (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id INT UNSIGNED NOT NULL,
  order_item_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  qty INT NOT NULL DEFAULT 1,
  reason VARCHAR(80) NOT NULL,
  details VARCHAR(500) NULL,
  status ENUM('requested','approved','rejected','received','refunded') NOT NULL DEFAULT 'requested',
  admin_note VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY ix_rr_status (status, created_at),
  KEY ix_rr_order (order_id),
  CONSTRAINT fk_rr_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_rr_item FOREIGN KEY (order_item_id) REFERENCES order_items(id) ON DELETE CASCADE,
  CONSTRAINT fk_rr_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE coupon_redemptions (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  coupon_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  order_id INT UNSIGNED NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_cr_order (order_id),
  KEY ix_cr_coupon_user (coupon_id, user_id),
  CONSTRAINT fk_cr_coupon FOREIGN KEY (coupon_id) REFERENCES coupons(id) ON DELETE CASCADE,
  CONSTRAINT fk_cr_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_cr_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ───────────────────────── Digital downloads ─────────────────────────
CREATE TABLE digital_entitlements (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  product_id INT UNSIGNED NOT NULL,
  order_id INT UNSIGNED NOT NULL,
  order_item_id INT UNSIGNED NOT NULL,
  max_downloads INT NOT NULL DEFAULT 10,
  download_count INT NOT NULL DEFAULT 0,
  revoked_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_de_item (order_item_id),
  KEY ix_de_user (user_id),
  CONSTRAINT fk_de_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_de_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  CONSTRAINT fk_de_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_de_item FOREIGN KEY (order_item_id) REFERENCES order_items(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE download_tokens (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  token_hash CHAR(64) NOT NULL,
  entitlement_id INT UNSIGNED NOT NULL,
  file_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  expires_at DATETIME NOT NULL,               -- 10 minutes after issue
  used_at DATETIME NULL,
  ip VARCHAR(45) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_dt_token (token_hash),
  KEY ix_dt_ent (entitlement_id),
  CONSTRAINT fk_dt_ent FOREIGN KEY (entitlement_id) REFERENCES digital_entitlements(id) ON DELETE CASCADE,
  CONSTRAINT fk_dt_file FOREIGN KEY (file_id) REFERENCES digital_files(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ───────────────────────── Reviews ─────────────────────────
CREATE TABLE reviews (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  product_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NULL,
  order_item_id INT UNSIGNED NULL,
  author_name VARCHAR(80) NOT NULL,
  rating TINYINT UNSIGNED NOT NULL,
  title VARCHAR(120) NULL,
  body TEXT NULL,
  status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  is_verified TINYINT(1) NOT NULL DEFAULT 0,  -- author bought the product
  is_featured TINYINT(1) NOT NULL DEFAULT 0,  -- shown on the homepage
  is_demo TINYINT(1) NOT NULL DEFAULT 0,      -- seed content; never emitted as structured data
  admin_reply TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_reviews_user_product (user_id, product_id),
  KEY ix_reviews_product (product_id, status),
  KEY ix_reviews_status (status, created_at),
  CONSTRAINT fk_reviews_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  CONSTRAINT fk_reviews_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ───────────────────────── Content / CMS ─────────────────────────
CREATE TABLE pages (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(120) NOT NULL,
  title VARCHAR(160) NOT NULL,
  body MEDIUMTEXT NOT NULL,                   -- sanitised HTML
  seo_title VARCHAR(190) NULL,
  seo_description VARCHAR(320) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pages_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE blog_posts (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(190) NOT NULL,
  title VARCHAR(200) NOT NULL,
  excerpt VARCHAR(400) NULL,
  body MEDIUMTEXT NOT NULL,
  cover VARCHAR(255) NULL,
  topic VARCHAR(60) NULL,
  author_name VARCHAR(120) NULL,
  status ENUM('draft','published') NOT NULL DEFAULT 'draft',
  published_at DATETIME NULL,
  seo_title VARCHAR(190) NULL,
  seo_description VARCHAR(320) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_blog_slug (slug),
  KEY ix_blog_pub (status, published_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE faqs (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  topic VARCHAR(60) NOT NULL,                 -- Orders, Payments, Shipping, Returns, E-books, Bulk Orders, Account
  question VARCHAR(255) NOT NULL,
  answer TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  KEY ix_faqs (topic, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE media (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  path VARCHAR(255) NOT NULL,
  original_name VARCHAR(200) NULL,
  alt VARCHAR(200) NULL,
  width INT NULL,
  height INT NULL,
  size_bytes INT UNSIGNED NOT NULL DEFAULT 0,
  user_id INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_media_path (path)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ───────────────────────── Enquiries ─────────────────────────
CREATE TABLE newsletter_subscribers (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(190) NOT NULL,
  name VARCHAR(120) NULL,                         -- as typed in a popup, checked by nobody: for the staff, not for mails
  status ENUM('subscribed','unsubscribed') NOT NULL DEFAULT 'subscribed',
  unsubscribe_token CHAR(40) NOT NULL,
  source VARCHAR(40) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_newsletter_email (email),
  UNIQUE KEY uq_newsletter_token (unsubscribe_token)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE contact_messages (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL,
  phone VARCHAR(20) NULL,
  subject VARCHAR(160) NOT NULL,
  message TEXT NOT NULL,
  order_number VARCHAR(20) NULL,
  status ENUM('new','replied','closed') NOT NULL DEFAULT 'new',
  admin_note TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_cm_status (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE bulk_quotes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  quote_number VARCHAR(20) NOT NULL,          -- BQ1001…
  kind ENUM('bulk_order','partnership','custom_book_sets','lab_stem_kits') NOT NULL DEFAULT 'bulk_order',
  user_id INT UNSIGNED NULL,
  institution_name VARCHAR(190) NOT NULL,
  institution_type VARCHAR(60) NOT NULL,      -- School | College | Coaching | Library | NGO | Corporate | Other
  contact_name VARCHAR(120) NOT NULL,
  designation VARCHAR(80) NULL,
  email VARCHAR(190) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  city VARCHAR(80) NOT NULL,
  state VARCHAR(60) NOT NULL,
  pincode CHAR(6) NULL,
  gstin VARCHAR(15) NULL,
  requirement TEXT NOT NULL,
  estimated_qty INT NULL,
  budget DECIMAL(12,2) NULL,
  needed_by DATE NULL,
  whatsapp_opt_in TINYINT(1) NOT NULL DEFAULT 0,
  status ENUM('new','reviewing','quoted','accepted','fulfilled','rejected','closed') NOT NULL DEFAULT 'new',
  quoted_amount DECIMAL(12,2) NULL,
  quote_message TEXT NULL,
  quote_valid_until DATE NULL,
  admin_note TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_bq_number (quote_number),
  KEY ix_bq_status (status, created_at),
  CONSTRAINT fk_bq_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE bulk_quote_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  quote_id INT UNSIGNED NOT NULL,
  product_id INT UNSIGNED NULL,
  description VARCHAR(255) NOT NULL,
  qty INT NOT NULL,
  quoted_price DECIMAL(10,2) NULL,            -- per unit
  KEY ix_bqi_quote (quote_id),
  CONSTRAINT fk_bqi_quote FOREIGN KEY (quote_id) REFERENCES bulk_quotes(id) ON DELETE CASCADE,
  CONSTRAINT fk_bqi_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ───────────────────────── Purchasing & accounting ─────────────────────────
CREATE TABLE purchases (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  purchase_number VARCHAR(20) NOT NULL,       -- PO1001…
  vendor_id INT UNSIGNED NOT NULL,
  bill_number VARCHAR(60) NULL,
  purchase_date DATE NOT NULL,
  status ENUM('draft','received','cancelled') NOT NULL DEFAULT 'draft', -- stock is added once, on received
  total DECIMAL(12,2) NOT NULL DEFAULT 0,
  note VARCHAR(500) NULL,
  user_id INT UNSIGNED NULL,
  received_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_purchase_number (purchase_number),
  KEY ix_purchases_vendor (vendor_id),
  CONSTRAINT fk_purchases_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE purchase_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  purchase_id INT UNSIGNED NOT NULL,
  product_id INT UNSIGNED NOT NULL,
  qty INT NOT NULL,
  unit_cost DECIMAL(10,2) NOT NULL,
  KEY ix_pui_purchase (purchase_id),
  CONSTRAINT fk_pui_purchase FOREIGN KEY (purchase_id) REFERENCES purchases(id) ON DELETE CASCADE,
  CONSTRAINT fk_pui_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE vendor_payouts (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  vendor_id INT UNSIGNED NOT NULL,
  purchase_id INT UNSIGNED NULL,
  amount DECIMAL(12,2) NOT NULL,
  paid_on DATE NOT NULL,
  method VARCHAR(40) NOT NULL DEFAULT 'Bank transfer',
  reference VARCHAR(100) NULL,
  note VARCHAR(300) NULL,
  user_id INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_vp_vendor (vendor_id, paid_on),
  CONSTRAINT fk_vp_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE RESTRICT,
  CONSTRAINT fk_vp_purchase FOREIGN KEY (purchase_id) REFERENCES purchases(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE expenses (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  expense_date DATE NOT NULL,
  category VARCHAR(60) NOT NULL,              -- Shipping, Marketing, Salaries, Rent, Software, Other
  amount DECIMAL(12,2) NOT NULL,
  note VARCHAR(300) NULL,
  user_id INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_expenses_date (expense_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ───────────────────────── SEO, settings, operations ─────────────────────────
CREATE TABLE settings (
  setting_key VARCHAR(80) PRIMARY KEY,
  value JSON NOT NULL,
  is_public TINYINT(1) NOT NULL DEFAULT 0,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE seo_overrides (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  path VARCHAR(255) NOT NULL,                 -- e.g. /offers
  title VARCHAR(190) NULL,
  description VARCHAR(320) NULL,
  og_image VARCHAR(255) NULL,
  noindex TINYINT(1) NOT NULL DEFAULT 0,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_seo_path (path)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE redirects (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  from_path VARCHAR(255) NOT NULL,
  to_path VARCHAR(255) NOT NULL,
  code SMALLINT NOT NULL DEFAULT 301,
  hits INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_redirects_from (from_path)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE indexnow_log (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  url VARCHAR(500) NOT NULL,
  status ENUM('queued','sent','failed','skipped') NOT NULL DEFAULT 'queued',
  http_code SMALLINT NULL,
  message VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  sent_at DATETIME NULL,
  KEY ix_indexnow_status (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE search_queries (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  term VARCHAR(120) NOT NULL,
  hits INT UNSIGNED NOT NULL DEFAULT 1,
  last_results INT UNSIGNED NOT NULL DEFAULT 0,
  last_searched_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_search_term (term)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE notifications (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  type VARCHAR(40) NOT NULL,                  -- order | low_stock | bulk_quote | review | return | vendor | contact | security
  title VARCHAR(160) NOT NULL,
  body VARCHAR(300) NULL,
  link VARCHAR(200) NULL,                     -- admin path
  read_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_notifications (read_at, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE email_outbox (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  to_email VARCHAR(190) NOT NULL,
  to_name VARCHAR(120) NULL,
  subject VARCHAR(200) NOT NULL,
  html MEDIUMTEXT NOT NULL,
  text MEDIUMTEXT NULL,                       -- plain text version; null = made from the HTML
  headers JSON NULL,                          -- extra headers such as List-Unsubscribe
  is_marketing TINYINT(1) NOT NULL DEFAULT 0, -- waits behind mails about orders and accounts
  status ENUM('queued','sent','failed') NOT NULL DEFAULT 'queued',
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  error VARCHAR(300) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  next_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, -- not tried before; while a process delivers it, the end of its claim
  sent_at DATETIME NULL,
  KEY ix_outbox_status (status, created_at),
  KEY ix_outbox_due (status, next_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE audit_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NULL,
  action VARCHAR(60) NOT NULL,                -- product.update, order.status…
  entity VARCHAR(40) NULL,
  entity_id VARCHAR(40) NULL,
  summary VARCHAR(300) NULL,
  data JSON NULL,
  ip VARCHAR(45) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_audit_entity (entity, entity_id),
  KEY ix_audit_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE rate_limits (
  bucket CHAR(64) PRIMARY KEY,                -- sha256(action|ip or identity)
  hits INT UNSIGNED NOT NULL DEFAULT 0,
  reset_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE counters (
  name VARCHAR(40) PRIMARY KEY,               -- order | invoice_2026-27 | quote | purchase
  value INT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;

-- Seeded rows of tables that have no is_demo column; demo:clear deletes them.
CREATE TABLE demo_rows (
  table_name VARCHAR(40) NOT NULL,
  row_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (table_name, row_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
