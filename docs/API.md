# GIMT.Store API contract (v1)

Base path `/api/v1`. The browser calls it on the store's own origin; Next.js proxies `/api/v1/*` and `/media/*` to the PHP backend. Types named below live in `frontend/src/types/api.ts` (store) and `admin.ts` (admin). **Those files are the source of truth for field names.**

## Conventions

- Success: `{"data": T, "meta": {...}}` (`meta` is `{}` when there is nothing to add). Lists use `PageMeta`.
- Error: `{"error": {"code", "message", "fields"?}}` with a matching HTTP status. Codes: `validation_failed` 422 (with `fields`), `unauthenticated` 401, `forbidden` 403, `not_found` 404, `conflict` 409, `price_changed` 409, `out_of_stock` 409, `rate_limited` 429 (with `Retry-After`), `payment_error` 502, `server_error` 500; `feature_off` 404 or 403 (a switched-off function was read or used) and `maintenance` 503 (an action of a visitor, also signing in, while the shop is closed; the cookie `gimt_look` with a staff pass lets it through). Messages are written for the customer; no internals leak.
- Money is a JSON number in rupees with max 2 decimals. PHP does all arithmetic in integer paise.
- Mobile numbers: 10 digits for India (`9876543210`), all others with their code (`+447911123456`). Input may have spaces, `+91`, `0` in front; the API stores the short form.
- Booleans are real booleans; ids are integers; dates ISO 8601 `+05:30`.
- `page` starts at 1. `per_page` defaults to 24 (store, max 60) or 20 (admin, max 100).
- **CSRF:** every non-GET request must send the header `X-GIMT-Client: web`, and if an `Origin` header is present it must be in `ALLOWED_ORIGINS`. Exempt: `/webhooks/*`.
- **Cookies:** `gimt_session` (store login), `gimt_cart` (guest cart), `gimt_admin` (admin, `Path=/api/v1/admin`), `gimt_admin_browser` (tells known computers from new ones, no rights) and `gimt_admin_device` (a computer that skips the code), both with the path of the admin. All HttpOnly, SameSite=Lax, Secure when `APP_URL` is https. The database stores only SHA-256 hashes of the tokens.
- **Ended sessions:** the store sends `X-GIMT-Signed-In: 1` while it shows somebody as signed in. `/cart*` then answers 401 when the session is over, instead of the cart of a guest.
- Public GETs of catalogue/content send `Cache-Control: public, max-age=60, stale-while-revalidate=300`; anything per-user sends `no-store`.

## Store: public

| Method & path | Returns | Notes |
|---|---|---|
| GET `/site` | `SiteBootstrap` | settings, menu tree, menu collections, popular exams, and `design: SiteDesign` (theme, header, footer, floating items and bars, CSS, running popups, Hindi texts); `features`: only what is not simply on, `false` or a `DeviceSet`, and `false` for the addresses of hidden categories; `maintenance`: the notice while the shop is closed, else `null`; `settings.counting`: `VisitCounting`, `null` = visits are not counted |
| GET `/scripts` | active `CustomScript[]` without names | `hide_on` holds the pages where scripts never run, `hosts` what the content security policy has to allow, with the host of a file |
| GET `/admin-look` | `{look: AdminLook}` | look of the admin panel for its login page and first paint |
| GET `/home` | `HomeData` (design.ts) | the visible sections of the published design, each with its `data` |
| GET `/landing/{slug}` | `LandingPageData` (design.ts) | landing pages of the visual editor, shown at `/p/{slug}`; 404 body may have `error.redirect_to` |
| POST `/popups/{id}/event` `{event: view\|click\|submit\|close}` | `{ok:true}` | counts only; nothing about the visitor is stored |
| GET `/categories` | `CategoryNode[]` | top level with children |
| GET `/categories/{slug}` | `CategoryDetail` | leaf or parent |
| GET `/products` | `ProductCard[]`, `ProductListMeta` | query = `ProductQuery`. A parent category includes its children. Facet counts ignore their own filter. `meta.partial`: no product has all the words of `q`, these have some |
| GET `/products/{slug}` | `ProductDetail` | 404 body has `error.redirect_to` when a redirect exists |
| GET `/products/{slug}/related` | `ProductCard[]` | up to 12: same exam/subject/category, excluding itself |
| GET `/products/{slug}/bought-together` | `ProductCard[]` | up to 3, from orders, else from category |
| GET `/products/by-ids?ids=1,2,3` | `ProductCard[]` | keeps order; for recently viewed (max 24) |
| GET `/products/{slug}/reviews?page=&rating=&sort=newest\|highest\|lowest` | `Review[]`, `ReviewListMeta` | approved only |
| GET `/products/{slug}/sample` | file stream | free preview PDF, 404 when none |
| POST `/products/{slug}/view` | `{ok:true}` | increments view_count, rate limited per IP+product |
| GET `/search/suggest?q=` | `SearchSuggest` | works for names, authors, publishers, ISBN (10/13, with or without hyphens) |
| GET `/terms?type=exam` | `Term[]` | |
| GET `/terms/{type}/{slug}` | `TermDetail` | |
| GET `/brands?kind=&featured=1` | `Brand[]` | |
| GET `/brands/{slug}` | `Brand` | |
| GET `/authors` / `/authors/{slug}` | `Author[]` / `Author` | |
| GET `/collections` / `/collections/{slug}` | `Collection[]` / `Collection` | products via `/products?collection=slug` |
| GET `/offers` | `{coupons: PublicCoupon[], deals: Deal[], deal_of_day: Deal\|null, title, subtitle, banners: BannerItem[]}` | texts and banners come from the design |
| GET `/coupons` | `PublicCoupon[]` | for the product page and the cart; needs only the switch `coupons`, empty while it is off |
| GET `/pages/{slug}` | `ContentPage` | about, terms, privacy, shipping-policy, returns-policy, partnership |
| GET `/blog?topic=&page=` / `/blog/{slug}` | `BlogPostCard[]` / `BlogPost` | |
| GET `/faqs` | `FaqGroup[]` | |
| GET `/shipping/check?pincode=` | `PincodeCheck` | |
| POST `/newsletter` `{email, name?, source?}` | `{message}` | same answer whether or not the address exists; the name is only for the list of the staff |
| POST `/newsletter/unsubscribe` `{token}` | `{message}` | links of old newsletters; new ones use the next line. Ends all offers, also those agreed to in the account |
| GET `/email/unsubscribe?token=` · POST `/email/unsubscribe` `{token}` · POST `/email/resubscribe` `{token}` | `UnsubscribeState` (types/email.ts) | takes tokens of studio mails and of the newsletter list; 422 for unknown ones |
| GET `/email/c/{token}` · GET `/email/o/{token}.gif` · GET/POST `/webhooks/unsubscribe/{token}` | redirect · picture · redirect to the page, `{ok}` | written into marketing mails: counted link, opening, and the unsubscribe button of the mail program (RFC 8058: no cookie, no client header) |
| POST `/visits` `VisitBatch` | 204, always and without content | the shop's own counter, types/analytics.ts; whatever does not fit is left out silently, at most 32 kB; off, robots and too many messages count nothing |
| POST `/contact` `ContactInput` | `{message}` | |
| POST `/bulk-quotes` `BulkQuoteInput` | `{quote_number, message}` | attaches user when logged in |
| POST `/vendors/apply` `VendorInput` | `{message}` | |
| POST `/orders/track` `{order_number, contact}` | `TrackingResult` | contact = phone or e-mail; same 404 for "no such order" and "wrong contact"; rate limited |
| GET `/seo/sitemap` | `{static:[{path,updated_at,image,name}], products:[…], categories:[…], terms:[…], brands:[…], authors:[…], collections:[…], posts:[…], pages:[…]}` | only pages that may be indexed; `path` = storefront path; `pages` includes landing pages |
| GET `/seo/meta?path=` | `SeoMeta` (seo.ts) | title and description ready to print: special address > own text > pattern; null = the page uses its own |
| GET `/seo/structured` · GET `/seo/robots` · GET `/seo/llms` | `SeoStructuredData` · `{text}` · `{text}` (null = off) | JSON-LD of the shop, robots.txt, llms.txt |
| POST `/seo/misses` `{path, referrer?}` | `{ok:true}` | sent by the storefront's 404; counts addresses, stores nothing about the visitor, ignores scanners, limited |
| GET `/seo/redirect?path=` | `{to, code}` or 404 | increments hits |
| GET `/feeds/google.xml` (without `/api/v1`) | XML | Google Merchant feed, physical + active + with image |

