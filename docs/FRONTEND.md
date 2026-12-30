# Frontend guide

Next.js 16.5.3 (App Router), React 19.3.1, Tailwind 4.3.5, strict TypeScript. Imports use `@/` for `frontend/src`. API shapes live in `@/types/api` and `@/types/admin`; endpoints in `docs/API.md`.

See every component in action at `http://localhost:3100/dev/kit` (development only).

## Commands

Run in `frontend/`:

| Command | What it does |
|---|---|
| `npm run dev` | Development server on port 3100 |
| `npm run typecheck` | Generates route types, then `tsc` |
| `npm run build` / `npm start` | Production build / server on port 3100 |
| `node tools/package-frontend.mjs` | In the folder of the project: the finished shop as one zip for a hosting that cannot build ([HOSTINGER.md](HOSTINGER.md)) |

`.env.example` lists the settings. `API_ORIGIN` (default `http://127.0.0.1:8095`) is read by the build (rewrites) and by the running server, so set it for both. `NEXT_DIST_DIR=.next-check npm run build` checks a build without touching a running server's `.next`.

If the API is down the shell still renders from `lib/site-fallback.ts`; blocks loaded with `apiGetOr` are left out.

## Where files go

| Path | Content |
|---|---|
| `src/app/(store)/…/page.tsx` | Store pages. Header, footer, cart drawer and providers come from `(store)/layout.tsx` |
| `src/app/admin/…` | Admin pages with their own layout. Only `ToastProvider` is above them; the store providers are not |
| `src/components/ui` | Generic kit, no store data |
| `src/components/store`, `src/components/admin` | Components that know products, carts, orders |
| `src/components/sections` | Every section type of the visual editor, used by the homepage, `/p/[slug]` and the preview |
| `src/components/preview`, `src/app/studio-preview` | Live preview inside the visual editor |
| `src/components/providers` | Client state |
| `src/lib` | Helpers without UI |

Parts used by one page stay in that page's folder (`product/[slug]/gallery.tsx`).

## Conventions

1. **Server components by default.** Add `'use client'` to the smallest part that needs state, effects or handlers. Server pages may render every kit component and pass them plain data.
2. **Do not pass functions or lucide components from a server to a client component.** Pass elements: `icon={<Truck size={18} />}`.
3. **No `loading.tsx` above a page that can answer 404 or redirect.** Streaming would send status 200 first. `RouteProgress` already shows that a page is loading; use skeletons inside client components.
4. **A page for something that may not exist** calls `await notFoundOrRedirect(path)` instead of `notFound()`, so admin redirects work.
5. **Money, dates and numbers** go through `lib/format`, URLs through `routes` in `lib/urls`. No hand-written paths.
6. **Pictures** use `MediaImage`. Set `preload` only on the largest picture above the fold.
7. **Client-only values** (time, storage, screen size) are read in effects or `useSyncExternalStore`, never during render.
8. Buttons and labels in sentence case; design headings keep the capitals of the design. Every icon-only button has a `label`.
9. Sticky bars at the bottom of a phone screen use the class `above-tabbar`, so they sit on the tab bar.
10. A link whose click does something else than navigate gets `data-progress="off"`.

## Styling

Tokens are in `src/app/globals.css`; use the classes, not hex values. The theme of the design document overrides them, so a fixed colour would stay behind when the owner picks another brand colour. For a purple of the artwork write `var(--p-3b2389,#3b2389)` and list it in `lib/design/tones.ts`; in code `tone(hex)` and `toned(css)` do that. Text on a button is `text-btn-ink`.

| Group | Classes |
|---|---|
| Text | `text-ink-950` headings, `text-ink-900` strong, `text-ink-600` body (default), `text-ink-500` muted |
| Brand | `brand-50` … `brand-950`; `bg-btn` main button gradient, `bg-hero`, `bg-exam` |
| Accents | `sun-400/500` yellow, `rose` + `rose-soft`, `mint` + `mint-soft`, `amber-ink` + `amber-soft`, `star`, `tile-1` … `tile-9` category tiles |
| Surface | `bg-soft` page tint, `border-line`, `rounded-card`, `shadow-card`, `shadow-lift`, `shadow-pop` |
| Layout | `container-page` content width; `container-shell` header and footer only |
| Other | `prose` for HTML from the API, `skeleton`, `scrollbar-none`, `animate-fade-up` |

Breakpoints are Tailwind's: `sm` 640, `md` 768, `lg` 1024 (desktop header starts), `xl` 1280, `2xl` 1536 (design width). Join classes with `cn('a', active && 'b')` from `@/lib/cn`; it does not resolve conflicts, so do not pass a class that fights a built-in one. Judge a layout at 1280 first (a laptop at 150 %), then at 390, 1024 and 1536. What only laptops need is written as `xl:max-2xl:…`, so that the design width stays as drawn.

## Fetching

