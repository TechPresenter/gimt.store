# Admin UI guide

Everything under `/admin` is built from `frontend/src/components/admin/kit/*` and `frontend/src/lib/admin/*`. The shared parts of [FRONTEND.md](FRONTEND.md) (`Button`, `Card`, `Input`, `Select`, `Tabs`, `Modal`, `Dropdown`, `EmptyState`, `Alert`, `Tooltip`, `useToast`, `format`, …) are used as they are. Endpoints are in [API.md](API.md), sort keys and filters of every list in [BACKEND.md](BACKEND.md).

**See it live:** `http://localhost:3100/admin/dev-kit` shows every part with real data (development only). Its source, `app/admin/dev-kit/admin-kit.tsx`, is the best place to copy from.

- [A page](#a-page) · [Session and permissions](#session-and-permissions) · [Calling the API](#calling-the-api)
- [Lists](#lists) · [Forms](#forms) · [Form controls](#form-controls) · [Panels and questions](#panels-and-questions)
- [Cards, charts, status](#cards-charts-status) · [The look](#the-look-of-the-panel) · [Rules](#rules)

## A page

`page.tsx` stays a small server component with the title; the content is a client component next to it.

```tsx
// app/admin/coupons/page.tsx
import type { Metadata } from 'next';
import { CouponList } from './coupon-list';

export const metadata: Metadata = { title: 'Coupons' }; // "Coupons | GIMT.Store Admin"
export default function CouponsPage() { return <CouponList />; }
```

```tsx
// app/admin/orders/[id]/page.tsx: params is a promise
export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  return <OrderDetail id={Number((await params).id)} />;
}
```

The shell already provides the login check, sidebar, top bar, toasts, noindex, the 403 page (from the rules in `lib/admin/nav.ts`), the error page and the "not found" page. Inside it `location`, `localStorage` and `useAdmin()` are safe: nothing is rendered on the server.

The menu (`shell/sidebar.tsx`) opens one group at a time; at its bottom stand the time until the session ends (`lib/admin/idle.tsx`) and "Log out". A new entry goes into `NAV` in `lib/admin/nav.ts` (pages for everybody outside the menu into `OTHER_PAGES`): `help` is its text on `/admin/help`, `icon` its sign everywhere, `short` its name as a tab if the full one is long, and `words` what else people may type into the search to find it. The names of groups are one word, two at most. From there come also the path in the top bar (`shell/trail.tsx`) and the entries of the search (Ctrl K, ⌘ K or `/`), which finds `CREATE` (also the “New” button) and, through `GET /admin/search`, orders, products and customers too.

`PageHeader` shows the other pages of the group as tabs below the heading (`shell/section-tabs.tsx` with `kit/tab-row.tsx`): on computers all of them, on a second line if necessary; on phones a row to swipe with “All” for the whole list. So a page needs no links to its neighbours. A single record such as `/admin/orders/12` has no tabs. A page without an entry inherits the rule of its parent path; if it needs more, add it to `EXTRA` there.

```tsx
import { PageHeader } from '@/components/admin/kit/page-header';

<PageHeader
  title="#GIMT2456"
  description="Placed on 26 Dec 2026"
  crumbs={[{ label: 'Orders', href: '/admin/orders' }]}   // the last one with an address becomes the way back above the title
  badge={<StatusPill set="order" value={order.status} />}
  actions={<Button>Print invoice</Button>}
/>
```

`PageHeader` renders the only `h1`. A page has exactly one. The icon is the one of the page in the menu; `icon` sets another. `description` is for facts (a number, a date, an address), never for a sentence that says what the page is.

**Little text.** The owner wants a panel that is simple and clean: no line below a heading that repeats or explains it, no hint that says what the label says. What can be misread gets a `Hint` (the small “i”); what a decision needs stands at the button that takes it.

The parts of one page are round pills, the open one in the main colour: `<TabList look="page">`, `ViewNav` for parts with an address of their own, `FilterTabs` above a list, and `pagePill(on)` from `components/ui/tabs.tsx` for other links. `ViewSwitch` stays for a choice inside a card. Cards have a plain sign in the accent colour before the heading: `icon` of `ChartCard`, `CardHeader` and `FormSection`.

## Session and permissions

```tsx
import { useAdmin } from '@/lib/admin/session';

const { user, counts, isShopClosed, can, refresh, logout } = useAdmin();
can('orders')          // may look
can('orders', 'edit')  // may change: hide or disable every changing control without it
refresh()              // after something that changes a sidebar badge (review approved, message closed …) or closes the shop
```

## Calling the API

```ts
import { adminApi } from '@/lib/admin/api';

await adminApi.get<AdminOrderDetail>(`/orders/${id}`);      // paths are relative to /api/v1/admin
await adminApi.list<AdminOrderRow, Meta>('/orders', { query });  // { data, meta }
await adminApi.post<T>(path, body);  // also put, patch
await adminApi.del(path);
await adminApi.upload<T>('/media', { file, folder: 'banners' }, setPercent);  // multipart with progress
await adminApi.download('/reports/sales', 'sales.csv', { ...range, format: 'csv' });
```

Every call rejects with `ApiError`; show `errorMessage(cause)` from `@/lib/api-client`. An ended session leads to the login page by itself.

Load one thing with `useAdminData` and `Loaded`, which covers skeleton, error with retry and "not found":

```tsx
import { useAdminData } from '@/lib/admin/use-admin-data';
import { Loaded } from '@/components/admin/kit/states';

const order = useAdminData<AdminOrderDetail>(`/orders/${id}`); // { data, meta, error, loading, reload, setData }
return <Loaded of={order} backHref="/admin/orders">{(data) => <Order key={data.id} order={data} onChange={order.setData} />}</Loaded>;
```

`useAdminOptions()` (`@/lib/admin/use-admin-options`) shares `GET /admin/options`: `options.select('category')` for `<Select>` and filters, `options.entities('author')` for names, `options.reload()` after creating or renaming one of them.

## Lists

```tsx
import { useAdminList } from '@/lib/admin/use-admin-list';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { ExportButton } from '@/components/admin/kit/export-button';

const list = useAdminList<AdminOrderRow, { status_counts: Record<string, number> }>('/orders', {
  filters: ['status', 'method', 'from', 'to'], // query names besides q, sort and page
  defaults: { sort: 'newest' },
});

<Card flush>
  <FilterTabs list={list} name="status" label="Order status" tabs={[{ value: '', label: 'All' }, ...statusOptions('order')]} />
  <FilterBar list={list} search="Search by order, name or phone" filters={[{ name: 'method', label: 'Payment', all: 'All payments', options: [{ value: 'cod', label: 'Cash on delivery' }] }]} dates>
    <ExportButton name="orders" list={list} columns={[['Order', (row) => row.order_number], ['Amount', (row) => row.grand_total]]} />
  </FilterBar>
  <DataTable caption="Orders" columns={COLUMNS} list={list} rowKey={(row) => row.id} bulkActions={actions} />
</Card>
```

**`useAdminList(path, options)`** keeps search, filters, sorting and page in the URL (reload, back button and shared links work), waits while someone types, and ignores late answers.

| Option | |
|---|---|
| `filters` | allowed query names besides `q`, `sort`, `page` |
| `defaults` | `{ status: 'pending', sort: 'newest' }`, applied until someone picks another |
| `fixed` | always sent, never in the URL |
| `perPage` | 20 |
| `local` | keep the state in memory: lists in dialogs, or a second list on a page |

Returns `rows` (`null` until loaded), `meta`, `loading`, `error`, `filters`, `set({ status: 'paid' })`, `setPage`, `reset`, `reload`, `setRows((rows) => …)` for changes on the spot, `query` (without the page) and `path`.

**Columns** (`AdminColumn<Row>`):

| | |
|---|---|
| `key`, `header`, `cell(row)` | `header: ''` for the buttons at the end |
| `align` | `right` for numbers and money |
| `sort` | `'name'`, or `{ asc: 'price_asc', desc: 'price_desc' }`: keys of the API. Rows without a list of the API (`rows`) are sorted by the page itself: pass `sort` and `onSort` to `DataTable` |
| `from` | shown from this width on: `lg`, `xl`, `2xl` |
| `phone` | in the phone cards: `title` (top left), `aside` (top right), `hide`; others become label and value |

**`DataTable`** also takes `rows` instead of `list` for data you already have, `empty` (an `<EmptyState>` for "nothing yet"; "nothing matches the filters" is built in), `rowClass`. `bulkActions` adds the checkboxes: `{ label, icon, danger, run: async (rows) => … }`. The selection is cleared when `run` succeeds and kept when it returns `false` or throws (the message becomes a toast).

**`ExportButton`** has two ways: `list` with `columns` builds the file from every page with the current filters; `path` with an optional `query` downloads the CSV of the API: `<ExportButton name="products" path="/products/export" />`, `<ExportButton name="sales" path="/reports/sales" query={{ ...range, format: 'csv' }} />`. With `from` and `to` in the query the file is named after the period. Several buttons with the same label get `about="Sales by state"`.

`FilterBar dates` needs the filters `from` and `to`.

## Forms

```tsx
import { changes, useAdminForm } from '@/lib/admin/use-admin-form';
import { Form, FormField, FormLayout, FormSection, SaveBar, SelectField, SwitchField, TextField, TextareaField } from '@/components/admin/kit/form';

function PageForm({ page }: { page: AdminPage }) {
  const router = useRouter();
  const form = useAdminForm({
    initial: { title: page.title, body: page.body as string | null, is_published: page.is_published },
    save: (values, saved) => adminApi.put<AdminPage>(`/pages/${page.id}`, changes(saved, values)),
    savedMessage: 'Page saved',
    onSaved: () => router.push('/admin/pages'),
    check: (values) => (values.title ? {} : { title: 'Enter a title.' }),   // optional
  });
  return (
    <Form form={form}>
      <FormLayout aside={<FormSection title="Visibility"><SwitchField form={form} name="is_published" label="Published" /></FormSection>}>
        <FormSection title="Content">
          <TextField form={form} name="title" label="Title" required maxLength={150} />
          <FormField form={form} name="body" label="Text">{(f) => <RichTextEditor {...f} folder="pages" />}</FormField>
        </FormSection>
      </FormLayout>
      <SaveBar form={form}>{/* buttons on the left, e.g. Delete */}</SaveBar>
    </Form>
  );
}
```

- Send `changes(saved, values)` for a record that exists: the API keeps the other fields, so nobody undoes what a colleague saved meanwhile.
- `initial` is read once. Render the form **after** its data has arrived and give it `key={id}`.
- `form`: `values`, `errors`, `error`, `dirty`, `saving`, `get(path)`, `set(path, value)` (after waiting for something use `set(path, (current) => next)`), `patch({ … })`, `submit()`, `reset(values?)`.
- `name` is typed and may point into nested objects: `name="book.isbn13"`. Field errors of a 422 answer use the same paths and appear at the field; the first one gets the focus. When none of them belongs to a field on screen, the messages appear above the form.
- Leaving with changes asks first: links, closing the tab, `SlideOverForm`. For a button use `const leave = useLeave()` and `leave(href)` instead of `router.push(href)`. `warnUnsaved: false` turns it off. The browser's back button does not ask.
- `FormField` connects label, hint and error with any control; `f` is `{ value, onChange, disabled }`. `TextField`, `PhoneField` (flag and country code), `TextareaField` (`max` shows a counter), `SelectField` and `SwitchField` are shortcuts and take the native attributes.
- `SaveBar always` allows saving without changes, for new records with useful defaults.
- `FormSection help="…"` puts a longer explanation behind the small "i"; the title must then be plain text.
- `FormSection columns={2}`; span both with `className="md:col-span-2"`. Without `aside` leave `FormLayout` out.

### Settings and outside services

The settings are split over the tabs of the group "Settings". Every tab, and every card on *E-commerce integrations* and *SEO integrations*, saves only its own fields:

- `SettingsTab` in `ops/settings/settings-page.tsx`: a whole tab with one save bar. `pick` names its settings.
- `ServiceCard` with `ServiceForm` in `integrations/service-card.tsx`: one outside service with its state, for ids that are not secret. Put a new service there; keys and passwords get a form of their own with `SecretInput` (see `integrations/payments`).
- `Anchor`: a part that other pages lead to (`/admin/settings/orders#invoice`, `/admin/settings/seo#indexnow`).
- `integrations/couriers`: *Shipping › Shipping partners*, one tab for each company and one for the usual parcel. Names, signs and states of the companies are in `state.ts`, the steps to the keys and the place of the webhook in `guides.tsx`. Bookings are made on the order page (`ops/orders/booking-form.tsx`, `booking-card.tsx`) and listed under *Shipping › Courier bookings* (`ops/shipping/booking-list.tsx`).

## Form controls

All take `value`, `onChange`, `disabled` (so `{...f}` is enough) and, outside a `FormField`, a `label`. Empty values are `null`.

| Control | From `components/admin/kit/` | Value | Props |
|---|---|---|---|
| `MoneyInput`, `NumberInput` | `inputs` | `number \| null` | `unit="g"`, `decimals`, `negative` |
| `DateInput` | `inputs` | `"2026-12-27"` | `min`, `max` |
| `DateTimeInput` | `inputs` | ISO with `+05:30`; shown in Indian time | |
| `SlugInput` | `inputs` | `string`; empty = made from the name | `from={form.values.name}` `prefix="/product/"` |
| `TagsInput` | `inputs` | `string[]` as chips | `placeholder` |
| `StringListInput` | `inputs` | `string[]`, one line each, sortable | `noun="highlight"` `max` |
| `KeyValueInput` | `inputs` | `{ label, value }[]` | `noun`, `suggestions` |
| `RowsInput` | `inputs` | any `T[]` | `blank`, `noun`, `max`, `children={(row, update, index) => …}` |
| `EntityPicker` | `entity-picker` | `id \| null` | `type`, `allowCreate`, `exclude` |
| `EntityMultiPicker` | `entity-picker` | `id[]` | `type`, `allowCreate` |
| `ProductPicker` | `entity-picker` | product `\| null` | send `value.id` |
| `ProductSearch` | `entity-picker` | – | `onPick(product)`, `exclude`: for lists such as combo items or purchases |
| `ImagePicker` | `image-picker` | media path `\| null` | `folder`, `aspect="aspect-[3/1]"` |
| `ImagesPicker` | `image-picker` | `{ path, alt }[]`, sortable | `folder`, `max` |
| `RichTextEditor` | `rich-text-editor` | HTML `\| null` | `folder`, `placeholder`, `minHeight` |
| `DateRangePicker` | `date-range-picker` | `{ from, to } \| null` | `look="compact"`, `anyTime="Any time"`, `longest={400}` (days) |

- `type` is `category`, `brand`, `publisher`, `author`, `vendor`, or a term: `class`, `course`, `exam`, `subject`, `language`, `board`. `allowCreate` adds a missing author, brand or publisher from the picker (needs the `books` permission).
- The editor offers only the tags `HtmlSanitizer` keeps, cleans pasted text the same way, and has an HTML view. The server cleans again.
- `SortableList` (`sortable-list`) sorts anything by dragging, or with arrow buttons on phones and keyboards. The parent saves the order in `onChange`:

```tsx
<SortableList label="Banners" items={banners} itemKey={(b) => b.id} itemLabel={(b) => b.title} onChange={saveOrder}>
  {(banner, index, handle) => <>{handle}<span>{banner.title}</span></>}
</SortableList>
```

- Media outside a form: `<MediaLibrary open onClose onPick folder multiple />` and `useMediaUpload(folder)` from `media-library`.

## Panels and questions

**`SlideOverForm`** is the usual way to add or edit small records without leaving the list. The form lives in its own component, so that it starts fresh for every record:

```tsx
import { SlideOverForm, usePanel } from '@/components/admin/kit/slide-over';

const panel = usePanel<AdminCoupon>({ newFromUrl: true }); // opens by itself for ?new=1
<Button onClick={() => panel.show(null)}>Add coupon</Button>
<CouponPanel key={panel.key} open={panel.open} onClose={panel.close} coupon={panel.item} onSaved={list.reload} />

function CouponPanel({ open, onClose, coupon, onSaved }: Props) {
  const form = useAdminForm({
    initial: { code: coupon?.code ?? '', … },
    save: (values, saved) => (coupon ? adminApi.put(`/coupons/${coupon.id}`, changes(saved, values)) : adminApi.post('/coupons', values)),
    onSaved: () => { onSaved(); onClose(); },
  });
  return (
    <SlideOverForm open={open} onClose={onClose} form={form} title={coupon ? 'Edit coupon' : 'Add coupon'} saveLabel={coupon ? 'Save' : 'Add coupon'}>
      <TextField form={form} name="code" label="Code" required />
    </SlideOverForm>
  );
}
```

The dashboard's quick actions link to **`/admin/coupons?new=1`** and **`/admin/ebooks?new=1`**: both pages must use `newFromUrl`. `SlideOver` is the same panel without a form; `wide` makes both wider; `extra` adds a button on the left of the footer.

**`useConfirm`** asks before anything that cannot be undone. Name the thing in the title and the action on the button.

```tsx
import { useConfirm } from '@/components/admin/kit/confirm';

const confirm = useConfirm();
await confirm({
  title: `Delete ${coupon.code}?`,
  text: 'Customers can no longer use it. Past orders stay as they are.',
  confirmLabel: 'Delete coupon',
  danger: true,
  run: () => adminApi.del(`/coupons/${coupon.id}`), // optional: the dialog stays open until it is done and shows its error
}); // true when confirmed (and done)
```

**`PasswordConfirm`** (`password-confirm`) asks for the own password again where the API wants it (two-factor off, restore a backup, lock the panel …) and shows a wrong one at the field.

**`Popover`** (`@/components/ui/popover`) holds free content beside a button; for menus use `Dropdown` from the shared kit. Toasts: `const toast = useToast()` from `@/components/providers/toast`, then `toast.success('Saved')`, `toast.error(message)`.

## Cards, charts, status

```tsx
<StatusPill set="payment" value={order.payment_status} />        // kit/status-pill
statusOptions('order')                                          // lib/admin/status: options for Select, FilterTabs
<TonePill tone="mint">Featured</TonePill>                       // free text: brand blue mint amber rose gray

<StatRow>                                                        // one white strip; two in a row on phones
  <StatCard label="Net sales" value={inr(84250)} change={12.4} compare="vs the 30 days before" help="…" />
  <StatCard label="Refunds" value={inr(1240)} change={-8} inverse />   // inverse: less is better
</StatRow>
<StatRow tiles>…</StatRow>                                       // coloured tiles with `icon`, only for the main numbers of an overview

<ChartCard title="Sales" description="…" help="…" icon={<ChartSpline />} viewAll="/admin/orders" action={<ViewSwitch … />} footer="…" flush>…</ChartCard>
<MetricBar label="Number in the chart" metrics={[{ key: 'views', label: 'Page views', value: '1,204', change: 4.2 }]} value={key} onChange={setKey} />  // on top of a flush card
<TrendChart label="Visitors" series={[{ key: 'visitors', label: 'Visitors' }]} data={[{ label: 'Dec 20', title: 'Dec 20, 2026', values: { visitors: 12 }, before: { visitors: 9 } }]} compareLabel="29 Oct – 27 Nov" />
<DonutChart label="…" slices={[{ name, value, percent }]} center="₹12.48L" centerNote="Total Sales" />
<RankList label="Sales by state" rows={[{ name: 'Bihar', value: 48000, note: '60 orders', href: '…' }]} />   // onPick instead of href filters the page
<HeatGrid label="Visits by hour" values={sevenDaysOf24} unit={['visit', 'visits']} />
<Funnel label="Way to an order" steps={steps} unit="visits" />
<InsightList label="What stands out" items={[{ tone: 'warn', title: '…', text: '…', href: '/admin/…' }]} />
<ConnectPrompt icon={…} title="Connect Search Console" text="…" gains={…} steps={…} action={<Button … />} />   // instead of empty charts
<Delta value={12.4} /> <LiveDot /> <Hint label="Bounce rate" text="…" />
<Avatar name="Ankit Sharma" src={null} size={32} />
<Sparkline values={[3, 5, 4]} color="#8b1df0" className="h-7 w-14" />
```

Sets of `StatusPill`: `order`, `payment`, `shipment`, `courier`, `return`, `quote`, `transaction`, `refund`, `product`, `stock`, `movement`, `vendor`, `purchase`, `review`, `message`, `account`, `subscriber`, `post`, and for booleans `active`, `visible`, `yesNo`.

Charts carry their numbers as a hidden table for screen readers; `label` is required. Show an `EmptyState` instead of a chart without numbers, and a `ConnectPrompt` where a service has to be connected first. One axis per chart (two measures: a `ViewSwitch` in the card), colours in the order of the look, the period before as a dashed grey line. Icons have no size of their own: the part that shows them sets it.

`DatePills` (`date-range-picker`) shows the usual periods in a row for a page whose numbers all follow the period, with `usePeriod()` (`lib/admin/use-period`), which keeps it in the URL; `DateRangePicker` is the field for filters.

`lib/admin/dates`: `today()`, `addDays`, `presetRange('30d')`, `presetOf(range)`, `rangeText(range)`, `timeAgo(iso)`. All days are Indian days. `lib/admin/csv`: `saveCsv(filename, columns, rows)`.

## The look of the panel

A Super Admin sets colours, menu, cards, fonts, charts, login page and the dashboard under **Appearance › Admin Designer**; everybody chooses spacing and a menu of icons under "My view" in the account menu. New code follows any look when it keeps to these rules:

- **Colours are roles.** `bg-surface` (cards), `bg-panel` (page), `bg-soft`, `bg-head`, `bg-track`, `border-line`, `border-panel-line`, `border-edge`, `text-ink-*`, `brand-*` with `text-on-brand`, `text-accent` and `text-accent-ink`. Never `bg-white`, except behind a product picture, and no `[#…]` for something that should follow the look. States keep their meaning in every look: `mint`, `amber`/`orange`, `rose`, `tile-9` with `blue-ink`, `tile-7`.
- **Charts**: `var(--chart-1)` to `--chart-8`, chosen in the look. The coloured tiles of `StatRow tiles` have five fixed colours (`.stat-tiles` in `panel.css`), because white words have to be readable on them.
- **What is open or pressed** has the gradient `from-active to-active-to` with `text-on-active`: menu, tabs, sign of the heading, main buttons.
- **Sizes in Tailwind units** follow the spacing: compact and roomy change `--spacing` from 1024 px on.
- **A narrow menu** has less room for names; try a long new name with the look “Busy counter”.
- The original values are in `app/admin/panel.css`; `lib/admin/look/css.ts` writes only what a look changes, and corrects colours that nobody could read. The dashboard's cards are listed in `lib/admin/look/dashboard.ts`.
- **Paper stays as it is**: the style of the look counts on screens only, so invoices, labels and packing slips are printed in the original colours.
- `/admin/login?plain=1` shows the original design in this tab, whatever was saved.

`node tools/checks/admin-look.mjs` tries everything in a browser, on a database of its own.

## Rules

- Order numbers are shown with `#`: `#GIMT2456`. Money: `inr()`, big totals `inrCompact()`.
- Hide what a role may not do, using the resource of the endpoint in API.md; the API checks again.
- Every list has an empty state that says what will appear there; every button that calls the API shows `loading`; every failure shows its message.
- Rows open with a link in the title cell, not with a click on the row, so that the keyboard and "open in new tab" work.
- Phones: lists become cards by themselves. Check a page at 390 px; nothing may scroll sideways.
- Breakpoints in `min-[…]` are written in `rem`; Tailwind cannot order `px` among its own.