## Store: auth, cart, account

| Method & path | Body → Returns |
|---|---|
| GET `/auth/me` | → `AuthState` (200 with `user:null` for guests) |
| POST `/auth/register` | `{name,email,phone,password,marketing_opt_in?}` → `AuthState`; merges the guest cart |
| POST `/auth/login` | `{email,password,remember?}` → `AuthState`; one generic error for bad credentials; failed attempts are rate limited per IP and per account; 403 `feature_off` while the switch `sign_in` is off, which also closes `/auth/register` |
| POST `/auth/logout` | → `{ok}` |
| POST `/auth/forgot-password` | `{email}` → `{message}` (never reveals whether the account exists) |
| POST `/auth/reset-password` | `{token,password}` → `{message}`; ends all sessions of that user and lifts login locks. Any password change makes open reset and invite links useless |
| POST `/auth/verify-email` | `{token}` → `{message}`; a used link answers 200 as well once the address is confirmed |
| POST `/auth/resend-verification` | → `{message}` |
| GET `/cart` | → `Cart`. `unpaid_order` and `in_library` of a line warn a customer before ordering something twice |
| POST `/cart/items` | `{product_id, qty}` → `Cart` (adds to the existing qty) |
| POST `/cart/items/bulk` | `{items:[{product_id,qty}]}` → `Cart` |
| PATCH `/cart/items/{id}` | `{qty}` → `Cart` (0 removes) |
| DELETE `/cart/items/{id}` | → `Cart` |
| POST `/cart/coupon` | `{code}` → `Cart`, or 422 with the reason |
| DELETE `/cart/coupon` | → `Cart` |
| GET `/wishlist` 🔒 | → `ProductCard[]` |
| PUT/DELETE `/wishlist/{product_id}` 🔒 | → `{ids:number[]}` |
| POST `/wishlist/merge` 🔒 | `{ids}` → `{ids}` (guest wishlist from localStorage) |
| POST `/checkout/quote` 🔒 | `{address_id?, shipping_method?, payment_method?}` → `CheckoutQuote` |
| POST `/checkout` 🔒 | `CheckoutInput` → `CheckoutResult` |
| POST `/orders/{number}/pay` 🔒 | → `PaymentStart` (retry an unpaid order) |
| POST `/orders/{number}/verify-payment` 🔒 | → `{status: PaymentStatus, order_status}`; asks Cashfree, never trusts the browser |
| POST `/orders/{number}/simulate-payment` 🔒 | `{outcome:'success'\|'failed'}` → same; only when `APP_ENV=local` and Cashfree is not configured, else 404 |
| GET `/account` 🔒 | → `AccountOverview` |
| PATCH `/account` 🔒 | `{name,phone,marketing_opt_in}` → `User` |
| POST `/account/password` 🔒 | `{current_password,password}` → `{message}`; ends other sessions |
| GET/POST `/account/addresses` 🔒 · PUT/DELETE `/account/addresses/{id}` 🔒 | `AddressInput` ↔ `Address` |
| GET `/account/orders?status=&page=` 🔒 | → `OrderCard[]` |
| GET `/account/orders/{number}` 🔒 | → `OrderDetail`. `pay_problem` says why an unpaid order cannot be paid: `expired`, or `unavailable` while online payment is off |
| POST `/account/orders/{number}/cancel` 🔒 | `{reason}` → `OrderDetail` (until packed) |
| POST `/account/orders/{number}/reorder` 🔒 | → `Cart`. Adds what is available; after an order that was never paid it only tops up, because its products are still in the cart |
| POST `/account/orders/{number}/returns` 🔒 | `{order_item_id,qty,reason,details?}` → `ReturnRequest` |
| GET `/account/orders/{number}/invoice` 🔒 | → `InvoiceData` (after invoice number exists) |
| GET `/account/library` 🔒 | → `LibraryItem[]` |
| POST `/account/library/{entitlement_id}/files/{file_id}/link` 🔒 | → `DownloadLink` |
| GET `/downloads/{token}` 🔒 | file stream; single use, 10 min, bound to the same user, counts one download |
| GET `/account/quotes` 🔒 | → `BulkQuoteSummary[]` |
| POST `/account/quotes/{number}/respond` 🔒 | `{accept:boolean, expected_amount?:number}` → `BulkQuoteSummary`. Send the `quoted_amount` the customer saw as `expected_amount`: 409 `conflict` when staff have changed it since |
| GET `/account/reviews` 🔒 · POST `/products/{slug}/reviews` 🔒 | `{rating,title?,body?}` → `Review`; only buyers of a delivered (or digital, paid) item; goes to moderation |
| POST `/webhooks/cashfree` | signature checked on the raw body, idempotent |
| POST `/webhooks/snapkio` | signature, time window (5 minutes) and repetition checked on the raw body; 404 while no signing secret is stored |
| POST `/webhooks/parcel-1` (Shiprocket) · `/webhooks/parcel-2` (Shipway) · `/webhooks/parcel-3` (Shadowfax), each also `/{token}` | `{ok}`. The token may also come in `X-Api-Key`, `X-Webhook-Token` or `Authorization` (bare, `Token …`, `Bearer …`); wrong 401, no keys stored 404. A message only makes the shop ask the partner |