**Server component**: `@/lib/api-server`

| Helper | Result |
|---|---|
| `apiGet<T>(path, options?)` | Data, or `null` on 404. Throws `ApiServerError` otherwise, which shows `error.tsx` |
| `apiGetWithMeta<T, M>(path, options?)` | `{ data, meta }` or `null` |
| `apiGetOr<T>(path, fallback, options?)` | For optional blocks. Never throws |

Options: `query`, `revalidate` (seconds, default 60, `0` = no cache), `tags`. An expired copy is shown for at most 5 more minutes while the next one is fetched; an older one is never shown unless the API is down. The product page reads its product with `revalidate: 0`: people buy at the price and stock they see there. Equal calls in one request are sent once, so `generateMetadata` and the page can both ask.

```tsx
export async function generateMetadata({ params }: PageProps<'/product/[slug]'>) {
  const { slug } = await params;
  const product = await apiGet<ProductDetail>(`/products/${slug}`);
  if (!product) return notFoundOrRedirect(routes.product(slug));
  return buildMetadata({ title: product.name, path: routes.product(slug), image: product.image });
}
```

These calls carry no cookies. Anything personal (cart, account, orders, admin) is loaded in the browser.

**Client component**: `@/lib/use-api` and `@/lib/api-client`

```tsx
const { data, meta, error, loading, reload, setData } = useApi<OrderCard[], PageMeta>(user && '/account/orders', { page });
const save = useSubmit((input: AddressInput) => api.post<Address>('/account/addresses', input), () => toast.success('Address saved'));
// save.run(input) · save.pending · save.error?.message · save.fields.pincode · save.reset()
```

- `useApi(null)` waits. Old data stays while a new query loads.
- `api.get/getWithMeta/post/put/patch/delete` reject with `ApiError { status, code, message, fields, retryAfter }`. `post` takes `FormData` for uploads. `errorMessage(error)` gives a sentence for a toast; `isAbort(error)` spots cancelled requests.
- A 401 outside `/admin` signs the visitor out in the UI and says so with a "Sign in" button. `isSignedOut(error)` keeps you from adding a second message. Admin code handles its own 401.

**Form with checks**

```tsx
const errors = validate(values, { name: isRequired('your name'), phone: isPhone, gstin: optionalGstin });
if (Object.keys(errors).length) return setErrors(errors);
```

- `useFocusInvalid(formRef, errors, save.error)` from `@/lib/use-fields` moves to the first marked field after every refusal. Without it the message is often off screen on a phone.
- A form that is in the server's HTML (login, registration, tracking) can be filled in and sent before its scripts run. It uses `const { form, ready, values, text, tick } = useFields({ email: '', remember: true })` from the same file: `<form ref={form} method="post">`, `<Input {...text('email')} />`, `<Checkbox {...tick('remember')} />`, `<Button type="submit" disabled={!ready}>`. Never leave out `method="post"`: the browser would put the fields, passwords too, into the address.

## Metadata and structured data

`buildMetadata` (`@/lib/seo`, server) is the only way to write metadata. It adds canonical, Open Graph, Twitter and robots. It also asks `/seo/meta?path=` for the words: a special address of the SEO suite wins over the record's own text, that over the pattern, and `title` and `description` of the page are used when there is none of them.

`buildMetadata({ title, description?, path, image?, noindex?, article? })`: `title` without the store name (it is added when Google has room for it); `path` is the clean canonical path (`?page=2` only for later pages); `noindex: true` for search, filtered or sorted listings, cart, checkout and account.

JSON-LD: `<JsonLd data={productLd(product, structured)} />` with `JsonLd` from `@/components/ui/json-ld` and builders from `@/lib/json-ld`. What describes the whole shop (organisation, website, delivery and returns) comes ready from the API: `getStructuredData()` in `@/lib/seo`; the store layout and homepage print it.

| Builder | For |
|---|---|
| `breadcrumbLd(items)` | Already in `Breadcrumbs` |
| `itemListLd(products, name, startAt?)` | Listings; `startAt` = first position on this page |
| `productLd(product, structured)` | Product page; refers to the delivery and return policies of the shop by their `@id` |
| `faqLd(groups)`, `blogPostLd(post)` | Help, blog post |

Ready and fed by the API: `/robots.txt`, `/sitemap.xml` with `/sitemaps/{section}-{n}.xml`, `/llms.txt`, `/blog/rss.xml`, `/manifest.webmanifest`, `/{indexnow_key}.txt`. They answer 503 while the API is down where an empty answer would mislead crawlers. A new static page belongs in `STATIC_PATHS` in `lib/sitemap.ts`.

## Tracking

`track(event, data)` from `@/lib/analytics` in a client component tells the shop's own counter at once, and GA4, GTM, Meta Pixel and Clarity once the visitor has agreed to them. Call it freely.

