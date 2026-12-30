# GIMT.Store build spec

Online store for Indian students, teachers and institutions: books, e-books, stationery, art, student gear, electronics, STEM kits, office and institutional supplies. Visual source of truth: `design/home-top.webp`, `design/home-mid.webp`, `design/footer.webp`, `design/admin-dashboard.webp`. Data contract: `docs/API.md`, `frontend/src/types/api.ts`, `frontend/src/types/admin.ts`, `backend/database/schema.sql`.

## 1. Stack and layout

| Part | Choice |
|---|---|
| Frontend | Next.js 16 App Router, React 19, TypeScript strict, Tailwind CSS 4. Server-rendered for SEO, client-side navigation like an SPA |
| Backend | Core PHP 8.2+ (no framework, no Composer packages at runtime), PDO MySQL, own PSR-4 autoloader, namespace `Gimt\` |
| Database | MySQL 8 / MariaDB 10.6+ |
| Payments | Cashfree PG (sandbox/production via `.env`) and COD |
| Search | driver interface: `mysql` (FULLTEXT, default) or `meilisearch` |

```
backend/
  public/        index.php (front controller), .htaccess, media/ (uploads + product images, cache/)
  src/Core/      Router Request Response Db Config Session… (foundation)
  src/Support/   shared domain services (foundation)
  src/Store/     public + customer controllers/services
  src/Admin/     admin controllers/services
  routes/        core.php catalog.php commerce.php admin-*.php : each returns fn(Router $r)
  config/        config.php permissions.php
  database/      schema.sql, seeds/
  storage/       ebooks/ logs/ cache/ (never web-accessible)
  bin/console.php
  tests/         *.php run by `php tests/run.php`
frontend/
  public/images/ design artwork
  src/app/(store)/…  storefront routes      src/app/admin/…  admin routes
  src/components/ui  shared kit             src/components/store|admin
  src/lib/  api client, seo, format, i18n   src/types/ contract