🔒 = needs `gimt_session`.

## Business rules

- **Effective price** = active deal price, else `products.price`. One service computes it for lists, cart, checkout and feeds. Filters and sorting by price use it too.
- **Coupon** applies to the eligible subtotal (whole cart, or the coupon's category tree), after deals. `percent` is capped by `max_discount`. The order keeps the discount split per line (largest-remainder, so lines add up exactly).
- **Shipping**: digital-only carts pay nothing and need no address. `charge = base_charge + ceil(max(0, weight - base_weight)/500) * per_500g + pincode extra`; 0 when the discounted physical subtotal ≥ `free_above` (standard only) or with a `free_shipping` coupon (standard only).
- **COD**: off for digital items, unserviceable pincodes, and totals outside `cod_min_order..cod_max_order`; adds `cod_fee`.
- **Order placement** happens in one transaction: lock product rows (`FOR UPDATE`, ordered by id), re-check price/stock/coupon limits, compare `expected_total`, reserve stock (`stock_movements` type `sale`), write the order. COD starts as `placed`; online starts as `pending_payment` with `expires_at = now + unpaid_order_minutes`. The cart is emptied for COD at placement and for online orders once paid.
- **Payment success** (webhook or verify, whichever first; idempotent, row-locked): checks amount and currency, sets `paid` + `placed`, assigns the invoice number, grants digital entitlements, counts the coupon and `sold_count`, queues e-mails, adds an admin notification. A success that arrives after expiry re-reserves stock if possible; otherwise it is flagged for refund.
- **Expiry/cancel**: stock goes back exactly once (`stock_released`).
- **Status flow**: placed → processing → packed → shipped → out_for_delivery → delivered; cancel allowed before shipped (admin) or before packed (customer); delivered → returned. A cash order whose shipment is marked `returned` becomes `cancelled`: nothing was paid, so stock and coupon go back and it leaves the reports. A paid order whose shipment is marked `returned` goes back to `packed`: it can be shipped again or cancelled and refunded. A digital-only paid order goes straight to `delivered`. COD becomes `paid` on delivery. Invoice number: online on payment, COD on `processing`.
- **Refunds** never exceed what was paid minus earlier refunds. A full refund revokes digital entitlements. `refunded_total` is what the refunds take off the order: returning a second payment for the same order leaves it unchanged.
- **Digital products** can be bought once a customer would find a file: one of the product's own or, for a set, one for every e-book in it. Until then the cart line has the issue "Not available yet" and adding it answers `out_of_stock`.
- **Downloads**: the setting `max_downloads` counts per file. `max_downloads` and `downloads_left` of a `LibraryItem` are totals for the purchase (12 files × 10 = 120), to be used for any of its files.
- **GST** is contained in the price: `tax = line_total * rate / (100 + rate)`. CGST+SGST when the ship state equals the seller state, else IGST.
- **Reviews**: `rating_avg/count` are recalculated on moderation when real reviews exist. Demo ratings never reach structured data.

## Admin

Base `/admin`. Login `POST /admin/login {email,password}` → `AdminMe`, or `SignInStep` when a code is needed (see *Signing in and people*); `POST /admin/logout`; `GET /admin/me` → `AdminMe`; `POST /admin/password {current_password,password}`. `POST /admin/shop-pass {look?}` (any staff) → `{pass}`: good for one minute, with `look: true` for 12 hours (looking at the closed shop), checked with `POST /shop-pass {pass}` → `{ok}` or 403; the Next route `POST /admin/design/refresh {pass}` uses it to show a change to visitors at once. Every other route needs `gimt_admin` **and** permission: GET needs `view`, everything else `edit` on the resource named in the last column. All writes add an `audit_logs` row.

A PUT changes only the fields it names (lists and nested objects as a whole), so two people can edit different fields of one record.

| Paths | Types | Resource |
|---|---|---|
| GET `/dashboard?from&to` | `DashboardData` | dashboard |
| GET `/search?q` | `AdminSearchResult` | dashboard |
| GET `/notifications` · POST `/notifications/read` `{ids?}` | `AdminNotification[]` | dashboard |
| GET `/orders?status` (also `to_pack`: placed, processing) · GET `/orders/{id}` | `AdminOrderRow[]` (meta adds `status_counts: Record<OrderStatus\|'all',number>`) · `AdminOrderDetail` | orders |
| POST `/orders/{id}/status` `{status,message?,notify?}` · POST `/orders/{id}/ship` `{courier,tracking_number,tracking_url?,eta?}` · POST `/orders/{id}/cancel` `{reason}` · PATCH `/orders/{id}` `{admin_note}` · POST `/orders/bulk-status` `{ids,status}` | `AdminOrderDetail` (bulk: `{updated,skipped:[{order_number,reason}]}`). To `shipped` 409 while a parcel is booked with a shipping partner | orders |
| GET `/orders/{id}/invoice` | `InvoiceData` | orders |
| GET `/orders/{id}/courier` · POST `/orders/{id}/courier/rates` `{partner,weight_grams,length_cm,breadth_cm,height_cm}` · POST `/orders/{id}/courier/book` `{partner,courier_id,weight_grams,length_cm,breadth_cm,height_cm,pickup_date}` | `CourierDesk` · `CourierRate[]` · `CourierDesk`. Booking is real and costs money. 409 with the reason when nothing was booked; a booking without a clear answer is no error but the status `unclear`. At most 30 in 10 minutes | orders |
| POST `/courier-bookings/{id}/refresh` · `/courier-bookings/{id}/cancel` · `/courier-bookings/{id}/pickup` `{date}` · `/courier-bookings/{id}/shipped` · GET `/courier-bookings/{id}/label` | `CourierDesk` of the order · PDF. 409 with the reason when the partner refuses | orders |
| GET `/returns?status` (also `open`: requested, approved, received) · POST `/returns/{id}` `{status,admin_note?,restock?}` | `AdminReturnRow` | orders |
| POST `/orders/{id}/refund` `{amount,reason,mode,return_id?}` (with `return_id` the refund completes that return as soon as the money has gone back, only from `received` and only once; needs orders too) | `AdminOrderDetail` | payments |
| GET/POST `/products` · GET/PUT/DELETE `/products/{id}` · POST `/products/{id}/duplicate` · POST `/products/bulk` `{ids,action:'activate'\|'archive'\|'draft'\|'delete'}` | `AdminProductRow[]`, `AdminProduct` (DELETE archives when the product has orders). `status: 'active'` needs a file to download for e-books: 422 on `status`, 409 for `activate` | products |
| GET `/products/export` (CSV) · POST `/products/import` (multipart `file`, CSV; `dry_run=1`) | `{created,updated,errors:[{row,message}]}` | products |
| GET/POST `/categories` · PUT/DELETE `/categories/{id}` · POST `/categories/reorder` `{items:[{id,sort_order,parent_id}]}` | `AdminCategory[]` tree | categories |
| GET/POST `/collections` · GET/PUT/DELETE `/collections/{id}` (`product_ids?` in body) | `AdminCollection` | categories |
| GET/POST `/terms?type` · PUT/DELETE `/terms/{id}` | `AdminTerm` | categories |
| GET/POST `/brands?kind&q` · PUT/DELETE `/brands/{id}` | `AdminBrand` | books |
| GET/POST `/authors?q` · PUT/DELETE `/authors/{id}` | `AdminAuthor` | books |
| GET `/isbn?q&problem=missing\|invalid` · PATCH `/isbn/{product_id}` `{isbn13,isbn10}` | `IsbnRow` | books |
| GET `/ebooks/files?q` · POST `/ebooks/files` (multipart `file`, `product_id`, `title`, `is_sample`) · PATCH/DELETE `/ebooks/files/{id}` (409 for the last file of an e-book that is sold or on sale, alone or in a set) | `DigitalFile` | books |
| GET `/inventory?q&state&category` · GET `/inventory/movements?product_id&type` · POST `/inventory/adjust` `{product_id, mode:'add'\|'remove'\|'set', qty, type:'adjustment'\|'damage'\|'purchase', note}` · PATCH `/inventory/{product_id}` `{low_stock_threshold}` | `InventoryRow`, `StockMovement` | inventory |
| GET/POST `/purchases` · GET/PUT `/purchases/{id}` · POST `/purchases/{id}/receive` · POST `/purchases/{id}/cancel` | `Purchase` | vendors |
| GET/POST `/vendors?status&q` · GET/PUT `/vendors/{id}` | `Vendor` | vendors |
| GET `/customers?q&status` · GET/PATCH `/customers/{id}` `{status,admin_note}` | `CustomerRow`, `CustomerDetail` | customers |
| GET `/messages?status` · PATCH `/messages/{id}` `{status,admin_note}` | `ContactMessage` | customers |
| GET `/reviews?status&rating&q` · PATCH `/reviews/{id}` `{status?,is_featured?,admin_reply?}` · DELETE `/reviews/{id}` | `AdminReview` | reviews |
| GET `/subscribers?q` · DELETE `/subscribers/{id}` (`&format=csv`) | `Subscriber` | marketing |
| GET/POST `/coupons` · PUT/DELETE `/coupons/{id}` (no new code and no delete while an unpaid order holds the coupon). Personal coupons made by e-mail flows (`is_personal`) are listed only with `?kind=personal` or a search `q` | `AdminCoupon` | offers |
| GET/POST `/deals` · PUT/DELETE `/deals/{id}` | `AdminDeal` | offers |
| GET `/bulk-quotes?status&kind&q` · GET/PATCH `/bulk-quotes/{id}` · POST `/bulk-quotes/{id}/send` `{quoted_amount,quote_message,quote_valid_until,items?}` | `AdminQuote` | bulk_orders |
| GET `/reports/sales` · `/reports/tax` · `/reports/accounting` · `/reports/search` | `SalesReport` etc.; `&format=csv` | reports |
| GET/POST `/expenses` · DELETE `/expenses/{id}` | `Expense` | reports |
| GET `/payments?status&gateway&q` · POST `/payments/{id}/sync` · GET `/refunds` · GET/POST `/payouts` · DELETE `/payouts/{id}` | `AdminPayment`, `AdminRefund`, `VendorPayout` | payments |
| GET/POST `/shipping/methods` · PUT/DELETE `/shipping/methods/{id}` · GET/POST `/shipping/pincodes` · PUT/DELETE `/shipping/pincodes/{id}` · GET `/shipments?status&q` · PATCH `/shipments/{id}` `{status}` | `AdminShippingMethod`, `PincodeRule`, `AdminShipmentRow` | shipping |
| GET `/courier-bookings?status&partner&q` (status also `open` and `attention`) | `CourierBooking[]`, meta adds `status_counts: Record<CourierStatus\|'all'\|'open'\|'attention',number>` | shipping |
| GET/POST `/cms/pages` · PUT/DELETE `/cms/pages/{id}` · GET/POST `/cms/posts` · PUT/DELETE `/cms/posts/{id}` · GET/POST `/cms/faqs` · PUT/DELETE `/cms/faqs/{id}` | `AdminPage`, `AdminBlogPost`, `AdminFaq` | cms |
| GET `/design` · PUT `/design` `{doc, revision}` · POST `/design/publish` `{revision, note?}` · POST `/design/discard` `{revision?}` · POST `/design/reset` `{revision?, part}` | `DesignState` · `DesignSaved` · `DesignSaved` · `DesignReplaced` · `DesignReplaced`. `gone` names the links of the new draft that lead to a deleted or hidden category, collection, brand, author or exam, by path. An old `revision` answers 409; send it with discard, reset and restore too, or they replace what somebody else has just saved. PUT saves unfinished designs and lists what is missing in `problems`; publish refuses them with the same paths in `error.fields`. `part`: `theme`, `header`, `footer`, `floating`, `home`, `offers`, `css`, `all` or one group of the theme such as `theme.colors` | appearance |
| GET `/design/versions` · GET `/design/versions/{id}` · POST `/design/versions/{id}/restore` `{revision?}` (into the draft) | `DesignVersion[]` · `DesignVersionDetail` · `DesignReplaced` | appearance |
| POST `/design/resolve` `{sections}` (hidden, scheduled and unfinished ones too) · GET `/design/popup-stats` | `Record<id, SectionData>` · `PopupStats` | appearance (view) |
| GET/POST `/design/blocks` `{name, kind: section\|popup, data}` · PUT `/design/blocks/{id}` `{name, data?}` · DELETE `/design/blocks/{id}` | `SavedBlock[]` · `SavedBlock` | appearance |
| GET `/design/export` · POST `/design/import` `{design, revision}` (an exported file or a bare document, of any version; checked like every save) | `{format, exported_at, design}` · `DesignReplaced` | appearance |
| GET/POST `/design/themes` `{name, theme}` · PATCH/DELETE `/design/themes/{id}` `{name}` | `SavedTheme<ThemeDesign>` (at most 60) | appearance |
| GET/PUT `/features` `{changes?: {key: {on?, devices?}}, confirm?: key[], maintenance?: {title,text,until}}` · GET `/features/history` · POST `/features/history/{id}/undo` `{confirm?: key[]}` | `FeatureCenter` · `FeatureChange[]` · `FeatureCenter`. Switching off a critical one, also by an undo, without its key in `confirm` answers 422, switching off both ways to pay 409. `locked` ones: Super Admin | features |
| GET/POST `/scripts` · PUT/DELETE `/scripts/{id}` · GET `/scripts/{id}/versions` · POST `/scripts/{id}/versions/{version}/restore` (comes back switched off) | `CustomScript` · `{id,saved_at,saved_by,script}[]` | Super Admin |
| GET/PUT `/look` `{look}` · POST `/look/history/{id}/restore` | `AdminLookState` (presets and history only for people who may change it) | GET any staff, else Super Admin |
| PUT `/look/mine` `{density,sidebar_collapsed}` (null = as set for everybody) | `MyAdminLook` | any staff |
| GET/POST `/media` (multipart `file`, `folder`) · DELETE `/media/{id}` | `MediaItem` (JPEG/PNG/WebP, re-encoded to WebP, max 8 MB) | any of products/cms/books/categories |
| GET `/seo/overview?days=7\|28\|90` · GET `/seo/health` (product data) | `SeoOverview` · `SeoHealth`. All SEO types are in types/seo.ts | seo |
| GET/POST `/seo/audits` `{max_pages?}` · PUT `/seo/audits/settings` · GET `/seo/audits/{id}` · POST `/seo/audits/{id}/work` (does up to 8 s of the check, call again while `is_running`) · POST `/seo/audits/{id}/stop` | `SeoAuditSummary[]`, meta `{settings}` · `SeoAuditSettings` · `SeoAudit` · `SeoAuditSummary` | seo |
| GET `/seo/audits/{id}/pages?problem&severity&state=indexable\|hidden\|redirect\|error\|blocked` · GET `/seo/audits/{id}/pages/{page}` · GET `/seo/audits/{id}/issues?code&new` (lists also `?format=csv`) | `SeoAuditPage[]` · `SeoAuditPageDetail` · `SeoAuditIssue[]` | seo |
| GET `/seo/records?type&state=own\|pattern\|no_keyword\|hidden\|override` · PUT `/seo/records` `{rows: SeoRecordInput[]}` (only the fields sent change) · GET `/seo/record?type&key` · PUT `/seo/record` | `SeoRecord[]`, meta `{store, counts}` · `SeoRecordDetail` | seo |
| GET/PUT `/seo/patterns` · POST `/seo/patterns/preview` `{type, title, description}` · GET/POST `/seo/overrides` · PUT/DELETE `/seo/overrides/{id}` | `SeoPattern[]` · `SeoPatternPreview[]` · `AdminSeoOverride` | seo |
| GET/POST `/seo/redirects` (`?format=csv`) · PUT/DELETE `/seo/redirects/{id}` · POST `/seo/redirects/import` (multipart `file`, `?dry_run=1`) · GET `/seo/misses?state=ignored` · PATCH `/seo/misses/{id}` `{is_ignored}` · DELETE `/seo/misses/{id}` | `AdminRedirect` · `SeoRedirectImport` · `SeoMiss[]`. Loops and chains answer 422 | seo |
| GET/PUT `/seo/structured` · POST `/seo/structured/preview` · GET/PUT `/seo/robots` · POST `/seo/robots/test` `{rules, blocked_bots, agent, path}` · GET/PUT `/seo/llms` · GET `/seo/sitemap` | `SeoStructured` · `SeoRobots` · `SeoRobotsTest` · `SeoLlms` · `SeoSitemap` | seo |
| GET `/seo/links` (needs a finished check) · GET `/seo/images?state=missing\|done&kind=product\|media` · PUT `/seo/images` `{rows: [{kind, id, alt}]}` | `SeoWeakPage[]`, meta `{checked_at, is_partial, few}` · `SeoImage[]`, meta `{missing}` · `{changed}` | seo |
| GET/PUT `/seo/google` 🔑 `{service_account?, pagespeed_key?, site}` · DELETE `/seo/google/{search\|speed}` 🔑 · POST `/seo/google/check` 🔑 | `SeoGoogle` · `SeoGoogleCheck` | seo |
| GET `/seo/search?days=7\|28\|90` · GET `/seo/search/table?dimension=query\|page\|country\|device&view=winners\|losers\|chances` (both: filters `query`, `page_url`, `country`, `device`, `ai=1`) · POST `/seo/search/inspect` `{path}` · GET/POST `/seo/search/sitemaps` | `SeoSearchOverview` · `SeoSearchRow[]` · `SeoInspection` · `SeoSentSitemap[]`. 409 with a reason when Google is not connected or refuses | seo |
| GET `/seo/speed` · POST `/seo/speed` `{path, strategy: mobile\|desktop}` (queues) · POST `/seo/speed/{id}/run` (up to 2 min) · GET `/seo/speed/{id}` | `SeoSpeed` · `SeoSpeedTest` | seo |
| GET `/seo/indexnow?status` · POST `/seo/indexnow` `{urls?}` (none = all changed in the last 7 days) | `SeoIndexNowEntry[]`, meta `SeoIndexNowMeta` · `{queued}` | seo |
| GET `/seo/rankings/overview?days=30\|90\|365` · GET `/seo/rankings?q&tag&state=top3\|top10\|top20\|top100\|not_found\|near\|warning\|better\|worse` (`?format=csv`) · POST `/seo/rankings` `{text, tag?}` · GET/PATCH/DELETE `/seo/rankings/{id}` (GET `?days`; PATCH `{wanted_page?, tag?}`) · POST `/seo/rankings/bulk` `{ids, action: delete\|tag, tag?}` · GET `/seo/rankings/suggestions?q` (409 without Search Console) | `SeoRankings` · `SeoKeyword[]` · 201 `SeoKeywordsAdded` · `SeoKeywordDetail` / `SeoKeyword` / `{ok}` · `{changed}` · `SeoKeywordSuggestion[]` | seo |
| GET `/seo/indexing` · PUT `/seo/indexing/settings` `{is_on, per_day}` · GET `/seo/indexing/pages?state&kind&q` (`?format=csv`) · POST `/seo/indexing/pages/{id}/check` | `SeoIndexing` · `SeoIndexingSettings` · `SeoIndexPage[]` · `SeoIndexPage` | seo |
| GET `/seo/backlinks/overview` · GET `/seo/backlinks?q&state=waiting\|live\|lost\|unreachable\|missing&kind&source&domain&target` (`?format=csv`) · POST `/seo/backlinks` `{url, target?}` · POST `/seo/backlinks/{id}/check` (up to 20 s) · DELETE `/seo/backlinks/{id}` · POST `/seo/backlinks/bulk` `{ids, action: delete\|check}` | `SeoBacklinks` · `SeoBacklink[]` · 201 `SeoBacklink` (200 = known already) · `SeoBacklink` · `{ok}` · `{changed}` | seo |
| POST `/seo/backlinks/import` (multipart `file`: CSV or ZIP, 10 MB; `source=google\|bing\|file`, `columns[url\|target\|anchor\|seen]`; `?dry_run=1`) | `SeoBacklinkImport` | seo |
| GET/PUT/DELETE `/seo/bing` (PUT, DELETE 🔑 `{api_key}`) · POST `/seo/bing/check` 🔑 | `SeoBing` · `SeoBingCheck` | seo |
| GET `/seo/vitals` (what visitors measured, from Google) · POST `/seo/sync/{rankings\|indexing\|links\|bing\|visits\|vitals}` (works up to 8 s; 409 with the reason) | `SeoVitals` · `SeoSyncResult` | seo |
| GET `/analytics/overview` · `/analytics/live` · `/analytics/table?by&q&sort&page&per_page` (`&format=csv`) · `/analytics/page?path` · `/analytics/behaviour` · `/analytics/conversions` | `AnalyticsOverview` · `LiveTraffic` · `TrafficRow[]`, meta `TableMeta` · `PageTraffic` · `AnalyticsBehaviour` · `AnalyticsConversions`. Types and rules in types/analytics.ts. All but `live` take `from`, `to` and the filters of `TrafficFilter` (`-` = not known); meta `state` is `AnalyticsState`. 409 until the database is updated | analytics |
| GET `/analytics/vitals` (what visitors measured, from the shop's own counter) | `VitalsReport` | analytics or seo |
| GET `/analytics/report?by&then&sort&limit` (`&format=csv&metrics`) · GET/POST `/analytics/reports` `{name, config: ReportConfig}` · PUT/DELETE `/analytics/reports/{id}` | `CustomReport` · `SavedReport[]`, 201 `SavedReport` · `SavedReport`, `{ok}`. At most 100 | analytics |
| GET/PUT `/analytics/settings` `{is_on, recognise_returning, skip_staff, keep_months, skip_addresses 🔑}` (partial body allowed) · POST/DELETE `/analytics/location` 🔑 (multipart `file`: .mmdb or .mmdb.gz) · POST `/analytics/location/fetch` 🔑 (the server gets the free file, can take minutes) · DELETE `/analytics/visits` 🔑 (all statistics; saved reports stay) | `AnalyticsSettings`, all of them | analytics |
| GET `/analytics/clarity?from&to` · GET `/analytics/clarity/pages?from&to&q&sort` (`&format=csv`) · POST `/analytics/clarity/fetch` (the last 24 hours, uses one of the ten requests a day; 409 with the reason) | `ClarityReport` · `ClarityPage[]`, meta `ClarityPagesMeta` · `ClarityFetched`. Types in types/clarity.ts. From the shop's own history: only `fetch` and `check` ask Clarity | analytics |
| GET/PUT/DELETE `/analytics/clarity/connection` 🔑 `{token}` · POST `/analytics/clarity/check` 🔑 `{token?}` (uses one request, too) | `ClarityState` · `ClarityCheck` | GET analytics, else settings |
| GET/PUT `/settings` (partial body allowed) · POST `/settings/search-reindex` · POST `/settings/test-email` `{email?}` | `AdminSettings` · `{message}` | settings |
| GET/PUT/DELETE `/settings/email` 🔑 · POST `/settings/email/check` 🔑 (the values of the form; an empty `pass` means the stored one) · GET `/settings/email/dns?domain&selector` · GET `/settings/email/queue?status&q` · POST `/settings/email/queue/retry` `{id?}` (none = all failed) | `EmailServer` · `CheckResult` · `MailDnsReport` · `QueuedMail[]` · `{message}` | settings |
| GET/PUT/DELETE `/settings/payments` 🔑 · POST `/settings/payments/check` 🔑 `{app_id, secret_key?, mode}` (creates nothing) | `PaymentSettings` · `CheckResult` | settings |
| GET `/shipping/partners` · PUT/DELETE `/shipping/partners/{shiprocket\|shipway\|shadowfax}` 🔑 `{email?, secret?, pickup_id?, mode?, is_active}` · POST `/shipping/partners/{name}/check` 🔑 (the same fields, creates nothing) | `CourierPartners` · `CourierPartner` · `CourierCheck`. An empty `secret` means the stored one while e-mail and mode are unchanged. DELETE 409 while parcels are followed | settings |
| GET `/whatsapp` · PUT/DELETE `/whatsapp/connection` 🔑 `{api_key, webhook_secret, phone_number_id, staff_phones, is_active}` · POST `/whatsapp/check` 🔑 `{api_key?}` | `WhatsAppOverview` · `CheckResult` | marketing; 🔑 settings |
| GET `/whatsapp/templates?refresh=1` (409 when not connected) · GET `/whatsapp/rules` · PUT `/whatsapp/rules/{event}` `{is_active, template, language, params, delay_hours}` · POST `/whatsapp/test` `{event?, template, language, params, phone}` (sends one message at once) | `WhatsAppTemplate[]` · `WhatsAppRule[]` · `WhatsAppRule` · `CheckResult` | marketing |
| GET `/whatsapp/log?status&event&q&from&to` · POST `/whatsapp/log/{id}/retry` · GET `/whatsapp/consents?kind&q` · GET/POST `/whatsapp/opt-outs` `{phone, note?}` · DELETE `/whatsapp/opt-outs/{phone}` | `WhatsAppMessage[]` · `{message}` · `WhatsAppConsentEntry[]` · `WhatsAppOptOut[]`, writing `{message}` | marketing |
| GET/POST `/staff` · PUT `/staff/{id}` (a new e-mail ends sessions and old links; who never logged in is invited again) · POST `/staff/{id}/invite`, DELETE `/staff/{id}` (both only before the first login) | `StaffMember` | staff; nobody changes people or gives roles with more rights than their own |
| GET `/audit?q&module&action&user&entity&entity_id&from&to` (`?format=csv`) | `AuditDetail[]`, meta `AuditMeta` | staff |
| GET `/security/overview` · POST `/security/checks` (runs all, a few seconds) · POST `/security/checks/accept-code` `{password}` | `SecurityOverview` | staff |
| GET `/security/incidents?q&state=open\|resolved` · POST `/security/incidents` `{title, text?, severity}` · PATCH `/security/incidents/{id}` `{state?, note?}` · GET/PUT `/security/alerts` `{from, emails}` (at most 10) | `SecurityIncident[]` · `SecurityIncident` · `SecurityAlerts` | staff |
| GET/POST `/security/backups` · POST `/security/backups/{id}/check` · PUT `/security/backups/schedule` `{every_days, keep}` · DELETE `/security/backups/{id}` `{password}` · GET `/security/backups/{id}/download` (needs `edit`) | `Backups`; the encrypted file. 409 while another backup is being made or put back | staff |
| POST `/security/backups/{id}/restore` 🔑 `{password, confirm:"RESTORE"}` | `{restored_at}`; 409 with the reason when it was not possible, then nothing was changed. Can take minutes | staff |
| GET `/security/connections` | `SecurityConnection[]` | staff |
| GET/POST `/roles` `{label, permissions}` · PUT `/roles/{key}` `{label?, permissions}` · DELETE `/roles/{key}` (own ones that nobody has) · POST `/roles/{key}/reset` | `StaffRole[]` | staff |

🔑 = writing is for super admins only, whatever the role table says. Keys are never sent back: `has_…` says whether one is stored, `…_ending` holds its last four characters (super admins only, else null), and an empty key in a PUT keeps the stored one.

`GET /admin/options` returns select data for forms: `{categories:[{id,name,parent_id}], brands:[{id,name,kind}], authors:[{id,name}], vendors:[{id,company,status}], terms:[{id,type,name}]}` (any admin).

### Signing in and people

Types in `frontend/src/types/security.ts`, which also has the rules. Everything here answers 409 until `migrate` has made the tables.

| Paths | Types | Resource |
|---|---|---|
| GET `/login/options` · POST `/login/otp` `{email}`: a code by e-mail in place of the password | `SignInOptions` · `SignInStep` with `sent_to`, the same for an address without an account | nobody is signed in yet |
| POST `/login/code` `{ticket, code, trust_device?}` · POST `/login/email-code` `{ticket}` (once a minute) | `AdminMe`, or after an OTP the next `SignInStep` when the account has an app · `{sent_to}` | nobody is signed in yet |
| POST `/session/keep` | `SessionLeft` | any staff |
| GET/PATCH `/profile` `{name?, phone?, job_title?, notify?}` · POST/DELETE `/profile/avatar` (multipart `file`, 2 MB) · DELETE `/profile/sessions[/{id}]`, `/profile/trusted-devices/{id}` | `OwnProfile` | any staff, about themself |
| POST `/profile/two-factor/start` `{password}` · `/confirm` `{code}` · `/recovery-codes` `{password}` · `/off` `{password, code}` | `TwoFactorSetup` · `RecoveryCodes` · `RecoveryCodes` · `OwnProfile` | any staff, about themself |
| GET `/profile/activity` | `AuditEntry[]` | any staff, about themself |
| GET/PUT `/security/policy` | `SecurityPolicy` | staff |
| GET `/security/users` · DELETE `/security/locks/{id}` · POST `/security/users/{id}/reset-two-factor` `{password}`, `/require-password`, `/sign-out` | `SecurityUsers` | staff |
| GET `/security/history?q&result&user&from&to` (also `?format=csv`) | `SignInEntry[]` | staff |
| GET `/security/sessions` · DELETE `/security/sessions/{id}` | `StaffSession[]` | staff |
| GET/POST `/security/addresses` `{type, range, note?, hours}` · DELETE `/security/addresses/{id}` · PUT `/security/addresses/allow-only` `{on}` | `AddressRules` | staff |
| GET `/security/emergency` · POST `/security/emergency/lockdown` `{on, password?}` | `EmergencyState`: the page “Site control”. Its switches are changed with PUT `/features` | staff |
| POST `/security/emergency/sign-out` `{who: customers\|staff, password}` | `EmergencyState`. Ends all sessions of the shop, or those of the team except this one; who does it stays signed in | staff, Super Admin only |

- A wrong e-mail or password is a 401, as in the shop. A wrong code is a 422 on `code`; a ticket that is used up, too old or from another browser is a 422 on `ticket`: begin again with the password. A locked account, or too many wrong codes (20 within an hour), is a 429 with `Retry-After`. A blocked account and a lockdown are a 403, told only after the right password.
- `AdminMe.shop_closed` tells every page of the panel that maintenance mode is on.
- While `security.must` is set, every other admin address answers 403 `setup_required`.
- Requests that the panel makes by itself carry `X-GIMT-Quiet: 1` and do not keep the session alive.
- From a blocked address every admin address and every write of the shop is a 403.

### E-mail studio

Base `/admin/email`, resource `marketing`, types in `frontend/src/types/email.ts`. `/schema` describes blocks, steps, triggers, conditions and variables; the editors build their forms from it. Saving with an old `revision` answers 409. A 422 names the field by its path in the document (`design.blocks.3.settings.url`, `steps.0.yes.1.settings.tag`).

| Paths | Types |
|---|---|
| GET `/schema` · GET `/overview` · GET `/tags` | `EmailSchema` · `EmailOverview` · `MailTag[]` |
| GET/PUT `/brand` `{look}` · GET/PUT `/rules` `{rules}` | `BrandLook` (every mail of the shop) · `EmailRules` (quiet hours, weekly cap, days an order counts for a mail) |
| POST `/preview` `{design, use, look?, email?, marks?}` (view; `marks` writes the ids of the blocks into the HTML, for the editor) · POST `/test` `{design, use, to, look?, email?}` | `MailPreview` · `{message}` |
| GET `/log?status&kind&q` (`kind`: shop, flow, campaign) · GET `/log/{id}` (with the HTML; secret links are made useless) | `LoggedMail[]` · `LoggedMailDetail` |
| GET `/templates` · GET/PUT/DELETE `/templates/{key}` `{design, revision}` (DELETE = built-in design) · GET `/templates/{key}/versions` · POST `/templates/{key}/versions/{id}/restore` | `MailTemplateSummary[]` · `MailTemplate` · `MailTemplateVersion[]` · `MailTemplate` |
| GET/POST `/segments` `{name, rules}` · PUT/DELETE `/segments/{id}` · POST `/audience` `{rules}` (view) | `Segment` · `AudienceCount` |
| GET `/flow-presets` · GET `/flows` · POST `/flows` `{name, trigger}` or `{preset, name?}` · GET/PUT/DELETE `/flows/{id}` `{name, doc, revision}` · POST `/flows/{id}/activate`, `/pause`, `/duplicate` · POST `/trial` `{doc, email?, choices?}` (view) | `FlowPreset[]` · `FlowSummary[]` · `Flow` · `FlowTrial` |
| GET `/flows/{id}/stats?days=7\|30\|90\|365` · GET `/flows/{id}/people?status&step&q` · GET `/flows/{id}/people/{person}` · POST `/flows/{id}/people/{person}/stop` | `FlowStats` · `FlowPerson[]` · `FlowJourney` · `FlowPerson` |
| GET `/campaign-starters` · GET `/campaigns?status&q` · POST `/campaigns` `{name, starter?}` · GET/PUT/DELETE `/campaigns/{id}` `{name, design, segment_id, rules, per_minute, revision}` (PUT: drafts only) · POST `/campaigns/{id}/schedule` `{at?}`, `/pause`, `/resume`, `/cancel`, `/duplicate` | `CampaignStarter[]` · `CampaignSummary[]` · `Campaign` |
| GET `/campaigns/{id}/stats` · GET `/campaigns/{id}/recipients?status&result&q` | `CampaignStats` · `CampaignRecipient[]` |

- **Marketing mails** (campaigns, and flow mails with the purpose "marketing") go only to people with consent (`users.marketing_opt_in` or a subscribed newsletter address). That is checked when the mail is made and again when it leaves. They wait for the end of the quiet hours, in the queue as well, count towards the weekly cap, and carry counted links and the unsubscribe headers. Mails of a cancelled or deleted campaign that still wait are not sent; those of a paused one are made anew when it goes on. `email_sends` keeps its rows when a campaign or flow is deleted, because the unsubscribe links name them. Service mails have none of this and may not contain products or coupons.
- **Flows** run in `console flows:run` (part of `cron`). Each step is one transaction per person, so a crash or a second cron run never repeats it. Saving makes a new version: people inside go on at the same step or at the next one that still exists. Ready-made flows are added switched off. A personal coupon works only for the account with the e-mail address it was made for. While coupons are switched off none is made. A mail with a personal coupon, in a block or in its subject, skips people who have none, unless its subject has a text for them: `{{coupon_value|A last reminder}}`.
- **Triggers** come from `Support\Hooks`. Popups send `source: "popup:{id}"` with POST `/newsletter`, which starts flows of the trigger `popup` instead of `newsletter`.
- **Revenue** belongs to the last mail in which the customer clicked within `credit_days` before the order was confirmed (online orders: paid). Cancelled orders do not count, refunds are taken off.

### Role permissions

The original rights. They can be changed, and more roles made, on the page Roles (`/admin/roles`); nobody gives or takes away rights that they do not have, or changes their own role. The addresses under `/admin/security` and `/admin/roles` answer 409 until `migrate` has made their tables.

`super_admin` all edit. `manager` all edit except `settings` view and no `staff`. `catalog` edit products, categories, books, inventory, reviews, seo; view dashboard, offers, cms, appearance, vendors, analytics. `orders` edit orders, shipping, bulk_orders; view dashboard, products, inventory, customers, payments. `accounts` edit payments, reports, vendors; view dashboard, orders, customers, inventory, analytics. `support` edit customers, reviews; view dashboard, orders, products, bulk_orders.