| Event | Data | Sent by |
|---|---|---|
| `add_to_cart`, `remove_from_cart` | `{ product, qty }` | Cart provider |
| `login`, `sign_up` | none | Auth provider |
| `view_item_list` | `{ list, items }` | Listing pages |
| `view_item` | `{ product }` | Product page |
| `search` | `{ term, results }` | Search page |
| `begin_checkout` | `{ cart }` | Checkout |
| `add_shipping_info`, `add_payment_info` | `{ cart, method }` | Checkout |
| `purchase` | `{ order }` | Result page; sent once per order number |
| `generate_lead` | `{ kind }` | Bulk order, vendor, contact |

```tsx
useEffect(() => track('view_item', { product }), [product]);
```

### The shop's own counter: `lib/visits`

It fills Analytics in the panel. What is sent and when is written at `VisitBatch` in `types/analytics.ts`; the rest is here.

- `VisitCounter` in the store layout starts it when `settings.counting` is not `null`. `index.ts` is part of every page; `counter.ts` and what it needs (4.4 kB with gzip) are loaded after the page is ready and the browser is idle. All listeners are passive.
- **No consent is needed**: no cookie, no name, and a number of the visitor that is a new one every day. Only with "Recognise returning visitors" the group `analytics` is asked for, and after a yes the number stays for 13 months. When nothing else was asked for, that yes is kept as `recognition` and is none to Google or Clarity: added later, they ask again. Do Not Track and Global Privacy Control overrule the yes. Storage: `gimt_visit` in localStorage; where it is blocked, a visit lasts until the page is loaded anew.
- **Goals**: `goals` in `lib/analytics.ts` says which events of `track()` count. Clicks on phone, e-mail and WhatsApp links, files and other websites are noticed by themselves (`goalOf` in `words.ts`). For anything else: `countGoal({ name, label })` from `@/lib/visits`.
- **A page** is a path; filters and pages of a list are none of their own. Its kind comes from `page-kind.ts`: a new kind of address belongs there. `data-missing` marks "not found".
- **Clicks** are told by the words on the button or link. Nothing is told from fields, from parts with `data-clarity-mask` and, on account, sign-in, checkout and tracking pages, from anything but buttons. A button whose words are personal carries the mark itself.
- **Rage and dead clicks**: put `data-fast-clicks` on what is meant to be clicked quickly several times, such as plus and minus. A picture or a short text in `<main>` that does nothing counts as a dead click; a link never does.
- **Left out**: the panel and the preview; browsers in which somebody is signed in to the panel (`gimt_staff`, kept by `lib/admin/session.tsx`) when `skips_staff` is on; browsers driven by a program. A browser test that wants to be counted puts `gimt_count_test=1` into the address or into localStorage.
- `node tools/checks/visits.mjs` tries all of it on a page of its own, in under a minute.

### Microsoft Clarity

It starts after consent and hears the answer through its consent API v2: `ad_Storage` for marketing, `analytics_Storage` for statistics. `ClarityTags` adds the filters `page` (kind of page) and `visitor` (`signed in`, `guest`); never a name or number. Parts that show something personal carry `data-clarity-mask="true"`, also the forms: a new one needs it, too. Its hosts in `lib/csp.ts` are those of Microsoft's page about the Content Security Policy.

## Languages

English and Hindi. The server always renders English; Hindi is loaded when chosen.

| Use | Example |
|---|---|
| Client component | `const t = useT(); t('cart.freeGap', { amount: inr(51) })` |
| Server component | `<T k="nav.offers" />`, `<T k="trust.shippingText" vars={{ amount: inr(499) }} />` |
| Name from the API | `<TName slug={category.slug}>{category.name}</TName>` or `t.nameOf(slug, name)`. `TName` keeps words such as "E-books" on one line; `wholeWords(text)` from `components/ui/whole-words` does it for other texts, and for measures such as "3 × 3 inch" |
| Text of the design document | `<Tx field="settings.title">{title}</Tx>`: Hindi from the document, else from `hiTexts`, and editable in place |
| Switch | `useLang()`, `setLang('hi')` |

All from `@/lib/i18n`. Keys are `area.camelCase` in `lib/i18n/en.ts`; `hi.ts` must have the same keys or the typecheck fails. Names by slug are in `hiNames` in `hi.ts`, default texts of the design document by their English text in `hiTexts`. Translate the shell, headings, buttons and product cards; page copy and admin stay in English.

## Providers

Store pages have all of them. Admin pages have only toasts.