design/  docs/  tools/  .runtime/ (local DB + Apache config, git-ignored)
```

Local ports: MariaDB **3311**, PHP API (Apache) **8095**, Next **3100**. Other ports on this machine belong to other projects: never stop, reuse or write to them, and never touch any MySQL server or database other than `gimtstore*` on 3311. PHP CLI is `C:/xampp/php/php.exe`, the mysql client is `C:/xampp/mysql/bin/mysql.exe --no-defaults -h127.0.0.1 -P3311 -ugimtstore -p` (it asks for `DB_PASS` from `backend/.env`).

## 2. Working rules

- Only touch files you own (your task lists them). Need a change elsewhere? Report it in your result instead of editing.
- The contract files are fixed. If something is truly impossible or wrong, keep to the closest reading and report it.
- Readable, compact code. Comments only for a non-obvious *why*. No dead code, no TODOs, no placeholder pages, no `any`, no fake success paths. Every button and link must do something real.
- User-facing text: plain, friendly Indian English, sentence case for buttons and helper text, headings as in the designs. ₹ with Indian digit grouping (₹12,48,320), no decimals when whole. No lorem ipsum. No invented claims (awards, customer counts, certifications).
- Never print or log secrets, passwords or tokens.
- Slow commands: run independent checks in parallel; keep any check script under about a minute.
- Verify before reporting: run it, look at screenshots, read the output. Report failures honestly.

## 3. Fixed slugs

**Categories** (parent → children), nav label in brackets:

1. `books-textbooks` [Books] → `school-books`, `college-university-books`, `engineering-medical-management`, `competitive-exam-books`, `government-exam-books`, `reference-subject-books`, `story-books-general-knowledge`
2. `ebooks-digital-learning` [E-books] → `pdf-ebooks`, `competitive-exam-ebooks`, `academic-study-materials`, `digital-notes-guides`, `practice-papers`, `recorded-courses`, `premium-study-resources`
3. `school-college-stationery` [Stationery] → `notebooks-registers`, `pens-pencils-markers`, `erasers-sharpeners`, `geometry-boxes`, `practical-files`, `folders-paper`, `sticky-notes-highlighters`
4. `art-craft-supplies` [Art & Craft] → `drawing-books`, `sketch-pens-colour-pencils`, `watercolours-paints`, `brushes-canvas`, `craft-paper`, `diy-art-kits`, `school-project-materials`
5. `student-essentials` [Student Essentials] → `school-bags-backpacks`, `pencil-pouches`, `lunch-boxes`, `water-bottles`, `study-lamps`, `desk-organizers`, `school-accessories`
6. `educational-electronics` [Electronics] → `scientific-calculators`, `digital-writing-pads`, `educational-tablets`, `headphones`, `usb-drives`, `computer-accessories`, `electronic-learning-devices`
7. `stem-educational-kits` [STEM & Kits] → `robotics-kits`, `science-experiment-kits`, `coding-kits`, `electronics-learning-kits`, `mathematics-learning-tools`, `puzzle-brain-games`, `montessori-learning-kits`
8. `office-institutional-supplies` [Office Supplies] → `office-stationery`, `printer-paper-cartridges`, `files-folders`, `printing-supplies`, `school-college-bulk-kits`, `classroom-supplies`, `library-supplies`

**Collections**: `new-arrivals`, `best-sellers`, `trending-products`, `exam-preparation`, `back-to-school`, `college-essentials`, `under-99`, `under-199`, `under-499`, `combo-packs`, `discount-store`, `digital-downloads`

**Exams**: `upsc`, `ssc`, `banking`, `railway`, `teaching`, `defence`, `state-exams`, `engineering`, `medical`, `management`, `other-exams` (first ten are popular). **Classes**: `nursery-kg`, `class-1` … `class-12`. **Courses**: `btech`, `mbbs`, `bsc`, `bcom`, `ba`, `bca`, `mba`, `ca`, `diploma-iti`. **Boards**: `cbse`, `icse`, `state-board`. **Languages**: `english`, `hindi`, `bilingual`.

**Content pages**: `about`, `terms`, `privacy`, `shipping-policy`, `returns-policy`, `partnership`.

## 4. Storefront routes

`/` · `/categories` · `/category/[parent]` (landing: banner, subcategory tiles, rails, then full listing) · `/category/[parent]/[child]` · `/product/[slug]` · `/shop` (all products) · `/search?q=` · `/ebooks` (digital library landing) · `/exams` · `/exam/[slug]` · `/class/[slug]` · `/course/[slug]` · `/collections` · `/collection/[slug]` · `/brands` · `/brand/[slug]` · `/author/[slug]` · `/offers` · `/cart` · `/checkout` · `/checkout/result?order=` · `/login` `/register` `/forgot-password` `/reset-password` `/verify-email` · `/account` (+ `/orders`, `/orders/[number]`, `/orders/[number]/invoice`, `/library`, `/addresses`, `/profile`, `/reviews`, `/quotes`) · `/wishlist` · `/track-order` · `/bulk-order?kind=` · `/become-a-vendor` · `/about` · `/contact` · `/help` · `/blog` · `/blog/[slug]` · `/policies/[terms|privacy|shipping|returns]` · `/partnership` · `/unsubscribe`

Listing filters live in the URL with the names in `ProductQuery`. Canonical = the clean path; filtered, sorted and searched URLs are `noindex,follow`; page 2+ is self-canonical.

## 5. Homepage order

Announcement/top bar → header → nav (mega menu) → then sections in the order given by the API, whose seed order is: hero slider, `category_strip` (10 small tiles), `promo_cards` (4), `books_by_exam` (chips), `bestsellers` (tabs, with Deal of the Day card on the right), `shop_by_category` (8 large tiles), `shop_by_goal` (class / course / exam tabs), `exam_banner` (Prepare for Your Dream Exam), `exam_prep`, `trio_banners` (3), `stationery`, `ebooks`, `trending`, `combos`, `brands`, `offers` (coupons), `recently_viewed`, `reviews`, `trust_bar` → footer (trust strip, link columns, newsletter, payments, copyright).

## 6. Design system

Match the designs closely at 1536 px wide; fluid up to a 1536 px container (24 px side padding), good at 360–430 px phones, 768 and 1024. Light theme only.

Font: Noto Sans (400/500/600/700/800) with Noto Sans Devanagari, via `next/font`. Headings 700–800 with tight leading.

| Token | Value | Use |
|---|---|---|
| ink-950 / ink-900 | `#0B0B2B` / `#10112E` | headings |
| ink-600 / ink-500 | `#4A4B68` / `#6B6C86` | body, muted |
| line | `#E9E7F3` | borders |
| page / soft | `#FFFFFF` / `#F8F7FD` | page, alternate band |
| brand-950…50 | `#1E0B4B #2E1A8C #4312B0 #5B14D6 #6D28D9 #7C3AED #9B5CF6 #C4A7FB #E4D8FE #F3EEFE` | purple scale (900 = top bar, 600/700 = buttons and links) |
| btn gradient | `90deg #4A10BF → #6A12E8` | primary button, All Categories |
| sun-400 | `#FFDA45` | yellow CTA, headline highlight |
| hero gradient | `#33308F → #5550C0 → #7C4FDC` + right bookshelf fade | hero, exam banner `#43298F → #7D4DDC → #7666E6` |
| footer | `#0D103A` base, glow `#A142CA` corners, underline `#9C55D9` | footer |
| rose | text `#E11D48` on `#FCE6EE` | offers, discount pill (`-25%`) |
| mint | text `#0B8A4B` on `#D9F7E7` | "33% OFF", success |
| star | `#F5A623` | ratings |
| tiles | `#EFF2FC #F2E4FB #F7EEFC #FAF3F1 #E5F4FA #E9F5FC #EEF2F5 #FDF2E4 #DCEBFE` | category tiles |