| Import | Gives | Example |
|---|---|---|
| `useToast` from `providers/toast` | `success/error/info(message, action?)`. Shows above dialogs | `toast.success('Saved', { label: 'Undo', onClick: undo })` |
| `useAuth` from `providers/auth` | `user`, `status` (`loading`, `guest`, `member`), `error` (the shop did not answer; offer `refresh`), `login`, `register`, `logout`, `refresh`, `setUser`, `openLogin(next?)` | `if (status === 'guest') openLogin()` |
| `useRequireAuth` from `providers/auth` | The user, or `null` while it checks or sends guests to `/login?next=…` | `const user = useRequireAuth(); if (!user) return <Skeleton />` |
| `useCart` from `providers/cart` | See below | `await cart.add(product, 2)` |
| `useWishlist` from `providers/wishlist` | `ids`, `count`, `has(id)`, `toggle(product)`. Guests keep it in the browser; it merges at sign-in | `wishlist.toggle(product)` |
| `useConsent` from `providers/consent` | `allows` (`analytics`, `marketing`), `isCounting` (GA4, GTM, Meta or Clarity are loaded), `needed`, `reopen()` | `<CookieSettings />` in the footer uses it |
| `useFeature` from `providers/features` | `{ isOn, only }` for a switch; `only` is the class that hides it on other devices | `const { isOn, only } = useFeature('share_button')` |
| `useFeatureHere` from `providers/features` | Is it on for the device of this window? For what a click does | `const opensCart = useFeatureHere('mini_cart')` |

**Cart.** `count` is always known. `cart` is `null` until `load()` has run, so the cart page calls it on mount.

- `add(product, qty?)`, `addMany([{ product, qty }])` → `true` when added. They show their own toasts.
- `update(item, qty)`, `remove(item)` change the screen at once; quick clicks become one request.
- `applyCoupon(code)` rejects with `ApiError`; `removeCoupon()`; `replace(cart)` for a cart returned by another endpoint, e.g. reorder.
- `load()` sends waiting changes first, so its answer is current. `await flush()` before reading totals for checkout. `saving` is true while something is on its way.
- `loading`, `failed`, `drawerOpen`, `setDrawerOpen(open)`.

**Recently viewed** (`@/lib/recently-viewed`): `recordView(id)` on the product page, `useRecentlyViewed(exclude?)` → ids, `clearRecentlyViewed()`.

## UI kit: `@/components/ui/…`

Optional props end in `?`. All take `className?` unless noted.

### Actions

| Import | Props | Example |
|---|---|---|
| `Button` from `button` | `variant?` primary, yellow, white, outline, ghost, danger · `size?` sm, md, lg · `pill?` `full?` `loading?` `icon?` `iconRight?` · `href?` makes it a link · native button props | `<Button size="lg" loading={pending} type="submit">Place order</Button>` |
| `IconButton` from `button` | `label` `icon` · `variant?` ghost, soft, outline, primary, float, danger · `size?` `round?` `loading?` | `<IconButton label="Delete address" icon={<Trash2 size={18} />} variant="danger" />` |
| `buttonClass` from `button` | `({ variant, size, pill, full }, className?)` | `<Dropdown triggerClass={buttonClass({ variant: 'outline' })} … />` |
| `SmartLink` from `smart-link` | `href` · opens other sites in a new tab, uses a plain link for `tel:`, `mailto:`, `/api`, `/media` | `<SmartLink href={banner.url}>Shop now</SmartLink>` |
| `Dropdown` from `dropdown` | `trigger` `items` (`{ label, icon?, href?, onSelect?, danger?, disabled?, checked? }`, `null` = divider) · `label?` `triggerClass?` `header?` `align?` start, end `menuClass?` · no `className` | `<Dropdown trigger="Actions" items={[{ label: 'Edit', href }, null, { label: 'Delete', danger: true, onSelect }]} />` |
| `CopyButton` from `copy-button` | `text` `label?` | `<CopyButton text={coupon.code} label="Copy code" />` |

### Forms

| Import | Props | Example |
|---|---|---|
| `Field` from `field` | `label` `error?` `hint?` `required?` `hideLabel?` `aside?` · one control inside; id, required and error are wired for it | `<Field label="E-mail" error={fields.email} required><Input type="email" name="email" /></Field>` |
| `PhoneInput` from `phone-input` | `value` `onChange` like `Input` · `orEmail?` (the field also takes an e-mail address) | every mobile number; flag and code in front, India by default. `<PhoneInput {...bind('phone')} />` |
| `Input`, `PasswordInput`, `Textarea` from `input` | Native props · `Input` also `leading?` `trailing?` | `<Input leading={<Mail size={17} />} />` |
| `Select` from `input` | `options?` (strings or `{ value, label, disabled? }`) `placeholder?` · native select props | `<Select options={INDIAN_STATES} placeholder="Choose a state" />` |
| `Checkbox` from `choice` | `label` `note?` `error?` · native props | `<Checkbox label="NCERT" note="42" checked={on} onChange={toggle} />` |
| `Switch` from `choice` | `label` `checked` `onChange(checked)` `hint?` `disabled?` `hideLabel?` | `<Switch label="Active" checked={active} onChange={setActive} />` |
| `RadioCards` from `choice` | `legend` `options` (`{ value, title, description?, icon?, aside?, disabled? }`) `value` `onChange(value)` `hideLegend?` | `<RadioCards legend="Payment" options={methods} value={method} onChange={setMethod} />` |
| `StarInput` from `star-input` | `label` `value` `onChange(value)` · no `className` | `<StarInput label="Your rating" value={rating} onChange={setRating} />` |
| `QtyStepper` from `qty-stepper` | `value` `onChange(qty)` `max` `name` `onRemove?` `size?` sm, md `disabled?` | `<QtyStepper name={p.name} value={qty} max={p.max_per_order} onChange={setQty} />` |
| `FileDrop` from `file-drop` | `label` `files` `onChange(files)` `accept?` `maxBytes?` `multiple?` `error?` `disabled?` | `<FileDrop label="Upload a PDF" accept=".pdf" files={files} onChange={setFiles} />` |

A custom control inside `Field` spreads `useFieldProps({ id, required })` from `field`.

### Overlays and messages

`Modal`, `Drawer` and `ConfirmDialog` from `overlay` trap focus, close with Escape and give focus back. Put `data-autofocus` on the element that should be focused first. Of the three, only `Drawer` takes `className`.

| Import | Props | Example |
|---|---|---|
| `Modal` | `open` `onClose` `title` `description?` `footer?` `dismissible?` · `size?` sm, md, lg, xl | `<Modal open={open} onClose={close} title="Write a review" footer={<Button full>Submit</Button>}>…</Modal>` |
| `Drawer` | As `Modal` · `side?` right, left, bottom · `className?` | `<Drawer open={open} onClose={close} title="Filters" side="left">…</Drawer>` |
| `ConfirmDialog` | `open` `onClose` `onConfirm` `title` `confirmLabel` `danger?` `pending?` `children?` | `<ConfirmDialog open={open} onClose={close} onConfirm={cancel} title="Cancel this order?" confirmLabel="Cancel order" danger />` |
| `Alert` from `alert` | `tone?` info, success, warning, error · `title?` `action?` | `<Alert tone="error">{error.message}</Alert>` |
| `EmptyState` from `empty-state` | `icon` `title` `text?` `action?` `compact?` | `<EmptyState icon={<Package />} title="No orders yet" action={<Button href="/shop">Start shopping</Button>} />` |
| `Tooltip` from `tooltip` | `text` `side?` top, bottom · one focusable child · no `className` | `<Tooltip text="Includes GST"><button>…</button></Tooltip>` |

### Content

| Import | Props | Example |
|---|---|---|
| `Card`, `CardHeader` from `card` | `Card`: `flush?` (no padding) · `CardHeader`: `title` `description?` `icon?` `action?` | `<Card><CardHeader title="Address" action={<Button size="sm">Edit</Button>} />…</Card>` |
| `SectionHeading` from `section-heading` | `title` `icon?` (`/images/icons/….webp` or element) `subtitle?` `viewAll?` `viewAllLabel?` `children?` (chips) `id?` | `<SectionHeading title="Bestselling Books" icon="/images/icons/fire.webp" viewAll="/collection/best-sellers" />` |
| `CenteredHeading` from `section-heading` | `title` `icon?` `subtitle?` `id?` | `<CenteredHeading title="Shop by Category" subtitle="…" />` |
| `ViewAllLink` from `section-heading` | `href` `children?` | `<ViewAllLink href="/exams">All exams</ViewAllLink>` |
| `Tabs`, `TabList`, `TabPanel` from `tabs` | `Tabs`: `defaultValue`, or `value` + `onChange` too · `TabList`: `label` `tabs` (`{ value, label, count? }`) `look?` pill, underline, switch (two or three ways, over the whole width), page · `TabPanel`: `value` | `<Tabs defaultValue="all"><TabList label="Books" tabs={tabs} /><TabPanel value="all">…</TabPanel></Tabs>` |
| `Accordion` from `accordion` | `items` (`{ title, content, defaultOpen? }`) `name?` (one open at a time) `flush?` | `<Accordion name="faq" items={faqs} />` |
| `DataTable` from `table` | `caption` `columns` (`{ key, header, cell(row), align?, from?, className? }`; `from` hides below that width) `rows` `rowKey(row)` `loading?` `empty?` `stale?` · client component only | `<DataTable caption="Orders" columns={columns} rows={data ?? []} rowKey={(o) => o.order_number} loading={!data} stale={loading} />` |
| `Pagination` from `pagination` | `page` `totalPages` · `href(page)` for listings or `onPage(page)` for lists | `<Pagination page={page} totalPages={meta.total_pages} href={(p) => listingUrl(base, { ...query, page: String(p) })} />` |
| `Breadcrumbs` from `breadcrumbs` | `items` (`{ name, url }`) without Home, last = current page | `<Breadcrumbs items={product.breadcrumbs} />` |
| `Carousel` from `carousel` | `label` `slideClass?` `gap?` `loop?` `autoplay?` (ms) `arrows?` `arrowClass?` `dots?` `dotsClass?` | `<Carousel label="Offers" loop autoplay={6000} dots>{slides}</Carousel>` |
| `Badge` from `badge` | `tone?` brand, blue, mint, amber, rose, gray · `icon?` | `<Badge tone="mint">New</Badge>` |
| `StatusBadge` from `badge` | `of` = an entry of `lib/order-status` | `<StatusBadge of={ORDER_STATUS[order.status]} />` |
| `CountBadge` from `badge` | `count` `showZero?` | `<CountBadge count={3} />` |
| `Pill` from `badge` | `href?` or `onClick?` `active?` `icon?` | `<Pill href={routes.exam('upsc')}>UPSC</Pill>` |
| `Price` from `price` | `price` `mrp` `discountPercent` `size?` sm, md, lg · `pill?` minus, off, none | `<Price price={p.price} mrp={p.mrp} discountPercent={p.discount_percent} size="lg" pill="off" />` |
| `Rating`, `Stars` from `stars` | `Rating`: `value` `count?` `size?` (one star, for cards) · `Stars`: `value` `size?` (five stars) | `<Rating value={4.7} count={12430} />` |
| `Countdown` from `countdown` | `to` (ISO) `onEnd?`, called once for each `to` when the time is up | `<Countdown to={deal.ends_at} onEnd={router.refresh} />`. `secondsLeft(to, now)` is the number behind it. For the price of a deal use `DealTimer` from `components/product/deal-timer`: it asks again until the answer no longer has the ended deal |
| `MediaImage` from `media-image` | `src` (API or `/images` path, may be `null`) `alt` · `width` + `height`, or `fill` + `sizes` · next/image props | `<MediaImage src={p.image} alt={p.name} width={320} height={320} />` |
| `Icon` from `icon` | `slug?` `name?` `size?` · icon for a category, exam or collection | `<Icon slug={category.slug} name={category.icon} />` |
| `Skeleton`, `Spinner` | `Skeleton`: size by `className` · `Spinner`: `size?` `label?` | `<Skeleton className="h-4 w-60" />` |
| `JsonLd` from `json-ld` | `data` · no `className` | `<JsonLd data={faqLd(groups)} />` |