Radius: cards 12–16 px, buttons pill or 8–10 px as drawn. Shadows soft and purple-tinted. Motion 150–250 ms, respects `prefers-reduced-motion`. Focus rings visible. Touch targets ≥ 40 px. Text contrast ≥ 4.5:1. Icons: `lucide-react` line icons plus the design's artwork.

### Artwork manifest (`frontend/public/images/…`, transparent WebP unless noted)

- `brand/logo.svg` (dark text), `brand/logo-light.svg` (white text, for dark backgrounds), `brand/mark.svg`; `brand/og-default.jpg` (1200×630)
- `hero/student.webp`, `hero/desk.webp` (globe, books, pencils and blurred shelf; left edge fades to transparent)
- `strip/{school-books,college-books,competitive,ebooks,stationery,art-craft,student-essentials,stem,electronics,office}.webp`
- `categories/{books,ebooks,stationery,art,essentials,stem,electronics,office}.webp`
- `promo/{exam-stack,ebook-tablet,back-to-school,institution}.webp`
- `exam/{book-stack,student-thumbs-up,parliament}.webp`
- `trio/{ebooks,back-to-school,stem}.webp`
- `brands/{ncert,mcgraw-hill,pearson,arihant,r-gupta,oswaal,s-chand,wiley,oxford}.webp` (logo on white)
- `footer/{books-cap,neon-book}.webp`, `payments/{upi,cashfree,visa,mastercard,rupay}.webp`
- `icons/{trophy,target,fire,backpack,bank,ebook,bolt}.webp` (small coloured icons beside headings)
- `admin/sidebar-book.webp`, `admin/cap.webp`

Product images: `backend/public/media/products/{sku-lowercase}.webp` (800×800, white background). `/media/w{160|320|480|640|960|1280}/<path>` returns a resized, cached copy.

## 7. Admin design

Copy `design/admin-dashboard.webp` closely: dark indigo sidebar (`#24074C → #1D094A → #1E0D5B`) with logo + "Admin Panel", active item gradient `#9021F7 → #813CF7`, book artwork and promo card at the bottom; white top bar with collapse button, search, Store View, bell with count, help, user menu; page background `#F6F4FE`; white cards with soft borders; stat tiles with gradient icon squares (purple, blue, green, orange) and sparklines; bar + line sales chart with tooltip; donut; pastel quick-action tiles; tables with pastel status pills.

The panel's look since 29 December 2026 is “Navy and blue” (`backend/config/admin_look.php`): navy menu with one open group, a white card behind the logo and the time of the session at the bottom; top bar with greeting or path, search and account; a heading with a blue sign and the pages of the group as tabs with signs in a white card; coloured number tiles on overviews; round pills for periods and filters. With it goes the wish for a simple, clean panel with little text. The arrangement is the same in every look; the original colours remain as “GIMT original”.

Menu (the list itself is `NAV` in `frontend/src/lib/admin/nav.ts`): Dashboard · Analytics (Overview, Real-time, Traffic sources, Pages, Audience, Behaviour, Conversions, Clarity, Custom reports, Counting) · Orders · Products · Categories · Books · Inventory · Customers · Marketing · SEO (Overview, Site audit, Rankings, Indexing, Backlinks, Meta editor, Search Console, Speed & vitals, Redirects & 404, Structured data & files, Links & images, IndexNow) · Offers · Bulk orders · Reports · Payments · Shipping · Content · Appearance · Security (Security overview, Sign-in policy, Accounts & 2FA, Active sessions, Sign-in history, IP addresses, Incidents, Backups, Audit log, Connections, Site control) · Settings (General, Orders & invoice, E-commerce integrations, Payment gateway, WhatsApp, E-mail server, SEO integrations, Staff, Roles & permissions). Items the role cannot view are hidden.

Admin routes: `/admin/login`, `/admin`, `/admin/orders[/id]`, `/admin/returns`, `/admin/products[/new|/id|/import]`, `/admin/reviews`, `/admin/categories`, `/admin/collections`, `/admin/terms`, `/admin/brands`, `/admin/authors`, `/admin/isbn`, `/admin/ebooks`, `/admin/inventory`, `/admin/inventory/movements`, `/admin/purchases[/new|/id]`, `/admin/vendors`, `/admin/customers[/id]`, `/admin/messages`, `/admin/subscribers`, `/admin/seo`, `/admin/coupons`, `/admin/deals`, `/admin/bulk-orders[/id]`, `/admin/reports/{sales,tax,accounting,search}`, `/admin/payments`, `/admin/refunds`, `/admin/payouts`, `/admin/shipping/{shipments,methods,pincodes}`, `/admin/cms/{banners,home,pages,blog,faqs,media}`, `/admin/settings[/orders|/ecommerce|/payments|/email|/seo]`, `/admin/whatsapp`, `/admin/staff`, `/admin/roles`, `/admin/audit`, `/admin/security[/policy|/users|/sessions|/history|/addresses|/incidents|/backups|/connections|/emergency]`, `/admin/profile`. All admin pages are `noindex`.

## 8. SEO, analytics, language

- Per-route metadata with canonical, Open Graph, Twitter; `seo_overrides` win. JSON-LD: Organization + WebSite/SearchAction (home), BreadcrumbList, Product/Book with Offer (price, availability, shippingDetails, MerchantReturnPolicy), ItemList on listings, FAQPage (help), BlogPosting. `aggregateRating`/`review` only from `structured_rating`, never demo numbers.
- `/sitemap.xml` index + child sitemaps with images, `/robots.txt`, `/llms.txt`, `/blog/rss.xml`, `/feeds/google.xml`, `/{indexnow_key}.txt`. IndexNow is queued on publish/update and sent by cron; Google/Bing/Facebook verification tags from settings.
- GA4, GTM, Meta Pixel and Clarity ids come from settings. Nothing loads without an id, and nothing loads before the visitor accepts analytics cookies. Ecommerce events: view_item_list, view_item, add_to_cart, remove_from_cart, begin_checkout, add_shipping_info, add_payment_info, purchase (once per order), search, generate_lead, sign_up, login.
- Language menu: English and हिन्दी for the shared shell (top bar, header, nav, footer, section headings, product card and cart buttons) through a client-side dictionary; server HTML stays English. Currency is INR only.

## 9. Security

Argon2id/bcrypt passwords; hashed session tokens; prepared statements only; output escaped; HTML from admins sanitised by an allow-list on save; uploads re-encoded and renamed; e-book files outside the web root and streamed by PHP; per-IP and per-account rate limits on login, register, forgot, track, contact, coupon, checkout; webhook signatures checked with `hash_equals`; ownership checked on every order/address/entitlement; generic errors to clients, details to `storage/logs`. Security headers on both apps.

## 10. Demo data

Seeded products, ratings, reviews, customers and orders are flagged `is_demo` / `rating_is_demo` so `php bin/console.php demo:clear` can remove them before launch.