Icon names that admins may store are the keys of `ICONS` in `lib/design/icons.ts`; add new ones there. Use `Icon` in server components only: in a client component of the shop it would send all of them to the browser, so pass the finished element. `useNow()` from `countdown` gives the current time in ms, or `null` on the server.

## Store components: `@/components/store/…`

| Import | Props | Example |
|---|---|---|
| `ProductCard` from `product-card` | `product` `priority?` | `<ProductCard product={product} />` |
| `WishlistButton` from `product-card` | `product` (`id`, `name`) | `<WishlistButton product={product} />` |
| `ProductGrid` from `product-grid` | `products` `columns?` wide, beside (next to filters) `priorityCount?` | `<ProductGrid products={data} columns="beside" priorityCount={4} />` |
| `ProductCardSkeleton`, `ProductGridSkeleton` from `product-grid` | `count?` `columns?` | `<ProductGridSkeleton count={8} />` |
| `ProductRail` from `product-rail` | `label` `title` `products` `icon?` `subtitle?` `viewAll?` `children?` `slideClass?` · renders nothing without products | `<ProductRail label="Trending" title="Trending products" products={items} viewAll="/collection/trending" />`. On laptops whole cards fill the row: 6, or 7 from 1400 px |
| `ProductSlider` from `product-rail` | `label` `products` `slideClass?` · the rail without a heading | `<ProductSlider label="Related books" products={related} />` |
| `RecentlyViewedRail` from `recently-viewed-rail` | `exclude?` `heading?` (element) `className?` | `<RecentlyViewedRail exclude={product.id} />` |
| `FreeDeliveryBar` from `mini-cart` | `subtotal` `gap` · no `className` | `<FreeDeliveryBar subtotal={net} gap={totals.free_shipping_gap} />` |
| `DealCard` from `deal-card` | `deal` `wide?` | `<DealCard deal={offers.deal_of_day} wide />` |
| `NewsletterForm` from `newsletter-form` | `source` (40 characters) `look?` dark, light · `button?` `successText?` · no `className` | `<NewsletterForm source="homepage" look="light" />` |
| `SearchBox` from `search-box` | Suggestions, recent searches, keyboard use | `<SearchBox className="max-w-md" />` |
| `trustItems` from `trust-items` | `(settings)` → `{ key, Icon, title, text }[]` | `trustItems(settings).map(…)` |
| `NotFoundView` from `not-found-view` | none | `<NotFoundView />` |
| `SOCIALS`, `PlayStoreIcon`, `AppleIcon` from `brand-icons` | Social links with colours and SVG paths | `<AppleIcon className="size-5" />` |

Mounted once by the layout, do not add again: `StoreShell` with `TopBar`, `Header` (`NavBar`, `MegaMenu`, `MobileMenu`, `AccountMenu`), `BottomTabs`, `MiniCart`, `Footer`, `CookieSettings`, `CustomCss`; `AnnouncementBars` (at the top, at the bottom edge, at the end of the page), `Floating` (floating buttons and popups; fetched when the browser is idle), `CustomScripts` and `RouteProgress`.

## Design document

The owner changes theme, header, footer, sections, floating parts, popups, CSS and landing pages in the visual editor and under Appearance ([APPEARANCE.md](APPEARANCE.md)). The contract is `@/types/design`, the original design is `lib/design/default-doc.json` (`DEFAULT_DOC`, also the fallback without API).

- **Shell and theme.** `(store)/layout.tsx` gives `getSite()` to `StoreShell`. `themeOutput(theme)` writes only what differs from the original design: variables in a `<style>` and `data-…` attributes that `globals.css` reads. Purples keep their lightness and get the hue of the brand colour; dark ones keep at least the contrast they had with white.
- **Sections.** `SectionList` draws resolved sections: frame, background, spacing, devices, dates, entrance. One entry in its `KINDS` table and one component per type. To add a type: `SectionSettings` in `types/design.ts`, the schema in `backend/config/design.php`, the component, its `KINDS` entry and its name in `preview/names.ts`.
- **One component for shop and preview.** Everything that `StoreShell` and `SectionList` render runs on the server in the shop and in the browser in the preview: no `'use client'`, no hooks, no server-only import. What needs state goes into a small client leaf.
- **Editable parts** carry `data-edit` (`section:<id>`, `header`, `footer`, `floating:<id>`, `floating:tabs`, `popup:<id>`) and their texts `data-field` (path below that part).
- **Menu row**: `lib/design/menu-room.ts` counts how much room the entries need at the chosen text size, and container queries hide the last ones from the row when it is too narrow, whatever the width of the window. Hidden entries stay under “All Categories” and in the menu of phones; the panel names them with `withoutRoom()`.
- **Backgrounds**: `paint(background, designed)` for colours and gradients, `<Backdrop>` for pictures. **Dates**: `isLive(item)`; a time without zone is Indian time (`indianTime`). **Links and texts**: `fillLinks(value, designTokens(settings))` fills `{support_phone}` and the like.
- **Popups**: `lib/popup-rules.ts` decides who sees one, `store/popups.tsx` when, `store/popup-view.tsx` how. Never on cart, checkout, account and sign-in pages; one by itself per page; never while a dialog is open or somebody types. A link to `#name` opens the popup with that trigger.
- **Per device.** `theme.layout` and the theme's sizes become CSS variables with one media query for each device (`lib/design/layout.ts`); a section's own values for tablet and phone come from `lib/design/section-devices.ts`. Tablet is 768 to 1023 px. Round corners of fields reach the search and newsletter fields as `--radius-search`; height and style are for `.control` in forms.
- **Edges of the window.** Use `var(--head)` for what stops below the header and `var(--dock)` for what stands above everything at the bottom edge. They add up `--tabbar`, `--top-h`, `--buy-h` and `--bar-h`; a bar tells its height with `ref={heightVar('--buy-h')}` (`lib/height-var.ts`). Never write a fixed distance there.
- **Floating buttons and bars**: `lib/floating.tsx` prepares them, `lib/show-rules.ts` decides by page, device, visitor and time, `store/use-shown.ts` follows the clock and the scrolling. Nothing floats on `QUIET_PAGES` (cart, checkout, account, sign-in).
- **Own CSS** comes last in the page, in one `<style>` for each device. `?plain=1` shows a page without it and without custom scripts. `PlainSwitch` at the end of `(store)/layout.tsx` does that; the preview has no use for it.
- **Custom scripts** (`store/custom-scripts.tsx`) cannot be taken out of a page again, so a click from a page where one runs to a page it is not meant for loads that page anew.
- **Preview**: `/studio-preview` answers only inside a page of this site. It sends `design:ready`, then draws every `design:doc` it receives; the messages are `ToPreview` and `FromPreview`. Other shop pages refuse framing, so links open a new tab in interactive mode.

## Switches of the shop

`backend/config/features.php` is the only list. The API refuses what is off; `SiteBootstrap.features` tells the storefront. Keys that are on everywhere are missing there; a key that starts with `/` is the address of a hidden category. A new function needs its switch in all these places:

- **Page**: `await requireFeature('blog')` (`lib/site`) as the first line; the page is then a 404. Its address goes into `PATHS` in `lib/design/features.ts` and into `paths` of the PHP list.
- **Part of a page**: `<Feature name="deal_timer">…</Feature>`, with `block` when it is a part with a distance to the others. No gap, heading or empty column may stay behind.
- **Links**: `LiveLink` keeps its words when the page is gone, `LinkIfLive` goes (`ui/live-link`). `liveLinks(design, features)` cleans the design document, `<Html html={…} />` (`ui/html`) the links inside formatted texts.
- **Catalogue mode** (`buying` off): product cards and the product page show `EnquireButton` instead of the cart buttons (`useEnquire` for own buttons).
- **Closed shop** (`shop_open` off): `src/proxy.ts` answers every page with `/shop-closed` and status 503. Staff get in with a pass: `lookAtShop(path)` in `lib/admin/look-at-shop.ts`. It becomes the cookie `gimt_look`, and the API takes it, too: they can fill a cart and order.

## Helpers: `@/lib/…`

| Import | Functions |
|---|---|
| `format` | `inr(1499.5)` ₹1,499.50 · `inrCompact(1248320)` ₹12.48L · `number(12430)` 12,430 · `percent(12.5, 1)` · `date(iso)` · `time(iso)` · `dateTime(iso)` · `isoDate(value)` for date inputs · `fileSize(bytes)` · `plural(2, 'item')` 2 items. Dates are always Indian time |
| `urls` | `routes.product(slug)`, `routes.order(number)`, … · `termUrl(type, slug)` · `listingUrl(base, query)` · `safeNext(next)` for `?next=` · `loginUrl(next?)` · `phoneHref(phone)` · `whatsappHref(phone, text?)` |
| `site` | `await getSite()` → settings, categories, collections, popular exams (server) |
| `redirects` | `await notFoundOrRedirect(path)` (server) |
| `media` | `mediaUrl(path, width?)` · `absoluteMediaUrl(path, width?)` · `isMediaPath(path)` · `PLACEHOLDER`. Prefer `MediaImage` |
| `order-status` | `ORDER_STATUS`, `PAYMENT_STATUS`, `SHIPMENT_STATUS`, `RETURN_STATUS`, `QUOTE_STATUS` → `{ label, tone }` · `PAYMENT_METHOD` · `orderSteps(status)` for a tracker, `null` when there is no progress to show |
| `validation` | `validate(values, checks)` · `isRequired(label)` `isEmail` `isPhone` `isPincode` `isGstin` `isPassword` · `optionalPhone` `optionalPincode` `optionalGstin` |
| `phone` | `normalizePhone(value)` the form to send: 10 digits for India, `+447911123456` for the rest · `toE164(value)` always with the code · `readablePhone(value)` for showing. Same rules as `backend/src/Support/Phone.php`; `node tools/checks/phone.mjs` compares the two, `node tools/phone-data.mjs <folder>` renews the countries and flags |
| `india` | `INDIAN_STATES` |
| `text` | `plainText(html)` · `excerpt(html, max?)` |
| `query` | `toQuery({ page: 2, q: '' })` → `?page=2`; empty values are left out |
| `storage` | `readStored(key, fallback)` · `writeStored(key, value)` · `createIdStore(key, max)`. Safe when storage is blocked; keys start with `gimt_` |
| `env` | `SITE_URL` · `absoluteUrl(path)` |
| `xml` | `escapeXml(text)` · `xmlResponse(build, type?)` for feed routes |

## On a hosting

`hosting/server.cjs` starts the packed shop there and stands before Next: it passes `/api/v1`, `/media` and `/feeds` on to PHP without keeping them in memory, adds `PROXY_SECRET` and the one true address of the visitor, sends `www.` to the main address, and tells a CDN not to keep pages. When the API is on the same computer it goes there directly: it answers `dns.lookup` for the name of the API with that address, for its own requests and for `fetch`, but only where the certificate is right. `hosting/cache.cjs` is Next's own page cache with a file in which every process of the shop reads what the panel has changed. Both use inner parts of Next, so test the zip after every update of Next. The package is built without an API (`BUILD_WITHOUT_API`): `apiGet` finds nothing then, and pages with data are left out of the zip and drawn at their first visit.

## Security

- Every request the server makes to the API carries `apiHeaders()` from `lib/api-origin.ts`. No component of the browser may import that file.
- Headers are in `next.config.ts`, the Content Security Policy in `lib/csp.ts`. A new outside script, frame or image host must be added there.
- `src/proxy.ts` runs before every page of the shop. It widens the policy by the hosts of custom scripts, only on their pages. What it knows comes from `lib/shop-door.ts`: kept in memory, renewed in the background, at most 3 seconds of waiting, and the last answer while the API is down. Nothing slow may be added there.
- Custom scripts run after consent (`necessary` ones at once) and never on the pages of `CustomScripts::NEVER_ON`. The policy belongs to the page that was loaded first, so `CustomScripts` loads a page anew when a script must not or could not run there.
- HTML from the API is sanitised by PHP on save. Draw it only with `<Html html={…} className="prose" />`.
- Read `?next=` only through `safeNext`.
